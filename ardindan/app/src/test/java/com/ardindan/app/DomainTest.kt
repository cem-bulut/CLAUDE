package com.ardindan.app

import com.ardindan.app.domain.Deadlines
import com.ardindan.app.domain.Inheritance
import com.ardindan.app.domain.InheritanceInput
import com.ardindan.app.domain.Rational
import com.ardindan.app.guide.Guide
import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.DeathPlace
import com.ardindan.app.model.HeirsLocation
import com.ardindan.app.notify.Reminders
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class DeadlinesTest {

    private fun case(
        death: String,
        learned: String = death,
        place: DeathPlace = DeathPlace.HOSPITAL,
        heirs: HeirsLocation = HeirsLocation.TURKEY,
        flags: Set<CaseFlag> = emptySet(),
    ) = CaseFile(
        id = "t",
        name = "Test",
        deathDate = LocalDate.parse(death),
        learnedDate = LocalDate.parse(learned),
        deathPlace = place,
        heirsLocation = heirs,
        flags = flags,
    )

    private fun date(c: CaseFile, id: String) = Deadlines.compute(c).first { it.id == id }.date

    @Test
    fun inheritanceTaxMonths_followVivkArticle9() {
        assertEquals(4, Deadlines.inheritanceTaxMonths(DeathPlace.HOSPITAL, HeirsLocation.TURKEY))
        assertEquals(4, Deadlines.inheritanceTaxMonths(DeathPlace.HOME, HeirsLocation.TURKEY))
        assertEquals(6, Deadlines.inheritanceTaxMonths(DeathPlace.HOME, HeirsLocation.OTHER_COUNTRY))
        assertEquals(6, Deadlines.inheritanceTaxMonths(DeathPlace.ABROAD, HeirsLocation.TURKEY))
        assertEquals(4, Deadlines.inheritanceTaxMonths(DeathPlace.ABROAD, HeirsLocation.DEATH_COUNTRY))
        assertEquals(8, Deadlines.inheritanceTaxMonths(DeathPlace.ABROAD, HeirsLocation.OTHER_COUNTRY))
    }

    @Test
    fun deadlines_turkey() {
        val c = case("2026-01-10")
        assertEquals(LocalDate.parse("2026-04-10"), date(c, "miras_ret"))
        assertEquals(LocalDate.parse("2026-05-10"), date(c, "veraset_vergi"))
    }

    @Test
    fun deadlines_heirsAbroad_sixMonths() {
        // GİB örneği: 10 Ocak'taki vefatta yurt dışındaki mirasçı için süre 10 Temmuz'da biter.
        val c = case("2026-01-10", heirs = HeirsLocation.OTHER_COUNTRY)
        assertEquals(LocalDate.parse("2026-07-10"), date(c, "veraset_vergi"))
    }

    @Test
    fun rejectionPeriod_startsFromLearnedDate() {
        val c = case("2026-01-10", learned = "2026-02-20")
        assertEquals(LocalDate.parse("2026-05-20"), date(c, "miras_ret"))
        // Vergi süresi ise vefat tarihinden işler.
        assertEquals(LocalDate.parse("2026-05-10"), date(c, "veraset_vergi"))
    }

    @Test
    fun monthEnd_isClampedToLastDayOfMonth() {
        val c = case("2026-11-30")
        assertEquals(LocalDate.parse("2027-02-28"), date(c, "miras_ret"))
    }

    @Test
    fun optionalDeadlines_dependOnFlags() {
        val plain = Deadlines.compute(case("2026-01-10")).map { it.id }
        assertFalse("resmi_defter" in plain)
        assertFalse("cenaze_odenegi" in plain)

        val c = case("2026-01-10", flags = setOf(CaseFlag.DEBT_RISK, CaseFlag.INSURED))
        assertEquals(LocalDate.parse("2026-02-10"), date(c, "resmi_defter"))
        assertEquals(LocalDate.parse("2031-01-10"), date(c, "cenaze_odenegi"))
        assertEquals(LocalDate.parse("2026-02-09"), date(c, "sgk_olum_ayligi"))
    }

    @Test
    fun everyDeadline_pointsToAnExistingTask() {
        val c = case("2026-01-10", place = DeathPlace.ABROAD, flags = CaseFlag.entries.toSet())
        val taskIds = Guide.tasksFor(c).map { it.id }.toSet()
        Deadlines.compute(c).forEach { assertTrue(it.taskId, it.taskId in taskIds) }
    }

    @Test
    fun everyTaskDoc_isDefined() {
        Guide.tasks.forEach { t -> t.docs.forEach { assertTrue("${t.id}/$it", Guide.doc(it) != null) } }
        assertEquals(Guide.tasks.size, Guide.tasks.map { it.id }.toSet().size)
    }

    @Test
    fun reminderBuckets() {
        assertNull(Reminders.bucketFor(45))
        assertEquals(30, Reminders.bucketFor(30))
        assertEquals(30, Reminders.bucketFor(20))
        assertEquals(14, Reminders.bucketFor(10))
        assertEquals(7, Reminders.bucketFor(7))
        assertEquals(3, Reminders.bucketFor(2))
        assertEquals(1, Reminders.bucketFor(1))
        assertEquals(0, Reminders.bucketFor(0))
        assertEquals(-1, Reminders.bucketFor(-2))
        assertNull(Reminders.bucketFor(-10))
    }
}

