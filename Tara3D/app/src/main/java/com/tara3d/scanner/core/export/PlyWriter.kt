package com.tara3d.scanner.core.export

import com.tara3d.scanner.core.MeshData
import java.io.OutputStream

/** Binary little-endian PLY with normals and per-vertex colours (MeshLab, Blender, CloudCompare). */
object PlyWriter {
    fun write(mesh: MeshData, out: OutputStream, unit: LengthUnit = LengthUnit.METER) {
        val colors = mesh.resolvedVertexColors()
        val normals = mesh.normals
        val n = mesh.vertexCount
        val m = mesh.triangleCount
        val header = buildString {
            append("ply\nformat binary_little_endian 1.0\n")
            append("comment Created by Tara3D scanner, units: ${unit.label}\n")
            append("element vertex $n\n")
            append("property float x\nproperty float y\nproperty float z\n")
            if (normals != null) append("property float nx\nproperty float ny\nproperty float nz\n")
            append("property uchar red\nproperty uchar green\nproperty uchar blue\n")
            append("element face $m\n")
            append("property list uchar int vertex_indices\n")
            append("end_header\n")
        }
        val w = LeWriter(out)
        w.ascii(header)
        val p = mesh.positions
        val s = unit.scale
        for (v in 0 until n) {
            w.f32(p[v * 3] * s); w.f32(p[v * 3 + 1] * s); w.f32(p[v * 3 + 2] * s)
            if (normals != null) { w.f32(normals[v * 3]); w.f32(normals[v * 3 + 1]); w.f32(normals[v * 3 + 2]) }
            val c = colors[v]
            w.u8(c shr 16 and 0xFF); w.u8(c shr 8 and 0xFF); w.u8(c and 0xFF)
        }
        val idx = mesh.indices
        for (t in 0 until m) {
            w.u8(3); w.i32(idx[t * 3]); w.i32(idx[t * 3 + 1]); w.i32(idx[t * 3 + 2])
        }
        w.flush()
        out.flush()
    }

    /** Coloured point cloud (no faces), e.g. as an initial point set for Gaussian splatting. */
    fun writePoints(positions: FloatArray, colors: IntArray, out: OutputStream) {
        val n = colors.size
        val w = LeWriter(out)
        w.ascii(
            "ply\nformat binary_little_endian 1.0\nelement vertex $n\n" +
                "property float x\nproperty float y\nproperty float z\n" +
                "property uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n",
        )
        for (v in 0 until n) {
            w.f32(positions[v * 3]); w.f32(positions[v * 3 + 1]); w.f32(positions[v * 3 + 2])
            val c = colors[v]
            w.u8(c shr 16 and 0xFF); w.u8(c shr 8 and 0xFF); w.u8(c and 0xFF)
        }
        w.flush()
        out.flush()
    }
}
