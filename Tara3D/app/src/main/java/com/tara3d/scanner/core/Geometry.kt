package com.tara3d.scanner.core

import kotlin.math.sqrt

/** Pinhole intrinsics in pixel units for an image of [width] x [height]. */
data class Intrinsics(
    val fx: Float, val fy: Float, val cx: Float, val cy: Float,
    val width: Int, val height: Int,
) {
    fun scaled(newWidth: Int, newHeight: Int): Intrinsics {
        val sx = newWidth.toFloat() / width
        val sy = newHeight.toFloat() / height
        return Intrinsics(fx * sx, fy * sy, cx * sx, cy * sy, newWidth, newHeight)
    }
}

/**
 * 4x4 column-major matrix helpers (OpenGL / ARCore layout). Poses are "world from camera" with the
 * OpenGL camera convention: +X right, +Y up, camera looks along -Z.
 */
object Mat4 {
    fun identity(): FloatArray = FloatArray(16).also { it[0] = 1f; it[5] = 1f; it[10] = 1f; it[15] = 1f }

    fun translation(x: Float, y: Float, z: Float): FloatArray = identity().also { it[12] = x; it[13] = y; it[14] = z }

    fun multiply(a: FloatArray, b: FloatArray): FloatArray {
        val r = FloatArray(16)
        for (c in 0 until 4) for (row in 0 until 4) {
            var s = 0f
            for (k in 0 until 4) s += a[k * 4 + row] * b[c * 4 + k]
            r[c * 4 + row] = s
        }
        return r
    }

    /** Inverse of a rigid transform (rotation + translation). */
    fun invertRigid(m: FloatArray): FloatArray {
        val r = FloatArray(16)
        // transpose rotation
        r[0] = m[0]; r[1] = m[4]; r[2] = m[8]
        r[4] = m[1]; r[5] = m[5]; r[6] = m[9]
        r[8] = m[2]; r[9] = m[6]; r[10] = m[10]
        val tx = m[12]; val ty = m[13]; val tz = m[14]
        r[12] = -(r[0] * tx + r[4] * ty + r[8] * tz)
        r[13] = -(r[1] * tx + r[5] * ty + r[9] * tz)
        r[14] = -(r[2] * tx + r[6] * ty + r[10] * tz)
        r[15] = 1f
        return r
    }

    fun transformPoint(m: FloatArray, x: Float, y: Float, z: Float, out: FloatArray, off: Int = 0) {
        out[off] = m[0] * x + m[4] * y + m[8] * z + m[12]
        out[off + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
        out[off + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
    }

    fun position(m: FloatArray) = floatArrayOf(m[12], m[13], m[14])

    /** Forward (viewing) direction of a camera pose = -Z axis. */
    fun forward(m: FloatArray) = floatArrayOf(-m[8], -m[9], -m[10])

    /** Rotation angle in radians between two poses' orientations. */
    fun rotationAngle(a: FloatArray, b: FloatArray): Float {
        // trace(Ra^T Rb)
        var tr = 0f
        for (c in 0 until 3) for (r in 0 until 3) tr += a[c * 4 + r] * b[c * 4 + r]
        val cos = ((tr - 1f) * 0.5f).coerceIn(-1f, 1f)
        return kotlin.math.acos(cos)
    }

    fun distance(a: FloatArray, b: FloatArray): Float {
        val dx = a[12] - b[12]; val dy = a[13] - b[13]; val dz = a[14] - b[14]
        return sqrt(dx * dx + dy * dy + dz * dz)
    }
}

/** A calibrated view: projects world points into pixel coordinates. */
class CameraView(val intrinsics: Intrinsics, val worldFromCam: FloatArray) {
    val camFromWorld: FloatArray = Mat4.invertRigid(worldFromCam)
    val center = Mat4.position(worldFromCam)

    /**
     * Projects a world point. Writes (u, v, depth) into [out]; depth is the distance along the
     * viewing axis. Returns false if the point is behind the camera.
     */
    fun project(x: Float, y: Float, z: Float, out: FloatArray): Boolean {
        val m = camFromWorld
        val xc = m[0] * x + m[4] * y + m[8] * z + m[12]
        val yc = m[1] * x + m[5] * y + m[9] * z + m[13]
        val zc = m[2] * x + m[6] * y + m[10] * z + m[14]
        val d = -zc
        if (d <= 1e-4f) return false
        out[0] = intrinsics.cx + intrinsics.fx * xc / d
        out[1] = intrinsics.cy - intrinsics.fy * yc / d
        out[2] = d
        return true
    }
}

class Bounds(
    var minX: Float = Float.POSITIVE_INFINITY, var minY: Float = Float.POSITIVE_INFINITY, var minZ: Float = Float.POSITIVE_INFINITY,
    var maxX: Float = Float.NEGATIVE_INFINITY, var maxY: Float = Float.NEGATIVE_INFINITY, var maxZ: Float = Float.NEGATIVE_INFINITY,
) {
    fun add(x: Float, y: Float, z: Float) {
        if (x < minX) minX = x; if (y < minY) minY = y; if (z < minZ) minZ = z
        if (x > maxX) maxX = x; if (y > maxY) maxY = y; if (z > maxZ) maxZ = z
    }

    val isEmpty get() = minX > maxX
    val sizeX get() = maxX - minX
    val sizeY get() = maxY - minY
    val sizeZ get() = maxZ - minZ
    val maxExtent get() = maxOf(sizeX, sizeY, sizeZ)
    val centerX get() = (minX + maxX) * 0.5f
    val centerY get() = (minY + maxY) * 0.5f
    val centerZ get() = (minZ + maxZ) * 0.5f
}
