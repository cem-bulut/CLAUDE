package com.tara3d.scanner.core

/** Calibrated colour images taken during a scan, used for colour and texture projection. */
interface KeyframeSource {
    val count: Int
    fun intrinsics(i: Int): Intrinsics
    /** World-from-camera pose (OpenGL convention) in the same coordinates as the mesh. */
    fun pose(i: Int): FloatArray
    fun sharpness(i: Int): Float
    fun loadImage(i: Int): RgbImage
}

/** Simple in-memory implementation (used by tests). */
class MemoryKeyframes(
    private val images: List<RgbImage>,
    private val intr: List<Intrinsics>,
    private val poses: List<FloatArray>,
) : KeyframeSource {
    override val count get() = images.size
    override fun intrinsics(i: Int) = intr[i]
    override fun pose(i: Int) = poses[i]
    override fun sharpness(i: Int) = 1f
    override fun loadImage(i: Int) = images[i]
}

/** Wraps a source and applies a translation to every pose (mesh re-centring). */
class OffsetKeyframes(private val base: KeyframeSource, private val tx: Float, private val ty: Float, private val tz: Float) : KeyframeSource {
    override val count get() = base.count
    override fun intrinsics(i: Int) = base.intrinsics(i)
    override fun pose(i: Int): FloatArray = base.pose(i).copyOf().also { it[12] += tx; it[13] += ty; it[14] += tz }
    override fun sharpness(i: Int) = base.sharpness(i)
    override fun loadImage(i: Int) = base.loadImage(i)
}

/** Down-scaled visibility views (z-buffers) for every keyframe. */
internal class VisibilitySet(mesh: MeshData, frames: KeyframeSource, maxWidth: Int = 480, progress: Progress) {
    val views = arrayOfNulls<CameraView>(frames.count)
    val buffers = arrayOfNulls<DepthBuffer>(frames.count)

    init {
        val done = java.util.concurrent.atomic.AtomicInteger()
        Parallel.forRange(0, frames.count, 1) { from, to ->
            for (k in from until to) {
                val full = frames.intrinsics(k)
                val s = minOf(1f, maxWidth.toFloat() / full.width)
                val small = full.scaled(maxOf(1, (full.width * s).toInt()), maxOf(1, (full.height * s).toInt()))
                val v = CameraView(small, frames.pose(k))
                views[k] = v
                buffers[k] = Rasterizer.depthOf(mesh, v)
                progress.report(done.incrementAndGet().toFloat() / frames.count, "visibility")
            }
        }
    }
}

object ColorProjector {
    /**
     * Re-computes vertex colours from the keyframes: each vertex takes a weighted average of the
     * images in which it is visible, strongly favouring head-on, close and sharp views.
     * Vertices seen by no keyframe keep their previous colour.
     */
    fun projectVertexColors(mesh: MeshData, frames: KeyframeSource, progress: Progress = Progress.NONE) {
        if (frames.count == 0) return
        if (mesh.normals == null) mesh.computeNormals()
        val n = mesh.vertexCount
        val vis = VisibilitySet(mesh, frames, progress = progress.sub(0f, 0.3f))
        val accR = FloatArray(n); val accG = FloatArray(n); val accB = FloatArray(n); val accW = FloatArray(n)
        val p = mesh.positions
        val nr = mesh.normals!!
        var maxSharp = 1e-6f
        for (k in 0 until frames.count) maxSharp = maxOf(maxSharp, frames.sharpness(k))
        for (k in 0 until frames.count) {
            val img = frames.loadImage(k)
            val full = frames.intrinsics(k)
            val fullView = CameraView(full.scaled(img.width, img.height), frames.pose(k))
            val small = vis.views[k]!!
            val zb = vis.buffers[k]!!
            val sx = small.intrinsics.width.toFloat() / img.width
            val sy = small.intrinsics.height.toFloat() / img.height
            val sharp = 0.25f + 0.75f * (frames.sharpness(k) / maxSharp).coerceIn(0f, 1f)
            val cxw = fullView.center[0]; val cyw = fullView.center[1]; val czw = fullView.center[2]
            val margin = 4f
            Parallel.forRange(0, n, 2048) { from, to ->
                val pr = FloatArray(3)
                for (v in from until to) {
                    val x = p[v * 3]; val y = p[v * 3 + 1]; val z = p[v * 3 + 2]
                    if (!fullView.project(x, y, z, pr)) continue
                    val u = pr[0]; val vv = pr[1]; val d = pr[2]
                    if (u < margin || vv < margin || u > img.width - margin || vv > img.height - margin) continue
                    var dx = cxw - x; var dy = cyw - y; var dz = czw - z
                    val l = kotlin.math.sqrt(dx * dx + dy * dy + dz * dz)
                    dx /= l; dy /= l; dz /= l
                    val facing = nr[v * 3] * dx + nr[v * 3 + 1] * dy + nr[v * 3 + 2] * dz
                    if (facing < 0.15f) continue
                    if (!zb.visible(u * sx, vv * sy, d)) continue
                    val c = img.sample(u, vv)
                    if (c == 0) continue
                    val f2 = facing * facing
                    val wgt = f2 * f2 * sharp / (d * d)
                    accR[v] += (c shr 16 and 0xFF) * wgt
                    accG[v] += (c shr 8 and 0xFF) * wgt
                    accB[v] += (c and 0xFF) * wgt
                    accW[v] += wgt
                }
            }
            progress.report(0.3f + 0.7f * (k + 1) / frames.count, "colors")
        }
        val colors = mesh.colors ?: IntArray(n) { 0xFFB0B0B0.toInt() }
        for (v in 0 until n) {
            val w = accW[v]
            if (w > 0f) colors[v] = Colors.pack((accR[v] / w + 0.5f).toInt(), (accG[v] / w + 0.5f).toInt(), (accB[v] / w + 0.5f).toInt())
        }
        mesh.colors = colors
    }
}
