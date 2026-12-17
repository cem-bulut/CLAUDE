package com.tara3d.scanner.result

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.PopupMenu
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.tara3d.scanner.R
import com.tara3d.scanner.core.MeshData
import com.tara3d.scanner.core.MeshOps
import com.tara3d.scanner.core.Progress
import com.tara3d.scanner.core.export.LengthUnit
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanRecord
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

/** Shows a finished scan in 3D and exports it in the chosen format. */
class ResultActivity : AppCompatActivity() {

    companion object {
        private const val EXTRA_ID = "scan_id"
        fun intent(context: Context, id: String) = Intent(context, ResultActivity::class.java).putExtra(EXTRA_ID, id)

        private val TRIANGLE_TARGETS = intArrayOf(0, 500_000, 250_000, 100_000, 50_000, 20_000)
        private val ATLAS_SIZES = intArrayOf(2048, 4096)
    }

    private enum class Action { SAVE, SHARE }

    private lateinit var library: ScanLibrary
    private lateinit var prefs: Prefs
    private lateinit var rec: ScanRecord
    private lateinit var viewer: MeshViewer
    private lateinit var processing: View
    private lateinit var infoText: TextView
    private lateinit var titleText: TextView
    private var mesh: MeshData? = null
    private var busy = false

    /** Export waiting for the storage permission (Android 9 and older). */
    private var pendingSave: ExportResult? = null

    private val storagePermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val r = pendingSave ?: return@registerForActivityResult
        pendingSave = null
        if (granted) saveToDownloads(r)
        else {
            Toast.makeText(this, "Depolama izni verilmedi – dosyayı paylaşabilirsiniz.", Toast.LENGTH_LONG).show()
            ExportManager.share(this, r.file, r.mime)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_result)
        library = ScanLibrary(this)
        prefs = Prefs(this)
        val found = intent.getStringExtra(EXTRA_ID)?.let { library.get(it) }
        if (found == null) {
            Toast.makeText(this, "Tarama bulunamadı", Toast.LENGTH_SHORT).show()
            finish(); return
        }
        rec = found

        viewer = findViewById(R.id.viewer)
        processing = findViewById(R.id.processing)
        infoText = findViewById(R.id.info)
        titleText = findViewById(R.id.title)
        titleText.text = rec.name

        findViewById<Button>(R.id.btn_back).setOnClickListener { finish() }
        findViewById<Button>(R.id.btn_menu).setOnClickListener { showMenu(it) }

        val shadingBtn = findViewById<Button>(R.id.btn_shading)
        shadingBtn.setOnClickListener {
            val all = MeshViewer.Shading.entries
            viewer.shading = all[(viewer.shading.ordinal + 1) % all.size]
            viewer.requestRender()
            shadingBtn.text = "Görünüm: ${viewer.shading.label}"
        }
        shadingBtn.text = "Görünüm: ${viewer.shading.label}"

        // Only selfie scans can come out mirrored; world-tracked scans have true handedness
        // (and their photos are needed for texture baking, which mirroring would break).
        val mirrorBtn = findViewById<Button>(R.id.btn_mirror)
        mirrorBtn.visibility = if (rec.type == ScanType.FACE) View.VISIBLE else View.GONE
        mirrorBtn.setOnClickListener { mirror() }

        findViewById<Button>(R.id.btn_export).setOnClickListener { showExportDialog(Action.SAVE) }
        findViewById<Button>(R.id.btn_share).setOnClickListener { showExportDialog(Action.SHARE) }

