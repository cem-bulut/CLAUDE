# Biçim betik arayüzü ve komut satırı render

Biçim'de sahneler fareyle olduğu kadar **JavaScript ile** de kurulabilir. Aynı betik hem
uygulamanın içinde (Render › Betik Çalıştır…) hem de komut satırında başsız tarayıcıyla
çalışır ve video olarak işlenir. `films/fener.js` bu yolla yapılmış tam bir kısa filmdir.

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
| `scene({start, end, fps, w, h, scale, shadows, mbps})` | Kare aralığı ve çıktı ayarları |
| `world({color, strength, env, fog, fogColor})` | Gökyüzü rengi, ortam ışığı, stüdyo yansıması, üstel sis |
| `mesh(tür, seç)` | İlkel şekil: `cube plane grid circle uvsphere icosphere cylinder cone torus`; `params` ile boyutlar (ör. `{radius, depth, vertices}`) |
| `meshFrom(verts, faces, seç)` | Köşe `[[x,y,z],…]` ve yüz `[[i,j,k,…],…]` listesinden mesh; `{verts, faces}` nesnesi de olur |
| `light(tür, seç)` | `point`, `sun`, `spot`; `power` (W, güneşte şiddet), `color`, `angle`, `blend`, `shadow` |
| `camera(seç)` | `fov` (dikey, derece), `near`, `far`, `active`; ilk kamera etkin olur |
| `parent(çocuk, ebeveyn, dünyayıKoru=false)` | Hiyerarşi; çocuk ebeveynle birlikte hareket eder |
| `aim(nesne, hedef)` | Kamerayı/ışığı hedef noktaya çevirir |
| `key(nesne, kare, kanallar)` | Anahtar kare (aşağıya bakın) — zincirlenebilir |
| `keys(nesne, {kare: kanallar, …})` | Birden çok anahtar |
| `spin(nesne, 'z', f0, f1, derece)` | Doğrusal sürekli dönüş |
| `cut(kare, kamera)` | O kareden itibaren bu kameraya kes |
| `title({start, end, text, sub, card, size, y, fade, color, align})` | Başlık / alt yazı / siyah kart (karartma) |
| `edit(nesne, pm => …)` | Geometriyi doğrudan düzenle (`pm.verts` THREE.Vector3 dizisi, `pm.faces`) |
| `find(ad)`, `frame(f)`, `done()` | Arama, kareye git, kurulumu bitir (uygulama bunu kendisi çağırır) |
| `renderPNG(kare, {w,h})` | Tek kare → PNG veri adresi |
| `renderVideo({start, end, onProgress, signal})` | WebM `Blob` |

**Ortak seçenekler** (`mesh`, `meshFrom`, `light`, `camera`): `name`, `p` (konum), `rot`
(Euler, derece), `s` (sayı ya da `[x,y,z]`), `target` (bakılacak nokta), `parent`, `visible`.
**Malzeme**: `color`, `metal`, `rough`, `emissive`, `emissiveStrength`, `opacity`,
`blend: 'add'` (ışık huzmesi/parıltı için toplamalı karışım), `castShadow`, `smooth`,
`mods: [{type:'subsurf', levels:2}, {type:'mirror', axis:'x'}, {type:'array', count:5, ox:1.2}, {type:'solidify', thickness:0.05}]`.

**Anahtar kare kanalları** (`key`): `p`, `rot`, `s`, `aim` (o karedeki konumdan hedefe bakış,
dönüş sarmalanması otomatik), malzeme için `color`, `emissive`, `emissiveStrength`, `opacity`,
ışık için `power`, `lightColor`, kamera için `fov`. Her kanal kendi anahtarları arasında ayrı
ayrı ara değerlenir. `ease` bir anahtardan sonraki geçişi belirler:
`smooth` (varsayılan), `linear`, `constant`, `in`, `out`, `inout`.

## Uygulama içinde

- **Ctrl+P / Alt+P**: ebeveyn ata / temizle (sahne ağacı girintili gösterir).
- Malzeme, ışık ve kamera panellerindeki **◆** düğmeleri renk, güç ve lens için anahtar ekler;
  Nesne › Animasyon bölümünde anahtarın geçiş türü seçilir.
- Render sekmesi: **Kamera kesmeleri**, **Yazı kartları**, video bit hızı; **Ctrl+F12** animasyonu
  işler ve WebM olarak indirir. Dünya sekmesinde sis.
