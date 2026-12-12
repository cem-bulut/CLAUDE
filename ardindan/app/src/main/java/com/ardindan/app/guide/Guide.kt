package com.ardindan.app.guide

import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.DeathPlace

enum class Phase(val title: String, val subtitle: String) {
    FIRST_DAYS("İlk 48 saat", "Acil işler"),
    FIRST_WEEK("İlk hafta", "Bildirimler ve araştırma"),
    FIRST_MONTH("İlk ay", "Belgeler ve başvurular"),
    THREE_MONTHS("İlk 3 ay", "Mirası kabul ya da ret kararı"),
    FOUR_MONTHS("4 ay içinde", "Veraset ve intikal vergisi"),
    LATER("Sonrası", "Devir ve paylaşım"),
}

data class DocDef(val id: String, val title: String, val hint: String)

data class TaskDef(
    val id: String,
    val phase: Phase,
    val title: String,
    val summary: String,
    val why: String? = null,
    val steps: List<String>,
    val where: String? = null,
    val docs: List<String> = emptyList(),
    val tips: List<String> = emptyList(),
    val legal: String? = null,
    val important: Boolean = false,
    val appliesTo: (CaseFile) -> Boolean = { true },
)

/**
 * Türkiye'de vefat sonrası resmi işlemler rehberi.
 * Kaynaklar: Türk Medeni Kanunu, 7338 s. Veraset ve İntikal Vergisi Kanunu, 5510 s. Kanun,
 * Türk Borçlar Kanunu ve kurumların duyuruları. Bilgiler Aralık 2026 itibarıyla derlenmiştir.
 */
object Guide {

    const val INFO_DATE = "Aralık 2026"

    val docs: List<DocDef> = listOf(
        DocDef("olum_belgesi", "Ölüm belgesi (ölüm raporu)", "Hastane ya da görevli hekim düzenler"),
        DocDef("defin_ruhsati", "Defin izni / defin ruhsatı", "Hastane ya da belediye cenaze hizmetleri"),
        DocDef("muris_kimlik", "Vefat edenin kimlik kartı ya da pasaportu", "Fotokopisi de işe yarar"),
        DocDef("kimlik", "Mirasçıların kimlik kartları", "Başvuruda bulunacak herkes için"),
        DocDef("nufus_kayit", "Vukuatlı nüfus kayıt örneği", "e-Devlet'ten alınabilir"),
        DocDef("veraset", "Mirasçılık belgesi (veraset ilamı)", "Noter ya da sulh hukuk mahkemesi; birkaç onaylı suret"),
        DocDef("iliksiz", "Vergi dairesi ilişik kesme yazısı", "Veraset vergisi beyanından sonra vergi dairesinden"),
        DocDef("iban", "Mirasçıların IBAN bilgileri", "Ödemelerin yatırılacağı hesaplar"),
        DocDef("vekalet", "Vekâletname", "İşlemleri tek mirasçı yürütecekse, noterden"),
        DocDef("banka_bakiye", "Banka hesap ve bakiye yazıları", "Vefat tarihi itibarıyla, bankalardan"),
        DocDef("borc_belgeleri", "Borç belgeleri ve Risk Merkezi raporu", "Kredi sözleşmeleri, kart ekstreleri, icra yazıları"),
        DocDef("masraf_belgeleri", "Cenaze masraflarının fatura ve makbuzları", "Ödeneği ve hesaplaşmayı kolaylaştırır"),
        DocDef("sigorta_policeleri", "Hayat, ferdi kaza sigortası ve BES sözleşmeleri", "Banka ve sigorta şirketlerinden"),
        DocDef("abonelik", "Elektrik, su, doğalgaz ve telefon abone bilgileri", "Fatura üzerindeki abone/tesisat numaraları"),
        DocDef("vasiyetname", "Vasiyetname (varsa)", "Elle yazılmışsa açmadan mahkemeye teslim edin"),
        DocDef("kira_sozlesmesi", "Kira sözleşmesi", "Vefat eden kiracıysa"),
        DocDef("tapu", "Tapu senedi ya da tapu kayıt bilgileri", "e-Devlet ya da tapu müdürlüğü"),
        DocDef("dask", "Geçerli DASK poliçesi", "Konutların tapu işlemlerinde istenir"),
        DocDef("ruhsat", "Araç tescil belgesi (ruhsat)", "Adına araç kayıtlıysa"),
        DocDef("trafik_sigorta", "Trafik sigortası poliçesi", "Araç devrinde istenir"),
    )

