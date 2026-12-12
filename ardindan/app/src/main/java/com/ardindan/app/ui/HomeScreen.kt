@file:OptIn(ExperimentalMaterial3Api::class)

package com.ardindan.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.DateRange
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.ardindan.app.domain.Deadlines
import com.ardindan.app.guide.Guide
import com.ardindan.app.model.CaseFile
import java.time.LocalDate

@Composable
fun HomeScreen(
    cases: List<CaseFile>,
    onOpen: (String) -> Unit,
    onNew: () -> Unit,
    onGlossary: () -> Unit,
    onAbout: () -> Unit,
) {
    val today = remember { LocalDate.now() }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Ardından", fontWeight = FontWeight.SemiBold) },
                actions = {
                    TextButton(onClick = onGlossary) { Text("Sözlük") }
                    IconButton(onClick = onAbout) { Icon(Icons.Outlined.Info, contentDescription = "Hakkında") }
                },
            )
        },
        floatingActionButton = {
            if (cases.isNotEmpty()) {
                ExtendedFloatingActionButton(
                    onClick = onNew,
                    icon = { Icon(Icons.Filled.Add, contentDescription = null) },
                    text = { Text("Yeni dosya") },
                )
            }
        },
    ) { pad ->
        if (cases.isEmpty()) {
            Welcome(Modifier.padding(pad), onNew)
        } else {
            LazyColumn(
                modifier = Modifier.padding(pad).fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(cases.sortedByDescending { it.createdAt }, key = { it.id }) { c ->
                    CaseCard(c, today) { onOpen(c.id) }
                }
            }
        }
    }
}

@Composable
private fun Welcome(modifier: Modifier, onNew: () -> Unit) {
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Text("Başınız sağ olsun.", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
        Text(
            "Bir yakınınızı kaybettikten sonra, yas sürerken bir yandan da onlarca resmi işlem ve " +
                "kaçırılmaması gereken yasal süreler başlar. Ardından, bu süreçte ne zaman, nereye ve " +
                "hangi belgeyle gideceğinizi adım adım gösterir.",
            style = MaterialTheme.typography.bodyLarge,
        )
        Feature(Icons.Outlined.DateRange, "Yasal süreleri hesaplar ve hatırlatır", "Mirası ret (3 ay), veraset vergisi (4 ay) gibi son günleri sizin için hesaplar.")
        Feature(Icons.Outlined.CheckCircle, "Size özel yapılacaklar listesi çıkarır", "Hangi kuruma, hangi belgeyle gideceğinizi sırasıyla gösterir.")
        Feature(Icons.Outlined.Share, "Aileyle iş bölümü yapmanızı sağlar", "Her adıma sorumlu yazın, özeti mesajla paylaşın.")
        Feature(Icons.Outlined.Lock, "Bilgileriniz yalnızca bu telefonda kalır", "Uygulamanın internet izni yoktur, hesap açmanız gerekmez.")
        Spacer(Modifier.height(4.dp))
        Button(onClick = onNew, modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text("Başlayalım")
        }
        Text(
            "Bilgiler ${Guide.INFO_DATE} itibarıyla derlenmiştir ve hukuki danışmanlık yerine geçmez.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun Feature(icon: ImageVector, title: String, text: String) {
    Row(verticalAlignment = Alignment.Top) {
        Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
        Spacer(Modifier.width(14.dp))
        Column {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun CaseCard(c: CaseFile, today: LocalDate, onClick: () -> Unit) {
    val tasks = Guide.tasksFor(c)
    val done = tasks.count { c.task(it.id).done }
    val next = Deadlines.next(c)
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(c.displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                "Vefat: ${Fmt.date(c.deathDate)} · ${Fmt.dayOf(c, today)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            LinearProgressIndicator(
                progress = { if (tasks.isEmpty()) 0f else done.toFloat() / tasks.size },
                modifier = Modifier.fillMaxWidth(),
            )
            Text("${tasks.size} adımdan $done tamamlandı", style = MaterialTheme.typography.bodySmall)
            if (next != null) DeadlinePill(next, done = false, today = today, showTitle = true)
        }
    }
}
