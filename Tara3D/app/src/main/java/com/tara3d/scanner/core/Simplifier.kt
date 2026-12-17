package com.tara3d.scanner.core

import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * Quadric error metric mesh simplification (iterative threshold variant in the style of
 * "Fast Quadric Mesh Simplification"). Vertex colours are carried along by averaging.
 * Not suitable for meshes with UVs (the scanner bakes textures after simplifying).
 */
class Simplifier(mesh: MeshData) {
    private var vCount = mesh.vertexCount
    private val px: DoubleArray
    private val py: DoubleArray
    private val pz: DoubleArray
    private val q: DoubleArray
    private val tstart: IntArray
    private val tcount: IntArray
    private val border: BooleanArray
    private val vr: FloatArray
    private val vg: FloatArray
    private val vb: FloatArray
    private val mass: FloatArray
    private val hasColor = mesh.colors != null

    private var tCount = mesh.triangleCount
    private var tv: IntArray = mesh.indices.copyOf()
    private var terr = FloatArray(tCount * 4)
    private var deleted = BooleanArray(tCount)
    private var dirty = BooleanArray(tCount)
    private var tn = FloatArray(tCount * 3)

    private var refTid = IntList(tCount * 3)
    private var refTv = IntList(tCount * 3)

    private val scale: Double
    private val offX: Double
    private val offY: Double
    private val offZ: Double

    init {
        val b = mesh.bounds()
        val ext = b.maxExtent.toDouble()
        scale = if (ext > 0) 1.0 / ext else 1.0
        offX = b.centerX.toDouble(); offY = b.centerY.toDouble(); offZ = b.centerZ.toDouble()
        px = DoubleArray(vCount) { (mesh.positions[it * 3] - offX) * scale }
        py = DoubleArray(vCount) { (mesh.positions[it * 3 + 1] - offY) * scale }
        pz = DoubleArray(vCount) { (mesh.positions[it * 3 + 2] - offZ) * scale }
        q = DoubleArray(vCount * 10)
        tstart = IntArray(vCount)
        tcount = IntArray(vCount)
        border = BooleanArray(vCount)
        val c = mesh.colors
        vr = FloatArray(vCount) { if (c != null) (c[it] shr 16 and 0xFF).toFloat() else 0f }
        vg = FloatArray(vCount) { if (c != null) (c[it] shr 8 and 0xFF).toFloat() else 0f }
        vb = FloatArray(vCount) { if (c != null) (c[it] and 0xFF).toFloat() else 0f }
        mass = FloatArray(vCount) { 1f }
    }

    fun simplify(targetTriangles: Int, aggressiveness: Double = 7.0, progress: Progress = Progress.NONE): MeshData {
        var deletedTriangles = 0
        val startCount = tCount
        val del0 = IntList(64)
        val del1 = IntList(64)
        val p = DoubleArray(3)
        for (iteration in 0 until 120) {
            if (tCount - deletedTriangles <= targetTriangles) break
            if (iteration % 5 == 0) {
                updateMesh(iteration)
                deletedTriangles = 0
            }
            java.util.Arrays.fill(dirty, 0, tCount, false)
            val threshold = 1e-9 * (iteration + 3.0).pow(aggressiveness)
            for (i in 0 until tCount) {
                if (terr[i * 4 + 3] > threshold || deleted[i] || dirty[i]) continue
                for (j in 0 until 3) {
                    if (terr[i * 4 + j] >= threshold) continue
                    val i0 = tv[i * 3 + j]
                    val i1 = tv[i * 3 + (j + 1) % 3]
                    if (border[i0] != border[i1]) continue
                    calculateError(i0, i1, p)
                    del0.truncate(0); repeat(tcount[i0]) { del0.add(0) }
                    del1.truncate(0); repeat(tcount[i1]) { del1.add(0) }
                    if (flipped(p, i0, i1, del0)) continue
                    if (flipped(p, i1, i0, del1)) continue

                    // collapse i1 into i0
                    px[i0] = p[0]; py[i0] = p[1]; pz[i0] = p[2]
                    for (k in 0 until 10) q[i0 * 10 + k] += q[i1 * 10 + k]
                    if (hasColor) {
                        val m0 = mass[i0]; val m1 = mass[i1]; val mt = m0 + m1
                        vr[i0] = (vr[i0] * m0 + vr[i1] * m1) / mt
                        vg[i0] = (vg[i0] * m0 + vg[i1] * m1) / mt
                        vb[i0] = (vb[i0] * m0 + vb[i1] * m1) / mt
                        mass[i0] = mt
                    }
                    val ts = refTid.size
                    deletedTriangles += updateTriangles(i0, i0, del0)
                    deletedTriangles += updateTriangles(i0, i1, del1)
                    val newCount = refTid.size - ts
                    if (newCount <= tcount[i0]) {
                        // reuse the old slot
                        for (k in 0 until newCount) {
                            refTid[tstart[i0] + k] = refTid[ts + k]
                            refTv[tstart[i0] + k] = refTv[ts + k]
                        }
                        refTid.truncate(ts); refTv.truncate(ts)
                    } else {
                        tstart[i0] = ts
                    }
                    tcount[i0] = newCount
                    break
                }
                if (tCount - deletedTriangles <= targetTriangles) break
            }
            progress.report(((startCount - (tCount - deletedTriangles)).toFloat() / maxOf(1, startCount - targetTriangles)).coerceIn(0f, 1f), "simplify")
        }
        return compactMesh()
    }

