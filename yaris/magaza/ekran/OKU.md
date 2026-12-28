# Ekran görüntüleri

Klasörlere PNG (24 bit, alfa kanalsız) ya da JPEG koyun, dosya başına en çok 8 MB. Sonra `node ../denetle.js` çalıştırın.

| Klasör | Boyut | Oran | Adet | Durum |
|---|---|---|---|---|
| `telefon/` | 1920x1080 (ya da 2560x1440) | 16:9 | 6 (en çok 8) | en az 2 zorunlu; oyunlarda öne çıkarılmak için 1080p ve üstü en az 3-4 |
| `katlanir/` | 2106x2106 | 1:1 | 1 | Nisan 2027'den itibaren üçü birlikte zorunlu |
| `katlanir/` | 2688x2016 | 4:3 | 1 | " |
| `katlanir/` | 2016x1260 | 16:10 | 1 | " |
| `tablet7/`, `tablet10/` | 2560x1600 | 16:10 | 4'er (aynı dosyalar olabilir) | isteğe bağlı, önerilir |

Kaynaklar: [ekran görüntüsü boyutları](https://developer.android.com/google/play/requirements/screenshots-android-cli),
[oyunlar için katlanabilir ekran koşulu](https://developer.android.com/blog/posts/elevating-game-quality-foldables-large-screens-google-play),
[önizleme öğeleri](https://support.google.com/googleplay/android-developer/answer/9866151).
Katlanabilir dış ekran için blog yazısı yatay oyunlarda 16:10 derken ekran görüntüsü kılavuzu dikey 10:16 yazıyor. Console yatayı
reddederse ancak oyun dikey düzeni gerçekten destekliyorsa 1260x2016 çekin.

Şimdiki dosyalar `cek.js` ile gerçek oyundan çekildi, sonra JPEG yapıldı (%93). Yenilemek için dosyanın başındaki kullanıma bakın.

Önerilen sıra ve ad (`01-` ile başlayan ilk görünür):

1. `01-kapadokya.jpg`: Nevşehir, gösterge açık, virajda drift
2. `02-istanbul.jpg`: İstanbul, gece
3. `03-rize.jpg`: yayla, sis ya da yağmur
4. `04-kar.jpg`: Kars ya da Erzurum, kar
5. `05-harita.jpg`: 81 il haritası
6. `06-garaj.jpg`: garaj

Kurallar: gerçek oyun içi görüntü kullanın. Görsele "en iyi", "1 numara", "ücretsiz", "reklamsız", fiyat, ödül, puan, Google Play
rozeti ya da "hemen indir" yazmayın. Görüntüler gerçek oyundan daha iyi görünecek biçimde değiştirilmemeli.
