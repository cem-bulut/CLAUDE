// node sinama/denge.js [ayrinti] — insan benzeri sürücüyle (gecikmeli, kusurlu) yarış, zorluk ve kayma hedeflerinin dengesi
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), assert = require('assert');
const P = require('../pist.js'), { ILLER } = require('../iller.js'), PV = require('../pistveri.js');
const DT = 1 / 60;
// ustalik: 0 acemi, 1 orta, 2 usta
const INSAN = [{ beceri: .74, gecik: .16, sapma: .30, nitro: .45, kay: 0 }, { beceri: .88, gecik: .1, sapma: .16, nitro: .75, kay: .5 }, { beceri: 1, gecik: .06, sapma: .07, nitro: 1, kay: 1 }];
function insan(c, T, A, t, u, tamponla) {
  const g = P.surucu(c, T, A, 0), v = Math.max(0, c.sp), k = q => Math.abs(T.k[P.mod(Math.round((c.s + q) / T.ds), T.n)]);
  let ilk = 0; for (let q = 0; q < v * 1.6; q += 6) ilk = Math.max(ilk, k(q)); c.nitro -= 0; // surucu(dt=0) nitro bağışlamaz
  g.nitro = c.nitro > .12 && ilk < .006 && Math.sin(t * .7) < u.nitro * 2 - 1.02 + 1; g.don = P.kis(g.don + Math.sin(t * 1.7) * u.sapma * .5 + Math.sin(t * .63 + 2) * u.sapma * .5, -1, 1);
  tamponla.push(g); return tamponla.length > u.gecik / DT ? tamponla.shift() : { gaz: true, fren: false, don: 0, drift: false, nitro: false };
}
function yaris(il, zorluk, u, fz) {
  const T = pist(il), A = []; for (let i = 0; i < 6; i++) A.push(i < 5 ? P.aracYap(T, 9 + i * 8, i % 2 ? 3.2 : -3.2, P.rakipAyar(il.zorluk, zorluk, i)) : P.aracYap(T, 49, 3.2, { ...fz, yardim: P.YARDIM[zorluk] }));
  const b = A[5], tm = []; let t = 0; while (!b.bitis && t < 300) { t += DT; for (const c of A) { if (c !== b) P.rakipDenge(c, b.toplam - c.toplam, zorluk); P.aracAdim(c, c === b ? insan(c, T, A, t, u, tm) : P.surucu(c, T, A, DT), DT, T); c.carp = 0; if (!c.bitis && c.toplam >= T.L * T.def.tur) c.bitis = t; } P.carpismalar(A, DT); }
  return A.filter(c => c !== b && c.bitis).length + 1;
}
// Kaymacı: virajda el freniyle döner; oyun.js benimAdim ile aynı puan kuralı
function kayma(il, u, fz) {
  const T = pist(il), c = P.aracYap(T, 5, 0, { ...fz, yardim: .55 }); let t = 0, an = 0, bos = 0, su = 0, top = 0;
  while (t < 75) { t += DT; const g = P.surucu(c, T, [c], 0), v = Math.max(0, c.sp), k = T.k[P.mod(Math.round((c.s + 6 + v * .35) / T.ds), T.n)], kk = Math.abs(k), er = P.sar(Math.atan2(c.tx, c.tz) - c.h);
    g.nitro = kk < .005 && c.nitro > .2; const esik = u.kay >= 1 ? .006 : .011; if (kk > esik || c.drift && Math.abs(c.kayma) > .1 && kk > esik * .5) { g.drift = true; g.gaz = true; g.fren = g.fren && v > 45; }
    if (c.drift) { const ic = -c.drift * Math.sign(1); const hedef = P.kis(-c.d * .05, -.3, .3); g.don = P.kis(-(er + hedef) * 2.4 + 0 * ic, -1, 1); }
    c.carp = 0; P.aracAdim(c, g, DT, T); const ac = Math.abs(c.kayma);
    if (ac > .14 && v > 14 && !c.disari) { an += Math.min(ac, .8) * v * DT * 9; bos = 0; su += DT; } else if (an) { bos += DT; if (bos > .9) { top += an * Math.min(5, 1 + Math.floor(su / 1.6)); an = su = 0; } }
    if (c.carp > 3) an = su = 0; }
  return Math.round(top + an * Math.min(5, 1 + Math.floor(su / 1.6)));
}
const _p = {}; function pist(il) { if (_p[il.id]) return _p[il.id]; const T = P.pistKur(PISTAL(il)); T.tutus = il.hava === 'yagmur' ? .9 : il.hava === 'kar' ? .88 : 1; return _p[il.id] = T; }
const PISTAL = il => ({ id: il.id, ad: il.ad, k: PV.PISTVERI[il.id], w: il.w, tur: il.tur, dere: il.dere });
module.exports = { yaris, kayma, pist, INSAN };
if (!isMainThread) { const G = require('../garaj.js'), { is } = workerData, o = []; for (const [i, tur, zor, us, arac, sv] of is) { const il = ILLER[i], f = G.fizik(arac, sv), fz = { vmax: f.vmax, ivme: f.ivme, tutus: f.tutus, nitroK: f.nitro }; o.push([i, tur, zor, us, tur === 'y' ? yaris(il, zor, INSAN[us], fz) : kayma(il, INSAN[us], fz)]); } parentPort.postMessage(o); }
else if (require.main === module) {
  const G = require('../garaj.js').ARACLAR, tam = q => ({ motor: q, lastik: q, nitro: q }), is = [];
  // ilerleyen oyuncu: il zorluğu arttıkça daha iyi araç
  const arac = z => [[G[0].id, tam(0)], [G[1].id, tam(1)], [G[3].id, tam(2)], [G[5].id, tam(3)], [G[7].id, tam(4)]][z - 1];
  ILLER.forEach((il, i) => { const [a, s] = arac(il.zorluk); for (const zor of [0, 1, 2]) for (const us of [0, 1, 2]) if ((i + us + zor) % 3 === 0) is.push([i, 'y', zor, us, a, s]); for (const us of [1, 2]) if ((i + us) % 4 === 0) is.push([i, 'k', 1, us, a, s]); });
  const N = 4, son = []; let kal = N; for (let w = 0; w < N; w++) new Worker(__filename, { workerData: { is: is.filter((_, q) => q % N === w) } }).on('error', e => { throw e; }).on('message', o => { son.push(...o); if (!--kal) rapor(); });
  function rapor() {
    const T = {}; for (const r of son.filter(r => r[1] === 'y')) { const k = r[2] + ' ' + r[3]; (T[k] = T[k] || []).push([ILLER[r[0]].zorluk, r[4]]); }
    const oz = {}; for (const k of Object.keys(T).sort()) { const L = T[k].map(q => q[1]), ort = L.reduce((a, b) => a + b) / L.length; oz[k] = ort; console.log('zorluk', k[0], ['acemi', 'orta ', 'usta '][k[2]], 'ort sıra', ort.toFixed(2), 'birinci %' + Math.round(100 * L.filter(x => x === 1).length / L.length), 'ilk üç %' + Math.round(100 * L.filter(x => x <= 3).length / L.length), ' il zorluğuna göre', [1, 2, 3, 4, 5].map(z => { const q = T[k].filter(x => x[0] === z); return q.length ? (q.reduce((a, b) => a + b[1], 0) / q.length).toFixed(1) : '-'; }).join(' ')); }
    for (const us of [1, 2]) { const L = son.filter(r => r[1] === 'k' && r[3] === us).map(r => [r[4], ILLER[r[0]].id, viraj(ILLER[r[0]])]).sort((a, b) => a[0] - b[0]); console.log('kayma', us, L.map(q => q[1] + ' ' + q[0] + '/v' + q[2].toFixed(2)).join('  ')); }
    if (process.argv[2] === 'ayrinti') return;
    assert(oz['0 0'] < 3.2, 'kolay, acemi için zor'); assert(oz['1 1'] > 1.2 && oz['1 1'] < 3.5, 'orta dengesi bozuk'); assert(oz['2 2'] < 3.5, 'zor, usta için imkânsız'); assert(oz['2 0'] > 4, 'zor, acemi için kolay'); console.log('tamam');
  }
}
function viraj(il) { const T = pist(il); let k = 0; for (let q = 0; q < T.n; q++) k += Math.abs(T.k[q]) > .008; return k / T.n; }
