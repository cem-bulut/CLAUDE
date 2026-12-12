package com.ardindan.app.ui

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ardindan.app.domain.Deadline
import com.ardindan.app.domain.Deadlines
import com.ardindan.app.domain.Rational
import com.ardindan.app.model.CaseFile
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

object Fmt {
    private val tr: Locale = Locale.forLanguageTag("tr-TR")
    private val long = DateTimeFormatter.ofPattern("d MMMM yyyy", tr)
    private val longDay = DateTimeFormatter.ofPattern("d MMMM yyyy, EEEE", tr)

    fun date(d: LocalDate): String = d.format(long)
    fun dateWithDay(d: LocalDate): String = d.format(longDay)

    fun countdown(days: Long): String = when {
        days > 1 -> "$days gün kaldı"
        days == 1L -> "Yarın son gün"
        days == 0L -> "Bugün son gün"
        else -> "Süre ${-days} gün önce doldu"
    }

    fun dayOf(c: CaseFile, today: LocalDate): String {
        val n = ChronoUnit.DAYS.between(c.deathDate, today) + 1
        return if (n >= 1) "$n. gün" else ""
    }

    fun percent(r: Rational): String {
        val v = r.toDouble() * 100
        return if (v == Math.floor(v)) "%" + v.toLong() else "%" + String.format(tr, "%.2f", v)
    }
}

/** Kalan güne göre vurgu rengi (kapsayıcı + içerik). */
data class Tone(val container: Color, val content: Color)

fun ColorScheme.toneFor(daysLeft: Long, done: Boolean): Tone = when {
    done -> Tone(secondaryContainer, onSecondaryContainer)
    daysLeft <= 7 -> Tone(errorContainer, onErrorContainer)
    daysLeft <= 30 -> Tone(tertiaryContainer, onTertiaryContainer)
    else -> Tone(primaryContainer, onPrimaryContainer)
}

@Composable
fun BackButton(onBack: () -> Unit) {
    IconButton(onClick = onBack) {
        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Geri")
    }
}

@Composable
fun Pill(text: String, tone: Tone, icon: ImageVector? = null, modifier: Modifier = Modifier) {
    Surface(color = tone.container, contentColor = tone.content, shape = RoundedCornerShape(50), modifier = modifier) {
        Row(
            Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (icon != null) {
                Icon(icon, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
            }
            Text(text, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
fun DeadlinePill(d: Deadline, done: Boolean, today: LocalDate, showTitle: Boolean = false) {
    val left = Deadlines.daysLeft(d, today)
    val tone = MaterialTheme.colorScheme.toneFor(left, done)
    val label = if (done) "Tamamlandı" else Fmt.countdown(left)
    Pill(if (showTitle) "${d.title}: $label" else label, tone)
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.primary,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier.padding(top = 8.dp, bottom = 4.dp),
    )
}

@Composable
fun Bullets(items: List<String>, numbered: Boolean = false) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items.forEachIndexed { i, s ->
            Row(Modifier.fillMaxWidth()) {
                Text(
                    if (numbered) "${i + 1}." else "•",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.width(24.dp),
                )
                Text(s, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

fun shareText(context: Context, text: String) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
    }
    context.startActivity(Intent.createChooser(send, "Özeti paylaş"))
}
