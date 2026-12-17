package com.tara3d.scanner.scan

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.ar.core.Anchor
import com.google.ar.core.DepthPoint
import com.google.ar.core.Frame
import com.google.ar.core.Plane
import com.google.ar.core.Point
import com.google.ar.core.Pose
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.CameraNotAvailableException
import com.tara3d.scanner.R
import com.tara3d.scanner.ar.ArSupport
import com.tara3d.scanner.ar.BackgroundRenderer
import com.tara3d.scanner.ar.DisplayRotationHelper
import com.tara3d.scanner.ar.LineRenderer
import com.tara3d.scanner.ar.PointRenderer
import com.tara3d.scanner.core.Progress
import com.tara3d.scanner.core.TsdfVolume
import com.tara3d.scanner.result.ResultActivity
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.ConcurrentLinkedQueue
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.sqrt

/** Rear-camera depth scanning of an object or a head. */
class ScanActivity : AppCompatActivity(), GLSurfaceView.Renderer {

    companion object {
        private const val EXTRA_TYPE = "type"
        fun intent(context: Context, type: ScanType) = Intent(context, ScanActivity::class.java).putExtra(EXTRA_TYPE, type.name)
    }

    private enum class State { SETUP, PLACED, SCANNING, PAUSED, PROCESSING }

    @Volatile private var state = State.SETUP
    private lateinit var type: ScanType
    private lateinit var prefs: Prefs
    private lateinit var library: ScanLibrary

    private var session: Session? = null
    private var depthSupported = false
    private var installRequested = false
    private var permissionAsked = false
    private var textureSet = false

    private lateinit var glView: GLSurfaceView
    private lateinit var rotationHelper: DisplayRotationHelper
    private val background = BackgroundRenderer()
    private val lines = LineRenderer()
    private val points = PointRenderer()

    /** Box in anchor coordinates; the anchor keeps it attached to the real world. */
    @Volatile private var box: ScanBox? = null
    @Volatile private var anchor: Anchor? = null
    private var boxSize = 0.4f
    @Volatile private var engine: ScanEngine? = null
    private var scanDir: File? = null
    private var quality = 1

    private val pendingTaps = ConcurrentLinkedQueue<FloatArray>()
    private val viewM = FloatArray(16)
    private val projM = FloatArray(16)
    private val vpM = FloatArray(16)
    private val anchorM = FloatArray(16)
    private val mvpM = FloatArray(16)

    @Volatile private var tracking = false
    @Volatile private var trackingText = ""
    @Volatile private var hasPlane = false
    @Volatile private var camDistance = 0f
    @Volatile private var placeMessage: String? = null
    private var lastSubmitNs = 0L
    private var scanStartMs = 0L

    private val ui = Handler(Looper.getMainLooper())
    private val uiTick = object : Runnable {
        override fun run() {
            updateUi()
            ui.postDelayed(this, 200)
        }
    }

    private lateinit var statusText: TextView
    private lateinit var hintText: TextView
    private lateinit var statsText: TextView
    private lateinit var boxLabel: TextView
    private lateinit var btnMain: Button
    private lateinit var btnFinish: Button
    private lateinit var coverageView: CoverageView
    private lateinit var setupPanel: View
    private lateinit var processing: View

    private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (!granted) {
            Toast.makeText(this, R.string.camera_permission, Toast.LENGTH_LONG).show()
            finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_scan)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        type = ScanType.valueOf(intent.getStringExtra(EXTRA_TYPE) ?: ScanType.OBJECT.name)
        prefs = Prefs(this)
        library = ScanLibrary(this)
        quality = prefs.quality
        boxSize = if (type == ScanType.HEAD) 0.36f else 0.4f

        statusText = findViewById(R.id.status_text)
        hintText = findViewById(R.id.hint_text)
        statsText = findViewById(R.id.stats_text)
        boxLabel = findViewById(R.id.box_label)
        btnMain = findViewById(R.id.btn_main)
        btnFinish = findViewById(R.id.btn_finish)
        coverageView = findViewById(R.id.coverage)
        setupPanel = findViewById(R.id.setup_panel)
        processing = findViewById(R.id.processing)

        rotationHelper = DisplayRotationHelper(this)
        glView = findViewById(R.id.gl_view)
        glView.preserveEGLContextOnPause = true
        glView.setEGLContextClientVersion(2)
        glView.setEGLConfigChooser(8, 8, 8, 8, 16, 0)
        glView.setRenderer(this)
        glView.renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        glView.setWillNotDraw(false)
        glView.setOnTouchListener { _, ev ->
            if (ev.action == MotionEvent.ACTION_UP && (state == State.SETUP || state == State.PLACED)) {
                pendingTaps.offer(floatArrayOf(ev.x, ev.y))
            }
            true
        }

