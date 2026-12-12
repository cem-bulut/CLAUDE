package com.ardindan.app.domain

import kotlin.math.abs

/** Kesin kesir hesabı: miras payları ondalık yuvarlamaya uğramasın. */
class Rational private constructor(val num: Long, val den: Long) : Comparable<Rational> {

    operator fun plus(o: Rational) = of(num * o.den + o.num * den, den * o.den)
    operator fun minus(o: Rational) = of(num * o.den - o.num * den, den * o.den)
    operator fun times(o: Rational) = of(num * o.num, den * o.den)
    operator fun div(o: Rational) = of(num * o.den, den * o.num)
    operator fun div(n: Int) = of(num, den * n)
    operator fun times(n: Int) = of(num * n, den)

    fun toDouble() = num.toDouble() / den
    val isZero get() = num == 0L

    override fun compareTo(other: Rational) = (num * other.den).compareTo(other.num * den)
    override fun equals(other: Any?) = other is Rational && other.num == num && other.den == den
    override fun hashCode() = 31 * num.hashCode() + den.hashCode()
    override fun toString() = if (den == 1L) "$num" else "$num/$den"

    companion object {
        val ZERO = Rational(0, 1)
        val ONE = Rational(1, 1)

        fun of(n: Long, d: Long): Rational {
            require(d != 0L) { "payda sıfır olamaz" }
            if (n == 0L) return ZERO
            val g = gcd(abs(n), abs(d))
            val sign = if (d < 0) -1 else 1
            return Rational(sign * n / g, sign * d / g)
        }

        fun of(n: Int, d: Int) = of(n.toLong(), d.toLong())

        private tailrec fun gcd(a: Long, b: Long): Long = if (b == 0L) a else gcd(b, a % b)
    }
}

/**
 * Yasal miras payı hesabı için girdiler (Türk Medeni Kanunu m. 495–499).
 * Vasiyetname, mirasçılıktan çıkarma ve mirasın reddi dikkate alınmaz.
 */
data class InheritanceInput(
    val spouse: Boolean = false,
    val livingChildren: Int = 0,
    /** Mirasbırakandan önce ölmüş her çocuk için, onun sağ çocuklarının (torunların) sayısı. */
    val predeceasedChildren: List<Int> = emptyList(),
    val motherAlive: Boolean = false,
    val fatherAlive: Boolean = false,
    val fullSiblings: Int = 0,
    val maternalHalfSiblings: Int = 0,
    val paternalHalfSiblings: Int = 0,
    /** Büyükanne/büyükbabalardan biri ya da onların çocukları (amca, hala, dayı, teyze) sağ mı. */
    val grandparentLine: Boolean = false,
) {
    val hasDescendants: Boolean
        get() = livingChildren > 0 || predeceasedChildren.any { it > 0 }
    val hasParentLine: Boolean
        get() = motherAlive || fatherAlive ||
            fullSiblings + maternalHalfSiblings + paternalHalfSiblings > 0
}

data class HeirShare(
    val label: String,
    val count: Int,
    /** Kişi başına yasal pay. */
    val share: Rational,
    /** Kişi başına saklı pay (TMK m. 506); saklı payı yoksa sıfır, hesaplanamıyorsa null. */
    val reserved: Rational?,
)

data class InheritanceResult(
    /** 1, 2, 3; 0 = yalnızca eş; 4 = Devlet. */
    val group: Int,
    val heirs: List<HeirShare>,
    val notes: List<String>,
) {
    val total: Rational get() = heirs.fold(Rational.ZERO) { acc, h -> acc + h.share * h.count }
}

object Inheritance {

    private val Q = Rational.of(1, 4)
    private val HALF = Rational.of(1, 2)
    private val THREE_Q = Rational.of(3, 4)

    fun calculate(input: InheritanceInput): InheritanceResult = when {
        input.hasDescendants -> firstGroup(input)
        input.hasParentLine -> secondGroup(input)
        input.grandparentLine -> thirdGroup(input)
        input.spouse -> InheritanceResult(
            group = 0,
            heirs = listOf(HeirShare("Sağ kalan eş", 1, Rational.ONE, THREE_Q)),
            notes = listOf("Üç zümrede de mirasçı yoksa mirasın tamamı sağ kalan eşe kalır (TMK m. 499)."),
        )
        else -> InheritanceResult(
            group = 4,
            heirs = listOf(HeirShare("Devlet (Hazine)", 1, Rational.ONE, null)),
            notes = listOf("Hiç yasal mirasçı yoksa miras Devlete kalır (TMK m. 501)."),
        )
    }

    /** 1. zümre: altsoy. Eş varsa 1/4 alır, kalan çocuklar arasında eşit bölünür; ölmüş çocuğun payı çocuklarına geçer. */
    private fun firstGroup(i: InheritanceInput): InheritanceResult {
        val heirs = mutableListOf<HeirShare>()
        val spouseShare = if (i.spouse) Q else Rational.ZERO
        if (i.spouse) heirs += HeirShare("Sağ kalan eş", 1, Q, Q)

        val branches = i.predeceasedChildren.filter { it > 0 }
        val stirpes = i.livingChildren + branches.size
        val perStirp = (Rational.ONE - spouseShare) / stirpes

        if (i.livingChildren > 0) {
            heirs += HeirShare("Çocuk", i.livingChildren, perStirp, perStirp / 2)
        }
        branches.forEachIndexed { idx, k ->
            val each = perStirp / k
            heirs += HeirShare("Torun (vefat etmiş ${idx + 1}. çocuğun çocuğu)", k, each, each / 2)
        }
        return InheritanceResult(
            group = 1,
            heirs = heirs,
            notes = listOf(
                "Altsoy (çocuklar, torunlar) varken anne-baba ve kardeşler mirasçı olmaz.",
                "Evlatlık, öz çocukla aynı şekilde mirasçıdır.",
            ),
        )
    }

