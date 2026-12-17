package com.tara3d.scanner.core

import kotlin.math.abs
import kotlin.math.floor

/** A depth map in metres (0 = no measurement) with its calibration and pose. */
class DepthFrame(
    val width: Int,
    val height: Int,
    val depth: FloatArray,
    /** Per-pixel confidence in 0..1, or null when every pixel is equally trusted. */
    val confidence: FloatArray?,
    val intrinsics: Intrinsics,
    val worldFromCam: FloatArray,
) {
    fun validRange(): FloatArray? {
        var mn = Float.MAX_VALUE; var mx = 0f
        for (d in depth) if (d > 0f) { if (d < mn) mn = d; if (d > mx) mx = d }
        return if (mx <= 0f) null else floatArrayOf(mn, mx)
    }

    fun validFraction(): Float {
        var c = 0
        for (d in depth) if (d > 0f) c++
        return c.toFloat() / depth.size
    }
}

object DepthFilter {
    /**
     * Invalidates "flying pixels" on depth discontinuities: a pixel is dropped when one of its
     * 4-neighbours differs by more than [relative] of its depth. Also clamps to [minDepth, maxDepth].
     */
    fun clean(frame: DepthFrame, relative: Float = 0.05f, minDepth: Float = 0.1f, maxDepth: Float = 4f): DepthFrame {
        val w = frame.width; val h = frame.height
        val src = frame.depth
        val out = FloatArray(src.size)
        for (y in 0 until h) {
            for (x in 0 until w) {
                val i = y * w + x
                val d = src[i]
                if (d < minDepth || d > maxDepth) continue
                val lim = d * relative
                var ok = true
                if (x > 0) { val n = src[i - 1]; if (n <= 0f || abs(n - d) > lim) ok = false }
                if (ok && x < w - 1) { val n = src[i + 1]; if (n <= 0f || abs(n - d) > lim) ok = false }
                if (ok && y > 0) { val n = src[i - w]; if (n <= 0f || abs(n - d) > lim) ok = false }
                if (ok && y < h - 1) { val n = src[i + w]; if (n <= 0f || abs(n - d) > lim) ok = false }
                if (ok) out[i] = d
            }
        }
        return DepthFrame(w, h, out, frame.confidence, frame.intrinsics, frame.worldFromCam)
    }
}

/**
 * Dense truncated signed distance volume (KinectFusion style projective fusion).
 *
 * Voxel (i, j, k) has its centre at origin + (i + 0.5, j + 0.5, k + 0.5) * voxelSize.
 * Positive values are in front of the observed surface (free space), negative behind it.
 */
