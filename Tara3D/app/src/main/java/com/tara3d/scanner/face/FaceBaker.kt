package com.tara3d.scanner.face

import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLES30
import com.tara3d.scanner.ar.GlUtil
import com.tara3d.scanner.core.RgbImage
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

/**
 * GPU texture baking for the face mesh. Each captured frame is rendered in the mesh's UV space;
 * every texel takes the camera colour from the frame in which its surface faced the camera most
 * directly (stored in the depth buffer as 1 - facing, so the depth test keeps the best view).
 * Uses exactly the projection ARCore uses to draw the preview, so it stays aligned with what the
 * user sees on screen.
 */
class FaceBaker(val size: Int = 2048) {
    private var fbo = 0
    private var colorTex = 0
    private var depthRb = 0
    private var copyFbo = 0
    private var copyTex = 0
    private var copyW = 0
    private var copyH = 0
    private var copyProgram = 0
    private var bakeProgram = 0
    private val vbo = IntArray(3)
    private var ibo = 0
    private var indexCount = 0
    private var vertexCount = 0
    var initialized = false
        private set
    var frames = 0
        private set

    private val quad: FloatBuffer = GlUtil.floatBuffer(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val quadUv: FloatBuffer = GlUtil.floatBuffer(floatArrayOf(0f, 0f, 1f, 0f, 0f, 1f, 1f, 1f))
    private var posBuf: FloatBuffer? = null
    private var nrmBuf: FloatBuffer? = null

    fun init(triangles: IntArray, uvs: FloatArray, vertices: Int, cameraTexW: Int, cameraTexH: Int) {
        vertexCount = vertices
        indexCount = triangles.size
        copyW = cameraTexW.coerceIn(64, 2048); copyH = cameraTexH.coerceIn(64, 2048)
        copyProgram = GlUtil.program(COPY_VS, COPY_FS)
        bakeProgram = GlUtil.program(BAKE_VS, BAKE_FS)

        val t = IntArray(2)
        GLES20.glGenTextures(2, t, 0)
        colorTex = t[0]; copyTex = t[1]
        for ((tex, w, h) in listOf(Triple(colorTex, size, size), Triple(copyTex, copyW, copyH))) {
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
            GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        }
        val rb = IntArray(1)
        GLES20.glGenRenderbuffers(1, rb, 0)
        depthRb = rb[0]
        GLES20.glBindRenderbuffer(GLES20.GL_RENDERBUFFER, depthRb)
        GLES20.glRenderbufferStorage(GLES20.GL_RENDERBUFFER, GLES30.GL_DEPTH_COMPONENT24, size, size)
        val f = IntArray(2)
        GLES20.glGenFramebuffers(2, f, 0)
        fbo = f[0]; copyFbo = f[1]
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, colorTex, 0)
        GLES20.glFramebufferRenderbuffer(GLES20.GL_FRAMEBUFFER, GLES20.GL_DEPTH_ATTACHMENT, GLES20.GL_RENDERBUFFER, depthRb)
        check(GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER) == GLES20.GL_FRAMEBUFFER_COMPLETE) { "bake FBO incomplete" }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, copyFbo)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, copyTex, 0)
        check(GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER) == GLES20.GL_FRAMEBUFFER_COMPLETE) { "copy FBO incomplete" }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)

        GLES20.glGenBuffers(3, vbo, 0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[2])
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, uvs.size * 4, GlUtil.floatBuffer(uvs), GLES20.GL_STATIC_DRAW)
        val ib = IntArray(1)
        GLES20.glGenBuffers(1, ib, 0)
        ibo = ib[0]
        GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, ibo)
        GLES20.glBufferData(GLES20.GL_ELEMENT_ARRAY_BUFFER, triangles.size * 4, GlUtil.intBuffer(triangles), GLES20.GL_STATIC_DRAW)
        GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, 0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
        posBuf = GlUtil.floatBuffer(vertices * 3)
        nrmBuf = GlUtil.floatBuffer(vertices * 3)
        initialized = true
        clear()
    }

    fun clear() {
        if (!initialized) return
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glViewport(0, 0, size, size)
        GLES20.glClearColor(0f, 0f, 0f, 0f)
        GLES20.glClearDepthf(1f)
        GLES20.glDepthMask(true)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        frames = 0
    }

    /**
     * @param ndcToUv camera-texture UV of the NDC corners (-1,-1), (1,-1), (-1,1)
     * @param positions face-local vertex positions, @param normals face-local normals
     */
    fun bake(
        cameraTexture: Int, ndcToUv: FloatArray, viewProj: FloatArray, model: FloatArray, camPos: FloatArray,
        positions: FloatArray, normals: FloatArray, viewportW: Int, viewportH: Int,
    ) {
        if (!initialized) return
        // 1) copy the external camera texture into a regular 2D texture
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0) // client-side arrays below
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, copyFbo)
        GLES20.glViewport(0, 0, copyW, copyH)
        GLES20.glDisable(GLES20.GL_DEPTH_TEST)
        GLES20.glDisable(GLES20.GL_BLEND)
        GLES20.glUseProgram(copyProgram)
        val aPos = GLES20.glGetAttribLocation(copyProgram, "a_Position")
        val aTex = GLES20.glGetAttribLocation(copyProgram, "a_TexCoord")
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTexture)
        GLES20.glUniform1i(GLES20.glGetUniformLocation(copyProgram, "u_Texture"), 0)
        quad.position(0); quadUv.position(0)
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, quad)
        GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 0, quadUv)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glEnableVertexAttribArray(aTex)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aTex)

        // 2) bake into the atlas
        val pb = posBuf!!; val nb = nrmBuf!!
        pb.position(0); pb.put(positions, 0, vertexCount * 3); pb.position(0)
        nb.position(0); nb.put(normals, 0, vertexCount * 3); nb.position(0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[0])
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, vertexCount * 12, pb, GLES20.GL_DYNAMIC_DRAW)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[1])
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, vertexCount * 12, nb, GLES20.GL_DYNAMIC_DRAW)

        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glViewport(0, 0, size, size)
        GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        GLES20.glDepthFunc(GLES20.GL_LEQUAL)
        GLES20.glDepthMask(true)
        GLES20.glDisable(GLES20.GL_CULL_FACE)
        GLES20.glUseProgram(bakeProgram)
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(bakeProgram, "uModel"), 1, false, model, 0)
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(bakeProgram, "uViewProj"), 1, false, viewProj, 0)
        GLES20.glUniform3f(GLES20.glGetUniformLocation(bakeProgram, "uCamPos"), camPos[0], camPos[1], camPos[2])
        GLES20.glUniform2f(GLES20.glGetUniformLocation(bakeProgram, "uT0"), ndcToUv[0], ndcToUv[1])
        GLES20.glUniform2f(GLES20.glGetUniformLocation(bakeProgram, "uTx"), ndcToUv[2] - ndcToUv[0], ndcToUv[3] - ndcToUv[1])
        GLES20.glUniform2f(GLES20.glGetUniformLocation(bakeProgram, "uTy"), ndcToUv[4] - ndcToUv[0], ndcToUv[5] - ndcToUv[1])
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, copyTex)
        GLES20.glUniform1i(GLES20.glGetUniformLocation(bakeProgram, "uCam"), 0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[0])
        GLES20.glVertexAttribPointer(0, 3, GLES20.GL_FLOAT, false, 0, 0)
        GLES20.glEnableVertexAttribArray(0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[1])
        GLES20.glVertexAttribPointer(1, 3, GLES20.GL_FLOAT, false, 0, 0)
        GLES20.glEnableVertexAttribArray(1)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[2])
        GLES20.glVertexAttribPointer(2, 2, GLES20.GL_FLOAT, false, 0, 0)
        GLES20.glEnableVertexAttribArray(2)
        GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, ibo)
        GLES20.glDrawElements(GLES20.GL_TRIANGLES, indexCount, GLES20.GL_UNSIGNED_INT, 0)
        GLES20.glDisableVertexAttribArray(0)
        GLES20.glDisableVertexAttribArray(1)
        GLES20.glDisableVertexAttribArray(2)
        GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, 0)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        GLES20.glViewport(0, 0, viewportW, viewportH)
        GLES20.glDepthFunc(GLES20.GL_LESS)
        GlUtil.checkError("face bake")
        frames++
    }

    /** Reads the atlas back (GL thread). Returns the image and which texels were seen. */
    fun readTexture(): Pair<RgbImage, BooleanArray> {
        val buf = ByteBuffer.allocateDirect(size * size * 4).order(ByteOrder.nativeOrder())
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glReadPixels(0, 0, size, size, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        val img = RgbImage(size, size)
        val known = BooleanArray(size * size)
        for (i in 0 until size * size) {
            val r = buf.get(i * 4).toInt() and 0xFF
            val g = buf.get(i * 4 + 1).toInt() and 0xFF
            val b = buf.get(i * 4 + 2).toInt() and 0xFF
            val a = buf.get(i * 4 + 3).toInt() and 0xFF
            if (a > 0) {
                img.pixels[i] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
                known[i] = true
            }
        }
        return img to known
    }

    fun release() {
        if (!initialized) return
        GLES20.glDeleteFramebuffers(2, intArrayOf(fbo, copyFbo), 0)
        GLES20.glDeleteTextures(2, intArrayOf(colorTex, copyTex), 0)
        GLES20.glDeleteRenderbuffers(1, intArrayOf(depthRb), 0)
        GLES20.glDeleteBuffers(3, vbo, 0)
        GLES20.glDeleteBuffers(1, intArrayOf(ibo), 0)
        initialized = false
    }

    companion object {
        /** Grows known texels into unknown ones (seam padding), then fills the rest with the mean. */
        fun dilate(img: RgbImage, known: BooleanArray, iterations: Int) {
            val w = img.width; val h = img.height
            var cur = known
            for (it in 0 until iterations) {
                val next = cur.copyOf()
                var changed = false
                for (y in 0 until h) for (x in 0 until w) {
                    val i = y * w + x
                    if (cur[i]) continue
                    var r = 0; var g = 0; var b = 0; var n = 0
                    if (x > 0 && cur[i - 1]) { val c = img.pixels[i - 1]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; b += c and 0xFF; n++ }
                    if (x < w - 1 && cur[i + 1]) { val c = img.pixels[i + 1]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; b += c and 0xFF; n++ }
                    if (y > 0 && cur[i - w]) { val c = img.pixels[i - w]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; b += c and 0xFF; n++ }
                    if (y < h - 1 && cur[i + w]) { val c = img.pixels[i + w]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; b += c and 0xFF; n++ }
                    if (n > 0) {
                        img.pixels[i] = (0xFF shl 24) or ((r / n) shl 16) or ((g / n) shl 8) or (b / n)
                        next[i] = true
                        changed = true
                    }
                }
                cur = next
                if (!changed) break
            }
            var r = 0L; var g = 0L; var b = 0L; var n = 0L
            for (i in cur.indices) if (cur[i]) { val c = img.pixels[i]; r += c shr 16 and 0xFF; g += c shr 8 and 0xFF; b += c and 0xFF; n++ }
            val mean = if (n > 0) (0xFF shl 24) or ((r / n).toInt() shl 16) or ((g / n).toInt() shl 8) or (b / n).toInt() else 0xFF9C8070.toInt()
            for (i in cur.indices) if (!cur[i]) img.pixels[i] = mean
        }

        private const val COPY_VS = """
attribute vec4 a_Position;
attribute vec2 a_TexCoord;
varying vec2 v_TexCoord;
void main() { gl_Position = a_Position; v_TexCoord = a_TexCoord; }
"""
        private const val COPY_FS = """
#extension GL_OES_EGL_image_external : require
precision mediump float;
varying vec2 v_TexCoord;
uniform samplerExternalOES u_Texture;
void main() { gl_FragColor = texture2D(u_Texture, v_TexCoord); }
"""
        private const val BAKE_VS = """#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec4 vClip;
out vec3 vN;
out vec3 vW;
void main() {
    vec4 w = uModel * vec4(aPos, 1.0);
    vW = w.xyz;
    vN = mat3(uModel) * aNormal;
    vClip = uViewProj * w;
    gl_Position = vec4(aUv.x * 2.0 - 1.0, aUv.y * 2.0 - 1.0, 0.0, 1.0);
}
"""
        private const val BAKE_FS = """#version 300 es
precision highp float;
uniform sampler2D uCam;
uniform vec2 uT0;
uniform vec2 uTx;
uniform vec2 uTy;
uniform vec3 uCamPos;
in vec4 vClip;
in vec3 vN;
in vec3 vW;
out vec4 oColor;
void main() {
    if (vClip.w <= 0.0) discard;
    vec2 ndc = vClip.xy / vClip.w;
    if (abs(ndc.x) > 0.97 || abs(ndc.y) > 0.97) discard;
    vec3 toCam = normalize(uCamPos - vW);
    float facing = dot(normalize(vN), toCam);
    if (facing < 0.3) discard;
    vec2 uv = uT0 + (ndc.x * 0.5 + 0.5) * uTx + (ndc.y * 0.5 + 0.5) * uTy;
    oColor = vec4(texture(uCam, uv).rgb, 1.0);
    gl_FragDepth = 1.0 - facing;
}
"""
    }
}
