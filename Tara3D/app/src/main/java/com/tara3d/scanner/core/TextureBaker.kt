package com.tara3d.scanner.core

import kotlin.math.ceil
import kotlin.math.sqrt

/**
 * Bakes a texture atlas for a (simplified) mesh from the scan keyframes.
 *
 * Every triangle gets its own right-triangle patch in the atlas (two triangles per square cell).
 * Each triangle is coloured from the single best keyframe (head-on, close, sharp, unoccluded) with
 * a light neighbourhood smoothing of the view choice to reduce seams, and per-keyframe exposure gain
 * compensation. Triangles seen by no keyframe fall back to interpolated vertex colours.
 */
object TextureBaker {

    class AtlasLayout(val atlasSize: Int, val cell: Int, val cellsPerRow: Int)

    fun layoutFor(triangles: Int, atlasSize: Int): AtlasLayout? {
        val cells = (triangles + 1) / 2
        val perRow = ceil(sqrt(cells.toDouble())).toInt().coerceAtLeast(1)
        val c = atlasSize / perRow
        if (c < 4) return null
        return AtlasLayout(atlasSize, c, atlasSize / c)
    }

    /** Largest triangle count that still gets a usable patch in an atlas of [atlasSize]. */
    fun maxTriangles(atlasSize: Int): Int {
        val perRow = atlasSize / 4
        return perRow * perRow * 2
    }

    fun bake(mesh: MeshData, frames: KeyframeSource?, atlasSize: Int, progress: Progress = Progress.NONE): MeshData {
        val layout = layoutFor(mesh.triangleCount, atlasSize)
            ?: throw IllegalArgumentException("Too many triangles (${mesh.triangleCount}) for a $atlasSize atlas")
        if (mesh.normals == null) mesh.computeNormals()
        val tCount = mesh.triangleCount
        val p = mesh.positions
        val idx = mesh.indices
        val vColors = mesh.resolvedVertexColors()

        // --- 1. choose a keyframe per triangle -------------------------------------------------
        val labels = IntArray(tCount) { -1 }
        if (frames != null && frames.count > 0) {
            chooseViews(mesh, frames, labels, progress.sub(0f, 0.45f))
        }

        // --- 2. atlas coordinates -------------------------------------------------------------
        val size = layout.atlasSize
        val c = layout.cell
        val uvPix = FloatArray(tCount * 6)
        for (t in 0 until tCount) {
            val cellIndex = t / 2
            val ox = (cellIndex % layout.cellsPerRow) * c
            val oy = (cellIndex / layout.cellsPerRow) * c
            val o = t * 6
            if (t % 2 == 0) {
                uvPix[o] = ox + 1f; uvPix[o + 1] = oy + 1f
                uvPix[o + 2] = ox + c - 2f; uvPix[o + 3] = oy + 1f
                uvPix[o + 4] = ox + 1f; uvPix[o + 5] = oy + c - 2f
            } else {
                uvPix[o] = ox + c - 1f; uvPix[o + 1] = oy + c - 1f
                uvPix[o + 2] = ox + 3f; uvPix[o + 3] = oy + c - 1f
                uvPix[o + 4] = ox + c - 1f; uvPix[o + 5] = oy + 3f
            }
        }

        // --- 3. bake ---------------------------------------------------------------------------
        val tex = RgbImage(size, size)
        java.util.Arrays.fill(tex.pixels, 0xFF808080.toInt())
        val byLabel = HashMap<Int, IntList>()
        for (t in 0 until tCount) byLabel.getOrPut(labels[t]) { IntList(256) }.add(t)
        val groups = byLabel.keys.sorted()
        var done = 0
        for (k in groups) {
            val list = byLabel[k]!!
            if (k < 0 || frames == null) {
                Parallel.forRange(0, list.size, 256) { from, to ->
                    for (n in from until to) bakeTriangleFromColors(list[n], idx, vColors, uvPix, tex, c)
                }
            } else {
                val img = frames.loadImage(k)
                val view = CameraView(frames.intrinsics(k).scaled(img.width, img.height), frames.pose(k))
                val gain = exposureGain(list, p, idx, vColors, view, img)
                Parallel.forRange(0, list.size, 128) { from, to ->
                    val pr = FloatArray(3)
                    for (n in from until to) {
                        bakeTriangleFromImage(list[n], p, idx, vColors, uvPix, tex, c, view, img, gain, pr)
                    }
                }
            }
            done += list.size
            progress.report(0.45f + 0.55f * done / tCount, "texture")
        }

        // --- 4. un-indexed output mesh ----------------------------------------------------------
        val outPos = FloatArray(tCount * 9)
        val outNrm = FloatArray(tCount * 9)
        val outUv = FloatArray(tCount * 6)
        val nr = mesh.normals!!
        for (t in 0 until tCount) {
            for (j in 0 until 3) {
                val v = idx[t * 3 + j]
                val o = (t * 3 + j) * 3
                outPos[o] = p[v * 3]; outPos[o + 1] = p[v * 3 + 1]; outPos[o + 2] = p[v * 3 + 2]
                outNrm[o] = nr[v * 3]; outNrm[o + 1] = nr[v * 3 + 1]; outNrm[o + 2] = nr[v * 3 + 2]
                outUv[(t * 3 + j) * 2] = uvPix[t * 6 + j * 2] / size
                outUv[(t * 3 + j) * 2 + 1] = uvPix[t * 6 + j * 2 + 1] / size
            }
        }
        return MeshData(outPos, IntArray(tCount * 3) { it }, null, outNrm, outUv, tex)
    }

