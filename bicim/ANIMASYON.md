# Biçim'de animasyon zanaatı

Bu not, Blender eğitimlerinden ve klasik animasyon kaynaklarından derlenen ilkelerin
Biçim'de **somut olarak nasıl uygulandığını** anlatır. Örneklerin çoğu
[`films/atesbocegi.js`](films/atesbocegi.js) filminden alınmıştır; API ayrıntıları
[BETIK.md](BETIK.md) dosyasındadır.

## 1. Eğriler: hareketin dokusu

Blender'da yeni anahtarlar varsayılan olarak **Auto Clamped** Bezier tutamaçlarıyla gelir:
eğri anahtarlardan yumuşakça geçer ama tepe ve çukurlarda **aşma (overshoot) yapmaz**.
Biçim'in varsayılan geçişi `auto` aynı şeyi yapar (sınırlı Hermite eğimleri). Sonuç:

- Aynı değerde iki anahtar = **tutuş** (hold); nesne kıpırdamaz.
- Ara anahtarların hızı komşularına göre ayarlanır; köşeli "robot" hareket oluşmaz.
- Bilerek aşma istendiğinde `ease: 'back'` ya da ayrı bir aşma anahtarı koyun.

`linear` yalnızca mekanik hareket (dönen fener, sabit hızlı kamera) için; `constant`
ani değişimler (ışık anahtarı, göz kırpması kapanışı) için uygundur.

## 2. Klasik ilkeler ve karşılıkları

| İlke | Ne demek | Biçim'de |
|---|---|---|
| **Sıkıştır & uzat** | Esnek gövde hızlanırken uzar, çarpınca basılır; **hacim korunur** | `s: [1/√k, 1/√k, k]` — dikey ölçek `k` iken yataylar `1/√k`. Pivotu ayakların altına koyun (gövdeyi bir `empty` içine yerden yukarı yerleştirin) ki basılma yerden olsun |
| **Hazırlık** | Her eylemden önce ters yönde küçük hareket | Zıplamadan 3–4 kare önce `0.8` sıkışma; fark etmeden önce `0.9` çökme, sonra `1.16` uzama |
| **Eylem → tepki** | Hazırlık–eylem–yerleşme üçlüsü | İnişte `0.76` basılma → `1.08` geri yaylanma → `0.97` → `1.0` (bkz. `hop()`) |
| **Yay (arc)** | Canlılar düz çizgide değil kavislerde hareket eder | Zıplama yörüngesi `4·h·t·(1−t)` parabolü; gezinen nesneler için `api.path()` (Catmull-Rom) |
| **Yavaş giriş/çıkış** | Hız uçlarda düşük, ortada yüksek | `auto`/`inout`; yol hareketinde `speed: 'ease'` |
| **Takip & çakışan hareket** | Uzantılar gövdeden sonra durur | Anten, kökün ivmesinden beslenen **sönümlü yay** ile hesaplanır (her karede ikinci geçiş) |
| **İkincil hareket** | Ana eylemi destekleyen küçük hareketler | Nefes (gövdede ±%1.5 ölçek), göz kırpma, gözbebeği sıçramaları |
| **Zamanlama** | Kare sayısı ağırlığı ve duyguyu belirler | Büyük zıplama 17–19 kare havada; yorgun/küçük zıplama 11–14 kare |
| **Sahneleme** | Seyirci neye bakacağını hemen anlamalı | Tek odak noktası; karakter siluetinin arka planla ayrışması (kontur ışığı) |
| **Abartı** | Gerçekçiden biraz fazlası okunur | Şaşkınlık uzaması `1.16`; ölçeklerin ±%25'i aşmamasına dikkat |
| **Çekicilik** | Sevimli, okunur tasarım | Büyük kafa/gövde oranı, iri gözler, göz parıltısı (catchlight) |

### Gözler canlılığı taşır
- **Bakış hedefi**: gözbebeklerini her karede ilgi nesnesine çevirin, ama hedefe anında değil
  **sıçrayarak** (saccade) gidin: `göz = lerp(göz, hedef, 0.45)`.
- **Kırpma**: 2–4 saniyede bir, düzensiz aralıklarla; 2 kare kapanış, 1 kare kapalı, 3 kare açılış.
  Bakış yönü değişirken kırpmak doğal görünür.
- Yakın planda kafayı çok çevirmeyin: gövde en fazla ±35° dönsün, gerisini gözler yapsın.

### Prosedürel ikinci geçiş
Anahtarlar kurulduktan sonra her kare için hesaplanıp anahtar olarak yazılan hareketler
(göz takibi, anten yayı) elle anahtarlamaktan hem daha tutarlı hem daha "fiziksel" görünür:

```js
for (let f = S; f <= E; f++) {
  const a = rootAcc(f);                 // kökün ivmesi
  vel += (-k * ang - c * vel - a * g);  // yay + sönüm + ataletsel itiş
  ang += vel;
  api.key(anten, f, { rot: [ang.x, ang.y, 0], ease: 'linear' });
}
```

## 3. Kamera dili

- **Kuruluş planı** ile başlayın (geniş, yavaş hareket), sonra karaktere yaklaşın; her
  kesmede ölçek ya da açı belirgin değişsin (30° kuralı), aksi halde "zıplama kesmesi" olur.
- **Üçte bir kuralı**: karakteri kadrajın üçte birine, bakış yönünde boşluk bırakarak koyun.
- **Kamera hareketi motive olsun**: karakteri takip eden yavaş kaydırma; boşuna dönen kamera yok.
- **El kamerası**: Blender'da F-eğrisine *Noise* düzenleyicisi eklemek ya da Camera Shakify
  eklentisi kullanmak yaygın yöntemdir. Biçim'de `api.shake(kam, {rot:[0.3,0.2,0.15], freq:0.05})` —
  çok küçük genlik, düşük frekans. Büyük titreme yalnızca darbe anlarında.
- **Alan derinliği**: yakın planda `fstop` 1.8–2.8, odağı karakterin gözüne bağlayın
  (`dof(kam, {focus: göz})`); geniş planlarda kapalı.
- Kesmeler `api.cut(kare, kamera)` ile; her planın süresi en az ~2 saniye olsun.

## 4. Işık ve renk

