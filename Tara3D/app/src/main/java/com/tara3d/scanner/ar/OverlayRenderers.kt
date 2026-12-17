package com.tara3d.scanner.ar

import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.FloatBuffer

/** Coloured line segments in world space (scan box, guides). */
class LineRenderer {
    private var program = 0
    private var aPos = 0
    private var uMvp = 0
    private var uColor = 0
    private var buffer: FloatBuffer = GlUtil.floatBuffer(256)

    fun createOnGlThread() {
        program = GlUtil.program(
            "uniform mat4 u_Mvp; attribute vec3 a_Pos; void main(){ gl_Position = u_Mvp * vec4(a_Pos, 1.0); }",
            "precision mediump float; uniform vec4 u_Color; void main(){ gl_FragColor = u_Color; }",
        )
        aPos = GLES20.glGetAttribLocation(program, "a_Pos")
        uMvp = GLES20.glGetUniformLocation(program, "u_Mvp")
        uColor = GLES20.glGetUniformLocation(program, "u_Color")
    }

    fun draw(lines: FloatArray, mvp: FloatArray, r: Float, g: Float, b: Float, a: Float, width: Float = 4f) {
        if (lines.isEmpty()) return
        if (buffer.capacity() < lines.size) buffer = GlUtil.floatBuffer(lines.size)
        buffer.position(0); buffer.put(lines); buffer.position(0)
        GLES20.glUseProgram(program)
        GLES20.glUniformMatrix4fv(uMvp, 1, false, mvp, 0)
        GLES20.glUniform4f(uColor, r, g, b, a)
        GLES20.glLineWidth(width)
        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        GLES20.glVertexAttribPointer(aPos, 3, GLES20.GL_FLOAT, false, 0, buffer)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glDrawArrays(GLES20.GL_LINES, 0, lines.size / 3)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisable(GLES20.GL_BLEND)
    }

    companion object {
        /** 12 edges of an axis-aligned box as line segments. */
        fun boxLines(minX: Float, minY: Float, minZ: Float, sx: Float, sy: Float, sz: Float): FloatArray {
            val x0 = minX; val y0 = minY; val z0 = minZ; val x1 = minX + sx; val y1 = minY + sy; val z1 = minZ + sz
            val c = arrayOf(
                floatArrayOf(x0, y0, z0), floatArrayOf(x1, y0, z0), floatArrayOf(x1, y0, z1), floatArrayOf(x0, y0, z1),
                floatArrayOf(x0, y1, z0), floatArrayOf(x1, y1, z0), floatArrayOf(x1, y1, z1), floatArrayOf(x0, y1, z1),
            )
            val e = intArrayOf(0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7)
            val out = FloatArray(e.size * 3)
            for (i in e.indices) { out[i * 3] = c[e[i]][0]; out[i * 3 + 1] = c[e[i]][1]; out[i * 3 + 2] = c[e[i]][2] }
            return out
        }
    }
}

/** Coloured points in world space (live surface preview). */
class PointRenderer {
    private var program = 0
    private var aPos = 0
    private var aColor = 0
    private var uMvp = 0
    private var uSize = 0
    private var vbo = IntArray(2)
    private var count = 0
    private var uploadedVersion = -1

    fun createOnGlThread() {
        program = GlUtil.program(
            """
uniform mat4 u_Mvp; uniform float u_Size;
attribute vec3 a_Pos; attribute vec4 a_Color; varying vec4 v_Color;
void main(){ gl_Position = u_Mvp * vec4(a_Pos, 1.0); gl_PointSize = u_Size; v_Color = a_Color; }
""",
            "precision mediump float; varying vec4 v_Color; void main(){ gl_FragColor = v_Color; }",
        )
        aPos = GLES20.glGetAttribLocation(program, "a_Pos")
        aColor = GLES20.glGetAttribLocation(program, "a_Color")
        uMvp = GLES20.glGetUniformLocation(program, "u_Mvp")
        uSize = GLES20.glGetUniformLocation(program, "u_Size")
        GLES20.glGenBuffers(2, vbo, 0)
    }

    fun update(version: Int, positions: FloatArray, colors: IntArray) {
        if (version == uploadedVersion) return
        uploadedVersion = version
        count = colors.size
        if (count == 0) return
        val pb: FloatBuffer = GlUtil.floatBuffer(positions)
        val cb: ByteBuffer = GlUtil.colorBuffer(colors)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[0])
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, count * 12, pb, GLES20.GL_DYNAMIC_DRAW)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[1])
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, count * 4, cb, GLES20.GL_DYNAMIC_DRAW)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
    }

    fun draw(mvp: FloatArray, size: Float) {
        if (count == 0) return
        GLES20.glUseProgram(program)
        GLES20.glUniformMatrix4fv(uMvp, 1, false, mvp, 0)
        GLES20.glUniform1f(uSize, size)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[0])
        GLES20.glVertexAttribPointer(aPos, 3, GLES20.GL_FLOAT, false, 0, 0)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, vbo[1])
        GLES20.glVertexAttribPointer(aColor, 4, GLES20.GL_UNSIGNED_BYTE, true, 0, 0)
        GLES20.glEnableVertexAttribArray(aColor)
        GLES20.glDrawArrays(GLES20.GL_POINTS, 0, count)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aColor)
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0)
    }

    fun clear() { count = 0; uploadedVersion = -1 }
}