    private fun chooseViews(mesh: MeshData, frames: KeyframeSource, labels: IntArray, progress: Progress) {
        val tCount = mesh.triangleCount
        val p = mesh.positions
        val idx = mesh.indices
        val vis = VisibilitySet(mesh, frames, progress = progress.sub(0f, 0.5f))
        val slots = 4
        val candK = IntArray(tCount * slots) { -1 }
        val candS = FloatArray(tCount * slots)
        var maxSharp = 1e-6f
        for (k in 0 until frames.count) maxSharp = maxOf(maxSharp, frames.sharpness(k))
        for (k in 0 until frames.count) {
            val view = vis.views[k]!!
            val zb = vis.buffers[k]!!
            val w = view.intrinsics.width; val h = view.intrinsics.height
            val margin = 2f
            val sharp = 0.3f + 0.7f * (frames.sharpness(k) / maxSharp).coerceIn(0f, 1f)
            val cxw = view.center[0]; val cyw = view.center[1]; val czw = view.center[2]
            Parallel.forRange(0, tCount, 1024) { from, to ->
                val pr = FloatArray(3)
                for (t in from until to) {
                    var ok = true
                    var dsum = 0f
                    for (j in 0 until 3) {
                        val v = idx[t * 3 + j]
                        if (!view.project(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], pr) ||
                            pr[0] < margin || pr[1] < margin || pr[0] > w - margin || pr[1] > h - margin ||
                            !zb.visible(pr[0], pr[1], pr[2])
                        ) { ok = false; break }
                        dsum += pr[2]
                    }
                    if (!ok) continue
                    val a = idx[t * 3] * 3; val b = idx[t * 3 + 1] * 3; val cc = idx[t * 3 + 2] * 3
                    val e1x = p[b] - p[a]; val e1y = p[b + 1] - p[a + 1]; val e1z = p[b + 2] - p[a + 2]
                    val e2x = p[cc] - p[a]; val e2y = p[cc + 1] - p[a + 1]; val e2z = p[cc + 2] - p[a + 2]
                    var nx = e1y * e2z - e1z * e2y; var ny = e1z * e2x - e1x * e2z; var nz = e1x * e2y - e1y * e2x
                    val nl = sqrt(nx * nx + ny * ny + nz * nz)
                    if (nl < 1e-20f) continue
                    nx /= nl; ny /= nl; nz /= nl
                    val gx = (p[a] + p[b] + p[cc]) / 3f; val gy = (p[a + 1] + p[b + 1] + p[cc + 1]) / 3f; val gz = (p[a + 2] + p[b + 2] + p[cc + 2]) / 3f
                    var dx = cxw - gx; var dy = cyw - gy; var dz = czw - gz
                    val dl = sqrt(dx * dx + dy * dy + dz * dz)
                    dx /= dl; dy /= dl; dz /= dl
                    val facing = nx * dx + ny * dy + nz * dz
                    if (facing < 0.2f) continue
                    val d = dsum / 3f
                    val score = facing * facing * sharp / (d * d)
                    // insert into the per-triangle top list
                    val base = t * slots
                    var pos = -1
                    for (s in 0 until slots) {
                        if (candK[base + s] < 0 || score > candS[base + s]) { pos = s; break }
                    }
                    if (pos < 0) continue
                    for (s in slots - 1 downTo pos + 1) { candK[base + s] = candK[base + s - 1]; candS[base + s] = candS[base + s - 1] }
                    candK[base + pos] = k; candS[base + pos] = score
                }
            }
            progress.report(0.5f + 0.4f * (k + 1) / frames.count, "views")
        }
        for (t in 0 until tCount) labels[t] = candK[t * slots]

