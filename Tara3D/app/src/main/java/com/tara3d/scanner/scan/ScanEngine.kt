package com.tara3d.scanner.scan

import android.util.Log
import com.tara3d.scanner.core.DepthFilter
import com.tara3d.scanner.core.DepthFrame
import com.tara3d.scanner.core.Mat4
import com.tara3d.scanner.core.TsdfVolume
import com.tara3d.scanner.storage.FileKeyframes
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.AndroidImageCodec
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.atan2
import kotlin.math.sqrt

/** Axis-aligned cubic scan region in ARCore world coordinates. */
data class ScanBox(val minX: Float, val minY: Float, val minZ: Float, val size: Float) {
    val centerX get() = minX + size / 2
    val centerY get() = minY + size / 2
    val centerZ get() = minZ + size / 2
}

class EngineSettings(
    val resolution: Int,
    /** 0 hybrid, 1 raw, 2 smoothed */
    val depthSource: Int,
    val maxKeyframes: Int,
)

/**
 * Background fusion worker: integrates depth frames into the TSDF, keeps the best keyframes for
 * texturing / photogrammetry export, tracks view coverage and produces a live surface preview.
 */
class ScanEngine(
    val box: ScanBox,
    val type: ScanType,
    val settings: EngineSettings,
    val framesDir: File,
    val depthAvailable: Boolean,
) {
    val volume: TsdfVolume? = if (depthAvailable) TsdfVolume(
        box.minX, box.minY, box.minZ, box.size / settings.resolution,
        settings.resolution, settings.resolution, settings.resolution,
    ) else null

    private val packet = FramePacket()
    private val busy = AtomicBoolean(false)
    private val executor = Executors.newSingleThreadExecutor { r -> Thread(r, "tara3d-fusion").apply { priority = Thread.NORM_PRIORITY } }

    @Volatile var preview: Pair<FloatArray, IntArray>? = null; private set
    @Volatile var previewVersion = 0; private set
    @Volatile var keyframeCount = 0; private set
    @Volatile var integrated = 0; private set
    @Volatile var lastIntegrateMs = 0L; private set
    @Volatile var lastError: Throwable? = null; private set
    @Volatile var lastDepthCoverage = 0f; private set

    /** Azimuth (24) x elevation band (3) coverage. */
    val coverage = BooleanArray(72)
    @Volatile var currentAzimuth = 0f; private set

    private var lastPreviewNs = 0L
    private var lastKfPose: FloatArray? = null
    private var lastKfNs = 0L
    private var prevPose: FloatArray? = null
    private var prevNs = 0L
    private var recentMaxSharp = 0f

    init { framesDir.mkdirs() }

    /** GL thread: returns the packet to fill when the worker is idle, otherwise null. */
    fun beginFill(): FramePacket? = if (busy.compareAndSet(false, true)) packet else null

    fun cancelFill() = busy.set(false)

    fun submit() {
        executor.execute {
            try {
                process(packet)
            } catch (t: Throwable) {
                Log.e("Tara3D", "fusion failed", t)
                lastError = t
            } finally {
                busy.set(false)
            }
        }
    }

    val isBusy get() = busy.get()

    /** Waits for the queued frame (if any) and stops the worker. */
    fun finish() {
        executor.shutdown()
        executor.awaitTermination(30, TimeUnit.SECONDS)
    }

    fun coverageFraction(): Float {
        // the two rings that are reachable for every scan type
        var c = 0
        val first = if (type == ScanType.OBJECT) 24 else 0
        for (i in first until first + 48) if (coverage[i]) c++
        return c / 48f
    }

    private fun process(p: FramePacket) {
        val t0 = System.nanoTime()
        val yuv = p.yuv()
        val vol = volume
        if (vol != null) {
            val frame = buildDepthFrame(p)
            if (frame != null) {
                val camDist = distanceToBox(p.pose)
                val clean = DepthFilter.clean(frame, 0.04f, 0.08f, camDist + box.size)
                lastDepthCoverage = clean.validFraction()
                vol.integrate(clean, yuv, p.imageIntr)
                integrated++
            }
        }
        if (yuv != null) maybeKeyframe(p, yuv)
        updateCoverage(p.pose)
        prevPose = p.pose.copyOf(); prevNs = p.timestampNs
        if (vol != null && (System.nanoTime() - lastPreviewNs > 1_200_000_000L || integrated < 3)) {
            lastPreviewNs = System.nanoTime()
            preview = vol.extractSurfacePoints(70_000, 3)
            previewVersion++
        }
        lastIntegrateMs = (System.nanoTime() - t0) / 1_000_000
    }

    private fun buildDepthFrame(p: FramePacket): DepthFrame? {
        val texIntr = p.textureIntr ?: return null
        val src = settings.depthSource
        val useRaw = p.hasRaw && p.hasConf && src != 2
        val useSmooth = p.hasSmooth && (src != 1 || !useRaw)
        if (!useRaw && !useSmooth) return null
        val w: Int; val h: Int
        if (useRaw) { w = p.rawW; h = p.rawH } else { w = p.smoothW; h = p.smoothH }
        val depth = FloatArray(w * h)
        val conf: FloatArray?
        val sameSize = useSmooth && p.smoothW == w && p.smoothH == h
        if (useRaw) {
            conf = FloatArray(w * h)
            for (i in 0 until w * h) {
                val r = p.raw[i].toInt() and 0xFFFF
                val c = p.conf[i].toInt() and 0xFF
                if (r > 0 && c >= 64) {
                    depth[i] = r / 1000f
                    conf[i] = c / 255f
                } else if (sameSize && src == 0) {
                    val s = p.smooth[i].toInt() and 0xFFFF
                    if (s > 0) { depth[i] = s / 1000f; conf[i] = 0.2f }
                }
            }
        } else {
            conf = null
            for (i in 0 until w * h) {
                val s = p.smooth[i].toInt() and 0xFFFF
                if (s > 0) depth[i] = s / 1000f
            }
        }
        return DepthFrame(w, h, depth, conf, texIntr.scaled(w, h), p.pose.copyOf())
    }

    private fun distanceToBox(pose: FloatArray): Float {
        val dx = pose[12] - box.centerX; val dy = pose[13] - box.centerY; val dz = pose[14] - box.centerZ
        return sqrt(dx * dx + dy * dy + dz * dz)
    }

    private fun updateCoverage(pose: FloatArray) {
        val dx = pose[12] - box.centerX; val dy = pose[13] - box.centerY; val dz = pose[14] - box.centerZ
        val horiz = sqrt(dx * dx + dz * dz)
        var az = atan2(dx, dz)
        if (az < 0) az += (2 * Math.PI).toFloat()
        currentAzimuth = az
        val el = Math.toDegrees(atan2(dy, horiz).toDouble())
        val band = if (type == ScanType.OBJECT) {
            when { el < 20 -> 0; el < 50 -> 1; else -> 2 }
        } else {
            when { el < -12 -> 2; el < 22 -> 0; else -> 1 }
        }
        val bin = ((az / (2 * Math.PI)) * 24).toInt().coerceIn(0, 23)
        // camera must look roughly at the box for the view to count
        val fwd = Mat4.forward(pose)
        val l = sqrt(dx * dx + dy * dy + dz * dz)
        val dot = -(fwd[0] * dx + fwd[1] * dy + fwd[2] * dz) / maxOf(1e-6f, l)
        if (dot > 0.8f) coverage[band * 24 + bin] = true
    }

    private fun maybeKeyframe(p: FramePacket, yuv: com.tara3d.scanner.core.YuvImage) {
        if (keyframeCount >= settings.maxKeyframes) return
        val intr = p.imageIntr ?: return
        val pose = p.pose
        // too fast -> motion blur
        val pp = prevPose
        if (pp != null && p.timestampNs > prevNs) {
            val dt = (p.timestampNs - prevNs) / 1e9f
            val angVel = Mat4.rotationAngle(pp, pose) / dt
            val linVel = Mat4.distance(pp, pose) / dt
            if (angVel > 0.7f || linVel > 0.35f) return
        }
        val last = lastKfPose
        if (last != null) {
            if (p.timestampNs - lastKfNs < 300_000_000L) return
            val rot = Math.toDegrees(Mat4.rotationAngle(last, pose).toDouble())
            val move = Mat4.distance(last, pose)
            if (rot < 7.0 && move < 0.05f) return
        }
        // the box centre must be well inside the image
        val cam = com.tara3d.scanner.core.CameraView(intr, pose)
        val pr = FloatArray(3)
        if (!cam.project(box.centerX, box.centerY, box.centerZ, pr)) return
        if (pr[0] < intr.width * 0.1f || pr[0] > intr.width * 0.9f || pr[1] < intr.height * 0.1f || pr[1] > intr.height * 0.9f) return
        val sharp = yuv.sharpness()
        recentMaxSharp = maxOf(sharp, recentMaxSharp * 0.97f)
        if (sharp < recentMaxSharp * 0.55f) return

        val rgb = yuv.toRgb()
        val jpg = AndroidImageCodec.encodeJpeg(rgb, 93)
        val name = "kf_%03d.jpg".format(keyframeCount)
        File(framesDir, name).writeBytes(jpg)
        FileKeyframes.appendEntry(framesDir, name, intr.scaled(rgb.width, rgb.height), sharp, pose.copyOf())
        keyframeCount++
        lastKfPose = pose.copyOf()
        lastKfNs = p.timestampNs
    }
}
