# Biçim betik arayüzü ve komut satırı render

Biçim'de sahneler fareyle olduğu kadar **JavaScript ile** de kurulabilir. Aynı betik hem
uygulamanın içinde (Render › Betik Çalıştır…) hem de komut satırında başsız tarayıcıyla
çalışır ve video olarak işlenir. `films/fener.js` ve `films/atesbocegi.js` bu yolla yapılmış kısa filmlerdir.
Animasyon zanaatı üzerine notlar için [ANIMASYON.md](ANIMASYON.md) dosyasına bakın.

## Hızlı başlangıç

```js
// films/benim.js
export default async function (api) {
  api.clear();
  api.scene({ start: 1, end: 96, fps: 24, w: 1280, h: 720, scale: 100 });
  api.world({ color: '#1b2233', strength: 0.6, fog: 0.01 });
  api.mesh('plane', { params: { size: 30 }, color: '#4c5a4a', rough: 0.9 });
  const top = api.mesh('uvsphere', { p: [-4, 0, 1], smooth: true, color: '#e0442e' });
  api.key(top, 1, { p: [-4, 0, 1] })
     .key(top, 48, { p: [0, 0, 3], ease: 'out' })
     .key(top, 96, { p: [4, 0, 1] });
  api.light('sun', { rot: [40, 0, 30], power: 3 });
  api.camera({ p: [0, -12, 4], target: [0, 0, 1.5], fov: 40 });
  api.title({ start: 1, end: 40, text: 'MERHABA', sub: 'İlk animasyonum' });
}
```

Uygulamada çalıştırmak için betiğin gövdesini **Render › Betik Çalıştır…** penceresine
yapıştırın (`api` hazır gelir) ya da dosyayı `films/` altına koyup `window.bicim.loadFilm('films/benim.js')` çağırın.

## Komut satırı

```bash
node tools/render.mjs films/fener.js -o fener.mp4
node tools/render.mjs films/fener.js --frame 180 -o kare.png
node tools/render.mjs films/fener.js --start 1 --end 48 --width 640 --height 360 -o deneme.webm
node tools/render.mjs films/fener.js --project fener.bicim.json   # yalnızca proje dosyası
node tools/render.mjs sahne.bicim.json -o sahne.mp4               # uygulamada kaydedilmiş proje
node tools/render.mjs films/filiz.js --1080p -o filiz.mp4         # 1920×1080 (--720p, --1440p, --4k)
node tools/render.mjs films/atesbocegi.js --out-fps 60 -o a60.mp4  # 24 fps animasyonu 60 fps işle
node tools/render.mjs films/filiz.js --engine path --spp 256 --frame 900 -o k.png
```

