# Tasarımcı 12 — "Kazan Dairesi" (steampunk eklemli masa lambası)

## 1. Tasarım
- **Fikir**: Viktorya dönemi kazan dairesi aleti gibi bir lamba: bakır gövde, pirinç donanım, dişli eklemler,
  manometreli taban, karşı ağırlıklı üst kol, tel kafesli abajurdan sarkan filamanlı Edison ampulü.
- **Ölçüler**: taban Ø 216 mm × 46 mm (merkez y = 0,06); alt eklem z = 88 mm, dirsek z = 395 mm, baş eklemi z = 465 mm
  (toplam ≈ 0,49 m). Alt kol ≈ 316 mm, üst kol ≈ 260 mm + 85 mm karşı ağırlık uzantısı. Abajur: boyun Ø 48, ağız Ø 148 mm,
  boy 110 mm, eksen 20° öne eğik. Işık havuzu tabanın önüne düşüyor.
- **Parçalar**: keçe ayak; basamaklı bakır kaide (20 + 16 perçin, pirinç şerit); pirinç döner göbek; bakır çatal yanakları;
  alt eklemde 26 dişli pirinç dişli + 13 dişli bakır pinyon + kurma kolu (ahşap saplı); manometre (pirinç çerçeve, kadran
  çizgileri, kırmızı sınır yayı, ibre, cam); ikiz pirinç alt kol çubukları, kelepçeler, iki yanda bakır helis yay ve kancaları;
  dirsekte 24 dişli bakır dişli + 11 dişli pirinç ara pinyon, altıgen somunlar, kelebek vida; ikiz üst kol, tırtıl bilezikli
  pirinç karşı ağırlık; baş ekleminde 16 dişli dişli ve çatal; çan profilli bakır abajur (iç yüzü krem emaye, kıvrık pirinç
  ağız, perçin halkası + dikiş perçinleri, havalandırma lamelleri, tepe topuzu); pirinç duy, bakır vida dişi; ST64 Edison
  ampulü (amber cam, iç sap, 8 kollu "kafes" ışıyan filaman, destek telleri); 6 telli pirinç koruma kafesi; örgülü kumaş
  kablo (kollar boyunca, kelepçeli) ve tabandan rakorla çıkıp masada kıvrılan kablo; tabanda döner şalter.
- **Malzemeler**: bakır `#8e3f1c` metal 0,9 rough 0,27 clearcoat + `surf: metal`; pirinç `#b98d3c` metal 0,86; demir mil/somun;
  emaye; kumaş kablo (sheen + `surf: fabric`); amber cam (opacity 0,13); filaman emissive 12.
