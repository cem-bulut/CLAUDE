// node araclar/pist-uret.js        81 ilin pistini tohumlu olarak üretir, pistveri.js dosyasını yazar.
// node araclar/pist-uret.js --kuru  yalnızca dener, dosyayı yazmaz.
//
// Akış: ilin tarifi (biçim, uzunluk, eğim) -> kaba biçim -> onarım (viraj yarıçapı, yol arası, sınır)
// -> başlangıcı en uygun düzlüğe taşıma -> yükseklik -> kontrol noktaları -> ölçüm -> en özgün aday.
// Bir ilin pistini yenilemek için TARIF satırındaki `tohum` değerini değiştirmek yeterlidir.
const fs = require('fs'), yol = require('path');
const { pistKur } = require('../pist.js'), { ILLER } = require('../iller.js'), { olc, imza, benzerlik } = require('./pist-olc.js');

// Eski üç pist aynen korunur
const SABIT = {
  nevsehir: [[0,0,2],[120,-10,2],[230,10,5],[290,80,12],[250,150,16],[160,150,12],[120,210,8],[180,280,12],[140,360,20],[30,350,24],[-40,270,18],[-30,180,10],[-110,130,8],[-190,150,12],[-250,80,10],[-200,-10,5],[-100,-10,2]],
  rize: [[0,0,10],[110,0,10],[200,-40,16],[290,-10,24],[310,90,30],[240,150,26],[280,230,32],[230,310,40],[130,290,38],[100,200,28],[20,170,22],[-50,230,28],[-60,320,36],[-160,350,40],[-240,280,32],[-210,180,22],[-250,90,16],[-200,10,12],[-100,0,10]],
  istanbul: [[0,0,4],[150,0,4],[280,10,4],[340,80,6],[300,160,9],[190,170,10],[150,240,8],[210,310,6],[170,390,5],[50,400,8],[-60,360,12],[-90,260,14],[-180,220,11],[-270,250,8],[-340,180,6],[-310,70,4],[-220,10,4],[-110,0,4]],
};

// il: [biçim, uzunluk (m), en dik eğim, ek ayar]
const TARIF = {
  adana: ['uzunduz', 2350, .04], adiyaman: ['tarak', 2050, .13, { sira: 4 }], afyonkarahisar: ['atnali', 2000, .08],
  agri: ['ucgen', 2300, .11], amasya: ['serit', 1900, .05, { bic: 's' }], ankara: ['sehir', 2250, .07, { goz: 8 }],
  antalya: ['sahil', 2300, .06], artvin: ['tarak', 2150, .145, { sira: 5 }], aydin: ['damla', 2050, .04],
  balikesir: ['sahil', 2000, .07], bilecik: ['serit', 1950, .11, { bic: 'z' }], bingol: ['fasulye', 1950, .07],
  bitlis: ['atnali', 2200, .11, { acik: 1 }], bolu: ['fasulye', 1850, .09], burdur: ['yonca', 2100, .05, { lob: 3 }],
  bursa: ['tarak', 2200, .13, { sira: 3 }], canakkale: ['serit', 2150, .06, { bic: 'yay' }], cankiri: ['serit', 1900, .08, { bic: 'l' }],
  corum: ['sekiz', 1950, .08], denizli: ['basamak', 2050, .11], diyarbakir: ['kale', 2150, .05],
  edirne: ['serit', 2150, .03, { bic: 'yay' }], elazig: ['sekiz', 2050, .08], erzincan: ['serit', 2250, .13, { bic: 'yilan' }],
  erzurum: ['yildiz', 2250, .12, { lob: 5 }], eskisehir: ['sehir', 1850, .03, { goz: 6 }], gaziantep: ['kale', 1950, .06],
  giresun: ['yonca', 2050, .13, { lob: 4 }], gumushane: ['serit', 2050, .13, { bic: 'z' }], hakkari: ['tarak', 2350, .15, { sira: 5 }],
  hatay: ['sahil', 2050, .1], isparta: ['yonca', 1950, .07, { lob: 3 }], mersin: ['sahil', 2400, .05],
  izmir: ['sehirsahil', 2300, .04], kars: ['kale', 2250, .07], kastamonu: ['yilanli', 2100, .12],
  kayseri: ['yildiz', 2200, .12, { lob: 4 }], kirklareli: ['kanca', 1950, .07], kirsehir: ['damla', 1900, .05],
  kocaeli: ['sehirsahil', 2150, .05], konya: ['uzunduz', 2500, .02], kutahya: ['sekiz', 1900, .1],
  malatya: ['ucgen', 2050, .05], manisa: ['oval', 2250, .035], kahramanmaras: ['tarak', 2050, .13, { sira: 4 }],
  mardin: ['basamak', 2050, .13], mugla: ['yilanli', 2200, .1], mus: ['ucgen', 2050, .03],
  nigde: ['kanca', 2050, .13], ordu: ['yilanli', 2100, .13], sakarya: ['fasulye', 2050, .05],
  samsun: ['sehirsahil', 2000, .03], siirt: ['serit', 2150, .14, { bic: 'yilan' }], sinop: ['kanca', 2100, .08],
  sivas: ['yildiz', 2150, .08, { lob: 3 }], tekirdag: ['kale', 1950, .035], tokat: ['ucgen', 2100, .05],
  trabzon: ['yilanli', 2000, .13], tunceli: ['yilanli', 2250, .14], sanliurfa: ['uzunduz', 2100, .03],
  usak: ['atnali', 2150, .12, { acik: 1 }], van: ['yildiz', 2350, .06, { lob: 4 }], yozgat: ['sekiz', 1850, .07],
  zonguldak: ['basamak', 2000, .11], aksaray: ['serit', 2000, .08, { bic: 'l' }], bayburt: ['serit', 1950, .09, { bic: 's' }],
  karaman: ['kale', 2050, .11], kirikkale: ['serit', 2000, .035, { bic: 'yay' }], batman: ['oval', 1900, .035],
  sirnak: ['sekiz', 2150, .14], bartin: ['yonca', 2000, .09, { lob: 3 }], ardahan: ['oval', 2350, .03],
  igdir: ['kanca', 1950, .08], yalova: ['uzunduz', 2050, .06], karabuk: ['sehir', 1950, .1, { goz: 7 }],
  kilis: ['yonca', 1800, .05, { lob: 2 }], osmaniye: ['basamak', 2050, .04], duzce: ['kanca', 1950, .1],
};

