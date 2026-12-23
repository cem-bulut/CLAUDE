// "Otomobilin Hikâyesi" — buhardan otonom sürüşe 260 yıl. Biçim ile betikle yapılmış ≈100 sn'lik belgesel animasyon.
//
// Tek bir "zaman yolu" boyunca on durak. Her durakta dönemin otomobili yoldan gelir, yavaşlar ve durur; kamera onu
// izleyip çevresinde döner, alt köşedeki bilgi paneli yılı, adı ve ayrıntıları anlatır. Yol yüzeyi ve yol kenarı
// donatıları dönemle değişir: toprak yol ve ahşap çit → çakıl ve telgraf direkleri → benzin pompası → asfalt ve şerit
// çizgileri → sokak lambası → bariyer → şarj istasyonu → ışıklı şeritli akıllı yol.
//
// Arabalar tools/araba/ ile SDF heykel olarak üretilir (node tools/araba/uret.mjs) ve lib/araba.js ile kurulup sürülür:
// tekerlekler katedilen yola göre döner, gövde frende öne dalar.
//
//   node tools/render.mjs films/otomobil.js --1080p -o films/otomobil.mp4
//   node tools/render.mjs films/otomobil.js --720p --frame 400 -o kare.png

import * as D from './lib/doga.js';
import { loadCar, addCar, drive, showBetween } from './lib/araba.js';

export const FPS = 30; const F = t => Math.round(t * FPS) + 1;
const GAP = 70;                 // duraklar arası (m)
export const INTRO = 6.0, CH = 8.6, OUTRO = 8.0;

