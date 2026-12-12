package com.ardindan.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.ardindan.app.domain.Inheritance
import com.ardindan.app.domain.InheritanceInput
import com.ardindan.app.domain.InheritanceResult
import com.ardindan.app.domain.Rational

/** Yasal miras payı ön hesabı (TMK m. 495–499, saklı paylar m. 506). */
@Composable
fun InheritanceTab() {
    var spouse by rememberSaveable { mutableStateOf(true) }
    var children by rememberSaveable { mutableIntStateOf(0) }
    // Vefat etmiş çocukların torun sayıları, virgülle ayrılmış: "2,1"
    var predeceased by rememberSaveable { mutableStateOf("") }
    var mother by rememberSaveable { mutableStateOf(false) }
    var father by rememberSaveable { mutableStateOf(false) }
    var full by rememberSaveable { mutableIntStateOf(0) }
    var maternalHalf by rememberSaveable { mutableIntStateOf(0) }
    var paternalHalf by rememberSaveable { mutableIntStateOf(0) }
    var grand by rememberSaveable { mutableStateOf(false) }

    val branches = predeceased.split(",").filter { it.isNotBlank() }.map { it.toInt() }
    fun setBranches(list: List<Int>) {
        predeceased = list.joinToString(",")
    }

    val input = InheritanceInput(
        spouse = spouse,
        livingChildren = children,
        predeceasedChildren = branches,
        motherAlive = mother,
        fatherAlive = father,
        fullSiblings = full,
        maternalHalfSiblings = maternalHalf,
        paternalHalfSiblings = paternalHalf,
        grandparentLine = grand,
    )
    val result = Inheritance.calculate(input)

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            "Vefat eden kişinin yakınlarını girin; yasal miras paylarını kesirli olarak hesaplayalım. " +
                "Vasiyetname yoksa geçerlidir.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        ResultCard(result)

        SectionTitle("Eş")
        ToggleRow("Sağ kalan eşi var", "Vefat anında evli olduğu eş", spouse) { spouse = it }

        SectionTitle("1. zümre: Çocuklar ve torunlar")
        Stepper("Sağ olan çocuk sayısı", children) { children = it }
        branches.forEachIndexed { i, k ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Stepper("Vefat etmiş ${i + 1}. çocuğun sağ çocuk sayısı", k, min = 1, modifier = Modifier.weight(1f)) { v ->
                    setBranches(branches.toMutableList().also { it[i] = v })
                }
                IconButton(onClick = { setBranches(branches.toMutableList().also { it.removeAt(i) }) }) {
                    Icon(Icons.Outlined.Close, contentDescription = "Kaldır")
                }
            }
        }
        TextButton(onClick = { setBranches(branches + 1) }) {
            Icon(Icons.Filled.Add, contentDescription = null)
            Spacer(Modifier.width(6.dp))
            Text("Kendisinden önce vefat etmiş, çocuğu olan bir çocuk ekle")
        }

        if (!input.hasDescendants) {
            SectionTitle("2. zümre: Anne, baba ve kardeşler")
            ToggleRow("Annesi sağ", null, mother) { mother = it }
            ToggleRow("Babası sağ", null, father) { father = it }
            Text(
                "Kardeşler yalnızca anne ya da baba vefat etmişse onun payını alır.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Stepper("Öz kardeş", full) { full = it }
            Stepper("Anne bir (annesi ortak) kardeş", maternalHalf) { maternalHalf = it }
            Stepper("Baba bir (babası ortak) kardeş", paternalHalf) { paternalHalf = it }

            if (!input.hasParentLine) {
                SectionTitle("3. zümre: Büyükanne ve büyükbabalar")
                ToggleRow(
                    "Büyükanne/büyükbabalardan biri ya da çocukları sağ",
                    "Amca, hala, dayı, teyze dahil",
                    grand,
                ) { grand = it }
            }
        } else {
            Text(
                "Altsoy (çocuk ya da torun) olduğu için anne-baba ve kardeşler mirasçı olmaz.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        SectionTitle("Bilmeniz gerekenler")
        Bullets(result.notes + Inheritance.generalNotes)
    }
}

@Composable
private fun ResultCard(result: InheritanceResult) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
        Column(Modifier.padding(16.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val title = when (result.group) {
                1, 2, 3 -> "${result.group}. zümreye göre paylar"
                0 -> "Mirasın tamamı eşe kalır"
                else -> "Yasal mirasçı yok"
            }
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Row {
                Text("Mirasçı", style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                Text("Kişi başı pay", style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.End, modifier = Modifier.widthIn(min = 96.dp))
                Text("Saklı pay", style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.End, modifier = Modifier.widthIn(min = 80.dp))
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.2f))
            result.heirs.forEach { h ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (h.count > 1) "${h.label} (${h.count} kişi)" else h.label,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Column(horizontalAlignment = Alignment.End, modifier = Modifier.widthIn(min = 96.dp)) {
                        Text(h.share.toString(), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                        Text(Fmt.percent(h.share), style = MaterialTheme.typography.labelSmall)
                    }
                    Text(
                        reservedLabel(h.reserved),
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.End,
                        modifier = Modifier.widthIn(min = 80.dp),
                    )
                }
            }
        }
    }
}

private fun reservedLabel(r: Rational?): String = when {
    r == null -> "–"
    r.isZero -> "yok"
    else -> r.toString()
}

@Composable
private fun Stepper(label: String, value: Int, min: Int = 0, modifier: Modifier = Modifier, onChange: (Int) -> Unit) {
    Row(modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        FilledTonalIconButton(onClick = { if (value > min) onChange(value - 1) }, enabled = value > min) {
            Text("−", style = MaterialTheme.typography.titleMedium)
        }
        Text(
            "$value",
            style = MaterialTheme.typography.titleMedium,
            textAlign = TextAlign.Center,
            modifier = Modifier.width(36.dp),
        )
        FilledTonalIconButton(onClick = { if (value < 20) onChange(value + 1) }, enabled = value < 20) {
            Text("+", style = MaterialTheme.typography.titleMedium)
        }
    }
}