`--gl auto|llvmpipe|swiftshader|gpu`: varsayılan Linux'ta Xvfb + llvmpipe'tır (ışın izleyici
SwiftShader'da yanlış derleniyor, bkz. [ISIN.md](ISIN.md)). GPU'lu makinede `--gl gpu` kullanın.
Uzun işleri `--start/--end` ile parçalara bölüp `ffmpeg -f concat -c copy` ile birleştirebilirsiniz.

**Döşemeli (tile) yüksek çözünürlük:** tek bir ışın izlenmiş kare arka plan iş süresini (2 saat) aşıyorsa kareyi
örtüşen dikdörtgenlere bölün. `--tile x,y,w,h` tam karenin (genişlik/yükseklik × `--scale`) yalnız o dikdörtgenini,
kamera izdüşümünü kaydırarak işler; alan derinliği ve ışık aynıdır. Ekran konumuna bağlı son işlem (vinyet, renk
sapması, gren) döşemede kapalıdır, birleştirici tam karede uygular:

```bash
python3 tools/doseme.py plan 2560 1072 2 1 48          # → 0,0,1328,1072 ve 1232,0,1328,1072
node tools/render.mjs films/ev.js --frame 3 --spp 192 --scale 200 --tile 0,0,1328,1072 -o a.png
node tools/render.mjs films/ev.js --frame 3 --spp 192 --scale 200 --tile 1232,0,1328,1072 -o b.png
python3 tools/doseme.py birlestir kare.png 2560 1072 --ov 48 --vignette 0.24 --chroma 0.3 --grain 0.02 a.png@0,0 b.png@1232,0
```

Gerekenler: Node 18+, Playwright (`npm i -D playwright && npx playwright install chromium`),
MP4 için `ffmpeg`. Araç kendi küçük HTTP sunucusunu açar; ayrıca sunucu gerekmez.
Video, tarayıcının WebCodecs kodlayıcısıyla kare kare (gerçek zamandan bağımsız) üretilir;
`--frames` ile PNG kare dizisi + ffmpeg yoluna geçilebilir.

## API başvurusu

Konumlar metre, **açılar derece** cinsindendir. Z ekseni yukarıdır. Nesne alan her işlev
nesnenin kendisini, adını (`'Ada'`) ya da kimliğini kabul eder.

| İşlev | Açıklama |
|---|---|
| `clear()` | Boş sahne; dünya, kesmeler ve yazılar sıfırlanır |
| `scene({start, end, fps, w, h, scale, shadows, mbps, engine, spp, bounces, denoise, clamp, outFps})` | Kare aralığı ve çıktı ayarları. `engine: 'path'` ışın izleme ([ISIN.md](ISIN.md)), `outFps` çıktı kare hızı (ör. 24 fps animasyonu 60 fps olarak işler) |
| `onFrame(fn)` | Her kare (kesirli olabilir) çağrılır: prosedürel animasyon, rüzgâr |
| `deform(nesne, (rest, out) => …)` | Hızlı köşe deformasyonu (genelde `onFrame` içinde) |
| `world({color, strength, env, fog, fogColor, sky})` | Gökyüzü rengi, ortam ışığı, stüdyo yansıması, üstel sis; `sky` ile prosedürel gök (aşağıya bakın) |
| `post({...})` | Sinematik son işlem: `samples` (MSAA), `motionBlur` (alt kare sayısı), `shutter`, `bloom`, `bloomThreshold`, `bloomRadius`, `exposure` (EV), `contrast`, `saturation`, `temperature`, `tint`, `lift`/`gain` (`[r,g,b]`), `vignette`, `grain`, `enabled`, `toneMap` (`'agx'` varsayılan: gerçekçi, parlak ışıkta doygun renkleri soldurur; `'neutral'`: canlı renkleri korur; `'aces'`); film görünümü: `curve` (0–1 S eğrisi), `shadowTint`/`highlightTint` (`[r,g,b]`, gölge/ışık renk tonlaması, ≈±0,03), `bloomTint` (halasyon rengi, ör. `[1, 0.78, 0.62]`), `chroma` (kenarda yanal renk sapması, piksel; ≈0,3, 1 fazla), `grainSize` |
| `dof(kamera, {focus, fstop})` | Alan derinliği; `focus` metre ya da takip edilecek nesne |
| `shake(nesne, {pos, rot, freq, seed, start, end, fade})` | El kamerası titreşimi (Blender'ın F-eğrisi *Noise* düzenleyicisi gibi, anahtarların üstüne eklenir) |
| `path(nesne, noktalar, f0, f1, {step, closed, speed, follow, bank, pitch, yawOffset})` | Catmull-Rom yol boyunca hareket; `follow` yöne döner, `bank` dönüşte yatar, `speed: 'ease'` yavaş başlar/biter |
| `empty(seç)` | Görünmez pivot/ebeveyn (karakter iskeleti kurmak için) |
| `mesh(tür, seç)` | İlkel şekil: `cube plane grid circle uvsphere icosphere cylinder cone torus`; `params` ile boyutlar (ör. `{radius, depth, vertices}`) |
| `lathe(profil, seç)` | Torna (döndürme) yüzeyi: `profil = [[r, z], …]` Z ekseni çevresinde döner. Profil sırası önemsizdir, yüzler kendiliğinden dışa bakar; r = 0 uç kutba iner. `segments` (48), `caps` (açık uçları kapat), `flip`, `angle` (derece). İnce kabuk (abajur) için `side: 'double'` ya da `mods: [{type: 'solidify'}]`. Varsayılan `smooth: 40` |
| `tube(noktalar, r, seç)` | Eğri boyunca boru (kablo, kol, çerçeve): `r` sayı, nokta başına dizi ya da `t → r` işlevi (değişken yarıçap). `segments` (16), `closed`, `caps` |
| `spring({radius, pitch, turns, wire})` | Z ekseni boyunca helezon yay (`pitch`: tur başına yükselme, `wire`: tel yarıçapı). `p`/`rot`/`s` ile yerleştirilir |
| `box([x, y, z], {round, segments})` | Yuvarlatılmış kutu (merkez nesne konumunda): `round` yarıçap (m), `segments: 1` düz pah. Varsayılan `smooth: 35` |
| `between(a, b)` | İki nokta arasına oturtma: `{p, rot, length}`; nesnenin yerel +Z ekseni a→b'ye hizalanır (ör. `const B = api.between(a, b); api.mesh('cylinder', {params: {radius: .004, depth: B.length}, p: B.p, rot: B.rot})`) |
| `bounds(nesne?)` | Dünya sınır kutusu `{min, max, size}` (nesne verilmezse tüm görünür ağlar): ölçü denetimi |
| `info()` | Işıkların gerçek dünya konumu/yönü/gücü ve küçük nesnelerin sınır kutusu (metin). Komut satırında `--info` |
| `meshFrom(verts, faces, seç)` | Köşe `[[x,y,z],…]` ve yüz `[[i,j,k,…],…]` listesinden mesh; `{verts, faces}` nesnesi de olur |
| `light(tür, seç)` | `point`, `sun`, `spot`, `area`; `power` (W, güneşte şiddet), `color`, `angle`, `blend`, `shadow`, `radius` (yumuşak gölge, ışın izleme), `sunAngle` (güneş açısal çapı, derece), `shadowSize`. Gölge: `shadowNear` (spot/nokta, varsayılan 0,02 m), `shadowFar` (200), `shadowBias`, `normalBias` (0,02 m; ince kabuklarda ≈0,003), `shadowMap` (çözünürlük, 1024). Spot `angle` **tam** koni açısıdır (derece), `blend` yarı gölge oranı. Işık nesnenin tam konumundadır ve yerel −Z'ye bakar. Masa lambası ölçeği (0,3 m'den): spot ≈20–60 W. **Alan ışığı** (`area`): dikdörtgen, yerel −Z'ye bakar, `size: [x, y]` (m); ışın izleyicide gerçek alan (yumuşak gölge, MIS), rasterde geniş yumuşak spot. Pencere ışığı için cam bölmesini tam kaplayacak boyutta, camın iç yüzüyle kasanın arasına koyun (`films/kazan_vitrin.js`) |
| `camera(seç)` | `fov` (dikey, derece), `near`, `far`, `active`, `dof: {focus, fstop}`; ilk kamera etkin olur |
| `parent(çocuk, ebeveyn, dünyayıKoru=false)` | Hiyerarşi; çocuk ebeveynle birlikte hareket eder |
| `aim(nesne, hedef)` | Kamerayı/ışığı hedef noktaya çevirir |
| `key(nesne, kare, kanallar)` | Anahtar kare (aşağıya bakın) — zincirlenebilir |
| `keys(nesne, {kare: kanallar, …})` | Birden çok anahtar |
| `spin(nesne, 'z', f0, f1, derece)` | Doğrusal sürekli dönüş |
| `cut(kare, kamera)` | O kareden itibaren bu kameraya kes |
| `title({start, end, text, sub, card, size, y, fade, color, align})` | Başlık / alt yazı / siyah kart (karartma) |
| `title({start, end, label: true, at, local, text, sub, dx, dy, accent, size})` | 3B işaret etiketi: `at` dünya noktası `[x,y,z]` ya da nesne adı (`local` ile o nesnenin yerel noktası). Noktadan uzayan çizgi ve koyu kutu; `dx/dy` yazının noktaya göre kayması (yükseklik oranı), kutu ekrandan taşacaksa öbür yana geçer |
| `title({start, end, panel: true, year, text, lines, accent, x, y, width})` | Belgesel bilgi paneli: yarı saydam panel, renkli şerit, büyük yıl, başlık ve bilgi satırları (`lines` dizisi). `x`/`y` panelin sol-alt köşesi (0–1), `width` genişlik oranı. Girişte yana kayar |
| `edit(nesne, pm => …)` | Geometriyi doğrudan düzenle (`pm.verts` THREE.Vector3 dizisi, `pm.faces`) |
| `find(ad)`, `frame(f)`, `done()` | Arama, kareye git, kurulumu bitir (uygulama bunu kendisi çağırır) |
| `renderPNG(kare, {w,h})` | Tek kare → PNG veri adresi |
| `renderVideo({start, end, onProgress, signal})` | WebM `Blob` |

**Ortak seçenekler** (`mesh`, `meshFrom`, `light`, `camera`): `name`, `p` (konum), `rot`
(Euler, derece), `s` (sayı ya da `[x,y,z]`), `target` (bakılacak nokta), `parent`, `visible`.
**Malzeme**: `side` (`'double'`: ince kabuk iki yüzden görünür, `'back'`), `receiveShadow` (false: gölge almaz), `color`, `metal`, `rough`, `emissive`, `emissiveStrength`, `opacity`,
`blend: 'add'` (ışık huzmesi/parıltı için toplamalı karışım), `castShadow`, `smooth`,
Gelişmiş katmanlar: `clearcoat`, `clearcoatRough`, `sheen`, `sheenColor`, `sheenRough`, `transmission`, `ior`, `thickness`, `subsurface`, `subsurfaceColor`, `specular` (yansıma şiddeti, varsayılan 1; saç teli ve kirpikte 0–0,1), `thin` (ışın izleyicide ince cam kabuk: opaklıkla taklit edilen ampul camı yazı-tura yerine Fresnel yansıması + düz geçişle izlenir),
`surf: {type, dust, dustTop, scale, axis, offset}` yordamsal kaplama (nesne uzayında gürültü, `fwidth` ile söner): `paint` (renk dalgası, alt kenarda toz,
clearcoat normalinde portakal kabuğu), `wood` (damar halkaları), `leather` (gren), `fabric`, `rubber` (toz), `metal`/`iron` (oksit,
pürüz), `chrome` (hafif lekelenme), `concrete` (ham beton: lekeler, kabarcık boşlukları), `marble` (damarlı; `vein` damar rengi),
`brushed` (fırçalanmış metal; çizgiler `axis` boyunca). Mimari kaplamalar: `stone` (düzensiz taş örgü, Voronoi; `vein` derz harcı rengi, `scale` ≈ metrede taş sayısı),
`tile` (kare karo; `scale` metrede karo, `vein` derz rengi; 60 cm traverten ≈1,67, mozaik ≈40), `plaster` (sıva: lekeler, alt kenarda
`dust`/`dustTop` kirlenme), `parquet` (şaşırtmalı tahta, tahta başına ton ve farklı lif/halka; `scale` metrede tahta sırası, boy 1,4 m),
`foliage` (yaprak kütlesi: Voronoi küme hücreleri, aralarında koyu boşluk, `vein` yaprak altı rengi; `scale` ≈ 1/küme boyu, zeytin 7, selvi 11),
`meadow` (geniş arazi: saman / koyu örtü (`vein`) / kızıl toprak lekeleri; `scale` ≈0,09; sheen'i düşük tutun). `tile` ve
`parquet` için `axis` yüzeyin **normal** eksenidir (zemin `'z'`, güneye bakan duvar `'y'`). Bu kaplamalar nesne uzayında çalışır:
dünya hizalı desen için parçaları dünya başlangıcında tek ağda birleştirin (`lib/ev.js` `bx` toplu ağları böyle kurar). `axis` (`'x'`/`'y'`/`'z'`): ahşap damarı ve fırça yönü; `offset` [x,y,z]: desen
merkezi (ör. ahşap halka merkezini kaydırıp düz damar elde etmek). `dustTop`: tozun bittiği yükseklik (m, varsayılan 0,62 — araç
ölçeği; masa nesnesinde ≈0,05 ya da `dust: 0`). Araç malzemeleri `tools/araba/arabalar.mjs` `MAT` içinde tanımlı (`uret.mjs --teker` yeniler).
`rim: {min, pow}` röntgen kenarı: saydamlık bakış açısıyla değişir (`opacity × mix(min, 1, (1−|N·V|)^pow)`). Kameraya dönük
yüzler neredeyse görünmez, dış hatlar belirgin kalır. Yarı saydam gövdeyle mekanizma göstermek için (`otomobil_mekanizma.js` `ghost`).
`smooth`: `true` tam yumuşak, sayı (ör. `35`) otomatik yumuşatma açısı (Blender *Auto Smooth*: pahlı kutuda düz yüzler bükülmez).
Bilinmeyen bir seçenek yok sayılır ve render günlüğüne `[Biçim] …: bilinmeyen seçenek` uyarısı düşer.
`mods: [{type:'subsurf', levels:2}, {type:'mirror', axis:'x'}, {type:'array', count:5, ox:1.2}, {type:'solidify', thickness:0.05}]`.

**Anahtar kare kanalları** (`key`): `p`, `rot`, `s`, `aim` (o karedeki konumdan hedefe bakış,
dönüş sarmalanması otomatik), malzeme için `color`, `emissive`, `emissiveStrength`, `opacity`,
ışık için `power`, `lightColor`, kamera için `fov`. Her kanal kendi anahtarları arasında ayrı
ayrı ara değerlenir. `ease` bir anahtardan sonraki geçişi belirler:
`auto` (varsayılan — Blender'ın *Auto Clamped* Bezier tutamaçları: anahtarlardan yumuşakça
geçer, tepe noktalarında aşma yapmaz), `smooth`, `linear`, `constant`, `in`, `out`, `inout`,
`back` (geri çekilip fırlama), `elastic`, `bounce`.

**Prosedürel gök** (`world({sky})`): `{zenith, horizon, ground, curve, glow: {dir:[x,y,z], color, size (derece), power, halo}}`
ya da birden çok parıltı için `glows: [...]`. Gök hem arka plan hem ortam aydınlatması/yansıması olarak kullanılır.
Bulutlar: `clouds: {cover (0–1), scale, seed, color, shade, bright, opacity}`: gök kubbesine izdüşürülmüş fbm tabakası;
güneşe bakan yüz aydınlık, alt yüz `shade` renginde. Bulut varken doku 1024×512 olur. Saydam nesneler (opacity < 1)
gölge almaz (gölge sivilcesi kumlanması); gerekirse malzemede `receiveShadow: true`.

## Uygulama içinde

- **Ctrl+P / Alt+P**: ebeveyn ata / temizle (sahne ağacı girintili gösterir).
- Malzeme, ışık ve kamera panellerindeki **◆** düğmeleri renk, güç ve lens için anahtar ekler;
  Nesne › Animasyon bölümünde anahtarın geçiş türü seçilir.
- Render sekmesi: **Kamera kesmeleri**, **Yazı kartları**, video bit hızı; **Ctrl+F12** animasyonu
  işler ve WebM olarak indirir. **Son işlem** bölümü hareket bulanıklığı, parlama ve renk ayarlarını;
  kamera verisi sekmesindeki **Alan derinliği** bölümü odak ve f-durağını düzenler. Dünya sekmesinde sis.

### Yürüme kipi (birinci şahıs gezinme)

Görünüm › **Yürüme Kipi** ya da **Shift+`**. Hazır gezinti: Render › **Zeytinli Ev — içinde gez** (gündüz) /
**akşam gezintisi** (mavi saat; iç ışıklar yanık). Görünüme tıklayınca fare kilitlenir ve bakışı çevirir.

| Tuş | İş |
|---|---|
| W A S D / oklar | yürü; **Shift** koş |
| Boşluk | zıpla (uçarken yukarı) |
| F | uçma: çarpışma ve yerçekimi kapalı, E/Q yukarı/aşağı |
| 1–9 | sahnenin tanımlı noktalarına ışınlan |
| tekerlek, + / − | hız |
| H | bilgi kutusunu küçült |
| Esc / sağ tık | önce fare kilidini, sonra kipi kapatır (yörünge görünümü bulunduğunuz yerden sürer) |

Dokunmatik ekranda görünümün sol %40'ında sürüklemek yürütür, sağında sürüklemek baktırır.
Çarpışma: kip açılırken her görünür ağa three-mesh-bvh ağacı kurulur (Zeytinli Ev: ≈1150 ağ, bir iki saniye) ve kapanınca bırakılır.
Diz, göğüs ve baş yüksekliğinde üçer ışın (merkez ve iki yan) duvarları, aşağı ışın zemini bulur; `step` (0,42 m) kadar
basamak kendiliğinden çıkılır. Cam (geçirgenlik > 0,5) ve yarı saydam yüzeylerden geçilir, yani sürme kapılar açık sayılır.

Sahne betiği ayarları verir:

```js
api.walk({
  start: [9.4, 3.65, 0], yaw: 180,            // ayak konumu; yaw derece (0 = +x, 90 = +y), pitch
  eye: 1.62, radius: 0.22, step: 0.42, speed: 1.5, fov: 62,
  points: [{ name: 'Salon', p: [-3.2, 5.6, 0], yaw: -75 }, …],   // 1–9 tuşları; z katın döşemesi
  ignore: ['oakZ', 'grass.*', …],              // çarpışmasız ağ adları (tam ad ya da düzenli ifade)
  solid: ['Havuz suyu'],                       // saydam olsa da üstünde yürünen ağlar
});
```

Kapı kanadını yürüme kipinde geçilebilir yapmak için onu ayrı bir toplu ağ anahtarına koyup (`def('doorGroove', M.black)`)
`ignore` listesine ekleyin. Tel, yaprak kartı ve çim gibi ince bitkiler de listeye girmeli; yoksa her tutam basamak sayılır.

## Kütüphaneler

Filmler `films/lib/` altındaki yeniden kullanılabilir modülleri içe aktarabilir:

```js
import * as D from './lib/doga.js';
import { createCharacter } from './lib/karakter.js';
import { createHuman } from './lib/insan.js';
import { createRealHuman, applySkin, addEyes, addBrows, addLashes, addHair, addShirt, addPants, relaxPose } from './lib/gercek.js';
```

**doga.js**:

- Yardımcılar: `hills` (fbm tepeler, düz merkez), `terrain`, `ring`, `rect`, `clusters` (kümeli
  dağıtım), `addPrim`, `tube`.
- Bitki örtüsü: `grass` (kıvrık yapraklar, renk tonları, `density`, rüzgâr), `flowers`, `tree`,
  `forest` (`'yayvan'` ya da `'çam'`).
- Zemin ayrıntısı: `rocks` (yosunlu), `litter` (yaprak döküntüsü).
- Hareket: `motes` (süzülen polen), `wind(api, mesh, ağırlıklar, {strength, freq, dir, gust})`.

**karakter.js**: `createCharacter(api, {name, palette, fps, scale})` ifadeli bir karakter kurar ve
katmanlı animasyon komutları verir. Komutlar kare cinsindendir. Hareket komutları bitiş karesini döndürür.

- Yer ve hareket: `place(f, [x,y], yaw)`, `walk(f, yol, {speed, stride})`, `turn(f, yaw, süre)`,
  `hop(f, hedef|null, {height, air})`.
- Yüz ve bakış: `look(f0, f1, nokta | f => nokta)`, `expr(f, 'mutlu'|'şaşkın'|'meraklı'|'üzgün'|'kararlı'|'hayran'|'nötr', süre)`,
  `blink(f)`.
- Jestler: `wave(f, süre, taraf)`, `reach(f, süre, taraf)`, `cheer(f, süre)`.
- `bake(f0, f1, H)`: tüm katmanları kare kare anahtarlara döker. Bunu en son çağırın.
- Konum sorguları: `posAt(f, H, z)`, `yawAt(f)` (kamera takibi için).

**insan.js**: `createHuman(api, {name, fps, skin, hair, hair2, brows, iris, iris2, lips, sweater, trousers, boots})`
gerçekçi oranlı bir yetişkin kurar (Z yukarı, yüz +x, boy ≈1,76 m). `SKIN_TONES` hazır ten renkleridir.

- Baş: SDF heykelden (elipsoit ve kapsüllerin yumuşak birleşimi) ışın yürütmeyle çıkarılan ağ. Gerçek göz
  yarığı, ayrı dudak ağı, kulak, tel tel saç (≈22 bin şerit), kaş, alt/üst kirpik.
- Gözler: göz akı, lifli iris, göz bebeği, kornea, karünkül; üst kapak kabuğu kırpmada ve bakışta iner.
- Gövde: kemik empty'leri (`pelvis, spine, chest, neck, head, upperArm/forearm/hand.L|R, thigh/shin/foot.L|R`)
  ve doğrusal karışımlı deri bağlama (LBS). Parmaklar tek parça tüp olup boğumlarından bükülür.
- Komutlar (kare cinsinden, zincirlenebilir):
  - `place(f, [x,y,z], yaw)`, `torso(f, {bend, side, twist})`
  - `arm(L|'R', f, {raise, forward, twist, elbow, wrist, wristSide, foreTwist})`, `leg(L, f, {forward, out, knee, ankle})`
  - `reach(L, f, [x,y,z], {wrist, wristSide, foreTwist, twistBias})`: avucu karakterin yerel uzayındaki
    noktaya götüren omuz/dirsek açılarını sayısal olarak çözer. `solveArm` yalnız açıları döndürür.
  - `fingers(L, f, {curl, spread, thumb})`: 0 gevşek, 1 yumruk.
  - `lookAt(f0, f1, nokta | f => nokta, {headAmount})`, `blink(f, süre)`.
  - `finish(f0, f1, {breath, idle})`: en sonda çağırın. Nefes, salınım, kendiliğinden kırpma, sakkad,
    bakışı izleyen kapaklar ve deri bağlama kancası eklenir.
- Kamera odağı için `dof: { focus: h.bones.head }` kullanın. Örnek: `films/deniz.js`; test sahneleri
  `films/insan_test.js` (yüz/beden kameraları) ve `films/insan_poz.js` (poz/deri testi).

**gercek.js** (tarama kalitesinde insan; örnek: `films/bakis.js`, test: `films/gercek_test.js`):

- `await createRealHuman(api, {name, asset})`: `films/varlik/mh_erkek.json` varlığını yükler; iskelet
  (`h.bones[ad]`, MakeHuman adları: `head`, `neck01`, `eye.L`, `upperarm01.R`, `finger2-1.L`…), dinlenme
  konumu ve ağırlıklar. `h.mk(grup, düzey, malzeme)` alt bölünmüş bir parça kurar (`'body'`).
- `await applySkin(api, h, parça, {micro, size, debug})`: deriyi pişirir ve deri gölgelendiricisini bağlar.
  `debug: 1` bölge maskelerini renkli gösterir.
- `addEyes`, `addBrows(api, h, parça, {count, color})` (erkek kaşı; biçim `BROW`, denemede `globalThis.__BROW`),
  `addStubble(api, h, parça, {length, count, color})` (kirli sakal telleri; `h.L` için önce `applySkin`), `addLashes`, `addHair(api, h, parça, {count, top, side, color})`,
  `addShirt(api, h, {color, neckZ, sleeve, hemZ, drape})` (`drape: {z1, taper, bridge, maxGap, folds}` göğüsten sarkma zarfı; `false` kapatır), `addPants(api, h, {color, waistZ, cuffZ})`,
  `relaxPose(api, h, kare, {arm, elbow, leg, curl})`.
- İfade: `h.shape(ad, kare, değer)` ya da yordamsal `h.addProc(f => ({ad: değer}))`. Adlar `h.shapeNames`
  (ör. `eye-left-closure`, `mouth-corner-puller`, `eyebrows-left-inner-up`). En sonda `h.finish()`.

- Ağız: `addMouth(api, h, {gum, archW})` tek tek dişler, diş eti ve çeneyle dönen dil kurar (`addLashes`'tan sonra).
- Saç gölgelendirici: `hairMaterial(malzeme, {spec1, spec2, exp1, exp2, shift1, shift2, tt, tipFade})`;
  `strandMesh(..., {hair: {...}})` teğet özniteliğini her kare günceller.
- `attachedMesh(api, h, geo, kökler, malzeme, xform)`: her köşe bir deri köşesini (iskelet + şekil) izler.
- Tek taraflı şekiller: her iki yanlı şeklin `ad@L` ve `ad@R` sürümü vardır (ör. `mouth-corner-puller@R`).
- Kırışıklıklar `applySkin` içinde şekil ağırlıklarından otomatik hesaplanır (`h.wrinkles`).

**mimik.js** (oyunculuk katmanı; örnek `films/ani.js`):

```js
const P = createPerformer(api, h, { fps: 60, seed: 5 });
P.look(0, { yaw: -13, pitch: 1 });                      // bakış (gövdeye göre °, + sol / + aşağı)
P.expr(1, 'gülümseme', { amount: .8, onset: .4, hold: 2, offset: 1 });   // IFADELER ya da {şekil: ağırlık}
P.nod(3); P.shake(4); P.tilt(5, 4); P.laugh(6, 1.6); P.sigh(9); P.shrug(11); P.blink(12);
P.bake(0, SÜRE);  h.finish();
```

Gövde: `P.shift(t, ±1, {dur})` ağırlık aktarımı (+1 sol bacak). Kol jesti:
`P.gesture(t, 'R', 'çene' | [x,y,z], {dur, hold, back, tw, curl, wrist, elbowOut, palm, fingers, elbowRel})`. El hedefe
uzanır, tutar ve bırakır; 'çene' başı izler, IK her kare çözülür. `palm`/`elbowRel` verilince (ya da 'çene'de) yol kipi:
el min-jerk yay üzerinde gider, yön ve dirsek hedefleri yol boyunca güçlenir. `gercek.js` ayrıca şunları sunar:
`handPose(api, h, f, {mcp, pip, dip, fan, thumb, curl, curlL, curlR})` (parmak eksenleri kemikten),
`solveArm(h, yan, hedef, {tw, wrist, palm, fingers, orientW, elbowRel, elbowW, x0})` (sayısal kol IK; `palm`/`fingers` avuç
normali ve parmak yönü hedefi, ön kol dönüşünü de çözer; `elbowRel` omza göre dirsek hedefi [ileri, dışa, yukarı]), `addCheekShapes(h)`
(yordamsal yanak kaldırma AU6: `cheek-raise`, `@L`, `@R`; `createPerformer` kendisi çağırır) ve `forearmTwist(h, yan, °)`. `relaxPose(api, h, f,
{arm, elbow, armFwd, twist, hand})` bunları kullanır. `createPerformer` seçenekleri: `autoShift`
(varsayılan açık), `breath` (sn), `facialNoise`, `rest` (dudak dinlenme şekilleri). `bake(t0, t1, {stance, feet,
arm, elbow, armFwd, hands, hand})`: kök (konum+dönme), bacaklar (IK), omurga, boyun, baş, gözler, köprücük ve kollar her kare yaylardan
geçirilip anahtarlanır. Yüz ağırlıkları önceden hesaplanır (gülmede çene de yaylıdır).

Hazır ifadeler (`IFADELER`): gülümseme, içten gülüş, kapalı gülümseme, şaşkınlık, üzüntü, kızgınlık, tiksinme,
korku, düşünceli, şüphe, küçümseme, kaş kaldırma, yorgun, dudak ısırma. Otomatik: kırpma, bakışa eşlik eden
kırpma, kapak takibi, VOR, mikro sakkad, yüz kıpırtısı, nefes, dudak dinlenmesi (`rest`). `bake` baş, boyun,
göz, omurga, köprücük ve kol kemiklerini her kare anahtarlar (`relaxPose`'un kol açısını `arm`/`elbow` ile alır).

**deri.js**: `createBaker` (UV uzayında GPU pişirici), `bakeSkin`, `skinHook` (çizim anı mikro kabartı),
`GLSL_NOISE`, `SKIN_REGIONS`.

Ek API: `api.raw(BufferGeometry, {shaderHook, shaderKey, …})` hazır geometriyi nesne yapar;
`api.setMaps(nesne, dokular, malzeme)` doku haritalarını bağlar; `api.touch(nesne)` köşe güncellemesini
bildirir; `api.renderer` three.js çiziciyi verir. Malzemede `skin: {wrap, normalMix, wrapRGB}` deri
sargı aydınlatmasını açar.

**Varlık dönüştürme**: `node tools/mh2bicim.mjs --data <makehuman/data> --obj <base.obj> -o films/varlik/x.json`
MakeHuman verisinden (CC0) tarifteki hedefleri uygular ve iskelet, ağırlık, ifade şekilleri ve UV'leri
yazar. Kaynak: <https://github.com/makehumancommunity/makehuman>.

**Biçim'in kendi insan tabanı** (`films/varlik/bicim_erkek.json`, dış varlık kullanmaz, CC0): `createRealHuman(api,
{url: '../varlik/bicim_erkek.json'})` ile seçilir (varsayılan hâlâ MakeHuman). Test: `films/taban_test.js`
(`globalThis.__URL`, `__GIYSI`). Üretim (≈10 dk): `node tools/insan/uret.mjs --out films/varlik/bicim_erkek.json
[--h 0.0012] [--cache dizin] [--preview kafes.png] [--stop kafes]`. Hat (`tools/insan/`):

1. SDF heykel: `bas.mjs` (kafatası, yüz yükseklik alanı `yuz.mjs`, kapaklar, boyun, kulak), `govde.mjs` (gövde
   kesit tablosu + kas kabartıları, uzuvlar `limb` ilkeli, ayak), `el.mjs` (falanks, avuç, tırnak); `anatomi.mjs` birleştirir.
2. `ag.mjs`: seyrek surface nets → boyut alanlı izotropik yeniden ağlama (eğrilik uyarlamalı, `uret.mjs curvSize`)
   → `repair` (manifold dışı halkaları siler, delikleri doldurur) → üçgen başına 3 dörtgen.
3. `uv.mjs`: bölgelere ayırma, LSCM (CGLS) haritalar, ters üçgen çözme (`untangle`), çakışma denetimi (%0,2 üstü çakışan harita 3B ana ekseninde bölünür), raf paketleme. Kafes, Catmull–Clark limit yüzeyi SDF'ye
   oturacak biçimde uydurulur (kazanç 0,4; yüksek kazanç dama tahtası salınımı yapar).
4. `iskelet.mjs` + `agirlik.mjs` (MakeHuman kemik adları ve eklem konumlarıyla uyumlu; parça üyeliği + kemik parçası
   uzaklığı + Laplace yumuşatma), `ifade.mjs` (34 ifade şekli, genlikler MakeHuman ile ölçülerek ayarlandı),
   `yardimci.mjs` (göz, 5×n kirpik ızgarası, diş kutuları, dil, giysi tabanı).

Varlıktaki `meta`: `nBody`, `subdivOffset` (−1: kafes sık olduğu için bir düzey az bölünür), `eye`, `eyeRad`,
`mouthZ`, `lipUp`, `lipLo`, `mouthW`, `noseTip`, `jawPivot`, `mouthIsland` (0: MH ağız adası koyulaştırması kapalı), `eyeRim` (göz kenarı maske yarıçapı, MH 0,016, kendi taban 0,014). `gercek.js` bunlar varsa kullanır, yoksa MH değerleri geçerlidir.

### `lib/ev.js`: mimari kit (`films/ev.js`)

`kit(api)` → `{ M, def, bx, rbx, frame, wall, glazing, flush, ... }`. `M` malzeme paleti (taş, sıva, doğrama, cam, traverten, mozaik, su,
tik, meşe parke, ceviz, çelik, pirinç, mermer, kumaşlar). `bx(x0,x1,y0,y1,z0,z1, anahtar, {round, seg})` yuvarlatılmış kutuyu o
malzemenin toplu ağına ekler; `flush()` her malzeme için tek ağ kurar (sahnede yüzlerce kutu = birkaç nesne). `wall(dir, a0, a1, n0, n1,
z0, z1, delikler, anahtar)` boşluklu duvar, `glazing(dir, c, a0, a1, z0, z1, {panels, slide, door, out, face, inFace})` doğrama + kanat +
cam + kol + denizlik. `frame(ox, oy, rot, oz)` mobilya için yerel çerçeve. Mobilya: `sofa`, `armchair`, `table`, `chair`, `stool`, `bed`,
`lounger`, `shelf`, `artwork`, `pendant`, `floorLamp`, `pot`. Bitki: `olive`, `cypress`, `lavender`, `grassClump`, `broadPlant`, `leaf`,
`bougainvillea(küme merkezleri [x,y,z,r,sy,sz], n)` (macenta braktli begonvil kütlesi). Uzak plan (ucuz, toplu ağ): `farOlive(x,y,z,ölçek)`
(kısa gövde + 7–11 yaprak öbeği; tek büyük küre lolipop gibi okunur), `maquis(x,y,z,r)` (koyu maki çalısı), `tuft(x,y,z,r)` (çayır dokusu
için saman rengi ot telleri), `blob(x,y,z,[sx,sy,sz],anahtar,faz,alt bölüm,sprig)` (çok oktavlı kabartılı elipsoit;
`sprig: {key, key2, n, len, wid}` yüzeyden taşan dal kartları ekler, silüeti parçalar). Öbek malzemeleri `foliage` kaplamalıdır.
Arazi: `ground(x0,x1,y0,y1,nx,ny,yükseklik(x,y), malzeme)`. Bakımlı çimi bahçe sınırında bırakın; dışı kuru çayır + binlerce tutam/çalı
(`films/ev.js` › arazi): tek renkli yeşil tepe düzlemi görüntünün en yapay yeridir.

### `lib/araba.js`: otomobiller (`tools/araba/`)

Arabalar SDF heykel olarak tanımlanır ve kurulumdan önce ağa dökülür:

```bash
node tools/araba/uret.mjs            # hepsi
node tools/araba/uret.mjs fins ev    # yalnız bunlar → films/varlik/araba_<ad>.json
node tools/araba/uret.mjs --teker    # yalnız tekerlekleri yenile (gövde var olan JSON'dan; saniyeler)
```

- **Tanım** (`tools/araba/arabalar.mjs`, `CARS`):
  - `solids`: her biri `{mat, f: SDF, bb, h, split}`. `split.g(x,y,z) > 0` olan bölge ikinci malzemeye gider;
    sınırdaki üçgenler `g = 0` eğrisinde bölünür, kenar düzgün kalır (iki renkli boya, cam tavan).
  - `panels`: yüzeye ışınla yansıtılmış cam, far ve ızgara şeritleri.
  - `wheelTypes`: `wheel({R, W, style: 'tel'|'ahsap'|'kapak'|'alasim'|'aero'|'gelecek', spokes, whitewall})`.
  - `wheels`: `{type, x, y, z, flip}` listesi.
  - Modern gövdeler için `modern({WB, R, track, lower, cabin, windows, ws, rw, lamps, extra, archRear, split})`
    kullanılır. Kesitler `[x, yarı genişlik, alt z, üst z, üst yuvarlama, alt yuvarlama, omuz içe eğimi]`.
- **Ayrıntı seçenekleri** (`modern`):
  - İç mekân: kabin `shell` (3,5 cm) kalınlığında kabuğa çevrilir. Cam açıklıkları, camın 2B dış çizgisinden
    (`panelOutline`) oyulur, cam yarı saydamdır. Koltuklar, gösterge ve direksiyon kendiliğinden kurulur; 2,5 mm'den
    derin iç yüzeyler (açıklık duvarları dahil) ve yan cam çizgisinin 6 mm dışına dek olan bant `trim` malzemesine geçer
    (temiz kesim; conta bu sınırın üstüne oturur). Cam kubbe `domePanel` ile tek katmanlı ışın izdüşümü yüzeyidir.
  - Ayarlar: `interior: false`, `steering: false`, `dash: false`, `lounge: [x1, x2]` (karşılıklı koltuk),
    `canopy: z` (z üstü cam kubbe), `cabinRear` / `cabinFront`.
  - Kaporta: `doors: 2|4` kapı aralıkları ve kollar, kaput çizgisi (`hood`, `hoodY`), `trunk` ve `trunkY`, silecekler,
    cam çevresi çıtası (`sealMat`).
  - `plate: {f, r, text, band}`: ön ve arka plakaya çizgi yazı tipiyle yazı yazılır.
- **Bölme** (`split`): tek nesne ya da dizi. Sırayla uygulanır: her biri `g > 0` bölgesini kendi malzemesine alır,
  kalan bir sonrakine geçer. `mat: null` o bölgeyi atar (ör. cam kubbenin iç katmanı).
- **Kit yardımcıları**: `stroke` (yüzeye ince şerit), `plate`, `sdPoly`, `torusA` (eğik simit), `chain` (zincir),
  `domePanel` (kubbe camı). Alaşım jantlarda fren diski ve bijonlar var. Havalı lastiklerde diş deseni: modern (iki
  çevresel oluk + omuz blokları + yarıklar) ya da eski (baklava); dolu lastikler (`solid`) düz.
- **Koordinatlar**: x ileri, y sol, z yukarı; zemin z = 0; orijin iki aksın ortasında.
- **Kesitler**: ince levha için `h ≈ 0,007–0,01`, kalınlık ≥ 2h.
- **Ağ hattı**: surface nets → eğrilik uyarlamalı yeniden ağlama → yüzeye izdüşüm.
- **Kullanım**:
  - `const A = await loadCar('ev')`.
  - `car = addCar(api, A, {name, p, yaw})` → `{root, body, wheels}`.
  - `drive(api, car, f0, f1, f => ({p, yaw, steer}), {fps, pitchGain, bob})`: tekerlekler katedilen yola göre döner,
    gövde ivmeyle öne/arkaya yatar.
  - `showBetween(api, car, f0, f1)`: aracı yalnız bu aralıkta gösterir.
  - Örnek: `films/otomobil.js`. Yakın inceleme: `films/araba_test.js` (12 sabit kamera, kare başına bir görüş; aracı
    seçmek için dosyadaki `'sedan90'` adını değiştirin ya da `sed` ile kopyalayın).

## Ses (`tools/ses/ses.mjs`)

Film sesi de betikle, bağımlılıksız Node ile üretilir (48 kHz stereo WAV), sonra ffmpeg ile videoya eklenir:

```bash
node films/otomobil_ses.mjs ses.wav
ffmpeg -i films/otomobil.mp4 -i ses.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest sesli.mp4
```

- `Mix(sn)`: `add(sig, {at, gain, pan, gainOf, to})` (mono ya da `[L, R]`; `pan` sabit ya da `t => pan`), `bus(ad)` ile ayrı
  yollar, `reverb(ad, {wet, size, damp})` (Schroeder), `master({peakDb, drive})` (tanh sınırlayıcı + normalleştirme), `writeWav`.
- Kaynaklar: `white/pink/brown` gürültü, `Biquad` (lp, hp, bp, notch, peak, lowshelf, highshelf), `osc` (frekans eğrisi
  t → Hz), `envAD`, `pluck` (Karplus-Strong tel), `pad` (ayrık testere akor), `chirp` (kuş), `whoosh` (geçiş hışırtısı).
- `motor(len, theta, load, {fire, bank, pipe, muffler, body, bang, intake, tick, whine, rough, cylVar, decay, at})`: **silindir
  silindir motor**. `theta(t)` krank açısı (derece); her silindir `θ ≡ fire[k] (mod 720)` olduğunda ateşler, böylece görüntüdeki
  pistonla aynı anda patlar. Zincir: egzoz üfleme darbesi → egzoz borusu dalga kılavuzu (açık uç ters yansıma, c/4L
  rezonansları; `pipe` m) → susturucu (`muffler` Hz alçak geçiren + Helmholtz) + blok çınlaması (`body`, `bang`), emme hışırtısı,
  sübap tıkırtısı, dişli uğultusu. V8 homurtusu: `bank` ile darbeler iki egzoz sırasına düzensiz dağılır (çapraz krank).
  Yol sahnesinde `thetaFromRps(len, t => dev/sn)` ile tümlenir. `normRms(sig, dB)` motorları aynı düzeye getirir.
- `steamChuff(len, anlar)`, `squeal(len, t => miktar)` (lastik), `eMotor(len, t => Hz, {poles, pwm, level})`, `blip(f, sn)`.
- `engine(len, fire, load, {body, tone, noise, thump, decay, uneven, pattern})`: eski, basit ateşleme darbesi dizisi; `fire(t)` Hz.
  Silindir/devir → ateşleme: dört zamanlıda `rpm/60 × silindir/2`. V8 homurtusu için `pattern` ile düzensiz aralık.
  `roadNoise(len, hız, 'asfalt'|'toprak'|'cakil')`.
- Zamanlama filmle aynı olmalı: film betiği bölüm verisini `export` eder (`otomobil.js`: `CHAPTERS, INTRO, CH, FPS`),
  ses betiği aynı hız eğrisinden devir hesaplar.
- **Anlatım ve kurgu** (`films/otomobil_*`): anlatım metni `otomobil_anlatim.mjs` → ElevenLabs kayıtları `films/ses/anlatim/*.mp3`
  + sözcük zamanları `zaman.json` (`tools/ses/zaman.py` → `otomobil_zaman.js`). `otomobil_kurgu.js` mekanizma bölümünün
  süresini kaydın süresinden hesaplar ve `EDIT` (yol/mekanizma parçaları), `NARRATION` (kayıtların kurgudaki yeri) verir.
  Etiketler ve olaylar sözcüğe bağlanır (`cs('frenlenince')`). Mekanizma zaman çizelgesi (krank açıları, ABS çevrimi)
  `otomobil_mekzaman.js` içindedir; görüntü ve ses aynı fonksiyonu kullanır. Ses betiği yol sesini yol filmi zamanında
  üretip kurguya keser, müzik kurgu zamanında kesintisizdir, anlatım sırasında müzik −10 dB, efekt −5 dB kısılır
  (`SES_RAPOR=1` her kayıt için anlatım/arka plan farkını yazar; ≈12–20 dB iyi).
  Render ve birleştirme: `tools/ses/kurgu.mjs render --dir parca` (her `EDIT` girdisi bir parça, `.ok` ile kaldığı yerden
  sürer), sonra `kurgu.mjs birlestir --dir parca --ses ses.wav -o films/otomobil.mp4`.
- Mekanizma kiti `films/lib/mekanizma.js`: `kit(api, kök)` → `cyl/box/sphere/torus/cone/bar`, `rod().set(a,b)`, `spinner(p, eksen).spin(rad)`,
  `gear({teeth, r, w, internal})`, `bevel`, `chain(yol).update(s)`, `beltPath`, `flow(noktalar).update(s, {fill, scale})` (ışıyan
  akış noktaları), `glowBall`, `dots`, `merge`, `engine({c, ax, up, cyl, r, l, bore})` (sıra/V motor; çevrim evresine göre
  sıcak/soğuk ışıma ve kıvılcım). `planet(ws, wr, Zs, Zr)` planet dişli hızları.
- Dinlemeden denetim: `ffmpeg -i ses.wav -lavfi showspectrumpic=…` spektrogramı ve bant enerjisi tablosu (alçak uğultu,
  aşırı tıslama), `-af ebur128` ile bütünleşik ses yüksekliği (≈ −14 LUFS).
