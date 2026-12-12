# Ardından — Vefat Sonrası İşlemler Rehberi (Android)

Türkiye'de bir yakınını kaybedenlerin vefat sonrası resmi işlemlerini adım adım yürütmesi için geliştirildi. Uygulama yasal süreleri hesaplar ve hatırlatır, aileyle iş bölümü yapmayı kolaylaştırır.

Bu konunun neden seçildiği, rakip taraması ve kaynaklar için: **[ARASTIRMA.md](ARASTIRMA.md)**

**Hazır APK:** [`dist/Ardindan-1.0.0.apk`](dist/Ardindan-1.0.0.apk) (Android 8.0 ve üzeri, 1,6 MB)

## Özellikler
- **Kişiye özel yapılacaklar listesi.** 26 adım altı aşamaya ayrılmıştır (ilk 48 saat → sonrası). Vefat yeri, emeklilik, taşınmaz, araç, borç riski, işletme, kira ve reşit olmayan mirasçı durumuna göre adım eklenir ya da çıkarılır.
- **Yasal süre motoru:**
  - Mirası ret: 3 ay (TMK 606)
  - Resmi defter: 1 ay (TMK 619)
  - Veraset vergisi beyannamesi: 4/6/8 ay (VİVK 9)
  - SGK cenaze ödeneği: 5 yıl
  - Ölüm aylığı başvurusu: önerilen süre
- **Bildirimler.** Son güne 30, 14, 7, 3 ve 1 gün kala ve son gün hatırlatır (WorkManager).
- **Adım ayrıntısı.** Her adımda şunlar bulunur: ne yapılacağı, nereye başvurulacağı, gerekli belgeler, ipuçları, kanuni dayanak, sorumlu kişi ve notlar.
- **Belge kontrol listesi.** Adımlardan otomatik toplanır.
- **Miras payı hesaplayıcı.** TMK 495–499'a göre kesirli yasal payları ve saklı payları (TMK 506) gösterir. Torunların halefiyetini ve öz/yarım kardeş ayrımını hesaba katar.
- **Paylaşılabilir özet.** Süreleri ve yapılacakları düz metin olarak WhatsApp ya da SMS ile paylaşır.
- **Sözlük.** Muris, tereke, hükmen ret, ilişik kesme gibi terimleri açıklar.
- **Gizlilik.** İnternet izni yoktur, hesap ve reklam yoktur, bulut yedeği kapalıdır. Veriler yalnızca cihazda durur.

## Ekran görüntüleri
| Karşılama | Adımlar | Süreler | Paylar |
|---|---|---|---|
| ![](docs/screenshots/01_karsilama.png) | ![](docs/screenshots/04_adimlar.png) | ![](docs/screenshots/05_sureler.png) | ![](docs/screenshots/07_paylar.png) |

| Dosyalar | Dosya bilgileri | Belgeler | Adım ayrıntısı |
|---|---|---|---|
| ![](docs/screenshots/03_dosyalar.png) | ![](docs/screenshots/02_dosya_bilgileri.png) | ![](docs/screenshots/06_belgeler.png) | ![](docs/screenshots/08_adim_detayi.png) |

## Teknik
- Kotlin, Jetpack Compose (Material 3)
- minSdk 26, targetSdk 36
- AGP 8.13, Kotlin 2.2
- Kalıcılık: uygulama klasöründe `AtomicFile` ile tek bir JSON dosyası
- Hatırlatma: WorkManager ile 12 saatte bir kontrol

```
app/src/main/java/com/ardindan/app/
├── model/        Dosya, adım durumu, bayraklar
├── guide/        Rehber içeriği: adımlar, belgeler, sözlük
├── domain/       Deadlines (yasal süreler), Inheritance (miras payları, Rational)
├── data/         CaseRepository (JSON kalıcılık)
├── notify/       Reminders + DeadlineWorker (bildirimler)
└── ui/           Compose ekranları
```

## Derleme
Gerekenler: JDK 17+ ve Android SDK (platform 36).

```bash
echo "sdk.dir=/Android/SDK/yolu" > local.properties
./gradlew testDebugUnitTest        # birim testleri (süreler, miras payları)
./gradlew assembleDebug            # app/build/outputs/apk/debug/
./gradlew assembleRelease          # app/build/outputs/apk/release/
./gradlew testDebugUnitTest -Pscreenshots   # docs/screenshots/ altına ekran görüntüleri (Robolectric)
```

Release imzası için proje köküne `keystore.properties` koyun (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Dosya yoksa release, debug anahtarıyla imzalanır.

## Önemli not
İçerik Aralık 2026 itibarıyla derlenmiştir ve hukuki danışmanlık değildir. Mağazada yayınlamadan önce bir avukat ve bir mali müşavirin metinleri gözden geçirmesi önerilir.