    private fun flipped(p: DoubleArray, i0: Int, i1: Int, del: IntList): Boolean {
        for (k in 0 until tcount[i0]) {
            val t = refTid[tstart[i0] + k]
            if (deleted[t]) continue
            val s = refTv[tstart[i0] + k]
            val id1 = tv[t * 3 + (s + 1) % 3]
            val id2 = tv[t * 3 + (s + 2) % 3]
            if (id1 == i1 || id2 == i1) {
                del[k] = 1
                continue
            }
            var d1x = px[id1] - p[0]; var d1y = py[id1] - p[1]; var d1z = pz[id1] - p[2]
            var l = sqrt(d1x * d1x + d1y * d1y + d1z * d1z); if (l > 0) { d1x /= l; d1y /= l; d1z /= l }
            var d2x = px[id2] - p[0]; var d2y = py[id2] - p[1]; var d2z = pz[id2] - p[2]
            l = sqrt(d2x * d2x + d2y * d2y + d2z * d2z); if (l > 0) { d2x /= l; d2y /= l; d2z /= l }
            if (abs(d1x * d2x + d1y * d2y + d1z * d2z) > 0.999) return true
            var nx = d1y * d2z - d1z * d2y
            var ny = d1z * d2x - d1x * d2z
            var nz = d1x * d2y - d1y * d2x
            l = sqrt(nx * nx + ny * ny + nz * nz); if (l > 0) { nx /= l; ny /= l; nz /= l }
            del[k] = 0
            if (nx * tn[t * 3] + ny * tn[t * 3 + 1] + nz * tn[t * 3 + 2] < 0.2) return true
        }
        return false
    }

    /** Re-points the triangles of [v] to [i0]; returns the number of triangles deleted. */
    private fun updateTriangles(i0: Int, v: Int, del: IntList): Int {
        var removed = 0
        val p = DoubleArray(3)
        val start = tstart[v]
        val count = tcount[v]
        for (k in 0 until count) {
            val t = refTid[start + k]
            val tvx = refTv[start + k]
            if (deleted[t]) continue
            if (del[k] == 1) {
                deleted[t] = true
                removed++
                continue
            }
            tv[t * 3 + tvx] = i0
            dirty[t] = true
            val e0 = calculateError(tv[t * 3], tv[t * 3 + 1], p)
            val e1 = calculateError(tv[t * 3 + 1], tv[t * 3 + 2], p)
            val e2 = calculateError(tv[t * 3 + 2], tv[t * 3], p)
            terr[t * 4] = e0.toFloat(); terr[t * 4 + 1] = e1.toFloat(); terr[t * 4 + 2] = e2.toFloat()
            terr[t * 4 + 3] = minOf(e0, minOf(e1, e2)).toFloat()
            refTid.add(t); refTv.add(tvx)
        }
        return removed
    }

