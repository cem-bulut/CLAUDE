// Pist geometrisi ölçüleri: üretici (pist-uret.js) ile sınama (sinama/iller.js) aynı koşulları kullanır.
const mod = (a, n) => ((a % n) + n) % n;
function olc(T) {
  const { n, w, ds } = T, m = { L: T.L, ped: T.pedler.length }, sinir = 90 / ds; let kmax = 0, ay = 1e12, eg = 0;
  for (let i = 0; i < n; i++) { kmax = Math.max(kmax, Math.abs(T.k[i])); eg = Math.max(eg, Math.abs(T.egim[i])); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.min(j - i, n - j + i) > sinir) { const a = T.x[i] - T.x[j], b = T.z[i] - T.z[j], q = a * a + b * b; if (q < ay) ay = q; }
  m.R = 1 / kmax; m.ayrik = Math.sqrt(ay); m.egim = eg;
  const uc = d => [Math.min(...d), Math.max(...d)], [x0, x1] = uc(T.x), [z0, z1] = uc(T.z), ox = (x0 + x1) / 2, oz = (z0 + z1) / 2;
  m.yaricap = Math.max(...T.x.map((x, i) => Math.hypot(x - ox, T.z[i] - oz)));
  const y = Math.round(60 / ds); m.duz = 0; for (let i = -y; i <= y; i++) m.duz = Math.max(m.duz, Math.abs(T.k[mod(i, n)])); m.sapma = Math.abs(Math.atan2(T.tz[0], T.tx[0]));
  m.kiyi = -z0; m.yer = Math.hypot(T.x[0], T.z[0]);
  // viraj sayısı ve aynı yöne kesintisiz dönülen en uzun yol
  let isaret = 0, uz = 0; m.viraj = 0; m.tekyon = 0; for (let i = 0; i < n; i++) { const k = T.k[i], s = Math.abs(k) > .006 ? Math.sign(k) : 0; if (s && s === isaret) uz += ds; else { if (s) m.viraj++; uz = 0; } isaret = s; m.tekyon = Math.max(m.tekyon, uz); }
  if (T.su) { // dere: kısa olmalı; yanındaki gölet (yolun sağında, bkz. dunya.js) başka bir yola taşmamalı
    m.su = T.su.yari; const i = T.su.i, d = w + 48, x = T.x[i] - T.tz[i] * d, z = T.z[i] + T.tx[i] * d; m.golet = 1e9; for (let j = 0; j < n; j++) m.golet = Math.min(m.golet, Math.hypot(T.x[j] - x, T.z[j] - z)); }
  m.hata = !(m.R > w + 11) ? 'viraj' : !(m.ayrik > 2 * w + 24) ? 'ayrık' : !(eg < .16) ? 'eğim' : m.ped < 2 ? 'şerit' : !(m.duz < .006) ? 'düzlük' : m.sapma > .035 ? 'yön' : m.yer > 1.5 ? 'yer' : m.yaricap > 430 ? 'sınır'
    : m.L < 1300 || m.L > 2600 ? 'uzunluk' : T.def.dere && !(m.su < 34 && m.su > 5) ? 'dere' : T.def.dere && m.golet < w + 38 ? 'gölet' : '';
  return m;
}
// Biçim imzası: 96 noktada yolun yönü (konumdan daha ayırt edici: köşe düzenini yakalar). Benzerlik 1 = aynı biçim (ayna, ters yön ve başka başlangıç da sayılır).
const N = 96;
function imza(T) {
  const x = [], z = []; for (let i = 0; i < N; i++) { const j = Math.floor(i * T.n / N); x.push(T.tx[j]); z.push(T.tz[j]); }
  const o = d => { const t = d.reduce((a, b) => a + b) / N; return d.map(v => v - t); }, X = o(x), Z = o(z), h = Math.sqrt(X.reduce((t, v, i) => t + v * v + Z[i] ** 2, 0)); return { x: X.map(v => v / h), z: Z.map(v => v / h) };
}
function benzerlik(a, b) {
  let en = 0;
  for (const ters of [1, -1]) for (let s = 0; s < N; s++) {
    let xx = 0, zz = 0, xz = 0, zx = 0; for (let i = 0; i < N; i++) { const j = ((ters * i + s) % N + N) % N; xx += a.x[i] * b.x[j]; zz += a.z[i] * b.z[j]; xz += a.x[i] * b.z[j]; zx += a.z[i] * b.x[j]; }
    en = Math.max(en, Math.hypot(xx + zz, xz - zx), Math.hypot(xx - zz, xz + zx));
  }
  return en;
}
module.exports = { olc, imza, benzerlik };
