package com.tara3d.scanner.core

import com.tara3d.scanner.core.export.ColmapWriter
import com.tara3d.scanner.core.export.GlbWriter
import com.tara3d.scanner.core.export.LengthUnit
import com.tara3d.scanner.core.export.ObjWriter
import com.tara3d.scanner.core.export.PlyWriter
import com.tara3d.scanner.core.export.StlWriter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.BeforeClass
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipOutputStream
import kotlin.math.abs
import kotlin.math.sqrt

class PipelineTest {
    companion object {
        val scene = SyntheticScene()
        val depthIntr = Intrinsics(130f, 130f, 80f, 60f, 160, 120)
        val colorIntr = Intrinsics(520f, 520f, 320f, 240f, 640, 480)
        lateinit var poses: List<FloatArray>
        lateinit var images: List<RgbImage>
        lateinit var mesh: MeshData
        val outDir = File("build/test-exports").apply { mkdirs() }

        @BeforeClass @JvmStatic
        fun buildMesh() {
            poses = scene.cameras(16, 0.4f, floatArrayOf(-20f, 15f, 50f))
            val vol = TsdfVolume(-0.15f, -0.05f, -0.15f, 0.3f / 128, 128, 128, 128)
            val imgs = ArrayList<RgbImage>()
            val t0 = System.nanoTime()
            for (pose in poses) {
                val (depth, _) = scene.render(pose, depthIntr, false)
                val (_, color) = scene.render(pose, colorIntr, true)
                imgs.add(color!!)
                val frame = DepthFilter.clean(DepthFrame(160, 120, depth, null, depthIntr, pose))
                vol.integrate(frame, color, colorIntr)
            }
            println("integrated ${poses.size} frames in ${(System.nanoTime() - t0) / 1e6} ms")
            images = imgs
            val t1 = System.nanoTime()
            mesh = SurfaceNets.extract(vol, 2)
            println("surface nets: ${mesh.vertexCount} verts, ${mesh.triangleCount} tris in ${(System.nanoTime() - t1) / 1e6} ms")
            MeshOps.removeSmallComponents(mesh, keepLargestOnly = false)
            MeshOps.taubinSmooth(mesh, 3)
            mesh.computeNormals()
        }

        fun radiusError(m: MeshData): Pair<Double, Double> {
            var sum = 0.0; var mx = 0.0
            for (v in 0 until m.vertexCount) {
                val dx = m.positions[v * 3] - scene.cx; val dy = m.positions[v * 3 + 1] - scene.cy; val dz = m.positions[v * 3 + 2] - scene.cz
                val e = abs(sqrt((dx * dx + dy * dy + dz * dz).toDouble()) - scene.radius)
                sum += e; if (e > mx) mx = e
            }
            return sum / m.vertexCount to mx
        }

        fun colorError(m: MeshData): Double {
            var err = 0.0
            val colors = m.resolvedVertexColors()
            for (v in 0 until m.vertexCount) {
                val dx = m.positions[v * 3] - scene.cx; val dy = m.positions[v * 3 + 1] - scene.cy; val dz = m.positions[v * 3 + 2] - scene.cz
                val l = sqrt(dx * dx + dy * dy + dz * dz)
                val e = scene.expectedColor(dx / l, dy / l, dz / l)
                val c = colors[v]
                err += (abs(Colors.r(c) - Colors.r(e)) + abs(Colors.g(c) - Colors.g(e)) + abs(Colors.b(c) - Colors.b(e))) / 3.0
            }
            return err / m.vertexCount
        }
    }

    @Test
    fun surfaceIsAccurate() {
        assertTrue("too few triangles: ${mesh.triangleCount}", mesh.triangleCount > 5000)
        val (mean, max) = radiusError(mesh)
        println("radius error mean=${mean * 1000} mm max=${max * 1000} mm")
        assertTrue("mean radius error $mean", mean < 0.0015)
        assertTrue("max radius error $max", max < 0.006)
    }