    private fun updateMesh(iteration: Int) {
        if (iteration > 0) {
            var dst = 0
            for (i in 0 until tCount) {
                if (deleted[i]) continue
                if (dst != i) {
                    tv[dst * 3] = tv[i * 3]; tv[dst * 3 + 1] = tv[i * 3 + 1]; tv[dst * 3 + 2] = tv[i * 3 + 2]
                    for (k in 0 until 4) terr[dst * 4 + k] = terr[i * 4 + k]
                    tn[dst * 3] = tn[i * 3]; tn[dst * 3 + 1] = tn[i * 3 + 1]; tn[dst * 3 + 2] = tn[i * 3 + 2]
                }
                deleted[dst] = false
                dst++
            }
            tCount = dst
        }
        if (iteration == 0) {
            java.util.Arrays.fill(q, 0.0)
            for (i in 0 until tCount) {
                val a = tv[i * 3]; val b = tv[i * 3 + 1]; val c = tv[i * 3 + 2]
                val e1x = px[b] - px[a]; val e1y = py[b] - py[a]; val e1z = pz[b] - pz[a]
                val e2x = px[c] - px[a]; val e2y = py[c] - py[a]; val e2z = pz[c] - pz[a]
                var nx = e1y * e2z - e1z * e2y
                var ny = e1z * e2x - e1x * e2z
                var nz = e1x * e2y - e1y * e2x
                val l = sqrt(nx * nx + ny * ny + nz * nz)
                if (l > 0) { nx /= l; ny /= l; nz /= l }
                tn[i * 3] = nx.toFloat(); tn[i * 3 + 1] = ny.toFloat(); tn[i * 3 + 2] = nz.toFloat()
                val d = -(nx * px[a] + ny * py[a] + nz * pz[a])
                for (v in intArrayOf(a, b, c)) addPlane(v, nx, ny, nz, d)
            }
            val p = DoubleArray(3)
            for (i in 0 until tCount) {
                val e0 = calculateError(tv[i * 3], tv[i * 3 + 1], p)
                val e1 = calculateError(tv[i * 3 + 1], tv[i * 3 + 2], p)
                val e2 = calculateError(tv[i * 3 + 2], tv[i * 3], p)
                terr[i * 4] = e0.toFloat(); terr[i * 4 + 1] = e1.toFloat(); terr[i * 4 + 2] = e2.toFloat()
                terr[i * 4 + 3] = minOf(e0, minOf(e1, e2)).toFloat()
            }
        }
        // reference lists
        java.util.Arrays.fill(tstart, 0, vCount, 0)
        java.util.Arrays.fill(tcount, 0, vCount, 0)
        for (i in 0 until tCount * 3) tcount[tv[i]]++
        var ts = 0
        for (v in 0 until vCount) { tstart[v] = ts; ts += tcount[v]; tcount[v] = 0 }
        refTid = IntList(tCount * 3 + 16)
        refTv = IntList(tCount * 3 + 16)
        refTid.truncate(0); refTv.truncate(0)
        repeat(tCount * 3) { refTid.add(0); refTv.add(0) }
        for (i in 0 until tCount) {
            for (j in 0 until 3) {
                val v = tv[i * 3 + j]
                val slot = tstart[v] + tcount[v]
                refTid[slot] = i
                refTv[slot] = j
                tcount[v]++
            }
        }
        if (iteration == 0) {
            // A vertex is on the border if one of its neighbours appears in only one of its triangles.
            java.util.Arrays.fill(border, false)
            val ids = IntList(32)
            val counts = IntList(32)
            for (v in 0 until vCount) {
                ids.truncate(0); counts.truncate(0)
                for (k in 0 until tcount[v]) {
                    val t = refTid[tstart[v] + k]
                    for (j in 0 until 3) {
                        val id = tv[t * 3 + j]
                        var o = 0
                        while (o < ids.size && ids[o] != id) o++
                        if (o == ids.size) { ids.add(id); counts.add(1) } else counts[o] = counts[o] + 1
                    }
                }
                for (o in 0 until ids.size) if (counts[o] == 1) border[ids[o]] = true
            }
        }
    }

    private fun addPlane(v: Int, a: Double, b: Double, c: Double, d: Double) {
        val o = v * 10
        q[o] += a * a; q[o + 1] += a * b; q[o + 2] += a * c; q[o + 3] += a * d
        q[o + 4] += b * b; q[o + 5] += b * c; q[o + 6] += b * d
        q[o + 7] += c * c; q[o + 8] += c * d
        q[o + 9] += d * d
    }

    private val qs = DoubleArray(10)

