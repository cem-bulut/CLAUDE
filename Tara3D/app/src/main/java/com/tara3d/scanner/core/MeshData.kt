package com.tara3d.scanner.core

import kotlin.math.sqrt

/**
 * Indexed triangle mesh. Units are metres, Y is up.
 * UVs follow the glTF convention: (0,0) is the top-left corner of the texture image.
 */
class MeshData(
    var positions: FloatArray,
    var indices: IntArray,
    var colors: IntArray? = null,
    var normals: FloatArray? = null,
    var uvs: FloatArray? = null,
    var texture: RgbImage? = null,
) {
    val vertexCount get() = positions.size / 3
    val triangleCount get() = indices.size / 3

    fun bounds(): Bounds {
        val b = Bounds()
        val p = positions
        var i = 0
        while (i < p.size) { b.add(p[i], p[i + 1], p[i + 2]); i += 3 }
        return b
    }

    fun copy() = MeshData(
        positions.copyOf(), indices.copyOf(), colors?.copyOf(), normals?.copyOf(), uvs?.copyOf(),
        texture?.let { RgbImage(it.width, it.height, it.pixels.copyOf()) },
    )

    /** Area-weighted vertex normals. */
    fun computeNormals() {
        val n = FloatArray(positions.size)
        val p = positions
        val idx = indices
        var t = 0
        while (t < idx.size) {
            val a = idx[t] * 3; val b = idx[t + 1] * 3; val c = idx[t + 2] * 3
            val e1x = p[b] - p[a]; val e1y = p[b + 1] - p[a + 1]; val e1z = p[b + 2] - p[a + 2]
            val e2x = p[c] - p[a]; val e2y = p[c + 1] - p[a + 1]; val e2z = p[c + 2] - p[a + 2]
            val nx = e1y * e2z - e1z * e2y
            val ny = e1z * e2x - e1x * e2z
            val nz = e1x * e2y - e1y * e2x
            n[a] += nx; n[a + 1] += ny; n[a + 2] += nz
            n[b] += nx; n[b + 1] += ny; n[b + 2] += nz
            n[c] += nx; n[c + 1] += ny; n[c + 2] += nz
            t += 3
        }
        var i = 0
        while (i < n.size) {
            val l = sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2])
            if (l > 1e-20f) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l } else { n[i] = 0f; n[i + 1] = 1f; n[i + 2] = 0f }
            i += 3
        }
        normals = n
    }

    /** Colour per vertex: vertex colours, else texture lookup at the vertex UV, else light grey. */
    fun resolvedVertexColors(): IntArray {
        colors?.let { return it }
        val tex = texture
        val uv = uvs
        if (tex != null && uv != null) {
            return IntArray(vertexCount) { i -> tex.sample(uv[i * 2] * tex.width, uv[i * 2 + 1] * tex.height).let { c -> if (c == 0) 0xFFBBBBBB.toInt() else c } }
        }
        return IntArray(vertexCount) { 0xFFBBBBBB.toInt() }
    }
}
