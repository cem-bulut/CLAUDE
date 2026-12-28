# Anadolu Rallisi

81 ilin her birinde ayrı pist, manzara ve simge bulunan çevrimdışı 3B arcade yarış oyunu. `index.html` çift tıklanınca tarayıcıda
açılır; derleme ya da sunucu gerekmez. Aynı dosyalar `android/` kabuğuyla Google Play paketine girer.

- Dört kip: yarış, eleme, zamana karşı (kendi hayaletinle), drift. Üç zorluk.
- On araç, üç parçada beşer yükseltme, yedi bölgeli kariyer, 30 başarım, günlük yarış. Reklam, satın alma ve ağ erişimi yok.
- Beş görüntü kademesi: oyun cihaza göre seçer, yarış sırasında çözünürlüğü kare hızına göre ayarlar.

| Belge | İçerik |
|---|---|
| [MIMARI.md](MIMARI.md) | Dosyalar, veri biçimleri, Oyun-Arayüz sözleşmesi, motor |
| [magaza/YAYINLAMA.md](magaza/YAYINLAMA.md) | Google Play'de yayımlama ve güncelleme adımları |
| [magaza/FORMLAR.md](magaza/FORMLAR.md) | Play Console form yanıtları |

## İçerik eklemek

- **Pist değiştirmek:** `araclar/pist-uret.js` içindeki il satırına `tohum` yazıp üreticiyi çalıştırın ya da `pistveri.js` noktalarını elle düzenleyin; sonra `node sinama/iller.js`.
- **İlin havası, vakti, bilgisi:** `iller.js` satırı. Yalnız o ile özgü renk ya da sis: `temalar.js` içinde `TEMA_OZEL`.
- **Simge ya da dekor:** `simgeler1.js` / `simgeler2.js` / `dekorlar.js`; biçim MIMARI.md'de.
- **Araç:** `garaj.js` içindeki `ARACLAR` satırı ve geometri işlevi; fiyatı değişirse `node sinama/kariyer.js`.
- **Zorluk:** `pist.js` sonundaki `ZOR` ve `rakipAyar`; sonra `node sinama/denge.js`.
- **Kayıt biçimi:** `kariyer.js` içinde sürümü artırıp göç adımı ekleyin; eski kayıtlar bozulmaz.

## Sınamalar

| Komut | Denetlediği |
|---|---|
| `node sinama.js` | Fizik, gürültü, normal haritası |
| `node sinama/iller.js` | 81 il ve pist: şema, geometri, 162 benzetimli yarış |
| `node sinama/motor.js` | Kalite seçimi, kare süresi denetçisi, veri uyumu |
| `node sinama/denge.js` | Acemi, orta ve usta sürücü benzetimiyle zorluk |
| `node sinama/kariyer.js` | Para, yıldız, kilit, kayıt ve göç |
| `node sinama/arayuz.js "" 640` | Bütün ekranlar, sahte motorla (Playwright gerekir; genişlik: 640, 844, 1280, 390, 960) |
| `node sinama/uctan.js` | Gerçek motorla ilk açılıştan sonuca (Playwright gerekir; `KIPLER=1` dört kip) |

Playwright başka yerdeyse `NODE_PATH` ile gösterin.
