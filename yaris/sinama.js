// node sinama.js — pist geometrisini ve yarış akışını grafiksiz sınar.
const P = require('./pist.js'), assert = require('assert');
for (const def of P.PISTLER) {
  const T = P.pistKur(def); const kmax = Math.max(...T.k.map(Math.abs));
  let ayrik = 1e9;
  for (let i = 0; i < T.n; i++) for (let j = i + 1; j < T.n; j++) { const a = Math.min(j - i, T.n - j + i) * T.ds; if (a > 90) ayrik = Math.min(ayrik, Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j])); }
  assert(1 / kmax > T.w + 9, 'viraj çok dar'); assert(ayrik > 2 * T.w + 20, 'yollar çok yakın');
  for (const zor of [.9, .97, 1.03]) {
    const A = [0, 1, 2, 3, 4, 5].map(i => P.aracYap(T, 10 + i * 7, i % 2 ? 3.5 : -3.5, { vmax: 62 * (zor - i * .012), beceri: zor, evSerit: (i - 2.5) * 1.1 }));
    let t = 0, carp = 0; const dt = 1 / 90;
    while (A.some(c => !c.bitis) && t < 400) {
      t += dt; for (const c of A) { P.aracAdim(c, P.surucu(c, T, A, dt), dt, T); if (c.carp) carp++; c.carp = 0; assert(isFinite(c.x + c.sp + c.h)); assert(Math.abs(c.d) < T.w + 4.5); if (!c.bitis && c.toplam >= T.L * def.tur) c.bitis = t; }
      P.carpismalar(A, dt);
    }
    assert(A.every(c => c.bitis), 'bitiremeyen araç var');
    console.log(def.id.padEnd(10), 'L', T.L.toFixed(0), 'min R', (1 / kmax).toFixed(0), 'ayrık', ayrik.toFixed(0), 'ped', T.pedler.length, 'zorluk', zor, 'bitiş', A.map(c => c.bitis.toFixed(1)).join(' '), 'temas', carp);
  }
}
{ // gürültü: aralık, tohum, süreklilik, dikişsizlik
  const { gurultuKur } = require('./gurultu.js'), a = gurultuKur(34), b = gurultuKur(34), c = gurultuKur(35); let en = 1, ust = 0, fark = 0;
  for (let i = 0; i < 40000; i++) { const x = i * .137 - 900, y = i * .0713 - 700, f = a.fbm(x, y), s = a.sirt(x, y); en = Math.min(en, f); ust = Math.max(ust, f); assert(s >= 0 && s <= 1); assert.equal(f, b.fbm(x, y)); if (f !== c.fbm(x, y)) fark++; assert(Math.abs(a.perlin(x, y) - a.perlin(x + 1e-5, y)) < 1e-3); }
  assert(en < .3 && ust > .7 && fark > 39000);
  for (let i = 0; i < 600; i++) assert(Math.abs(a.fbm(0, i / 100, 5, 6) - a.fbm(6, i / 100, 5, 6)) < 1e-9, 'dikiş var');
  console.log('gürültü   ', en.toFixed(2), ust.toFixed(2));
}
{ // normal haritası: düz yüzey (128,128,255); sağa yükselen yamaç sola, aşağı yükselen yamaç yukarı bakar
  const { normalVeri, puruzVeri, oyukYaz } = require('./kabartma.js'), n = 8, al = (f, g = 4) => [...normalVeri(Float32Array.from({ length: n * n }, (_, i) => f(i % n, i / n | 0)), n, n, g)].slice((3 * n + 3) * 4, (3 * n + 3) * 4 + 3);
  assert.deepEqual(al(() => .5), [128, 128, 255]); assert(al(x => x / n)[0] < 110); assert(al((x, y) => y / n)[1] > 145);
  assert.deepEqual([...puruzVeri([0, 1, .5, .2], 2, 2)].filter((_, i) => i % 4 === 1), [128, 51, 0, 255]); // satırlar ters, yeşil kanal
  { const N = 32, d = () => ({ width: N, height: N, data: new Uint8Array(N * N * 4).fill(128) }), a = d(), b = d(); a.data[(16 * N + 16) * 4 + 3] = 0; a.data[(5 * N + 5) * 4 + 3] = 255; oyukYaz(a, b); // çukur kararır, tümsek ve düzlük kararmaz
    assert(b.data[(16 * N + 16) * 4] < 120 && b.data[(5 * N + 5) * 4] === 255 && b.data[(25 * N + 25) * 4] >= 254 && b.data[1] === 128); }
  const v = al((x, y) => (x + y) / 16).map(q => q / 127.5 - 1); assert(Math.abs(Math.hypot(...v) - 1) < .02); console.log('normal     birim uzunluk', Math.hypot(...v).toFixed(3));
}
console.log('tamam');
