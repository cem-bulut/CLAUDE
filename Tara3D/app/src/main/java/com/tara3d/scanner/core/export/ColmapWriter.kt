package com.tara3d.scanner.core.export

import com.tara3d.scanner.core.Intrinsics
import com.tara3d.scanner.core.KeyframeSource
import com.tara3d.scanner.core.MeshData
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.math.sqrt

/**
 * Exports the scan photos with their ARCore camera poses for desktop photogrammetry / neural
 * reconstruction:
 *  - COLMAP text model (sparse/0/cameras.txt, images.txt, points3D.txt)
 *  - nerfstudio / instant-ngp style transforms.json (camera-to-world, OpenGL convention)
 *  - points3D.ply initial point cloud (for Gaussian splatting)
 */
object ColmapWriter {
    fun write(
        zip: ZipOutputStream,
        frames: KeyframeSource,
        jpegBytes: (Int) -> ByteArray,
        points: MeshData?,
        maxPoints: Int = 150_000,
    ) {
        val names = (0 until frames.count).map { "frame_%04d.jpg".format(it) }
        for (i in 0 until frames.count) {
            zip.putNextEntry(ZipEntry("images/${names[i]}"))
            zip.write(jpegBytes(i))
            zip.closeEntry()
        }
        // --- COLMAP ---
        val cams = StringBuilder("# Camera list with one line of data per camera:\n#   CAMERA_ID, MODEL, WIDTH, HEIGHT, PARAMS[]\n")
        cams.append("# Number of cameras: ").append(frames.count).append('\n')
        val imgs = StringBuilder("# Image list with two lines of data per image:\n#   IMAGE_ID, QW, QX, QY, QZ, TX, TY, TZ, CAMERA_ID, NAME\n#   POINTS2D[] as (X, Y, POINT3D_ID)\n")
        imgs.append("# Number of images: ").append(frames.count).append('\n')
        for (i in 0 until frames.count) {
            val k: Intrinsics = frames.intrinsics(i)
            val id = i + 1
            cams.append(id).append(" PINHOLE ").append(k.width).append(' ').append(k.height).append(' ')
                .append(k.fx).append(' ').append(k.fy).append(' ').append(k.cx).append(' ').append(k.cy).append('\n')
            val m = frames.pose(i)
            // world-from-camera (GL) -> camera-from-world (CV: x right, y down, z forward)
            // R_gl columns are camera axes in world. R_cv_cw = F * R_gl^T, F = diag(1,-1,-1)
            val r = Array(3) { FloatArray(3) }
            for (row in 0 until 3) for (col in 0 until 3) {
                val rt = m[row * 4 + col] // (R^T)[row][col] = R[col][row] = m[row*4 + col] (column-major)
                r[row][col] = if (row == 0) rt else -rt
            }
            val cx = m[12]; val cy = m[13]; val cz = m[14]
            val tx = -(r[0][0] * cx + r[0][1] * cy + r[0][2] * cz)
            val ty = -(r[1][0] * cx + r[1][1] * cy + r[1][2] * cz)
            val tz = -(r[2][0] * cx + r[2][1] * cy + r[2][2] * cz)
            val q = quaternion(r)
            imgs.append(id).append(' ').append(q[0]).append(' ').append(q[1]).append(' ').append(q[2]).append(' ').append(q[3]).append(' ')
                .append(tx).append(' ').append(ty).append(' ').append(tz).append(' ').append(id).append(' ').append(names[i]).append("\n\n")
        }
        put(zip, "sparse/0/cameras.txt", cams.toString())
        put(zip, "sparse/0/images.txt", imgs.toString())

        val pts = StringBuilder("# 3D point list with one line of data per point:\n#   POINT3D_ID, X, Y, Z, R, G, B, ERROR, TRACK[] as (IMAGE_ID, POINT2D_IDX)\n")
        var ptPos = FloatArray(0)
        var ptCol = IntArray(0)
        if (points != null && points.vertexCount > 0) {
            val n = points.vertexCount
            val step = maxOf(1, n / maxPoints)
            val count = (n + step - 1) / step
            ptPos = FloatArray(count * 3); ptCol = IntArray(count)
            val colors = points.resolvedVertexColors()
            var o = 0
            var v = 0
            while (v < n && o < count) {
                ptPos[o * 3] = points.positions[v * 3]; ptPos[o * 3 + 1] = points.positions[v * 3 + 1]; ptPos[o * 3 + 2] = points.positions[v * 3 + 2]
                ptCol[o] = colors[v]
                o++; v += step
            }
            if (o < count) { ptPos = ptPos.copyOf(o * 3); ptCol = ptCol.copyOf(o) }
        }
        // points3D.txt stays empty on purpose: point_triangulator expects a model without tracks;
        // the mesh points are provided separately as points3D.ply.
        put(zip, "sparse/0/points3D.txt", pts.toString())

        // --- transforms.json (nerfstudio) ---
        val t = StringBuilder("{\n")
        val k0 = frames.intrinsics(0)
        t.append("  \"camera_model\": \"OPENCV\",\n")
        t.append("  \"fl_x\": ").append(k0.fx).append(", \"fl_y\": ").append(k0.fy).append(",\n")
        t.append("  \"cx\": ").append(k0.cx).append(", \"cy\": ").append(k0.cy).append(",\n")
        t.append("  \"w\": ").append(k0.width).append(", \"h\": ").append(k0.height).append(",\n")
        t.append("  \"k1\": 0, \"k2\": 0, \"p1\": 0, \"p2\": 0,\n")
        val angleX = 2.0 * Math.atan(k0.width / (2.0 * k0.fx))
        t.append("  \"camera_angle_x\": ").append(angleX).append(",\n")
        if (ptCol.isNotEmpty()) t.append("  \"ply_file_path\": \"points3D.ply\",\n")
        t.append("  \"frames\": [\n")
        for (i in 0 until frames.count) {
            val k = frames.intrinsics(i)
            val m = frames.pose(i)
            t.append("    {\"file_path\": \"images/").append(names[i]).append("\", ")
            t.append("\"fl_x\": ").append(k.fx).append(", \"fl_y\": ").append(k.fy).append(", \"cx\": ").append(k.cx).append(", \"cy\": ").append(k.cy)
            t.append(", \"w\": ").append(k.width).append(", \"h\": ").append(k.height).append(", \"transform_matrix\": [")
            for (row in 0 until 4) {
                if (row > 0) t.append(", ")
                t.append('[')
                for (col in 0 until 4) {
                    if (col > 0) t.append(", ")
                    t.append(m[col * 4 + row])
                }
                t.append(']')
            }
            t.append("]}")
            t.append(if (i < frames.count - 1) ",\n" else "\n")
        }
        t.append("  ]\n}\n")
        put(zip, "transforms.json", t.toString())

        if (ptCol.isNotEmpty()) {
            val bos = ByteArrayOutputStream()
            PlyWriter.writePoints(ptPos, ptCol, bos)
            zip.putNextEntry(ZipEntry("points3D.ply"))
            zip.write(bos.toByteArray())
            zip.closeEntry()
        }
        put(zip, "README.txt", README)
    }

