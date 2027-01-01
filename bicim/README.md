# Biçim — tarayıcıda 3B modelleme

Blender'ın iş akışından esinlenen, tamamen tarayıcıda çalışan bir 3B modelleme, animasyon ve render aracı.
Kurulum, sunucu tarafı kod ya da internet bağlantısı gerekmez: three.js `vendor/` klasöründe yerel olarak gelir.

## Çalıştırma

ES modülleri `file://` üzerinden yüklenmediği için herhangi bir statik sunucu yeterlidir:

```bash
cd bicim && python3 -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın. Çalışmanız tarayıcıda otomatik kaydedilir (localStorage).

## Özellikler

| Alan | Neler var |
|---|---|
| Görünüm | Z-yukarı sahne, turntable yörünge, kaydırma, yakınlaştırma, Numpad görünümleri, perspektif/ortografik, kamera görünümü ve render karesi, eksen gizmosu, solan zemin ızgarası, 3B imleç, **yürüme kipi** (birinci şahıs gezinme: WASD + fare, çarpışma, yerçekimi, merdiven, uçma, dokunmatik; Shift+`) |
| Gölgeleme | Tel kafes, Katı (stüdyo ışığı), Malzeme önizleme (HDRI), Render önizleme (sahne ışıkları ve gölgeler), X-ışını |
| Nesne modu | Tıkla/kutu seçimi, G/R/S modal dönüşümler (eksen kısıtı, sayısal giriş, Ctrl ile adım), Taşı/Döndür/Ölçekle gizmoları, çoğalt, sil, gizle/göster, birleştir (Ctrl+J), dönüşümleri uygula, orijini geometriye taşı, düz/yumuşak gölgeleme |
| Ekle | Küp, düzlem, ızgara, daire, UV küre, ikoküre, silindir, koni, simit; nokta/güneş/spot ışık; kamera. “Son işlemi ayarla” paneliyle parametreler sonradan değişir |
| Düzenleme modu | Köşe/kenar/yüz seçimi, görünürlük duyarlı seçim, kutu seçimi, G/R/S, ekstrüzyon (E), içe kaydırma (I), **halka kesim (Ctrl+R)**, **pah ve yuvarlatma (Ctrl+B)**, **kenar döngüsü / yüz halkası seçimi (Alt+tık)**, **oransal düzenleme (O)**, bölme, yüz oluşturma (F), merkezde birleştirme (M), silme, normalleri çevirme, bağlıları seçme |
| Düzenleyiciler | Yüzey Bölümleme (Catmull-Clark), Ayna, Dizi, Kalınlaştır — sıralanabilir, açılıp kapatılabilir, kalıcı uygulanabilir |
| Malzeme | İlkeli BSDF benzeri: temel renk, metalik, pürüzlülük, ışıma, opaklık; vernik, kumaş parlaklığı (sheen), cam/su geçirgenliği ve kırılma, deri altı saçılımı; hazır malzemeler (Cam, Cilt, Kadife, Araba boyası, Su…) |
| Animasyon | Konum/dönüş/ölçek, malzeme rengi/ışıması/opaklığı, ışık rengi/gücü ve kamera lensi anahtar kareleri; geçiş türleri (Blender'daki gibi otomatik sınırlı Bezier, yumuşak, doğrusal, sabit, hızlanan, yavaşlayan, geri tepme, elastik, sekme); gürültü (Noise) düzenleyicisiyle el kamerası; yol boyunca hareket; ebeveyn–çocuk hiyerarşisi (Ctrl+P); zaman çizelgesi ve oynatma |
| Işın izleme | GPU'da ilerlemeli yol izleyici (BVH, GGX/VNDF, cam kırılması, yumuşak gölgeler, alan derinliği, À-Trous gürültü giderme); görünümde gerçek zamanlı ✦ kipi ve render motoru olarak — bkz. [ISIN.md](ISIN.md) |
| Render | 720p–**4K**, **60 fps** (doğrudan ya da 24→60 ara kare), PNG (F12) ve **video** (Ctrl+F12, WebCodecs ile kare-doğru WebM), kamera kesmeleri, başlık/alt yazı/karartma kartları, sis, gölgeler, prosedürel gökyüzü; **sinematik son işlem**: MSAA, hareket bulanıklığı, alan derinliği (bokeh), parlama (bloom), pozlama ve renk derecelendirme, vinyet, film greni |
| Betik | JavaScript API'si ile sahne kurma ve canlandırma (Render › Betik Çalıştır…), komut satırından başsız render: `node tools/render.mjs films/fener.js -o fener.mp4` — bkz. [BETIK.md](BETIK.md) |
| Dosya | Proje kaydet/aç (.json), glTF (.glb) ve OBJ içe/dışa aktarma, 100 adımlık geri al/yinele |

Tüm kısayollar uygulamada **F1** ile görülebilir.

## Örnek film: Fener

`films/fener.js` tamamen betikle kurulmuş 25 saniyelik bir kısa filmdir (gece, dönen deniz feneri,
iskeleye yanaşan tekne, beş kamera planı). İşlenmiş hâli: `films/fener.mp4`. Uygulamada
**Render › Örnek Film: Fener** ile açıp Boşluk ile önizleyebilir, Ctrl+F12 ile yeniden işleyebilirsiniz.

## Örnek film: Ateşböceği

`films/atesbocegi.js` 30 saniyelik bir karakter animasyonudur: alacakaranlıkta bir ormanda yalnız
oturan küçük yaratık Pıt, bir ateşböceğinin peşine düşer ve sonunda bütün sürüyü bulur. Sıkıştır/uzat,
hazırlık, yaylanarak yerleşme, göz takibi, anten için yay fiziği, alan derinliği ve hareket bulanıklığı
içerir. İşlenmiş hâli: `films/atesbocegi.mp4`. Kullanılan animasyon ilkeleri: [ANIMASYON.md](ANIMASYON.md).

## Örnek film: Filiz (60 fps)

`films/filiz.js` doğrudan 60 fps olarak canlandırılmış 24 saniyelik bir filmdir: sabah sisinde bir
orman çayırında Filiz bir kelebeğin peşine düşer. Yeniden kullanılabilir iki kütüphaneyi gösterir:
`films/lib/karakter.js` (göz kapakları, kornea, ifadeler, IK'lı yürüyüş döngüsü, sıçramalı bakış,
yay fiziği) ve `films/lib/doga.js` (rüzgârda dalgalanan çimen, çiçekler, orman, kayalar, polen).
İşlenmiş hâli: `films/filiz.mp4` (1920×1080, 60 fps).

## Örnek film: Bakış (gerçekçi insan, 60 fps)

`films/bakis.js`: tarama kalitesinde bir insan portresi. Taban ağ, iskelet, ağırlıklar ve ifade hedefleri
[MakeHuman](https://static.makehumancommunity.org/about/license.html) projesinin **CC0** lisanslı
varlıklarından `tools/mh2bicim.mjs` ile dönüştürülmüştür (`films/varlik/mh_erkek.json`). Deri dokuları,
gözler, saç, kaş, kirpik ve giysiler Biçim'de yordamsal olarak üretilir (`films/lib/gercek.js`, `films/lib/deri.js`).

Biçim'in **kendi insan tabanı** da var: `tools/insan/uret.mjs` SDF heykelden ağ, UV, iskelet, ağırlık, ifade şekilleri
ve yardımcı ağları dış varlık kullanmadan üretir (`films/varlik/bicim_erkek.json`, test `films/taban_test.js`). Şimdilik
MakeHuman tabanından daha kaba; varsayılan MakeHuman'dır.

## Örnek film: Anı (mimik ve jest, 60 fps)

`films/ani.js`: 13,5 saniyelik tek oyunculuk performansı. Dinleme, kaş selamı, düşünme, fark etme, içten
gülme, iç çekme ve onay. İfadeler `films/lib/mimik.js` ile zamanlanır: hızlı açılış, yavaş kapanış, sol/sağ
asimetri, otomatik kırpma, göz-baş eşgüdümü, nefes. Dişler, ifade kırışıklıkları ve Kajiya-Kay saç
gölgelendirmesi içerir. İşlenmiş hâli: `films/ani.mp4`.

## Örnek film: Otomobilin Hikâyesi (belgesel, 5 dk)

`films/otomobil.js` + `films/otomobil_mekanizma.js`: 1769 buharlı arabadan 2030 otonom araca on otomobil.
Her araç dönem yolunda sürülür, ardından karanlık stüdyoda röntgen gövdeyle **nasıl çalıştığı** gösterilir
(buhar kazanı, dört zamanlı motor, planet vites, hidrolik fren, V8, diferansiyel, ABS, hibrit güç bölüşümü,
elektrik motoru, lidar). Türkçe seslendirme, sözcüğe bağlı 3B etiketler ve krank açısından türetilen motor sesleri
içerir. Araçlar `tools/araba/` ile SDF'den üretilir; kurgu `films/otomobil_kurgu.js`, ses `films/otomobil_ses.mjs`,
birleştirme `tools/ses/kurgu.mjs`. İşlenmiş hâli: `films/otomobil.mp4` (1080p30), kontak sayfası `films/otomobil_kontak.jpg`.

## Tasarım yarışması: masa lambası

20 ajan aynı nesneyi farklı üsluplarda modelledi; raporları uygulamayı iyileştirmek için kullanıldı. Birinci:
`films/yarisma_12.js` **Kazan Dairesi** (steampunk). Sonuçlar, karşılaştırma ve çıkan düzeltmeler: [YARISMA.md](YARISMA.md).

## Kod yapısı

- `index.html`, `style.css` — arayüz düzeni (üst menü, araç çubuğu, görünüm, sahne ağacı, özellikler, zaman çizelgesi)
- `js/polymesh.js` — çokgen mesh veri yapısı, ilkel şekiller, düzenleyiciler ve düzenleme modu işlemleri (halka, döngü, halka kesim, pah).
  Birim testleri: `node --import ./tools/test/kanca.mjs tools/test/polymesh_test.mjs`
- `js/viewport.js` — görünüm kamerası ve eksen gizmosu
- `js/walk.js` — yürüme kipi: birinci şahıs gezinme, BVH ışınlarıyla çarpışma, basamak çıkma
- `js/app.js` — sahne, seçim, dönüşümler, arayüz panelleri, animasyon, render, dosya işlemleri, betik API'si (`window.bicim.api`)
- `js/pathtracer.js` — GPU yol izleyici ve À-Trous gürültü giderici (bkz. [ISIN.md](ISIN.md))
- `js/post.js` — son işlem: MSAA, hareket bulanıklığı birikimi, alan derinliği, bloom, renk derecelendirme
- `js/webm.js` — WebCodecs video kodlayıcı ve küçük WebM yazıcı
- `tools/render.mjs` — komut satırı render aracı (Playwright + ffmpeg)
- `films/` — betikle yapılmış örnek filmler ve çıktıları; `films/lib/` karakter ve doğa kütüphaneleri; `films/test/` ışın izleme deney sahneleri
- `CLAUDE.md` — bu projede çalışacak yapay zekâ asistanı için bilgi tabanı ve çalışma yöntemi
- `vendor/` — three.js r187, three-mesh-bvh 0.10.1 ve kullanılan eklentiler (MIT lisansı, `vendor/LICENSE*`)