const PI2 = Math.PI * 2, kis = (v, a, b) => v < a ? a : v > b ? b : v, mod = (a, n) => ((a % n) + n) % n;
const rast = t => () => { t |= 0; t = t + 0x6D2B79F5 | 0; let x = Math.imul(t ^ t >>> 15, 1 | t); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
const tohumla = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/* ---------- çizgi yardımcıları (nokta = [x, z]) ---------- */
function esitle(p, ara) {
  const n = p.length, u = [0]; for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; u.push(u[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }
  const L = u[n], m = Math.max(12, Math.round(L / ara)), o = [];
  for (let i = 0, j = 0; i < m; i++) { const s = i * L / m; while (u[j + 1] < s) j++; const f = (s - u[j]) / (u[j + 1] - u[j] || 1), a = p[j], b = p[(j + 1) % n]; o.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return o;
}
const cevre = p => p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const olcekle = (p, L) => { const k = L / cevre(p); return p.map(q => [q[0] * k, q[1] * k]); };
// Köşeleri verilen yarıçapla yuvarlar; düzlükler düz kalır. Köşe: [x, z, r]
function yuvarla(K) {
  const n = K.length, o = [], pay = K.map((b, i) => { const a = K[mod(i - 1, n)], c = K[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ka = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (la * lc), al = Math.acos(kis(ka, -1, 1)), t = b[2] / Math.tan(al / 2); return { a, c, la, lc, al, t: Math.min(t, la * .49, lc * .49) }; });
  for (let i = 0; i < n; i++) {
    const b = K[i], q = pay[i], p0 = [b[0] + (q.a[0] - b[0]) * q.t / q.la, b[1] + (q.a[1] - b[1]) * q.t / q.la], p1 = [b[0] + (q.c[0] - b[0]) * q.t / q.lc, b[1] + (q.c[1] - b[1]) * q.t / q.lc];
    // konik yay: çember yayına çok yakın, ağırlık yarım açının sinüsü
    const w = Math.sin(q.al / 2); for (let j = 0; j <= 12; j++) { const t = j / 12, a = (1 - t) ** 2, m = 2 * w * t * (1 - t), c = t * t, d = a + m + c; o.push([(a * p0[0] + m * b[0] + c * p1[0]) / d, (a * p0[1] + m * b[1] + c * p1[1]) / d]); }
  }
  return o;
}
// Bir omurga çizgisinin iki yanını dolaşan kapalı yol (iki şeritli vadi yolu gibi)
function kilif(om, en) {
  const n = om.length, sol = [], sag = [];
  for (let i = 0; i < n; i++) { const a = om[Math.max(0, i - 1)], b = om[Math.min(n - 1, i + 1)], h = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / h, tz = (b[1] - a[1]) / h, e = en(i / (n - 1)); sol.push([om[i][0] - tz * e, om[i][1] + tx * e]); sag.push([om[i][0] + tz * e, om[i][1] - tx * e]); }
  const uc = (p, q, e) => { const o = [], h = Math.hypot(p[0] - q[0], p[1] - q[1]), tx = (p[0] - q[0]) / h, tz = (p[1] - q[1]) / h; for (let j = 1; j < 8; j++) { const a = -Math.PI / 2 + Math.PI * j / 8; o.push([p[0] + (tx * Math.cos(a) - tz * Math.sin(a)) * e, p[1] + (tz * Math.cos(a) + tx * Math.sin(a)) * e]); } return o; };
  return [...sag, ...uc(om[n - 1], om[n - 2], en(1)), ...sol.reverse(), ...uc(om[0], om[1], en(0))];
}
const kutupsal = (f, n = 180) => Array.from({ length: n }, (_, i) => { const a = i / n * PI2, r = f(a); return [Math.cos(a) * r, Math.sin(a) * r]; });

/* ---------- biçimler: (R, ayar) -> kapalı kaba çizgi ---------- */
const ar = (R, a, b) => a + (b - a) * R(), yon = R => R() < .5 ? -1 : 1;
const BICIM = {
  // Çokgen gövdeli hızlı pistler: uzun ana düzlük, karşı tarafta şikan ya da kırıklar
  uzunduz(R) {
    const L = 640, d = ar(R, 170, 290), b = ar(R, 30, 70), x1 = ar(R, .22, .36) * L, x2 = ar(R, .52, .72) * L, g = ar(R, 60, 110);
    const K = [[0, 0, ar(R, 45, 80)], [L, 0, ar(R, 35, 60)], [L + ar(R, -10, 60), d * ar(R, .5, .8), ar(R, 40, 90)], [L - ar(R, 90, 160), d + b, ar(R, 35, 70)]];
    if (R() < .5) K.push([x2 + g / 2, d - b, 40], [x2 - g / 2, d + b * .7, 40], [x1, d * ar(R, .55, .75), ar(R, 60, 120)]);
    else K.push([x2, d * .45, ar(R, 32, 45)], [x1 + 40, d * .5, ar(R, 32, 45)], [x1, d + b, ar(R, 35, 50)]);
    K.push([-ar(R, 20, 90), d * ar(R, .6, 1), ar(R, 45, 75)]); return yuvarla(K);
  },
  oval(R) { // hızlı oval; iki ucu farklı, bir yanında dalga
    const a = 330, b = ar(R, 120, 175), k = ar(R, 2.4, 3.4), e = ar(R, -.3, .3), q = ar(R, .9, 2.2), g = ar(R, 38, 62) * yon(R), s = ar(R, .12, .2);
    return kutupsal(t => { const c = Math.abs(Math.cos(t)), v = Math.abs(Math.sin(t)); return 1 / ((c / a) ** k + (v / b) ** k) ** (1 / k); }).map(([x, z]) => { const u = z > 0 ? z / b : 0; return [x, z * (1 + e * x / a) + u * g * Math.sin(x * s * .1 * q + e * 9)]; });
  },
  damla(R) { // bir ucu sivri, öbür ucu geniş; geniş uçta iç kıvrım
    const a = ar(R, 300, 360), b = ar(R, 150, 210), ic = ar(R, 45, 95), y = ar(R, -40, 40);
    return yuvarla([[-a, y, 34], [-a * .1, -b * ar(R, .5, .8), ar(R, 120, 220)], [a * .75, -b, ar(R, 60, 90)], [a, -b * .1, 45], [a - ic * 1.6, b * .12, 34], [a * .95, b * .5, 38], [a * .6, b * ar(R, .95, 1.2), 60], [a * ar(R, .1, .2), b * .55, 60], [-a * .25, b * ar(R, .8, 1), 80]]);
  },
  ucgen(R) {
    const K = [], q = ar(R, 0, PI2); for (let i = 0; i < 3; i++) { const a = q + i * PI2 / 3 + ar(R, -.28, .28), r = ar(R, 260, 370); K.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const o = []; const kir = Math.floor(R() * 3);
    K.forEach((p, i) => { const s = K[(i + 1) % 3], dx = s[0] - p[0], dz = s[1] - p[1], h = Math.hypot(dx, dz), nx = -dz / h, nz = dx / h; o.push([p[0], p[1], ar(R, 30, 60)]);
      const it = (t, d, r) => o.push([p[0] + dx * t + nx * d, p[1] + dz * t + nz * d, r]);
      if (i === kir) { const d = ar(R, 85, 130); it(.3, 12, 40); it(.42, d, 34); it(.62, d * ar(R, .7, 1), 34); it(.74, 0, 40); } else if (i === (kir + 1) % 3) { const d = ar(R, 30, 55); it(.4, d, 50); it(.62, -d * .7, 50); } });
    return yuvarla(o);
  },
  // Kıyı yolu: altta uzun düzlük, arkada kıvrımlı dönüş
  sahil(R) {
    const L = ar(R, 560, 680), K = [[0, 0, ar(R, 40, 70)], [L, 0, ar(R, 35, 60)]], m = 2 + Math.floor(R() * 3), ust = ar(R, 170, 290), alt = ar(R, 75, 110); let c = R() < .5;
    K.push([L + ar(R, 0, 50), ar(R, 100, 150), 45]);
    for (let i = 0; i < m * 2; i++) { const x = L * (1 - (i + .8) / (m * 2 + .6)), oy = 70 / m; K.push([x + ar(R, -oy, oy), (c ? ust * ar(R, .8, 1.25) : alt * ar(R, .9, 1.3)), ar(R, 30, 52)]); if (R() < .82) c = !c; }
    K.push([-ar(R, 10, 60), ar(R, 100, 170), 45]); return yuvarla(K);
  },
  // Şehir: ızgara üstünde rastgele büyüyen yapı adasının çevresi, bir iki köşesi pahlı
  sehir(R, A) { return adaCevresi(R, A.goz || 7, 4, 4, false); },
  sehirsahil(R) { return adaCevresi(R, 7, 5, 3, true); },
  kale(R) { // sur gibi: köşeli gövde, dışa taşan burçlar ve içe kırılan kenarlar
    const n = 5 + Math.floor(R() * 2), q = ar(R, 0, PI2), o = [], P = []; for (let i = 0; i < n; i++) { const a = q + (i + ar(R, -.2, .2)) * PI2 / n, r = ar(R, 225, 340); P.push([Math.cos(a) * r * 1.15, Math.sin(a) * r * .9]); }
    const say = Math.floor(R() * n); P.forEach((p, i) => { const s = P[(i + 1) % n], dx = s[0] - p[0], dz = s[1] - p[1]; o.push([p[0], p[1], ar(R, 30, 44)]); if (i === say || i === (say + 2) % n) { const h = Math.hypot(dx, dz), d = ar(R, 70, 120), nx = -dz / h, nz = dx / h; for (const [t, e] of [[.3, 0], [.32, 1], [.68, 1], [.7, 0]]) o.push([p[0] + dx * t + nx * d * e, p[1] + dz * t + nz * d * e, 32]); } });
    return yuvarla(o);
  },
  basamak(R) { // teraslar: merdiven gibi inip çıkan kademeler
    const n = 3 + Math.floor(R() * 2), K = [], ex = ar(R, 120, 165), ez = ar(R, 85, 120), kal = ar(R, 85, 130); for (let i = 0; i < n; i++) { K.push([i * ex + ar(R, -15, 15), i * ez, 34], [(i + 1) * ex + ar(R, -15, 15), i * ez, 34]); }
    K.push([n * ex + kal * .6, n * ez * .9, 45], [n * ex - ar(R, 10, 60), n * ez + kal * .8, 45]);
    K.push([ex * ar(R, 1, 1.6), n * ez + kal * ar(R, .1, .7), 80], [ex * ar(R, .2, .6), ez * n * ar(R, .55, .8), ar(R, 60, 110)], [-kal, ez * ar(R, .8, 1.3), 55], [-kal * ar(R, .9, 1.3), 0, 45]); return yuvarla(K);
  },
  // Saç tokaları: dağa zikzakla tırmanıp yandan uzun yolla inen pist
  tarak(R, A) {
    const n = (A.sira || 4) | 0, ara = ar(R, 62, 72), K = []; let z = 0; const en = i => ar(R, .75, 1.1) * (n > 4 ? 175 : 235);
    K.push([-60, -ara, 40]); const egik = ar(R, -.25, .25);
    for (let i = 0; i < n; i++) { const sag = i % 2 === 0, e = en(i), x0 = sag ? 0 : e, x1 = sag ? e : 0, y = i * ara; K.push([x0 + y * egik, y - 4, 30], [x1 + y * egik, y + 4 + egik * x1 * .2, 30]); z = y; }
    const son = n % 2 === 0; // son sıra soldaysa üstten dolan
    if (son) K.push([0 + (z + ara) * egik, z + ara, 30], [270, z + ara * 1.25, 60], [350, z * .6, 80], [300, z * ar(R, .1, .4), 60], [350, -ara * ar(R, 1.2, 1.7), 60], [160, -ara * ar(R, 1.1, 2), 90]);
    else K.push([260 + z * egik, z + ara * ar(R, .8, 1.3), 40], [330 + z * egik * .5, z * .55, 90], [ar(R, 270, 330), z * .2, 60], [350, -ara * ar(R, 1.2, 1.7), 60], [160, -ara * ar(R, 1.2, 2), 90]);
    return yuvarla(K);
  },
  // Omurga kılıfları
  serit(R, A) {
    const N = 90, om = [], b = A.bic, t0 = ar(R, .8, 1.2), f = ar(R, 0, PI2);
    if (b === 'z' || b === 'l') { const K = b === 'z' ? [[-330, -150], [90 * t0, -170], [-90 * t0, 170], [330, 150]] : [[-300, 230], [-270, -160], [40, -190 * t0], [330, -120]]; // kırık çizgi, sonradan yumuşar
      const u = [0]; K.slice(1).forEach((p, i) => u.push(u[i] + Math.hypot(p[0] - K[i][0], p[1] - K[i][1]))); for (let i = 0; i < N; i++) { const s = u[3] * i / (N - 1); let j = 0; while (j < 2 && u[j + 1] < s) j++; const q = (s - u[j]) / (u[j + 1] - u[j]); om.push([K[j][0] + (K[j + 1][0] - K[j][0]) * q, K[j][1] + (K[j + 1][1] - K[j][1]) * q]); }
      for (let g = 0; g < 60; g++) for (let i = 1; i < N - 1; i++) for (const k of [0, 1]) om[i][k] = (om[i - 1][k] + 2 * om[i][k] + om[i + 1][k]) / 4; }
    else for (let i = 0; i < N; i++) { const u = i / (N - 1) * 2 - 1;
      if (b === 's') om.push([u * 330, Math.sin(u * 3.1 * t0) * 135]); else if (b === 'yilan') om.push([u * 350, Math.sin(u * 5.6 * t0 + f) * 100]); else om.push([Math.sin(u * 1.15 * t0) * 340, -Math.cos(u * 1.15 * t0) * 260]); }
    const e0 = ar(R, 40, 60), e1 = ar(R, 14, 34), k = 1 + Math.floor(R() * 2); return kilif(om, t => e0 + e1 * Math.sin(t * Math.PI * k * 2 + f) ** 2);
  },
  atnali(R, A) { const acik = A.acik ? 1.15 : .85, d = PI2 - acik, N = 100, r = ar(R, 205, 240), f = ar(R, 0, 6), q = ar(R, .05, .14); const om = Array.from({ length: N }, (_, i) => { const a = acik / 2 + d * i / (N - 1), s = r * (1 + q * Math.sin(3 * a + f)); return [Math.cos(a) * s * 1.15, Math.sin(a) * s]; }); const e = ar(R, 38, 46), g = ar(R, 14, 40); return kilif(om, t => e + g * Math.sin(t * Math.PI * 2 + f) ** 2); },
  kanca(R) { const N = 90, t0 = ar(R, 3.6, 4.6), f = ar(R, 0, 6), om = Array.from({ length: N }, (_, i) => { const u = i / (N - 1); if (u < .45) return [-(.45 - u) * 950, -190 + 25 * Math.sin(u * 14 + f)]; const a = -Math.PI / 2 + (u - .45) / .55 * t0, r = 190 - (u - .45) * 90; return [Math.cos(a) * r, Math.sin(a) * r]; }); const e = ar(R, 38, 46), g = ar(R, 20, 42); return kilif(om, t => e + g * (1 - t) * Math.sin(t * 9 + f) ** 2); },
  sekiz(R) { // sekizden bozma: beli ince iki göbek, kesişmez
    const a = ar(R, .5, .9), b = ar(R, .8, 1.15), c = ar(R, -.5, .5), f = ar(R, 0, 6), N = 90, om = Array.from({ length: N }, (_, i) => { const u = i / (N - 1) * 2 - 1; return [u * 230, c * 110 * Math.sin(u * 2.6)]; });
    return kilif(om, t => { const u = t * 2 - 1; return 32 + 115 * (u < 0 ? a : b) * Math.abs(u) ** 1.3 * (1 + .18 * Math.sin(9 * t + f)); }); },
  fasulye(R) { const f = ar(R, -.3, .3), d = ar(R, .5, .72), q = ar(R, .06, .13), k = 3 + Math.floor(R() * 3), h = ar(R, 0, 6); return kutupsal(a => 250 * (1 - d * Math.exp(-(((a - Math.PI / 2 - f) / .42) ** 2)) + q * Math.sin(k * a + h))).map(([x, z]) => [x * 1.3, z * .9]); },
  yonca(R, A) { const n = A.lob, f = ar(R, 0, 6), d = n === 2 ? .5 : ar(R, .4, .52), g = Array.from({ length: n }, () => ar(R, .72, 1.15)); return kutupsal(a => { const u = mod(a, PI2) / PI2 * n, i = Math.floor(u), c = Math.cos((u - i - .5) * PI2), s = g[i % n]; return 230 * (1 - d + d * s * (1 + c) + .05 * Math.sin(5 * a + f)); }).map(([x, z]) => [x * 1.1, z]); },
  yildiz(R, A) { // yıldız köşeleri düz kenarlarla birleşir: sert fren, uzun hızlanma
    const n = A.lob, q = ar(R, 0, PI2), K = []; for (let i = 0; i < n; i++) { const a = q + (i + ar(R, -.12, .12)) * PI2 / n, b = q + (i + .5 + ar(R, -.12, .12)) * PI2 / n, r = ar(R, 270, 370), s = ar(R, .36, .58) * 300; K.push([Math.cos(a - .17) * r, Math.sin(a - .17) * r, 30], [Math.cos(a + .17) * r * ar(R, .88, 1), Math.sin(a + .17) * r, 34], [Math.cos(b) * s, Math.sin(b) * s, ar(R, 34, 70)]); }
    return yuvarla(K); },
  yilanli(R) { // bir yanı akıcı S'ler, öbür yanı daha sakin; dağ ve orman yolu
    const n = 2 + Math.floor(R() * 2), f = ar(R, 0, 6), g = ar(R, 62, 88), b = ar(R, 150, 190), k = ar(R, .7, 1.4), a = 330; const o = []; for (let i = 0; i <= 60; i++) { const u = i / 60; o.push([a * (1 - 2 * u), b + g * Math.sin(u * PI2 * n + f) * Math.min(1, 4 * u, 4 * (1 - u))]); }
    for (let i = 1; i < 12; i++) { const t = Math.PI * i / 12; o.push([-a - Math.sin(t) * 70, Math.cos(t) * b]); } for (let i = 0; i <= 60; i++) { const u = i / 60; o.push([-a + 2 * a * u, -b + g * .75 * Math.sin(u * PI2 * k + f * 2) * Math.min(1, 4 * u, 4 * (1 - u))]); } for (let i = 1; i < 12; i++) { const t = Math.PI * i / 12; o.push([a + Math.sin(t) * 70, -Math.cos(t) * b]); }
    return o; },
};
function adaCevresi(R, hedef, W, H, taban) {
  const D = new Set(), an = (x, z) => x + ',' + z, var_ = (x, z) => D.has(an(x, z));
  if (taban) for (let x = 0; x < W; x++) D.add(an(x, 0)); else D.add(an(1, 1));
  const uygun = (x, z) => { // delik ve çapraz temas oluşturmayan hücre
    const h = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([a, b]) => var_(x + a, z + b) ? 1 : 0); let g = 0; for (let i = 0; i < 8; i++) if (!h[i] && h[(i + 1) % 8]) g++; return g === 1 && (h[0] || h[2] || h[4] || h[6]); };
  for (let q = 0; q < 400 && D.size < hedef + (taban ? 1 : 0); q++) { const x = Math.floor(R() * W), z = Math.floor(R() * H); if (!var_(x, z) && uygun(x, z)) { const k = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([a, b]) => var_(x + a, z + b)).length; if (k === 1 || R() < .25) D.add(an(x, z)); } }
  const X = [0], Z = [0]; for (let i = 0; i < W; i++) X.push(X[i] + ar(R, 85, 165)); for (let i = 0; i < H; i++) Z.push(Z[i] + ar(R, 85, 150));
  const kenar = {}; for (const h of D) { const [x, z] = h.split(',').map(Number); for (const [a, b, c, d, nx, nz] of [[x, z, x + 1, z, 0, -1], [x + 1, z, x + 1, z + 1, 1, 0], [x + 1, z + 1, x, z + 1, 0, 1], [x, z + 1, x, z, -1, 0]]) if (!var_(x + nx, z + nz)) kenar[an(a, b)] = [c, d]; }
  let p = Object.keys(kenar)[0].split(',').map(Number); const ilk = an(...p), Q = []; do { Q.push(p); p = kenar[an(...p)]; } while (p && an(...p) !== ilk && Q.length < 99);
  const S = Q.filter((b, i) => { const a = Q[mod(i - 1, Q.length)], c = Q[(i + 1) % Q.length]; return !((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])); });
  const K = [], pah = S.length > 6 ? Math.floor(R() * S.length) : -1;
  S.forEach((b, i) => { const x = X[b[0]], z = Z[b[1]]; if ((i === pah || i === (pah + 3) % S.length) && !(taban && b[1] === 0)) { const a = S[mod(i - 1, S.length)], c = S[(i + 1) % S.length], g = q => { const dx = X[q[0]] - x, dz = Z[q[1]] - z; return [x + dx * .45, z + dz * .45, 60]; }; K.push(g(a), g(c)); } else K.push([x, z, ar(R, 28, 42)]); });
  return yuvarla(K);
}

// Rastgele bir yönden biçimi doğruyla keser: dışbükey yay uzun bir düzlüğe (kıyı yoluna) dönüşür
function duzle(p, R, uz) {
  p = esitle(p, 6); const n = p.length, a = ar(R, 0, PI2), c = Math.cos(a), s = Math.sin(a), h = p.map(([x, z]) => x * c + z * s), t = p.map(([x, z]) => z * c - x * s), en = h.indexOf(Math.min(...h));
  let i = 0, j = 0; while (i + j < n / 2) { const o = h[mod(en - i - 1, n)] < h[(en + j + 1) % n]; if (o) i++; else j++; if (Math.abs(t[mod(en - i, n)] - t[(en + j) % n]) >= uz) break; }
  const p0 = p[mod(en - i, n)], p1 = p[(en + j) % n], m = i + j; for (let q = 0; q <= m; q++) p[mod(en - i + q, n)] = [p0[0] + (p1[0] - p0[0]) * q / m, p0[1] + (p1[1] - p0[1]) * q / m]; return p;
}

/* ---------- onarım: kısa adımlı esnek çizgi ---------- */
function onar(p, L, w) {
  p = esitle(olcekle(p, L), 9); const Rh = w + 14.5, ay = 2 * w + 31, ay2 = ay * ay;
  for (let g = 0; g < 260; g++) {
    if (g % 20 === 19) p = esitle(p, 9); const n = p.length, it = p.map(() => [0, 0]); let sorun = 0; const pen = Math.ceil(95 / 9);
    for (let i = 0; i < n; i++) {
      const a = p[mod(i - 2, n)], b = p[i], c = p[(i + 2) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], al = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)), h = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2;
      if (al * Rh > h) { sorun++; const e = .5; for (const k of [0, 1]) { const m = ((a[k] + c[k]) / 2 - b[k]) * e; it[i][k] += m; it[mod(i - 1, n)][k] += m * .3; it[(i + 1) % n][k] += m * .3; it[mod(i - 3, n)][k] -= m * .4; it[(i + 3) % n][k] -= m * .4; } }
    }
    for (let i = 0; i < n; i++) for (let j = i + pen; j < n; j++) { if (n - j + i < pen) break; const dx = p[j][0] - p[i][0], dz = p[j][1] - p[i][1], q = dx * dx + dz * dz; if (q < ay2 && q > 0) { sorun++; const h = Math.sqrt(q), f = (ay - h) / h * .28; it[i][0] -= dx * f; it[i][1] -= dz * f; it[j][0] += dx * f; it[j][1] += dz * f; } }
    if (!sorun) break;
    // itmeyi komşulara yayarak uygula: çizgi kırışmasın
    for (let t = 0; t < 3; t++) for (let i = 0; i < n; i++) for (const k of [0, 1]) it[i][k] = (it[mod(i - 1, n)][k] + 2 * it[i][k] + it[(i + 1) % n][k]) / 4;
    p = p.map((q, i) => [q[0] + kis(it[i][0], -5, 5), q[1] + kis(it[i][1], -5, 5)]);
  }
  for (let g = 0; g < 2; g++) p = p.map((b, i) => { const a = p[mod(i - 1, p.length)], c = p[(i + 1) % p.length]; return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]; });
  return p;
}