        // Smooth the labelling: prefer the view most neighbours use when it is nearly as good.
        val nbr = triangleNeighbors(mesh)
        val lambda = 0.35f
        repeat(3) {
            for (t in 0 until tCount) {
                val best = candS[t * slots]
                if (candK[t * slots] < 0 || best <= 0f) continue
                var bestK = labels[t]; var bestV = -1f
                for (s in 0 until slots) {
                    val k = candK[t * slots + s]
                    if (k < 0) break
                    var agree = 0
                    for (e in 0 until 3) { val o = nbr[t * 3 + e]; if (o >= 0 && labels[o] == k) agree++ }
                    val v = candS[t * slots + s] / best + lambda * agree
                    if (v > bestV) { bestV = v; bestK = k }
                }
                labels[t] = bestK
            }
        }
        progress.report(1f, "views")
    }

    /** For each triangle edge, the index of the triangle across it (or -1). */
    fun triangleNeighbors(mesh: MeshData): IntArray {
        val idx = mesh.indices
        val tCount = mesh.triangleCount
        val n = mesh.vertexCount
        // bucket half-edges by their lower vertex (CSR), then match within each bucket
        val start = IntArray(n + 1)
        for (t in 0 until tCount) for (e in 0 until 3) {
            val a = idx[t * 3 + e]; val b = idx[t * 3 + (e + 1) % 3]
            start[minOf(a, b) + 1]++
        }
        for (v in 0 until n) start[v + 1] += start[v]
        val fill = start.copyOf()
        val other = IntArray(tCount * 3)
        val slot = IntArray(tCount * 3)
        for (t in 0 until tCount) for (e in 0 until 3) {
            val a = idx[t * 3 + e]; val b = idx[t * 3 + (e + 1) % 3]
            val lo = minOf(a, b)
            val pos = fill[lo]++
            other[pos] = maxOf(a, b)
            slot[pos] = t * 3 + e
        }
        val nbr = IntArray(tCount * 3) { -1 }
        for (v in 0 until n) {
            val s0 = start[v]; val s1 = start[v + 1]
            for (i in s0 until s1) {
                var match = -1; var count = 0
                for (j in s0 until s1) if (j != i && other[j] == other[i]) { match = j; count++ }
                if (count == 1) nbr[slot[i]] = slot[match] / 3
            }
        }
        return nbr
    }

    private fun exposureGain(list: IntList, p: FloatArray, idx: IntArray, vColors: IntArray, view: CameraView, img: RgbImage): FloatArray {
        var refR = 0.0; var refG = 0.0; var refB = 0.0
        var obsR = 0.0; var obsG = 0.0; var obsB = 0.0
        val pr = FloatArray(3)
        val step = maxOf(1, list.size / 4000)
        var n = 0
        while (n < list.size) {
            val t = list[n]
            n += step
            val a = idx[t * 3]; val b = idx[t * 3 + 1]; val c = idx[t * 3 + 2]
            val gx = (p[a * 3] + p[b * 3] + p[c * 3]) / 3f
            val gy = (p[a * 3 + 1] + p[b * 3 + 1] + p[c * 3 + 1]) / 3f
            val gz = (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3f
            if (!view.project(gx, gy, gz, pr)) continue
            val s = img.sample(pr[0], pr[1])
            if (s == 0) continue
            for (v in intArrayOf(a, b, c)) {
                refR += vColors[v] shr 16 and 0xFF; refG += vColors[v] shr 8 and 0xFF; refB += vColors[v] and 0xFF
            }
            obsR += 3 * (s shr 16 and 0xFF); obsG += 3 * (s shr 8 and 0xFF); obsB += 3 * (s and 0xFF)
        }
        fun g(r: Double, o: Double) = if (o < 1.0) 1f else (r / o).toFloat().coerceIn(0.65f, 1.55f)
        return floatArrayOf(g(refR, obsR), g(refG, obsG), g(refB, obsB))
    }

    private inline fun forEachTexel(t: Int, uvPix: FloatArray, cell: Int, body: (x: Int, y: Int, w0: Float, w1: Float, w2: Float) -> Unit) {
        val o = t * 6
        val ax = uvPix[o]; val ay = uvPix[o + 1]
        val bx = uvPix[o + 2]; val by = uvPix[o + 3]
        val cx = uvPix[o + 4]; val cy = uvPix[o + 5]
        val cellIndexX: Int
        val cellIndexY: Int
        // Recover the cell origin from the first corner.
        if (t % 2 == 0) { cellIndexX = (ax - 1f).toInt(); cellIndexY = (ay - 1f).toInt() } else { cellIndexX = (ax - cell + 1f).toInt(); cellIndexY = (ay - cell + 1f).toInt() }
        val area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        val inv = 1f / area
        for (ly in 0 until cell) {
            for (lx in 0 until cell) {
                val ownA = lx + ly + 1 <= cell
                if (ownA != (t % 2 == 0)) continue
                val sx = cellIndexX + lx + 0.5f
                val sy = cellIndexY + ly + 0.5f
                var w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * inv
                var w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * inv
                var w2 = 1f - w0 - w1
                if (w0 < 0f) w0 = 0f
                if (w1 < 0f) w1 = 0f
                if (w2 < 0f) w2 = 0f
                val s = w0 + w1 + w2
                body(cellIndexX + lx, cellIndexY + ly, w0 / s, w1 / s, w2 / s)
            }
        }
    }

    private fun bakeTriangleFromColors(t: Int, idx: IntArray, vColors: IntArray, uvPix: FloatArray, tex: RgbImage, cell: Int) {
        val ca = vColors[idx[t * 3]]; val cb = vColors[idx[t * 3 + 1]]; val cc = vColors[idx[t * 3 + 2]]
        forEachTexel(t, uvPix, cell) { x, y, w0, w1, w2 ->
            tex.pixels[y * tex.width + x] = mix(ca, cb, cc, w0, w1, w2)
        }
    }

    private fun bakeTriangleFromImage(
        t: Int, p: FloatArray, idx: IntArray, vColors: IntArray, uvPix: FloatArray, tex: RgbImage, cell: Int,
        view: CameraView, img: RgbImage, gain: FloatArray, pr: FloatArray,
    ) {
        val a = idx[t * 3]; val b = idx[t * 3 + 1]; val c = idx[t * 3 + 2]
        val ca = vColors[a]; val cb = vColors[b]; val cc = vColors[c]
        val gr = gain[0]; val gg = gain[1]; val gb = gain[2]
        forEachTexel(t, uvPix, cell) { x, y, w0, w1, w2 ->
            val px = p[a * 3] * w0 + p[b * 3] * w1 + p[c * 3] * w2
            val py = p[a * 3 + 1] * w0 + p[b * 3 + 1] * w1 + p[c * 3 + 1] * w2
            val pz = p[a * 3 + 2] * w0 + p[b * 3 + 2] * w1 + p[c * 3 + 2] * w2
            var col = 0
            if (view.project(px, py, pz, pr)) {
                val s = img.sample(pr[0], pr[1])
                if (s != 0) col = Colors.pack(((s shr 16 and 0xFF) * gr).toInt(), ((s shr 8 and 0xFF) * gg).toInt(), ((s and 0xFF) * gb).toInt())
            }
            if (col == 0) col = mix(ca, cb, cc, w0, w1, w2)
            tex.pixels[y * tex.width + x] = col
        }
    }

    private fun mix(a: Int, b: Int, c: Int, w0: Float, w1: Float, w2: Float): Int = Colors.pack(
        ((a shr 16 and 0xFF) * w0 + (b shr 16 and 0xFF) * w1 + (c shr 16 and 0xFF) * w2 + 0.5f).toInt(),
        ((a shr 8 and 0xFF) * w0 + (b shr 8 and 0xFF) * w1 + (c shr 8 and 0xFF) * w2 + 0.5f).toInt(),
        ((a and 0xFF) * w0 + (b and 0xFF) * w1 + (c and 0xFF) * w2 + 0.5f).toInt(),
    )
}