    @Test
    fun normalsPointOutward() {
        val n = mesh.normals!!
        var outward = 0
        for (v in 0 until mesh.vertexCount) {
            val dx = mesh.positions[v * 3] - scene.cx; val dy = mesh.positions[v * 3 + 1] - scene.cy; val dz = mesh.positions[v * 3 + 2] - scene.cz
            if (n[v * 3] * dx + n[v * 3 + 1] * dy + n[v * 3 + 2] * dz > 0) outward++
        }
        val frac = outward.toDouble() / mesh.vertexCount
        println("outward normals: $frac")
        assertTrue(frac > 0.98)
    }

    @Test
    fun meshIsMostlyClosed() {
        val adj = MeshOps.adjacency(mesh)
        val boundary = adj.boundary.count { it }
        println("boundary vertices: $boundary of ${mesh.vertexCount}")
        // the bottom of the sphere is seen at -20 deg elevation only; allow a small opening
        assertTrue(boundary < mesh.vertexCount * 0.05)
    }

    @Test
    fun fusedColorsMatch() {
        val err = colorError(mesh)
        println("tsdf vertex colour error: $err")
        assertTrue(err < 14.0)
    }

    @Test
    fun projectedColorsMatch() {
        val m = mesh.copy()
        val kf = MemoryKeyframes(images, poses.map { colorIntr }, poses)
        ColorProjector.projectVertexColors(m, kf)
        val err = colorError(m)
        println("projected vertex colour error: $err")
        assertTrue(err < 6.0)
    }

    @Test
    fun simplifyKeepsShape() {
        val t0 = System.nanoTime()
        val s = Simplifier.simplify(mesh, 3000)
        println("simplified ${mesh.triangleCount} -> ${s.triangleCount} in ${(System.nanoTime() - t0) / 1e6} ms")
        assertTrue(s.triangleCount in 2500..3100)
        val (mean, max) = radiusError(s)
        println("simplified radius error mean=${mean * 1000} mm max=${max * 1000} mm")
        assertTrue(mean < 0.0015)
        assertTrue(max < 0.006)
        assertTrue(colorError(s) < 16.0)
    }

    @Test
    fun textureBakeMatches() {
        val s = Simplifier.simplify(mesh, 4000)
        val kf = MemoryKeyframes(images, poses.map { colorIntr }, poses)
        ColorProjector.projectVertexColors(s, kf)
        val baked = TextureBaker.bake(s, kf, 1024)
        assertEquals(s.triangleCount, baked.triangleCount)
        val tex = baked.texture!!
        val uv = baked.uvs!!
        var err = 0.0; var n = 0
        for (t in 0 until baked.triangleCount) {
            // sample at triangle centroid in UV and 3D
            var u = 0f; var v = 0f; var x = 0f; var y = 0f; var z = 0f
            for (j in 0 until 3) {
                val i = t * 3 + j
                u += uv[i * 2] / 3; v += uv[i * 2 + 1] / 3
                x += baked.positions[i * 3] / 3; y += baked.positions[i * 3 + 1] / 3; z += baked.positions[i * 3 + 2] / 3
            }
            val c = tex.sample(u * tex.width, v * tex.height)
            val dx = x - scene.cx; val dy = y - scene.cy; val dz = z - scene.cz
            val l = sqrt(dx * dx + dy * dy + dz * dz)
            val e = scene.expectedColor(dx / l, dy / l, dz / l)
            err += (abs(Colors.r(c) - Colors.r(e)) + abs(Colors.g(c) - Colors.g(e)) + abs(Colors.b(c) - Colors.b(e))) / 3.0
            n++
        }
        println("texture colour error at centroids: ${err / n}")
        assertTrue(err / n < 8.0)
        val codec = ImageIoCodec()
        val png = codec.encodePng(tex)
        File(outDir, "sphere_textured.glb").outputStream().use { GlbWriter.write(baked, it, png, "image/png", true, "sphere") }
        File(outDir, "sphere_texture.png").writeBytes(png)
        File(outDir, "sphere_textured.obj").outputStream().use { ObjWriter.write(baked, it, LengthUnit.METER, "sphere_textured.mtl") }
        File(outDir, "sphere_textured.mtl").writeText(ObjWriter.material("sphere_texture.png"))
    }

