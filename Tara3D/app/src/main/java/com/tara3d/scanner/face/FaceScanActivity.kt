package com.tara3d.scanner.face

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
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.ar.core.AugmentedFace
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.CameraNotAvailableException
import com.tara3d.scanner.R
import com.tara3d.scanner.ar.ArSupport
import com.tara3d.scanner.ar.BackgroundRenderer
import com.tara3d.scanner.ar.DisplayRotationHelper
import com.tara3d.scanner.ar.PointRenderer
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.MeshOps
import com.tara3d.scanner.core.RgbImage
import com.tara3d.scanner.core.SubdivisionLevel
import com.tara3d.scanner.core.LoopSubdivision
import com.tara3d.scanner.result.ResultActivity
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.atan2
import kotlin.math.sqrt

/** Front-camera face capture: ARCore face mesh, Loop-subdivided, with a GPU-baked photo texture. */
class FaceScanActivity : AppCompatActivity(), GLSurfaceView.Renderer {

    companion object {
        fun intent(context: Context) = Intent(context, FaceScanActivity::class.java)
        private const val TEXTURE_SIZE = 2048
    }

    private enum class State { WAITING, CAPTURING, PROCESSING }

    @Volatile private var state = State.WAITING
    private var session: Session? = null
    private var installRequested = false
    private var permissionAsked = false
    private var textureSet = false
    private var cameraTexW = 1280
    private var cameraTexH = 720

    private lateinit var glView: GLSurfaceView
    private lateinit var rotationHelper: DisplayRotationHelper
    private val background = BackgroundRenderer()
    private val points = PointRenderer()
    private val baker = FaceBaker(TEXTURE_SIZE)

    // topology (built from the first tracked face)
    private var level1: SubdivisionLevel? = null
    private var level2: SubdivisionLevel? = null
    private var subTriangles: IntArray? = null
    private var subUvs: FloatArray? = null
    private var posSum: DoubleArray? = null
    private var subPos = FloatArray(0)
    private var subNrm = FloatArray(0)
    @Volatile private var accumulated = 0
    private var pointVersion = 0
    private var pointColors = IntArray(0)

    private var viewportW = 1; private var viewportH = 1
    private val viewM = FloatArray(16)
    private val projM = FloatArray(16)
    private val vpM = FloatArray(16)
    private val modelM = FloatArray(16)
    private val mvpM = FloatArray(16)
    private var lastBakeNs = 0L
    private var orientationChecked = false

    @Volatile private var faceTracked = false
    @Volatile private var yawDeg = 0f
    @Volatile private var pitchDeg = 0f
    /** front, one side, other side, up, down */
    private val coverage = BooleanArray(5)
    @Volatile private var glError: String? = null

    private val ui = Handler(Looper.getMainLooper())
    private val uiTick = object : Runnable {
        override fun run() { updateUi(); ui.postDelayed(this, 200) }
    }
    private lateinit var statusText: TextView
    private lateinit var hintText: TextView
    private lateinit var statsText: TextView
    private lateinit var btnMain: Button
    private lateinit var btnFinish: Button
    private lateinit var processing: View

