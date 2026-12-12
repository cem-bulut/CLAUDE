@file:OptIn(ExperimentalMaterial3Api::class)

package com.ardindan.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.ardindan.app.data.CaseRepository
import com.ardindan.app.domain.Deadlines
import com.ardindan.app.guide.Guide
import com.ardindan.app.model.CaseFile
import kotlinx.coroutines.delay
import java.time.LocalDate

@Composable
fun TaskDetailScreen(case: CaseFile, taskId: String, onBack: () -> Unit) {
    val task = Guide.task(taskId)
    if (task == null) {
        LaunchedEffect(Unit) { onBack() }
        return
    }
    val today = remember { LocalDate.now() }
    val st = case.task(taskId)
    val deadlines = remember(case) { Deadlines.compute(case).filter { it.taskId == taskId } }

    var note by rememberSaveable(taskId) { mutableStateOf(st.note) }
    var assignee by rememberSaveable(taskId) { mutableStateOf(st.assignee) }

    // Yazdıkça kısa bir gecikmeyle kaydet.
    LaunchedEffect(note, assignee) {
        delay(400)
        val current = CaseRepository.get(case.id)?.task(taskId) ?: return@LaunchedEffect
        if (current.note != note || current.assignee != assignee) {
            CaseRepository.updateTask(case.id, taskId) { it.copy(note = note, assignee = assignee) }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(task.phase.title) },
                navigationIcon = { BackButton(onBack) },
            )
        },
        bottomBar = {
            Surface(tonalElevation = 3.dp) {
                Row(Modifier.navigationBarsPadding().padding(16.dp)) {
                    if (st.done) {
                        OutlinedButton(onClick = { CaseRepository.toggleTask(case.id, taskId) }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                            Text("Tamamlandı · geri al")
                        }
                    } else {
                        Button(onClick = { CaseRepository.toggleTask(case.id, taskId) }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                            Icon(Icons.Filled.Check, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("Tamamlandı olarak işaretle")
                        }
                    }
                }
            }
        },
    ) { pad ->
        Column(
            Modifier
                .padding(pad)
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(task.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
            Text(task.summary, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)

            deadlines.forEach { d ->
                val left = Deadlines.daysLeft(d, today)
                val tone = MaterialTheme.colorScheme.toneFor(left, st.done)
                Card(colors = CardDefaults.cardColors(containerColor = tone.container, contentColor = tone.content)) {
                    Column(Modifier.padding(16.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(d.title, style = MaterialTheme.typography.labelLarge)
                        Text(Fmt.dateWithDay(d.date), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                        Text(if (st.done) "Tamamlandı" else Fmt.countdown(left), style = MaterialTheme.typography.bodyMedium)
                        Text("${d.kind.label} · ${d.legalRef}", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }

            if (task.why != null) {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)) {
                    Row(Modifier.padding(16.dp)) {
                        Icon(Icons.Outlined.Warning, contentDescription = null, tint = MaterialTheme.colorScheme.onTertiaryContainer)
                        Spacer(Modifier.width(12.dp))
                        Text(task.why, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onTertiaryContainer)
                    }
                }
            }

            SectionTitle("Ne yapmalı?")
            Bullets(task.steps, numbered = true)

            if (task.where != null) {
                SectionTitle("Nereye başvurulur?")
                Text(task.where, style = MaterialTheme.typography.bodyMedium)
            }

            if (task.docs.isNotEmpty()) {
                SectionTitle("Gerekli belgeler")
                task.docs.mapNotNull { Guide.doc(it) }.forEach { doc ->
                    val checked = doc.id in case.readyDocs
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .toggleable(checked, role = Role.Checkbox) { CaseRepository.toggleDoc(case.id, doc.id) }
                            .padding(vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(checked = checked, onCheckedChange = null)
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text(doc.title, style = MaterialTheme.typography.bodyMedium)
                            Text(doc.hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }

            if (task.tips.isNotEmpty()) {
                SectionTitle("İpuçları")
                Bullets(task.tips)
            }

            if (task.legal != null) {
                SectionTitle("Dayanak")
                Text(task.legal, style = MaterialTheme.typography.bodyMedium)
            }

            SectionTitle("Aile içi takip")
            OutlinedTextField(
                value = assignee,
                onValueChange = { assignee = it },
                label = { Text("Bu işle kim ilgileniyor?") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Notlarım") },
                placeholder = { Text("Randevu tarihi, dosya numarası, görüşülen kişi…") },
                minLines = 3,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                modifier = Modifier.fillMaxWidth(),
            )
            if (st.done && st.doneOn != null) {
                Text("Tamamlanma tarihi: ${Fmt.date(st.doneOn)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }

            Text(
                "Bilgiler ${Guide.INFO_DATE} itibarıyla derlenmiştir. Uygulama kurumdan kuruma değişebilir; " +
                    "başvurmadan önce ilgili kurumdan teyit edin. Hukuki danışmanlık yerine geçmez.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 12.dp, bottom = 16.dp),
            )
        }
    }
}
