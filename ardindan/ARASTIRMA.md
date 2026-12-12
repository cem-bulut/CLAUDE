# Ardından — İhtiyaç Araştırması

**Soru:** İnsanların en çok ihtiyaç duyduğu, ama piyasada karşılığı olmayan bir Android uygulaması hangisi?
**Tarih:** Aralık 2026
**Yöntem:** Web araması. "Keşke böyle bir uygulama olsa" türü talepleri ve 2026 "pazar boşluğu" listelerini tarayıp aday alanları çıkardım. Ardından her aday için Google Play / App Store'da rakip aradım ve ihtiyacın büyüklüğüne dair veri topladım.

> Not: Bu ortamda web sayfaları doğrudan açılamadı, yalnızca arama sonuçları okunabildi. Aşağıdaki bulgular arama sonuçlarının özetlerine dayanır. Bağlantılar kaynakları gösterir.

## 1. Aday alanlar ve elenme nedenleri

| Aday | İhtiyaç | Piyasadaki durum | Karar |
|---|---|---|---|
| Ailece ilaç takibi (yaşlı ebeveyn) | Yüksek | Kalabalık: Medisafe, PillPal, PillPair, NudgeHero… ([1][2]) | Elendi |
| Garanti / ev bakım takibi | Orta | Kalabalık: Hearth, WarrantyHub, HousePulse, Warrantify… ([3][4]) | Elendi |
| Deprem ve aile acil durum planı (TR) | Yüksek | 2023 sonrası doldu: Cep Deprem, DepremMobil, afet.live, Hayatta Kal, AFAD… ([5][6][7]) | Elendi |
| Kişisel enflasyon hesaplayıcı (TR) | Orta | Web araçları var: EkonLab, hesapla.app ([8][9]) | Elendi |
| Kronik hastalık semptom günlüğü | Orta | Çok sayıda uygulama var; şikâyet karmaşıklık üzerine ([10]) | Elendi |
| Abonelik iptali, ortak aile bütçesi | Orta | Çok sayıda kısmi çözüm var ([11][12]) | Elendi |
| **Vefat sonrası resmi işlemler rehberi (TR)** | **Çok yüksek, herkesi etkiler** | **Türkçe ve Türk hukukuna göre bir uygulama bulunamadı** | **Seçildi** |

## 2. Neden "vefat sonrası işlemler"?

### İhtiyaç evrensel ve büyük
- Türkiye'de 2025'te **491.684 kişi** hayatını kaybetti ([13]). Her vefat, genellikle birden fazla mirasçıyı aylar süren bir bürokrasiyle karşı karşıya bırakır.
- ABD'de yapılan *Cost of Dying* araştırmasına göre aileler bir vefatın işlerini toparlamak için ortalama **420 saat** harcıyor ve bu iş **13 ay** sürüyor ([14]). İngiltere'deki bir araştırmada yakınını kaybedenlerin **%97'si** sürecin en az bir aşamasını zor bulmuş ([15]).

### Süreler katı, kaçırmanın bedeli ağır
- **Mirası reddetme:** Ölümün öğrenilmesinden itibaren **3 ay** (TMK m. 606). Bu süre hak düşürücüdür. Kaçırılırsa miras borçlarıyla birlikte kabul edilmiş sayılır ([16]).
- **Resmi defter talebi:** **1 ay** (TMK m. 619) ([17]).
- **Veraset ve intikal vergisi beyannamesi:** Duruma göre **4, 6 ya da 8 ay** (VİVK m. 9) ([18]).
- **SGK ölüm aylığı kendiliğinden bağlanmaz**, başvurmak gerekir ([19]). **Cenaze ödeneği 5 yıl içinde istenmezse hak düşer** ([20]). Basında "SGK'nın bu yardımlarından çoğu kimse habersiz" başlıklı haberler çıkıyor ([21]).

### İnsanlar bilgiyi dağınık kaynaklarda arıyor
- Ekşi Sözlük'te "vefat sonrası yapılacak işlemler" başlığı birçok sayfa sürüyor ([22]).
- Hukuk bürolarının 2026 tarihli "sıralı kontrol listesi" yazıları bolca bulunuyor ([23][24]). Bu kadar çok SEO içeriği yazılması, yüksek arama talebi olduğuna işaret eder.

### Pazarda boşluk var
- Google Play'de bulunan en yakın Türkçe uygulamalar yalnızca **cenaze ilanı** ([25]) ve **mezar bulma** ([26]) işi görüyor. Miras hesaplayıcı olarak çıkan uygulama ise İslam miras hukukuna göre çalışıyor, Türkçe değil ve Türk Medeni Kanunu'nu kapsamıyor ([27]).
- Mirasçıları **yasal süreler, belgeler ve kurumlar** üzerinden adım adım yönlendiren bir Türkçe uygulama bulunamadı.
- Bu model yurt dışında çalışıyor: ABD'de Empathy bu iş için uygulama sunuyor ([28]). Yani talep kanıtlanmış, ama Türkiye'ye uyarlanmamış.

## 3. Ürün kararları

