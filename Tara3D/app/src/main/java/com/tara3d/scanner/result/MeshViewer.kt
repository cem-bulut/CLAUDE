package com.tara3d.scanner.result

import android.content.Context
import android.graphics.Bitmap
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.opengl.Matrix
import android.util.AttributeSet
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import com.tara3d.scanner.ar.GlUtil
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.util.AndroidImageCodec
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** Interactive orbit viewer for a scanned mesh (drag = rotate, pinch = zoom, two fingers = pan). */
class MeshViewer @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : GLSurfaceView(context, attrs) {

    enum class Shading(val label: String) { COLOR("Renk"), COLOR_LIT("Renk + ışık"), GEOMETRY("Geometri") }

    private val renderer = ViewerRenderer()
    var shading = Shading.COLOR
        set(v) { field = v; requestRender() }

    private var yaw = 0.6f
    private var pitch = 0.35f
    private var distance = 1f
    private var baseDistance = 1f
    private val target = FloatArray(3)
    private val pan = FloatArray(3)
    private var lastX = 0f; private var lastY = 0f
    private var lastMidX = 0f; private var lastMidY = 0f
    private var pointers = 0

    private val scaleDetector = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScale(d: ScaleGestureDetector): Boolean {
            distance = (distance / d.scaleFactor).coerceIn(baseDistance * 0.15f, baseDistance * 6f)
            requestRender()
            return true
        }
    })
    private val tapDetector = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDoubleTap(e: MotionEvent): Boolean { resetView(); return true }
    })

    init {
        setEGLContextClientVersion(3)
        setEGLConfigChooser(8, 8, 8, 8, 24, 0)
        preserveEGLContextOnPause = true
        setRenderer(renderer)
        renderMode = RENDERMODE_WHEN_DIRTY
    }

    fun setMesh(mesh: MeshData) {
        val b = mesh.bounds()
        target[0] = b.centerX; target[1] = b.centerY; target[2] = b.centerZ
        val radius = 0.5f * sqrt(b.sizeX * b.sizeX + b.sizeY * b.sizeY + b.sizeZ * b.sizeZ)
        baseDistance = maxOf(0.05f, radius / kotlin.math.tan(Math.toRadians(22.0)).toFloat() * 1.1f)
        resetView()
        queueEvent { renderer.upload(mesh) }
        requestRender()
    }

    fun resetView() {
        yaw = 0.6f; pitch = 0.3f; distance = baseDistance
        pan.fill(0f)
        requestRender()
    }

    override fun onTouchEvent(ev: MotionEvent): Boolean {
        scaleDetector.onTouchEvent(ev)
        tapDetector.onTouchEvent(ev)
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> { lastX = ev.x; lastY = ev.y; pointers = 1 }
            MotionEvent.ACTION_POINTER_DOWN -> {
                pointers = ev.pointerCount
                lastMidX = (ev.getX(0) + ev.getX(1)) / 2; lastMidY = (ev.getY(0) + ev.getY(1)) / 2
            }
            MotionEvent.ACTION_POINTER_UP -> {
                pointers = ev.pointerCount - 1
                val keep = if (ev.actionIndex == 0) 1 else 0
                lastX = ev.getX(keep); lastY = ev.getY(keep)
            }
            MotionEvent.ACTION_MOVE -> {
                if (ev.pointerCount >= 2) {
                    val mx = (ev.getX(0) + ev.getX(1)) / 2; val my = (ev.getY(0) + ev.getY(1)) / 2
                    val dx = mx - lastMidX; val dy = my - lastMidY
                    lastMidX = mx; lastMidY = my
                    val k = distance / height * 1.0f
                    // pan in the camera plane
                    val rx = cos(yaw); val rz = -sin(yaw)
                    pan[0] -= dx * k * rx; pan[2] -= dx * k * rz
                    pan[1] += dy * k
                } else if (!scaleDetector.isInProgress && pointers == 1) {
                    val dx = ev.x - lastX; val dy = ev.y - lastY
                    lastX = ev.x; lastY = ev.y
                    yaw -= dx * 0.008f
                    pitch = (pitch + dy * 0.008f).coerceIn(-1.5f, 1.5f)
                }
                requestRender()
            }
        }
        return true
    }

    private inner class ViewerRenderer : Renderer {
        private var program = 0
        private val vbo = IntArray(4)
        private var ibo = 0
        private var texture = 0
        private var indexCount = 0
        private var hasTexture = false
        private val proj = FloatArray(16)
        private val view = FloatArray(16)
        private val mvp = FloatArray(16)
        private var aspect = 1f

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            GLES20.glClearColor(0.11f, 0.13f, 0.15f, 1f)
            GLES20.glEnable(GLES20.GL_DEPTH_TEST)
            program = GlUtil.program(VS, FS)
            GLES20.glGenBuffers(4, vbo, 0)
            val ib = IntArray(1); GLES20.glGenBuffers(1, ib, 0); ibo = ib[0]
            val t = IntArray(1); GLES20.glGenTextures(1, t, 0); texture = t[0]
            pending?.let { upload(it) }
        }

        private var pending: MeshData? = null

        fun upload(mesh: MeshData) {
            pending = mesh
            if (program == 0) return
            val n = mesh.vertexCount
            if (mesh.normals == null) mesh.computeNormals()
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[0])
            GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, n * 12, GlUtil.floatBuffer(mesh.positions), GLES20.GL_STATIC_DRAW)
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[1])
            GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, n * 12, GlUtil.floatBuffer(mesh.normals!!), GLES20.GL_STATIC_DRAW)
            val colors = mesh.colors ?: IntArray(n) { -1 }
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[2])
            GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, n * 4, GlUtil.colorBuffer(colors), GLES20.GL_STATIC_DRAW)
            val uv = mesh.uvs ?: FloatArray(n * 2)
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[3])
            GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, n * 8, GlUtil.floatBuffer(uv), GLES20.GL_STATIC_DRAW)
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
            GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, ibo)
            GLES20.glBufferData(GLES20.GL_ELEMENT_ARRAY_BUFFER, mesh.indices.size * 4, GlUtil.intBuffer(mesh.indices), GLES20.GL_STATIC_DRAW)
            GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, 0)
            indexCount = mesh.indices.size
            val tex = mesh.texture
            hasTexture = tex != null && mesh.uvs != null
            if (hasTexture) {
                val bmp: Bitmap = AndroidImageCodec.toBitmap(tex!!)
                GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
                GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, bmp, 0)
                bmp.recycle()
            }
            GlUtil.checkError("viewer upload")
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            GLES20.glViewport(0, 0, width, height)
            aspect = width.toFloat() / maxOf(1, height)
        }

        override fun onDrawFrame(gl: GL10?) {
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
            if (indexCount == 0) return
            val tx = target[0] + pan[0]; val ty = target[1] + pan[1]; val tz = target[2] + pan[2]
            val ex = tx + distance * cos(pitch) * sin(yaw)
            val ey = ty + distance * sin(pitch)
            val ez = tz + distance * cos(pitch) * cos(yaw)
            Matrix.perspectiveM(proj, 0, 45f, aspect, distance * 0.01f, distance * 20f)
            Matrix.setLookAtM(view, 0, ex, ey, ez, tx, ty, tz, 0f, 1f, 0f)
            Matrix.multiplyMM(mvp, 0, proj, 0, view, 0)
            var lx = ex - tx; var ly = ey - ty + distance * 0.6f; var lz = ez - tz
            val ll = sqrt(lx * lx + ly * ly + lz * lz); lx /= ll; ly /= ll; lz /= ll

            GLES20.glUseProgram(program)
            GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(program, "u_Mvp"), 1, false, mvp, 0)
            GLES20.glUniform3f(GLES20.glGetUniformLocation(program, "u_LightDir"), lx, ly, lz)
            val sh = shading
            GLES20.glUniform1f(GLES20.glGetUniformLocation(program, "u_UseTex"), if (hasTexture) 1f else 0f)
            GLES20.glUniform1f(GLES20.glGetUniformLocation(program, "u_Light"), if (sh == Shading.COLOR) 0f else 1f)
            GLES20.glUniform1f(GLES20.glGetUniformLocation(program, "u_ShowColor"), if (sh == Shading.GEOMETRY) 0f else 1f)
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
            GLES20.glUniform1i(GLES20.glGetUniformLocation(program, "u_Tex"), 0)
            val attrs = arrayOf("a_Pos" to 3, "a_Normal" to 3, "a_Color" to 4, "a_Uv" to 2)
            val locs = IntArray(4)
            for (i in 0 until 4) {
                val loc = GLES20.glGetAttribLocation(program, attrs[i].first)
                locs[i] = loc
                if (loc < 0) continue
                GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[i])
                if (i == 2) GLES20.glVertexAttribPointer(loc, 4, GLES20.GL_UNSIGNED_BYTE, true, 0, 0)
                else GLES20.glVertexAttribPointer(loc, attrs[i].second, GLES20.GL_FLOAT, false, 0, 0)
                GLES20.glEnableVertexAttribArray(loc)
            }
            GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, ibo)
            GLES20.glDrawElements(GLES20.GL_TRIANGLES, indexCount, GLES20.GL_UNSIGNED_INT, 0)
            for (loc in locs) if (loc >= 0) GLES20.glDisableVertexAttribArray(loc)
            GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, 0)
            GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
        }
    }

    companion object {
        private const val VS = """
uniform mat4 u_Mvp;
attribute vec3 a_Pos;
attribute vec3 a_Normal;
attribute vec4 a_Color;
attribute vec2 a_Uv;
varying vec3 v_N;
varying vec4 v_C;
varying vec2 v_Uv;
void main() { gl_Position = u_Mvp * vec4(a_Pos, 1.0); v_N = a_Normal; v_C = a_Color; v_Uv = a_Uv; }
"""
        private const val FS = """
precision mediump float;
uniform sampler2D u_Tex;
uniform float u_UseTex;
uniform float u_Light;
uniform float u_ShowColor;
uniform vec3 u_LightDir;
varying vec3 v_N;
varying vec4 v_C;
varying vec2 v_Uv;
void main() {
    vec3 base = mix(v_C.rgb, texture2D(u_Tex, v_Uv).rgb, u_UseTex);
    base = mix(vec3(0.80), base, u_ShowColor);
    vec3 n = normalize(v_N);
    if (!gl_FrontFacing) n = -n;
    float d = max(dot(n, u_LightDir), 0.0);
    float shade = mix(1.0, 0.30 + 0.80 * d, u_Light);
    gl_FragColor = vec4(base * shade, 1.0);
}
"""
    }
}
