package com.tara3d.scanner

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.Spinner
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.materialswitch.MaterialSwitch
import com.tara3d.scanner.ar.ArSupport
import com.tara3d.scanner.face.FaceScanActivity
import com.tara3d.scanner.result.ResultActivity
import com.tara3d.scanner.scan.ScanActivity
import com.tara3d.scanner.storage.ScanLibrary
import com.tara3d.scanner.storage.ScanRecord
import com.tara3d.scanner.storage.ScanType
import com.tara3d.scanner.util.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var library: ScanLibrary
    private lateinit var prefs: Prefs
    private lateinit var adapter: ScanAdapter
    private lateinit var emptyText: TextView
    private lateinit var banner: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        library = ScanLibrary(this)
        prefs = Prefs(this)
        emptyText = findViewById(R.id.empty)
        banner = findViewById(R.id.banner)

        findViewById<View>(R.id.card_object).setOnClickListener { startActivity(ScanActivity.intent(this, ScanType.OBJECT)) }
        findViewById<View>(R.id.card_head).setOnClickListener { startActivity(ScanActivity.intent(this, ScanType.HEAD)) }
        findViewById<View>(R.id.card_face).setOnClickListener { startActivity(FaceScanActivity.intent(this)) }
        findViewById<Button>(R.id.btn_settings).setOnClickListener { showSettings() }
        findViewById<Button>(R.id.btn_help).setOnClickListener { showHelp() }

        val list = findViewById<RecyclerView>(R.id.scan_list)
        list.layoutManager = LinearLayoutManager(this)
        adapter = ScanAdapter(
            onOpen = { startActivity(ResultActivity.intent(this, it.id)) },
            onLongPress = { showItemMenu(it) },
        )
        list.adapter = adapter

        checkArSupport()
    }

    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        lifecycleScope.launch {
            val scans = withContext(Dispatchers.IO) { library.list() }
            adapter.submit(scans)
            emptyText.visibility = if (scans.isEmpty()) View.VISIBLE else View.GONE
        }
    }

    private fun checkArSupport() {
        lifecycleScope.launch {
            // the availability check can be transient while Play Services queries the device list
            var supported: Boolean? = null
            for (i in 0 until 10) {
                supported = runCatching { ArSupport.isSupported(this@MainActivity) }.getOrDefault(false)
                if (supported != null) break
                delay(300)
            }
            if (supported == false) {
                banner.visibility = View.VISIBLE
                banner.text = "Bu cihaz Google ARCore desteklemiyor görünüyor. Obje ve kafa taraması ARCore gerektirir. " +
                    "Yüz modu da ARCore ister. Desteklenen cihaz listesi: developers.google.com/ar/devices"
            }
        }
    }

    // ------------------------------------------------------------------ list

    private fun showItemMenu(rec: ScanRecord) {
        MaterialAlertDialogBuilder(this)
            .setTitle(rec.name)
            .setItems(arrayOf(getString(R.string.rename), getString(R.string.delete))) { _, which ->
                when (which) {
                    0 -> rename(rec)
                    1 -> MaterialAlertDialogBuilder(this)
                        .setTitle("Tarama silinsin mi?")
                        .setMessage("\"${rec.name}\" ve kayıtlı fotoğrafları kalıcı olarak silinecek.")
                        .setPositiveButton(R.string.delete) { _, _ ->
                            lifecycleScope.launch {
                                withContext(Dispatchers.IO) { library.delete(rec) }
                                refresh()
                            }
                        }
                        .setNegativeButton(R.string.cancel, null)
                        .show()
                }
            }
            .show()
    }

    private fun rename(rec: ScanRecord) {
        val input = EditText(this).apply { setText(rec.name); setSelectAllOnFocus(true); setSingleLine() }
        val pad = (20 * resources.displayMetrics.density).toInt()
        val wrap = android.widget.FrameLayout(this).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.rename)
            .setView(wrap)
            .setPositiveButton(R.string.ok) { _, _ ->
                val name = input.text.toString().trim()
                if (name.isNotEmpty()) { rec.name = name; rec.save(); refresh() }
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    // ------------------------------------------------------------------ settings & help

    private fun showSettings() {
        val view = layoutInflater.inflate(R.layout.dialog_settings, null)
        val quality = view.findViewById<Spinner>(R.id.quality)
        val depth = view.findViewById<Spinner>(R.id.depth)
        val keyframes = view.findViewById<Spinner>(R.id.keyframes)
        val smoothing = view.findViewById<Spinner>(R.id.smoothing)
        val keepLargest = view.findViewById<MaterialSwitch>(R.id.keep_largest)
        val removeGround = view.findViewById<MaterialSwitch>(R.id.remove_ground)

        fun spinner(s: Spinner, labels: List<String>, selected: Int) {
            s.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, labels)
            s.setSelection(selected.coerceIn(0, labels.size - 1))
        }
        val kfValues = intArrayOf(30, 60, 100, 150)
        val smoothValues = intArrayOf(0, 2, 5, 10)
        spinner(quality, Prefs.QUALITY_LABELS.toList(), prefs.quality)
        spinner(depth, Prefs.DEPTH_LABELS.toList(), prefs.depthSource)
        spinner(keyframes, kfValues.map { "$it fotoğraf" }, kfValues.indexOfFirst { it >= prefs.maxKeyframes }.let { if (it < 0) kfValues.size - 1 else it })
        spinner(smoothing, listOf("Kapalı (en keskin, daha gürültülü)", "Hafif (önerilen)", "Orta", "Güçlü (en pürüzsüz)"),
            smoothValues.indexOfFirst { it >= prefs.smoothing }.let { if (it < 0) smoothValues.size - 1 else it })
        keepLargest.isChecked = prefs.keepLargest
        removeGround.isChecked = prefs.removeGround

        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.settings)
            .setView(view)
            .setPositiveButton(R.string.ok) { _, _ ->
                prefs.quality = quality.selectedItemPosition
                prefs.depthSource = depth.selectedItemPosition
                prefs.maxKeyframes = kfValues[keyframes.selectedItemPosition]
                prefs.smoothing = smoothValues[smoothing.selectedItemPosition]
                prefs.keepLargest = keepLargest.isChecked
                prefs.removeGround = removeGround.isChecked
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun showHelp() {
        val text = """
            NASIL TARANIR

            Obje: Objeyi düz, desenli bir yüzeye (masa) koyun. Kamerayı masaya tutup yüzey algılanınca objenin altına dokunun, kutuyu objeyi saracak şekilde boyutlandırın ve Başlat'a basın. Objenin etrafında yavaşça, 30–50 cm mesafeden tam bir tur atın; sonra daha yüksekten bir tur daha. Radar halkası taranan açıları gösterir.

            Kafa: Kişi sabit oturur, telefonu başka biri tutar. Ekranda yüze dokunun; kutu kafayı ortalar. Kişinin etrafında omuz ve göz hizasında iki tur, ardından tepeden bir yarım tur atın.

            Yüz (selfie): Telefonu kol mesafesinde tutun, başınızı yavaşça sağa, sola, yukarı ve aşağı çevirin. Üst kısımdaki çubuklar dolunca Bitir'e basın. Bu mod yüz maskesini (alın–çene, kulak önleri) çıkarır; tam kafa için Kafa modunu kullanın.

            EN İYİ SONUÇ İÇİN
            • Aydınlık, gölgesiz, eşit ışık; parlak/şeffaf/tamamen siyah yüzeylerden kaçının.
            • Yavaş ve akıcı hareket edin; bulanık kareler otomatik elenir.
            • Derinlik sensörü (ToF) olan telefonlar en hassas geometriyi verir.

            DIŞA AKTARMA
            • GLB: renkli/dokulu tek dosya (Blender, Windows 3B Görüntüleyici, web, AR).
            • OBJ+MTL+JPG, PLY (renkli), STL (3B baskı, mm).
            • "Doku haritası" seçeneği kayıtlı fotoğrafları modele yansıtarak en gerçekçi görünümü verir.

            ULTRA DETAY
            Telefonun canlı derinlik verisi ~1–3 mm detaya kadar iner. Daha ince detay (gözenek, saç teli seviyesi) için "Fotoğraf seti (COLMAP/NeRF)" olarak dışa aktarın: ZIP içinde keskin fotoğraflar ve hazır kamera pozları bulunur. Bunu bilgisayarda COLMAP, Meshroom, RealityScan, Postshot veya nerfstudio (Gaussian Splatting) ile işleyerek fotogrametrik model elde edebilirsiniz.
        """.trimIndent()
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.help)
            .setMessage(text)
            .setPositiveButton(R.string.ok, null)
            .show()
    }
}

