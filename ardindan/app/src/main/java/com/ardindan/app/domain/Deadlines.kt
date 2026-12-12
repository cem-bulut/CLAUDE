package com.ardindan.app.domain

import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.DeathPlace
import com.ardindan.app.model.HeirsLocation
import java.time.LocalDate
import java.time.temporal.ChronoUnit

enum class DeadlineKind(val label: String) {
    /** Kanunda yazan, kaçırılınca hak kaybı ya da ceza doğurabilen süre. */
    LEGAL("Yasal süre"),
    /** Kanunda kesin bir son gün yok, ancak gecikme hak ya da para kaybına yol açabilir. */
    RECOMMENDED("Önerilen süre"),
}

data class Deadline(
    val id: String,
    val title: String,
    val date: LocalDate,
    val taskId: String,
    val kind: DeadlineKind,
    val legalRef: String,
    val explanation: String,
)

object Deadlines {

    /**
     * Veraset ve intikal vergisi beyannamesinin verilme süresi (ay), 7338 s. Kanun m. 9:
     * - Ölüm Türkiye'de, mirasçı Türkiye'de: 4 ay; mirasçı yurt dışında: 6 ay.
     * - Ölüm yurt dışında: mirasçı Türkiye'de 6 ay; ölümün olduğu ülkede 4 ay; başka bir yabancı ülkede 8 ay.
     */
    fun inheritanceTaxMonths(place: DeathPlace, heirs: HeirsLocation): Int =
        if (place != DeathPlace.ABROAD) {
            if (heirs == HeirsLocation.TURKEY) 4 else 6
        } else {
            when (heirs) {
                HeirsLocation.TURKEY -> 6
                HeirsLocation.DEATH_COUNTRY -> 4
                HeirsLocation.OTHER_COUNTRY -> 8
            }
        }

    fun compute(c: CaseFile): List<Deadline> {
        val list = mutableListOf<Deadline>()

        if (c.has(CaseFlag.DEBT_RISK)) {
            list += Deadline(
                id = "resmi_defter",
                title = "Resmi defter tutulması talebi",
                date = c.learnedDate.plusMonths(1),
                taskId = "resmi_defter",
                kind = DeadlineKind.LEGAL,
                legalRef = "TMK m. 619",
                explanation = "Borç durumu belirsizse sulh hukuk mahkemesinden terekenin resmi " +
                    "dökümünün çıkarılmasını isteyebilirsiniz. Talep, ret süresinin başladığı " +
                    "tarihten itibaren 1 ay içinde yapılır.",
            )
        }

        list += Deadline(
            id = "miras_ret",
            title = "Mirası reddetmek için son gün",
            date = c.learnedDate.plusMonths(3),
            taskId = "miras_ret",
            kind = DeadlineKind.LEGAL,
            legalRef = "TMK m. 606",
            explanation = "Yasal mirasçılar için 3 aylık süre, ölümü öğrendiğiniz tarihten işler. " +
                "Bu süre içinde reddetmezseniz miras, borçlarıyla birlikte kabul edilmiş sayılır.",
        )

        val months = inheritanceTaxMonths(c.deathPlace, c.heirsLocation)
        list += Deadline(
            id = "veraset_vergi",
            title = "Veraset ve intikal vergisi beyannamesi",
            date = c.deathDate.plusMonths(months.toLong()),
            taskId = "veraset_vergi",
            kind = DeadlineKind.LEGAL,
            legalRef = "7338 s. VİVK m. 9",
            explanation = "Vefat yeri ve mirasçıların bulunduğu yere göre süre $months aydır " +
                "ve vefat tarihinden itibaren işler. Mirasçılar farklı ülkelerdeyse her biri için " +
                "süre ayrı işler; en kısa olanı esas alın.",
        )

        if (c.has(CaseFlag.INSURED)) {
            list += Deadline(
                id = "sgk_olum_ayligi",
                title = "SGK ölüm aylığı başvurusu",
                date = c.deathDate.plusDays(30),
                taskId = "sgk_olum_ayligi",
                kind = DeadlineKind.RECOMMENDED,
                legalRef = "5510 s. Kanun",
                explanation = "Ölüm aylığı kendiliğinden bağlanmaz. Kanunda bu tarih yazmaz, " +
                    "ama başvuruyu geciktirmek ödemelerin gecikmesine yol açabilir.",
            )
            list += Deadline(
                id = "cenaze_odenegi",
                title = "SGK cenaze ödeneği için son gün",
                date = c.deathDate.plusYears(5),
                taskId = "cenaze_odenegi",
                kind = DeadlineKind.LEGAL,
                legalRef = "5510 s. Kanun (5 yıl)",
                explanation = "Cenaze ödeneği, vefat tarihinden itibaren 5 yıl içinde istenmezse hak düşer.",
            )
        }

        return list.sortedBy { it.date }
    }

    fun daysLeft(d: Deadline, today: LocalDate): Long = ChronoUnit.DAYS.between(today, d.date)

    /** Henüz tamamlanmamış en yakın süre (süresi geçmiş olanlar dahil). */
    fun next(c: CaseFile): Deadline? =
        compute(c).filter { !c.task(it.taskId).done }.minByOrNull { it.date }
}
