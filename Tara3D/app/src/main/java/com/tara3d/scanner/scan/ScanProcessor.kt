package com.tara3d.scanner.scan

import com.tara3d.scanner.core.ColorProjector
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.MeshOps
import com.tara3d.scanner.core.Progress
import com.tara3d.scanner.core.Simplifier
import com.tara3d.scanner.core.SurfaceNets
import com.tara3d.scanner.core.sub
import com.tara3d.scanner.storage.FileKeyframes
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanRecord
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.Prefs

/** Turns a finished fusion volume into a clean, coloured, saved mesh. */
object ScanProcessor {
    const val MAX_STORED_TRIANGLES = 1_500_000

    class Options(val smoothing: Int, val keepLargest: Boolean, val removeGround: Boolean)

    fun options(prefs: Prefs, type: ScanType) = Options(
        prefs.smoothing, prefs.keepLargest, prefs.removeGround && type == ScanType.OBJECT,
    )

    fun process(engine: ScanEngine, library: ScanLibrary, opts: Options, progress: Progress): ScanRecord {
        val dir = engine.framesDir.parentFile!!
        val keyframes = FileKeyframes.open(engine.framesDir)
        val kfCount = keyframes?.count ?: 0
        val vol = engine.volume
        if (vol == null || vol.integratedFrames == 0) {
            // photo-set only scan (no depth on this device)
            return library.commit(dir, engine.type, null, null, floatArrayOf(0f, 0f, 0f), kfCount, mapOf("photoOnly" to "true"))
        }
        progress.report(0f, "Yüzey çıkarılıyor")
        var mesh: MeshData = SurfaceNets.extract(vol, 2, progress.sub(0f, 0.25f))
        if (mesh.triangleCount == 0) throw IllegalStateException("Yüzey bulunamadı. Objeyi kutunun içinde tutup daha fazla açıdan tarayın.")
        val voxel = vol.voxelSize

        progress.report(0.27f, "Zemin ve parazit temizleniyor")
        if (opts.removeGround) {
            val b = engine.box
            val ground = MeshOps.detectGroundHeight(mesh, b.minY, b.minY + b.size * 0.4f)
            if (ground != null) MeshOps.cutBelowY(mesh, ground + maxOf(voxel * 2.5f, 0.003f))
        }
        MeshOps.removeSmallComponents(mesh, opts.keepLargest, 0.08f)
        if (mesh.triangleCount == 0) throw IllegalStateException("Temizlikten sonra mesh boş kaldı. Ayarlardan 'yalnızca ana obje' seçeneğini kapatmayı deneyin.")

        progress.report(0.32f, "Yumuşatılıyor")
        MeshOps.taubinSmooth(mesh, opts.smoothing)

        if (mesh.triangleCount > MAX_STORED_TRIANGLES) {
            progress.report(0.36f, "Sadeleştiriliyor")
            mesh = Simplifier.simplify(mesh, MAX_STORED_TRIANGLES, progress.sub(0.36f, 0.5f))
        }
        mesh.computeNormals()

        if (keyframes != null && kfCount > 0) {
            progress.report(0.5f, "Fotoğraflardan renk aktarılıyor")
            ColorProjector.projectVertexColors(mesh, keyframes, progress.sub(0.5f, 0.92f))
            MeshOps.smoothColors(mesh, 1, 0.25f)
        }

        progress.report(0.94f, "Kaydediliyor")
        val offset = MeshOps.recenter(mesh, centerY = engine.type != ScanType.OBJECT)
        val rec = library.commit(
            dir, engine.type, mesh, null, offset, kfCount,
            mapOf("voxelMm" to "%.2f".format(java.util.Locale.US, voxel * 1000), "frames" to vol.integratedFrames.toString()),
        )
        progress.report(1f, "Tamam")
        return rec
    }
}
