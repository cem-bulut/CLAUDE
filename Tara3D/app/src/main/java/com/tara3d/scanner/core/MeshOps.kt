package com.tara3d.scanner.core

/** Mesh clean-up and filtering operations. All operate in place unless noted. */
object MeshOps {

    /** Removes vertices that no triangle references (and triangles that are degenerate). */
    fun compact(mesh: MeshData) {
        val n = mesh.vertexCount
        val idx = mesh.indices
        // drop degenerate triangles
        val tris = IntList(idx.size)
        var t = 0
        while (t < idx.size) {
            val a = idx[t]; val b = idx[t + 1]; val c = idx[t + 2]
            if (a != b && b != c && a != c) tris.add3(a, b, c)
            t += 3
        }
        val remap = IntArray(n) { -1 }
        var next = 0
        val ti = tris.data
        for (i in 0 until tris.size) {
            val v = ti[i]
            if (remap[v] < 0) remap[v] = next++
        }
        val newPos = FloatArray(next * 3)
        val oldCol = mesh.colors; val newCol = oldCol?.let { IntArray(next) }
        val oldNrm = mesh.normals; val newNrm = oldNrm?.let { FloatArray(next * 3) }
        val oldUv = mesh.uvs; val newUv = oldUv?.let { FloatArray(next * 2) }
        for (v in 0 until n) {
            val r = remap[v]
            if (r < 0) continue
            newPos[r * 3] = mesh.positions[v * 3]; newPos[r * 3 + 1] = mesh.positions[v * 3 + 1]; newPos[r * 3 + 2] = mesh.positions[v * 3 + 2]
            if (newCol != null) newCol[r] = oldCol!![v]
            if (newNrm != null) { newNrm[r * 3] = oldNrm!![v * 3]; newNrm[r * 3 + 1] = oldNrm[v * 3 + 1]; newNrm[r * 3 + 2] = oldNrm[v * 3 + 2] }
            if (newUv != null) { newUv[r * 2] = oldUv!![v * 2]; newUv[r * 2 + 1] = oldUv[v * 2 + 1] }
        }
        val newIdx = IntArray(tris.size) { remap[ti[it]] }
        mesh.positions = newPos
        mesh.indices = newIdx
        mesh.colors = newCol
        mesh.normals = newNrm
        mesh.uvs = newUv
    }

    /** Removes triangles with any vertex below [y]. */
    fun cutBelowY(mesh: MeshData, y: Float) {
        val p = mesh.positions
        val idx = mesh.indices
        val out = IntList(idx.size)
        var t = 0
        while (t < idx.size) {
            val a = idx[t]; val b = idx[t + 1]; val c = idx[t + 2]
            if (p[a * 3 + 1] >= y && p[b * 3 + 1] >= y && p[c * 3 + 1] >= y) out.add3(a, b, c)
            t += 3
        }
        mesh.indices = out.toArray()
        compact(mesh)
    }

    private fun find(parent: IntArray, x0: Int): Int {
        var x = x0
        while (parent[x] != x) {
            parent[x] = parent[parent[x]]
            x = parent[x]
        }
        return x
    }

    /**
     * Keeps connected components that have at least [minFraction] of the triangles of the largest
     * component (or only the largest when [keepLargestOnly]).
     */
    fun removeSmallComponents(mesh: MeshData, keepLargestOnly: Boolean, minFraction: Float = 0.05f) {
        val n = mesh.vertexCount
        if (n == 0) return
        val parent = IntArray(n) { it }
        val idx = mesh.indices
        var t = 0
        while (t < idx.size) {
            val a = find(parent, idx[t]); val b = find(parent, idx[t + 1]); val c = find(parent, idx[t + 2])
            if (a != b) parent[b] = a
            val a2 = find(parent, a)
            if (a2 != c) parent[c] = a2
            t += 3
        }
        val triCount = IntArray(n)
        t = 0
        while (t < idx.size) { triCount[find(parent, idx[t])]++; t += 3 }
        var bestRoot = 0
        for (i in 0 until n) if (triCount[i] > triCount[bestRoot]) bestRoot = i
        val best = triCount[bestRoot]
        val threshold = if (keepLargestOnly) best else maxOf(1, (best * minFraction).toInt())
        val out = IntList(idx.size)
        t = 0
        while (t < idx.size) {
            val r = find(parent, idx[t])
            val keep = if (keepLargestOnly) r == bestRoot else triCount[r] >= threshold
            if (keep) out.add3(idx[t], idx[t + 1], idx[t + 2])
            t += 3
        }
        mesh.indices = out.toArray()
        compact(mesh)
    }

