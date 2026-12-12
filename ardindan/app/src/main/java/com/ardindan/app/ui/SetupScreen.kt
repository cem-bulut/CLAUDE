@file:OptIn(ExperimentalMaterial3Api::class)

package com.ardindan.app.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DateRange
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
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
import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.DeathPlace
import com.ardindan.app.model.HeirsLocation
import java.time.LocalDate

private const val DAY_MS = 86_400_000L

@Composable
fun SetupScreen(
    existing: CaseFile?,
    onBack: () -> Unit,
    onSaved: (String) -> Unit,
    onDeleted: () -> Unit,
) {
    var name by rememberSaveable { mutableStateOf(existing?.name.orEmpty()) }
    var deathEpoch by rememberSaveable { mutableStateOf(existing?.deathDate?.toEpochDay()) }
    var learnedLater by rememberSaveable { mutableStateOf(existing != null && existing.learnedDate != existing.deathDate) }
    var learnedEpoch by rememberSaveable { mutableStateOf(existing?.learnedDate?.toEpochDay()) }
    var place by rememberSaveable { mutableStateOf(existing?.deathPlace ?: DeathPlace.HOSPITAL) }
    var heirs by rememberSaveable { mutableStateOf(existing?.heirsLocation ?: HeirsLocation.TURKEY) }
    var flags by rememberSaveable { mutableStateOf(existing?.flags?.map { it.name }?.toSet() ?: emptySet()) }
    var confirmDelete by remember { mutableStateOf(false) }

    val notifPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }

    val deathDate = deathEpoch?.let { LocalDate.ofEpochDay(it) }
    val learnedDate = if (learnedLater) learnedEpoch?.let { LocalDate.ofEpochDay(it) } else deathDate
    val canSave = deathDate != null && learnedDate != null && !learnedDate.isBefore(deathDate)

    fun save() {
        val d = deathDate ?: return
        val l = learnedDate ?: return
        val c = (existing ?: CaseFile(id = CaseRepository.newId(), name = "", deathDate = d)).copy(
            name = name.trim(),
            deathDate = d,
            learnedDate = l,
            deathPlace = place,
            heirsLocation = if (place != DeathPlace.ABROAD && heirs == HeirsLocation.DEATH_COUNTRY) HeirsLocation.TURKEY else heirs,
            flags = flags.mapNotNull { f -> CaseFlag.entries.firstOrNull { it.name == f } }.toSet(),
        )
        CaseRepository.upsert(c)
        if (existing == null && Build.VERSION.SDK_INT >= 33) {
            notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        onSaved(c.id)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(if (existing == null) "Yeni dosya" else "Dosyayı düzenle") },
                navigationIcon = { BackButton(onBack) },
                actions = {
                    if (existing != null) {
                        IconButton(onClick = { confirmDelete = true }) {
                            Icon(Icons.Outlined.Delete, contentDescription = "Dosyayı sil")
                        }
                    }
                },
            )
        },
    ) { pad ->
        Column(
            Modifier
                .padding(pad)
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "Birkaç soruyla size özel adımları ve yasal süreleri çıkaralım. Bilgileri daha sonra değiştirebilirsiniz.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Vefat eden yakınınızın adı (isteğe bağlı)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                modifier = Modifier.fillMaxWidth(),
            )

            DateField("Vefat tarihi", deathDate, onChange = { deathEpoch = it.toEpochDay() })

            ToggleRow(
                title = "Vefatı daha sonra öğrendim",
                subtitle = "Mirası ret süresi, ölümü öğrendiğiniz tarihten işler.",
                checked = learnedLater,
                onChange = { learnedLater = it },
            )
            if (learnedLater) {
                DateField("Vefatı öğrendiğiniz tarih", learnedDate, min = deathDate, onChange = { learnedEpoch = it.toEpochDay() })
            }

            SectionTitle("Vefat nerede gerçekleşti?")
            DeathPlace.entries.forEach { p ->
                RadioRow(p.label, selected = place == p) { place = p }
            }

            SectionTitle("Mirasçılar (beyannameyi verecek olanlar) nerede yaşıyor?")
            val heirOptions = if (place == DeathPlace.ABROAD) HeirsLocation.entries
            else listOf(HeirsLocation.TURKEY, HeirsLocation.OTHER_COUNTRY)
            heirOptions.forEach { h ->
                val label = if (place != DeathPlace.ABROAD && h == HeirsLocation.OTHER_COUNTRY) "Yurt dışında" else h.label
                val selected = heirs == h || (place != DeathPlace.ABROAD && h == HeirsLocation.TURKEY && heirs == HeirsLocation.DEATH_COUNTRY)
                RadioRow(label, selected = selected) { heirs = h }
            }
            val months = Deadlines.inheritanceTaxMonths(
                place,
                if (place != DeathPlace.ABROAD && heirs == HeirsLocation.DEATH_COUNTRY) HeirsLocation.TURKEY else heirs,
            )
            Text(
                "Veraset vergisi beyan süresi: $months ay",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary,
            )

            SectionTitle("Vefat edenle ilgili durumlar")
            Text(
                "Size uyanları işaretleyin; ilgili adımlar listeye eklenir.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            CaseFlag.entries.forEach { f ->
                CheckRow(f.label, f.hint, checked = f.name in flags) {
                    flags = if (f.name in flags) flags - f.name else flags + f.name
                }
            }

            Spacer(Modifier.height(8.dp))
            Button(onClick = { save() }, enabled = canSave, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                Text(if (existing == null) "Dosyayı oluştur" else "Kaydet")
            }
            if (!canSave) {
                Text(
                    if (deathDate == null) "Devam etmek için vefat tarihini seçin." else "Öğrenme tarihi vefat tarihinden önce olamaz.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
            Spacer(Modifier.height(24.dp))
        }
    }

    if (confirmDelete && existing != null) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Dosya silinsin mi?") },
            text = { Text("Bu dosyadaki notlar, işaretlemeler ve hatırlatmalar kalıcı olarak silinecek.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = false
                    CaseRepository.delete(existing.id)
                    onDeleted()
                }) { Text("Sil", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Vazgeç") } },
        )
    }
}

