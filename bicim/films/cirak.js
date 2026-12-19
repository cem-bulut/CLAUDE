// "Çırak": Biçim ile yapılmış özgün, ~15 sn'lik kısa film (60 fps).
// Ay ışığındaki taş bir kule odası. Kristal asalı genç bir büyü çırağı, saksıdaki tohuma ilk büyüsünü
// dener. Asadan kıvrılarak akan ışık tanecikleri toprağa iner, ışıyan bir fidan filizlenir ve çiçek açar.
// Karakter, mekân ve büyü tümüyle bu film için tasarlanmıştır.
//
//   node tools/render.mjs films/cirak.js --1080p -o films/cirak.mp4
//   node tools/render.mjs films/cirak.js --engine path --spp 64 --720p --frame 700 -o cirak_isin.png

import * as D from './lib/doga.js';
import { createCharacter } from './lib/karakter.js';

export default async function cirak(api) {
  const { THREE } = api;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const FPS = 60, F = t => Math.round(t * FPS) + 1;
  const END = F(15);
  const H = () => 0;
  const ss = (x, a, b) => D.smooth(x, a, b);

  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, scale: 100, shadows: true, mbps: 24, engine: 'raster', spp: 128, bounces: 5 });
  api.world({ color: '#0d1426', strength: 0.32, fog: 0.03, fogColor: '#141b30' });
  api.post({
    motionBlur: 2, shutter: 0.5, bloom: 0.45, bloomThreshold: 0.9, bloomRadius: 0.6,
    exposure: 0.85, contrast: 1.08, saturation: 1.06, temperature: -0.01, tint: 0.0,
    lift: [0.012, 0.014, 0.035], gain: [1.03, 1.0, 0.97], vignette: 0.32, grain: 0.025,
  });

  const R = 3.0;                       // kule odasının iç yarıçapı
  const WIN = 135 * Math.PI / 180;     // pencerenin yönü
  const POT = [0.42, 0.02];            // saksı
  const rand = D.rng(5);
  const pm = () => new api.PM.PolyMesh([], []);

  /* ================= Oda ================= */
  // Taş döşeme: hafif eğik, yükseklikleri farklı karolar ve aralarında koyu derz
  api.mesh('cylinder', { name: 'Derz', params: { radius: R + 0.3, depth: 0.06, vertices: 48 }, p: [0, 0, -0.05], color: '#1f1c19', rough: 1 });
  const tilesA = pm(), tilesB = pm();
  for (let x = -R; x <= R; x += 0.5) for (let y = -R; y <= R; y += 0.5) {
    const ox = x + (Math.round(y / 0.5) % 2 ? 0.25 : 0);
    if (Math.hypot(ox, y) > R + 0.2) continue;
    const t = rand() < 0.5 ? tilesA : tilesB;
    D.addPrim(api, t, 'cube', { size: 1 }, V(ox, y, -0.035 + rand() * 0.012), V(0.47, 0.46, 0.07), { rotZ: (rand() - 0.5) * 0.03, jitter: 0.05, seed: rand() * 50 });
  }
  api.meshFrom(tilesA, { name: 'Döşeme Taşları A', color: '#57514a', rough: 0.85, castShadow: false });
  api.meshFrom(tilesB, { name: 'Döşeme Taşları B', color: '#4a4540', rough: 0.9, castShadow: false });

  // Duvar: dairesel sıralar hâlinde taş bloklar, aralarda yarım blok kayması; bir yanda kemerli pencere
  const ROWS = 13, ROWH = 0.3, N = 34;
  const wallA = pm(), wallB = pm(), wallC = pm();
  const inWindow = (a, z) => {
    let d = Math.abs(((a - WIN + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    if (z < 1.15 || z > 2.75) return false;
    const halfW = 0.2 * (z > 2.35 ? Math.sqrt(Math.max(0, 1 - ((z - 2.35) / 0.42) ** 2)) : 1);  // kemer
    return d < halfW + 0.04;
  };
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < N; i++) {
    const a = (i + (r % 2) * 0.5) / N * Math.PI * 2, z = r * ROWH + ROWH / 2;
    if (inWindow(a, z)) continue;
    const t = [wallA, wallB, wallC][Math.floor(rand() * 3)];
    const len = 2 * Math.PI * R / N * 0.95;
    D.addPrim(api, t, 'cube', { size: 1 }, V(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2), z), V(0.4, len, ROWH * 0.92), { rotZ: a, jitter: 0.07, seed: rand() * 80 });
  }
  api.meshFrom(wallA, { name: 'Duvar Taşları A', color: '#5c564e', rough: 0.9, smooth: false });
  api.meshFrom(wallB, { name: 'Duvar Taşları B', color: '#4e4943', rough: 0.95, smooth: false });
  api.meshFrom(wallC, { name: 'Duvar Taşları C', color: '#635a4c', rough: 0.9, smooth: false });
  api.mesh('cylinder', { name: 'Harç', params: { radius: R + 0.42, depth: ROWS * ROWH, vertices: 64 }, p: [0, 0, ROWS * ROWH / 2], color: '#1c1916', rough: 1, castShadow: false });
  // Pencere pervazı ve dışarıdaki ay
  const wd = V(Math.cos(WIN), Math.sin(WIN), 0);
  api.mesh('cube', { name: 'Pervaz', params: { size: 1 }, p: [wd.x * (R + 0.1), wd.y * (R + 0.1), 1.12], rot: [0, 0, WIN * 180 / Math.PI], s: [0.62, 0.62, 0.07], color: '#6e675d', rough: 0.8 });
  const moonDir = V(Math.cos(WIN) * 0.75, Math.sin(WIN) * 0.75, 0.5).normalize();
  api.mesh('uvsphere', { name: 'Ay', params: { radius: 1.6, segments: 32, rings: 16 }, p: moonDir.clone().multiplyScalar(40).toArray(), color: '#000000', emissive: '#e6eeff', emissiveStrength: 3.2, castShadow: false });
  const stars = pm();
  for (let i = 0; i < 90; i++) {
    const a = WIN + (rand() - 0.5) * 0.9, e = 0.15 + rand() * 0.7, d = 45;
    const p = V(Math.cos(a) * Math.cos(e) * d, Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d);
    const s = 0.04 + rand() * 0.06;
    D.addPrim(api, stars, 'icosphere', { radius: 1, subdivisions: 1 }, p, V(s, s, s));
  }
  api.meshFrom(stars, { name: 'Yıldızlar', color: '#000000', emissive: '#cfe0ff', emissiveStrength: 2.2, castShadow: false });
  // Tavan ve ahşap kirişler
  api.mesh('cylinder', { name: 'Tavan', params: { radius: R + 0.45, depth: 0.12, vertices: 48 }, p: [0, 0, ROWS * ROWH + 0.06], color: '#2b2118', rough: 0.9 });
  for (const a of [0.3, 1.87, 3.44]) api.mesh('cube', { name: 'Kiriş', params: { size: 1 }, p: [0, 0, ROWS * ROWH - 0.1], rot: [0, 0, a * 180 / Math.PI], s: [2 * R + 0.6, 0.18, 0.2], color: '#3d2c1e', rough: 0.85 });

  // Halı: iç içe halkalar (yün dokusu için kadife)
  api.mesh('cylinder', { name: 'Halı', params: { radius: 1.15, depth: 0.012, vertices: 64 }, p: [0.05, 0, 0.006], color: '#5a2330', rough: 0.95, sheen: 0.8, sheenColor: '#c0707a', castShadow: false });
  api.mesh('torus', { name: 'Halı Kenarı', params: { major: 1.0, minor: 0.035, majorSeg: 64, minorSeg: 6 }, p: [0.05, 0, 0.012], s: [1, 1, 0.12], color: '#b8863a', rough: 0.9, sheen: 0.6, castShadow: false });
  api.mesh('torus', { name: 'Halı Deseni', params: { major: 0.55, minor: 0.025, majorSeg: 48, minorSeg: 6 }, p: [0.05, 0, 0.012], s: [1, 1, 0.12], color: '#2f4f6a', rough: 0.9, sheen: 0.6, castShadow: false });

  // Kitaplık (pencerenin solunda, duvara yaslı)
  const shelfA = Math.PI * 1.0, sx = Math.cos(shelfA) * (R - 0.25), sy = Math.sin(shelfA) * (R - 0.25);
  const shelf = api.empty({ name: 'Kitaplık', p: [sx, sy, 0], rot: [0, 0, shelfA * 180 / Math.PI + 180] });
  const wood = { color: '#4a3322', rough: 0.75, clearcoat: 0.1 };
  for (const y of [-0.82, 0.82]) api.mesh('cube', { name: 'Kitaplık Yanı', parent: shelf, params: { size: 1 }, p: [0, y, 1.1], s: [0.34, 0.05, 2.2], ...wood });
  const SHELVES = [0.06, 0.58, 1.1, 1.62, 2.14];
  for (const z of SHELVES) api.mesh('cube', { name: 'Raf', parent: shelf, params: { size: 1 }, p: [0, 0, z], s: [0.34, 1.64, 0.04], ...wood });
  const bookCols = ['#7a2e2e', '#2e4a6e', '#6e5a2e', '#3e5e3e', '#5a3e6a', '#8a6a3a', '#2f2f3a'];
  const books = bookCols.map(() => pm());
  for (const z of SHELVES.slice(0, 4)) {
    let y = -0.78;
    while (y < 0.76) {
      const w = 0.035 + rand() * 0.035, h = 0.26 + rand() * 0.18, tilt = rand() < 0.08 ? 0.25 : 0;
      if (rand() < 0.06) { y += 0.08; continue; }
      const p = V(0.02 + rand() * 0.03, y + w / 2, z + 0.02 + h / 2 * Math.cos(tilt));
      D.addPrim(api, books[Math.floor(rand() * books.length)], 'cube', { size: 1 }, p, V(0.24, w, h), { dir: tilt ? V(0, Math.sin(tilt), Math.cos(tilt)) : null });
      y += w + 0.004;
    }
  }
  books.forEach((b, i) => { const m = api.meshFrom(b, { name: 'Kitaplar', color: bookCols[i], rough: 0.7, sheen: 0.3 }); api.parent(m, shelf); });

  // Masa: açık kitap, mumlar, cam kavanozlar
  const tableA = Math.PI * 1.27, tx = Math.cos(tableA) * (R - 0.55), ty = Math.sin(tableA) * (R - 0.55);
  const table = api.empty({ name: 'Masa', p: [tx, ty, 0], rot: [0, 0, tableA * 180 / Math.PI + 180] });
  api.mesh('cube', { name: 'Masa Tablası', parent: table, params: { size: 1 }, p: [0, 0, 0.74], s: [0.7, 1.3, 0.05], ...wood, color: '#5a3d26' });
  for (const [x, y] of [[-0.3, -0.58], [0.3, -0.58], [-0.3, 0.58], [0.3, 0.58]]) api.mesh('cube', { name: 'Masa Ayağı', parent: table, params: { size: 1 }, p: [x, y, 0.36], s: [0.06, 0.06, 0.72], ...wood });
  const bookOpen = api.empty({ name: 'Açık Kitap', parent: table, p: [0.05, -0.15, 0.775], rot: [0, 0, 8] });
  for (const s of [1, -1]) {
    api.mesh('cube', { name: 'Kitap Kapağı', parent: bookOpen, params: { size: 1 }, p: [0, s * 0.13, 0], rot: [s * -6, 0, 0], s: [0.3, 0.26, 0.012], color: '#5a2028', rough: 0.6 });
    api.mesh('cube', { name: 'Kitap Sayfası', parent: bookOpen, params: { size: 1 }, p: [0, s * 0.125, 0.014], rot: [s * -8, 0, 0], s: [0.28, 0.24, 0.022], color: '#e8dcc0', rough: 0.9, sheen: 0.4, subsurface: 0.3, subsurfaceColor: '#ffe0b0' });
  }
  const glass = { transmission: 1, ior: 1.45, thickness: 0.05, rough: 0.05, clearcoat: 1 };
  [[-0.15, 0.32, 0.1, '#a8e0c8'], [-0.2, 0.47, 0.14, '#c8b0e8'], [-0.05, 0.42, 0.08, '#e8d0a0']].forEach(([x, y, h, c], i) => {
    api.mesh('cylinder', { name: 'Kavanoz', parent: table, params: { radius: 0.045, depth: h, vertices: 24 }, p: [x, y, 0.765 + h / 2], color: c, smooth: true, ...glass });
    api.mesh('cylinder', { name: 'Kavanoz Kapağı', parent: table, params: { radius: 0.035, depth: 0.025, vertices: 16 }, p: [x, y, 0.765 + h + 0.012], color: '#7a5a3a', rough: 0.8 });
    api.mesh('uvsphere', { name: 'Kavanozdaki Taş', parent: table, params: { radius: 0.022, segments: 12, rings: 8 }, p: [x, y, 0.79], color: ['#3fa070', '#8a60c0', '#c09040'][i], emissive: ['#3fffb0', '#b080ff', '#ffc060'][i], emissiveStrength: 0.8, smooth: true });
  });
  // Mumlar: titrek alev (anahtarlı ışık gücü) ve mum akıntısı
  const candles = [[0.18, 0.4, 0.16], [0.24, 0.52, 0.1], [0.12, 0.55, 0.12]];
  const flames = [];
  for (const [x, y, h] of candles) {
    api.mesh('cylinder', { name: 'Mum', parent: table, params: { radius: 0.022, depth: h, vertices: 16 }, p: [x, y, 0.765 + h / 2], color: '#efe4cc', rough: 0.6, subsurface: 0.8, subsurfaceColor: '#ffcf90', smooth: true });
    const fl = api.mesh('uvsphere', { name: 'Alev', parent: table, params: { radius: 1, segments: 12, rings: 8 }, p: [x, y, 0.765 + h + 0.03], s: [0.011, 0.011, 0.028], color: '#000000', emissive: '#ffb050', emissiveStrength: 5, castShadow: false });
    flames.push(fl);
  }
  const candleLight = api.light('point', { name: 'Mum Işığı', parent: table, p: [0.18, 0.48, 1.05], power: 26, color: '#ffa24a', shadow: true, radius: 0.04 });
  const candleRand = D.rng(91);
  for (let f = 1; f <= END; f += 4) {
    const fl = 0.82 + 0.18 * candleRand() + 0.06 * Math.sin(f * 0.21);
    api.key(candleLight, f, { power: 26 * fl, ease: 'smooth' });
    flames.forEach((o, i) => api.key(o, f, { s: [0.011, 0.011, 0.028 * (0.9 + 0.2 * candleRand())], rot: [6 * (candleRand() - 0.5), 6 * (candleRand() - 0.5), 0], ease: 'smooth' }));
  }

  // Saksı: kil gövde, kalın ağız, toprak, tohum
  const pot = api.empty({ name: 'Saksı', p: [POT[0], POT[1], 0] });
  const clay = { color: '#a4583a', rough: 0.85, sheen: 0.2, sheenColor: '#e0a080' };
  const potPM = pm();
  D.tube(api, potPM, V(0, 0, 0.01), V(0, 0, 0.2), 0.09, 0.125, 28);
  api.parent(api.meshFrom(potPM, { name: 'Saksı Gövdesi', ...clay, smooth: true, mods: [{ type: 'solidify', thickness: 0.012 }] }), pot);
  api.mesh('cylinder', { name: 'Saksı Tabanı', parent: pot, params: { radius: 0.09, depth: 0.02, vertices: 28 }, p: [0, 0, 0.01], ...clay });
  api.mesh('torus', { name: 'Saksı Ağzı', parent: pot, params: { major: 0.128, minor: 0.016, majorSeg: 40, minorSeg: 10 }, p: [0, 0, 0.2], ...clay, color: '#b0623f', smooth: true });
  api.mesh('cylinder', { name: 'Toprak', parent: pot, params: { radius: 0.117, depth: 0.02, vertices: 28 }, p: [0, 0, 0.18], color: '#2e1e14', rough: 1 });
  const seed = api.mesh('uvsphere', { name: 'Tohum', parent: pot, params: { radius: 0.016, segments: 12, rings: 8 }, p: [0.01, 0, 0.195], s: [1, 0.8, 0.7], color: '#8a6a3a', rough: 0.5, emissive: '#ffd080', emissiveStrength: 0, smooth: true });
  const SOIL = [POT[0], POT[1], 0.2];

  /* ================= Işık ================= */
  // Ay ışığı penceredeki açıklıktan girip döşemeye mavi bir ışık havuzu düşürür
  api.light('sun', { name: 'Ay Işığı', p: moonDir.clone().multiplyScalar(30).toArray(), target: [0.3, -0.2, 0], power: 2.2, color: '#9fb8ff', shadow: true, shadowSize: 7, sunAngle: 0.6 });
  api.light('point', { name: 'Oda Dolgusu', p: [1.4, -1.2, 2.4], power: 9, color: '#5a6a9a', shadow: false });

  /* ================= Karakter ================= */
  const palette = { skin: '#9b8ed6', belly: '#dcd4f6', sss: '#b8a8ff', cheek: '#ff8fa8', iris: '#e0a030', limb: '#8b7dca', sprout: '#5fae3c', brow: '#463a78', mouth: '#3a1a2a', tongue: '#e8746e' };
  const k = createCharacter(api, { name: 'Çırak', palette, fps: FPS, seed: 11 });
  k.place(1, [-0.4, 0], 0);

  // Pelerin: gövdenin arkasını saran, yere doğru genişleyen kumaş; kapüşon ve bakır yaka halkası
  const capePM = pm(), SEG = 20, LV = 6;
  const capeV = [], capeF = [];
  for (let j = 0; j <= LV; j++) {
    const u = j / LV, z = 0.37 - u * 0.34, r = 0.205 + u * 0.11;
    for (let i = 0; i <= SEG; i++) {
      const a = (100 + i / SEG * 160) * Math.PI / 180;
      const wav = u * u * 0.012 * Math.sin(i * 1.7);
      capeV.push([Math.cos(a) * (r + wav), Math.sin(a) * (r + wav), z]);
    }
  }
  for (let j = 0; j < LV; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i; capeF.push([a, a + 1, a + SEG + 2, a + SEG + 1]); }
  capePM.verts.push(...capeV.map(v => V(...v))); capePM.faces.push(...capeF);
  const cloth = { color: '#1f4f5a', rough: 0.8, sheen: 0.9, sheenColor: '#6fb0b8', sheenRough: 0.5 };
  api.parent(api.meshFrom(capePM, { name: 'Pelerin', ...cloth, smooth: true, mods: [{ type: 'solidify', thickness: 0.012 }] }), k.body);
  api.mesh('uvsphere', { name: 'Kapüşon', parent: k.body, params: { radius: 1, segments: 24, rings: 14 }, p: [-0.17, 0, 0.4], s: [0.075, 0.15, 0.085], ...cloth, smooth: true });
  api.mesh('torus', { name: 'Yaka Halkası', parent: k.body, params: { major: 0.165, minor: 0.016, majorSeg: 40, minorSeg: 10 }, p: [0, 0, 0.37], s: [1, 1.05, 0.8], color: '#c07a3a', metal: 1, rough: 0.3, smooth: true });
  for (const s of [1, -1]) api.mesh('uvsphere', { name: 'Pelerin Tokası', parent: k.body, params: { radius: 0.022, segments: 14, rings: 8 }, p: [0.075, s * 0.15, 0.355], color: '#d89a4a', metal: 1, rough: 0.25, smooth: true });

  // Asa (sağ elde, kameraya yakın kol): ahşap gövde, bakır sarım, ucunda kristal
  const armR = k.arms.find(a => a.side === -1);
  const staff = api.empty({ name: 'Asa', parent: armR.el, p: [0.01, 0, -0.135] });
  api.mesh('cylinder', { name: 'Asa Gövdesi', parent: staff, params: { radius: 0.011, depth: 0.5, vertices: 10 }, p: [0, 0, -0.17], color: '#6b4a2e', rough: 0.6, clearcoat: 0.2, smooth: true });
  api.mesh('uvsphere', { name: 'Asa Topuzu', parent: staff, params: { radius: 0.017, segments: 12, rings: 8 }, p: [0, 0, 0.085], color: '#5a3c24', rough: 0.6, smooth: true });
  for (let i = 0; i < 3; i++) api.mesh('torus', { name: 'Bakır Sarım', parent: staff, params: { major: 0.014, minor: 0.004, majorSeg: 16, minorSeg: 6 }, p: [0, 0, -0.36 - i * 0.018], color: '#c07a3a', metal: 1, rough: 0.3 });
  const tip = api.empty({ name: 'Kristal', parent: staff, p: [0, 0, -0.445] });
  const crystal = api.mesh('icosphere', { name: 'Kristal Taşı', parent: tip, params: { radius: 1, subdivisions: 0 }, s: [0.022, 0.022, 0.04], color: '#9ff0ff', rough: 0.05, transmission: 0.6, ior: 1.6, thickness: 0.03, clearcoat: 1, emissive: '#7fe8ff', emissiveStrength: 0.4 });
  const tipLight = api.light('point', { name: 'Kristal Işığı', parent: tip, power: 0, color: '#8fe8ff', shadow: false });

  /* ================= Büyü ve fidan ================= */
  const T_CAST = F(5.2), T_STREAM0 = F(6.3), T_STREAM1 = F(8.6), T_GROW0 = F(8.3), T_GROW1 = F(10.8), T_BLOOM0 = F(10.2), T_BLOOM1 = F(11.3);
  // Kristal parıltısı: güç toplar, akış sırasında en parlak, sonra söner
  api.key(crystal, 1, { emissiveStrength: 0.4 }).key(crystal, T_CAST, { emissiveStrength: 0.5 })
    .key(crystal, T_STREAM0, { emissiveStrength: 2.2 }).key(crystal, T_STREAM1, { emissiveStrength: 2 }).key(crystal, F(9.6), { emissiveStrength: 0.6 });
  api.key(tipLight, 1, { power: 0 }).key(tipLight, T_CAST, { power: 0 })
    .key(tipLight, T_STREAM0, { power: 1.2 }).key(tipLight, T_STREAM1, { power: 1.0 }).key(tipLight, F(9.6), { power: 0.3 });
  api.key(seed, 1, { emissiveStrength: 0 }).key(seed, F(7.6), { emissiveStrength: 0 }).key(seed, F(8.4), { emissiveStrength: 1.5 }).key(seed, F(8.9), { emissiveStrength: 0 });

  // Işık tanecikleri: kristalden toprağa sarmal çizerek akar (tek mesh, köşe deformasyonu)
  const NP = 70, partPM = pm(), parts = [];
  const pr = D.rng(33);
  for (let i = 0; i < NP; i++) {
    const b = D.addPrim(api, partPM, 'icosphere', { radius: 1, subdivisions: 1 }, V(0, 0, 0), V(1, 1, 1));
    parts.push({ b, n: partPM.verts.length - b, delay: pr() * (T_STREAM1 - T_STREAM0 - F(0.9)), dur: F(0.75) + pr() * F(0.35), ph: pr() * 6.28, rad: 0.05 + pr() * 0.06, size: 0.006 + pr() * 0.006 });
  }
  const partMesh = api.meshFrom(partPM, { name: 'Büyü Tanecikleri', color: '#000000', emissive: '#a8f4ff', emissiveStrength: 1.8, castShadow: false });
  const tipW = new THREE.Vector3(), soil = V(SOIL[0], SOIL[1], SOIL[2] + 0.01);
  api.onFrame(f => {
    tip.updateWorldMatrix(true, false); tip.getWorldPosition(tipW);
    api.deform(partMesh, (rest, out) => {
      for (const p of parts) {
        const u = (f - T_STREAM0 - p.delay) / p.dur;
        const on = u > 0 && u < 1;
        const e = on ? u * u * (3 - 2 * u) : 0;
        const c = tipW.clone().lerp(soil, e);
        const sw = Math.sin(Math.PI * e);
        c.z += 0.12 * sw;
        const ang = p.ph + e * 9;
        c.x += Math.cos(ang) * p.rad * sw; c.y += Math.sin(ang) * p.rad * sw;
        const s = on ? p.size * (1 - 0.5 * e) * ss(u, 0, 0.1) : 0;
        for (let q = p.b; q < p.b + p.n; q++) out[q].set(c.x + rest[q].x * s, c.y + rest[q].y * s, c.z + rest[q].z * s);
      }
    });
  });

  // Fidan: gövde uzar, yaprak çiftleri sırayla açılır, tepede ışıyan bir çiçek
  const plant = api.empty({ name: 'Fidan', p: [SOIL[0], SOIL[1], SOIL[2] - 0.005] });
  const STEM = 0.5;
  const stemPiv = api.empty({ name: 'Fidan Gövde Pivotu', parent: plant, s: [1, 1, 0.001] });
  const stemPM = pm();
  for (let i = 0; i < 6; i++) {
    const z0 = i / 6 * STEM, z1 = (i + 1) / 6 * STEM, bend = z => 0.03 * Math.sin(z / STEM * 2.6);
    D.tube(api, stemPM, V(bend(z0), 0, z0), V(bend(z1), 0, z1), 0.013 - i * 0.0012, 0.013 - (i + 1) * 0.0012, 10);
  }
  const leafMat = { color: '#4fb04a', rough: 0.5, sheen: 0.6, sheenColor: '#d8ffc0', subsurface: 0.8, subsurfaceColor: '#a8ff60', emissive: '#7dff9a', emissiveStrength: 0 };
  const stem = api.meshFrom(stemPM, { name: 'Fidan Gövdesi', ...leafMat, color: '#3f8a3a', smooth: true });
  api.parent(stem, stemPiv);
  const growth = f => { const u = Math.max(0, Math.min(1, (f - T_GROW0) / (T_GROW1 - T_GROW0))); return 1 - (1 - u) ** 3; };
  const leaves = [];
  [[0.16, 30, 0.0], [0.27, 120, 0.18], [0.37, 210, 0.34], [0.45, 300, 0.5]].forEach(([z, a, del]) => {
    for (const side of [0, 180]) {
      const lp = api.empty({ name: 'Yaprak Pivotu', parent: plant, rot: [0, 0, a + side], s: 0.001 });
      const lm = api.mesh('uvsphere', { name: 'Fidan Yaprağı', parent: lp, params: { radius: 1, segments: 20, rings: 10 }, p: [0.055, 0, 0.012], rot: [0, -25, 0], s: [0.06, 0.028, 0.006], ...leafMat, smooth: true });
      leaves.push({ lp, lm, z, del });
    }
  });
  const bloom = api.empty({ name: 'Işıyan Çiçek', parent: plant, s: 0.001 });
  const petals = [];
  for (let i = 0; i < 6; i++) {
    const pv = api.empty({ name: 'Taç Pivotu', parent: bloom, rot: [0, 0, i * 60] });
    const pt = api.empty({ name: 'Taç Menteşesi', parent: pv, rot: [0, -75, 0] });
    api.mesh('uvsphere', { name: 'Işıyan Taç', parent: pt, params: { radius: 1, segments: 16, rings: 8 }, p: [0.04, 0, 0], s: [0.045, 0.024, 0.005], color: '#ffe2a0', rough: 0.4, subsurface: 0.9, subsurfaceColor: '#ffc060', emissive: '#ffd27a', emissiveStrength: 0.7, smooth: true });
    petals.push(pt);
  }
  api.mesh('uvsphere', { name: 'Çiçek Kalbi', parent: bloom, params: { radius: 0.018, segments: 14, rings: 8 }, p: [0, 0, 0.004], color: '#ffffff', emissive: '#fff2c0', emissiveStrength: 1.6, smooth: true });
  const plantLight = api.light('point', { name: 'Fidan Işığı', parent: plant, p: [0, 0, 0.3], power: 0, color: '#ffd890', shadow: true, radius: 0.05 });

  for (let f = T_GROW0 - 2; f <= END; f += 3) {
    const g = growth(f), t = f / FPS, L = Math.max(0.001, g);
    const sway = (1 - g) * 0 + 2.5 * Math.sin(t * 1.4);
    api.key(stemPiv, f, { s: [1, 1, L], rot: [sway * 0.4, sway, 0], ease: 'linear' });
    for (const lf of leaves) {
      const lu = Math.max(0, Math.min(1, (g - lf.del) / Math.max(0.01, 0.45))), le = lu <= 0 ? 0.001 : Math.min(1.08, 1 - (1 - lu) ** 3 + 0.08 * Math.sin(lu * Math.PI));
      api.key(lf.lp, f, { p: [0.03 * Math.sin(lf.z * L / STEM * 2.6) + 0.0, 0, lf.z * L], s: le, ease: 'linear' });
    }
    const bu = Math.max(0, Math.min(1, (f - T_BLOOM0) / (T_BLOOM1 - T_BLOOM0)));
    const be = bu <= 0 ? 0.001 : 1 + 2.4 * (bu - 1) ** 3 + 1.4 * (bu - 1) ** 2;   // geri çekilip fırlama
    api.key(bloom, f, { p: [0.03 * Math.sin(2.6 * L), 0, STEM * L + 0.01], rot: [sway * 0.5, sway * 1.4, t * 6], s: Math.max(0.001, be), ease: 'linear' });
    for (const pt of petals) api.key(pt, f, { rot: [0, -75 + 60 * Math.min(1, bu * 1.15) + 4 * Math.sin(t * 2.3), 0], ease: 'linear' });
  }
  const leafGlow = o => { api.key(o, 1, { emissiveStrength: 0 }).key(o, T_GROW0, { emissiveStrength: 0 }).key(o, F(9.4), { emissiveStrength: 0.5 }).key(o, F(12.5), { emissiveStrength: 0.12 }); };
  leaves.forEach(l => leafGlow(l.lm)); leafGlow(stem);
  api.key(plantLight, 1, { power: 0 }).key(plantLight, T_GROW0, { power: 0 }).key(plantLight, F(9.6), { power: 1.2 })
    .key(plantLight, T_BLOOM1, { power: 3.5 }).key(plantLight, END, { power: 3 });
  const bloomPos = f => [SOIL[0] + 0.03 * Math.sin(2.6 * growth(f)), SOIL[1], SOIL[2] + STEM * growth(f) + 0.02];

  // Açan çiçeğin çevresinde süzülen sıcak ışıltılar
  D.motes(api, { count: 40, center: [SOIL[0], SOIL[1], 0.9], radius: 0.9, heightRange: 0.9, glow: 0.9, size: 0.004, color: '#ffe0a0', drift: 0.08, fps: FPS, name: 'Işıltılar' });
  D.motes(api, { count: 50, center: [-1.3, 1.2, 1.9], radius: 1.5, heightRange: 1.6, glow: 0.6, size: 0.004, color: '#c8d8ff', drift: 0.06, fps: FPS, name: 'Toz' });

  /* ================= Oyunculuk ================= */
  k.look(F(0.6), F(2.4), [-2.0, 1.8, 1.6]);              // pencereye, aya bakar
  k.look(F(2.8), F(8.4), [SOIL[0], SOIL[1], SOIL[2]]);   // saksıya
  k.expr(F(3.4), 'meraklı', F(0.4));
  k.blink(F(3.9));
  k.expr(F(4.6), 'kararlı', F(0.35));
  k.reach(T_CAST, F(4.0), -1);                           // asayı saksıya doğru uzatır
  k.expr(F(7.6), 'şaşkın', F(0.25));                     // tohum parlar...
  k.look(F(8.4), END, f => bloomPos(f));                 // gözler büyüyen fidanı izler
  k.expr(F(9.0), 'hayran', F(0.5));
  k.blink(F(10.0));
  k.expr(F(11.6), 'mutlu', F(0.4));
  k.cheer(F(12.2), F(1.6));
  k.bake(1, END, H);

  /* ================= Kameralar ================= */
  const camKeys = (cam, f0, f1, fn, step = 6) => { for (let f = f0; f <= f1 + step; f += step) { const { p, aim } = fn(Math.min(f, f1)); api.key(cam, Math.min(f, f1), { p, aim, ease: 'auto' }); if (f >= f1) break; } };
  const lerp3 = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const ease = u => u * u * (3 - 2 * u);
  const head = f => k.posAt(f, H, 0.7);

  // 1) Açılış: yüksekten, odanın içine doğru yavaş alçalan geniş plan (pencere, ay, kitaplık)
  const c1 = api.camera({ name: 'Kamera 1 — Kule', fov: 42 });
  camKeys(c1, 1, F(3.2), f => { const u = ease((f - 1) / (F(3.2) - 1)); return { p: lerp3([2.35, -1.55, 2.6], [2.0, -1.25, 1.55], u), aim: lerp3([-1.4, 1.0, 1.5], [-0.6, 0.35, 0.7], u) }; }, 12);
  // 2) Orta plan, 3/4 önden: karar anı
  const c2 = api.camera({ name: 'Kamera 2 — Karar', fov: 30, dof: { focus: k.head, fstop: 2.4 } });
  camKeys(c2, F(3.2), F(6.2), f => { const u = ease((f - F(3.2)) / F(3)); const hd = head(f); return { p: lerp3([0.95, -1.05, 0.95], [0.8, -0.9, 0.9], u), aim: [hd[0] + 0.15, hd[1], hd[2] - 0.08] }; }, 12);
  // 3) Yan plan: uzanan asa, sarmal tanecik akışı, saksı
  const c3 = api.camera({ name: 'Kamera 3 — Büyü', fov: 34, dof: { focus: 1.0, fstop: 3.2 } });
  camKeys(c3, F(6.2), F(8.6), f => { const u = ease((f - F(6.2)) / F(2.4)); return { p: lerp3([0.1, -1.05, 0.62], [0.2, -0.95, 0.55], u), aim: lerp3([0.1, 0, 0.42], [0.3, 0, 0.32], u) }; }, 12);
  // 4) Alçak yakın plan: fidan büyür, çiçek açar (kamera fidanla birlikte yükselir)
  const c4 = api.camera({ name: 'Kamera 4 — Fidan', fov: 30, dof: { focus: 0.75, fstop: 2.0 } });
  camKeys(c4, F(8.6), F(11.6), f => { const g = growth(f), u = ease((f - F(8.6)) / F(3)); return { p: [SOIL[0] + 0.55 - 0.05 * u, SOIL[1] - 0.48 + 0.03 * u, 0.3 + 0.3 * g], aim: [SOIL[0], SOIL[1], SOIL[2] + 0.06 + 0.42 * g] }; }, 6);
  // 5) Önden orta plan: çiçeğin sıcak ışığı yüzde, sevinç
  const c5 = api.camera({ name: 'Kamera 5 — Sevinç', fov: 34, dof: { focus: k.head, fstop: 2.8 } });
  camKeys(c5, F(11.6), END, f => { const u = ease((f - F(11.6)) / (END - F(11.6))); return { p: lerp3([1.35, -0.62, 0.78], [1.65, -0.78, 0.86], u), aim: lerp3([-0.15, 0.02, 0.62], [-0.1, 0.03, 0.66], u) }; }, 12);
  api.shake(c1, { pos: [0.008, 0.008, 0.006], rot: [0.15, 0.15, 0.1], freq: 0.015 });
  api.shake(c5, { pos: [0.008, 0.008, 0.005], rot: [0.15, 0.15, 0.1], freq: 0.015 });
  api.cut(1, c1).cut(F(3.2), c2).cut(F(6.2), c3).cut(F(8.6), c4).cut(F(11.6), c5);

  /* ================= Yazılar ================= */
  api.title({ start: -60, end: F(0.9), card: true, fade: F(0.9) });
  api.title({ start: F(0.8), end: F(3.0), text: 'ÇIRAK', sub: 'Biçim ile yapılmış kısa bir film • 60 fps', size: 0.11, y: 0.4, fade: 36, color: '#f4f0ff' });
  api.title({ start: F(14.0), end: END + 60, card: true, fade: F(0.9) });

  api.done({ label: 'Çırak' });
}