    val tasks: List<TaskDef> = listOf(
        // ---------------- İLK 48 SAAT ----------------
        TaskDef(
            id = "olum_belgesi",
            phase = Phase.FIRST_DAYS,
            title = "Ölüm belgesini aldırın",
            summary = "Diğer bütün işlemler, vefatın resmi olarak kayda geçmesiyle başlar.",
            important = true,
            steps = listOf(
                "Hastanede vefat: Ölüm belgesini hastane düzenler ve kaydı elektronik olarak sisteme işler. Hastanenin ilgili biriminden bilgi alın.",
                "Evde vefat: 112'yi ya da ilinizin cenaze hizmetlerini arayın (birçok ilde ALO 188). Ölüm belgesini görevli hekim düzenler.",
                "Kaza, şüpheli ya da adli bir durum varsa polise haber verin. İşlemler Cumhuriyet savcılığı ve adli tıp aracılığıyla yürür.",
                "Ölüm belgesinin birkaç fotokopisini ya da fotoğrafını saklayın.",
            ),
            where = "Hastane, görevli hekim ya da belediye cenaze hizmetleri",
            docs = listOf("olum_belgesi", "muris_kimlik"),
            appliesTo = { it.deathPlace != DeathPlace.ABROAD },
        ),
        TaskDef(
            id = "yurtdisi",
            phase = Phase.FIRST_DAYS,
            title = "Yurt dışındaki vefatı konsolosluğa bildirin",
            summary = "Vefatın Türkiye'deki nüfus kaydına işlenmesi konsolosluk üzerinden yapılır.",
            important = true,
            steps = listOf(
                "Bulunduğunuz ülkedeki T.C. Büyükelçiliğine ya da Başkonsolosluğuna başvurun.",
                "Yabancı makamların düzenlediği ölüm belgesini alın; nüfus kaydına işlenmesi için konsolosluğa verin.",
                "Cenaze Türkiye'ye getirilecekse gereken belgeleri ve izinleri konsolosluktan öğrenin.",
                "Bu durumda veraset vergisi beyan süresi 4, 6 ya da 8 ay olabilir. Süreler sekmesine bakın.",
            ),
            where = "T.C. Büyükelçiliği ya da Başkonsolosluğu",
            docs = listOf("olum_belgesi", "muris_kimlik"),
            appliesTo = { it.deathPlace == DeathPlace.ABROAD },
        ),
        TaskDef(
            id = "defin",
            phase = Phase.FIRST_DAYS,
            title = "Defin ve cenaze işlemlerini başlatın",
            summary = "Belediyelerin cenaze hizmetleri nakil, yıkama ve defin işlerinde destek verir.",
            steps = listOf(
                "Belediyenizin cenaze hizmetlerini arayın (birçok büyükşehirde ALO 188). Nakil, gasilhane ve mezar yeri konusunda yönlendirme alın.",
                "Defin için ölüm belgesi ve defin izni gerekir. Hastanedeki vefatlarda bu belgeler genellikle hastanece düzenlenir.",
                "Ücretsiz hizmetler ve mezar yeri ücretleri ilden ile değişir; belediyenize sorun.",
                "Cenaze masraflarının fatura ve makbuzlarını saklayın.",
            ),
            where = "Belediye cenaze hizmetleri",
            docs = listOf("olum_belgesi", "defin_ruhsati", "masraf_belgeleri"),
            tips = listOf(
                "Masraf belgeleri; SGK cenaze ödeneği, sigorta başvuruları ve mirasçılar arasındaki hesaplaşma için işe yarar.",
            ),
        ),
        TaskDef(
            id = "dokunmayin",
            phase = Phase.FIRST_DAYS,
            title = "Borç durumu netleşene kadar mirasa dokunmayın",
            summary = "Vefat edenin parasını çekmek ya da mallarını satmak, mirası reddetme hakkınızı kaybettirebilir.",
            why = "Ret süresi dolmadan tereke işlerine karışan ya da olağan yönetimin gerektirdiğinden fazlasını yapan " +
                "mirasçı, mirası artık reddedemeyebilir. Miras, borçlarıyla birlikte geçer.",
            important = true,
            steps = listOf(
                "Vefat edenin banka kartını ve internet bankacılığı şifresini kullanmayın, hesaplarından para çekmeyin.",
                "Araç, ev eşyası ya da değerli eşya gibi malları satmayın, dağıtmayın.",
                "Cenaze gibi zorunlu ve olağan giderler dışında işlem yapmayın; yaptıklarınızı belgeleyin.",
                "Borç olabileceğini düşünüyorsanız ‘Mal varlığını ve borçları araştırın’ adımına geçin.",
            ),
            legal = "TMK m. 610 (mirasın kabulü sayılan davranışlar)",
        ),

        // ---------------- İLK HAFTA ----------------
        TaskDef(
            id = "nufus_kontrol",
            phase = Phase.FIRST_WEEK,
            title = "Ölüm kaydının nüfusa işlendiğini kontrol edin",
            summary = "Banka, noter ve vergi işlemleri ölüm kaydı işlenmeden başlamaz.",
            steps = listOf(
                "e-Devlet'te ‘Nüfus Kayıt Örneği’ belgesini alarak vefatın işlendiğini görün.",
                "İşlenmemişse ölüm belgesiyle nüfus müdürlüğüne başvurun.",
                "Vukuatlı nüfus kayıt örneğini kaydedin; mirasçılık belgesi ve başvurularda istenebilir.",
            ),
            where = "e-Devlet ya da nüfus müdürlüğü",
            docs = listOf("nufus_kayit", "olum_belgesi"),
        ),
        TaskDef(
            id = "banka_bildir",
            phase = Phase.FIRST_WEEK,
            title = "Bankalara vefatı bildirin",
            summary = "Hesaplar, mirasçılık işlemleri bitene kadar korunmaya alınır.",
            steps = listOf(
                "Vefat edenin müşterisi olduğu bankalara şubeden ya da müşteri hizmetlerinden bildirim yapın.",
                "Kiralık kasa, otomatik ödeme talimatları, krediler ve kredi kartları hakkında bilgi isteyin.",
                "Vefattan sonra hesaba yatan ödemeler (ör. maaş) geri istenebilir; bu parayı çekmeyin.",
            ),
            where = "Bankalar",
            docs = listOf("olum_belgesi", "kimlik"),
            tips = listOf("Bankalar ölüm kaydını çoğu zaman sistemden de görür; yine de bildirim yapmak yetkisiz işlem riskini azaltır."),
        ),
        TaskDef(
            id = "varlik_arastir",
            phase = Phase.FIRST_WEEK,
            title = "Mal varlığını ve borçları araştırın",
            summary = "Mirası kabul ya da ret kararı vermek için önce tablonun tamamını görmeniz gerekir.",
            important = true,
            steps = listOf(
                "e-Devlet'teki ‘Varis Hizmetleri’ bölümünden vefat edene ait bilgileri (ör. hesabı bulunan bankalar) sorgulayın.",
                "Kredi ve kart borçları için Türkiye Bankalar Birliği Risk Merkezi raporunu isteyin; e-Devlet varis hizmetlerini de kontrol edin.",
                "Tapu ve araç kayıtlarını sorgulayın.",
                "İcra takibi, vergi borcu ya da SGK prim borcu olup olmadığını ilgili kurumlara sorun.",
                "Bulduğunuz varlık ve borçları not alın. Borçlar varlıklardan fazlaysa 3 ay içinde mirası reddetmeyi değerlendirin.",
            ),
            where = "e-Devlet, bankalar, Risk Merkezi, vergi dairesi, SGK",
            docs = listOf("borc_belgeleri", "banka_bakiye"),
        ),
        TaskDef(
            id = "sigortalar",
            phase = Phase.FIRST_WEEK,
            title = "Hayat sigortası, ferdi kaza ve BES'i kontrol edin",
            summary = "Bazı borçları sigorta kapatabilir; birikimler lehtarlara ya da mirasçılara ödenebilir.",
            steps = listOf(
                "Konut, taşıt ve ihtiyaç kredilerine bağlı hayat sigortası olup olmadığını bankaya sorun. Varsa kalan borç sigorta şirketince ödenebilir.",
                "Kredi kartlarında ve banka paketlerinde ferdi kaza sigortası bulunabilir; bankaya sorun.",
                "Bireysel emeklilik (BES) sözleşmesi varsa şirkete vefatı bildirin. Birikim ve devlet katkısı lehtara ya da mirasçılara ödenir.",
                "Sigorta şirketlerinin bildirim sürelerini ve istedikleri belgeleri öğrenin.",
            ),
            where = "Bankalar, sigorta ve emeklilik şirketleri",
            docs = listOf("sigorta_policeleri", "olum_belgesi", "veraset"),
        ),
        TaskDef(
            id = "vasiyet",
            phase = Phase.FIRST_WEEK,
            title = "Vasiyetname olup olmadığını araştırın",
            summary = "Vasiyetname, mirasın nasıl paylaşılacağını değiştirebilir.",
            steps = listOf(
                "Evde elle yazılmış bir vasiyetname bulursanız açmadan ve değiştirmeden hemen sulh hukuk mahkemesine teslim edin.",
                "Bir notere başvurarak vefat edene ait noterde düzenlenmiş ya da saklanan vasiyetname bulunup bulunmadığını sorabilirsiniz.",
                "Vasiyetname mahkemece açılır ve ilgililere bildirilir. Atanmış mirasçılar için ret süresi bu bildirimden itibaren işler.",
            ),
            where = "Sulh hukuk mahkemesi, noter",
            docs = listOf("vasiyetname"),
            legal = "TMK m. 595–596",
        ),

        // ---------------- İLK AY ----------------
        TaskDef(
            id = "veraset_ilami",
            phase = Phase.FIRST_MONTH,
            title = "Mirasçılık belgesi (veraset ilamı) alın",
            summary = "Banka, tapu, araç ve vergi işlemlerinin neredeyse hepsi bu belgeyle yapılır.",
            important = true,
            steps = listOf(
                "Herhangi bir notere ya da sulh hukuk mahkemesine başvurun. Noter, nüfus kayıtlarından mirasçıları belirleyerek belgeyi düzenler.",
                "Yabancı uyruklu mirasçı ya da yurt dışı bağlantısı varsa sulh hukuk mahkemesine yönlendirilebilirsiniz.",
                "Birden fazla onaylı suret isteyin; banka, vergi dairesi ve diğer kurumlar örnek isteyebilir.",
            ),
            where = "Noter ya da sulh hukuk mahkemesi",
            docs = listOf("kimlik", "nufus_kayit", "veraset"),
            tips = listOf(
                "e-Devlet'ten mirasçılık belgesi düzenlenmez; yalnızca daha önce alınmış bir belge sorgulanabilir.",
                "Belgede her mirasçının yasal payı yazar. ‘Paylar’ sekmesi size önceden yaklaşık bir hesap verir.",
            ),
            legal = "TMK m. 598",
        ),
        TaskDef(
            id = "sgk_olum_ayligi",
            phase = Phase.FIRST_MONTH,
            title = "SGK ölüm (dul ve yetim) aylığına başvurun",
            summary = "Ölüm aylığı kendiliğinden bağlanmaz; hak sahiplerinin başvurması gerekir.",
            important = true,
            steps = listOf(
                "Hak sahipleri genellikle eş, belirli koşullarda çocuklar ve vefat edenin bakımını üstlendiği anne-babadır. Koşulları SGK'dan öğrenin.",
                "Emekli Sandığı (4/c) kapsamındakiler için e-Devlet'te ‘Dul ve Yetim Aylığı Talebi’ hizmeti kullanılabilir.",
                "SSK (4/a) ve Bağ-Kur (4/b) kapsamında SGK il müdürlüğüne ya da sosyal güvenlik merkezine başvurun.",
                "Prim günü şartları ve varsa prim borcu, aylığın bağlanmasını etkileyebilir.",
            ),
            where = "SGK il müdürlüğü, sosyal güvenlik merkezi ya da e-Devlet",
            docs = listOf("kimlik", "olum_belgesi", "iban"),
            tips = listOf("Sorularınız için ALO 170 SGK hattını arayabilirsiniz."),
            appliesTo = { it.has(CaseFlag.INSURED) },
        ),
        TaskDef(
            id = "cenaze_odenegi",
            phase = Phase.FIRST_MONTH,
            title = "SGK cenaze ödeneğini isteyin",
            summary = "Sigortalı ya da emekli vefat ettiğinde hak sahiplerine bir defalık ödeme yapılır.",
            steps = listOf(
                "Ölüm aylığı başvurusuyla birlikte ya da ayrıca SGK'ya başvurun. Aylık talebinde bulunanların ayrıca başvurması gerekmeyebilir.",
                "Ödeme genellikle eşe, yoksa sırasıyla çocuklara, anne-babaya ve kardeşlere yapılır.",
                "Tutar her yıl güncellenir; 2026 için SSK ve Bağ-Kur kapsamında 6.398 TL olarak duyurulmuştur.",
                "Vefat tarihinden itibaren 5 yıl içinde istenmezse hak düşer.",
            ),
            where = "SGK il müdürlüğü ya da sosyal güvenlik merkezi",
            docs = listOf("olum_belgesi", "masraf_belgeleri", "iban"),
            legal = "5510 s. Kanun m. 37",
            appliesTo = { it.has(CaseFlag.INSURED) },
        ),
        TaskDef(
            id = "maas",
            phase = Phase.FIRST_MONTH,
            title = "Maaş ve işveren işlemlerini takip edin",
            summary = "Vefattan sonra yatan maaş geri istenebilir; işçinin alacakları mirasçılara geçer.",
            steps = listOf(
                "Emekli maaşı vefatla kesilir. Vefattan sonra hesaba yatan tutarlar geri istenebilir; bu parayı çekmeyin.",
                "Vefat eden çalışıyorsa işverene bildirin. Ödenmemiş ücret, kullanılmamış izin ücreti ve kıdem tazminatı mirasçılara ödenebilir.",
                "Kamu görevlileri için kurumun personel birimiyle görüşün.",
            ),
            where = "İşveren, SGK, banka",
            docs = listOf("veraset", "iban"),
            legal = "1475 s. İş Kanunu m. 14 (kıdem tazminatı)",
            appliesTo = { it.has(CaseFlag.INSURED) },
        ),
        TaskDef(
            id = "abonelikler",
            phase = Phase.FIRST_MONTH,
            title = "Abonelikleri devredin ya da kapatın",
            summary = "Faturaların birikmesini önler, varsa güvence bedelini geri almanızı sağlar.",
            steps = listOf(
                "Elektrik, su ve doğalgaz aboneliklerini evde yaşayacak kişiye devredin ya da kapatın.",
                "Eski aboneliklerde yatırılmış güvence bedelinin (depozito) iadesini mirasçılar adına isteyin.",
                "GSM ve internet hatlarını devralın ya da iptal ettirin; numarayı saklamak isteyebilirsiniz.",
                "Kredi kartından çekilen dijital abonelikleri (dizi, müzik, gazete vb.) iptal edin.",
            ),
            where = "Elektrik, su, doğalgaz dağıtım şirketleri; operatörler",
            docs = listOf("abonelik", "olum_belgesi", "veraset"),
        ),
        TaskDef(
            id = "dijital",
            phase = Phase.FIRST_MONTH,
            title = "Dijital hesapları yönetin",
            summary = "E-posta, sosyal medya ve bulut hesapları için platformların vefat süreçlerini kullanın.",
            steps = listOf(
                "Sosyal medya hesapları için anma hesabına dönüştürme ya da kapatma başvurusu yapın.",
                "Fotoğraf ve belgeler gibi anı değeri olan verileri yedekleyin.",
                "Başkasının şifresiyle hesaplara girmek yerine platformların resmi süreçlerini tercih edin.",
            ),
        ),
        TaskDef(
            id = "kucuk_mirasci",
            phase = Phase.FIRST_MONTH,
            title = "Reşit olmayan mirasçılar için yasal temsili planlayın",
            summary = "Bazı işlemlerde mahkemeden kayyım atanması ya da izin alınması gerekebilir.",
            important = true,
            steps = listOf(
                "Veli de mirasçıysa çocukla menfaati çatışabilir. Mirası ret, paylaşma ya da satış gibi işlemlerde sulh hukuk mahkemesinden kayyım atanması ya da izin gerekebilir.",
                "Çocuk adına mirası reddetmek de mahkeme sürecine bağlı olabilir. 3 aylık süreyi kaçırmamak için erkenden bir avukata danışın.",
            ),
            where = "Sulh hukuk mahkemesi",
            legal = "TMK m. 426, 462",
            appliesTo = { it.has(CaseFlag.MINOR_HEIRS) },
        ),
        TaskDef(
            id = "isletme",
            phase = Phase.FIRST_MONTH,
            title = "İşletme ve vergi mükellefiyeti işlemlerini başlatın",
            summary = "Mükellefiyet kapatılır ya da mirasçılarca sürdürülür.",
            steps = listOf(
                "Vefat edenin vergi mükellefiyeti varsa vergi dairesine bildirim yapın.",
                "Esnaf ve sanatkârlar odası, ticaret sicili ve Bağ-Kur kayıtlarını güncelleyin.",
                "Şirket ortaklığı varsa payların mirasçılara nasıl geçeceği ana sözleşmeye bağlıdır; şirket yönetimine bildirin.",
                "Bu işlemler için bir mali müşavirle çalışmanız önerilir.",
            ),
            where = "Vergi dairesi, meslek odası, ticaret sicili",
            tips = listOf("GİB Vergi İletişim Merkezi: 189"),
            appliesTo = { it.has(CaseFlag.BUSINESS) },
        ),
        TaskDef(
            id = "kira",
            phase = Phase.FIRST_MONTH,
            title = "Kira sözleşmesini sonlandırın ya da devralın",
            summary = "Mirasçılar, kiracının ölümüyle sözleşmeyi feshedebilir.",
            steps = listOf(
                "Mirasçılar, yasal fesih bildirim süresine uyarak sözleşmeyi en yakın fesih dönemi sonu için feshedebilir.",
                "Evde yaşamaya devam edecek biri varsa ev sahibiyle yeni bir sözleşme yapın.",
                "Depozitonun iadesini isteyin ve evi teslim ederken tutanak düzenleyin.",
            ),
            where = "Ev sahibi",
            docs = listOf("kira_sozlesmesi", "veraset"),
            legal = "TBK m. 333",
            appliesTo = { it.has(CaseFlag.TENANT) },
        ),

        // ---------------- İLK 3 AY ----------------
        TaskDef(
            id = "resmi_defter",
            phase = Phase.THREE_MONTHS,
            title = "Gerekirse resmi defter tutulmasını isteyin (1 ay)",
            summary = "Borç durumu belirsizse mahkeme terekenin dökümünü çıkarır, kararınız kolaylaşır.",
            important = true,
            steps = listOf(
                "Mirası reddetme hakkı olan her mirasçı, vefat edenin son yerleşim yerindeki sulh hukuk mahkemesinden resmi defter tutulmasını isteyebilir.",
                "Talep, ret süresinin işlemeye başladığı tarihten itibaren 1 ay içinde yapılmalıdır.",
                "Mahkeme alacaklıları ilanla çağırır, varlık ve borçları deftere geçirir; ardından mirasçılara karar için süre verir.",
            ),
            where = "Sulh hukuk mahkemesi",
            tips = listOf("Mirası kabul ya da ret yönünde bir beyanda bulunduysanız artık resmi defter isteyemeyebilirsiniz."),
            legal = "TMK m. 619 vd.",
            appliesTo = { it.has(CaseFlag.DEBT_RISK) },
        ),
        TaskDef(
            id = "miras_ret",
            phase = Phase.THREE_MONTHS,
            title = "Mirası kabul mü, ret mi? (3 ay)",
            summary = "Reddetmezseniz miras, borçlarıyla birlikte size geçer.",
            why = "Ret süresi hak düşürücüdür. Süre kaçırılırsa miras kabul edilmiş sayılır ve vefat edenin " +
                "borçlarından mirasçılar sorumlu olabilir.",
            important = true,
            steps = listOf(
                "Varlıkları ve borçları karşılaştırın. Borçlar fazlaysa ya da emin değilseniz bir avukata danışın.",
                "Reddetmek için vefat edenin son yerleşim yerindeki sulh hukuk mahkemesine yazılı ya da sözlü beyanda bulunun.",
                "Süre, yasal mirasçılar için vefatı öğrendiğiniz tarihten itibaren 3 aydır.",
                "Reddeden mirasçının payı kendi altsoyuna (ör. çocuklarına) geçer. Borçlu bir terekede onların da reddetmesi gerekebilir.",
                "Vefat edenin borç ödeyemeyeceği ölüm tarihinde açıkça belliyse ya da resmen tespit edilmişse miras ‘hükmen reddedilmiş’ sayılır. Bunun tespiti için açılan dava 3 aylık süreye bağlı değildir.",
            ),
            where = "Sulh hukuk mahkemesi",
            docs = listOf("kimlik", "nufus_kayit", "borc_belgeleri"),
            tips = listOf(
                "En yakın yasal mirasçıların hepsi reddederse tereke, sulh mahkemesince iflas hükümlerine göre tasfiye edilir.",
                "Mirası reddetseniz bile sigorta ya da BES sözleşmesinde lehtar olarak size ödenecek tutarlar ayrı değerlendirilebilir; danışın.",
            ),
            legal = "TMK m. 605, 606, 611",
        ),

        // ---------------- 4 AY İÇİNDE ----------------
        TaskDef(
            id = "veraset_vergi",
            phase = Phase.FOUR_MONTHS,
            title = "Veraset ve intikal vergisi beyannamesi verin",
            summary = "Mirasın değeri ve borçlar beyan edilir. Süre geçerse ceza uygulanabilir.",
            important = true,
            steps = listOf(
                "Beyannameyi vefat edenin son ikametgâhının bağlı olduğu vergi dairesine ya da GİB İnteraktif Vergi Dairesi üzerinden verin.",
                "Banka bakiyeleri, taşınmazlar, araçlar ve hisseler gibi varlıkları vefat tarihindeki değerleriyle, belgelenen borçları da ekleriyle bildirin.",
                "Mirasçılar beyannameyi birlikte ya da ayrı ayrı verebilir.",
                "Vergi, tahakkuktan itibaren 3 yılda, her yıl Mayıs ve Kasım aylarında olmak üzere 6 eşit taksitte ödenir.",
            ),
            where = "Vergi dairesi ya da GİB İnteraktif Vergi Dairesi",
            docs = listOf(
                "veraset", "olum_belgesi", "kimlik", "banka_bakiye", "tapu", "ruhsat",
                "borc_belgeleri", "masraf_belgeleri",
            ),
            tips = listOf(
                "İstisna tutarları her yıl güncellenir. Beyan yükümlülüğünüzü vergi dairesine ya da bir mali müşavire teyit edin.",
                "Son gün resmi tatile denk gelirse süre izleyen ilk iş gününe uzar. Yine de son güne bırakmayın.",
                "Sorularınız için GİB Vergi İletişim Merkezi: 189",
            ),
            legal = "7338 s. VİVK m. 9",
        ),
        TaskDef(
            id = "iliksiz",
            phase = Phase.FOUR_MONTHS,
            title = "Vergi dairesinden ilişik kesme yazısı alın",
            summary = "Banka, tapu ve araç devirlerinde istenen kilit belgedir.",
            steps = listOf(
                "Beyanname verildikten ve vergi ödendikten (ya da teminat gösterildikten) sonra vergi dairesinden isteyin.",
                "Hangi kurum için alındığını belirtin; her kurum için ayrı yazı gerekebilir.",
            ),
            where = "Vergi dairesi",
            docs = listOf("iliksiz"),
            legal = "7338 s. VİVK m. 19",
        ),

        // ---------------- SONRASI ----------------
        TaskDef(
            id = "banka_odeme",
            phase = Phase.LATER,
            title = "Banka hesaplarını mirasçılara aktarın",
            summary = "Hesaplardaki para, mirasçılara payları oranında ödenir.",
            steps = listOf(
                "Bütün mirasçılar birlikte ya da vekâletle bankaya başvurur.",
                "Banka genellikle mirasçılık belgesi, ilişik kesme yazısı, kimlik ve IBAN ister.",
                "Kiralık kasa varsa açılışı tutanakla yapılır.",
            ),
            where = "Bankalar",
            docs = listOf("veraset", "iliksiz", "kimlik", "iban", "vekalet"),
        ),
        TaskDef(
            id = "tapu",
            phase = Phase.LATER,
            title = "Taşınmazları mirasçılar adına tescil ettirin (intikal)",
            summary = "Ev, arsa ve tarlalar tapuda mirasçılar adına kaydedilir.",
            steps = listOf(
                "Tapu müdürlüğüne başvurun; Web Tapu üzerinden başvuru ve randevu oluşturabilirsiniz.",
                "Taşınmaz önce mirasçılar adına elbirliği (iştirak) mülkiyeti olarak tescil edilir; paylaşım sonra yapılabilir.",
                "Konutlarda geçerli bir DASK poliçesi istenir.",
                "Emlak vergisi mükellefiyeti mirasçılara geçer; belediyeye bildirin.",
            ),
            where = "Tapu müdürlüğü, Web Tapu, belediye",
            docs = listOf("veraset", "iliksiz", "kimlik", "tapu", "dask"),
            appliesTo = { it.has(CaseFlag.PROPERTY) },
        ),
        TaskDef(
            id = "arac",
            phase = Phase.LATER,
            title = "Aracı mirasçılar adına tescil ettirin ya da devredin",
            summary = "Noterde mirasçılar adına tescil ya da satış yapılabilir.",
            steps = listOf(
                "Noterde araç mirasçılar adına tescil edilebilir ya da mirasçılardan birine veya üçüncü kişiye satılabilir. Diğer mirasçıların katılımı ya da vekâleti gerekir.",
                "Motorlu taşıtlar vergisi ve trafik cezası borcu olmadığını kontrol edin.",
                "Araç kullanılmaya devam edecekse trafik sigortasını ve muayene durumunu kontrol edin.",
            ),
            where = "Noter",
            docs = listOf("veraset", "iliksiz", "ruhsat", "trafik_sigorta", "kimlik"),
            appliesTo = { it.has(CaseFlag.VEHICLE) },
        ),
        TaskDef(
            id = "paylasim",
            phase = Phase.LATER,
            title = "Mirası paylaşın (ortaklığın giderilmesi)",
            summary = "Mirasçılar anlaşırsa sözleşmeyle, anlaşamazsa mahkeme yoluyla paylaşım yapılır.",
            steps = listOf(
                "Mirasçılar anlaşırsa yazılı bir paylaşma sözleşmesi yapılır; taşınmazlar için tapuda işlem gerekir.",
                "Anlaşma yoksa sulh hukuk mahkemesinde ortaklığın giderilmesi davası açılabilir. Dava açmadan önce arabulucuya başvurmak zorunludur.",
                "Sağ kalan eşin evlilik mal rejiminden doğan katılma alacağı, miras paylaşımından önce hesaplanır.",
            ),
            where = "Noter, tapu müdürlüğü, arabulucu, sulh hukuk mahkemesi",
            docs = listOf("veraset", "kimlik", "tapu"),
            legal = "TMK m. 640 vd., 676",
        ),
    )