| Bulgu | Uygulamadaki karşılığı |
|---|---|
| En kritik risk, sürelerin kaçırılması | Vefat ve öğrenme tarihinden **yasal süreleri hesaplayan** motor, 30/14/7/3/1 gün kala **bildirim** |
| Bilgi dağınık, insanlar sırayı bilmiyor | **Aşama aşama** (ilk 48 saat → sonrası) kişiye özel yapılacaklar listesi |
| Her işlem başka belge istiyor | Belgeleri adımlardan otomatik toplayan **belge kontrol listesi** |
| İşler aile içinde paylaşılıyor | Adımlara **sorumlu kişi**, not ve WhatsApp'a **paylaşılabilir özet** |
| "Kime ne kadar düşer?" sorusu | TMK'ya göre **yasal miras payı ve saklı pay** hesaplayıcı (kesirli) |
| Yas dönemi, hassas veri | Sakin arayüz, **internet izni yok**, hesap yok, bulut yedeği yok |
| Borç riski bilinmiyor | "Mirasa dokunmayın" uyarısı (TMK m. 610), Risk Merkezi ve varis hizmetleri adımları |

## 4. Sınırlar
- İçerik, mevzuat ve kurum duyuruları ile hukuk/mali yayınlardan derlenmiştir. Yayına almadan önce **bir avukat ve bir mali müşavir tarafından gözden geçirilmelidir**.
- Miras payı hesaplayıcı 3. zümrede (büyükanne/büyükbabalar) ayrıntılı dağılım yapmaz. Vefat etmiş kardeşlerin altsoyunu da ayrıca göstermez.
- SGK tutarları ve istisna tutarları her yıl değişir. Uygulama kesin tutar yerine "her yıl güncellenir" uyarısı verir.

## Kaynaklar
1. PillPal: https://apps.apple.com/app/id6777109312
2. Medisafe: https://apps.apple.com/au/app/medisafe-pill-reminder/id573916946
3. Hearth: https://apps.apple.com/app/id6759873999
4. WarrantyHub: https://apps.apple.com/app/id6759033483
5. DepremMobil karşılaştırması: https://depremmobil.com/en-iyi-deprem-uygulamalari-2026
6. afet.live: https://afet.live/
7. Cep Deprem: https://www.afyonhaber.com/deprem-hazirligi-aileden-basliyor-cep-deprem
8. EkonLab kişisel enflasyon: https://ekonlab.com/inflation/personal
9. hesapla.app: https://www.hesapla.app/finans/enflasyon-hesaplama
10. UW Chronica11y projesi: https://courses.cs.washington.edu/courses/cse443/26wi/projects/chronica11y
11. Pazar boşlukları 2026: https://kreativesplash.com/apps-that-need-to-be-made-market-opportunities-guide/
12. Reddit "keşke uygulama olsa" analizi: https://nomusica.com/reddit-analysis-reveals-what-users-really-want-from-new-apps-and-saas-tools-in-2026/
13. TÜİK 2025 ölüm istatistikleri (DHA): https://www.dha.com.tr/gundem/2025te-olum-sayisi-491-bin-684-oldu-2898104
14. Empathy, Cost of Dying: https://www.empathy.com/employer-resources/for-employees-settling-a-loved-ones-affairs-theres-never-enough-time
15. Grief Awareness Week / Behind the Loss: https://ifamagazine.com/grief-awareness-week-bereavement-processes/
16. Reddi miras süresi: https://kulacoglu.av.tr/reddi-miras-suresi/
17. Resmi defter (TMK 619): https://bilalalyar.av.tr/terekenin-resmi-defterinin-tutulmasi-2026/
18. Veraset beyanname süreleri: https://www.alomaliye.com/2025/12/01/veraset-ve-intikal-vergisi-beyannamesi-ne-zaman-nereye-ve-hangi-surede-verilir/
19. Ölüm aylığı otomatik bağlanmaz: https://www.gzt.com/ekonomi/olum-ayligi-kimlere-nasil-baglanir-basvuru-sartlari-nedir-devlet-olum-ayligini-otomatik-baglar-mi-sosyal-guvenlik-uzmani-ozgur-erdursun-anlatti-4245208
20. SGK ölüm aylığı ve cenaze yardımı: https://www.e-yasamrehberi.com/e-devlet/sgk-olum-ayligi-cenaze-yardimi.html
21. "SGK'nın 4 büyük yardımı, çoğu kimse farkında değil": https://finans.mynet.com/haber/detay/ekonomi/sgk-nin-4-buyuk-yardimini-siraladi-cogu-kimse-farkinda-degil/562194.md/
22. Ekşi Sözlük: https://eksisozluk.com/vefat-sonrasi-yapilacak-islemler--6896625
23. Delil Avukatlık kontrol listesi: https://www.delilavukatlik.com/post/vefat-sonrasi-yapilacak-islemler
24. Mimoza Hukuk: https://www.mimozahukuk.com/haberdetay/vefat-sonrasi-yapilacak-islemler-ve-veraset-ilami-2026
25. Cenaze İlanları (Google Play): https://play.google.com/store/apps/details?id=tr.com.cenazeilanlari.cenaze_ilanlari&hl=tr
26. Mezar bulma uygulaması: https://ilkha.com/gundem/yeni-mobil-uygulama-ile-mezarliklar-kolayca-bulunuyor-188109
27. Islamic Inheritance (Google Play): https://play.google.com/store/apps/details?id=com.mirath.app&hl=en_US
28. Empathy (Google Play): https://play.google.com/store/apps/dev?id=7573398188169424467&hl=en_US