@Composable
private fun DateField(label: String, value: LocalDate?, min: LocalDate? = null, onChange: (LocalDate) -> Unit) {
    var open by remember { mutableStateOf(false) }
    OutlinedCard(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.DateRange, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(12.dp))
            Column {
                Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    value?.let { Fmt.dateWithDay(it) } ?: "Tarih seçin",
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = if (value != null) FontWeight.Medium else FontWeight.Normal,
                )
            }
        }
    }
    if (open) {
        val today = LocalDate.now()
        val state = rememberDatePickerState(
            initialSelectedDateMillis = (value ?: today).toEpochDay() * DAY_MS,
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean {
                    val d = LocalDate.ofEpochDay(Math.floorDiv(utcTimeMillis, DAY_MS))
                    return !d.isAfter(today) && (min == null || !d.isBefore(min))
                }

                override fun isSelectableYear(year: Int) = year <= today.year
            },
        )
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { onChange(LocalDate.ofEpochDay(Math.floorDiv(it, DAY_MS))) }
                    open = false
                }) { Text("Tamam") }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Vazgeç") } },
        ) {
            DatePicker(state = state)
        }
    }
}

@Composable
private fun RadioRow(label: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .selectable(selected = selected, onClick = onClick, role = Role.RadioButton)
            .padding(vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null)
        Spacer(Modifier.width(12.dp))
        Text(label, style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun CheckRow(label: String, hint: String, checked: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = checked, onValueChange = { onClick() }, role = Role.Checkbox)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = checked, onCheckedChange = null)
        Spacer(Modifier.width(12.dp))
        Column {
            Text(label, style = MaterialTheme.typography.bodyLarge)
            Text(hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun ToggleRow(title: String, subtitle: String?, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = checked, onValueChange = onChange, role = Role.Switch)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            if (subtitle != null) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Spacer(Modifier.width(12.dp))
        Switch(checked = checked, onCheckedChange = null)
    }
}
