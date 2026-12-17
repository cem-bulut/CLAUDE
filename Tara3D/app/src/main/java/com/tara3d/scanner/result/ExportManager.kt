package com.tara3d.scanner.result

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.tara3d.scanner.R
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.OffsetKeyframes
import com.tara3d.scanner.core.Progress
import com.tara3d.scanner.core.Simplifier
import com.tara3d.scanner.core.TextureBaker
import com.tara3d.scanner.core.export.ColmapWriter
import com.tara3d.scanner.core.export.GlbWriter
import com.tara3d.scanner.core.export.LengthUnit
import com.tara3d.scanner.core.export.ObjWriter
import com.tara3d.scanner.core.export.PlyWriter
import com.tara3d.scanner.core.export.StlWriter
import com.tara3d.scanner.core.sub
import com.tara3d.scanner.storage.FileKeyframes
import com.tara3d.scanner.storage.ScanRecord
import com.tara3d.scanner.util.AndroidImageCodec
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

enum class ExportFormat(val label: String, val description: String) {
    GLB("GLB (glTF 2.0)", "Tek dosya, renk/doku gömülü. Blender, Windows 3B Görüntüleyici, Sketchfab, web, AR."),
    OBJ("OBJ + MTL", "Evrensel format. Dokulu ise OBJ+MTL+JPG bir ZIP içinde."),
    PLY("PLY", "Renkli mesh (vertex renkleri). MeshLab, CloudCompare, Blender."),
    STL("STL", "Yalnızca geometri, 3B yazıcılar için (varsayılan mm)."),
    PHOTOS("Fotoğraf seti (COLMAP / NeRF)", "Keskin fotoğraflar + kamera pozları. Bilgisayarda fotogrametri veya Gaussian Splatting ile ultra detay."),
}

class ExportOptions(
    val format: ExportFormat,
    /** 0 = keep the original triangle count */
    val targetTriangles: Int,
    val bakeTexture: Boolean,
    val atlasSize: Int,
    val unit: LengthUnit,
)

class ExportResult(val file: File, val mime: String, val note: String)

object ExportManager {