class TsdfVolume(
    val originX: Float, val originY: Float, val originZ: Float,
    val voxelSize: Float,
    val nx: Int, val ny: Int, val nz: Int,
    val truncation: Float = maxOf(voxelSize * 5f, 0.008f),
) {
    val voxelCount = nx.toLong() * ny * nz
    init {
        require(voxelCount < Int.MAX_VALUE) { "volume too large" }
    }

    /** TSDF value scaled to [-32767, 32767] (1.0 = truncation distance). */
    val tsdf = ShortArray(voxelCount.toInt()) { Short.MAX_VALUE }
    /** Fusion weight 0..255 (unsigned). 0 = never observed. */
    val weight = ByteArray(voxelCount.toInt())
    /** Colour as 0xWWRRGGBB where WW is the colour weight. */
    val color = IntArray(voxelCount.toInt())

    @Volatile var integratedFrames = 0
        private set

    fun index(i: Int, j: Int, k: Int) = (k * ny + j) * nx + i

    fun value(i: Int, j: Int, k: Int): Float = tsdf[index(i, j, k)] / 32767f
    fun weightAt(i: Int, j: Int, k: Int): Int = weight[index(i, j, k)].toInt() and 0xFF

    fun voxelCenter(i: Int, j: Int, k: Int, out: FloatArray) {
        out[0] = originX + (i + 0.5f) * voxelSize
        out[1] = originY + (j + 0.5f) * voxelSize
        out[2] = originZ + (k + 0.5f) * voxelSize
    }

    /**
     * Fuses one depth map. [colorImage] (optional) is the camera image seen from the same pose,
     * calibrated by [colorIntrinsics].
     */
    fun integrate(
        frame: DepthFrame,
        colorImage: ColorSampler? = null,
        colorIntrinsics: Intrinsics? = null,
        maxWeight: Int = 120,
    ) {
        val range = frame.validRange() ?: return
        val tau = truncation
        val near = maxOf(0.03f, range[0] - tau)
        val far = range[1] + tau
        val m = Mat4.invertRigid(frame.worldFromCam)
        val intr = frame.intrinsics
        val w = frame.width; val h = frame.height
        val depth = frame.depth
        val conf = frame.confidence

        // Grid bounds of the view frustum between near and far.
        val bMin = IntArray(3) { Int.MAX_VALUE }
        val bMax = IntArray(3) { Int.MIN_VALUE }
        val tmp = FloatArray(3)
        for (corner in 0 until 8) {
            val u = if (corner and 1 == 0) 0f else w.toFloat()
            val v = if (corner and 2 == 0) 0f else h.toFloat()
            val d = if (corner and 4 == 0) near else far
            val xc = (u - intr.cx) / intr.fx * d
            val yc = (intr.cy - v) / intr.fy * d
            Mat4.transformPoint(frame.worldFromCam, xc, yc, -d, tmp)
            val gx = floor((tmp[0] - originX) / voxelSize).toInt()
            val gy = floor((tmp[1] - originY) / voxelSize).toInt()
            val gz = floor((tmp[2] - originZ) / voxelSize).toInt()
            bMin[0] = minOf(bMin[0], gx); bMin[1] = minOf(bMin[1], gy); bMin[2] = minOf(bMin[2], gz)
            bMax[0] = maxOf(bMax[0], gx); bMax[1] = maxOf(bMax[1], gy); bMax[2] = maxOf(bMax[2], gz)
        }
        val i0 = maxOf(0, bMin[0] - 1); val i1 = minOf(nx - 1, bMax[0] + 1)
        val j0 = maxOf(0, bMin[1] - 1); val j1 = minOf(ny - 1, bMax[1] + 1)
        val k0 = maxOf(0, bMin[2] - 1); val k1 = minOf(nz - 1, bMax[2] + 1)
        if (i0 > i1 || j0 > j1 || k0 > k1) return

        val vs = voxelSize
        // camera-space coordinates of voxel (0,0,0) and per-index steps
        val ox = originX + 0.5f * vs; val oy = originY + 0.5f * vs; val oz = originZ + 0.5f * vs
        val bx = m[0] * ox + m[4] * oy + m[8] * oz + m[12]
        val by = m[1] * ox + m[5] * oy + m[9] * oz + m[13]
        val bz = m[2] * ox + m[6] * oy + m[10] * oz + m[14]
        val sxX = m[0] * vs; val sxY = m[1] * vs; val sxZ = m[2] * vs
        val syX = m[4] * vs; val syY = m[5] * vs; val syZ = m[6] * vs
        val szX = m[8] * vs; val szY = m[9] * vs; val szZ = m[10] * vs

        val fx = intr.fx; val fy = intr.fy; val cx = intr.cx; val cy = intr.cy
        val cIntr = colorIntrinsics
        val cfx = cIntr?.fx ?: 0f; val cfy = cIntr?.fy ?: 0f; val ccx = cIntr?.cx ?: 0f; val ccy = cIntr?.cy ?: 0f
        val colorBand = tau * 0.5f
        val tsdfArr = tsdf; val wArr = weight; val cArr = color
        val maxW = maxWeight.coerceIn(1, 255)

        Parallel.forRange(k0, k1 + 1, 1) { kFrom, kTo ->
            for (k in kFrom until kTo) {
                for (j in j0..j1) {
                    var x = bx + i0 * sxX + j * syX + k * szX
                    var y = by + i0 * sxY + j * syY + k * szY
                    var z = bz + i0 * sxZ + j * syZ + k * szZ
                    var idx = (k * ny + j) * nx + i0
                    var i = i0
                    while (i <= i1) {
                        val d = -z
                        if (d > near && d < far) {
                            val inv = 1f / d
                            val u = cx + fx * x * inv
                            val v = cy - fy * y * inv
                            if (u >= 0f && v >= 0f && u < w && v < h) {
                                val pix = v.toInt() * w + u.toInt()
                                val dm = depth[pix]
                                if (dm > 0f) {
                                    val sdf = dm - d
                                    if (sdf >= -tau) {
                                        val obs = if (sdf >= tau) 1f else sdf / tau
                                        val c = conf?.get(pix) ?: 1f
                                        val wObs = when {
                                            c >= 0.75f -> 4
                                            c >= 0.5f -> 3
                                            c >= 0.25f -> 2
                                            else -> 1
                                        }
                                        val wOld = wArr[idx].toInt() and 0xFF
                                        val tOld = tsdfArr[idx]
                                        if (!(obs >= 1f && tOld == Short.MAX_VALUE && wOld >= maxW)) {
                                            val tNew = (tOld / 32767f * wOld + obs * wObs) / (wOld + wObs)
                                            tsdfArr[idx] = (tNew * 32767f).toInt().coerceIn(-32767, 32767).toShort()
                                            wArr[idx] = minOf(maxW, wOld + wObs).toByte()
                                        }
                                        if (colorImage != null && sdf < colorBand && sdf > -colorBand) {
                                            val cu = ccx + cfx * x * inv
                                            val cv = ccy - cfy * y * inv
                                            val rgb = colorImage.sample(cu, cv)
                                            if (rgb != 0) {
                                                val old = cArr[idx]
                                                val cw = old ushr 24
                                                val cwo = wObs
                                                val tot = cw + cwo
                                                val r = ((old shr 16 and 0xFF) * cw + (rgb shr 16 and 0xFF) * cwo) / tot
                                                val g = ((old shr 8 and 0xFF) * cw + (rgb shr 8 and 0xFF) * cwo) / tot
                                                val b = ((old and 0xFF) * cw + (rgb and 0xFF) * cwo) / tot
                                                cArr[idx] = (minOf(255, tot) shl 24) or (r shl 16) or (g shl 8) or b
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        x += sxX; y += sxY; z += sxZ
                        idx++
                        i++
                    }
                }
            }
        }
        integratedFrames++
    }

    /**
     * Points on the current zero crossing (for live preview). Returns xyz triples and colours.
     */
    fun extractSurfacePoints(maxPoints: Int, minWeight: Int = 3): Pair<FloatArray, IntArray> {
        val pts = FloatList(65536)
        val cols = IntList(21845)
        val tArr = tsdf; val wArr = weight
        val minW = minWeight
        for (k in 0 until nz - 1) {
            for (j in 0 until ny - 1) {
                var idx = (k * ny + j) * nx
                for (i in 0 until nx - 1) {
                    val w0 = wArr[idx].toInt() and 0xFF
                    if (w0 >= minW) {
                        val t0 = tArr[idx]
                        val n1 = idx + 1; val n2 = idx + nx; val n3 = idx + nx * ny
                        val cross = (crosses(t0, tArr[n1]) && (wArr[n1].toInt() and 0xFF) >= minW) ||
                            (crosses(t0, tArr[n2]) && (wArr[n2].toInt() and 0xFF) >= minW) ||
                            (crosses(t0, tArr[n3]) && (wArr[n3].toInt() and 0xFF) >= minW)
                        if (cross) {
                            pts.add3(originX + (i + 0.5f) * voxelSize, originY + (j + 0.5f) * voxelSize, originZ + (k + 0.5f) * voxelSize)
                            val c = color[idx]
                            cols.add(if (c ushr 24 == 0) 0xFF9AD0FF.toInt() else (c or (0xFF shl 24)))
                        }
                    }
                    idx++
                }
            }
        }
        val count = cols.size
        if (count <= maxPoints) return pts.toArray() to cols.toArray()
        val step = count.toFloat() / maxPoints
        val outP = FloatArray(maxPoints * 3)
        val outC = IntArray(maxPoints)
        for (n in 0 until maxPoints) {
            val src = (n * step).toInt()
            outP[n * 3] = pts.data[src * 3]; outP[n * 3 + 1] = pts.data[src * 3 + 1]; outP[n * 3 + 2] = pts.data[src * 3 + 2]
            outC[n] = cols.data[src]
        }
        return outP to outC
    }

    private fun crosses(a: Short, b: Short) = (a < 0) != (b < 0)

    /** Nearest coloured voxel colour at a world position (searches a small neighbourhood). */
    fun colorAt(x: Float, y: Float, z: Float): Int {
        val ci = floor((x - originX) / voxelSize).toInt()
        val cj = floor((y - originY) / voxelSize).toInt()
        val ck = floor((z - originZ) / voxelSize).toInt()
        for (r in 0..3) {
            var bestW = 0; var best = 0
            for (dk in -r..r) for (dj in -r..r) for (di in -r..r) {
                if (maxOf(abs(di), abs(dj), abs(dk)) != r) continue
                val i = ci + di; val j = cj + dj; val k = ck + dk
                if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue
                val c = color[index(i, j, k)]
                val cw = c ushr 24
                if (cw > bestW) { bestW = cw; best = c }
            }
            if (bestW > 0) return best or (0xFF shl 24)
        }
        return 0
    }

    companion object {
        const val BYTES_PER_VOXEL = 7
    }
}
