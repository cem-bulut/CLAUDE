package com.tara3d.scanner.core

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.util.zip.CRC32
import java.util.zip.DeflaterOutputStream
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** A coloured sphere observed by virtual cameras: ground truth for pipeline tests. */
class SyntheticScene(
    val cx: Float = 0f, val cy: Float = 0.1f, val cz: Float = 0f, val radius: Float = 0.1f,
) {
    fun expectedColor(nx: Float, ny: Float, nz: Float): Int =
        Colors.pack((128 + 120 * nx).toInt(), (128 + 120 * ny).toInt(), (128 + 120 * nz).toInt())

    fun lookAt(ex: Float, ey: Float, ez: Float): FloatArray {
        var fx = cx - ex; var fy = cy - ey; var fz = cz - ez
        var l = sqrt(fx * fx + fy * fy + fz * fz); fx /= l; fy /= l; fz /= l
        // right = f x up(0,1,0)
        var rx = -fz; var ry = 0f; var rz = fx
        l = sqrt(rx * rx + ry * ry + rz * rz); rx /= l; ry /= l; rz /= l
        val ux = ry * fz - rz * fy; val uy = rz * fx - rx * fz; val uz = rx * fy - ry * fx
        return floatArrayOf(rx, ry, rz, 0f, ux, uy, uz, 0f, -fx, -fy, -fz, 0f, ex, ey, ez, 1f)
    }

    fun cameras(count: Int, distance: Float, elevationsDeg: FloatArray): List<FloatArray> {
        val out = ArrayList<FloatArray>()
        for (e in elevationsDeg) {
            val el = Math.toRadians(e.toDouble())
            for (i in 0 until count) {
                val az = 2 * Math.PI * i / count + el
                val ex = cx + (distance * cos(el) * sin(az)).toFloat()
                val ey = cy + (distance * sin(el)).toFloat()
                val ez = cz + (distance * cos(el) * cos(az)).toFloat()
                out.add(lookAt(ex, ey, ez))
            }
        }
        return out
    }

    /** Ray-sphere hit; returns the hit distance along the ray or -1. */
    private fun hit(ox: Float, oy: Float, oz: Float, dx: Float, dy: Float, dz: Float): Float {
        val lx = ox - cx; val ly = oy - cy; val lz = oz - cz
        val b = lx * dx + ly * dy + lz * dz
        val c = lx * lx + ly * ly + lz * lz - radius * radius
        val disc = b * b - c
        if (disc < 0) return -1f
        val t = -b - sqrt(disc)
        return if (t > 0) t else -1f
    }

    fun render(pose: FloatArray, intr: Intrinsics, wantColor: Boolean): Pair<FloatArray, RgbImage?> {
        val depth = FloatArray(intr.width * intr.height)
        val img = if (wantColor) RgbImage(intr.width, intr.height) else null
        val ox = pose[12]; val oy = pose[13]; val oz = pose[14]
        for (v in 0 until intr.height) for (u in 0 until intr.width) {
            // camera-space ray through the pixel centre
            val xc = (u + 0.5f - intr.cx) / intr.fx
            val yc = (intr.cy - (v + 0.5f)) / intr.fy
            val zc = -1f
            var dx = pose[0] * xc + pose[4] * yc + pose[8] * zc
            var dy = pose[1] * xc + pose[5] * yc + pose[9] * zc
            var dz = pose[2] * xc + pose[6] * yc + pose[10] * zc
            val l = sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l
            val t = hit(ox, oy, oz, dx, dy, dz)
            if (t < 0) { img?.set(u, v, 0xFF202020.toInt()); continue }
            depth[v * intr.width + u] = t / l // z-depth: t along unit ray, l = |(xc,yc,-1)|
            if (img != null) {
                val hx = ox + dx * t - cx; val hy = oy + dy * t - cy; val hz = oz + dz * t - cz
                img[u, v] = expectedColor(hx / radius, hy / radius, hz / radius)
            }
        }
        return depth to img
    }
}

/** Test codec: a tiny pure-Kotlin PNG encoder (the JVM test classpath has no ImageIO). */
class ImageIoCodec : ImageCodec {
    override fun encodeJpeg(image: RgbImage, quality: Int): ByteArray = encodePng(image)
    override fun encodePng(image: RgbImage): ByteArray {
        val raw = ByteArrayOutputStream()
        DeflaterOutputStream(raw).use { z ->
            val row = ByteArray(1 + image.width * 3)
            for (y in 0 until image.height) {
                row[0] = 0
                for (x in 0 until image.width) {
                    val c = image[x, y]
                    row[1 + x * 3] = (c shr 16).toByte(); row[2 + x * 3] = (c shr 8).toByte(); row[3 + x * 3] = c.toByte()
                }
                z.write(row)
            }
        }
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x89.toByte(), 'P'.code.toByte(), 'N'.code.toByte(), 'G'.code.toByte(), 13, 10, 26, 10))
        fun chunk(type: String, data: ByteArray) {
            val d = DataOutputStream(out)
            d.writeInt(data.size)
            val t = type.toByteArray(Charsets.US_ASCII)
            d.write(t); d.write(data)
            val crc = CRC32(); crc.update(t); crc.update(data)
            d.writeInt(crc.value.toInt())
        }
        val ihdr = ByteArrayOutputStream()
        DataOutputStream(ihdr).apply { writeInt(image.width); writeInt(image.height); writeByte(8); writeByte(2); writeByte(0); writeByte(0); writeByte(0) }
        chunk("IHDR", ihdr.toByteArray())
        chunk("IDAT", raw.toByteArray())
        chunk("IEND", ByteArray(0))
        return out.toByteArray()
    }
    override fun decode(bytes: ByteArray): RgbImage = throw UnsupportedOperationException()
}