- **Üç nokta**: anahtar (yön ve gölge), dolgu (gölgeleri açar, anahtarın ~%20–40'ı),
  **kontur/rim** (siluetin arkadan aydınlanıp arka plandan ayrılması). Karanlık sahnede rim şarttır.
- **Sıcak–soğuk kontrast**: soğuk ortam (mavi alacakaranlık, `lift` mavimsi) + sıcak odak ışığı
  (ateşböceği, fener). Turuncu-mavi zıtlığı gözü odağa çeker.
- **Pratik ışıklar**: parlayan nesneye (`emissive`) küçük bir `point` ışık ekleyin ki çevresini
  gerçekten aydınlatsın; parıltıyı `bloom` tamamlasın.
- **Atmosfer**: hafif `fog` derinlik verir; renk gökyüzünün ufuk tonuna yakın olmalı.
- **Hacimsel huzme** (fener ışığı): toplamalı (`blend: 'add'`), pürüzlülüğü 1, dışa doğru
  sönen iç içe koniler — tek opak koni gri bir katı gibi görünür.

## 5. Son işlem (render tarafı)

`api.post()` ile ayarlanır; film görünümünü büyük ölçüde belirler:

| Ayar | Önerilen | Neden |
|---|---|---|
| `motionBlur` | 4–6 alt kare, `shutter` 0.5 | 180° obtüratör; hızlı hareket "kekelemez" |
| `bloom` | 0.3–0.8, eşik 0.75–1 | Yalnız parlak yüzeyler ışır |
| `contrast` / `saturation` | 1.03–1.1 | Hafif "film" yoğunluğu |
| `lift` / `gain` | gölgeleri soğuğa, ışıkları sıcağa | Renk derecelendirmesi |
| `vignette` | 0.2–0.35 | Gözü merkeze toplar |
| `grain` | 0.02–0.04 | Dijital düzlüğü kırar, bantlanmayı gizler |

## 6. Çalışma yöntemi

1. **Hikâye tek cümle**: "Yalnız bir yaratık bir ateşböceğini takip eder ve sürüsünü bulur."
2. **Planlama**: plan listesi (kamera, süre, eylem) → kesme kareleri.
3. **Blok**: önce yalnız anahtar pozlar, `constant` geçişle; zamanlamayı oturtun.
4. **Spline**: `auto` geçişe geçin, ara anahtarlar ve yerleşmeleri ekleyin.
5. **Cilalama**: ikincil hareket, göz, kırpma, prosedürel geçişler.
6. **Işık ve son işlem**, en son renk.
7. **Kontrol**: düşük çözünürlükte seçili kareleri işleyip yan yana inceleyin; ardından
   tüm filmi işleyin:
   ```bash
   node tools/render.mjs films/atesbocegi.js --frame 300 --width 640 --height 360 -o deneme.png
   node tools/render.mjs films/atesbocegi.js -o atesbocegi.mp4
   node tools/render.mjs films/filiz.js --1080p -o filiz.mp4                      # 60 fps film
   node tools/render.mjs films/filiz.js --engine path --spp 256 --frame 900 -o k.png   # ışın izlenmiş kare
   ```
8. **Kalite listesi** (her film için): göz ışığı var mı, kırpma düzensiz mi, ayaklar kaymıyor mu,
   karakter arka plandan ayrışıyor mu (kontur ışığı, değer farkı), her planda bir odak noktası var mı,
   kesmeler hareket ortasında mı, ön/orta/arka plan katmanları dolu mu, uzun planlarda hareketli
   bekleme var mı.

## 7. Karakter: görünüş ve canlılık (`films/lib/karakter.js`)

**Gözler** karakterin ruhudur. Gerçekçi göz katmanları (Blender göz eğitimlerindeki yapı):

- **Göz akı**: hafif deri altı saçılımı (kırmızımsı), tamamen beyaz değil (`#f6f2ec`).
- **İris**: göz akından taşan basık bir elipsoit. Kenarı doğal bir halka oluşturur, hafif ışıma alır.
- **Göz bebeği**: irisin önünde, çok koyu.
- **Kornea**: dışta kırılma indisi 1,33 olan saydam kabuk (`transmission:1, ior:1.33, clearcoat:1`).
  Işın izlemede gerçek kırılma ve yansıma verir. Raster önizlemede küçük, sönük bir parıltı noktası
  "göz ışığını" taklit eder. Bu nokta parlak olursa bloom ile patlar, sönük tutun.
- **Kapaklar**: göz küresinden %10 büyük yarım küre kabuklar. Üst kapak Y ekseninde −58° (açık)
  ile +88° (kapalı) arasında döner. Alt kapak az hareket eder. Göz aşağı bakınca üst kapak onu izler.

**Göz kırpma**:

- Kapanış 2–3 kare (24 fps'de), kısa tutuş, açılış 4–5 kare (açılış daha yavaştır).
- Aralar düzensizdir (2,2–5 sn). Bazen çift kırpılır.
- Her bakış değişiminde bir kırpma olur: beyin sıçrama sırasında kırpar.

**Bakış**:

- Önce **gözler** hedefe sıçrar (saccade: birkaç karede hızla varır ve durur).
- **Baş** yaklaşık 0,3 sn gecikmeyle ve yumuşakça gelir. Açının %60'ını baş, kalanını gözler yapar.
- Gözler hiç tam durmaz: çok küçük mikro hareketler ekleyin.

**İfadeler**: göz kapağı açıklığı, alt kapak (gülümseyen gözler), kaş yüksekliği ve eğimi, ağız
açıklığı/genişliği/köşeler. İfadeler `easeOutBack` ile hafif aşarak oturur. Şaşkınlık hızlı girer
(0,12 sn). Mutluluk ve hayranlık yavaş girer (0,4–0,5 sn).

**Yürüyüş döngüsü** (Richard Williams'ın temas–çöküş–geçiş–yükselme pozları):

- Destek fazında ayak **yerde sabit kalır**. Ayak hızı kök hızına eşittir: faz = yol / (2·adım).
- Salınım fazında ayak yükselir, öne gelir, iniş öncesi burnu kalkar.
- Kalça adım başına iki kez iner ve kalkar: temasta en alçak, geçişte en yüksek. Destek bacağına
  doğru yana salınır.
- Kollar karşı bacakla salınır, biraz gecikmeyle (devam eden hareket).
- Kalkış ve duruş rampalı olmalı: yürüme ağırlığı 0 → 1 → 0.
- Bacaklar IK ile kalçadan ayağa yönelir ve gerektiğinde esner (çizgi film esnekliği).
- Eğimli zeminde ayak yüksekliği `H(x,y)`'den alınır.

**İkincil hareket**: baştaki filiz/anten **sönümlü yay** (≈2 Hz, sönüm oranı ≈0,2) olarak benzetilir.
Kök ivmesinin tersine eğilir, durunca salınarak yerleşir. Benzetim saniye cinsinden yazılmalıdır ki
24 ve 60 fps'de aynı davransın.

**Hareketli bekleme**: nefes (0,28 Hz gövde ölçeği), yavaş baş sapmaları, ara sıra kırpma.
Karakter hiçbir zaman tamamen donmamalı.

## 8. Çevre ayrıntısı (`films/lib/doga.js`)

Çevre sanatçılarının kuralları:

- **Katmanlı yoğunluk**: ön planda ayrıntı (tek tek çimen yaprakları, çakıl, düşmüş yaprak), orta
  planda kümeler (çiçek öbekleri, kayalar), arka planda kütle (orman silueti). Sis hava perspektifi verir.
- **Tekrarı kırın**: her öğede boy, eğim, renk tonu çeşitliliği. Çimen 4 renk tonuna bölünmüş ayrı
  meshlerdir.
- **Kümeli dağıtım** (`clusters`): doğada bitkiler öbek halinde büyür. Düzgün rastgele dağılım yapay görünür.
- **Okunabilirlik**: karakterin yürüdüğü patikada çimeni seyreltin ve kısaltın (`density`), yoksa
  ayaklar kaybolur. Kahramanın etkileşeceği nesne (ana çiçek) elle, daha büyük ve doygun renkte yapılır.
- **Ölçek ipuçları**: çakıl, çiçek, düşmüş yaprak sahnenin boyutunu okutur.
- **Canlılık**: rüzgâr (`wind`) çimen ve çiçeklerde esinti cephesi olarak dalga dalga geçer. Havada
  polen süzülür (`motes`). Polen ışıması düşük tutulmalı (≈1,5), yoksa kameraya yakın olanlar bloomla
  büyük altıgenlere dönüşür.
- **Maliyet**: rüzgâr her kare köşe deformasyonu demektir. Uzak çimende kapatın (`wind: null`).
  Hareket farkedilmez, render süresi belirgin düşer.

## 9. 60 fps ve 4K

- **Doğrudan 60 fps canlandırma** (`scene({fps: 60})`): zamanlamayı saniye cinsinden yazın:
  `const F = t => Math.round(t * 60) + 1`. Prosedürel her şey (yay, rüzgâr, göz) saniye tabanlı olmalı.
- **24 fps animasyonu 60 fps'ye çıkarma**: `--out-fps 60` ya da `scene({outFps: 60})`. Anahtarlar ara
  karelerde değerlendirilir. Obtüratör süresi otomatik ölçeklenir (180° kuralı: 1/(2·fps) sn).
- **Hareket bulanıklığı**: 60 fps'de 180° obtüratör 1/120 sn'dir. 2 alt kare yeterlidir (24 fps'de 4–8).
- **4K**: `--4k` (3840×2160). Bit hızı otomatik ölçeklenir (≈ g·y·fps·0,07 / 10⁶ Mbps). VP9 seviye 5.x
  kullanılır. Yazılım renderında 4K karesi 1080p'den ≈4 kat yavaştır. Uzun 4K60 işler için gerçek GPU
  (`--gl gpu`) önerilir.

## 10. Gerçekçi insan (`films/lib/insan.js`)

Stilize karakter (bölüm 7) yuvarlak ilkellerle iyi çalışır. Gerçekçi bir yüz ise **sürekli bir yüzey**
ister: ayrı küreler birleşim yerlerinde dikiş ve "oyuncak" görünümü verir.

- **Heykel = SDF**: kafatası, alın, kaş kemeri, elmacık (ve kulağa uzanan kemeri), çiğneme kası, çene,
  burun ve dudaklar elipsoit/kapsül olarak yazılır ve `smin` (yumuşak birleşim) ile kaynaştırılır.
  Göz çukurları `smax` ile oyulur; kapaklar göz küresine yumuşakça sarılır. Ağ yüzeye ışın yürütmeyle
  oturtulur; ince ayrıntılar (ağız çizgisi, filtrum, burun delikleri, nazolabiyal kıvrım, kapak kıvrımı)
  yüzey normali yönünde ötelemedir.
- **Önce kesitleri inceleyin**: yatay (z sabit) ve dikey (y sabit) SDF kesitlerini PNG'ye çizin. Ağız
  hizasında kesit **U/at nalı** biçiminde olmalı. Kafatasına yapışık dar bir "burun" görüyorsanız yanak
  dolgunluğu eksiktir (çiğneme kası + bukkal dolgu ekleyin).
- **Oranlar** (yetişkin erkek, yaklaşık): baş eni ≈15 cm, elmacık arası ≈14 cm, çene açısı arası ≈10–12 cm,
  ağız eni ≈5 cm, burun kanadı eni ≈3,5 cm, göz yarığı ≈2,8 cm, iris çapı ≈11,7 mm, burun ucunun üst
  dudaktan çıkıntısı ≈2 cm, gözler başın dikey ortasında. Kulak, kaş ile burun tabanı arasındadır.
- **Gözler**: iris göz akının önünde olmalı (göz akında iris açıklığı). Göz bebeği mat siyah, kornea çok
  saydam ve yalnız yansıma için. Üst kapak irisin üst 1–2 mm'sini örter. Kapağın göz küresine düşürdüğü
  gölgeyi kapakla birlikte hareket eden yarı saydam bir şeritle taklit edin: gölge haritası milimetrik
  ayrıntıyı çözemez.
- **Kıl**: kirpikler kapak kenarı eğrisinden köklenir, öne ve yukarı kıvrılır, ortada ve dışta uzundur.
  Saç ve kaş şeritleri deriye **yatık** konur ve yansıması kısılır (`specular` ≈0), yoksa ince şeritler
  Fresnel ile beyaz parlar. Saç dibine, saç çizgisi boyunca kırpılmış koyu bir katman konur.
- **Deri bağlama (LBS)**: her köşe bir ya da iki kemiğe ağırlıkla bağlanır; geçişler eklem çevresinde
  ≈1 cm'lik `smoothstep` ile yapılır. Parmaklar tek tüp olmalı; boğumda sırtta kemik çıkıntısı, avuç
  tarafında kıvrım, boğum aralarında yastık. Omuz başı (deltoid) kol tüpünün gövdenin içinden kubbe
  olarak başlamasıyla elde edilir.
- **Jestler**: eli belirli bir noktaya (alın, çene, nesne) götürmek için açı tahmin etmeyin; `h.reach()`
  ile sayısal çözün, sonra bilek ve önkol dönüşüyle avucun yönünü ayarlayın.
- **Işık**: yüz için kısa ışıklandırma (anahtar ışık yüzün kameradan uzak yanında) hacmi gösterir.
  Altın saatte alçak güneş, gökten mavi dolgu ve hafif bir yüz dolgusu yeterlidir.

## 11. Ayırt edilemeyen insana doğru (`films/lib/gercek.js`, `films/lib/deri.js`)

SDF heykel (bölüm 10) yüz hacmi için iyidir ama anatomik bir beden ve ifade topolojisi vermez. Bu bölüm
**tarama kalitesinde bir taban ağ** üzerine kurulu yöntemi anlatır: MakeHuman'ın CC0 taban ağı, iskeleti,
ağırlıkları ve ifade hedefleri `tools/mh2bicim.mjs` ile Biçim varlığına dönüştürülür; deri, göz, kıl ve
giysi Biçim'de yordamsal olarak üretilir.

- **Ağ ve alt bölüm**: kaba ağ (13 380 köşe, dörtgen) her karede şekil anahtarları + LBS ile deforme edilir,
  sonra Catmull–Clark (seyrek satır matrisleri, CSR) ile 2 kez bölünür. UV'ler yüz-değişkenli doğrusal bölünür.
  Kaba ağda deforme edip sonra bölmek, ince ağı doğrudan bağlamaktan hem hızlı hem pürüzsüzdür.
- **Deri dokuları GPU'da pişirilir**: UV uzayında çizilen üçgenlerin her pikseli dinlenme konumunu (3B)
  bilir. Albedo, pürüzlülük ve yükseklik bu konumun yordamsal fonksiyonlarıdır (bölge maskeleri: dudak,
  sakal, saç dibi, kaş, göz kenarı, kulak). Dikiş izleri için birkaç genişletme (dilation) geçişi yapılır.
  Normal haritası yükseklik gradyanından, mm/teksel ölçeğiyle hesaplanır.
- **Gözenekler dokuya sığmaz**: yüzün ön kısmı 4096'lık atlasın yalnız ≈%15'ini alır (≈1580 piksel), yani
  gözenek aralığından (≈0,5 mm) daha kaba. Gözenek ve ince kırışıklar bu yüzden **çizim anında** üretilir:
  `rest` özniteliğinden Worley gözenekleri + çizgi gürültüsü, ekran türevleriyle (Mikkelsen'in
  parametresiz kabartı yöntemi) normal bozma; piksel izdüşümü (`fwidth`) 0,1–0,3 mm'yi aşınca sönümlenir.
- **Deri gölgelendirme**: Penner'ın ön-tümleşik deri yaklaşımının ucuz bir karşılığı: kanal başına sargı
  (wrap) aydınlatması (kırmızı daha geniş sarar → gölge sınırında kızıllık), geometrik ve kabartılı normal
  arasında kanal başına karışım, ikinci yansıma lobu için ince bir clearcoat (yağ tabakası). Aşırı parlak
  deri "plastik/mum" görünür: temel pürüzlülük ≈0,66, clearcoat ≈0,07.
- **Ağız içi**: MakeHuman UV atlasında ağız içi adası elle çakışır, pişirme bozulur. Ağız içi çizimde,
  dinlenme konumuyla (dudak ön yüzeyinin gerisi) koyulaştırılır ve pürüzlülüğü 1 yapılır. Aksi hâlde
  dudak arasında **beyaz bir çizgi** görünür.
- **Göz**: iris bölgesi düzleştirilmiş göz küresi + ayrı kornea kapağı (iletim 1, ior 1,376). Göz akı saf
  beyaz değildir: kenara doğru belirgin biçimde koyulaşır ve sarı/pembeye kayar, damarlar rastgele yürüyüşle
  çizilir. Kirpikler `specular: 0`, koyu ve mat olmalıdır; yoksa ışıkta kırağı gibi beyazlar.
- **Saç**: kafa derisi maskesinden alan ağırlıklı kök örnekleme (60 bin tel), tepe girdabından akış,
  kafa elipsoidine karşı hacim, 5,5 mm hücrelerde tutamlaşma. Önde teller alından **yukarı ve yana**
  taranmalı, saç çizgisinde kısa ve ince olmalı: aksi hâlde alına sarkan saçak "peruk" gibi görünür.
  Yansıma ≈0,14: ince şerit uçları yüksek yansımada beyazlar.
- **Giysi**: MakeHuman "tights" yardımcı ağından yüzler cömert seçilir; yaka, kol ağzı ve etek ucu
  **çizimde** `discard` ile kesilir. Böylece kenarlar kaba yüzlerin basamağını değil pürüzsüz eğriyi izler.
  Kol ağzı, kol kemiklerinin ağırlığıyla çarpılmış "omuzdan kol boyunca uzaklık" ile kesilir; konuma bağlı
  bir küre testi koltuk altında gövdeyi de keser. Bolluk ve kıvrımlar ince ağda normal boyunca ötelemedir:
  paylaşılan kaba köşeleri ötelemek, aynı köşeleri kullanan iki giysinin (tişört + pantolon) birbirinin
  içinden geçmesine yol açar.
- **Canlılık** (`films/bakis.js`):
  - Kırpma: kapanma ≈65 ms, bekleme ≈35 ms, açılma ≈150 ms (toplam ≈250 ms). Bakış değişimine eşlik eder.
  - Sakkad: 30–60 ms, sonda yumuşayan; 0,5–1,1 sn arayla ±1°'lik mikro sakkadlar.
  - Göz-baş eşgüdümü: gözler hedefe önce sıçrar, baş 1–1,5 sn içinde takip eder, gözler baş dönerken ters
    yönde döner (vestibülo-oküler refleks). Göz = dünyadaki hedef yönü − baş yönü.
  - Aşağı bakarken üst kapak iner. Nefes ≈4 sn dönemle göğüs ve köprücük kemiği.
  - İfadeler MakeHuman ifade birimleriyle (FACS'e yakın): `mouth-corner-puller` (gülümseme),
    `eye-*-slit` (yanak kalkması), `eyebrows-*-inner-up` (kaygı), `mouth-compression` (temel ağın hafif
    aralık duran dudaklarını kapatır).
- **Çerçeve ve odak**: alan derinliği odağı göz kemiğindedir (baş kemiği yüzün gerisindedir). Portrede
  ortam ışığı parıltıları düşük tutulmalı (dünya gücü ≈0,45): güçlü ortam yüzü düzleştirir.

## 12. Mimik ve jest: oyunculuk katmanı (`films/lib/mimik.js`, örnek `films/ani.js`)

Bir yüzü "gerçek" gösteren şey ifadelerin biçiminden çok **zamanlaması ve kusurlarıdır**. Elle anahtarlanan
ifadeler simetrik, eşzamanlı ve donuktur; bu, tekinsiz vadinin en hızlı tetikleyicisidir.

- **İfade zarfı**: açılış hızlı ve sonda yavaşlayan (ease-out, ≈0,15–0,6 sn), tepede donmak yerine
  %10–30 çözülme (`relax`), kapanış daha uzun ve yumuşak. Kendiliğinden ifadeler poz verilmişlere göre
  daha yavaş açılıp daha kısa genlikli olur (Schmidt vd. 2006). Kaş selamı ≈1/3 sn sürer.
- **Asimetri**: her ifadede sol/sağ genlik farkı (±%12) ve 20–70 ms gecikme. İki yanlı MakeHuman
  şekilleri yükleme sırasında orta çizgide 1,6 cm'lik yumuşak geçişle `ad@L`/`ad@R` olarak ikiye bölünür;
  böylece tek kaş kaldırma, yarım gülüş, küçümseme (tek taraflı AU12) yapılabilir. Çene (`mouth-open`)
  bölünmez.
- **FACS eşlemesi**: AU1 `eyebrows-*-inner-up`, AU2 `eyebrows-*-up`, AU4 `eyebrows-*-down`, AU5
  `eye-*-opened-up`, AU6 `eye-*-slit`, AU9 `nose-*-elevation`, AU10 `mouth-upward-retraction`,
  AU12 `mouth-corner-puller`, AU15 `mouth-depression`, AU17 `mouth-elevation`, AU20 `mouth-retraction`,
  AU24 `mouth-compression`, AU26 `mouth-open`. İçten (Duchenne) gülüş = AU6 + AU12 + AU25; AU6 olmadan
  gülümseme "nezaket" gülümsemesi okunur. Kaz ayakları kırışıklıkları AU6 ağırlığından türetilir.
- **Hiç durmayan yüz**: kaş, dudak köşesi ve kapak kaslarında 0,2–0,4 Hz'lik ±%3–5 bağımsız gürültü;
  nefesle burun kanadı genişlemesi. Tamamen hareketsiz bir yüz cansız görünür.
- **Kırpma**: ortalama ≈3,4 sn (dakikada ≈17), en az 1,2 sn arayla rastgele; 14°'den büyük bakış
  değişimlerinde otomatik eşlik eden kırpma; iki göz arasında ≈8 ms gecikme. İç çekmede uzun kırpma.
- **Bakış**: sakkad süresi genliğe bağlı (≈25 ms + 2,2 ms/°), baş 70 ms sonra ve 0,35 + 0,012·genlik sn'de
  gelir ve hedefin yalnız bir kısmını (%45–65) üstlenir; gözler kalanını VOR ile tutar. Üst kapak bakışla
  iner/kalkar. Düşünürken bakış yukarı-yana kaçar ve küçük sıçramalarla dolaşır.
- **Jestler**: baş sallama (2–3 darbe, ≈0,4 sn, sönümlü), hayır (yaw), yana eğme; **gülme** ≈4,5–5 Hz'lik
  "ha" darbeleri halinde göğüs, omuz ve çeneye vurur, baş geriye ve yana gider; **iç çekme** ≈1 sn nefes
  alma (göğüs ve omuz kalkar), ardından omuzlar düşer, baş öne eğilir, gözler kapanır.
- **Dudak dinlenmesi**: MakeHuman temel ağında dudaklar ≈1 mm aralıktır; dişler eklenince bu aralıktan
  beyaz çizgi görünür. Dinlenmede hafif `mouth-compression` + `mouth-elevation` + küçük negatif `mouth-open`.

### Saç gölgelendirme ve ifade kırışıklıkları

- Saç: Kajiya-Kay tabanlı, Scheuermann'ın iki kaydırılmış parlaması (birincil beyaz-sarımsı dar, ikincil
  saç renginde geniş ve parıltılı), Marschner'in R/TRT/TT gözlemi. Birincil parlama tamamen beyaz olursa koyu
  saç kırlaşmış görünür: saç rengine doğru karıştırın ve genliği düşük tutun (≈0,0045). Yansıma toplamını
  sıkıştırın ve NaN/sonsuz değerleri sıfırlayın, yoksa siyah kıvılcımlar bloom ile büyür.
- Kırışıklıklar dokuya pişirilmez; çizimde, şekil ağırlıklarından türetilen iki `vec4` ile (alın, kaş arası,
  kaz ayağı, nazolabial, burun kökü, çene) yordamsal kabartı ve boşluk koyulaşması olarak eklenir.
- Dişler: tek tek süperelipsoit taçlar, U biçimli kemer (üs ≈2,6), çiğneme düzlemine göre yerleşim, diş eti
  bandı. Alt kemer ve dil çene ekleminde (kulak önü) dönen çeneyi izler: dil çeneyle dönmezse ağız açılınca
  dışarı taşar.

## 13. Akışkan insan hareketi ve tüm vücut gerçekçiliği (`films/lib/mimik.js` gövde katmanı)

"Robotik" görünüm teşhisi (Anı filminin ilk sürümünün açı eğrileri çizilerek yapıldı):
- Geçişler `smoothstep` (3t²−2t³) ileydi: hız sürekli ama **ivme başta ve sonda sıçrıyor**. Göz bunu "motor
  çalıştı/durdu" diye okur. Çözüm: **minimum sarsıntı** eğrisi 10t³−15t⁴+6t⁵ (Flash & Hogan 1985). Hız çan
  biçimli, tepe/ortalama hız oranı ≈1,875; ölçülen uzanma hareketleri ≈1,75.
- Baş hareketler arasında **tamamen duruyordu**. Gerçek baş, konuşurken karelerin ≈%90'ında hareket halindedir.
  Çözüm: 1/f (pembe) gürültü; baş yaw ≈1,6°, pitch ≈1,1°, roll ≈0,9°, 0,1–1 Hz.
- Boyun, baş ve gövde **tek çubuk gibi aynı anda** dönüyordu. Çözüm: her eklem kendi yayıyla
  (x'' = ω²(hedef−x) − 2ζωx') hedefi izler. Frekans aşağıdan yukarı artar: omurga ≈1 Hz, boyun 1,5–2,3 Hz,
  baş 2,7 Hz (ζ 0,6–0,9). Sonuç: kalçadan başa sırayla kırılma, üst üste binen hareket, hafif taşma ve yerleşme.
  Bunlar elle anahtarlanmaz, fizikten kendiliğinden çıkar.
- Kalça, bacak ve kollar **hiç kıpırdamıyordu**.

Tüm vücut katmanı:
- **Ayakta salınım**: vücut ayak bileğinden ters sarkaç gibi salınır (ağırlık merkezi 0–0,5 Hz, düzeltmeler
  0,5–5 Hz). Kök ±6 mm öne-arkaya, ±4,5 mm yana kayar; omurga eğilmenin bir kısmını telafi eder (kalça stratejisi).
- **Ağırlık aktarımı (contrapposto)**: taşıyan kalça ≈2,4° yukarı ve ≈4 cm yana; omuzlar ters eğilir (omurga
  −1,5× pelvis eğimi); serbest diz bükülür, serbest ayak biraz önde. Kendiliğinden 6–11 sn'de bir taraf
  değiştirir; `P.shift(t, ±1)` ile elle de verilir.
- **Bacak IK'sı**: ayak bilekleri yerde sabit, kalça bilinen konumda. Bacağın önden ve yandan gereken açısı
  hesaplanır; boy açığı diz bükümüne çevrilir (eşit iki parça: diz = 2a, uyluk = −a, a = acos(boy/L)).
  Dizler hiç tam kilitlenmez (≈5°). Ayak uçları 7° dışa döner.
- **Kollar sarkaçtır**: kolun dünya açısı düşük frekanslı, az sönümlü (≈1 Hz, ζ≈0,25) bir yaydır. Gövde dönünce
  kol önce dünyada kalır (atalet), sonra sallanıp yerleşir. Gülmede kollar kendiliğinden titreşir.
- **Nefes** düzensiz (dönem ≈4,2 sn ±%12): göğüs ve köprücük kalkar, baş hafifçe izler.
- **Baş sallama** asimetrik: iniş kısa (%40), kalkış uzun (%60). Yay sönümüyle 2. darbe küçülür.
- **Omuz kemeri**: kol kaldırmada ≈2:1 kol-kürek oranı (Inman). Bu filmde kollar aşağıda olduğu için köprücük
  yalnız nefes, gülme ve silkme ile oynar.

Tüm vücutta bulunan gerçekçilik dışı ayrıntılar ve çözümleri:
- **Simetrik manken duruşu** (ayaklar 39 cm açık, iki bacak eşit yüklü) → contrapposto ve kalça genişliğinde ayaklar.
- **Pençe eller**: parmaklar dünya X ekseninde döndürülüyordu. Y ekseni de yalnız yaklaşıktı (bkz. §14: her
  parmağın ekseni ayrı hesaplanır).
- **Tişört**:
  - Düzenli yatay halka kıvrımları ve renk çizgileri yapay görünüyordu → yerçekimiyle sarkan, z'de uzatılmış
    yumuşak sırt gürültüsü.
  - Kapitone kabarcıklar: kaba→ince veri taşıma sırası hatası; ayrıca ofset yüzey büyütmesine karşı normaller yumuşatıldı.
  - Örgü kabartısında moiré → ilmek, piksel ölçüsüne inince söner.
  - Yanlarda basamaklı yaka → boyun çevresinde kapalı U eğrisi.
  - Kolda dar kumaş.
- **Göz**:
  - İç köşede pembe karünkül ve alt kapakta ıslak iç kenar (pürüzlülük 0,16, keskin parlama).
  - Alt bölümleme kapak kenarını göz merkezinden ≈4 mm dışarı iter; maskeler ince ağa göre ölçülmeli.
- **Burun**: aşağı bakan burun deliği iç yüzeyleri koyu, burun kanatları kızarık, burun ucu yağlı (düşük pürüzlülük).
- **Kulak**: ince ve kanlı olduğu için daha kırmızı.
- **Dişler**: her dişe ±3° dönme, ±0,25 mm kemer sapması, ±0,25 mm boy farkı; köpek dişleri daha sarı, diş başına ton.

## 14. El, kaş, jest ve ayrıntı gerçekçiliği (`gercek.js` `handPose`, `solveArm`; `mimik.js` `P.gesture`)

Yakın plan incelemesi (`films/lab_test.js`: sabit duruş, yüz/kaş/el/saç kameraları) şu hataları gösterdi:

**Eller "pençe" ve yelpaze gibiydi.** Üç neden vardı:
1. Tek bir dünya ekseninde (Y) bükme, yelpaze açılmış parmaklarda yana kayma yapıyordu. Çözüm: her parmağın
   ekseni kendi dinlenme kemiğinden hesaplanır. Eksen = parmak yönü × avuç normali; avuç tarafı, başparmağın
   durduğu yan seçilerek belirlenir.
2. Büküm dağılımı ters kurulmuştu (MCP az, PIP çok): pençe görüntüsünü bu verir. Gevşek elde bükümün çoğu MCP'dedir
   ve işaret parmağından serçeye doğru artar (kaskad). PIP orta, DIP azdır. Ölçümler ve el muayenesi kaynakları:
   MCP ≈45–75°, PIP ≈10–20°, DIP 0–10°. Ayakta, yerçekimiyle sarkan kolda bu değerler biraz daha düşüktür.
   Kullanılan değerler: MCP 16/20/25/30, PIP 14/19/23/27, DIP 5/7/9/11.
3. MakeHuman dinlenmesinde parmaklar ≈27° yelpaze açık durur. Avuç normali çevresinde kapatılır (işaret +5°,
   serçe −5°). Başparmak işaret parmağına yanaşır (16°).

**Kol duruşu.** Avuç öne bakıyordu. Ön kol (lowerarm02) +40° döndürülünce avuç uyluğa döner. Dirsek 6° bükük
kalır; kol hafif geri alınınca (+7°) el, yandan bakışta uyluğun hemen önünde durur. Parmak bükülmesi
yavaşça gezinir (1/f, ±%16): el hiç tam donmaz.

**Kaş.** Önceki kaş ince, açık renkli ve düz bir şeritti. Yeni kaş:
- Biçim: baş (iç uç) geniş ve küt (≈11 mm yükseklik), tepe ≈2/3'te, kuyruk dış göz köşesinin ≈1,4 cm dışında
  incelerek biter. Kenarlar gürültüyle düzensizdir.
- Kıl yönü (dermatoloji tanımı): başta dik ve kalkık; gövdede üst kenardakiler yana-aşağı, alt kenardakiler
  yana-yukarı yatıp ortada birleşir (balıksırtı); kuyrukta aşağı.
- ≈4600 kıl, saçla aynı ton ailesi, kıl başına ton farkı ve %8 açık kıl.
- Altındaki deri, kıl dipleri ve kıl gölgesi yüzünden koyulaşır.

**Yüz.** Sakal gölgesi neredeyse görünmüyordu; artık mavimsi-gri ve belirgin, üst sınırı gürültüyle düzensiz.
Bölgesel kızarıklık artırıldı, dudak daha kırmızı. Dinlenmede dudak aralığı tamamen kapatıldı
(`mouth-open` −0,14; gevşek, ağzı açık ifadeyi bu veriyordu).

**Saç.** Ensede kesim kademeli olur: saç çizgisine yaklaştıkça teller çok kısalır ve kafaya yatar, deri koyuluğu
3–4 cm boyunca azalır. Arkadan bakışta ensedeki sert koyu blok saç değil, başın gölgesiydi (anahtar ışık önden):
ışık hatası ile model hatasını ayırmak için maske hata ayıklama kipine (`applySkin {debug: 1}`) bakın.

**Giysi.** Tişört kol ağzının alt yüzü |y| = 0,30'u aşıyordu ve yüz seçimi bu sınırda basamaklı kesiyordu. Yüz
seçimi gevşetildi; kenarı yalnız gölgelendirici belirliyor. Pantolon düz paça: bolluk aşağı doğru artar, kumaş
baldırı ve bileği izlemez.

**Kol jesti (IK).** `solveArm(h, yan, hedef)`: omuz serbest dönüşü + dirsek menteşesi (üst kol × ön kol düzlemine
dik eksen). Sayısal çözümdür (koordinat iniş, 4 başlangıç; karelerde sıcak başlangıç). Dirsek belirsizliği,
dirseği aşağıda ve gövdeye yakın tutan küçük bir cezayla çözülür. `P.gesture(t, 'R', 'çene')` hedefi başın o
anki açısıyla döndürür; el, baş dönerken çeneyi izler. Öğrenilenler:
- Eklem açılarını hepsini birden ara değerlemek (slerp), eli gövdenin önünde yatay savurur. Çünkü IK çözümü
  üst kolu kendi ekseninde ≈60° döndürür. İnsanda dirsek önden gider: uzanmada dirsek bükümü %70 sürede biter,
  omuz %25 gecikir. Bırakmada sıra tersine döner. Böylece el gövdeye yakın yükselir ve iner.
- Üst kol iç dönüşüne ceza vermek dirseği öne-dışa kaldırır ("düşünür" heykeli değil, garip bir duruş). Dönüşü
  serbest bırakıp zamanlamayı kademelendirmek daha iyi sonuç verir.
- Jest motive edilmeli: Anı'da el düşünürken çeneye gider, "fark etme" anında iner.

## 15. Deri gerçekçiliği (`deri.js` `skinHook`, `app.js` deri gölgelendiricisi, `gercek.js` `applySkin`)

Hedef: "mum/plastik" görünümden kurtulmak. Gerçek deri üç katmandan okunur: (1) yağlı üst tabakanın keskin,
dokulu parlaması, (2) yarı saydam epidermisin altında kırmızı saçılım, (3) renk lekeleri ve damarlar.

**Saçılımı abartmayın.** Geniş ve kırmızı sarmalama (wrap 0,5, kanal karışımı [1; 0,42; 0,26]) terminatörü turuncu
bir bant yapar ve deri mum gibi görünür. Ölçülmüş difüzyon profillerinde kırmızının yayılımı birkaç mm'dir,
yüz ölçeğinde gölge kenarı yalnız hafifçe kırmızılaşır. Şimdi: wrap 0,32, [1; 0,5; 0,36] (d'Eon & Luebke).

**Parlama dokulu olmalı.** Pürüzsüz bir parlama, deriyi en çok ele veren şeydir. Gözenekler (0,1–0,3 mm) yüz
planı mesafesinde piksel altına düşer ve söner. Bu yüzden arada bir **mezo** katman gerekir: ≈1 mm Worley
hücreleri ("portakal kabuğu") + fbm, yüz planında hâlâ görünür ve parlamayı kırar. Pürüzlülük bölgesel:
T bölgesi 0,46, yanak 0,48, burun ucu 0,36, genel 0,54; üstüne %12 fbm.
- three.js'te clearcoat katmanı **kendi normalini** kullanır. Mezo/gözenek kabartısı yalnız `normal`'i
  bozarsa yağlı parlama pürüzsüz kalır. `clearcoatNormal`'i de aynı gradyanla bozun.
- Clearcoat (0,08, pürüz 0,28) yağ tabakası, ana katman (ior 1,4) epidermis. Hafif sheen kadife görünümü verir.

**Işık geçirgenliği.** Kulak kepçesi ve burun kanadı arkadan gelen ışığı kırmızı geçirir (Jimenez). Basit
yaklaşım: `skinThin · max(0, -N·L)² · ışık · difüz · (1; 0,32; 0,16)`. Maske **yalnız kepçeyi** kapsamalı
(kulak elipsoidi × |y| > kulak dış noktası − 1,3 cm). Geniş elipsoit, kulak arkasındaki kafa derisini turuncu
bir leke gibi yaktı. Arka (kontur) ışığı gölge düşürmeli: gölgesiz ışık saçın altındaki deriyi aydınlatır.

**Albedo çeşitliliği.** Çok ölçekli melanin gürültüsü (25/90/400 frekans), hemoglobin lekeleri (yanak, burun,
kulak kırmızı), şakak ve göz kapağında ince mavimsi damarlar. Hepsi küçük genlikli (%2–5): fark tek tek değil,
birlikte okunur.

## 16. Gülüş ve el jesti (`gercek.js` `addCheekShapes`, `solveArm` yön hedefi; `mimik.js` gülüş ailesi, `P.gesture` yol kipi)

**Gülüşü gözü kapatarak değil, yanakla kurun.** İlk sürümde göz kısma (`eye-*-slit` 0,5) kapakları neredeyse
kapatıyordu ve yüz acı çeker gibi görünüyordu. Gerçek (Duchenne) gülüşte gözü daraltan, orbicularis oculi dış
halkasının (AU6) yanağı yukarı itmesidir. Alt kapak yükselir, üst kapak az iner, kaz ayakları belirir (Ekman vd.).
MakeHuman'da bu birim yok. `addCheekShapes` onu yordamsal olarak üretir: yanak elması ≈5 mm yukarı ve ≈3 mm öne
kabarır, alt kapak ≈1,5 mm yükselir, dış köşe hafifçe toplanır. Ağırlıklar: gülümseme 0,6, kahkaha 0,8. Kapak
sıkma 0,05–0,08'e indi.

**Dişler.** Doğal gülüşte üst dişler görünür, alt dişleri alt dudak büyük ölçüde örter. Bunu üst dudak kaldırma
(AU10) ile alt dudağın aşağı-geri çekilmesi (`mouth-depression-retraction`) sağlar. Kahkahada çene gerçekten
açılır (0,2 + 0,3 darbe). Kenetli iki diş sırası sırıtma ya da öfke gibi okunur. Diş kronları kesici uçta
yuvarlaklaştı, mine açıldı. Clearcoat düştü: güçlü clearcoat dişlerde metalik pırıltı yapar.

**Üst üste binen ifadeler.** Kahkahanın sönüşü (1,4 sn) sıcak gülümsemeyle çakışınca, ikisinin toplamı yine geniş
bir sırıtma oldu. Sönüşü 1 sn'ye indirin ya da gülümsemeyi kahkaha bittikten sonra başlatın.

**Gülerken gözler.** Baş geriye giderken bakış kameradaysa göz başa göre aşağı bakar ve kapak bakışı izleyerek
iner. Bu kapanmayı yarıya indirdim (katsayı 0,022 → 0,012), yoksa gülerken gözler kapanır.

**Düşünme jesti.** Önceki pozda ön kol göğse yapışık ve dikeydi, el çenenin altından sarkıyordu, avucun sırtı
kameraya bakıyordu. Doğru pozda çene yumruğun üstüne konur: avuç boyna ve orta çizgiye döner, parmaklar
yukarı bakar, dirsek göğsün önünde, omzun ≈13 cm önünde ve ≈23 cm altındadır. `solveArm` artık şunları alır:
- `palm`, `fingers`: el yönü hedefleri. Verilince ön kol dönüşü de bilinmeyen olur.
- `elbowRel`: dirsek hedefi.

Yalnız yön hedefi verilince çözücü dirseği gövdenin içine soktu. Dirsek hedefi şarttır.

**Uzanma yolu.** Eklem açılarını ara değerlemek (kademeli bile olsa) eli yana savurdu. İnsan uzanırken eklem
açılarını değil, **elin yolunu** planlar. Yol düzgün ve neredeyse düzdür, hız eğrisi çan biçimlidir (Flash & Hogan,
minimum sarsıntı). `P.gesture` yol kipi bunu yapar:
- El, dinlenme konumundan hedefe min-jerk bir yay üzerinde gider, gövdeden ≈7 cm önden geçer.
- Her karede bir önceki çözümden başlayan IK çözülür.
- Yön ve dirsek hedeflerinin ağırlığı yol boyunca artar.

'çene' hedefi bu kipi kendiliğinden kullanır.

## 17. Erkek kaşı, kirli sakal, saç yanları ve giysi dökümü (`gercek.js` `BROW`, `addStubble`, `drapeEnvelope`)

**Kaş cinsiyete göre farklıdır.** Erkek kaşı supraorbital çıkıntının (kaş kemiği) tam üzerinde, düz ve kalın durur.
Kadın kaşı ise birkaç mm yukarıda, kemerli ve kuyruğa doğru incelir. Göz çukuru derin olan erkekte kaş daha alçaktadır.
Eski kaş yanlış görünüyordu: ≈2 cm yukarıda, gökkuşağı kemerli, ince kuyruklu ve kenarları keskindi. Bu, alınmış ya da çizilmiş "bakımlı kadın kaşı" gibi okunuyordu.

Yeni kaş (`BROW` ve deri.js'te `BROW_DEF`; JS kök örnekleme ile GLSL maske aynı parametreleri kullanır):
- Merkez göz merkezinin ≈1 cm üstünde. Kemer 3 mm, kuyruk 3 mm iner.
- Yarı kalınlık baştan kuyruğa 5,8 → 5,2 → 2,8 mm.
- Baş, burun kökünde yumuşak geçişle seyrekleşir; deri görünür, kıllar dik durur.
- Alt kenar yoğun, üst kenar seyrek.
- Sınırın dışında tek tük başıboş kıllar var, ama yalnız kaş boyunca (kuyruğun ötesinde yok).
- Kıllar daha uzun (6–9 mm) ve deriye daha yatık.
- `globalThis.__BROW` ile denemede değiştirilebilir.

**Kirli sakal, erkek yüzünün en güçlü "gerçek kişi" ipucudur.** Yalnız renk gölgesi (mavi-gri koyulaşma) yakın planda
boyalı görünür. `addStubble` tek tek kısa telleri ekler:
- ≈24 bin tel, uzunluk 0,7–1,5 mm. Bu 1–2 günlük uzamaya denk gelir; sakal günde ≈0,4–0,5 mm uzar.
- Kalın (0,09 mm), koyu ve küt uçlu.
- Yön bölgeye göre değişir: yanakta aşağı, bıyıkta aşağı-yana, çene altı ve boyunda yukarı-yana. Teller deriden ≈30–50° kalkık.
- Bölge `beardMaskJS` ile belirlenir (deri.js `beardMask` eşi). Sınırlar: yanak çizgisi favoriden ağız köşesine çapraz iner, boyun çizgisi gırtlak üstünde.
- Yoğunluk bölgeye göre değişir: bıyık ve çene yoğun, yanak seyrek.
- Burun dışlama elipsi bıyığı yememeli. İlk denemede üst dudak boş kalmıştı.

**Saç yanları kısa kesilir.** Şakaktan kökenlenen uzun teller aşağı sarkınca, kafa elipsoidinin dışında kafadan ayrık,
dik kenarlı bir perde oluşuyordu; profilde "kask" gibi görünüyordu. Çözüm:
- Yanlarda (|y| > 4,5 cm) uzunluk yüksekliğe göre kısalır.
- Teller kulağa doğru geriye yatar; hacim azalır.
- Kulak kepçesi dışlaması dikdörtgen kutu yerine yumuşak elips oldu. Kutu favoride basamak bırakıyordu.

**Giysi gövdeyi sarmaz, destek noktalarından sarkar.** Tişört göğüs ve kürek kemiğinden (destek) aşağı dik iner.
Belin, bel çukurunun ve göğüs altının içbükeyliğini izlemez. Desen çiziminde bu "sarkma/boru (pipe) kıvrımı" ailesidir;
klasik yedi kıvrım türü boru, zikzak, sarmal, yarım kilit, bez, düşme ve durgundur. `drapeEnvelope` bunu yapar:
- Gövde 1 cm'lik z dilimlerine ve 96 açı kutusuna bölünür. Her hücrede en büyük yarıçap bulunur.
- Yukarıdan aşağı "max(kendi, üstteki − daralma)" uygulanır.
- Yatayda ±52°'lik kiriş izdüşümüyle (yaklaşık dışbükey zarf) göğüsler arası köprülenir.
- İnce ağ köşesi zarfa kadar dışa ötelenir, en çok 1,6 cm. Boşlukta sarkma kıvrımları büyür.

Bu işte öğrenilen dersler:
- Zarf dilimleri ara değerlenmeli ve yumuşatılmalı. Yoksa göğüs altında yatay kontur çizgileri çıkar.
- Köprüleme dar olursa (±26°) her göğüs kası ayrı bir tümsek olarak kalır ve altından perde sarkar. Bu, kadın
  göğsü gibi okunur. Köprü geniş, dökülme koltuk altı hizasından başlamalı.
- Boşluk sınırlanmalı. Yoksa kol göğsün önüne geldiğinde kumaş kola girer.

## Kaynaklar

- Blender Kılavuzu — F-Curves: <https://docs.blender.org/manual/en/2.90/editors/graph_editor/fcurves/introduction.html>, <https://docs.blender.org/manual/en/3.3/editors/graph_editor/fcurves/properties.html>
- Blender Studio — Animation Fundamentals: <https://studio.blender.org/training/animation-fundamentals/5d70d714521d407842bf90fd>
- Washington Üniv. — animasyon ilkeleri: <https://courses.cs.washington.edu/courses/cse459/10wi/content/html/exercises/animation_principles.html>, <https://courses.cs.washington.edu/courses/cse457/03sp/lectures/animation-principles.pdf>
- Adobe — Principles of animation: <https://www.adobe.com/creativecloud/animation/discover/principles-of-animation>
- Creative Bloq — key, fill ve rim ışığı: <https://www.creativebloq.com/3d/how-to-use-key-fill-and-rim-lighting-in-3d-art>
- BlenderNation — sinematik ortam ışığı: <https://www.blendernation.com/2026/10/28/cinematic-lighting-for-3d-environments-the-monastery-dungeon/>
- Digital Production — Blender'da sinematik render: <https://digitalproduction.com/2020/09/11/cinematic-rendering-blender/>
- Packt — Noise düzenleyicisi: <https://packtpub.com/en-DK/product/realizing-3d-animation-in-blender-9781801077217/chapter/chapter-11-f-curve-modifiers-14/section/using-the-noise-modifier-ch14lvl1sec92>
- Camera Shakify: <https://extensions.blender.org/add-ons/camera-shakify/>
- BlenderNation — el kamerası: <https://www.blendernation.com/2020/01/06/animate-handheld-cameras-in-blender-lazy-tutorials/>
- No Film School — kadraj ve kompozisyon: <https://www.nofilmschool.com/rules-of-cinematic-framing-and-composition>
- Videomaker — kompozisyon: <https://www.videomaker.com/?p=17000>
- Blender gerçekçi göz eğitimi: <https://en.wikibooks.org/wiki/Blender_3D:_Noob_to_Pro/Realistic_Eyes_In_Blender>
- 3D World — kornea kırılması: <https://www.pressreader.com/australia/3d-world/20171004/283089889341778>
- Poliigon — geometri düğümleriyle çevre dağıtımı: <https://www.blog.poliigon.com/blog/environment-scattering-with-geometry-nodes-in-blender>
- Scatter5 — rüzgâr ve kümeler: <https://sites.google.com/view/scatter5docs/manual/example-files>
- Çam ormanı ve LOD kayalar: <https://www.udemy.com/course/creating-a-fir-and-pine-forest-in-blender/>
- Kare hızı ve 180° obtüratör: <https://fiveable.me/advanced-cinematography/unit-1/frame-rates-shutter-angles/study-guide/hwxrSMctaGXKniFs>
- 24'ten 60 fps'ye geçiş: <https://community.adobe.com/t5/character-animator-discussions/are-any-downsides-to-changing-fps-from-24-to-60/m-p/13010413>
- Íñigo Quílez — SDF ilkelleri ve yumuşak birleşim (smooth min): <https://iquilezles.org/articles/distfunctions/>, <https://iquilezles.org/articles/smin/>
- L. G. Farkas, *Anthropometry of the Head and Face* (2. bs., Raven Press, 1994): yüz ölçüleri
- three.js — MeshPhysicalMaterial (specularIntensity, sheen): <https://threejs.org/docs/#api/en/materials/MeshPhysicalMaterial>
- MakeHuman lisansı (çekirdek varlıklar CC0): <https://static.makehumancommunity.org/about/license.html>, 2020 değişikliği: <https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html>
- E. Penner, G. Borshukov, "Pre-Integrated Skin Shading", *GPU Pro 2* (2011): <https://www.gameenginegems.com/gemsdb/article.php?id=1103>, SIGGRAPH 2011 sunumu: <https://www.slideshare.net/slideshow/penner-preintegrated-skin-rendering-siggraph-2011-advances-in-realtime-rendering-course/13966747>
- J. Jimenez vd., "Separable Subsurface Scattering", CGF 2015: <https://graphics.unizar.es/papers/Separable-Subsurface-Scattering.pdf>
- GPU Gems 3, bölüm 14 (gerçek zamanlı deri): <https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch14.html>
- Deri gölgelendirme notları: <https://jonmoore.squarespace.com/blog/2014/4/19/notes-on-skin-shading.html>
- M. Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU" (2010): <https://docs.unrealengine.com/4.27/Attachments/RenderingAndGraphics/Materials/BumpMappingWithoutTangentSpace/mm_sfgrad_bump.pdf>, yüzey gradyanı: <https://zero-radiance.github.io/post/surface-gradient>
- Kırpma ve sakkad süreleri: <https://arxiv.org/pdf/0802.2201>, <https://sites.pitt.edu/~neg8/rajimages/pdf/2005-1718.pdf>
- T. Scheuermann, "Practical Real-Time Hair Rendering and Shading", SIGGRAPH 2004: <https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Scheuermann_Practical-Real-Time-Hair-Rendering-and-Shading.pdf>, GDC 2004 slaytları: <https://web.engr.oregonstate.edu/~mjb/cs557/Projects/Papers/HairRendering.pdf>
- S. Marschner vd., "Light Scattering from Human Hair Fibers", SIGGRAPH 2003: <https://w1.graphics.cornell.edu/pubs/2003/MJC+03.pdf>
- Duchenne gülüşü ve AU6/AU12 tartışması: <https://pmc.ncbi.nlm.nih.gov/articles/PMC7193529>, <https://imotions.com/blog/learning/research-fundamentals/duchenne-smile/>
- K. Schmidt vd., poz verilmiş ve kendiliğinden gülümsemelerin zamanlaması: <https://sites.pitt.edu/~kschmidt/schmidt06DS.pdf>, <https://ri.cmu.edu/?p=8877>
- İfade asimetrisi ve başlangıç yanı: <https://pmc.ncbi.nlm.nih.gov/articles/PMC2668537>, <https://pages.ucsd.edu/~pwinkielman/carr-korb-niedenthal-winkielman-JESP.pdf>
- Gülmenin ritmi (≈5 Hz "ha" darbeleri): <https://Ibug.Doc.Ic.Ac.Uk/media/uploads/documents/shortintrotolaughter.pdf>, <https://www.coli.uni-saarland.de/~trouvain/trouvain_2003_icphs.pdf>
- T. Flash, N. Hogan, "The coordination of arm movements" (minimum sarsıntı), J. Neurosci. 1985: <https://dspace.mit.edu/entities/publication/3712953d-26df-40cd-b6b7-fa7311b38f72>, açıklamalı defter: <https://nbviewer.jupyter.org/github/demotu/BMC/blob/master/notebooks/MinimumJerkHypothesis.ipynb>
- Ayakta duruş salınımı frekans bantları: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4393163/>, <https://pmc.ncbi.nlm.nih.gov/articles/PMC8989851>
- Konuşmada baş hareketi kinematiği (Hadar vd.; dinleyici başı sallama): <https://pmc.ncbi.nlm.nih.gov/articles/PMC7054373>, <https://arxiv.org/pdf/2607.12329>
- Yay-sönümleyici ile ikincil hareket ve eklemlerin sırayla kırılması: <https://par.nsf.gov//servlets/purl/10437993>, <https://isicazy.myblog.arts.ac.uk/?p=55>, <https://pixl.cs.princeton.edu/pubs/Willett_2017_SMF/paper.pdf>
- Kol-kürek ritmi (2:1): <https://www.physio-pedia.com/Scapulohumeral_Rhythm>, <https://pmc.ncbi.nlm.nih.gov/articles/PMC3377910>
- Doğrusal karışım derilemenin hacim kaybı ve çift dördey çözümü: <https://www.cs.utah.edu/~ladislav/kavan07skinning/kavan07skinning.pdf>, <https://la.disneyresearch.com/wp-content/uploads/Real-time-Skeletal-Skinning-with-Optimized-Centers-of-Rotation-Paper.pdf>
- Gevşek el duruşu (MCP/PIP/DIP aralıkları): Lee & Jung, <https://yadda.icm.edu.pl/baztech/element/bwmeta1.element.baztech-785f4b91-56ad-477b-8b98-36d5dc7e344c/c/Lee.pdf>; el muayenesi: <https://www.taylorfrancis.com/books/9780429089152/chapters/10.1201/9781498713283-85>; parmak kaskadı: <https://thieme.in/image/catalog/Agrawal_2_Chapter.pdf>; Neff & Seidel, el dinlenme pozu modeli: <https://www.cs.ucdavis.edu/~neff/papers/amdo_06_NeffSeidel.pdf>
- Kaş bölgeleri ve kıl yönü: <https://pmc.ncbi.nlm.nih.gov/articles/PMC7982014/table/T1>, <https://kopelmanhair.com/blog/why-do-my-eyebrow-hairs-grow-in-different-directions/>; kaş kılı biyolojisi: <https://pubmed.ncbi.nlm.nih.gov/24385126/>; kıl kılavuzu ve yoğunluk haritası: <https://anatomy4sculptors.com/blog/realistic-human-3d-model-hair-teeth/>; EMS kaş yeniden yapılandırma: <https://arxiv.org/abs/2309.12787v1>
- Deri gölgelendirme: GPU Gems 3 bölüm 14 (d'Eon & Luebke), <https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch14.html>; d'Eon vd., <https://research.nvidia.com/publication/efficient-rendering-human-skin>; NVIDIA Advanced Skin: <https://developer.download.nvidia.com/presentations/2007/gdc/Advanced_Skin.pdf>; Sander 2004: <https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Sander_Real-Time-Skin-Rendering-on-Graphics-Hardware.pdf>
- Işık geçirgenliği: Jimenez vd., <https://graphics.unizar.es/papers/Real-Time-Realistic-Skin-Translucency.pdf>; Whelan tezi: <https://publications.scss.tcd.ie/theses/diss/2009/TCD-SCSS-DISSERTATION-2009-061.pdf>
- Pratik deri: Unreal deri kılavuzu, <https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-human-skin-in-unreal-engine>; <https://nofilmschool.com/cgi-skin>; <https://arxiv.org/pdf/2611.14451>
- Duchenne gülüşü (AU6 + AU12): Ekman, Davidson & Friesen 1990, <https://pubmed.ncbi.nlm.nih.gov/2319446/>; Ekman 1993, <https://sanlab.psych.ucla.edu/wp-content/uploads/sites/31/2016/03/Ekman-American_Psychologist_1993.pdf>; güncel değerlendirme: <https://pmc.ncbi.nlm.nih.gov/articles/PMC8317937>
- Uzanma yolu (minimum sarsıntı, düz yol, çan biçimli hız): Flash & Hogan 1985, <https://pmc.ncbi.nlm.nih.gov/articles/PMC6565116>
- Erkek kaşı (topografik analiz): <https://read.qxmd.com/read/16052142/the-male-eyebrow-a-topographic-anatomic-analysis>
- İdeal kaş biçimi ve konumu: <https://pubmed.ncbi.nlm.nih.gov/25348339/>
- Kaş kılının biyolojisi ve yapısı: <https://pubmed.ncbi.nlm.nih.gov/24385126/>
- Kaş kemiği (supraorbital çıkıntı) cinsiyet farkı: <https://futurelearn.com/info/courses/forensic-facial-reconstruction/0/steps/25656>
- Sakal bölgeleri (yanak çizgisi, boyun çizgisi): <https://beards.org/terminology.php>, <https://www.wikipedia.org/wiki/Facial_hair>
- Yedi kıvrım türü: <https://www.proko.com/lesson/a-review-of-the-7-folds>, *Drawing the Draped Figure* (Dover): <https://mitpressbookstore.mit.edu/book/9780486418025>
- Gerçek zamanlı deri (GPU Gems 3, bölüm 14): <https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch14.html>