private class ScanAdapter(
    private val onOpen: (ScanRecord) -> Unit,
    private val onLongPress: (ScanRecord) -> Unit,
) : RecyclerView.Adapter<ScanAdapter.Holder>() {

    private var items: List<ScanRecord> = emptyList()

    fun submit(list: List<ScanRecord>) {
        items = list
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    class Holder(v: View) : RecyclerView.ViewHolder(v) {
        val icon: TextView = v.findViewById(R.id.icon)
        val name: TextView = v.findViewById(R.id.name)
        val details: TextView = v.findViewById(R.id.details)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        Holder(LayoutInflater.from(parent.context).inflate(R.layout.item_scan, parent, false))

    override fun getItemCount() = items.size

    override fun onBindViewHolder(h: Holder, position: Int) {
        val r = items[position]
        h.icon.text = when (r.type) { ScanType.OBJECT -> "📦"; ScanType.HEAD -> "🧑"; ScanType.FACE -> "🤳" }
        h.name.text = r.name
        val parts = ArrayList<String>()
        parts.add(r.type.label)
        parts.add(r.dateLabel())
        if (r.hasMesh) parts.add(String.format(Locale("tr"), "%,d üçgen", r.triangles))
        else parts.add("yalnızca fotoğraf")
        if (r.keyframeCount > 0) parts.add("${r.keyframeCount} foto")
        h.details.text = parts.joinToString(" · ")
        h.itemView.setOnClickListener { onOpen(r) }
        h.itemView.setOnLongClickListener { onLongPress(r); true }
    }
}
