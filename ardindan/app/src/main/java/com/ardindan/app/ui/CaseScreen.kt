@file:OptIn(ExperimentalMaterial3Api::class)

package com.ardindan.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.ardindan.app.data.CaseRepository
import com.ardindan.app.domain.Deadline
import com.ardindan.app.domain.DeadlineKind
import com.ardindan.app.domain.Deadlines
import com.ardindan.app.guide.Guide
import com.ardindan.app.guide.Phase
import com.ardindan.app.guide.TaskDef
import com.ardindan.app.model.CaseFile
import java.time.LocalDate

private val TABS = listOf("Adımlar", "Süreler", "Belgeler", "Paylar")

@Composable
fun CaseScreen(
    case: CaseFile,
    onBack: () -> Unit,
    onEdit: () -> Unit,
    onOpenTask: (String) -> Unit,
) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val today = remember { LocalDate.now() }
    val context = LocalContext.current
    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(case.displayName, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "Vefat: ${Fmt.date(case.deathDate)} · ${Fmt.dayOf(case, today)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                navigationIcon = { BackButton(onBack) },
                actions = {
                    IconButton(onClick = { shareText(context, ShareText.build(case, today)) }) {
                        Icon(Icons.Outlined.Share, contentDescription = "Özeti paylaş")
                    }
                    IconButton(onClick = onEdit) { Icon(Icons.Outlined.Edit, contentDescription = "Düzenle") }
                },
            )
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            PrimaryTabRow(selectedTabIndex = tab) {
                TABS.forEachIndexed { i, t ->
                    Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t, maxLines = 1) })
                }
            }
            when (tab) {
                0 -> StepsTab(case, today, onOpenTask)
                1 -> DeadlinesTab(case, today, onOpenTask)
                2 -> DocsTab(case)
                else -> InheritanceTab()
            }
        }
    }
}

// ---------------------------------------------------------------- Adımlar