    private fun put(zip: ZipOutputStream, name: String, text: String) {
        zip.putNextEntry(ZipEntry(name))
        zip.write(text.toByteArray(Charsets.UTF_8))
        zip.closeEntry()
    }

    /** Rotation matrix to quaternion (w, x, y, z). */
    fun quaternion(r: Array<FloatArray>): DoubleArray {
        val m00 = r[0][0].toDouble(); val m01 = r[0][1].toDouble(); val m02 = r[0][2].toDouble()
        val m10 = r[1][0].toDouble(); val m11 = r[1][1].toDouble(); val m12 = r[1][2].toDouble()
        val m20 = r[2][0].toDouble(); val m21 = r[2][1].toDouble(); val m22 = r[2][2].toDouble()
        val tr = m00 + m11 + m22
        val q = DoubleArray(4)
        if (tr > 0) {
            val s = sqrt(tr + 1.0) * 2
            q[0] = 0.25 * s; q[1] = (m21 - m12) / s; q[2] = (m02 - m20) / s; q[3] = (m10 - m01) / s
        } else if (m00 > m11 && m00 > m22) {
            val s = sqrt(1.0 + m00 - m11 - m22) * 2
            q[0] = (m21 - m12) / s; q[1] = 0.25 * s; q[2] = (m01 + m10) / s; q[3] = (m02 + m20) / s
        } else if (m11 > m22) {
            val s = sqrt(1.0 + m11 - m00 - m22) * 2
            q[0] = (m02 - m20) / s; q[1] = (m01 + m10) / s; q[2] = 0.25 * s; q[3] = (m12 + m21) / s
        } else {
            val s = sqrt(1.0 + m22 - m00 - m11) * 2
            q[0] = (m10 - m01) / s; q[1] = (m02 + m20) / s; q[2] = (m12 + m21) / s; q[3] = 0.25 * s
        }
        if (q[0] < 0) for (i in 0 until 4) q[i] = -q[i]
        return q
    }

    private const val README = """Tara3D photo set
================
images/            Scan keyframes (sensor orientation, undistorted pinhole).
sparse/0/          COLMAP text model with known camera poses (PINHOLE).
transforms.json    nerfstudio / instant-ngp format (camera-to-world, OpenGL axes).
points3D.ply       Coloured points from the on-device mesh (Gaussian splatting init).

Units are metres, Y is up, and the coordinates match the exported mesh.

Examples
--------
COLMAP (dense, with the given poses):
  colmap feature_extractor --database_path db.db --image_path images
  colmap exhaustive_matcher --database_path db.db
  colmap point_triangulator --database_path db.db --image_path images \
      --input_path sparse/0 --output_path sparse/0
  colmap image_undistorter --image_path images --input_path sparse/0 --output_path dense
  colmap patch_match_stereo --workspace_path dense
  colmap stereo_fusion --workspace_path dense --output_path dense/fused.ply

nerfstudio (Gaussian splatting):
  ns-train splatfacto --data .
"""
}