    private fun det(m: DoubleArray, a11: Int, a12: Int, a13: Int, a21: Int, a22: Int, a23: Int, a31: Int, a32: Int, a33: Int): Double =
        m[a11] * m[a22] * m[a33] + m[a13] * m[a21] * m[a32] + m[a12] * m[a23] * m[a31] -
            m[a13] * m[a22] * m[a31] - m[a11] * m[a23] * m[a32] - m[a12] * m[a21] * m[a33]

    private fun vertexError(m: DoubleArray, x: Double, y: Double, z: Double): Double =
        m[0] * x * x + 2 * m[1] * x * y + 2 * m[2] * x * z + 2 * m[3] * x + m[4] * y * y +
            2 * m[5] * y * z + 2 * m[6] * y + m[7] * z * z + 2 * m[8] * z + m[9]

    private fun calculateError(v1: Int, v2: Int, out: DoubleArray): Double {
        val m = qs
        for (k in 0 until 10) m[k] = q[v1 * 10 + k] + q[v2 * 10 + k]
        val bothBorder = border[v1] && border[v2]
        val d = det(m, 0, 1, 2, 1, 4, 5, 2, 5, 7)
        if (abs(d) > 1e-15 && !bothBorder) {
            out[0] = -1 / d * det(m, 1, 2, 3, 4, 5, 6, 5, 7, 8)
            out[1] = 1 / d * det(m, 0, 2, 3, 1, 5, 6, 2, 7, 8)
            out[2] = -1 / d * det(m, 0, 1, 3, 1, 4, 6, 2, 5, 8)
            // guard against far-away solutions on nearly flat regions
            val mx = (px[v1] + px[v2]) * 0.5; val my = (py[v1] + py[v2]) * 0.5; val mz = (pz[v1] + pz[v2]) * 0.5
            val ex = px[v1] - px[v2]; val ey = py[v1] - py[v2]; val ez = pz[v1] - pz[v2]
            val lim = (ex * ex + ey * ey + ez * ez) * 4.0
            val ox = out[0] - mx; val oy = out[1] - my; val oz = out[2] - mz
            if (ox * ox + oy * oy + oz * oz <= lim) return vertexError(m, out[0], out[1], out[2])
        }
        val e1 = vertexError(m, px[v1], py[v1], pz[v1])
        val e2 = vertexError(m, px[v2], py[v2], pz[v2])
        val mx = (px[v1] + px[v2]) * 0.5; val my = (py[v1] + py[v2]) * 0.5; val mz = (pz[v1] + pz[v2]) * 0.5
        val e3 = vertexError(m, mx, my, mz)
        val e = minOf(e1, minOf(e2, e3))
        when (e) {
            e1 -> { out[0] = px[v1]; out[1] = py[v1]; out[2] = pz[v1] }
            e2 -> { out[0] = px[v2]; out[1] = py[v2]; out[2] = pz[v2] }
            else -> { out[0] = mx; out[1] = my; out[2] = mz }
        }
        return e
    }

    private fun compactMesh(): MeshData {
        val remap = IntArray(vCount) { -1 }
        val tris = IntList(tCount * 3)
        for (i in 0 until tCount) {
            if (deleted[i]) continue
            val a = tv[i * 3]; val b = tv[i * 3 + 1]; val c = tv[i * 3 + 2]
            if (a == b || b == c || a == c) continue
            tris.add3(a, b, c)
        }
        var n = 0
        for (k in 0 until tris.size) { val v = tris[k]; if (remap[v] < 0) remap[v] = n++ }
        val pos = FloatArray(n * 3)
        val col = if (hasColor) IntArray(n) else null
        for (v in 0 until vCount) {
            val r = remap[v]
            if (r < 0) continue
            pos[r * 3] = (px[v] / scale + offX).toFloat()
            pos[r * 3 + 1] = (py[v] / scale + offY).toFloat()
            pos[r * 3 + 2] = (pz[v] / scale + offZ).toFloat()
            if (col != null) col[r] = Colors.pack(vr[v].toInt(), vg[v].toInt(), vb[v].toInt())
        }
        val idx = IntArray(tris.size) { remap[tris[it]] }
        val out = MeshData(pos, idx, col)
        out.computeNormals()
        return out
    }

    companion object {
        fun simplify(mesh: MeshData, targetTriangles: Int, progress: Progress = Progress.NONE): MeshData {
            if (mesh.triangleCount <= targetTriangles) return mesh.copy().also { if (it.normals == null) it.computeNormals() }
            return Simplifier(mesh).simplify(targetTriangles, progress = progress)
        }
    }
}