    @Test
    fun exportersWriteFiles() {
        val m = mesh.copy()
        MeshOps.recenter(m)
        File(outDir, "sphere.glb").outputStream().use { GlbWriter.write(m, it, name = "sphere") }
        File(outDir, "sphere.ply").outputStream().use { PlyWriter.write(m, it) }
        File(outDir, "sphere.stl").outputStream().use { StlWriter.write(m, it) }
        File(outDir, "sphere.obj").outputStream().use { ObjWriter.write(m, it) }
        val stl = File(outDir, "sphere.stl").length()
        assertEquals(84L + 50L * m.triangleCount, stl)
        val glb = File(outDir, "sphere.glb").readBytes()
        assertEquals(glb.size, java.nio.ByteBuffer.wrap(glb, 8, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).int)
        val kf = MemoryKeyframes(images, poses.map { colorIntr }, poses)
        val codec = ImageIoCodec()
        File(outDir, "photoset.zip").outputStream().use { fos ->
            ZipOutputStream(fos).use { zip -> ColmapWriter.write(zip, kf, { codec.encodeJpeg(images[it], 90) }, mesh) }
        }
        assertTrue(File(outDir, "photoset.zip").length() > 10000)
    }

    @Test
    fun colmapPosesProjectConsistently() {
        // A world point projected with the COLMAP (CV) pose must land where CameraView puts it.
        val pose = poses[5]
        val r = Array(3) { FloatArray(3) }
        for (row in 0 until 3) for (col in 0 until 3) { val rt = pose[row * 4 + col]; r[row][col] = if (row == 0) rt else -rt }
        val c = floatArrayOf(pose[12], pose[13], pose[14])
        val t = FloatArray(3) { row -> -(r[row][0] * c[0] + r[row][1] * c[1] + r[row][2] * c[2]) }
        val px = 0.03f; val py = 0.15f; val pz = 0.05f
        val xc = r[0][0] * px + r[0][1] * py + r[0][2] * pz + t[0]
        val yc = r[1][0] * px + r[1][1] * py + r[1][2] * pz + t[1]
        val zc = r[2][0] * px + r[2][1] * py + r[2][2] * pz + t[2]
        val u = colorIntr.fx * xc / zc + colorIntr.cx
        val v = colorIntr.fy * yc / zc + colorIntr.cy
        val out = FloatArray(3)
        CameraView(colorIntr, pose).project(px, py, pz, out)
        assertEquals(out[0], u, 1e-3f)
        assertEquals(out[1], v, 1e-3f)
        val q = ColmapWriter.quaternion(r)
        assertEquals(1.0, q.sumOf { it * it }, 1e-5)
    }

    @Test
    fun meshStoreRoundTrip() {
        val bos = ByteArrayOutputStream()
        MeshStore.write(mesh, bos)
        val back = MeshStore.read(ByteArrayInputStream(bos.toByteArray()))
        assertEquals(mesh.vertexCount, back.vertexCount)
        assertTrue(mesh.indices.contentEquals(back.indices))
        assertTrue(mesh.positions.contentEquals(back.positions))
        assertTrue(mesh.colors!!.contentEquals(back.colors!!))
    }

    @Test
    fun loopSubdivisionCounts() {
        // octahedron: 6 verts, 8 faces, 12 edges
        val tris = intArrayOf(0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5)
        val pos = floatArrayOf(1f, 0f, 0f, -1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, -1f, 0f, 1f, 0f, 0f, -1f, 0f)
        val l1 = LoopSubdivision.build(tris, 6)
        assertEquals(18, l1.outCount)
        assertEquals(32, l1.triangles.size / 3)
        val p1 = l1.apply(pos)
        val l2 = LoopSubdivision.build(l1.triangles, l1.outCount)
        val p2 = l2.apply(p1)
        assertEquals(128, l2.triangles.size / 3)
        // all points stay near the unit sphere-ish hull and inside it
        for (v in 0 until l2.outCount) {
            val r = sqrt(p2[v * 3] * p2[v * 3] + p2[v * 3 + 1] * p2[v * 3 + 1] + p2[v * 3 + 2] * p2[v * 3 + 2])
            assertTrue(r in 0.4f..1.0f)
        }
        val uv = l1.applyUv(FloatArray(12) { it * 0.05f })
        assertEquals(36, uv.size)
    }
}