    fun export(context: Context, rec: ScanRecord, source: MeshData?, opts: ExportOptions, progress: Progress): ExportResult {
        val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
        outDir.listFiles()?.forEach { it.deleteRecursively() } // keep the cache small
        val base = safeName(rec.name)

        if (opts.format == ExportFormat.PHOTOS) {
            val files = FileKeyframes.open(rec.framesDir) ?: throw IllegalStateException("Bu taramada kayıtlı fotoğraf yok.")
            if (files.count == 0) throw IllegalStateException("Bu taramada kayıtlı fotoğraf yok.")
            val o = rec.offset
            val frames = OffsetKeyframes(files, o[0], o[1], o[2])
            val out = File(outDir, "${base}_fotoseti.zip")
            out.outputStream().use { fos ->
                ZipOutputStream(fos.buffered()).use { zip ->
                    ColmapWriter.write(zip, frames, { i -> progress.report(i.toFloat() / files.count, "Fotoğraflar paketleniyor"); files.jpegBytes(i) }, source)
                }
            }
            return ExportResult(out, "application/zip", "${files.count} fotoğraf, COLMAP + transforms.json")
        }

        var mesh = source ?: throw IllegalStateException("Bu taramada mesh yok (yalnızca fotoğraf seti).")
        val notes = ArrayList<String>()
        val wantsTexture = opts.format == ExportFormat.GLB || opts.format == ExportFormat.OBJ
        val hasOwnTexture = mesh.texture != null && mesh.uvs != null

        // 1) simplify
        var target = opts.targetTriangles
        val willBake = wantsTexture && !hasOwnTexture && opts.bakeTexture && rec.keyframeCount > 0
        if (willBake) {
            // each triangle needs a patch of at least ~6 px in the atlas
            val cap = 2 * (opts.atlasSize / 6) * (opts.atlasSize / 6)
            if (target == 0 || target > cap) {
                if (mesh.triangleCount > cap) { target = cap; notes.add("Doku için ${cap / 1000}k üçgene sadeleştirildi") }
            }
        }
        if (target > 0 && mesh.triangleCount > target && !hasOwnTexture) {
            progress.report(0f, "Sadeleştiriliyor")
            mesh = Simplifier.simplify(mesh, target, progress.sub(0f, 0.35f))
        }
        if (mesh.normals == null) mesh.computeNormals()

        // 2) texture
        var textured = wantsTexture && hasOwnTexture
        if (willBake) {
            val kf = rec.keyframes()
            if (kf != null) {
                progress.report(0.35f, "Doku haritası pişiriliyor")
                mesh = TextureBaker.bake(mesh, kf, opts.atlasSize, progress.sub(0.35f, 0.85f))
                textured = true
            }
        }

        // 3) write
        progress.report(0.88f, "Dosya yazılıyor")
        val result = when (opts.format) {
            ExportFormat.GLB -> {
                val out = File(outDir, "$base.glb")
                val tex = if (textured) AndroidImageCodec.encodeJpeg(mesh.texture!!, 92) else null
                out.outputStream().buffered(1 shl 16).use { GlbWriter.write(mesh, it, tex, "image/jpeg", true, base) }
                ExportResult(out, "model/gltf-binary", "")
            }
            ExportFormat.OBJ -> if (textured) {
                val out = File(outDir, "${base}_obj.zip")
                ZipOutputStream(out.outputStream().buffered(1 shl 16)).use { zip ->
                    zip.putNextEntry(ZipEntry("$base.obj"))
                    ObjWriter.write(mesh, NonClosing(zip), opts.unit, "$base.mtl")
                    zip.closeEntry()
                    zip.putNextEntry(ZipEntry("$base.mtl"))
                    zip.write(ObjWriter.material("${base}_texture.jpg").toByteArray())
                    zip.closeEntry()
                    zip.putNextEntry(ZipEntry("${base}_texture.jpg"))
                    zip.write(AndroidImageCodec.encodeJpeg(mesh.texture!!, 93))
                    zip.closeEntry()
                }
                ExportResult(out, "application/zip", "")
            } else {
                val out = File(outDir, "$base.obj")
                out.outputStream().buffered(1 shl 16).use { ObjWriter.write(mesh, it, opts.unit) }
                ExportResult(out, "text/plain", "")
            }
            ExportFormat.PLY -> {
                val out = File(outDir, "$base.ply")
                out.outputStream().buffered(1 shl 16).use { PlyWriter.write(mesh, it, opts.unit) }
                ExportResult(out, "application/octet-stream", "")
            }
            ExportFormat.STL -> {
                val out = File(outDir, "$base.stl")
                out.outputStream().buffered(1 shl 16).use { StlWriter.write(mesh, it, opts.unit) }
                ExportResult(out, "model/stl", "")
            }
            ExportFormat.PHOTOS -> error("handled above")
        }
        progress.report(1f, "Tamam")
        notes.add(0, "${"%,d".format(mesh.triangleCount)} üçgen" + if (textured) ", dokulu" else "")
        return ExportResult(result.file, result.mime, notes.joinToString(" · "))
    }

    /** Copies the file into Downloads/Tara3D. Returns a user-visible location. */
    fun saveToDownloads(context: Context, file: File, mime: String): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            fun insert(type: String) = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
                put(MediaStore.MediaColumns.MIME_TYPE, type)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Tara3D")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            })
            val uri = runCatching { insert(mime) }.getOrNull() ?: insert("application/octet-stream")
                ?: throw IllegalStateException("İndirilenler klasörüne yazılamadı")
            resolver.openOutputStream(uri)!!.use { out -> file.inputStream().use { it.copyTo(out, 1 shl 16) } }
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            return "İndirilenler/Tara3D/${file.name}"
        } else {
            @Suppress("DEPRECATION")
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Tara3D").apply { mkdirs() }
            val dst = File(dir, file.name)
            file.copyTo(dst, overwrite = true)
            return dst.absolutePath
        }
    }

    fun share(activity: Activity, file: File, mime: String) {
        val uri = FileProvider.getUriForFile(activity, activity.getString(R.string.file_provider_authority), file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = mime
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.startActivity(Intent.createChooser(send, "3B modeli paylaş"))
    }

    fun safeName(name: String): String {
        val map = mapOf('ç' to 'c', 'Ç' to 'C', 'ğ' to 'g', 'Ğ' to 'G', 'ı' to 'i', 'İ' to 'I', 'ö' to 'o', 'Ö' to 'O', 'ş' to 's', 'Ş' to 'S', 'ü' to 'u', 'Ü' to 'U')
        val s = name.map { map[it] ?: it }.joinToString("").replace(Regex("[^A-Za-z0-9_-]+"), "_").trim('_')
        return s.ifEmpty { "tara3d" }.take(60)
    }

    /** Lets a writer flush into a ZipOutputStream entry without closing the whole archive. */
    private class NonClosing(private val target: java.io.OutputStream) : java.io.FilterOutputStream(target) {
        override fun write(b: ByteArray, off: Int, len: Int) = target.write(b, off, len)
        override fun close() { flush() }
    }
}