    /** Vertex adjacency in CSR form. */
    class Adjacency(val start: IntArray, val neighbors: IntArray, val boundary: BooleanArray)

    fun adjacency(mesh: MeshData): Adjacency {
        val n = mesh.vertexCount
        val idx = mesh.indices
        // directed half-edges -> neighbour lists (with duplicates), then dedupe
        val count = IntArray(n + 1)
        for (i in idx.indices) count[idx[i]] += 2
        val start = IntArray(n + 1)
        for (i in 0 until n) start[i + 1] = start[i] + count[i]
        val fill = start.copyOf()
        val raw = IntArray(start[n])
        var t = 0
        while (t < idx.size) {
            for (e in 0 until 3) {
                val a = idx[t + e]; val b = idx[t + (e + 1) % 3]
                raw[fill[a]++] = b
                raw[fill[b]++] = a
            }
            t += 3
        }
        // dedupe; an edge seen once (count 1 per side) is a boundary edge
        val outStart = IntArray(n + 1)
        val out = IntList(raw.size / 2 + 16)
        val boundary = BooleanArray(n)
        for (v in 0 until n) {
            outStart[v] = out.size
            val s = start[v]; val e = start[v + 1]
            java.util.Arrays.sort(raw, s, e)
            var i = s
            while (i < e) {
                var j = i
                while (j < e && raw[j] == raw[i]) j++
                out.add(raw[i])
                if (j - i == 1) boundary[v] = true // an interior edge reaches this vertex from 2 triangles
                i = j
            }
        }
        outStart[n] = out.size
        return Adjacency(outStart, out.toArray(), boundary)
    }

    /** Taubin lambda/mu smoothing (volume-preserving). Boundary vertices stay fixed. */
    fun taubinSmooth(mesh: MeshData, iterations: Int, lambda: Float = 0.5f, mu: Float = -0.53f) {
        if (iterations <= 0 || mesh.vertexCount == 0) return
        val adj = adjacency(mesh)
        var src = mesh.positions
        var dst = FloatArray(src.size)
        val n = mesh.vertexCount
        repeat(iterations * 2) { pass ->
            val f = if (pass % 2 == 0) lambda else mu
            val s = src; val d = dst
            Parallel.forRange(0, n, 4096) { from, to ->
                for (v in from until to) {
                    val o = v * 3
                    val a = adj.start[v]; val b = adj.start[v + 1]
                    if (adj.boundary[v] || b == a) {
                        d[o] = s[o]; d[o + 1] = s[o + 1]; d[o + 2] = s[o + 2]
                        continue
                    }
                    var sx = 0f; var sy = 0f; var sz = 0f
                    for (k in a until b) {
                        val q = adj.neighbors[k] * 3
                        sx += s[q]; sy += s[q + 1]; sz += s[q + 2]
                    }
                    val inv = 1f / (b - a)
                    d[o] = s[o] + f * (sx * inv - s[o])
                    d[o + 1] = s[o + 1] + f * (sy * inv - s[o + 1])
                    d[o + 2] = s[o + 2] + f * (sz * inv - s[o + 2])
                }
            }
            val tmp = src; src = dst; dst = tmp
        }
        mesh.positions = src
    }

    /** Smooths vertex colours by averaging with neighbours ([amount] in 0..1). */
    fun smoothColors(mesh: MeshData, iterations: Int, amount: Float = 0.5f) {
        val colors = mesh.colors ?: return
        if (iterations <= 0) return
        val adj = adjacency(mesh)
        var src = colors
        var dst = IntArray(src.size)
        repeat(iterations) {
            val s = src; val d = dst
            Parallel.forRange(0, s.size, 4096) { from, to ->
                for (v in from until to) {
                    val a = adj.start[v]; val b = adj.start[v + 1]
                    if (b == a) { d[v] = s[v]; continue }
                    var r = 0; var g = 0; var bl = 0
                    for (k in a until b) { val c = s[adj.neighbors[k]]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; bl += c and 0xFF }
                    val cnt = b - a
                    val c0 = s[v]
                    d[v] = Colors.pack(
                        ((c0 shr 16 and 0xFF) * (1 - amount) + r.toFloat() / cnt * amount).toInt(),
                        ((c0 shr 8 and 0xFF) * (1 - amount) + g.toFloat() / cnt * amount).toInt(),
                        ((c0 and 0xFF) * (1 - amount) + bl.toFloat() / cnt * amount).toInt(),
                    )
                }
            }
            val tmp = src; src = dst; dst = tmp
        }
        mesh.colors = src
    }