/* ---------- başlangıç yeri, yön, yükseklik ---------- */
function yerlestir(p, R, kiyi) {
  p = esitle(p, 6); if (R() < .5) p = p.slice().reverse(); const n = p.length;
  const eg = p.map((b, i) => { const a = p[mod(i - 3, n)], c = p[(i + 3) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1]; return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) / 18; });
  const D = []; for (let i = 0; i < n; i++) if (eg[i] < .0022 && eg[mod(i - 1, n)] >= .0022) { let m = 0; while (m < n && eg[(i + m) % n] < .0022) m++; D.push([i, m]); }
  let en = null;
  for (const [i, m] of D) { const uz = m * 6; if (uz < 158) continue; const s = (i + Math.round(kis(m * .42, 13, m - 13))) % n, b = p[s], c = p[(s + 4) % n], a = p[mod(s - 4, n)], h = Math.hypot(c[0] - a[0], c[1] - a[1]), tx = (c[0] - a[0]) / h, tz = (c[1] - a[1]) / h;
    const q = p.map((_, k) => { const g = p[(s + k) % n], x = g[0] - b[0], z = g[1] - b[1]; return [x * tx + z * tz, -x * tz + z * tx]; }); const ez = Math.min(...q.map(t => t[1])), uzz = Math.max(...q.map(t => t[1])), dis = Math.min(-ez, uzz);
    const puan = Math.min(uz, 320) - (kiyi ? 9 : 1.2) * dis; if (!en || puan > en.puan) en = { puan, q, dis, ayna: -ez > uzz }; }
  if (!en || (kiyi && en.dis > 26)) return null;
  // Kıyı pistlerinde deniz başlangıç düzlüğünün solunda (-z) kalır
  return kiyi && en.ayna ? en.q.map(t => [t[0], -t[1]]) : en.q;
}
function yukselt(p, R, dik, dere) {
  const n = p.length, a = ar(R, 0, PI2), D = [[Math.cos(a) / 700, Math.sin(a) / 700, 0, 1]]; for (let i = 0; i < 4; i++) { const t = ar(R, 0, PI2), l = ar(R, 240, 560); D.push([Math.cos(t) / l, Math.sin(t) / l, ar(R, 0, PI2), ar(R, .12, .3) * l / 400]); }
  let y = p.map(([x, z]) => D.reduce((t, [fx, fz, f, g], i) => t + g * (i ? Math.sin((x * fx + z * fz) * PI2 + f) : (x * fx + z * fz) * 2.2), 0));
  const L = cevre(p), ds = L / n; for (let g = 0; g < 14; g++) y = y.map((v, i) => (y[mod(i - 1, n)] + 2 * v + y[(i + 1) % n]) / 4);
  const e = Math.max(...y.map((v, i) => Math.abs(y[(i + 4) % n] - v) / (4 * ds))), dv = dere ? ar(R, 2.4, 3) : 0, k = Math.max(.012, dik - dv * .0115) / e; let en = Math.min(...y); y = y.map(v => (v - en) * k + 3);
  if (dere) { const c = Math.round(n * dere), y0 = y[c]; for (let i = 0; i < n; i++) { let u = Math.abs(i - c); u = Math.min(u, n - u) * ds; const s = Math.exp(-((u / 95) ** 2)); y[i] = y[i] * (1 - s) + (y0 + .012 * u) * s - dv * Math.exp(-((u / 42) ** 2)); } en = Math.min(...y); y = y.map(v => v - en + 3); }
  return y;
}
function noktala(p, y) { // yaklaşık 31 m aralık; ilk nokta tam başlangıçta
  const n = p.length, o = [], ds = cevre(p) / n, adet = Math.round(n * ds / 31); for (let i = 0; i < adet; i++) { const s = i * n / adet, j = Math.floor(s), f = s - j, a = p[j], b = p[(j + 1) % n], ya = y[j], yb = y[(j + 1) % n]; o.push([Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round((ya + (yb - ya) * f) * 10) / 10]); }
  o[0][0] = o[0][1] = 0; return o;
}

