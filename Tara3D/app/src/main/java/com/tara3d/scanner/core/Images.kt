package com.tara3d.scanner.core

/** Samples an image at sub-pixel coordinates. Returns 0xFFRRGGBB, or 0 when outside the image. */
interface ColorSampler {
    val width: Int
    val height: Int
    fun sample(x: Float, y: Float): Int
}

/** Packed ARGB image (row 0 = top). */
class RgbImage(override val width: Int, override val height: Int, val pixels: IntArray = IntArray(width * height)) : ColorSampler {
    init {
        require(pixels.size >= width * height) { "pixel buffer too small" }
    }

    operator fun get(x: Int, y: Int) = pixels[y * width + x]
    operator fun set(x: Int, y: Int, v: Int) { pixels[y * width + x] = v }

    /** Bilinear sample at pixel coordinates where pixel centres are at (i + 0.5, j + 0.5). */
    override fun sample(x: Float, y: Float): Int {
        val fx = x - 0.5f
        val fy = y - 0.5f
        if (fx < -0.5f || fy < -0.5f || fx > width - 0.5f || fy > height - 0.5f) return 0
        var x0 = fx.toInt(); if (fx < 0) x0 = -1
        var y0 = fy.toInt(); if (fy < 0) y0 = -1
        val ax = fx - x0
        val ay = fy - y0
        val xa = x0.coerceIn(0, width - 1); val xb = (x0 + 1).coerceIn(0, width - 1)
        val ya = y0.coerceIn(0, height - 1); val yb = (y0 + 1).coerceIn(0, height - 1)
        val p00 = pixels[ya * width + xa]; val p10 = pixels[ya * width + xb]
        val p01 = pixels[yb * width + xa]; val p11 = pixels[yb * width + xb]
        return Colors.bilerp(p00, p10, p01, p11, ax, ay)
    }
}

/** YUV_420_888 planes copied out of a camera image. */
class YuvImage(
    override val width: Int, override val height: Int,
    val y: ByteArray, val yRowStride: Int,
    val u: ByteArray, val v: ByteArray, val uvRowStride: Int, val uvPixelStride: Int,
) : ColorSampler {
    override fun sample(x: Float, y: Float): Int {
        val xi = x.toInt(); val yi = y.toInt()
        if (x < 0 || y < 0 || xi >= width || yi >= height) return 0
        return rgbAt(xi, yi)
    }

    fun luma(xi: Int, yi: Int): Int = this.y[yi * yRowStride + xi].toInt() and 0xFF

    fun rgbAt(xi: Int, yi: Int): Int {
        val yy = this.y[yi * yRowStride + xi].toInt() and 0xFF
        val uvIndex = (yi shr 1) * uvRowStride + (xi shr 1) * uvPixelStride
        val uu = (u[uvIndex].toInt() and 0xFF) - 128
        val vv = (v[uvIndex].toInt() and 0xFF) - 128
        return Colors.yuvToRgb(yy, uu, vv)
    }

    fun toRgb(): RgbImage {
        val out = RgbImage(width, height)
        Parallel.forRange(0, height, 16) { y0, y1 ->
            for (yy in y0 until y1) {
                val row = yy * width
                for (xx in 0 until width) out.pixels[row + xx] = rgbAt(xx, yy)
            }
        }
        return out
    }

    /** Variance of a Laplacian on a sub-sampled luma grid: a cheap sharpness score. */
    fun sharpness(step: Int = 4): Float {
        var sum = 0.0; var sum2 = 0.0; var n = 0
        var yy = step
        while (yy < height - step) {
            var xx = step
            while (xx < width - step) {
                val c = luma(xx, yy)
                val lap = 4 * c - luma(xx - 1, yy) - luma(xx + 1, yy) - luma(xx, yy - 1) - luma(xx, yy + 1)
                sum += lap; sum2 += lap.toDouble() * lap; n++
                xx += step
            }
            yy += step
        }
        if (n == 0) return 0f
        val mean = sum / n
        return (sum2 / n - mean * mean).toFloat()
    }
}

object Colors {
    fun yuvToRgb(y: Int, u: Int, v: Int): Int {
        var r = y + ((1436 * v) shr 10)
        var g = y - ((352 * u + 731 * v) shr 10)
        var b = y + ((1815 * u) shr 10)
        r = if (r < 0) 0 else if (r > 255) 255 else r
        g = if (g < 0) 0 else if (g > 255) 255 else g
        b = if (b < 0) 0 else if (b > 255) 255 else b
        return (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    }

    fun bilerp(p00: Int, p10: Int, p01: Int, p11: Int, ax: Float, ay: Float): Int {
        val w00 = (1 - ax) * (1 - ay); val w10 = ax * (1 - ay)
        val w01 = (1 - ax) * ay; val w11 = ax * ay
        val r = ((p00 shr 16 and 0xFF) * w00 + (p10 shr 16 and 0xFF) * w10 + (p01 shr 16 and 0xFF) * w01 + (p11 shr 16 and 0xFF) * w11 + 0.5f).toInt()
        val g = ((p00 shr 8 and 0xFF) * w00 + (p10 shr 8 and 0xFF) * w10 + (p01 shr 8 and 0xFF) * w01 + (p11 shr 8 and 0xFF) * w11 + 0.5f).toInt()
        val b = ((p00 and 0xFF) * w00 + (p10 and 0xFF) * w10 + (p01 and 0xFF) * w01 + (p11 and 0xFF) * w11 + 0.5f).toInt()
        return (0xFF shl 24) or (r.coerceIn(0, 255) shl 16) or (g.coerceIn(0, 255) shl 8) or b.coerceIn(0, 255)
    }

    fun pack(r: Int, g: Int, b: Int) = (0xFF shl 24) or (r.coerceIn(0, 255) shl 16) or (g.coerceIn(0, 255) shl 8) or b.coerceIn(0, 255)
    fun r(c: Int) = c shr 16 and 0xFF
    fun g(c: Int) = c shr 8 and 0xFF
    fun b(c: Int) = c and 0xFF

    private val srgbToLinearTable = FloatArray(256) { i ->
        val c = i / 255f
        if (c <= 0.04045f) c / 12.92f else Math.pow(((c + 0.055f) / 1.055f).toDouble(), 2.4).toFloat()
    }

    fun srgbToLinear(v: Int): Float = srgbToLinearTable[v and 0xFF]
}

/** Platform image encoding (Android Bitmap in the app, ImageIO in JVM tests). */
interface ImageCodec {
    fun encodeJpeg(image: RgbImage, quality: Int): ByteArray
    fun encodePng(image: RgbImage): ByteArray
    fun decode(bytes: ByteArray): RgbImage
}