    /**
     * Moves the mesh so that it is centred on X/Z and rests on Y = 0 (or is centred on all axes when
     * [centerY]). Returns the translation that was added.
     */
    fun recenter(mesh: MeshData, centerY: Boolean = false): FloatArray {
        val b = mesh.bounds()
        if (b.isEmpty) return floatArrayOf(0f, 0f, 0f)
        val tx = -b.centerX
        val ty = if (centerY) -b.centerY else -b.minY
        val tz = -b.centerZ
        translate(mesh, tx, ty, tz)
        return floatArrayOf(tx, ty, tz)
    }

    fun translate(mesh: MeshData, tx: Float, ty: Float, tz: Float) {
        val p = mesh.positions
        var i = 0
        while (i < p.size) { p[i] += tx; p[i + 1] += ty; p[i + 2] += tz; i += 3 }
    }

    /** Mirrors across the YZ plane (X -> -X) and fixes the winding so faces stay outward. */
    fun mirrorX(mesh: MeshData) {
        val p = mesh.positions
        var i = 0
        while (i < p.size) { p[i] = -p[i]; i += 3 }
        mesh.normals?.let { n -> var k = 0; while (k < n.size) { n[k] = -n[k]; k += 3 } }
        val idx = mesh.indices
        var t = 0
        while (t < idx.size) { val tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; t += 3 }
    }

    /** Turns every triangle around (for meshes whose normals point inward). */
    fun flipWinding(mesh: MeshData) {
        val idx = mesh.indices
        var t = 0
        while (t < idx.size) { val tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; t += 3 }
        mesh.normals?.let { n -> for (k in n.indices) n[k] = -n[k] }
    }

    /**
     * Finds the height of a supporting horizontal surface (table / floor) in the lower part of the
     * scan: the most common height of upward-facing vertices between [minY] and [maxY].
     * Returns null when no clear plane is present.
     */
    fun detectGroundHeight(mesh: MeshData, minY: Float, maxY: Float, binSize: Float = 0.002f): Float? {
        if (mesh.normals == null) mesh.computeNormals()
        val n = mesh.normals!!
        val p = mesh.positions
        val bins = maxOf(1, ((maxY - minY) / binSize).toInt() + 1)
        val hist = IntArray(bins)
        var up = 0
        for (v in 0 until mesh.vertexCount) {
            val y = p[v * 3 + 1]
            if (y < minY || y > maxY) continue
            if (n[v * 3 + 1] < 0.9f) continue
            hist[((y - minY) / binSize).toInt().coerceIn(0, bins - 1)]++
            up++
        }
        if (up < 50) return null
        var best = 0
        for (b in 1 until bins) if (hist[b] + (if (b > 0) hist[b - 1] else 0) > hist[best] + (if (best > 0) hist[best - 1] else 0)) best = b
        val peak = hist[best] + (if (best > 0) hist[best - 1] else 0)
        // a real support plane is a large flat patch
        if (peak < maxOf(200, mesh.vertexCount / 50)) return null
        return minY + (best + 0.5f) * binSize
    }

    /** Sum of triangle areas (m^2). */
    fun surfaceArea(mesh: MeshData): Double {
        val p = mesh.positions; val idx = mesh.indices
        var area = 0.0
        var t = 0
        while (t < idx.size) {
            val a = idx[t] * 3; val b = idx[t + 1] * 3; val c = idx[t + 2] * 3
            val e1x = p[b] - p[a]; val e1y = p[b + 1] - p[a + 1]; val e1z = p[b + 2] - p[a + 2]
            val e2x = p[c] - p[a]; val e2y = p[c + 1] - p[a + 1]; val e2z = p[c + 2] - p[a + 2]
            val nx = e1y * e2z - e1z * e2y; val ny = e1z * e2x - e1x * e2z; val nz = e1x * e2y - e1y * e2x
            area += 0.5 * kotlin.math.sqrt((nx * nx + ny * ny + nz * nz).toDouble())
            t += 3
        }
        return area
    }
}
