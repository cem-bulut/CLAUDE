package com.tara3d.scanner.storage

import android.content.Context
import com.tara3d.scanner.core.Intrinsics
import com.tara3d.scanner.core.KeyframeSource
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.MeshStore
import com.tara3d.scanner.core.OffsetKeyframes
import com.tara3d.scanner.core.RgbImage
import com.tara3d.scanner.util.AndroidImageCodec
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.Properties

enum class ScanType(val label: String) { OBJECT("Obje"), HEAD("Kafa"), FACE("Yüz") }

/** A saved scan: its folder holds meta.properties, mesh.t3dm, texture.png and frames/. */
class ScanRecord(val dir: File, val props: Properties) {
    val id: String get() = dir.name
    var name: String
        get() = props.getProperty("name", id)
        set(v) { props.setProperty("name", v) }
    val type: ScanType get() = runCatching { ScanType.valueOf(props.getProperty("type", "OBJECT")) }.getOrDefault(ScanType.OBJECT)
    val created: Long get() = props.getProperty("created", "0").toLong()
    val triangles: Int get() = props.getProperty("triangles", "0").toInt()
    val vertices: Int get() = props.getProperty("vertices", "0").toInt()
    val keyframeCount: Int get() = props.getProperty("keyframes", "0").toInt()
    val hasMesh: Boolean get() = File(dir, MESH_FILE).exists()
    val hasTexture: Boolean get() = File(dir, TEXTURE_FILE).exists()
    val offset: FloatArray get() = floatArrayOf(
        props.getProperty("offsetX", "0").toFloat(), props.getProperty("offsetY", "0").toFloat(), props.getProperty("offsetZ", "0").toFloat(),
    )
    val framesDir: File get() = File(dir, "frames")

    fun save() { File(dir, META_FILE).outputStream().use { props.store(it, "Tara3D scan") } }

    fun loadMesh(): MeshData? {
        val f = File(dir, MESH_FILE)
        if (!f.exists()) return null
        val mesh = f.inputStream().use { MeshStore.read(it) }
        val t = File(dir, TEXTURE_FILE)
        if (t.exists()) mesh.texture = AndroidImageCodec.decode(t.readBytes())
        return mesh
    }

    /** Keyframes with poses moved into the mesh's (re-centred) coordinates. */
    fun keyframes(): KeyframeSource? {
        val kf = FileKeyframes.open(framesDir) ?: return null
        if (kf.count == 0) return null
        val o = offset
        return OffsetKeyframes(kf, o[0], o[1], o[2])
    }

    fun dateLabel(): String = SimpleDateFormat("d MMM yyyy HH:mm", Locale("tr")).format(Date(created))

    companion object {
        const val META_FILE = "meta.properties"
        const val MESH_FILE = "mesh.t3dm"
        const val TEXTURE_FILE = "texture.png"
    }
}

class ScanLibrary(context: Context) {
    val root = File(context.filesDir, "scans").apply { mkdirs() }

    fun list(): List<ScanRecord> = (root.listFiles() ?: emptyArray())
        .filter { File(it, ScanRecord.META_FILE).exists() }
        .mapNotNull { runCatching { load(it) }.getOrNull() }
        .sortedByDescending { it.created }

    fun get(id: String): ScanRecord? = File(root, id).takeIf { File(it, ScanRecord.META_FILE).exists() }?.let { load(it) }

    private fun load(dir: File): ScanRecord {
        val p = Properties()
        File(dir, ScanRecord.META_FILE).inputStream().use { p.load(it) }
        return ScanRecord(dir, p)
    }

    /** A fresh, empty scan folder (not yet listed until [commit]). */
    fun newScanDir(): File {
        val id = "scan_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        var dir = File(root, id)
        var n = 1
        while (dir.exists()) dir = File(root, id + "_" + n++)
        dir.mkdirs()
        return dir
    }

    fun commit(dir: File, type: ScanType, mesh: MeshData?, texture: RgbImage?, offset: FloatArray, keyframes: Int, extra: Map<String, String> = emptyMap()): ScanRecord {
        if (mesh != null) File(dir, ScanRecord.MESH_FILE).outputStream().use { MeshStore.write(mesh, it) }
        if (texture != null) File(dir, ScanRecord.TEXTURE_FILE).writeBytes(AndroidImageCodec.encodePng(texture))
        val p = Properties()
        val count = list().count { it.type == type } + 1
        p.setProperty("name", "${type.label} taraması $count")
        p.setProperty("type", type.name)
        p.setProperty("created", System.currentTimeMillis().toString())
        p.setProperty("triangles", (mesh?.triangleCount ?: 0).toString())
        p.setProperty("vertices", (mesh?.vertexCount ?: 0).toString())
        p.setProperty("keyframes", keyframes.toString())
        p.setProperty("offsetX", offset[0].toString()); p.setProperty("offsetY", offset[1].toString()); p.setProperty("offsetZ", offset[2].toString())
        for ((k, v) in extra) p.setProperty(k, v)
        val rec = ScanRecord(dir, p)
        rec.save()
        return rec
    }

    /** Replaces the stored mesh (e.g. after mirroring). */
    fun updateMesh(rec: ScanRecord, mesh: MeshData) {
        File(rec.dir, ScanRecord.MESH_FILE).outputStream().use { MeshStore.write(mesh, it) }
        rec.props.setProperty("triangles", mesh.triangleCount.toString())
        rec.props.setProperty("vertices", mesh.vertexCount.toString())
        rec.save()
    }

    fun delete(rec: ScanRecord) { rec.dir.deleteRecursively() }
}

/**
 * Keyframes stored on disk: frames/frames.txt with one line per image:
 * `file fx fy cx cy width height sharpness m0 .. m15` (pose is world-from-camera, column-major).
 */
class FileKeyframes private constructor(private val dir: File, private val entries: List<Entry>) : KeyframeSource {
    class Entry(val file: String, val intr: Intrinsics, val sharp: Float, val pose: FloatArray)

    override val count get() = entries.size
    override fun intrinsics(i: Int) = entries[i].intr
    override fun pose(i: Int) = entries[i].pose
    override fun sharpness(i: Int) = entries[i].sharp
    override fun loadImage(i: Int): RgbImage = AndroidImageCodec.decode(File(dir, entries[i].file).readBytes())
    fun jpegBytes(i: Int): ByteArray = File(dir, entries[i].file).readBytes()

    companion object {
        const val INDEX = "frames.txt"

        fun open(dir: File): FileKeyframes? {
            val f = File(dir, INDEX)
            if (!f.exists()) return null
            val list = f.readLines().filter { it.isNotBlank() }.mapNotNull { line ->
                val t = line.trim().split(' ')
                if (t.size < 24) return@mapNotNull null
                Entry(
                    t[0], Intrinsics(t[1].toFloat(), t[2].toFloat(), t[3].toFloat(), t[4].toFloat(), t[5].toInt(), t[6].toInt()),
                    t[7].toFloat(), FloatArray(16) { t[8 + it].toFloat() },
                )
            }
            return FileKeyframes(dir, list)
        }

        fun appendEntry(dir: File, file: String, intr: Intrinsics, sharpness: Float, pose: FloatArray) {
            val sb = StringBuilder(file)
            sb.append(' ').append(intr.fx).append(' ').append(intr.fy).append(' ').append(intr.cx).append(' ').append(intr.cy)
            sb.append(' ').append(intr.width).append(' ').append(intr.height).append(' ').append(sharpness)
            for (v in pose) sb.append(' ').append(v)
            sb.append('\n')
            File(dir, INDEX).appendText(sb.toString())
        }
    }
}