    /**
     * 2. zümre: anne-baba ve onların altsoyu. Eş varsa 1/2 alır. Kalan, anne ve baba tarafına yarı yarıya ayrılır.
     * Ölmüş ebeveynin payı onun altsoyuna (öz kardeşler + o taraftan yarım kardeşler) geçer.
     * Bir tarafta hiç mirasçı yoksa o tarafın payı diğer tarafa kalır (TMK m. 496).
     */
    private fun secondGroup(i: InheritanceInput): InheritanceResult {
        val heirs = mutableListOf<HeirShare>()
        val spouseShare = if (i.spouse) HALF else Rational.ZERO
        if (i.spouse) heirs += HeirShare("Sağ kalan eş", 1, HALF, HALF)

        val rest = Rational.ONE - spouseShare
        val motherSide = i.motherAlive || i.fullSiblings + i.maternalHalfSiblings > 0
        val fatherSide = i.fatherAlive || i.fullSiblings + i.paternalHalfSiblings > 0

        val motherPart = when {
            motherSide && fatherSide -> rest / 2
            motherSide -> rest
            else -> Rational.ZERO
        }
        val fatherPart = rest - motherPart

        var mother = Rational.ZERO
        var father = Rational.ZERO
        var full = Rational.ZERO
        var maternalHalf = Rational.ZERO
        var paternalHalf = Rational.ZERO

        if (!motherPart.isZero) {
            if (i.motherAlive) {
                mother = motherPart
            } else {
                val each = motherPart / (i.fullSiblings + i.maternalHalfSiblings)
                if (i.fullSiblings > 0) full += each
                if (i.maternalHalfSiblings > 0) maternalHalf += each
            }
        }
        if (!fatherPart.isZero) {
            if (i.fatherAlive) {
                father = fatherPart
            } else {
                val each = fatherPart / (i.fullSiblings + i.paternalHalfSiblings)
                if (i.fullSiblings > 0) full += each
                if (i.paternalHalfSiblings > 0) paternalHalf += each
            }
        }

        if (!mother.isZero) heirs += HeirShare("Anne", 1, mother, mother * Q)
        if (!father.isZero) heirs += HeirShare("Baba", 1, father, father * Q)
        if (!full.isZero) heirs += HeirShare("Öz kardeş", i.fullSiblings, full, Rational.ZERO)
        if (!maternalHalf.isZero) heirs += HeirShare("Anne bir kardeş", i.maternalHalfSiblings, maternalHalf, Rational.ZERO)
        if (!paternalHalf.isZero) heirs += HeirShare("Baba bir kardeş", i.paternalHalfSiblings, paternalHalf, Rational.ZERO)

        val notes = mutableListOf(
            "Vefat etmiş bir kardeşin payı, varsa onun çocuklarına geçer; bu hesap o durumu ayrıca göstermez.",
            "Kardeşlerin saklı payı yoktur (2007'den bu yana).",
        )
        if (!i.motherAlive && motherSide && !i.fatherAlive && fatherSide) {
            notes += "Öz kardeşler hem anne hem baba tarafından pay alır; yarım kardeşler yalnızca ortak oldukları ebeveynin tarafından."
        }
        return InheritanceResult(group = 2, heirs = heirs, notes = notes)
    }

    /** 3. zümre: büyükanne/büyükbabalar. Ayrıntılı dağılım kimin sağ olduğuna göre değiştiği için grup olarak gösterilir. */
    private fun thirdGroup(i: InheritanceInput): InheritanceResult {
        val heirs = mutableListOf<HeirShare>()
        val rest = if (i.spouse) Q else Rational.ONE
        if (i.spouse) heirs += HeirShare("Sağ kalan eş", 1, THREE_Q, THREE_Q * THREE_Q)
        heirs += HeirShare("Büyükanne/büyükbabalar tarafı (toplam)", 1, rest, null)
        return InheritanceResult(
            group = 3,
            heirs = heirs,
            notes = listOf(
                "Bu pay anne ve baba tarafındaki büyükanne/büyükbabalar arasında, ölmüş olanların payı da " +
                    "onların çocuklarına (amca, hala, dayı, teyze) geçecek şekilde bölünür.",
                "Eş varken büyükanne/büyükbabaların torunları (kuzenler) mirasçı olmaz.",
                "Bu zümrede kesin paylar için bir avukata danışın.",
            ),
        )
    }

    val generalNotes = listOf(
        "Sağ kalan eşin evlilik mal rejiminden doğan katılma alacağı, miras paylaşımından önce ayrıca hesaplanır.",
        "Vasiyetname, mirasçılıktan çıkarma ya da mirasın reddi sonucu değiştirebilir.",
        "Bu hesap bilgilendirme amaçlıdır. Kesin paylar mirasçılık belgesinde (veraset ilamı) yazar.",
    )
}