const DUZSUZ = { serit: 1, atnali: 1, kanca: 1, sekiz: 1, fasulye: 1, yonca: 1, yilanli: 1, oval: 1 }; // kendiliğinden düzlüğü olmayan biçimler

/* ---------- arama ---------- */
function uret(il, sozluk, ayrinti) {
  const [bicim, L, dik, ek = {}] = TARIF[il.id], R0 = rast(tohumla(il.id) + (ek.tohum || 0) * 7919), sebep = {}, A = []; 
  for (let q = 0; q < 600 && A.length < 40; q++) {
    const R = rast(R0() * 4294967296 | 0), red = s => { sebep[s] = (sebep[s] || 0) + 1; };
    let p = BICIM[bicim](R, ek); const a = ar(R, -.12, .12), e = ar(R, .9, 1.12); p = p.map(([x, z]) => [x * e + z * a, z / e]);
    if (DUZSUZ[bicim] || (il.kiyi && !/sahil/.test(bicim))) p = duzle(olcekle(p, L), R, ar(R, 1, 1.4) * (il.kiyi ? 300 : 225));
    p = onar(p, L * ar(R, .94, 1.05), il.w); p = yerlestir(p, R, il.kiyi); if (!p) { red('başlangıç'); continue; }
    const k = noktala(p, yukselt(p, R, dik, il.dere)), T = pistKur({ ...il, k }), m = olc(T); if (m.hata) { red(m.hata); continue; }
    A.push({ k, m, im: imza(T) });
  }
  if (!A.length) throw new Error(il.id + ' için pist bulunamadı ' + JSON.stringify(sebep));
  // En az benzeyen aday; uzun süre aynı yöne dönen ya da çok az virajlı pist geri düşer
  for (const c of A) { c.ben = Math.max(0, ...Object.values(sozluk).map(s => benzerlik(s, c.im))); c.puan = c.ben + .03 * Math.max(0, 8 - c.m.viraj) + .0004 * Math.max(0, c.m.tekyon - 210); }
  A.sort((a, b) => a.puan - b.puan); if (ayrinti) console.log(il.id.padEnd(14), bicim.padEnd(10), 'aday', A.length, 'L', A[0].m.L.toFixed(0), 'minR', A[0].m.R.toFixed(0), 'ayrık', A[0].m.ayrik.toFixed(0), 'eğim', A[0].m.egim.toFixed(3), 'ped', A[0].m.ped, 'viraj', A[0].m.viraj, 'benzer', A[0].ben.toFixed(3), JSON.stringify(sebep));
  return A[0];
}
if (require.main === module) {
  const V = {}, S = {}; for (const id in SABIT) { V[id] = SABIT[id]; S[id] = imza(pistKur({ ...ILLER.find(i => i.id === id), k: V[id] })); }
  for (const il of ILLER) if (!V[il.id]) { const c = uret(il, S, true); V[il.id] = c.k; S[il.id] = c.im; }
  const s = '// Üretilmiş dosya: elle değiştirmeyin, "node araclar/pist-uret.js" yazar. Kontrol noktaları [x, z, y] metre.\nconst PISTVERI = {\n' + ILLER.map(i => '  ' + i.id + ': ' + JSON.stringify(V[i.id])).join(',\n') + '\n};\nif (typeof module !== \'undefined\') module.exports = { PISTVERI };\n';
  if (!process.argv.includes('--kuru')) fs.writeFileSync(yol.join(__dirname, '..', 'pistveri.js'), s); console.log('pistveri.js', (s.length / 1024).toFixed(0), 'KB');
}
