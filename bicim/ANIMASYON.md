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
   ```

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
