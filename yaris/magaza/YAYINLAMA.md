# Google Play'de yayımlama

Bilgiler Aralık 2026'da arandı. `support.google.com` bu ortamdan doğrudan açılamadığı için oradaki koşullar arama özetinden alındı;
işlemden önce bağlantıdaki sayfaya bakın.

## Önce tamamlanacaklar

- [ ] `gizlilik.html` içindeki `[E-POSTA]` ve `[TARİH]` alanlarını doldurun, dosyayı herkese açık bir adreste
      (ör. GitHub Pages) yayımlayın. Play, politikanın uygulamanın içinden de açılabilmesini istiyor.
- [ ] Ekran görüntüleri: `ekran/OKU.md`.
- [ ] `node denetle.js` hatasız bitsin.
- [ ] Debug APK'yı en az bir eski ve bir yeni telefonda deneyin (aşağıdaki liste). Paket henüz gerçek cihazda denenmedi.
- [ ] `metin/` içindeki özelliklerin (araç sayısı, yarış biçimleri, kontroller) yayımlanan sürümde gerçekten bulunduğunu denetleyin.

## 1. Geliştirici hesabı

1. [Play Console](https://play.google.com/console/signup) üzerinden kaydolun. [Bir kez 25 ABD doları](https://support.google.com/googleplay/android-developer/answer/6112435)
   ödenir, ön ödemeli kart geçmez. Ad, kimlik belgesindekiyle aynı olmalı.
2. Kimlik doğrulamasını bitirin. Yeni kişisel hesaplarda ayrıca Play Console mobil uygulamasıyla bir Android telefona erişiminiz olduğu doğrulanır.
3. Paket adı `com.anadolurallisi.oyun` ilk yüklemeden sonra **değiştirilemez**. Farklı bir ad istiyorsanız ilk yüklemeden önce
   `android/app/build.gradle` içindeki `applicationId` değerini değiştirin.

4. Geliştirici adı: **Yelme**. Geliştirici sayfası simgesi `gorsel/yelme-512.png`. Marka sorgusu (TÜRKPATENT, sınıf 9, 41, 42) yapılmadan kesinleştirmeyin. Logo kuralları ve benzerlik taraması: [LOGO.md](LOGO.md).

## 2. Yükleme anahtarı

Anahtarı kendi bilgisayarınızda oluşturun, depoya koymayın, kimseyle paylaşmayın:

```sh
keytool -genkeypair -v -keystore ~/anahtarlar/anadolu-yukleme.jks -alias yukleme \
  -keyalg RSA -keysize 4096 -validity 10000
```

Dosyayı ve parolayı iki ayrı güvenli yerde yedekleyin. [Play Uygulama İmzalama](https://support.google.com/googleplay/android-developer/answer/9842756)
kullanıldığından asıl imza anahtarını Google saklar; yükleme anahtarı kaybolursa hesap sahibi Console'dan sıfırlama isteyebilir.

Yerelde: `android/keystore.properties.ornek` dosyasını `keystore.properties` adıyla kopyalayıp doldurun (git yok sayar).

GitHub Actions'ta (Settings > Secrets and variables > Actions):

| Gizli değer | İçerik |
|---|---|
| `YARIS_KEYSTORE_BASE64` | `base64 -w0 anadolu-yukleme.jks` çıktısı |
| `YARIS_KEYSTORE_PASSWORD` | depo parolası |
| `YARIS_KEY_ALIAS` | `yukleme` |
| `YARIS_KEY_PASSWORD` | anahtar parolası |

## 3. Paketi derleme

```sh
cd yaris && node sinama.js && for f in sinama/*.js; do node "$f" || break; done
cd android && ./gradlew testDebugUnitTest lintRelease bundleRelease
jarsigner -verify app/build/outputs/bundle/release/app-release.aab   # "jar verified." yazmalı
```

Ya da "Anadolu Rallisi" iş akışının `anadolu-rallisi-aab` yapıtını indirin. Play imzasız AAB kabul etmez.

## 4. Uygulamayı oluşturma

1. **Uygulama oluştur**; alanlar ve "Uygulama içeriği" formları: [FORMLAR.md](FORMLAR.md).
2. **Mağaza girişi**: `metin/` (Türkçe varsayılan, İngilizce çeviri), `gorsel/simge-512.png`, `gorsel/one-cikan-1024x500.png`, `ekran/`.
3. **Dahili test** kanalına AAB'yi yükleyin, kendi telefonunuzda Play'den kurup deneyin. Yayın öncesi raporunu (pre-launch report) okuyun:
   Google paketi gerçek cihazlarda çalıştırır.

## 5. Kapalı test koşulu

13 Kasım 2023'ten sonra açılan **kişisel** hesaplarda üretime geçmeden önce kapalı testte
[en az 12 kişi, kesintisiz en az 14 gün](https://support.google.com/googleplay/android-developer/answer/14151465) katılmış olmalı.
Ayrılıp dönen kişinin süresi baştan başlar.

1. Kapalı test kanalı açın, test kullanıcılarının e-posta listesini ekleyin, katılım bağlantısını yollayın. Pay bırakmak için 15-20 kişi çağırın.
2. Kullanıcılar oyunu gerçekten oynasın, geri bildirimlerini not edin. Testin yetersiz bulunması başvurunun geri çevrilme nedenidir.
3. 14 gün dolunca kontrol panelinden **üretim erişimi** için başvurun. İnceleme genellikle 7 gün ya da daha kısa sürer.

Bu nedenle yeni bir kişisel hesapla oyun en erken yaklaşık üç hafta sonra herkese açılabilir.

## 6. Üretim

Ülkeleri seçin, aynı AAB'yi üretime taşıyın, **aşamalı yayınla** (ör. %20) başlayın. Android vitals'ta çökme ve ANR oranını izleyip artırın.

## Güncelleme çıkarma

1. `yaris/surum.json`: `kod` her yüklemede artar (aynı kod ikinci kez kullanılamaz), `ad` oyuncunun gördüğü sürümdür.
2. `metin/surum-notu-*.txt` dosyalarını yenileyin.
3. Kayıt biçimi değiştiyse `kariyer.js` içinde sürüm yükseltme adımı ekleyin; eski sürümün üzerine kurup ilerlemenin durduğunu deneyin.
4. Derleyin, önce dahili teste, sonra üretime aşamalı yükleyin.

Asla değiştirmeyin: `applicationId` ve `AnaEtkinlik.KOKEN` (kayıtlar bu kökene bağlı).

## Takvim

| Tarih | Koşul | Durum |
|---|---|---|
| 31 Ağustos 2026'dan beri | [Yeni uygulama ve güncellemeler API 36 hedeflemeli](https://developer.android.com/google/play/requirements/target-sdk) | karşılanıyor |
| Nisan 2027 | [Oyunlarda en az 3 katlanabilir ekran görüntüsü](https://developer.android.com/blog/posts/elevating-game-quality-foldables-large-screens-google-play) | `ekran/katlanir/` |
| Ağustos 2027 | [Büyük ekran 3. düzey (Ready)](https://developer.android.com/games/large-screen/tier-3): 1:1, 10:9, 4:3, 16:10 tam ekran; bölünmüş ekran; açık katlanabilirde dikeye dönme | kısmen: pencere boyutu değişimi açık, dikeye dönme yok (uygulama yatay kilitli) |
| Ağustos 2027 (beklenen) | Hedef API'nin 37'ye yükselmesi | geçmiş yıllara göre tahmin |

## Cihaz deneme listesi

- [ ] Açılış, menü, yarış; ses var, çubuklar gizli, çentik düğmeleri kapatmıyor
- [ ] Geri tuşu: yarışta duraklatır, ana menüde arka plana geçer
- [ ] Ana ekrana dönünce ve arama gelince yarış durur, ses kesilir; dönünce kaldığı yerden sürer
- [ ] Uygulama kapatılıp açılınca kayıt durur; güncelleme sonrası da durur
- [ ] Titreşim, eğim kontrolü, paylaşma ve değerlendirme düğmeleri
- [ ] 90/120 Hz ekranda akıcılık; 15 dakikalık oyunda ısınma
- [ ] Uçak kipinde her şey çalışır
- [ ] Android 7-9 telefonda eski WebView uyarısı ya da oyun
