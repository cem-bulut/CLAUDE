# Tara3D – Telefon kamerasıyla 3B tarama (Android)

Tara3D, telefonun kamerası ve Google ARCore'un derinlik algılamasıyla bir **objenin**, bir **kafanın** veya
**yüzünüzün** renkli/dokulu 3B modelini telefonda oluşturur ve istediğiniz formatta dışa aktarır.

Hazır APK: [`dist/Tara3D-1.0.0.apk`](dist/Tara3D-1.0.0.apk) (imzalı release, ~2 MB, Android 7.0+, arm64/armv7).

## Modlar

| Mod | Kamera | Nasıl çalışır | Çıktı |
|---|---|---|---|
| **Obje tara** | Arka | Masadaki objeye dokunup kutuyu boyutlandırın, etrafında dolaşın. Derinlik kareleri TSDF hacminde birleştirilir. | Kapalı, renkli mesh; masa yüzeyi otomatik kesilir |
| **Kafa tara** | Arka | Kişi sabit oturur, başka biri telefonla etrafında döner. | 360° kafa/omuz mesh'i |
| **Yüz tara (selfie)** | Ön | ARCore Augmented Faces yüz mesh'i (468 nokta) 2 seviye Loop alt bölümlemeyle ~7.500 noktaya çıkarılır; her kare GPU'da 2048² doku haritasına en iyi açıdan pişirilir. | Fotogerçekçi dokulu yüz maskesi |

Tarama sırasında: canlı nokta bulutu önizlemesi, açı kapsama radarı, mesafe/hız uyarıları, bulanık kare elemesi,
duraklat/devam.

## Dışa aktarma formatları

| Format | İçerik | Nerede açılır |
|---|---|---|
| **GLB (glTF 2.0)** | Tek dosya; vertex renkleri veya gömülü JPEG doku | Blender, Windows 3B Görüntüleyici, Sketchfab, web, AR |
| **OBJ + MTL + JPG** | Dokulu ise ZIP içinde | Hemen her 3B program |
| **PLY** (binary) | Vertex renkli mesh | MeshLab, CloudCompare, Blender |
| **STL** (binary) | Yalnızca geometri, varsayılan mm | 3B yazıcı dilimleyicileri |
| **Fotoğraf seti** | Keskin kareler + kamera pozları: COLMAP `sparse/0` (cameras/images), nerfstudio `transforms.json`, `points3D.ply` | COLMAP, Meshroom, RealityScan, nerfstudio / Gaussian Splatting |

Dışa aktarırken üçgen sayısı (orijinal, 500k … 20k, QEM sadeleştirme), birim (m/cm/mm) ve
**fotoğraflardan doku haritası** (2048² veya 4096²) seçilebilir. Dosya *İndirilenler/Tara3D* klasörüne kaydedilir
veya doğrudan paylaşılır.

## Teknik özet

- **Füzyon:** KinectFusion tarzı projektif TSDF (160³ / 224³ / 288³ voksel; 40 cm kutuda ≈1,4–2,5 mm voksel),
  ARCore ham derinlik + güven haritası ile yumuşatılmış derinliğin hibriti, uçan piksel filtresi, anchor'a göre
  sabit koordinat sistemi.
- **Yüzey:** Surface Nets iso-yüzey çıkarımı → zemin düzlemi tespiti/kesimi → küçük parça temizliği →
  Taubin yumuşatma → normaller.
- **Renk:** Anahtar karelerden yazılım z-buffer ile görünürlük kontrollü vertex renk projeksiyonu;
  dışa aktarmada üçgen başına görüş seçimi + komşu tutarlılığı + pozlama dengelemesiyle doku atlası pişirme.
- Çekirdek algoritmalar saf Kotlin'dir (`core/`) ve sentetik sahne testleriyle doğrulanır
  (ör. 10 cm küre: ortalama yüzey hatası 0,12 mm; GLB çıktıları Khronos glTF Validator'da 0 hata).

## Gereksinimler ve sınırlamalar

- **ARCore destekli cihaz** gerekir; ilk açılışta *Google Play Services for AR* yüklenmesi istenebilir.
- Telefonda mesh oluşturmak için cihazın **ARCore Depth API**'yi desteklemesi gerekir (son yıllardaki çoğu
  orta/üst segment Android). Desteklemeyen cihazlarda uygulama fotoğraf seti modunda çalışır: kareler ve
  pozlar kaydedilir, model bilgisayarda fotogrametriyle üretilir.
- Telefon derinliği tipik olarak 1–3 mm ölçeğinde detay verir; gözenek/saç teli seviyesinde "ultra" detay için
  fotoğraf setini bilgisayarda COLMAP/RealityScan/Gaussian Splatting ile işleyin.
- Parlak, şeffaf, tamamen siyah veya desensiz yüzeyler ve hareket eden kişiler zor taranır.
- Yüz modu yalnızca yüz maskesini (alın–çene) çıkarır; tam kafa için *Kafa tara* modunu kullanın.
  Ön kamerada sağ/sol ters görünürse sonuç ekranındaki **Aynala** düğmesini kullanın.
- Uygulama bu ortamda gerçek bir telefonda denenmemiştir: algoritmalar birim testleriyle, ekranlar ve
  dışa aktarma Robolectric testleriyle doğrulanmıştır; kamera/ARCore kısmı cihazda test edilmelidir.

## Derleme

JDK 17+ ve Android SDK (platform 35, build-tools 35) gerekir.

```bash
cd Tara3D
echo "sdk.dir=/path/to/android-sdk" > local.properties
./gradlew :app:testDebugUnitTest      # çekirdek + arayüz testleri
./gradlew assembleDebug               # app/build/outputs/apk/debug/app-debug.apk
```

İmzalı release için kendi anahtarınızı oluşturup `keystore.properties` dosyasına yazın (git'e eklenmez):

```bash
keytool -genkeypair -keystore ~/tara3d.jks -alias tara3d -keyalg RSA -keysize 3072 -validity 10000
cat > keystore.properties <<'P'
storeFile=/home/kullanici/tara3d.jks
storePassword=...
keyAlias=tara3d
keyPassword=...
P
./gradlew assembleRelease             # app/build/outputs/apk/release/app-release.apk
```

Not: `dist/` içindeki APK tek seferlik bir anahtarla imzalandı. Kendi anahtarınızla derlediğiniz bir sürümü
yüklemeden önce eskisini kaldırmanız gerekir (taramalar uygulamayla birlikte silinir; önce dışa aktarın).

## Proje yapısı

```
app/src/main/java/com/tara3d/scanner/
  core/        TSDF, Surface Nets, mesh işlemleri, QEM sadeleştirme, rasterizer, doku pişirme, Loop alt bölümleme
  core/export/ GLB, OBJ, PLY, STL, COLMAP/NeRF yazıcıları
  ar/          ARCore oturumu, kamera arka planı, kutu/nokta çizimi
  scan/        Obje/kafa tarama ekranı, füzyon motoru, işleme hattı
  face/        Selfie yüz tarama ve GPU doku pişirme
  result/      3B görüntüleyici, dışa aktarma ekranı
  storage/     Tarama kütüphanesi (mesh + anahtar kareler)
```