        updateInfo()
        loadMesh()
    }

    override fun onResume() { super.onResume(); viewer.onResume() }
    override fun onPause() { viewer.onPause(); super.onPause() }

    private fun loadMesh() {
        if (!rec.hasMesh) {
            val empty = findViewById<TextView>(R.id.empty_text)
            empty.visibility = View.VISIBLE
            empty.text = "Bu taramada cihazda oluşturulmuş mesh yok (telefon derinlik algılamayı desteklemiyor veya yeterli veri toplanamadı).\n\n" +
                "Kaydedilen ${rec.keyframeCount} fotoğrafı \"Fotoğraf seti\" olarak dışa aktarıp bilgisayarda Meshroom, COLMAP, RealityScan veya Gaussian Splatting ile ultra detaylı modele dönüştürebilirsiniz."
            findViewById<View>(R.id.gesture_hint).visibility = View.GONE
            findViewById<View>(R.id.btn_shading).isEnabled = false
            return
        }
        showProcessing("Model yükleniyor", "")
        lifecycleScope.launch {
            val m = withContext(Dispatchers.IO) { runCatching { rec.loadMesh() }.onFailure { Log.e("Tara3D", "load", it) }.getOrNull() }
            hideProcessing()
            if (m == null) {
                Toast.makeText(this@ResultActivity, "Model okunamadı", Toast.LENGTH_LONG).show()
                return@launch
            }
            mesh = m
            viewer.setMesh(m)
            updateInfo()
        }
    }

    private fun updateInfo() {
        val parts = ArrayList<String>()
        parts.add(rec.type.label)
        val m = mesh
        if (m != null) {
            parts.add("${fmt(m.triangleCount)} üçgen")
            val b = m.bounds()
            parts.add(String.format(Locale("tr"), "%.1f × %.1f × %.1f cm", b.sizeX * 100, b.sizeY * 100, b.sizeZ * 100))
            if (m.texture != null) parts.add("dokulu")
        } else if (rec.hasMesh) {
            parts.add("${fmt(rec.triangles)} üçgen")
        }
        if (rec.keyframeCount > 0) parts.add("${rec.keyframeCount} foto")
        rec.props.getProperty("voxelMm")?.let { parts.add("$it mm voksel") }
        infoText.text = parts.joinToString(" · ")
    }

    private fun fmt(n: Int) = String.format(Locale("tr"), "%,d", n)

    // ------------------------------------------------------------------ menu

    private fun showMenu(anchor: View) {
        val pm = PopupMenu(this, anchor)
        pm.menu.add(0, 1, 0, getString(R.string.rename))
        pm.menu.add(0, 2, 1, getString(R.string.delete))
        pm.setOnMenuItemClickListener {
            when (it.itemId) {
                1 -> rename()
                2 -> confirmDelete()
            }
            true
        }
        pm.show()
    }

    private fun rename() {
        val input = EditText(this).apply { setText(rec.name); setSelectAllOnFocus(true); setSingleLine() }
        val pad = (20 * resources.displayMetrics.density).toInt()
        val wrap = android.widget.FrameLayout(this).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.rename)
            .setView(wrap)
            .setPositiveButton(R.string.ok) { _, _ ->
                val name = input.text.toString().trim()
                if (name.isNotEmpty()) {
                    rec.name = name
                    rec.save()
                    titleText.text = name
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun confirmDelete() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Tarama silinsin mi?")
            .setMessage("\"${rec.name}\" ve kayıtlı fotoğrafları kalıcı olarak silinecek.")
            .setPositiveButton(R.string.delete) { _, _ ->
                library.delete(rec)
                finish()
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun mirror() {
        val m = mesh ?: return
        if (busy) return
        busy = true
        lifecycleScope.launch {
            withContext(Dispatchers.Default) {
                MeshOps.mirrorX(m)
                library.updateMesh(rec, m)
            }
            viewer.setMesh(m)
            busy = false
            Toast.makeText(this@ResultActivity, "Model aynalandı (sağ ↔ sol)", Toast.LENGTH_SHORT).show()
        }
    }

    // ------------------------------------------------------------------ export

    private fun showExportDialog(action: Action) {
        if (busy) return
        val view = layoutInflater.inflate(R.layout.dialog_export, null)
        val group = view.findViewById<RadioGroup>(R.id.format_group)
        val desc = view.findViewById<TextView>(R.id.format_desc)
        val meshOptions = view.findViewById<View>(R.id.mesh_options)
        val triSpinner = view.findViewById<Spinner>(R.id.tri_spinner)
        val texSwitch = view.findViewById<MaterialSwitch>(R.id.texture_switch)
        val atlasSpinner = view.findViewById<Spinner>(R.id.atlas_spinner)
        val unitSpinner = view.findViewById<Spinner>(R.id.unit_spinner)
        val unitLabel = view.findViewById<View>(R.id.unit_label)

        val hasMesh = mesh != null
        val hasPhotos = rec.keyframeCount > 0
        val ownTexture = mesh?.texture != null
        val formats = ExportFormat.entries.filter { f ->
            if (f == ExportFormat.PHOTOS) hasPhotos else hasMesh
        }
        if (formats.isEmpty()) {
            Toast.makeText(this, "Dışa aktarılacak veri yok", Toast.LENGTH_SHORT).show()
            return
        }
        val ids = HashMap<Int, ExportFormat>()
        for (f in formats) {
            val rb = RadioButton(this).apply { id = View.generateViewId(); text = f.label }
            ids[rb.id] = f
            group.addView(rb)
        }

        val triCount = mesh?.triangleCount ?: rec.triangles
        val triLabels = TRIANGLE_TARGETS.map { if (it == 0) "Orijinal (${fmt(triCount)})" else fmt(it) }
        triSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, triLabels)
        atlasSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            ATLAS_SIZES.map { "Doku çözünürlüğü: $it × $it" })
        unitSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            LengthUnit.entries.map { when (it) { LengthUnit.METER -> "Metre (m)"; LengthUnit.CENTIMETER -> "Santimetre (cm)"; LengthUnit.MILLIMETER -> "Milimetre (mm)" } })

        if (ownTexture) {
            texSwitch.isChecked = true
            texSwitch.isEnabled = false
            texSwitch.text = "Doku haritası (yüz taramasında hazır)"
            atlasSpinner.visibility = View.GONE
            triSpinner.isEnabled = false
        } else if (!hasPhotos) {
            texSwitch.isChecked = false
            texSwitch.isEnabled = false
            texSwitch.text = "Doku haritası (fotoğraf yok – vertex renkleri kullanılır)"
            atlasSpinner.visibility = View.GONE
        } else {
            texSwitch.isChecked = true
        }
        texSwitch.setOnCheckedChangeListener { _, on -> if (!ownTexture && hasPhotos) atlasSpinner.visibility = if (on) View.VISIBLE else View.GONE }

        fun selected(): ExportFormat = ids[group.checkedRadioButtonId] ?: formats.first()
        fun refresh() {
            val f = selected()
            desc.text = f.description
            meshOptions.visibility = if (f == ExportFormat.PHOTOS) View.GONE else View.VISIBLE
            val texturable = f == ExportFormat.GLB || f == ExportFormat.OBJ
            texSwitch.visibility = if (texturable) View.VISIBLE else View.GONE
            atlasSpinner.visibility = if (texturable && texSwitch.isChecked && !ownTexture && hasPhotos) View.VISIBLE else View.GONE
            // glTF is always in meters by specification
            val unitMatters = f != ExportFormat.GLB
            unitSpinner.visibility = if (unitMatters) View.VISIBLE else View.GONE
            unitLabel.visibility = unitSpinner.visibility
            unitSpinner.setSelection(if (f == ExportFormat.STL) LengthUnit.MILLIMETER.ordinal else LengthUnit.METER.ordinal)
        }
        group.setOnCheckedChangeListener { _, _ -> refresh() }
        val last = ExportFormat.entries.getOrNull(prefs.lastFormat)
        val initial = if (last != null && last in formats) last else formats.first()
        group.check(ids.entries.first { it.value == initial }.key)
        refresh()
        triSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {}
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }

        MaterialAlertDialogBuilder(this)
            .setTitle(if (action == Action.SHARE) "Paylaş" else "Dışa aktar")
            .setView(view)
            .setPositiveButton(if (action == Action.SHARE) R.string.share else R.string.export) { _, _ ->
                val f = selected()
                prefs.lastFormat = f.ordinal
                val opts = ExportOptions(
                    format = f,
                    targetTriangles = TRIANGLE_TARGETS[triSpinner.selectedItemPosition.coerceAtLeast(0)],
                    bakeTexture = texSwitch.isChecked && !ownTexture && hasPhotos,
                    atlasSize = ATLAS_SIZES[atlasSpinner.selectedItemPosition.coerceAtLeast(0)],
                    unit = if (f == ExportFormat.GLB) LengthUnit.METER else LengthUnit.entries[unitSpinner.selectedItemPosition.coerceAtLeast(0)],
                )
                runExport(opts, action)
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun runExport(opts: ExportOptions, action: Action) {
        busy = true
        showProcessing("Dışa aktarılıyor: ${opts.format.label}", "Hazırlanıyor")
        val stage = processing.findViewById<TextView>(R.id.processing_stage)
        val bar = processing.findViewById<LinearProgressIndicator>(R.id.processing_bar)
        var lastUi = 0L
        val progress = Progress { f, label ->
            val now = System.currentTimeMillis()
            if (now - lastUi > 120 || f >= 1f) {
                lastUi = now
                runOnUiThread { stage.text = label; bar.setProgressCompat((f * 1000).toInt(), true) }
            }
        }
        val source = mesh
        lifecycleScope.launch {
            val result = withContext(Dispatchers.Default) {
                runCatching { ExportManager.export(applicationContext, rec, source, opts, progress) }
            }
            hideProcessing()
            busy = false
            result.onFailure { t ->
                Log.e("Tara3D", "export failed", t)
                val msg = if (t is OutOfMemoryError) "Bellek yetersiz – daha az üçgen veya 2048 doku deneyin." else (t.message ?: t.toString())
                MaterialAlertDialogBuilder(this@ResultActivity)
                    .setTitle("Dışa aktarma başarısız")
                    .setMessage(msg)
                    .setPositiveButton(R.string.ok, null)
                    .show()
            }
            result.onSuccess { r ->
                when (action) {
                    Action.SHARE -> ExportManager.share(this@ResultActivity, r.file, r.mime)
                    Action.SAVE -> {
                        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
                            ContextCompat.checkSelfPermission(this@ResultActivity, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED
                        ) {
                            pendingSave = r
                            storagePermission.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        } else {
                            saveToDownloads(r)
                        }
                    }
                }
            }
        }
    }

    private fun saveToDownloads(r: ExportResult) {
        val location = runCatching { ExportManager.saveToDownloads(this, r.file, r.mime) }
        location.onSuccess { path ->
            val size = r.file.length()
            val sizeText = if (size > 1 shl 20) String.format(Locale("tr"), "%.1f MB", size / 1048576.0) else "${size / 1024} KB"
            val note = if (r.note.isNotEmpty()) "\n${r.note}" else ""
            MaterialAlertDialogBuilder(this)
                .setTitle("Kaydedildi")
                .setMessage("$path\n$sizeText$note")
                .setPositiveButton(R.string.ok, null)
                .setNeutralButton(R.string.share) { _, _ -> ExportManager.share(this, r.file, r.mime) }
                .show()
        }
        location.onFailure { t ->
            Log.e("Tara3D", "save failed", t)
            Toast.makeText(this, "Kaydedilemedi: ${t.message} – paylaş menüsü açılıyor", Toast.LENGTH_LONG).show()
            ExportManager.share(this, r.file, r.mime)
        }
    }

    // ------------------------------------------------------------------ overlay

    private fun showProcessing(title: String, stage: String) {
        processing.findViewById<TextView>(R.id.processing_title).text = title
        processing.findViewById<TextView>(R.id.processing_stage).text = stage
        processing.findViewById<LinearProgressIndicator>(R.id.processing_bar).setProgressCompat(0, false)
        processing.visibility = View.VISIBLE
    }

    private fun hideProcessing() { processing.visibility = View.GONE }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (busy) return
        @Suppress("DEPRECATION")
        super.onBackPressed()
    }
}
