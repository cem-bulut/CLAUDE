# Anadolu Rallisi

Tarayıcıda çalışan 3B arcade yarış oyunu. `index.html` dosyasını çift tıklayarak açın; derleme ya da sunucu gerekmez.

| Dosya | İçerik |
|---|---|
| `pist.js` | Pist verisi, araç fiziği, çarpışma, yapay zekâ (grafikten bağımsız) |
| `dunya.js` | Gökyüzü, arazi, yol, dekor, araç modeli, parçacıklar |
| `gurultu.js` | Tohumlu Perlin, fBm, sırtlı gürültü, alan bükme ve dikişsiz doku |
| `kabartma.js` | Normal, pürüzlülük ve oyuk örtülmesi haritası üretimi; asfalt, bariyer, bordür, bina, kaporta |
| `golge.js` | Yumuşak güneş gölgesi (PCSS), yakın ve uzak kademe; yüzey altı saçılması |
| `kontur.js` | Fresnel kontur ışığı |
| `ayna.js` | Islak yol için düzlemsel yansıma |
| `kostik.js` | Su kostiği, göl ve dere yüzeyi |
| `parlama.js` | Işıyan yüzeylerin parlaması (bloom) |
| `sis.js` | Hacimsel sis, güneş huzmeleri, lamba ve far ışığı |
| `ortulme.js` | Ekran uzayı ortam örtülmesi (SSAO), HDR birleştirme ve ACES ton eşleme |
| `ses.js` | WebAudio ile sentezlenen motor, efekt ve 9/8'lik müzik |
| `oyun.js` | Oyun döngüsü, girdiler, kamera, gösterge, menü |
| `sinama.js` | `node sinama.js`: pist geometrisi, yarış akışı, gürültü ve normal haritası sınaması |

Yeni pist için `pist.js` içindeki `PISTLER` listesine kontrol noktaları, `dunya.js` içindeki `TEMALAR` nesnesine
aynı kimlikle bir tema ekleyin ve sınamayı çalıştırın. `index.html?oto` adresinde aracı yapay zekâ sürer (sınama için).