@Composable
private fun StepsTab(case: CaseFile, today: LocalDate, onOpenTask: (String) -> Unit) {
    var hideDone by rememberSaveable { mutableStateOf(false) }
    val tasks = remember(case) { Guide.tasksFor(case) }
    val deadlines = remember(case) { Deadlines.compute(case) }
    val done = tasks.count { case.task(it.id).done }
    val next = Deadlines.next(case)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item(key = "summary") {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                Column(Modifier.padding(16.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("${tasks.size} adımdan $done tamamlandı", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    LinearProgressIndicator(
                        progress = { if (tasks.isEmpty()) 0f else done.toFloat() / tasks.size },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (next != null) {
                        val left = Deadlines.daysLeft(next, today)
                        Text(
                            "Sıradaki süre: ${next.title} – ${Fmt.date(next.date)} (${Fmt.countdown(left).lowercase()})",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }
        item(key = "filter") {
            FilterChip(selected = hideDone, onClick = { hideDone = !hideDone }, label = { Text("Tamamlananları gizle") })
        }
        Phase.entries.forEach { phase ->
            val inPhase = tasks.filter { it.phase == phase }
            val visible = inPhase.filter { !(hideDone && case.task(it.id).done) }
            if (visible.isNotEmpty()) {
                item(key = "h_${phase.name}") {
                    Row(Modifier.padding(top = 12.dp, bottom = 2.dp), verticalAlignment = Alignment.Bottom) {
                        Text(phase.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "${phase.subtitle} · ${inPhase.count { case.task(it.id).done }}/${inPhase.size}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                items(visible, key = { it.id }) { t ->
                    TaskRow(
                        task = t,
                        case = case,
                        deadline = deadlines.firstOrNull { it.taskId == t.id },
                        today = today,
                        onClick = { onOpenTask(t.id) },
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TaskRow(task: TaskDef, case: CaseFile, deadline: Deadline?, today: LocalDate, onClick: () -> Unit) {
    val st = case.task(task.id)
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(vertical = 10.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = st.done, onCheckedChange = { CaseRepository.toggleTask(case.id, task.id) })
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    task.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    textDecoration = if (st.done) TextDecoration.LineThrough else null,
                    color = if (st.done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
                if (!st.done) {
                    Text(task.summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                val showImportant = task.important && !st.done && deadline == null
                if (deadline != null || st.assignee.isNotBlank() || showImportant) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (deadline != null) DeadlinePill(deadline, st.done, today)
                        if (showImportant) {
                            Pill("Önemli", Tone(MaterialTheme.colorScheme.tertiaryContainer, MaterialTheme.colorScheme.onTertiaryContainer), Icons.Outlined.Warning)
                        }
                        if (st.assignee.isNotBlank()) {
                            Pill(st.assignee, Tone(MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer), Icons.Outlined.Person)
                        }
                    }
                }
            }
            Icon(
                Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(end = 8.dp),
            )
        }
    }
}

// ---------------------------------------------------------------- Süreler

@Composable
private fun DeadlinesTab(case: CaseFile, today: LocalDate, onOpenTask: (String) -> Unit) {
    val deadlines = remember(case) { Deadlines.compute(case) }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                Row(Modifier.padding(16.dp)) {
                    Icon(Icons.Outlined.Info, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Text(
                        "Süreler, girdiğiniz tarihlere göre hesaplanır ve son günlere 30, 14, 7, 3 ve 1 gün kala " +
                            "bildirimle hatırlatılır. Son gün resmi tatile denk gelirse çoğu zaman ilk iş gününe uzar; " +
                            "yine de kritik işlemleri son güne bırakmayın.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        items(deadlines, key = { it.id }) { d ->
            DeadlineCard(d, case.task(d.taskId).done, today) { onOpenTask(d.taskId) }
        }
    }
}

@Composable
private fun DeadlineCard(d: Deadline, done: Boolean, today: LocalDate, onClick: () -> Unit) {
    val left = Deadlines.daysLeft(d, today)
    val tone = MaterialTheme.colorScheme.toneFor(left, done)
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(d.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Pill(if (done) "Tamamlandı" else Fmt.countdown(left), tone)
            }
            Text(Fmt.dateWithDay(d.date), style = MaterialTheme.typography.headlineSmall, color = tone.content.takeIf { !done && left <= 7 } ?: MaterialTheme.colorScheme.onSurface)
            Text(d.explanation, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                "${d.kind.label} · ${d.legalRef}" + if (d.kind == DeadlineKind.RECOMMENDED) " · kanunda kesin gün yok" else "",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary,
            )
        }
    }
}

// ---------------------------------------------------------------- Belgeler

@Composable
private fun DocsTab(case: CaseFile) {
    val docs = remember(case.flags, case.deathPlace) { Guide.docsFor(case) }
    val ready = docs.count { it.id in case.readyDocs }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Column(Modifier.padding(bottom = 4.dp)) {
                Text("${docs.size} belgeden $ready tanesi hazır", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(
                    "Hazır olanları işaretleyin. Asılları kaybolmasın diye fotokopilerini ve fotoğraflarını saklayın.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        items(docs, key = { it.id }) { doc ->
            val checked = doc.id in case.readyDocs
            Card(
                onClick = { CaseRepository.toggleDoc(case.id, doc.id) },
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(vertical = 8.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = checked, onCheckedChange = { CaseRepository.toggleDoc(case.id, doc.id) })
                    Column(Modifier.weight(1f).padding(end = 12.dp)) {
                        Text(doc.title, style = MaterialTheme.typography.bodyLarge, textDecoration = if (checked) TextDecoration.LineThrough else null)
                        Text(doc.hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        val used = Guide.tasksUsingDoc(case, doc.id).size
                        Text("$used adımda gerekiyor", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }
    }
}

@Composable
fun InfoIcon(modifier: Modifier = Modifier) {
    Icon(Icons.Outlined.Info, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = modifier.size(20.dp))
}
