# Tasarım yarışması: eklemli masa lambası

20 ajan aynı nesneyi, özgün bir **eklemli masa lambasını**, Biçim'in betik API'siyle tasarladı. Her ajana ayrı bir üslup verildi.
Herkes aynı stüdyoda, aynı ışıkla ve aynı üç sabit kamerayla çalıştı (`films/lib/yarisma.js`). Render'lar en çok 2 paralel
kuyruktan geçti (`tools/yarisma/render.sh`). Her ajan yaşadıklarını bir raporla bildirdi. Raporlar uygulamayı iyileştirmek için
kullanıldı; ardından bütün girişler düzeltilmiş uygulamayla aynı koşulda yeniden render edildi.

![Kontak sayfası](docs/yarisma/kontak.jpg)

## Sonuç

| Sıra | No | Ad | Üslup |
|---|---|---|---|
| 🥇 1 | 12 | **Kazan Dairesi** | Steampunk: bakır ve pirinç, dişli eklemler, manometre, karşı ağırlık, tel kafesli Edison ampulü ([rapor](docs/yarisma/rapor_12.md)) |
| 🥈 2 | 09 | Pıtırcık | Çocuk odası: tombul parlak plastik, nane/sarı/mercan |
| 🥉 3 | 05 | Ziggurat | Art deco: basamaklı siyah emaye ve pirinç, içten yanan amber kuşak |
| 4 | 16 | Kamara | Denizcilik: zeytin yeşili, pirinç kafes (masada kafes gölgesi) |
| 5 | 19 | Zanaatkâr | El zanaatı: ceviz, dikişli deri sargılar, pirinç menteşe |

Kazananın ışın izlenmiş karesi (1280×720, 128 örnek, llvmpipe'ta 17 dk; ışın izleyici `surf` dokularını değil temel rengi
kullandığı için masa düz görünür, abajurdaki parıltı noktaları gürültüdür):

![Kazan Dairesi, ışın izleme](docs/yarisma/kazanan_isin.png)

Diğer girişler: 01 Dökümhane, 02 Kreis, 03 Lys, 04 Comet, 06 Çizgi, 07 Pergel (mimar), 08 Tezgâh, 10 Take-no-akari,
11 Hale, 13 Kalıp, 14 Kemik, 15 Aurelia, 17 Zikzak, 18 Lupa, 20 PERGEL. Betikler `films/yarisma_NN.js`; kazanan Render menüsünde
"Örnek Model" olarak açılır.

Render (1280×720, üç kamera):

```bash
tools/yarisma/render.sh films/yarisma_12.js /tmp/k12
```

## Raporlardan çıkanlar

| Bulgu | Kaç ajan | Yapılan |
|---|---|---|
| Spot ışık nesnenin 1 m gerisinden yanıyor (three `DEFAULT_UP` = Z) | 17 | `buildLight` düzeltildi, `tools/test/isik_test.mjs` |
| Spot gölge kamerası `near` 0,5 m: yakın gölge yok / havuzda koyu disk | 14 | varsayılan 0,02 m; `shadowNear/Far/Bias`, `normalBias`, `shadowMap` |
| Torna/boru/yay her ajan kendisi yazdı; `LatheGeometry` ters profilde kapkara | 12 | `api.lathe` (yön bağımsız), `tube`, `spring`, `box`, `between` |
| Teşhis için 3 kare beklemek pahalı; 6 ajan kuyruğu atladı | 10 | `--kare`, `--kirp`, `--info`, `console.log` günlükte, bekleme süresi |
| 640×360 ayrıntıyı yutuyor | 8 | kuyruk varsayılanı 1280×720 |
| Ölçü denetimi yok | 5 | `api.bounds`, `--info` |
| `side: 'double'`, opak nesnede `receiveShadow` yok; bilinmeyen seçenek sessiz | 4 | eklendi; uyarı günlüğe düşer |
| Pahlı kutuda `smooth: true` düz yüzü büküyor | 1 | `smooth: 35` (otomatik yumuşatma) |
| Ahşap damar yönü, toz yüksekliği; beton/mermer/fırçalanmış metal yok | 5 | `surf.axis/offset/dustTop`; `concrete`, `marble`, `brushed` |
| AgX doygun renkleri pastelleştiriyor | 1 | `post({toneMap: 'neutral'})` |

Açık kalanlar (yol haritası): alan/şerit ışık, ışık dışlama (*light linking*), kâğıt gibi ışık geçiren ince malzeme, kenar aşınması
kaplaması, yumuşak raster gölge (PCSS/VSM), parçaları kaynaştıran yumuşak birleşim, nesne başına bloom sınırı.

## Adil yeniden render

Hatayı telafi eden girişlerden (ışığı 1 m ileri koyan 03, 05, 12, 14, 16) telafi kaldırıldı. Gücü hatalı koşulda ayarlayan
girişlerde (01, 02, 04, 08, 11, 13, 15, 17, 18) `sahne(api, {eskiIsik: true})` lamba spotunun gücünü (d / (d + 1))² ile ölçekler:
masadaki havuz merkezinin aydınlığı tasarımcının ayarladığı gibi kalır. Sahne ışıklarının gücü de aynı ölçüyle düzeltildi,
kameralar lambaya yaklaştırıldı.

## Ders

Aynı hatayı her ajan ayrı ayrı 4–7 render harcayarak buldu. Çok ajanlı bir çalışmada ortak bir "bilinen sorunlar" kanalı
(ilk bulanın herkese duyurduğu) ve baştan verilen teşhis araçları toplam maliyeti büyük ölçüde düşürür.