    private val taskById = tasks.associateBy { it.id }
    private val docById = docs.associateBy { it.id }

    fun task(id: String): TaskDef? = taskById[id]
    fun doc(id: String): DocDef? = docById[id]

    fun tasksFor(c: CaseFile): List<TaskDef> = tasks.filter { it.appliesTo(c) }

    /** Dosyadaki adımların gerektirdiği belgeler, ilk geçtikleri sırayla. */
    fun docsFor(c: CaseFile): List<DocDef> =
        tasksFor(c).flatMap { it.docs }.distinct().mapNotNull { doc(it) }

    fun tasksUsingDoc(c: CaseFile, docId: String): List<TaskDef> =
        tasksFor(c).filter { docId in it.docs }

    val glossary: List<Pair<String, String>> = listOf(
        "Muris (mirasbırakan)" to "Vefat eden ve mirası bırakan kişi.",
        "Tereke" to "Vefat edenin geride bıraktığı mal, hak ve borçların tümü.",
        "Mirasçılık belgesi (veraset ilamı)" to "Yasal mirasçıları ve paylarını gösteren, noter ya da sulh hukuk mahkemesince verilen belge.",
        "Yasal mirasçı" to "Kanun gereği mirasçı olan kişiler: altsoy, anne-baba ve onların altsoyu, büyükanne-büyükbabalar ve onların altsoyu ile sağ kalan eş.",
        "Zümre" to "Yasal mirasçıların akrabalık yakınlığına göre gruplanması. Yakın zümrede mirasçı varken uzak zümre mirasçı olamaz.",
        "Halefiyet (yerine geçme)" to "Vefat edenden önce ölmüş bir mirasçının payının onun altsoyuna geçmesi.",
        "Saklı pay" to "Kanunun belirli mirasçılara güvence altına aldığı, vasiyetle bile ellerinden alınamayan pay.",
        "Mirasın reddi" to "Mirasçının mirası borçlarıyla birlikte almayı reddetmesi. Yasal süre 3 aydır.",
        "Hükmen ret" to "Vefat edenin borçlarını ödeyemeyeceği ölüm tarihinde açıkça belliyse mirasın reddedilmiş sayılması.",
        "Resmi defter" to "Sulh mahkemesinin terekedeki varlık ve borçları resmi olarak döküm hâline getirmesi.",
        "İlişik kesme yazısı" to "Vergi dairesinin, veraset vergisi yönünden borç bulunmadığını gösteren yazısı.",
        "Elbirliği (iştirak) mülkiyeti" to "Paylaşım yapılana kadar mirasçıların terekeye birlikte sahip olması. Tasarruf için oybirliği gerekir.",
        "İntikal" to "Malın tapuda ya da sicilde mirasçılar adına kaydedilmesi.",
        "Ortaklığın giderilmesi (izale-i şuyu)" to "Mirasçılar anlaşamadığında ortak malların mahkeme kararıyla paylaştırılması ya da satılması.",
        "Katılma alacağı" to "Evlilik süresince edinilen mallardan sağ kalan eşe düşen, mirastan önce ayrılan pay.",
        "Lehtar" to "Sigorta ya da BES sözleşmesinde ödemenin yapılacağı kişi olarak belirlenen kişi.",
    )
}
