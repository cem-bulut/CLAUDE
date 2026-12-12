package com.ardindan.app.model

import java.time.LocalDate

/** Vefatın gerçekleştiği yer. Hangi ilk adımların gösterileceğini ve vergi süresini etkiler. */
enum class DeathPlace(val label: String) {
    HOSPITAL("Hastanede"),
    HOME("Evde ya da hastane dışında"),
    ABROAD("Yurt dışında"),
}

/** Beyannameyi verecek mirasçıların bulunduğu yer (Veraset ve İntikal Vergisi Kanunu m. 9). */
enum class HeirsLocation(val label: String) {
    TURKEY("Türkiye'de"),
    DEATH_COUNTRY("Vefatın gerçekleştiği ülkede"),
    OTHER_COUNTRY("Başka bir yabancı ülkede"),
}

/** Vefat edenin durumuna göre listeye eklenen ya da öne çıkarılan adımlar. */
enum class CaseFlag(val label: String, val hint: String) {
    INSURED(
        "Emekliydi ya da SGK'lı çalışıyordu",
        "Ölüm aylığı, cenaze ödeneği ve maaş adımlarını ekler",
    ),
    PROPERTY("Ev, arsa gibi taşınmazı var", "Tapu intikali adımını ekler"),
    VEHICLE("Adına kayıtlı araç var", "Araç devri adımını ekler"),
    DEBT_RISK(
        "Borcu var ya da borç durumu belirsiz",
        "Resmi defter süresini ekler, mirası ret kararını öne çıkarır",
    ),
    BUSINESS(
        "Esnaf, serbest meslek sahibi ya da şirket ortağıydı",
        "İşletme ve vergi mükellefiyeti adımını ekler",
    ),
    TENANT("Kirada oturuyordu", "Kira sözleşmesi adımını ekler"),
    MINOR_HEIRS("Mirasçılar arasında 18 yaşından küçük biri var", "Yasal temsil uyarısını ekler"),
}

data class TaskState(
    val done: Boolean = false,
    val doneOn: LocalDate? = null,
    val note: String = "",
    val assignee: String = "",
)

/** Bir vefat için tutulan dosya. Tüm veriler yalnızca cihazda saklanır. */
data class CaseFile(
    val id: String,
    val name: String,
    val deathDate: LocalDate,
    /** Yasal mirasçılar için ret süresi ölümün öğrenildiği tarihten işler (TMK m. 606). */
    val learnedDate: LocalDate = deathDate,
    val deathPlace: DeathPlace = DeathPlace.HOSPITAL,
    val heirsLocation: HeirsLocation = HeirsLocation.TURKEY,
    val flags: Set<CaseFlag> = emptySet(),
    val tasks: Map<String, TaskState> = emptyMap(),
    val readyDocs: Set<String> = emptySet(),
    val createdAt: Long = System.currentTimeMillis(),
) {
    fun has(flag: CaseFlag) = flag in flags
    fun task(id: String) = tasks[id] ?: TaskState()
    val displayName: String get() = name.ifBlank { "İsimsiz dosya" }
}
