package com.tara3d.scanner.core.export

import com.tara3d.scanner.core.MeshData
import java.io.OutputStream
import java.io.OutputStreamWriter

/**
 * Wavefront OBJ. With a texture, writes `vt` (OBJ uses a bottom-left UV origin) and references a
 * material library; without one, writes per-vertex colours as the widely supported `v x y z r g b`.
 */
object ObjWriter {
    fun write(mesh: MeshData, out: OutputStream, unit: LengthUnit = LengthUnit.METER, mtlFileName: String? = null) {
        val writer = OutputStreamWriter(out, Charsets.UTF_8).buffered(1 shl 16)
        val sb = StringBuilder(1 shl 16)
        fun flushIfBig() { if (sb.length > 60000) { writer.write(sb.toString()); sb.setLength(0) } }
        sb.append("# Created by Tara3D scanner\n# units: ").append(unit.label).append('\n')
        sb.append("# vertices: ").append(mesh.vertexCount).append(", triangles: ").append(mesh.triangleCount).append('\n')
        val textured = mesh.uvs != null && mtlFileName != null
        if (textured) sb.append("mtllib ").append(mtlFileName).append('\n')
        val p = mesh.positions
        val s = unit.scale
        val colors = if (textured) null else mesh.resolvedVertexColors()
        for (v in 0 until mesh.vertexCount) {
            sb.append("v ")
            Num.append(sb, p[v * 3] * s); sb.append(' ')
            Num.append(sb, p[v * 3 + 1] * s); sb.append(' ')
            Num.append(sb, p[v * 3 + 2] * s)
            if (colors != null) {
                val c = colors[v]
                sb.append(' '); Num.append(sb, (c shr 16 and 0xFF) / 255f, 4)
                sb.append(' '); Num.append(sb, (c shr 8 and 0xFF) / 255f, 4)
                sb.append(' '); Num.append(sb, (c and 0xFF) / 255f, 4)
            }
            sb.append('\n')
            flushIfBig()
        }
        val uv = mesh.uvs
        if (textured && uv != null) {
            for (v in 0 until mesh.vertexCount) {
                sb.append("vt "); Num.append(sb, uv[v * 2]); sb.append(' '); Num.append(sb, 1f - uv[v * 2 + 1]); sb.append('\n')
                flushIfBig()
            }
        }
        val nr = mesh.normals
        if (nr != null) {
            for (v in 0 until mesh.vertexCount) {
                sb.append("vn "); Num.append(sb, nr[v * 3], 4); sb.append(' '); Num.append(sb, nr[v * 3 + 1], 4); sb.append(' '); Num.append(sb, nr[v * 3 + 2], 4); sb.append('\n')
                flushIfBig()
            }
        }
        if (textured) sb.append("usemtl scan_material\n")
        sb.append("s 1\n")
        val idx = mesh.indices
        for (t in 0 until mesh.triangleCount) {
            sb.append('f')
            for (j in 0 until 3) {
                val i = idx[t * 3 + j] + 1
                sb.append(' ').append(i)
                if (textured && nr != null) sb.append('/').append(i).append('/').append(i)
                else if (textured) sb.append('/').append(i)
                else if (nr != null) sb.append("//").append(i)
            }
            sb.append('\n')
            flushIfBig()
        }
        writer.write(sb.toString())
        writer.flush()
    }

    fun material(textureFileName: String): String =
        "# Created by Tara3D scanner\nnewmtl scan_material\nKa 1.000 1.000 1.000\nKd 1.000 1.000 1.000\n" +
            "Ks 0.000 0.000 0.000\nNs 1.0\nd 1.0\nillum 1\nmap_Kd $textureFileName\n"
}
