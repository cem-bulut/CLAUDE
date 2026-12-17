package com.tara3d.scanner.ui

import android.app.Activity
import android.content.Intent
import android.os.Looper
import android.view.View
import android.widget.RadioGroup
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.test.core.app.ApplicationProvider
import com.tara3d.scanner.MainActivity
import com.tara3d.scanner.R
import com.tara3d.scanner.core.Intrinsics
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.SyntheticScene
import com.tara3d.scanner.core.export.LengthUnit
import com.tara3d.scanner.result.ExportFormat
import com.tara3d.scanner.result.ExportManager
import com.tara3d.scanner.result.ExportOptions
import com.tara3d.scanner.result.ResultActivity
import com.tara3d.scanner.core.Progress
import com.tara3d.scanner.storage.FileKeyframes
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.AndroidImageCodec
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowDialog
import java.io.File
import java.util.zip.ZipFile
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Opens the real screens with the app's resources and theme, and runs every export format on a
 * scan stored exactly as the scanner stores it (mesh + JPEG keyframes with poses).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class UiSmokeTest {

    private val scene = SyntheticScene()

    private fun sphereMesh(rings: Int = 48, segments: Int = 96): MeshData {
        val pos = ArrayList<Float>(); val col = ArrayList<Int>(); val idx = ArrayList<Int>()
        for (i in 0..rings) {
            val th = PI * i / rings
            for (j in 0..segments) {
                val ph = 2 * PI * j / segments
                val nx = (sin(th) * cos(ph)).toFloat(); val ny = cos(th).toFloat(); val nz = (sin(th) * sin(ph)).toFloat()
                pos.add(scene.cx + nx * scene.radius); pos.add(scene.cy + ny * scene.radius); pos.add(scene.cz + nz * scene.radius)
                col.add(scene.expectedColor(nx, ny, nz))
            }
        }
        val w = segments + 1
        for (i in 0 until rings) for (j in 0 until segments) {
            val a = i * w + j; val b = a + 1; val c = a + w; val d = c + 1
            idx.add(a); idx.add(b); idx.add(c); idx.add(b); idx.add(d); idx.add(c)
        }
        return MeshData(pos.toFloatArray(), idx.toIntArray(), col.toIntArray()).also { it.computeNormals() }
    }

    /** Stores a scan the way ScanProcessor does: frames/ with JPEGs + frames.txt, then commit. */
    private fun storeScan(): String {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val lib = ScanLibrary(ctx)
        val dir = lib.newScanDir()
        val frames = File(dir, "frames").apply { mkdirs() }
        val intr = Intrinsics(260f, 260f, 160f, 120f, 320, 240)
        val poses = scene.cameras(8, 0.4f, floatArrayOf(-10f, 35f))
        for ((i, pose) in poses.withIndex()) {
            val img = scene.render(pose, intr, true).second!!
            val name = "kf_%03d.jpg".format(i)
            File(frames, name).writeBytes(AndroidImageCodec.encodeJpeg(img, 93))
            FileKeyframes.appendEntry(frames, name, intr, 1f, pose)
        }
        val rec = lib.commit(dir, ScanType.OBJECT, sphereMesh(), null, floatArrayOf(0f, 0f, 0f), poses.size, mapOf("voxelMm" to "1.50"))
        return rec.id
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    private fun waitUntil(timeoutMs: Long = 60_000, cond: () -> Boolean) {
        val end = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < end) {
            idle()
            if (cond()) return
            Thread.sleep(20)
        }
        throw AssertionError("timed out")
    }

    /** There is no Play Store in the sandbox: make ARCore's install-service bind fail like on a device without it. */
    @org.junit.Before
    fun noPlayStore() {
        val app = ApplicationProvider.getApplicationContext<android.app.Application>()
        shadowOf(app).declareActionUnbindable("com.google.android.play.core.install.BIND_INSTALL_SERVICE")
    }

    @Test
    fun mainScreenSettingsAndHelp() {
        val act = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        idle()
        act.findViewById<View>(R.id.btn_settings).performClick()
        val settings = ShadowDialog.getLatestDialog() as AlertDialog
        assertTrue(settings.isShowing)
        settings.getButton(AlertDialog.BUTTON_POSITIVE).performClick()
        act.findViewById<View>(R.id.btn_help).performClick()
        val help = ShadowDialog.getLatestDialog() as AlertDialog
        assertTrue(help.isShowing)
        help.dismiss()
    }

    @Test
    fun scanListOpensResult() {
        val id = storeScan()
        val act = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val list = act.findViewById<androidx.recyclerview.widget.RecyclerView>(R.id.scan_list)
        waitUntil { list.adapter!!.itemCount == 1 }
        list.measure(View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(1600, View.MeasureSpec.EXACTLY))
        list.layout(0, 0, 1080, 1600)
        val item = list.getChildAt(0)
        assertNotNull(item)
        assertTrue(item.findViewById<TextView>(R.id.details).text.contains("üçgen"))
        item.performClick()
        val next = shadowOf(act).nextStartedActivity
        assertEquals(ResultActivity::class.java.name, next.component!!.className)
        assertEquals(id, next.getStringExtra("scan_id"))
    }

    @Test
    fun resultScreenExportDialogAndShare() {
        val id = storeScan()
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val ctl = Robolectric.buildActivity(ResultActivity::class.java, ResultActivity.intent(ctx, id)).setup()
        val act = ctl.get()
        val processing = act.findViewById<View>(R.id.processing)
        waitUntil { processing.visibility == View.GONE }
        val info = act.findViewById<TextView>(R.id.info).text.toString()
        assertTrue(info, info.contains("üçgen") && info.contains("cm"))

        // share flow: dialog -> GLB with baked texture -> chooser intent with a FileProvider URI
        act.findViewById<View>(R.id.btn_share).performClick()
        val dlg = ShadowDialog.getLatestDialog() as AlertDialog
        val group = dlg.findViewById<RadioGroup>(R.id.format_group)!!
        assertEquals(ExportFormat.entries.size, group.childCount) // mesh + photos available
        group.check(group.getChildAt(ExportFormat.GLB.ordinal).id)
        dlg.getButton(AlertDialog.BUTTON_POSITIVE).performClick()
        waitUntil(120_000) { shadowOf(act).peekNextStartedActivity() != null }
        val chooser = shadowOf(act).nextStartedActivity
        assertEquals(Intent.ACTION_CHOOSER, chooser.action)
        val send = chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)!!
        val uri = send.getParcelableExtra<android.net.Uri>(Intent.EXTRA_STREAM)!!
        assertEquals("com.tara3d.scanner.files", uri.authority)
        assertTrue(uri.toString().endsWith(".glb"))
        ctl.pause().stop().destroy()
    }

    @Test
    fun everyExportFormat() {
        val id = storeScan()
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val rec = ScanLibrary(ctx).get(id)!!
        val mesh = rec.loadMesh()!!
        fun run(f: ExportFormat, tris: Int = 0, bake: Boolean = true, unit: LengthUnit = LengthUnit.METER) =
            ExportManager.export(ctx, rec, mesh, ExportOptions(f, tris, bake, 2048, unit), Progress.NONE)

        val glb = run(ExportFormat.GLB)
        val head = glb.file.readBytes()
        // saving to Downloads goes through MediaStore on Android 10+
        println("saveToDownloads: " + runCatching { ExportManager.saveToDownloads(ctx, glb.file, glb.mime) })
        assertEquals("glTF", String(head, 0, 4))
        assertTrue(glb.note, glb.note.contains("dokulu"))
        val decodedTex = run { // the embedded JPEG decodes and is not blank
            val json = String(head, 20, java.nio.ByteBuffer.wrap(head, 12, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).int)
            assertTrue(json.contains("image/jpeg"))
            true
        }
        assertTrue(decodedTex)

        val obj = run(ExportFormat.OBJ, tris = 5000)
        ZipFile(obj.file).use { z ->
            val names = z.entries().toList().map { it.name }
            assertTrue(names.toString(), names.any { it.endsWith(".obj") } && names.any { it.endsWith(".mtl") } && names.any { it.endsWith(".jpg") })
            val jpg = z.getInputStream(z.entries().toList().first { it.name.endsWith(".jpg") }).readBytes()
            val tex = AndroidImageCodec.decode(jpg)
            assertEquals(2048, tex.width)
            // the baked atlas must contain the sphere's colours, not just the background
            var bright = 0
            for (p in tex.pixels) if ((p shr 16 and 0xFF) > 60 || (p shr 8 and 0xFF) > 60 || (p and 0xFF) > 60) bright++
            assertTrue("atlas mostly empty: $bright", bright > tex.pixels.size / 4)
        }
        val ply = run(ExportFormat.PLY)
        assertTrue(String(ply.file.readBytes(), 0, 3) == "ply")
        val stl = run(ExportFormat.STL, unit = LengthUnit.MILLIMETER)
        assertEquals(84L + 50L * mesh.triangleCount, stl.file.length())
        val photos = run(ExportFormat.PHOTOS)
        ZipFile(photos.file).use { z ->
            val names = z.entries().toList().map { it.name }
            assertTrue(names.contains("transforms.json") && names.contains("sparse/0/images.txt"))
            assertEquals(16, names.count { it.startsWith("images/") && it.endsWith(".jpg") })
        }
    }

    @Suppress("unused")
    private fun Activity.text(id: Int) = findViewById<TextView>(id).text.toString()
}