- **Işık**: abajur içinde spot (45 W, #ffb468, 80°, gölgeli) + ampul içinde zayıf nokta ışık (gölgesiz).

## 2. Yöntem
- Tamamı `films/lib/mekanizma.js` kiti (`kit(api, kök)`) üzerinden `api.raw` + three.js geometrisi: `LatheGeometry`
  (kaide, abajur, duy, ampul, karşı ağırlık, manometre; kendi `fillet()` yardımcımla köşeleri yuvarlatılmış profiller),
  `K.gear` (dişliler), `K.bar` (çubuklar, teller), `K.torus` (bilezikler, ağız kıvrımı), `TubeGeometry` (kablo, helis yay,
  ampul dişi, kafes telleri, filaman), `ExtrudeGeometry` + bevel (çatal yanakları), altı kenarlı silindir (somunlar),
  yarım küre (perçinler). Yerel eksen hizalama `K.add(..., {axis: vektör})`. polymesh kullanmadım (dönel parçalar lathe ile daha temiz).
- 10 render denemesi (kuyruk), her birini kırpıp büyüterek inceledim; ışık hatasını `console.error` ile ışığın dünya konumunu
  günlüğe yazdırarak buldum.

## 3. Yaşadığım sorunlar
1. **Spot ışık nesnenin 1 m gerisinden yanıyor (en önemli).** Lamba ışığı masada havuz oluşturmadı; gücü 200 W'a çıkarınca
   ışık tabanı ve kolları üstten aydınlattı, gölge açıkken abajurun altında koyu bir disk (abajurun gölgesi) çıktı.
   `console.error` ile `SP.userData.light.getWorldPosition()` yazdırınca ışığın verdiğim noktanın tam 1,000 m gerisinde
   (eksen boyunca) olduğu çıktı. Neden: `js/app.js` `buildLight()` içinde `new THREE.SpotLight(...)` yapıcısı
   `position.copy(Object3D.DEFAULT_UP)` yapıyor; uygulama `DEFAULT_UP = (0,0,1)` olduğu için ışık çocuğu yerel (0,0,1)'de kalıyor
   (güneş için konum ayrıca ayarlanıyor, spot için ayarlanmıyor). Büyük sahnelerde fark edilmez ama masa lambası gibi
   yakın ışıklarda tamamen bozuluyor. Çözüm: ışık nesnesini `p: LP + d` (1 m ileri) koyup hedefi aynı eksende verdim.
2. Düşük güçte (14 W) havuz görünmüyordu; (1) yüzünden ışık 1,3 m uzaktaydı. Düzeltmeden sonra 45 W yeterli.
3. Nokta ışığın gölgesi varsayılan olarak **açık** (`createObject` `shadow: true`); ampul içi parıltı ışığını `shadow: false`
   yapmak gerekti, aksi hâlde kendi camı/filamanı içinde gölge haritası harcıyor.
4. Render çıktısı 640×360 (üçlü birleşik 1920 geniş); perçin, kadran çizgisi gibi ayrıntılar zor seçiliyor, inceleme için
   PIL ile kırpıp büyütmek gerekti.
5. Ölçü doğrulaması yok: parçaların konumlarını elle hesapladım (ör. kafesin ampul ucuna göre konumu bir kez yanlış çıktı,
   `tipZ` hesabı). Sahnede ölçü/sınır kutusu yazdıran bir yardımcı işe yarardı.
6. `K.torus` `arc` verildiğinde yayın başladığı açı eksen hizalamasından sonra denetlenemiyor (manometre sınır yayı).

## 4. Uygulama için öneriler (önem sırasıyla)
1. **`js/app.js` `buildLight()`**: spot (ve nokta) ışık için `light.position.set(0, 0, 0)` ekleyin; SpotLight yapıcısı
   `DEFAULT_UP=(0,0,1)` yüzünden ışığı 1 m geri itiyor. Var olan sahnelerdeki spotlar 1 m öne kayacağı için gerekirse
   eski davranışı bir bayrakla koruyun.
2. `createObject` ışık varsayılanında nokta ışık için `shadow: false` (ya da belgede açıkça yazın); küçük dolgu/parıltı
   ışıkları gereksiz gölge haritası üretiyor.
3. Spot gölge kamerasının `near` değeri (three varsayılanı 0,5 m) yakın ışıklar için `light.shadow.camera.near` olarak
   ayarlanabilir olsun (ör. `shadowNear`); masa lambası ölçeğinde ışık–masa mesafesi 0,33 m.
4. `api.raw`/kit için hazır **lathe** yardımcısı (`K.lathe(profil, mat, {dir, fillet})`), köşe yuvarlatmalı; dönel endüstriyel
   parçaların çoğu bununla yapılıyor.
5. Ölçü denetimi: `api.bounds(nesne|kök)` → dünya sınır kutusu (yarışma sınırı ≤0,45×0,45×0,65 gibi kontroller için).
6. `K.torus` için `arcStart` (yay başlangıç açısı) ve `K.add` için ikinci yön vektörü (`up`) desteği.
7. `render.sh`/`render.mjs` için `--crop x,y,w,h --zoom` gibi bir ayrıntı görünümü ya da yarışma kameralarının yanında bir
   yakın plan kamerası; 640×360'ta ince işçilik değerlendirilemiyor.
8. BETIK.md'ye "spot ışığın gerçek konumu" ve "nokta ışık varsayılan gölgeli" notları.

## 5. Öz değerlendirme
- **Güçlü**: üslup çok net (bakır/pirinç ayrımı, perçinler, üç dişli eklem, manometre, karşı ağırlık, tel kafes, filamanlı
  Edison ampulü); masada sıcak ışık havuzu ve kolların gölgesi; yuvarlatılmış profiller; kablo ayrıntısı; üç kamerada da
  okunaklı siluet.
- **Zayıf**: bakır yüzey biraz tekdüze (patina/leke yok); 640×360'ta yay ve ince dişliler seçilmiyor; yan görünüşte ışık
  havuzu zayıf; malzemelerde gerçek doku haritası yok.
- Render sayısı: 10. En iyi deneme: `deneme10.png` (= `final.png`).
