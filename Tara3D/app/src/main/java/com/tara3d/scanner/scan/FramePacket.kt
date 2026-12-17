package com.tara3d.scanner.scan

import android.media.Image
import com.google.ar.core.CameraIntrinsics
import com.google.ar.core.Frame
import com.google.ar.core.exceptions.NotYetAvailableException
import com.tara3d.scanner.core.Intrinsics
import com.tara3d.scanner.core.YuvImage
import java.nio.ByteOrder

/** One captured AR frame copied out of ARCore's image buffers (reused between frames). */
class FramePacket {
    val pose = FloatArray(16)
    var timestampNs = 0L

    var smoothW = 0; var smoothH = 0
    var smooth = ShortArray(0); var hasSmooth = false
    var rawW = 0; var rawH = 0
    var raw = ShortArray(0); var hasRaw = false
    var conf = ByteArray(0); var hasConf = false
    var textureIntr: Intrinsics? = null

    var yuvW = 0; var yuvH = 0
    var y = ByteArray(0); var u = ByteArray(0); var v = ByteArray(0)
    var yRowStride = 0; var uvRowStride = 0; var uvPixelStride = 0
    var hasColor = false
    var imageIntr: Intrinsics? = null

    fun yuv(): YuvImage? = if (!hasColor) null else YuvImage(yuvW, yuvH, y, yRowStride, u, v, uvRowStride, uvPixelStride)

    /**
     * Copies everything needed from [frame]. Must run on the GL thread right after session.update().
     * [cameraPose] is the camera pose in the scan's reference frame (anchor-relative).
     */
    fun fill(frame: Frame, cameraPose: com.google.ar.core.Pose, wantDepth: Boolean, wantRaw: Boolean) {
        val camera = frame.camera
        cameraPose.toMatrix(pose, 0)
        timestampNs = frame.timestamp
        hasSmooth = false; hasRaw = false; hasConf = false; hasColor = false
        if (wantDepth) {
            try {
                frame.acquireDepthImage16Bits().use { img ->
                    smoothW = img.width; smoothH = img.height
                    smooth = copy16(img, smooth)
                    hasSmooth = true
                }
            } catch (_: NotYetAvailableException) {
            } catch (_: IllegalStateException) {
            }
            if (wantRaw) {
                try {
                    frame.acquireRawDepthImage16Bits().use { img ->
                        rawW = img.width; rawH = img.height
                        raw = copy16(img, raw)
                        hasRaw = true
                    }
                    frame.acquireRawDepthConfidenceImage().use { img ->
                        if (img.width == rawW && img.height == rawH) {
                            conf = copy8(img, conf)
                            hasConf = true
                        }
                    }
                } catch (_: NotYetAvailableException) {
                } catch (_: IllegalStateException) {
                }
            }
            textureIntr = toIntrinsics(camera.textureIntrinsics)
        }
        try {
            frame.acquireCameraImage().use { img -> copyYuv(img) }
            hasColor = true
            imageIntr = toIntrinsics(camera.imageIntrinsics)
        } catch (_: NotYetAvailableException) {
        } catch (_: IllegalStateException) {
        }
    }

    private fun copy16(img: Image, reuse: ShortArray): ShortArray {
        val w = img.width; val h = img.height
        val out = if (reuse.size == w * h) reuse else ShortArray(w * h)
        val plane = img.planes[0]
        val buf = plane.buffer.order(ByteOrder.LITTLE_ENDIAN)
        val rs = plane.rowStride; val ps = plane.pixelStride
        for (yy in 0 until h) {
            val row = yy * rs
            for (xx in 0 until w) out[yy * w + xx] = buf.getShort(row + xx * ps)
        }
        return out
    }

    private fun copy8(img: Image, reuse: ByteArray): ByteArray {
        val w = img.width; val h = img.height
        val out = if (reuse.size == w * h) reuse else ByteArray(w * h)
        val plane = img.planes[0]
        val buf = plane.buffer
        val rs = plane.rowStride; val ps = plane.pixelStride
        for (yy in 0 until h) {
            val row = yy * rs
            for (xx in 0 until w) out[yy * w + xx] = buf.get(row + xx * ps)
        }
        return out
    }

    private fun copyYuv(img: Image) {
        yuvW = img.width; yuvH = img.height
        val py = img.planes[0]; val pu = img.planes[1]; val pv = img.planes[2]
        yRowStride = py.rowStride
        uvRowStride = pu.rowStride
        uvPixelStride = pu.pixelStride
        y = copyPlane(py.buffer, y)
        u = copyPlane(pu.buffer, u)
        v = copyPlane(pv.buffer, v)
    }

    private fun copyPlane(b: java.nio.ByteBuffer, reuse: ByteArray): ByteArray {
        b.rewind()
        val n = b.remaining()
        val out = if (reuse.size >= n) reuse else ByteArray(n)
        b.get(out, 0, n)
        return out
    }

    private fun toIntrinsics(ci: CameraIntrinsics): Intrinsics {
        val f = ci.focalLength; val c = ci.principalPoint; val d = ci.imageDimensions
        return Intrinsics(f[0], f[1], c[0], c[1], d[0], d[1])
    }
}
