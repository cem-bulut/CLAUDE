@file:OptIn(ExperimentalMaterial3Api::class)

package com.ardindan.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ardindan.app.guide.Guide

@Composable
fun GlossaryScreen(onBack: () -> Unit) {
    Scaffold(
        topBar = { TopAppBar(title = { Text("Sözlük") }, navigationIcon = { BackButton(onBack) }) },
    ) { pad ->
        LazyColumn(
            modifier = Modifier.padding(pad).fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(Guide.glossary, key = { it.first }) { (term, def) ->
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(16.dp)) {
                        Text(term, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                        Text(def, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

@Composable
fun AboutScreen(onBack: () -> Unit) {
    Scaffold(
        topBar = { TopAppBar(title = { Text("Hakkında") }, navigationIcon = { BackButton(onBack) }) },
    ) { pad ->
        Column(
            Modifier
                .padding(pad)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text("Ardından", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
            Text(
                "Türkiye'de bir yakınını kaybedenlerin vefat sonrası resmi işlemlerini adım adım yürütmesi, " +
                    "yasal süreleri kaçırmaması ve aileyle iş bölümü yapabilmesi için hazırlandı.",
                style = MaterialTheme.typography.bodyMedium,
            )

            SectionTitle("Gizlilik")
            Bullets(
                listOf(
                    "Uygulamanın internet izni yoktur; girdiğiniz hiçbir bilgi telefonunuzdan çıkmaz.",
                    "Hesap açmanız gerekmez, reklam ve takip yoktur.",
                    "Veriler buluta yedeklenmez. Uygulamayı silerseniz dosyalarınız da silinir.",
                    "Bildirim izni yalnızca yasal süre hatırlatmaları için kullanılır.",
                ),
            )

            SectionTitle("Faydalı numaralar")
            Bullets(
                listOf(
                    "112 – Acil çağrı",
                    "188 – Cenaze hizmetleri (birçok ilde belediye hattı)",
                    "170 – SGK iletişim merkezi",
                    "189 – GİB Vergi İletişim Merkezi",
                ),
            )

            SectionTitle("Dayanaklar")
            Bullets(
                listOf(
                    "4721 s. Türk Medeni Kanunu: yasal mirasçılık (m. 495–501), saklı pay (m. 506), mirasın reddi (m. 605–612), resmi defter (m. 619 vd.), mirasçılık belgesi (m. 598)",
                    "7338 s. Veraset ve İntikal Vergisi Kanunu: beyanname süreleri (m. 9), ilişik kesme (m. 19)",
                    "5510 s. Sosyal Sigortalar ve Genel Sağlık Sigortası Kanunu: ölüm aylığı, cenaze ödeneği (m. 37)",
                    "6098 s. Türk Borçlar Kanunu: kiracının ölümü (m. 333)",
                    "1475 s. İş Kanunu m. 14: kıdem tazminatı",
                ),
            )

            SectionTitle("Sorumluluk reddi")
            Text(
                "Bilgiler ${Guide.INFO_DATE} itibarıyla derlenmiştir ve genel bilgilendirme amaçlıdır; hukuki ya da mali " +
                    "danışmanlık yerine geçmez. Mevzuat ve kurum uygulamaları değişebilir. Özellikle mirasın reddi, " +
                    "vergi ve paylaşım konularında bir avukata ya da mali müşavire danışın.",
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                "Sürüm 1.0.0",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 16.dp),
            )
        }
    }
}
