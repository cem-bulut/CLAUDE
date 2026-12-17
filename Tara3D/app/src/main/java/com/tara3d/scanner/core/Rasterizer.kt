package com.tara3d.scanner.core

import kotlin.math.ceil
import kotlin.math.floor

/** Software z-buffer used for visibility tests when projecting camera images onto a mesh. */
class DepthBuffer(val width: Int, val height: Int) {
    val depth = FloatArray(width * height) { Float.POSITIVE_INFINITY }

    fun at(x: Float, y: Float): Float {
        val xi = x.toInt(); val yi = y.toInt()
        if (x < 0 || y < 0 || xi >= width || yi >= height) return Float.NaN
        return depth[yi * width + xi]
    }

    /**
     * True when a point that projects to (x, y) at depth [d] is not hidden by the surface. Uses the
     * minimum over a 3x3 neighbourhood for robustness at silhouettes.
     */
    fun visible(x: Float, y: Float, d: Float, relTol: Float = 0.015f, absTol: Float = 0.003f): Boolean {
        val xi = x.toInt(); val yi = y.toInt()
        if (x < 0 || y < 0 || xi >= width || yi >= height) return false
        var best = Float.POSITIVE_INFINITY
        for (dy in -1..1) {
            val yy = yi + dy
            if (yy < 0 || yy >= height) continue
            for (dx in -1..1) {
                val xx = xi + dx
                if (xx < 0 || xx >= width) continue
                val z = depth[yy * width + xx]
                if (z < best) best = z
            }
        }
        if (best == Float.POSITIVE_INFINITY) return true
        return d <= best * (1f + relTol) + absTol
    }
}

object Rasterizer {
    /** Renders the depth of [mesh] as seen by [view] into a buffer of the view's resolution. */
    fun depthOf(mesh: MeshData, view: CameraView): DepthBuffer {
        val w = view.intrinsics.width; val h = view.intrinsics.height
        val buf = DepthBuffer(w, h)
        val n = mesh.vertexCount
        val proj = FloatArray(n * 3)
        val ok = BooleanArray(n)
        val tmp = FloatArray(3)
        val p = mesh.positions
        for (v in 0 until n) {
            if (view.project(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], tmp)) {
                proj[v * 3] = tmp[0]; proj[v * 3 + 1] = tmp[1]; proj[v * 3 + 2] = tmp[2]
                ok[v] = true
            }
        }
        val idx = mesh.indices
        val zb = buf.depth
        var t = 0
        while (t < idx.size) {
            val a = idx[t]; val b = idx[t + 1]; val c = idx[t + 2]
            t += 3
            if (!ok[a] || !ok[b] || !ok[c]) continue
            val ax = proj[a * 3]; val ay = proj[a * 3 + 1]; val az = 1f / proj[a * 3 + 2]
            val bx = proj[b * 3]; val by = proj[b * 3 + 1]; val bz = 1f / proj[b * 3 + 2]
            val cx = proj[c * 3]; val cy = proj[c * 3 + 1]; val cz = 1f / proj[c * 3 + 2]
            val minX = maxOf(0, floor(minOf(ax, bx, cx) - 0.5f).toInt())
            val maxX = minOf(w - 1, ceil(maxOf(ax, bx, cx) - 0.5f).toInt())
            val minY = maxOf(0, floor(minOf(ay, by, cy) - 0.5f).toInt())
            val maxY = minOf(h - 1, ceil(maxOf(ay, by, cy) - 0.5f).toInt())
            if (minX > maxX || minY > maxY) continue
            val area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
            if (kotlin.math.abs(area) < 1e-12f) continue
            val invArea = 1f / area
            for (py in minY..maxY) {
                val sy = py + 0.5f
                for (pxl in minX..maxX) {
                    val sx = pxl + 0.5f
                    val w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * invArea
                    val w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * invArea
                    val w2 = 1f - w0 - w1
                    if (w0 < -1e-4f || w1 < -1e-4f || w2 < -1e-4f) continue
                    val invZ = w0 * az + w1 * bz + w2 * cz
                    if (invZ <= 0f) continue
                    val z = 1f / invZ
                    val o = py * w + pxl
                    if (z < zb[o]) zb[o] = z
                }
            }
        }
        return buf
    }
}
