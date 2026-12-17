package com.tara3d.scanner.core

/**
 * One level of Loop subdivision for a fixed topology, stored as linear stencils so it can be applied
 * every frame to a deforming mesh (e.g. the ARCore face mesh) at negligible cost.
 */
class SubdivisionLevel(
    val inCount: Int,
    val outCount: Int,
    private val rowStart: IntArray,
    private val cols: IntArray,
    private val weights: FloatArray,
    /** For texture coordinates: odd vertices are plain edge midpoints, even vertices are copied. */
    private val edgeEnds: IntArray,
    val triangles: IntArray,
) {
    fun apply(src: FloatArray, dst: FloatArray = FloatArray(outCount * 3)): FloatArray {
        for (r in 0 until outCount) {
            var x = 0f; var y = 0f; var z = 0f
            for (k in rowStart[r] until rowStart[r + 1]) {
                val c = cols[k] * 3; val w = weights[k]
                x += src[c] * w; y += src[c + 1] * w; z += src[c + 2] * w
            }
            dst[r * 3] = x; dst[r * 3 + 1] = y; dst[r * 3 + 2] = z
        }
        return dst
    }

    fun applyUv(src: FloatArray): FloatArray {
        val dst = FloatArray(outCount * 2)
        System.arraycopy(src, 0, dst, 0, inCount * 2)
        for (e in 0 until outCount - inCount) {
            val a = edgeEnds[e * 2]; val b = edgeEnds[e * 2 + 1]
            dst[(inCount + e) * 2] = (src[a * 2] + src[b * 2]) * 0.5f
            dst[(inCount + e) * 2 + 1] = (src[a * 2 + 1] + src[b * 2 + 1]) * 0.5f
        }
        return dst
    }
}

object LoopSubdivision {
    fun build(triangles: IntArray, vertexCount: Int): SubdivisionLevel {
        val edgeIndex = HashMap<Long, Int>()
        val ends = IntList(); val opp = IntList(); val oppCount = IntList()
        fun key(a: Int, b: Int) = (minOf(a, b).toLong() shl 32) or maxOf(a, b).toLong()
        val triEdges = IntArray(triangles.size)
        for (t in 0 until triangles.size / 3) {
            for (e in 0 until 3) {
                val a = triangles[t * 3 + e]; val b = triangles[t * 3 + (e + 1) % 3]; val c = triangles[t * 3 + (e + 2) % 3]
                val k = key(a, b)
                var ei = edgeIndex[k]
                if (ei == null) {
                    ei = oppCount.size
                    edgeIndex[k] = ei
                    ends.add(minOf(a, b)); ends.add(maxOf(a, b))
                    opp.add(c); opp.add(-1)
                    oppCount.add(1)
                } else {
                    if (oppCount[ei] == 1) opp[ei * 2 + 1] = c
                    oppCount[ei] = oppCount[ei] + 1
                }
                triEdges[t * 3 + e] = ei
            }
        }
        val edgeCount = oppCount.size
        val nbrs = Array(vertexCount) { LinkedHashSet<Int>() }
        val boundaryNbrs = Array(vertexCount) { ArrayList<Int>(2) }
        for (e in 0 until edgeCount) {
            val a = ends[e * 2]; val b = ends[e * 2 + 1]
            nbrs[a].add(b); nbrs[b].add(a)
            if (oppCount[e] == 1) { boundaryNbrs[a].add(b); boundaryNbrs[b].add(a) }
        }
        val rowStart = IntList(); val cols = IntList(); val w = FloatList()
        fun row(vararg pairs: Pair<Int, Float>) {
            rowStart.add(cols.size)
            for ((c, wt) in pairs) { cols.add(c); w.add(wt) }
        }
        // even (original) vertices
        for (v in 0 until vertexCount) {
            val bn = boundaryNbrs[v]
            if (bn.isNotEmpty()) {
                if (bn.size == 2) row(v to 0.75f, bn[0] to 0.125f, bn[1] to 0.125f) else row(v to 1f)
            } else {
                val n = nbrs[v].size
                if (n == 0) { row(v to 1f); continue }
                val beta = if (n == 3) 3f / 16f else 3f / (8f * n)
                rowStart.add(cols.size)
                cols.add(v); w.add(1f - n * beta)
                for (u in nbrs[v]) { cols.add(u); w.add(beta) }
            }
        }
        // odd (edge) vertices
        for (e in 0 until edgeCount) {
            val a = ends[e * 2]; val b = ends[e * 2 + 1]
            if (oppCount[e] == 2) row(a to 0.375f, b to 0.375f, opp[e * 2] to 0.125f, opp[e * 2 + 1] to 0.125f)
            else row(a to 0.5f, b to 0.5f)
        }
        rowStart.add(cols.size)
        val tris = IntList(triangles.size * 4)
        for (t in 0 until triangles.size / 3) {
            val a = triangles[t * 3]; val b = triangles[t * 3 + 1]; val c = triangles[t * 3 + 2]
            val eab = vertexCount + triEdges[t * 3]
            val ebc = vertexCount + triEdges[t * 3 + 1]
            val eca = vertexCount + triEdges[t * 3 + 2]
            tris.add3(a, eab, eca)
            tris.add3(eab, b, ebc)
            tris.add3(eca, ebc, c)
            tris.add3(eab, ebc, eca)
        }
        return SubdivisionLevel(vertexCount, vertexCount + edgeCount, rowStart.toArray(), cols.toArray(), w.toArray(), ends.toArray(), tris.toArray())
    }
}