        val seek = findViewById<SeekBar>(R.id.box_size)
        seek.progress = sizeToProgress(boxSize)
        seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(sb: SeekBar, p: Int, fromUser: Boolean) {
                boxSize = progressToSize(p)
                resizeBox()
                updateBoxLabel()
            }
            override fun onStartTrackingTouch(sb: SeekBar) {}
            override fun onStopTrackingTouch(sb: SeekBar) {}
        })
        updateBoxLabel()

        val group = findViewById<MaterialButtonToggleGroup>(R.id.quality_group)
        group.check(when (quality) { 0 -> R.id.q_fast; 2 -> R.id.q_ultra; else -> R.id.q_detail })
        group.addOnButtonCheckedListener { _, id, checked ->
            if (checked) {
                quality = when (id) { R.id.q_fast -> 0; R.id.q_ultra -> 2; else -> 1 }
                prefs.quality = quality
                updateBoxLabel()
            }
        }

        btnMain.setOnClickListener { onMainButton() }
        btnFinish.setOnClickListener { finishScan() }
        findViewById<Button>(R.id.btn_cancel).setOnClickListener { confirmCancel() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = confirmCancel()
        })
        hintText.text = if (type == ScanType.HEAD)
            "Kişi sabit otursun. Telefonu yüz hizasında tutup kafanın etrafında yavaşça tam tur atın, sonra biraz yukarıdan bir tur daha."
        else
            "Objenin etrafında yavaşça dolaşın; farklı yüksekliklerden tarayın. İdeal mesafe 25–60 cm."
    }

    private fun sizeToProgress(s: Float): Int = if (type == ScanType.HEAD) ((s - 0.26f) / 0.30f * 100).toInt().coerceIn(0, 100) else ((s - 0.12f) / 1.08f * 100).toInt().coerceIn(0, 100)
    private fun progressToSize(p: Int): Float = if (type == ScanType.HEAD) 0.26f + p / 100f * 0.30f else 0.12f + p / 100f * 1.08f

    private fun updateBoxLabel() {
        val n = prefs.gridResolution(quality)
        val voxelMm = boxSize / n * 1000f
        boxLabel.text = "Tarama kutusu: %.0f cm  ·  çözünürlük ≈ %.1f mm".format(boxSize * 100, voxelMm)
    }

    private fun resizeBox() {
        val b = box ?: return
        if (state != State.PLACED) return
        val s = boxSize
        box = if (type == ScanType.OBJECT) ScanBox(-s / 2, b.minY, -s / 2, s) else ScanBox(-s / 2, -s / 2, -s / 2, s)
    }

    override fun onResume() {
        super.onResume()
        if (state == State.PROCESSING) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            if (!permissionAsked) {
                permissionAsked = true
                permissionLauncher.launch(Manifest.permission.CAMERA)
            }
            return
        }
        if (session == null) {
            try {
                if (!ArSupport.ensureInstalled(this, !installRequested)) {
                    installRequested = true
                    return
                }
                val bs = ArSupport.createBackSession(this)
                session = bs.session
                depthSupported = bs.depthSupported
                textureSet = false
                if (!depthSupported) showNoDepthInfo()
            } catch (e: Exception) {
                fatal(ArSupport.describe(e))
                return
            }
        }
        try {
            session!!.resume()
        } catch (e: CameraNotAvailableException) {
            fatal("Kamera açılamadı. Başka bir uygulama kamerayı kullanıyor olabilir.")
            session = null
            return
        }
        glView.onResume()
        rotationHelper.onResume()
        ui.post(uiTick)
    }

    override fun onPause() {
        super.onPause()
        ui.removeCallbacks(uiTick)
        if (state == State.SCANNING) state = State.PAUSED
        if (session != null) {
            rotationHelper.onPause()
            glView.onPause()
            session?.pause()
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        if (state != State.PROCESSING) {
            engine?.finish()
        }
        session?.close()
        session = null
    }

    private fun showNoDepthInfo() {
        AlertDialog.Builder(this)
            .setTitle("Derinlik desteği yok")
            .setMessage(
                "Bu cihaz ARCore Derinlik API'sini desteklemiyor, bu yüzden telefonda mesh oluşturulamaz.\n\n" +
                    "Yine de taramaya devam edebilirsiniz: uygulama keskin fotoğrafları kamera konumlarıyla birlikte kaydeder. " +
                    "Bu 'fotoğraf seti'ni (COLMAP / NeRF formatı) bilgisayarda Meshroom, COLMAP, RealityCapture veya " +
                    "Gaussian Splatting ile işleyerek çok yüksek kaliteli model elde edebilirsiniz.",
            )
            .setPositiveButton(R.string.ok, null)
            .show()
    }

    private fun fatal(msg: String) {
        if (isFinishing) return
        AlertDialog.Builder(this)
            .setTitle("Tarama başlatılamadı")
            .setMessage(msg)
            .setCancelable(false)
            .setPositiveButton(R.string.ok) { _, _ -> finish() }
            .show()
    }

    // ------------------------------------------------------------------ GL thread

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glClearColor(0f, 0f, 0f, 1f)
        background.createOnGlThread()
        lines.createOnGlThread()
        points.createOnGlThread()
        textureSet = false
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        GLES20.glViewport(0, 0, width, height)
        rotationHelper.onSurfaceChanged(width, height)
    }

    override fun onDrawFrame(gl: GL10?) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        val s = session ?: return
        if (state == State.PROCESSING) return
        try {
            if (!textureSet) {
                s.setCameraTextureName(background.textureId)
                textureSet = true
            }
            rotationHelper.updateSessionIfNeeded(s)
            val frame = s.update()
            val camera = frame.camera
            background.draw(frame)
            tracking = camera.trackingState == TrackingState.TRACKING
            if (!tracking) {
                trackingText = ArSupport.trackingHint(camera.trackingFailureReason)
                return
            }
            trackingText = ""
            camera.getProjectionMatrix(projM, 0, 0.03f, 30f)
            camera.getViewMatrix(viewM, 0)
            Matrix.multiplyMM(vpM, 0, projM, 0, viewM, 0)
            hasPlane = s.getAllTrackables(Plane::class.java).any {
                it.trackingState == TrackingState.TRACKING && it.type == Plane.Type.HORIZONTAL_UPWARD_FACING && it.subsumedBy == null
            }
            pendingTaps.poll()?.let { placeBox(frame, s, it[0], it[1]) }

            val a = anchor
            val b = box
            if (a == null || b == null || a.trackingState != TrackingState.TRACKING) return
            val anchorPose = a.pose
            anchorPose.toMatrix(anchorM, 0)
            Matrix.multiplyMM(mvpM, 0, vpM, 0, anchorM, 0)
            val rel = anchorPose.inverse().compose(camera.pose)
            val dx = rel.tx() - b.centerX; val dy = rel.ty() - b.centerY; val dz = rel.tz() - b.centerZ
            camDistance = sqrt(dx * dx + dy * dy + dz * dz)

            val e = engine
            if (e != null && state == State.SCANNING) {
                val now = System.nanoTime()
                if (now - lastSubmitNs > 80_000_000L) {
                    val packet = e.beginFill()
                    if (packet != null) {
                        try {
                            packet.fill(frame, rel, depthSupported, prefs.depthSource != 2)
                            lastSubmitNs = now
                            e.submit()
                        } catch (t: Throwable) {
                            Log.w("Tara3D", "frame grab failed", t)
                            e.cancelFill()
                        }
                    }
                }
            }
            if (e != null) {
                e.preview?.let { (pp, cc) -> points.update(e.previewVersion, pp, cc) }
                points.draw(mvpM, 6f)
            }
            val scanning = state == State.SCANNING
            val boxLines = LineRenderer.boxLines(b.minX, b.minY, b.minZ, b.size, b.size, b.size)
            if (scanning) lines.draw(boxLines, mvpM, 0.24f, 0.86f, 0.52f, 0.9f, 5f)
            else lines.draw(boxLines, mvpM, 1f, 1f, 1f, 0.9f, 5f)
        } catch (t: Throwable) {
            Log.w("Tara3D", "draw failed", t)
        }
    }

    private fun placeBox(frame: Frame, s: Session, x: Float, y: Float) {
        val camPose = frame.camera.pose
        val z = camPose.zAxis
        var fx = -z[0]; var fz = -z[2]
        val fl = sqrt(fx * fx + fz * fz).takeIf { it > 1e-4f } ?: 1f
        fx /= fl; fz /= fl
        val hit = frame.hitTest(x, y).firstOrNull { h ->
            when (val t = h.trackable) {
                is Plane -> t.isPoseInPolygon(h.hitPose) && t.type == Plane.Type.HORIZONTAL_UPWARD_FACING
                is DepthPoint -> true
                is Point -> true
                else -> false
            }
        }
        val size = boxSize
        val p: FloatArray = if (hit != null) hit.hitPose.translation else {
            // nothing hit: put the box 50 cm in front of the camera
            floatArrayOf(camPose.tx() + fx * 0.5f, camPose.ty() - 0.1f, camPose.tz() + fz * 0.5f)
        }
        val newAnchor: Anchor
        val newBox: ScanBox
        if (type == ScanType.OBJECT) {
            val onPlane = hit?.trackable is Plane
            var groundY: Float? = if (onPlane) p[1] else null
            if (groundY == null) {
                var best = -Float.MAX_VALUE
                for (pl in s.getAllTrackables(Plane::class.java)) {
                    if (pl.trackingState != TrackingState.TRACKING || pl.type != Plane.Type.HORIZONTAL_UPWARD_FACING || pl.subsumedBy != null) continue
                    val py = pl.centerPose.ty()
                    if (py <= p[1] + 0.01f && py >= p[1] - 0.8f && py > best) best = py
                }
                if (best > -Float.MAX_VALUE) groundY = best
            }
            val cx = if (onPlane) p[0] else p[0] + fx * size * 0.25f
            val cz = if (onPlane) p[2] else p[2] + fz * size * 0.25f
            val bottom = (groundY ?: (p[1] - size * 0.5f)) - 0.02f
            newAnchor = s.createAnchor(Pose.makeTranslation(cx, bottom, cz))
            newBox = ScanBox(-size / 2, 0f, -size / 2, size)
            placeMessage = if (groundY == null) "Zemin bulunamadı; kutu dokunduğunuz noktaya ortalandı." else null
        } else {
            val cx = p[0] + fx * 0.09f
            val cz = p[2] + fz * 0.09f
            newAnchor = s.createAnchor(Pose.makeTranslation(cx, p[1] + 0.01f, cz))
            newBox = ScanBox(-size / 2, -size / 2, -size / 2, size)
            placeMessage = null
        }
        anchor?.detach()
        anchor = newAnchor
        box = newBox
        state = State.PLACED
    }

    // ------------------------------------------------------------------ UI

    private fun onMainButton() {
        when (state) {
            State.SETUP -> Toast.makeText(this, if (type == ScanType.HEAD) "Önce ekranda kişinin yüzüne dokunun" else "Önce ekranda taranacak objeye dokunun", Toast.LENGTH_SHORT).show()
            State.PLACED -> startScanning()
            State.SCANNING -> state = State.PAUSED
            State.PAUSED -> state = State.SCANNING
            State.PROCESSING -> {}
        }
        updateUi()
    }

    private fun startScanning() {
        val b = box ?: return
        val rt = Runtime.getRuntime()
        val avail = rt.maxMemory() - (rt.totalMemory() - rt.freeMemory())
        var n = prefs.gridResolution(quality)
        val wanted = n
        while (n > 96 && n.toLong() * n * n * TsdfVolume.BYTES_PER_VOXEL > avail * 0.5) n -= 16
        if (n < wanted) Toast.makeText(this, "Bellek sınırı nedeniyle çözünürlük $n³ olarak ayarlandı", Toast.LENGTH_LONG).show()
        val dir = library.newScanDir()
        scanDir = dir
        btnMain.isEnabled = false
        lifecycleScope.launch {
            try {
                val e = withContext(Dispatchers.Default) {
                    ScanEngine(b, type, EngineSettings(n, prefs.depthSource, prefs.maxKeyframes), File(dir, "frames"), depthSupported)
                }
                engine = e
                scanStartMs = System.currentTimeMillis()
                state = State.SCANNING
                setupPanel.visibility = View.GONE
            } catch (oom: OutOfMemoryError) {
                Toast.makeText(this@ScanActivity, "Yetersiz bellek – daha düşük kalite seçin", Toast.LENGTH_LONG).show()
            } finally {
                btnMain.isEnabled = true
                updateUi()
            }
        }
    }

    private fun canFinish(): Boolean {
        val e = engine ?: return false
        return if (e.volume != null) e.integrated >= 3 else e.keyframeCount >= 3
    }

    private fun finishScan() {
        val e = engine ?: return
        if (!canFinish()) return
        state = State.PROCESSING
        ui.removeCallbacks(uiTick)
        processing.visibility = View.VISIBLE
        val stage = processing.findViewById<TextView>(R.id.processing_stage)
        val bar = processing.findViewById<LinearProgressIndicator>(R.id.processing_bar)
        glView.onPause()
        session?.pause()
        var lastUi = 0L
        val progress = Progress { f, label ->
            val now = System.currentTimeMillis()
            if (now - lastUi > 120 || f >= 1f) {
                lastUi = now
                runOnUiThread { stage.text = label; bar.setProgressCompat((f * 1000).toInt(), true) }
            }
        }
        val opts = ScanProcessor.options(prefs, type)
        lifecycleScope.launch {
            try {
                val rec = withContext(Dispatchers.Default) {
                    e.finish()
                    ScanProcessor.process(e, library, opts, progress)
                }
                engine = null
                startActivity(ResultActivity.intent(this@ScanActivity, rec.id))
                finish()
            } catch (t: Throwable) {
                Log.e("Tara3D", "processing failed", t)
                val msg = if (t is OutOfMemoryError) "Bellek yetersiz. Ayarlardan daha düşük kalite seçip tekrar deneyin." else (t.message ?: t.javaClass.simpleName)
                AlertDialog.Builder(this@ScanActivity)
                    .setTitle("Model oluşturulamadı")
                    .setMessage(msg)
                    .setCancelable(false)
                    .setPositiveButton(R.string.ok) { _, _ ->
                        scanDir?.deleteRecursively()
                        finish()
                    }
                    .show()
            }
        }
    }

    private fun confirmCancel() {
        if (state == State.PROCESSING) return
        if (engine == null) {
            scanDir?.deleteRecursively()
            finish()
            return
        }
        AlertDialog.Builder(this)
            .setMessage("Tarama iptal edilsin mi? Kaydedilmemiş veriler silinecek.")
            .setPositiveButton("İptal et") { _, _ ->
                engine?.finish()
                engine = null
                scanDir?.deleteRecursively()
                finish()
            }
            .setNegativeButton("Devam et", null)
            .show()
    }

    private fun updateUi() {
        val e = engine
        val status = when {
            state == State.PROCESSING -> ""
            !tracking && trackingText.isNotEmpty() -> trackingText
            !tracking -> "Kamera başlatılıyor… telefonu yavaşça hareket ettirin"
            state == State.SETUP && type == ScanType.OBJECT && !hasPlane -> "Yüzey aranıyor… telefonu yavaşça gezdirin"
            state == State.SETUP && type == ScanType.OBJECT -> "Taranacak objeye dokunun"
            state == State.SETUP -> "Kişinin yüzüne dokunun"
            state == State.PLACED -> placeMessage ?: "Kutu yerleşti. Gerekirse boyutu ayarlayıp Başlat'a basın"
            state == State.PAUSED -> "Duraklatıldı"
            else -> {
                val cov = ((e?.coverageFraction() ?: 0f) * 100).toInt()
                val dist = when {
                    camDistance < boxSize * 0.55f + 0.08f -> "  ·  çok yakın!"
                    camDistance > maxOf(1.2f, boxSize * 2.5f) -> "  ·  biraz yaklaşın"
                    else -> ""
                }
                "Taranıyor  %$cov$dist"
            }
        }
        statusText.text = status
        if (e != null) {
            val secs = (System.currentTimeMillis() - scanStartMs) / 1000
            statsText.text = if (e.volume != null)
                "Kare: ${e.integrated}  ·  Foto: ${e.keyframeCount}/${prefs.maxKeyframes}  ·  Derinlik: %${(e.lastDepthCoverage * 100).toInt()}  ·  ${e.lastIntegrateMs} ms  ·  ${secs}s"
            else
                "Fotoğraf: ${e.keyframeCount}/${prefs.maxKeyframes}  ·  ${secs}s  (derinlik yok – fotoğraf seti modu)"
            coverageView.update(e.coverage, e.currentAzimuth, state == State.SCANNING)
            e.lastError?.let { statsText.text = "Hata: ${it.message}" }
        } else {
            statsText.text = if (depthSupported || session == null) "" else "Derinlik desteklenmiyor – yalnızca fotoğraf seti kaydedilecek"
        }
        btnMain.text = when (state) {
            State.SCANNING -> getString(R.string.pause)
            State.PAUSED -> getString(R.string.resume)
            else -> getString(R.string.start)
        }
        btnFinish.isEnabled = canFinish() && state != State.PROCESSING
    }
}
