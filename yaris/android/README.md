# Android paketi

`yaris/` klasöründeki oyunu tam ekran WebView içinde çalıştıran küçük Java uygulaması. İnternet izni yoktur.

```sh
export ANDROID_HOME=/opt/android-sdk   # platforms;android-36, build-tools;36.0.0 ve JDK 17+ gerekir
./gradlew assembleDebug                # app/build/outputs/apk/debug/app-debug.apk (kimliği ...oyun.deneme)
./gradlew bundleRelease                # app/build/outputs/bundle/release/app-release.aab
./gradlew testDebugUnitTest lintRelease
```

- **Sürüm** `../surum.json` dosyasından okunur (`ad` görünen sürüm, `kod` her yüklemede artan tam sayı).
- **Web dosyaları** her derlemede `webKopyala` göreviyle `assets/oyun` altına kopyalanır. `android`, `magaza`, `sinama`,
  `araclar`, `*.md`, `sinama.js` ve gizli dosyalar girmez. `index.html` eksik dosya ya da dış adres gösterirse derleme uyarır.
- **İmza** `keystore.properties` (örneği `keystore.properties.ornek`) ya da `YARIS_KEYSTORE`, `YARIS_KEYSTORE_PASSWORD`,
  `YARIS_KEY_ALIAS`, `YARIS_KEY_PASSWORD` ortam değişkenlerinden okunur; yoksa çıktı imzasızdır. Ayrıntı: `../magaza/YAYINLAMA.md`.
- **Köken** `https://appassets.androidplatform.net` sabittir. `localStorage` kaydı ona bağlıdır; değiştirmek bütün kayıtları siler.
- **Köprü** sözleşmesi `../MIMARI.md` içindedir. `cihaz()` içindeki `ram` GB cinsindendir. `geri` olayı iptal edilebilir:
  arayüz `preventDefault()` çağırmazsa uygulama arka plana gider.
- Çizim süreci çökerse sayfa bir kez `?kurtarma` ile yeniden açılır; bir dakika içinde ikinci çökmede uyarı gösterilir.
- **Simge** kaynağı `../magaza/gorsel/simge.svg`; `drawable/simge_on.xml` ve `simge_tek.xml` aynı çizimdir. PNG'ler
  `node ../magaza/gorsel/uret.js` ile üretilir.