/* Bölümler: araç, yol yüzeyi, bilgi paneli, giriş, kamera hareketi (azimut derece: 0 = önden, −90 = sağ yandan) */
export const CHAPTERS = [
  { car: 'cugnot', year: '1769', title: 'Cugnot buharlı arabası', accent: '#d9a441', road: 'toprak', lane: 0, din: 5, tin: 5.2,
    lines: ['Fransız mühendis Nicolas-Joseph Cugnot, top', 'çekmek için buharla giden bir araç yaptı.', 'Kendi gücüyle ilerleyen ilk kara taşıtı', 'sayılır: saatte yalnızca 4 km kadar.', 'Buhar toplamak için sık sık dururdu.'],
    cam: { a: [-150, -62], d: [14.0, 11.5], h: [2.8, 1.9] } },
  { car: 'benz', year: '1886', title: 'Benz Patent-Motorwagen', accent: '#d9a441', road: 'toprak2', lane: 0, din: 12, tin: 4.2,
    lines: ['Karl Benz 29 Ocak 1886\'da patentini aldı:', 'benzinle çalışan ilk pratik otomobil.', 'Tek silindir, 954 cm³, yaklaşık 0,75 beygir.', '1888\'de Bertha Benz onunla 106 km yol', 'giderek otomobili dünyaya tanıttı.'],
    cam: { a: [-55, -112], d: [5.6, 5.0], h: [1.1, 1.3] } },
  { car: 'modelT', year: '1908', title: 'Ford Model T', accent: '#e0b552', road: 'cakil', lane: 0, din: 18, tin: 4.0,
    lines: ['Otomobil artık zenginlerin oyuncağı değil.', '1913\'te hareketli montaj hattı, bir aracın', 'üretimini 12 saatten 1,5 saate indirdi.', '1927\'ye kadar 15 milyondan fazla üretildi.', 'Lastikler o yıllarda açık renkliydi.'],
    cam: { a: [-28, -84], d: [8.0, 7.0], h: [0.7, 1.5] } },
  { car: 'streamline', year: '1934', title: 'Akım çizgili tasarım', accent: '#7fc0a0', road: 'parke', lane: 0, din: 22, tin: 3.8,
    lines: ['Gövdeler rüzgâr tünelinde biçimlendi;', 'hava direnci tasarımın parçası oldu.', 'Kapalı çelik kasa, elektrikli marş ve', 'hidrolik frenler otomobili her mevsim', 'herkesin kullanabileceği hâle getirdi.'],
    cam: { a: [-125, -40], d: [9.5, 8.5], h: [1.9, 1.5] } },
  { car: 'fins', year: '1957', title: 'Kanatlar ve krom', accent: '#5fc7c0', road: 'asfalt50', lane: -1.75, din: 26, tin: 3.6,
    lines: ['Savaş sonrası bolluk: güçlü V8 motorlar,', 'otomatik vites ve uzayan otoyollar.', 'Kuyruk kanatları jet uçaklarından esinlendi.', '1959\'da Volvo üç noktalı emniyet kemerini', 'tanıttı ve patentini herkese açtı.'],
    cam: { a: [-92, -30], d: [12.5, 10.5], h: [1.3, 1.4] } },
  { car: 'compact', year: '1974', title: 'Petrol krizi ve kompaktlar', accent: '#e8a23a', road: 'asfalt70', lane: -1.75, din: 20, tin: 3.6,
    lines: ['1973 petrol krizinde ham petrolün fiyatı', 'dört katına çıktı. Küçük, hafif, önden', 'çekişli hatchback\'ler tasarrufun simgesi', 'oldu. 1975\'ten itibaren katalitik', 'konvertör egzoz gazını temizlemeye başladı.'],
    cam: { a: [-38, -100], d: [7.6, 7.0], h: [2.2, 1.4] } },
  { car: 'sedan90', year: '1990', title: 'Güvenlik ve elektronik', accent: '#e06a5a', road: 'asfalt90', lane: -1.75, din: 26, tin: 3.6,
    lines: ['ABS frenler (1978) ve hava yastığı (1981)', 'yaygınlaştı. Elektronik yakıt enjeksiyonu', 'karbüratörün yerini aldı; çarpışmayı', 'emen kasalar ve aerodinamik kama', 'gövdeler hem güvenliği hem verimi artırdı.'],
    cam: { a: [-140, -48], d: [9.0, 8.0], h: [1.6, 1.3] } },
  { car: 'hybrid', year: '1997', title: 'Hibrit çağı', accent: '#8fc0e0', road: 'asfalt90', lane: -1.75, din: 24, tin: 3.6,
    lines: ['Toyota Prius: seri üretilen ilk hibrit.', 'Benzin motoru ile elektrik motoru birlikte', 'çalışır; frenlemede açığa çıkan enerji', 'yeniden aküye döner. Şehir içinde yakıt', 'tüketimi neredeyse yarıya iner.'],
    cam: { a: [-70, -18], d: [8.0, 7.2], h: [1.3, 1.1] } },
  { car: 'ev', year: '2012', title: 'Elektrikli otomobil', accent: '#6fa8ff', road: 'asfalt12', lane: -1.75, din: 26, tin: 3.4,
    lines: ['Lityum-iyon piller menzili 400 km\'nin', 'üzerine taşıdı. Egzoz yok; elektrik motoru', 'torkunu durduğu yerden anında verir.', 'Araç, yazılım güncellemelerini', 'kablosuz olarak alır.'],
    cam: { a: [-112, -34], d: [9.0, 8.0], h: [0.75, 1.2] } },
  { car: 'future', year: 'Yarın', title: 'Otonom sürüş', accent: '#58dcff', road: 'akilli', lane: -1.75, din: 22, tin: 4.0,
    lines: ['Kamera, radar ve lidar çevreyi 360° tarar;', 'yapay zekâ kararlarını milisaniyede verir.', 'SAE ölçeğinde 0\'dan 5\'e altı seviye vardır:', 'Seviye 5 araç hiçbir koşulda sürücüye', 'ihtiyaç duymaz. Direksiyon bile gerekmez.'],
    cam: { a: [-30, -150], d: [8.5, 9.5], h: [1.4, 2.4] } },
];

