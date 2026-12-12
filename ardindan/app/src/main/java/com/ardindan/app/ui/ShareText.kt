package com.ardindan.app.ui

import com.ardindan.app.domain.Deadlines
import com.ardindan.app.guide.Guide
import com.ardindan.app.guide.Phase
import com.ardindan.app.model.CaseFile
import java.time.LocalDate

/** Aileyle (ör. mesajlaşma uygulamasında) paylaşılacak düz metin özet. */
object ShareText {

    fun build(c: CaseFile, today: LocalDate): String = buildString {
        appendLine("${c.displayName} – vefat sonrası işlemler")
        appendLine("Vefat tarihi: ${Fmt.date(c.deathDate)}")
        appendLine()

        val deadlines = Deadlines.compute(c)
        if (deadlines.isNotEmpty()) {
            appendLine("ÖNEMLİ SÜRELER")
            deadlines.forEach { d ->
                val done = c.task(d.taskId).done
                val status = if (done) "tamamlandı" else Fmt.countdown(Deadlines.daysLeft(d, today))
                appendLine("• ${d.title}: ${Fmt.date(d.date)} ($status)")
            }
            appendLine()
        }

        val tasks = Guide.tasksFor(c)
        val open = tasks.filter { !c.task(it.id).done }
        if (open.isNotEmpty()) {
            appendLine("YAPILACAKLAR")
            Phase.entries.forEach { phase ->
                val list = open.filter { it.phase == phase }
                if (list.isEmpty()) return@forEach
                appendLine("${phase.title}:")
                list.forEach { t ->
                    val who = c.task(t.id).assignee.takeIf { it.isNotBlank() }?.let { " → $it" }.orEmpty()
                    appendLine("☐ ${t.title}$who")
                }
            }
            appendLine()
        }

        val done = tasks.filter { c.task(it.id).done }
        if (done.isNotEmpty()) {
            appendLine("TAMAMLANANLAR (${done.size})")
            done.forEach { appendLine("☑ ${it.title}") }
            appendLine()
        }

        append("Ardından uygulamasıyla hazırlandı. Bilgilendirme amaçlıdır, hukuki danışmanlık değildir.")
    }
}