    private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (!granted) {
            Toast.makeText(this, R.string.camera_permission, Toast.LENGTH_LONG).show()
            finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_face_scan)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        statusText = findViewById(R.id.status_text)
        hintText = findViewById(R.id.hint_text)
        statsText = findViewById(R.id.stats_text)
        btnMain = findViewById(R.id.btn_main)
        btnFinish = findViewById(R.id.btn_finish)
        processing = findViewById(R.id.processing)
        rotationHelper = DisplayRotationHelper(this)
        glView = findViewById(R.id.gl_view)
        glView.preserveEGLContextOnPause = true
        glView.setEGLContextClientVersion(3)
        glView.setEGLConfigChooser(8, 8, 8, 8, 16, 0)
        glView.setRenderer(this)
        glView.renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        btnMain.setOnClickListener {
            when (state) {
                State.WAITING -> if (faceTracked) {
                    // a pause keeps what was captured; only a fresh start clears the atlas
                    if (accumulated == 0) {
                        glView.queueEvent { baker.clear(); posSum?.fill(0.0); accumulated = 0 }
                        coverage.fill(false)
                    }
                    state = State.CAPTURING
                } else Toast.makeText(this, "Yüzünüz algılanmadı", Toast.LENGTH_SHORT).show()
                State.CAPTURING -> state = State.WAITING
                State.PROCESSING -> {}
            }
            updateUi()
        }
        btnFinish.setOnClickListener { finishCapture() }
        findViewById<Button>(R.id.btn_cancel).setOnClickListener { finish() }
        hintText.text = "Telefonu kol mesafesinde, yüz hizasında tutun. İyi ve eşit ışık kullanın, nötr bir ifadeyle bakın. " +
            "Başlat'a basın, sonra başınızı yavaşça sağa, sola, yukarı ve aşağı çevirin."
    }

    override fun onResume() {
        super.onResume()
        if (state == State.PROCESSING) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            if (!permissionAsked) { permissionAsked = true; permissionLauncher.launch(Manifest.permission.CAMERA) }
            return
        }
        if (session == null) {
            try {
                if (!ArSupport.ensureInstalled(this, !installRequested)) { installRequested = true; return }
                val s = ArSupport.createFaceSession(this)
                val ts = s.cameraConfig.textureSize
                cameraTexW = ts.width; cameraTexH = ts.height
                session = s
                textureSet = false
            } catch (e: Exception) {
                fatal(ArSupport.describe(e))
                return
            }
        }
        try {
            session!!.resume()
        } catch (e: CameraNotAvailableException) {
            fatal("Ön kamera açılamadı.")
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
        if (state == State.CAPTURING) state = State.WAITING
        if (session != null) {
            rotationHelper.onPause()
            glView.onPause()
            session?.pause()
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        session?.close()
        session = null
    }

    private fun fatal(msg: String) {
        if (isFinishing) return
        AlertDialog.Builder(this).setTitle("Yüz taraması başlatılamadı").setMessage(msg).setCancelable(false)
            .setPositiveButton(R.string.ok) { _, _ -> finish() }.show()
    }

    // ------------------------------------------------------------------ GL thread

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glClearColor(0f, 0f, 0f, 1f)
        background.createOnGlThread()
        points.createOnGlThread()
        textureSet = false
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewportW = width; viewportH = height
        GLES20.glViewport(0, 0, width, height)
        rotationHelper.onSurfaceChanged(width, height)
    }

    override fun onDrawFrame(gl: GL10?) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        val s = session ?: return
        if (state == State.PROCESSING) return
        try {
            if (!textureSet) { s.setCameraTextureName(background.textureId); textureSet = true }
            rotationHelper.updateSessionIfNeeded(s)
            val frame = s.update()
            val camera = frame.camera
            background.draw(frame)
            if (camera.trackingState != TrackingState.TRACKING) { faceTracked = false; return }
            val face = s.getAllTrackables(AugmentedFace::class.java).firstOrNull { it.trackingState == TrackingState.TRACKING }
            if (face == null) { faceTracked = false; return }
            faceTracked = true
            camera.getProjectionMatrix(projM, 0, 0.05f, 10f)
            camera.getViewMatrix(viewM, 0)
            Matrix.multiplyMM(vpM, 0, projM, 0, viewM, 0)
            face.centerPose.toMatrix(modelM, 0)
            Matrix.multiplyMM(mvpM, 0, vpM, 0, modelM, 0)

            val vb = face.meshVertices
            val raw = FloatArray(vb.limit()).also { vb.position(0); vb.get(it) }
            val vCount = raw.size / 3
            if (level1 == null) buildTopology(face, vCount)
            val l1 = level1!!; val l2 = level2!!
            val p1 = l1.apply(raw)
            subPos = l2.apply(p1, if (subPos.size == l2.outCount * 3) subPos else FloatArray(l2.outCount * 3))
            computeNormals(subPos, subTriangles!!)

            // head orientation relative to the camera, in face coordinates
            val camPose = camera.pose
            val local = face.centerPose.inverse().transformPoint(floatArrayOf(camPose.tx(), camPose.ty(), camPose.tz()))
            yawDeg = Math.toDegrees(atan2(local[0], local[2]).toDouble()).toFloat()
            pitchDeg = Math.toDegrees(atan2(local[1], sqrt(local[0] * local[0] + local[2] * local[2])).toDouble()).toFloat()

            // The baker keeps only texels whose normal faces the camera, so the triangles must wind
            // outward. Check once against the (tracked, hence visible) face and flip if needed.
            if (!orientationChecked) {
                var dot = 0.0
                val n = subNrm; val p = subPos
                for (k in 0 until l2.outCount * 3 step 3) {
                    dot += n[k] * (local[0] - p[k]) + n[k + 1] * (local[1] - p[k + 1]) + n[k + 2] * (local[2] - p[k + 2])
                }
                if (dot < 0) {
                    val t = subTriangles!!
                    for (i in t.indices step 3) { val tmp = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = tmp }
                    computeNormals(subPos, t)
                }
                orientationChecked = true
            }

            if (state == State.CAPTURING && glError == null) {
                val now = System.nanoTime()
                if (now - lastBakeNs > 90_000_000L) {
                    lastBakeNs = now
                    try {
                        if (!baker.initialized) baker.init(subTriangles!!, subUvs!!, l2.outCount, cameraTexW, cameraTexH)
                        background.updateGeometry(frame)
                        baker.bake(background.textureId, background.ndcToUv, vpM, modelM, floatArrayOf(camPose.tx(), camPose.ty(), camPose.tz()), subPos, subNrm, viewportW, viewportH)
                    } catch (t: Throwable) {
                        Log.e("Tara3D", "face bake failed", t)
                        glError = t.message ?: t.javaClass.simpleName
                        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
                        GLES20.glViewport(0, 0, viewportW, viewportH)
                        throw t
                    }
                    val sum = posSum!!
                    for (i in subPos.indices) sum[i] += subPos[i]
                    accumulated++
                    updateCoverage()
                }
            }
            // overlay: mesh vertices as dots
            if (pointColors.size != l2.outCount) pointColors = IntArray(l2.outCount)
            val c = if (state == State.CAPTURING) 0xFF3DDC84.toInt() else 0xFFFFFFFF.toInt()
            if (pointColors.isEmpty() || pointColors[0] != c) pointColors.fill(c)
            points.update(++pointVersion, subPos, pointColors)
            GLES20.glEnable(GLES20.GL_DEPTH_TEST)
            points.draw(mvpM, 2.5f)
        } catch (t: Throwable) {
            Log.w("Tara3D", "face draw failed", t)
        }
    }

    private fun buildTopology(face: AugmentedFace, vCount: Int) {
        val ib = face.meshTriangleIndices
        val tris = IntArray(ib.limit()) { ib.get(it).toInt() and 0xFFFF }
        val tb = face.meshTextureCoordinates
        val uv = FloatArray(tb.limit()).also { tb.position(0); tb.get(it) }
        val l1 = LoopSubdivision.build(tris, vCount)
        val l2 = LoopSubdivision.build(l1.triangles, l1.outCount)
        level1 = l1; level2 = l2
        subTriangles = l2.triangles
        subUvs = l2.applyUv(l1.applyUv(uv))
        posSum = DoubleArray(l2.outCount * 3)
        subNrm = FloatArray(l2.outCount * 3)
    }

    private fun computeNormals(p: FloatArray, tris: IntArray) {
        val m = MeshData(p, tris)
        m.computeNormals()
        subNrm = m.normals!!
    }

    private fun updateCoverage() {
        val y = yawDeg; val p = pitchDeg
        if (kotlin.math.abs(y) < 12 && kotlin.math.abs(p) < 12) coverage[0] = true
        if (y < -22) coverage[1] = true
        if (y > 22) coverage[2] = true
        if (p > 12) coverage[3] = true
        if (p < -10) coverage[4] = true
    }

    // ------------------------------------------------------------------ UI

    private fun updateUi() {
        glError?.let { statsText.text = "Grafik hatası: $it" }
        statusText.text = when {
            state == State.PROCESSING -> ""
            !faceTracked -> "Yüz aranıyor… kameraya bakın"
            state == State.WAITING -> "Yüz algılandı – Başlat'a basın"
            else -> {
                val next = when {
                    !coverage[0] -> "Kameraya düz bakın"
                    !coverage[1] && !coverage[2] -> "Başınızı yavaşça bir yana çevirin"
                    !coverage[1] || !coverage[2] -> "Şimdi diğer yana çevirin"
                    !coverage[3] -> "Hafifçe yukarı bakın"
                    !coverage[4] -> "Hafifçe aşağı bakın"
                    else -> "Harika! Bitir'e basabilirsiniz"
                }
                next
            }
        }
        val names = arrayOf("Ön", "Yan 1", "Yan 2", "Yukarı", "Aşağı")
        if (glError == null) statsText.text = names.indices.joinToString("   ") { (if (coverage[it]) "✓ " else "○ ") + names[it] } +
            "\nKare: $accumulated"
        btnMain.text = when {
            state == State.CAPTURING -> getString(R.string.pause)
            accumulated > 0 -> getString(R.string.resume)
            else -> getString(R.string.start)
        }
        btnFinish.isEnabled = accumulated >= 8 && state != State.PROCESSING
    }

    private fun finishCapture() {
        if (accumulated < 8) return
        state = State.PROCESSING
        ui.removeCallbacks(uiTick)
        processing.visibility = View.VISIBLE
        val stage = processing.findViewById<TextView>(R.id.processing_stage)
        val bar = processing.findViewById<LinearProgressIndicator>(R.id.processing_bar)
        stage.text = "Doku okunuyor"
        bar.isIndeterminate = true
        // read the atlas on the GL thread, then build the mesh in the background
        glView.queueEvent {
            val result = runCatching { baker.readTexture() }
            val sum = posSum
            val count = accumulated
            val tris = subTriangles
            val uvs = subUvs
            runOnUiThread {
                glView.onPause()
                session?.pause()
                val raw = result.getOrNull()
                if (raw == null || sum == null || tris == null || uvs == null) {
                    showError(result.exceptionOrNull()?.message ?: "Doku okunamadı")
                    return@runOnUiThread
                }
                stage.text = "Model oluşturuluyor"
                lifecycleScope.launch {
                    try {
                        val id = withContext(Dispatchers.Default) { buildAndSave(raw.first, raw.second, sum, count, tris, uvs) }
                        startActivity(ResultActivity.intent(this@FaceScanActivity, id))
                        finish()
                    } catch (t: Throwable) {
                        Log.e("Tara3D", "face save failed", t)
                        showError(t.message ?: t.javaClass.simpleName)
                    }
                }
            }
        }
    }

    private fun buildAndSave(tex: RgbImage, known: BooleanArray, sum: DoubleArray, count: Int, tris: IntArray, uvs: FloatArray): String {
        FaceBaker.dilate(tex, known, 32)
        val pos = FloatArray(sum.size) { (sum[it] / count).toFloat() }
        val mesh = MeshData(pos, tris.copyOf(), null, null, uvs.copyOf(), tex)
        mesh.computeNormals()
        val offset = MeshOps.recenter(mesh, centerY = true)
        val lib = ScanLibrary(this)
        val dir = lib.newScanDir()
        val rec = lib.commit(dir, ScanType.FACE, mesh, tex, offset, 0, mapOf("frames" to count.toString()))
        return rec.id
    }

    private fun showError(msg: String) {
        AlertDialog.Builder(this).setTitle("Model oluşturulamadı").setMessage(msg).setCancelable(false)
            .setPositiveButton(R.string.ok) { _, _ -> finish() }.show()
    }
}