const ROADS = {
  toprak: { color: '#8a7355', w: 4.2, rough: 1 },
  toprak2: { color: '#94795a', w: 4.6, rough: 1 },
  cakil: { color: '#9a917f', w: 5.0, rough: 0.95 },
  parke: { color: '#5b5752', w: 6.0, rough: 0.9 },
  asfalt50: { color: '#3c3c3e', w: 7.0, rough: 0.85, center: '#e3c23c', dash: [3, 3] },
  asfalt70: { color: '#38383a', w: 7.0, rough: 0.85, center: '#e8e8e2', dash: [3, 4], edge: '#e8e8e2' },
  asfalt90: { color: '#333335', w: 7.5, rough: 0.8, center: '#ececec', dash: [4, 6], edge: '#ececec' },
  asfalt12: { color: '#2a2b2d', w: 7.5, rough: 0.75, center: '#f2f2f2', dash: [4, 6], edge: '#f2f2f2' },
  akilli: { color: '#1e2024', w: 7.5, rough: 0.5, center: '#58dcff', dash: [6, 3], edge: '#58dcff', glow: true },
};

const minjerk = t => { t = Math.max(0, Math.min(1, t)); return t * t * t * (10 - 15 * t + 6 * t * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export default async function otomobil(api) {
  const N = CHAPTERS.length;
  const C0 = i => F(INTRO + i * CH);                  // bölüm başlangıç karesi
  const END = F(INTRO + N * CH + OUTRO);
  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, scale: 100, shadows: true, mbps: 28 });
  const sunDir = [0.45, -0.62, 0.64];
  api.world({
    strength: 0.85, fog: 0.0028, fogColor: '#d9d6cc',
    sky: { zenith: '#2c66b8', horizon: '#bfd2e6', ground: '#3a4130', curve: 0.42, clouds: { cover: 0.42, scale: 1.5, seed: 5 }, glow: { dir: sunDir, color: '#ffe2b0', size: 2.4, power: 6, halo: 0.55 } },
  });
  api.post({
    motionBlur: globalThis.__MB ?? 2, shutter: 0.5, bloom: 0.35, bloomThreshold: 0.9, bloomRadius: 0.6,
    exposure: 0.35, contrast: 1.07, saturation: 1.06, temperature: 0.04, lift: [0.012, 0.014, 0.022], gain: [1.03, 1.0, 0.97], vignette: 0.24, grain: 0.015,
  });

  /* ================= Arazi ve yol ================= */
  const X0 = -80, X1 = (N - 1) * GAP + 80;
  const hills = D.hills({ seed: 11, amp: 7, scale: 0.012, detail: 0.04 });
  const H = (x, y) => {
    const a = Math.abs(y);
    return hills(x, y) * D.smooth(a, 9, 45) + 0.4 * D.smooth(a, 5, 9) * D.fbm(x * 0.05, y * 0.05, 2, 3) - 0.06 * (1 - D.smooth(a, 3.2, 5.5));
  };
  D.terrain(api, { size: X1 - X0 + 200, div: 240, height: H, color: '#4d6634', sheen: 0.3, p: [(X0 + X1) / 2, 0, 0] });
  // ön planda sık, daha ince bir arazi şeridi (yol kenarı)
  const strip = api.mesh('grid', { name: 'Yol Kenarı', params: { size: 1, xDiv: 700, yDiv: 24 }, s: [X1 - X0, 28, 1], p: [(X0 + X1) / 2, 0, 0], color: '#55703a', rough: 1, sheen: 0.35, sheenColor: '#a8c87a', smooth: true, castShadow: false });
  api.edit(strip, pm => pm.verts.forEach(v => { const x = v.x * (X1 - X0) + (X0 + X1) / 2, y = v.y * 28; v.z = H(x, y) + 0.015; }));

  for (let i = 0; i < N; i++) {
    const ch = CHAPTERS[i], R = ROADS[ch.road], X = i * GAP;
    const xa = X - GAP / 2, xb = X + GAP / 2, L = xb - xa;
    api.mesh('plane', { name: `Yol ${ch.year}`, params: { size: 1 }, s: [L, R.w, 1], p: [X, 0, 0.02], color: R.color, rough: R.rough, castShadow: false });
    // banket (toprak kenar)
    for (const s of [1, -1]) api.mesh('plane', { name: 'Banket', params: { size: 1 }, s: [L, 0.9, 1], p: [X, s * (R.w / 2 + 0.4), 0.012], color: '#6e6450', rough: 1, castShadow: false });
    // tekerlek izleri (toprak/çakıl): koyu iki şerit
    if (!R.center && ch.road !== 'parke') for (const s of [0.75, -0.75]) api.mesh('plane', { name: 'İz', params: { size: 1 }, s: [L, 0.38, 1], p: [X, s, 0.022], color: '#6c5a43', rough: 1, castShadow: false, opacity: 0.55 });
    // şerit çizgileri
    if (R.center) {
      const [on, off] = R.dash, mat = R.glow ? { emissive: R.center, emissiveStrength: 2.2 } : {};
      for (let x = xa + 0.5; x < xb - on; x += on + off) api.mesh('plane', { name: 'Şerit', params: { size: 1 }, s: [on, 0.14, 1], p: [x + on / 2, 0, 0.026], color: R.center, rough: 0.6, castShadow: false, ...mat });
      if (R.edge) for (const s of [1, -1]) api.mesh('plane', { name: 'Kenar Çizgisi', params: { size: 1 }, s: [L, 0.13, 1], p: [X, s * (R.w / 2 - 0.25), 0.026], color: R.edge, rough: 0.6, castShadow: false, ...(R.glow ? { emissive: R.edge, emissiveStrength: 1.4 } : {}) });
    }
  }

  /* ================= Bitki örtüsü ================= */
  const corridor = (y0, y1) => rand => { const s = rand() < 0.5 ? -1 : 1; return [X0 + rand() * (X1 - X0), s * (y0 + rand() * (y1 - y0))]; };
  D.forest(api, { count: 170, area: corridor(16, 70), height: H, seed: 21, heightRange: [6, 12] });
  D.forest(api, { count: 70, area: corridor(22, 80), height: H, seed: 77, heightRange: [7, 13], style: 'çam', leafColors: ['#2b4f2c', '#355c30'], name: 'Çamlar' });
  D.rocks(api, { count: 70, area: corridor(6, 30), height: H, seed: 7, size: [0.2, 0.9] });
  for (let i = 0; i < N; i++) {
    const X = i * GAP, w = ROADS[CHAPTERS[i].road].w / 2 + 0.9;
    D.grass(api, { count: 5000, area: rand => { const s = rand() < 0.5 ? -1 : 1; return [X - 30 + rand() * 60, s * (w + rand() * 9)]; }, height: H, blade: [0.08, 0.3], wind: null, seed: 30 + i, name: `Çimen ${i}` });
    D.flowers(api, { count: 70, area: rand => { const s = rand() < 0.5 ? -1 : 1; return [X - 30 + rand() * 60, s * (w + 1 + rand() * 9)]; }, height: H, seed: 50 + i, wind: null });
  }

  /* ================= Dönem donatıları ================= */
  const M = (type, o) => api.mesh(type, { smooth: type !== 'cube', ...(type === 'cube' ? { params: { size: 1 } } : {}), ...o });
  const props = [
    // 1769: ahşap çit, saman yığınları
    X => {
      for (let x = X - 30; x <= X + 30; x += 2.6) M('cube', { name: 'Çit Direği', s: [0.09, 0.09, 1.1], p: [x, 3.6, 0.55], color: '#6a4c32', rough: 0.9 });
      for (const z of [0.45, 0.85]) M('cube', { name: 'Çit Kalası', s: [60, 0.05, 0.1], p: [X, 3.6, z], color: '#7a5a3c', rough: 0.9 });
      for (const [dx, dy] of [[8, 9], [12, 11.5], [-14, 10]]) M('uvsphere', { name: 'Saman', params: { radius: 1, segments: 24, rings: 12 }, s: [1.4, 1.4, 1.2], p: [X + dx, dy, H(X + dx, dy) + 0.6], color: '#c9a95a', rough: 1, sheen: 0.6, sheenColor: '#f0d890' });
    },
    // 1886: kilometre taşı, çit
    X => {
      M('cube', { name: 'Kilometre Taşı', s: [0.35, 0.22, 0.75], p: [X + 3, 3.1, 0.37], color: '#b8b2a6', rough: 0.95 });
      M('uvsphere', { name: 'Taş Başı', params: { radius: 0.175, segments: 16, rings: 8 }, s: [1, 0.63, 0.7], p: [X + 3, 3.1, 0.75], color: '#b8b2a6', rough: 0.95 });
      for (let x = X - 30; x <= X + 30; x += 2.8) M('cube', { name: 'Çit Direği', s: [0.08, 0.08, 1.0], p: [x, 4.0, 0.5], color: '#5d4630', rough: 0.9 });
      M('cube', { name: 'Çit Kalası', s: [60, 0.05, 0.09], p: [X, 4.0, 0.8], color: '#6e5238', rough: 0.9 });
    },
    // 1908: telgraf direkleri ve teller
    X => {
      const xs = [X - 30, X - 5, X + 20];
      for (const x of xs) {
        M('cylinder', { name: 'Telgraf Direği', params: { radius: 0.11, depth: 7.5, vertices: 12 }, p: [x, 4.6, 3.75], color: '#5a4430', rough: 0.9 });
        M('cube', { name: 'Travers', s: [0.1, 1.6, 0.1], p: [x, 4.6, 7.0], color: '#5a4430', rough: 0.9 });
      }
      for (const dy of [-0.65, -0.2, 0.25, 0.7]) for (let k = 0; k < xs.length - 1; k++) {
        const a = xs[k], b = xs[k + 1];
        M('cylinder', { name: 'Tel', params: { radius: 0.008, depth: b - a, vertices: 5 }, p: [(a + b) / 2, 4.6 + dy, 7.0], rot: [0, 90, 0], color: '#222', rough: 0.6, smooth: false });
      }
    },
    // 1934: benzin pompası (cam küreli) ve tabela
    X => {
      const px = X + 4, py = 5.2;
      M('cube', { name: 'Pompa Tabanı', s: [0.9, 0.9, 0.15], p: [px, py, 0.08], color: '#8d8a82', rough: 0.9 });
      M('cylinder', { name: 'Pompa', params: { radius: 0.24, depth: 1.9, vertices: 24 }, p: [px, py, 1.1], color: '#b3261e', rough: 0.35, clearcoat: 1 });
      M('uvsphere', { name: 'Pompa Küresi', params: { radius: 0.26, segments: 24, rings: 12 }, p: [px, py, 2.32], color: '#f6efe0', rough: 0.15, emissive: '#fff2d0', emissiveStrength: 0.35 });
      M('cylinder', { name: 'Pompa Hortumu', params: { radius: 0.025, depth: 1.0, vertices: 8 }, p: [px - 0.25, py - 0.1, 1.0], rot: [0, 20, 0], color: '#111', rough: 0.6 });
      M('cylinder', { name: 'Tabela Direği', params: { radius: 0.05, depth: 3.2, vertices: 10 }, p: [px + 3, py + 0.5, 1.6], color: '#333', rough: 0.5 });
      M('cylinder', { name: 'Tabela', params: { radius: 0.6, depth: 0.06, vertices: 32 }, p: [px + 3, py + 0.5, 3.4], rot: [90, 0, 0], color: '#d8c79a', rough: 0.5 });
    },
    // 1957: yol tabelası, beyaz çit, sokak lambası
    X => {
      M('cylinder', { name: 'Tabela Direği', params: { radius: 0.04, depth: 2.4, vertices: 10 }, p: [X + 6, 4.8, 1.2], color: '#888', rough: 0.4, metal: 0.8 });
      M('cube', { name: 'Tabela', s: [0.05, 0.75, 0.75], p: [X + 6, 4.8, 2.5], rot: [45, 0, 0], color: '#e2b93b', rough: 0.4 });
      for (let x = X - 30; x <= X + 30; x += 1.2) M('cube', { name: 'Beyaz Çit', s: [0.06, 0.03, 0.8], p: [x, 6.0, 0.4], color: '#eeeae0', rough: 0.6 });
      M('cube', { name: 'Çit Kalası', s: [60, 0.03, 0.07], p: [X, 6.0, 0.6], color: '#eeeae0', rough: 0.6 });
    },
    // 1974: sokak lambaları
    X => {
      for (const x of [X - 24, X, X + 24]) {
        M('cylinder', { name: 'Lamba Direği', params: { radius: 0.07, depth: 7, vertices: 12 }, p: [x, 4.6, 3.5], color: '#7c8086', rough: 0.4, metal: 0.8 });
        M('cylinder', { name: 'Lamba Kolu', params: { radius: 0.05, depth: 2.0, vertices: 10 }, p: [x, 3.7, 6.9], rot: [90, 0, 0], color: '#7c8086', rough: 0.4, metal: 0.8 });
        M('cube', { name: 'Lamba', s: [0.5, 0.3, 0.12], p: [x, 2.75, 6.85], color: '#ddd', rough: 0.3, emissive: '#ffe8b0', emissiveStrength: 0.2 });
      }
    },
    // 1990: bariyer
    X => guard(X),
    // 1997: bariyer + mesafe tabelası
    X => { guard(X); M('cube', { name: 'Yeşil Tabela', s: [0.08, 2.6, 1.3], p: [X + 14, 5.4, 3.2], color: '#1d6b3e', rough: 0.5 }); for (const d of [-1, 1]) M('cylinder', { name: 'Tabela Direği', params: { radius: 0.06, depth: 3.9, vertices: 10 }, p: [X + 14, 5.4 + d * 1.0, 1.95], color: '#999', metal: 0.8, rough: 0.4 }); },
    // 2012: şarj istasyonu
    X => {
      guard(X, 40);
      const px = X + 5, py = 5.4;
      M('cube', { name: 'Şarj İstasyonu', s: [0.45, 0.35, 1.6], p: [px, py, 0.8], color: '#e8ecef', rough: 0.3, clearcoat: 1 });
      M('cube', { name: 'Şarj Işığı', s: [0.04, 0.36, 1.2], p: [px - 0.23, py, 0.85], color: '#3fe08a', emissive: '#3fe08a', emissiveStrength: 1.6 });
      M('cube', { name: 'Şarj Ekranı', s: [0.03, 0.22, 0.3], p: [px - 0.23, py, 1.3], color: '#0b1a24', rough: 0.1, emissive: '#2a8cff', emissiveStrength: 0.6 });
      M('torus', { name: 'Kablo', params: { major: 0.25, minor: 0.025 }, p: [px - 0.25, py + 0.1, 0.6], rot: [0, 90, 0], color: '#111', rough: 0.6 });
      M('cube', { name: 'Güneş Paneli Çatısı', s: [3.2, 2.4, 0.06], p: [px + 0.5, py, 3.0], rot: [8, 0, 0], color: '#16233a', rough: 0.15, metal: 0.4 });
      for (const dx of [-1, 2]) M('cylinder', { name: 'Çatı Direği', params: { radius: 0.06, depth: 3, vertices: 10 }, p: [px + dx, py + 0.9, 1.5], color: '#ccc', metal: 0.8, rough: 0.3 });
    },
    // 2030: algılayıcı direkleri (ışıklı)
    X => {
      for (const x of [X - 20, X + 4, X + 28]) {
        M('cylinder', { name: 'Akıllı Direk', params: { radius: 0.09, depth: 5, vertices: 16 }, p: [x, 4.8, 2.5], color: '#dfe3e6', rough: 0.25, clearcoat: 1 });
        M('cylinder', { name: 'Akıllı Işık', params: { radius: 0.1, depth: 0.12, vertices: 16 }, p: [x, 4.8, 5.05], color: '#58dcff', emissive: '#58dcff', emissiveStrength: 2.0 });
        M('cylinder', { name: 'Akıllı Şerit', params: { radius: 0.095, depth: 1.2, vertices: 16 }, p: [x, 4.8, 3.6], color: '#58dcff', emissive: '#58dcff', emissiveStrength: 0.8 });
      }
    },
  ];
  function guard(X, len = 60) {
    for (let x = X - len / 2; x <= X + len / 2; x += 2.0) M('cube', { name: 'Bariyer Direği', s: [0.1, 0.08, 0.75], p: [x, 4.4, 0.37], color: '#9aa0a5', metal: 0.8, rough: 0.45 });
    M('cube', { name: 'Bariyer', s: [len, 0.05, 0.32], p: [X, 4.33, 0.62], color: '#c3c8cc', metal: 0.9, rough: 0.3 });
  }
  CHAPTERS.forEach((ch, i) => props[i](i * GAP));

  /* ================= Işık ================= */
  const sun = api.light('sun', { rot: [48, 0, 146], power: 3.4, shadow: true, shadowSize: 16, color: '#fff3e2' });
  CHAPTERS.forEach((ch, i) => api.key(sun, Math.max(1, C0(i) - 2), { p: [i * GAP, 0, 0], ease: 'constant' }));

  /* ================= Arabalar ================= */
  const assets = await Promise.all(CHAPTERS.map(c => loadCar(c.car)));
  const cars = [];
  for (let i = 0; i < N; i++) {
    const ch = CHAPTERS[i], X = i * GAP, f0 = C0(i), f1 = i < N - 1 ? C0(i + 1) : END;
    const car = addCar(api, assets[i], { name: ch.title, p: [X - ch.din, ch.lane, 0] });
    cars.push(car);
    showBetween(api, car, f0 - 1, f1 + 1);
    const t0 = INTRO + i * CH + 0.15;
    // yavaşlayarak dur: s(u) = din·(1 − (1 − u)³); sonra dur (Cugnot sabit hızla gelir)
    const pos = f => {
      const u = Math.max(0, Math.min(1, ((f - 1) / FPS - t0) / ch.tin));
      const s = ch.car === 'cugnot' ? ch.din * (u < 0.85 ? u / 0.85 * 0.97 : 0.97 + 0.03 * minjerk((u - 0.85) / 0.15)) : ch.din * (1 - Math.pow(1 - u, 3));
      return { p: [X - ch.din + s, ch.lane, 0], yaw: 0 };
    };
    drive(api, car, f0 - 1, f1 + 1, pos, { fps: FPS, seed: i * 1.7, bob: ch.car === 'cugnot' || ch.car === 'benz' ? 0.012 : 0.004, pitchGain: ch.car === 'cugnot' ? 0.4 : 0.8 });
    car.pos = pos;
  }

  /* ================= Kamera ================= */
  const cam = api.camera({ name: 'Kamera', p: [-20, -12, 6], target: [0, 0, 1], fov: 34 });
  // Açılış: yolun üstünden geçmişe bakan kuş bakışı, yavaşça alçalır
  for (let f = 1; f <= C0(0); f += 2) {
    const u = minjerk((f - 1) / (C0(0) - 1));
    api.key(cam, f, { p: [lerp(-46, -20, u), lerp(-16, -11, u), lerp(14, 4.0, u)], aim: [lerp(30, 0, u), 0, lerp(0, 1.0, u)], fov: 36, ease: 'linear' });
  }
  for (let i = 0; i < N; i++) {
    const ch = CHAPTERS[i], f0 = C0(i), f1 = i < N - 1 ? C0(i + 1) - 1 : END, car = cars[i];
    const { a, d, h } = ch.cam;
    const fe = i < N - 1 ? f1 : C0(i) + Math.round(CH * FPS);
    for (let f = f0; f <= f1; f += 2) {
      const u = minjerk((f - f0) / (fe - f0));
      const ang = lerp(a[0], a[1], u) * Math.PI / 180, dist = lerp(d[0], d[1], u), hh = lerp(h[0], h[1], u);
      const c = car.pos(Math.min(f, fe)).p;
      const tz = ch.car === 'benz' ? 0.75 : 0.8;
      const cx = c[0] + Math.cos(ang) * dist, cy = c[1] + Math.sin(ang) * dist;
      // bilgi paneli solda: bakışı aracın soluna kaydır → araç kadrajın sağ yarısına oturur
      const k = 0.10 * dist, lx = -Math.sin(ang + Math.PI), ly = Math.cos(ang + Math.PI);
      api.key(cam, f, { p: [cx, cy, hh], aim: [c[0] + lx * k, c[1] + ly * k, tz], fov: 30, ease: 'linear' });
    }
  }
  // Kapanış: kamera geleceğin aracından yükselip geride kalan zaman yoluna döner
  {
    const i = N - 1, X = i * GAP, fA = C0(i) + Math.round(CH * FPS);
    for (let f = fA; f <= END; f += 2) {
      const u = minjerk((f - fA) / (END - fA));
      const ang = lerp(-150, -190, u) * Math.PI / 180, dist = lerp(9.5, 26, u), hh = lerp(2.4, 13, u);
      api.key(cam, f, { p: [X + Math.cos(ang) * dist, Math.sin(ang) * dist, hh], aim: [lerp(X, X - 80, u), 0, lerp(0.8, 3, u)], fov: lerp(30, 42, u), ease: 'linear' });
    }
  }
  // alan derinliği odağı: arabanın merkezini izleyen boş nesne
  const focus = api.empty({ name: 'Odak', p: [0, 0, 0.8] });
  for (let f = 1; f <= END; f += 4) {
    const i = Math.max(0, Math.min(N - 1, Math.floor(((f - 1) / FPS - INTRO) / CH)));
    const fA = C0(N - 1) + Math.round(CH * FPS);
    const c = f < C0(0) ? [20, 0, 0] : f > fA ? [(N - 1) * GAP - 40 * minjerk((f - fA) / (END - fA)), 0, 0] : cars[i].pos(f).p;
    api.key(focus, f, { p: [c[0], c[1], 0.8], ease: 'linear' });
  }
  api.dof(cam, { focus, fstop: 5.6 });

  /* ================= Yazılar ================= */
  api.title({ start: 1, end: F(INTRO - 0.4), text: 'OTOMOBİLİN HİKÂYESİ', sub: 'Buhardan sürücüsüz yolculuğa: 260 yıl, 10 durak', size: 0.085, y: 0.42, fade: 24 });
  for (let i = 0; i < N; i++) {
    const ch = CHAPTERS[i], f0 = C0(i), f1 = i < N - 1 ? C0(i + 1) : F(INTRO + N * CH);
    api.title({ start: f0 + 30, end: f1 - 14, panel: true, year: ch.year, text: ch.title, lines: ch.lines, accent: ch.accent, x: 0.04, y: 0.92, width: 0.40, fade: 16 });
    // sayfa çevirme: kısa karartma
    if (i > 0) api.title({ start: f0 - 5, end: f0 + 5, card: true, fade: 5 });
    // üstte zaman çizelgesi: küçük yıl etiketi
    api.title({ start: f0 + 4, end: f1 - 6, text: `${i + 1} / ${N}`, size: 0.03, y: 0.06, align: 'right', color: '#ffffffcc', fade: 12 });
  }
  const fo = F(INTRO + N * CH);
  api.title({ start: fo + 20, end: END - 50, text: 'Saatte 4 km\'den sürücüsüz yolculuğa', sub: 've yolculuk sürüyor…', subSize: 0.55, size: 0.06, y: 0.45, fade: 24 });
  api.title({ start: END - 46, end: END, card: true, cardFade: true, text: 'Biçim ile yapıldı', size: 0.04, y: 0.5, fade: 20 });
}
