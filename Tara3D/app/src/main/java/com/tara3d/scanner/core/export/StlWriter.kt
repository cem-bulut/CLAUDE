package com.tara3d.scanner.core.export

import com.tara3d.scanner.core.MeshData
import java.io.OutputStream
import kotlin.math.sqrt

/** Binary STL (geometry only), typically in millimetres for 3D printing. */
object StlWriter {
    fun write(mesh: MeshData, out: OutputStream, unit: LengthUnit = LengthUnit.MILLIMETER) {
        val w = LeWriter(out)
        val header = ByteArray(80)
        val text = "Tara3D scan, units: ${unit.label}".toByteArray(Charsets.US_ASCII)
        System.arraycopy(text, 0, header, 0, minOf(80, text.size))
        w.bytes(header)
        val m = mesh.triangleCount
        w.i32(m)
        val p = mesh.positions
        val idx = mesh.indices
        val s = unit.scale
        for (t in 0 until m) {
            val a = idx[t * 3] * 3; val b = idx[t * 3 + 1] * 3; val c = idx[t * 3 + 2] * 3
            val e1x = p[b] - p[a]; val e1y = p[b + 1] - p[a + 1]; val e1z = p[b + 2] - p[a + 2]
            val e2x = p[c] - p[a]; val e2y = p[c + 1] - p[a + 1]; val e2z = p[c + 2] - p[a + 2]
            var nx = e1y * e2z - e1z * e2y; var ny = e1z * e2x - e1x * e2z; var nz = e1x * e2y - e1y * e2x
            val l = sqrt(nx * nx + ny * ny + nz * nz)
            if (l > 0f) { nx /= l; ny /= l; nz /= l }
            w.f32(nx); w.f32(ny); w.f32(nz)
            for (v in intArrayOf(a, b, c)) { w.f32(p[v] * s); w.f32(p[v + 1] * s); w.f32(p[v + 2] * s) }
            w.u16(0)
        }
        w.flush()
        out.flush()
    }
}