class InheritanceTest {

    private fun r(n: Int, d: Int) = Rational.of(n, d)

    private fun shares(input: InheritanceInput) =
        Inheritance.calculate(input).also { assertEquals(Rational.ONE, it.total) }
            .heirs.associate { it.label to it.share }

    @Test
    fun rational_arithmetic() {
        assertEquals(r(1, 2), r(1, 4) + r(1, 4))
        assertEquals(r(3, 8), r(3, 4) / 2)
        assertEquals("3/16", (r(3, 8) / 2).toString())
        assertEquals("1", Rational.ONE.toString())
    }

    @Test
    fun spouseAndTwoChildren() {
        val s = shares(InheritanceInput(spouse = true, livingChildren = 2))
        assertEquals(r(1, 4), s["Sağ kalan eş"])
        assertEquals(r(3, 8), s["Çocuk"])
    }

    @Test
    fun threeChildrenNoSpouse() {
        val s = shares(InheritanceInput(livingChildren = 3))
        assertEquals(r(1, 3), s["Çocuk"])
    }

    @Test
    fun grandchildrenRepresentPredeceasedChild() {
        val res = Inheritance.calculate(InheritanceInput(spouse = true, livingChildren = 1, predeceasedChildren = listOf(2)))
        assertEquals(Rational.ONE, res.total)
        assertEquals(r(3, 8), res.heirs.first { it.label == "Çocuk" }.share)
        val grand = res.heirs.first { it.label.startsWith("Torun") }
        assertEquals(2, grand.count)
        assertEquals(r(3, 16), grand.share)
        assertEquals(r(3, 32), grand.reserved) // altsoyun saklı payı yasal payın yarısı
    }

    @Test
    fun predeceasedChildWithoutDescendants_isIgnored() {
        val s = shares(InheritanceInput(livingChildren = 2, predeceasedChildren = listOf(0)))
        assertEquals(r(1, 2), s["Çocuk"])
    }

    @Test
    fun spouseMotherAndFullSiblings() {
        // Eş 1/2; annenin payı 1/4; ölmüş babanın 1/4'ü iki öz kardeşe.
        val s = shares(InheritanceInput(spouse = true, motherAlive = true, fullSiblings = 2))
        assertEquals(r(1, 2), s["Sağ kalan eş"])
        assertEquals(r(1, 4), s["Anne"])
        assertEquals(r(1, 8), s["Öz kardeş"])
    }

    @Test
    fun fullAndHalfSiblings_bothParentsDead() {
        // Anne tarafı 1/2: öz kardeş ve anne bir kardeş arasında; baba tarafı 1/2: yalnızca öz kardeşe.
        val s = shares(InheritanceInput(fullSiblings = 1, maternalHalfSiblings = 1))
        assertEquals(r(3, 4), s["Öz kardeş"])
        assertEquals(r(1, 4), s["Anne bir kardeş"])
    }

    @Test
    fun emptySide_goesToOtherSide() {
        // Baba ölmüş ve baba tarafında kimse yok: eşten kalan yarının tamamı anneye.
        val s = shares(InheritanceInput(spouse = true, motherAlive = true))
        assertEquals(r(1, 2), s["Anne"])
        assertEquals(r(1, 2), s["Sağ kalan eş"])
    }

    @Test
    fun parentReservedShare_isQuarter() {
        val res = Inheritance.calculate(InheritanceInput(motherAlive = true, fatherAlive = true))
        val mother = res.heirs.first { it.label == "Anne" }
        assertEquals(r(1, 2), mother.share)
        assertEquals(r(1, 8), mother.reserved)
    }

    @Test
    fun thirdGroup_withSpouse() {
        val res = Inheritance.calculate(InheritanceInput(spouse = true, grandparentLine = true))
        assertEquals(3, res.group)
        assertEquals(Rational.ONE, res.total)
        assertEquals(r(3, 4), res.heirs.first { it.label == "Sağ kalan eş" }.share)
        assertEquals(r(9, 16), res.heirs.first { it.label == "Sağ kalan eş" }.reserved)
    }

    @Test
    fun onlySpouse_orState() {
        assertEquals(Rational.ONE, shares(InheritanceInput(spouse = true))["Sağ kalan eş"])
        assertEquals(4, Inheritance.calculate(InheritanceInput()).group)
    }
}
