// node sinama/iller.js : il kayıtları, 81 pistin geometrisi, özgünlüğü ve yapay zekâ yarışları.
const assert = require('assert'), yol = require('path'), { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const P = require('../pist.js'), { ILLER, BOLGELER } = require('../iller.js'), { PISTVERI } = require('../pistveri.js'), { olc, imza, benzerlik } = require('../araclar/pist-olc.js');
const kur = il => P.pistKur({ ...il, k: PISTVERI[il.id] });

// 6 yapay zekâ aracı; döner: bitiş süreleri, en uzun takılma (sn), en kötü yoldan taşma
function yaris(il, zor) {
  const T = kur(il), dt = 1 / 60, A = [0, 1, 2, 3, 4, 5].map(i => P.aracYap(T, 10 + i * 7, i % 2 ? 3.5 : -3.5, { vmax: 62 * (zor - i * .012), beceri: zor, evSerit: (i - 2.5) * 1.1, dur: 0 }));
  let t = 0, takil = 0, disari = 0;
  while (A.some(c => !c.bitis) && t < 300) {
    t += dt; for (const c of A) { P.aracAdim(c, P.surucu(c, T, A, dt), dt, T); c.carp = 0; assert(isFinite(c.x + c.z + c.sp + c.h), il.id + ': sayı bozuldu');
      c.dur = t > 4 && c.sp < 8 ? c.dur + dt : 0; takil = Math.max(takil, c.dur); if (c.disari) disari += dt; if (!c.bitis && c.toplam >= T.L * il.tur) c.bitis = t; }
    P.carpismalar(A, dt);
  }
  return { id: il.id, zor, bitis: A.map(c => c.bitis), takil, disari: disari / t / 6 };
}

if (!isMainThread) parentPort.postMessage(workerData.map(([plaka, zor]) => yaris(ILLER[plaka - 1], zor)));
else (async () => {
  const bas = Date.now(), hata = [], bak = (k, y) => { if (!k) hata.push(y); };
  { // kayıtlar
    const biyom = 'kapadokya bozkir yayla orman ege akdeniz sehir kar mezopotamya kanyon gol ova'.split(' '), vakit = 'safak gunduz aksam gece'.split(' '), hava = 'acik bulutlu sis yagmur kar'.split(' ');
    const alan = 'plaka id ad bolge biyom vakit hava alt bilgi simge kiyi zorluk w tur'.split(' '), aralik = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
    bak(ILLER.length === 81, 'il sayısı 81 değil'); for (const k of ['plaka', 'id', 'ad', 'simge', 'alt', 'bilgi']) bak(new Set(ILLER.map(i => i[k])).size === 81, k + ' eşsiz değil');
    bak(BOLGELER.length === 7 && BOLGELER.every((b, i) => b.sira === i + 1 && b.ad && b.tanim && Number.isInteger(b.renk)), 'bölgeler');
    ILLER.forEach((i, q) => {
      const h = y => bak(false, i.id + ': ' + y); for (const k of alan) if (!(k in i)) h(k + ' eksik'); for (const k in i) if (!alan.includes(k) && k !== 'dere') h('bilinmeyen alan ' + k);
      if (i.plaka !== q + 1) h('plaka sırası'); if (!/^[a-z]+$/.test(i.id)) h('id'); if (!BOLGELER.some(b => b.id === i.bolge)) h('bölge'); if (!biyom.includes(i.biyom)) h('biyom'); if (!vakit.includes(i.vakit)) h('vakit'); if (!hava.includes(i.hava)) h('hava');
      if (!aralik(i.alt.length, 8, 34)) h('alt uzunluğu ' + i.alt.length); if (!aralik(i.bilgi.length, 30, 110)) h('bilgi uzunluğu ' + i.bilgi.length); if (/[\u2013\u2014]/.test(i.alt + i.bilgi + i.simge)) h('uzun tire');
      if (typeof i.kiyi !== 'boolean') h('kiyi'); if (!Number.isInteger(i.zorluk) || !aralik(i.zorluk, 1, 5)) h('zorluk'); if (!aralik(i.w, 7.5, 10.5)) h('w'); if (!Number.isInteger(i.tur) || !aralik(i.tur, 2, 4)) h('tur'); if ('dere' in i && !aralik(i.dere, 0, 1)) h('dere');
    });
    const say = {}; ILLER.forEach(i => { say[i.bolge] = (say[i.bolge] || 0) + 1; }); assert.deepStrictEqual(say, { akdeniz: 8, guneydogu: 9, ege: 8, doguanadolu: 14, karadeniz: 18, icanadolu: 13, marmara: 11 });
    bak(Object.keys(PISTVERI).length === 81 && ILLER.every(i => PISTVERI[i.id]), 'pistveri ile iller uyuşmuyor');
    console.log('kayıtlar   81 il, 7 bölge');
  }
  { // geometri ve özgünlük
    const M = ILLER.map(i => { const T = kur(i), m = olc(T); bak(!m.hata, i.id + ': geometri ' + m.hata); if (i.kiyi && i.id !== 'istanbul') bak(m.kiyi < 30, i.id + ': kıyı yönünde (-z) yol var ' + m.kiyi.toFixed(0)); return { id: i.id, m, im: imza(T) }; });
    const uc = (k, b = 0) => { const s = M.slice().sort((x, y) => x.m[k] - y.m[k]), e = v => v.id + ' ' + v.m[k].toFixed(b); return e(s[0]) + ' .. ' + e(s[80]); };
    for (const [k, b] of [['L', 0], ['R', 1], ['ayrik', 1], ['egim', 3], ['ped', 0], ['viraj', 0], ['yaricap', 0]]) console.log(('  ' + k).padEnd(11) + uc(k, b));
    const B = []; for (let i = 0; i < 81; i++) for (let j = i + 1; j < 81; j++) B.push([benzerlik(M[i].im, M[j].im), M[i].id, M[j].id]);
    B.sort((a, b) => b[0] - a[0]); console.log('en benzer  ' + B.slice(0, 5).map(b => b[1] + '/' + b[2] + ' ' + b[0].toFixed(3)).join(', ')); bak(B[0][0] < .97, 'birbirine çok benzeyen pistler: ' + B[0]);
  }
  { // yarışlar: her il orta zorlukta, ayrıca dönüşümlü olarak kolay ya da zor
    const is = ILLER.flatMap(i => [[i.plaka, .97], [i.plaka, i.plaka % 2 ? .9 : 1.03]]), pay = [0, 1, 2].map(q => is.filter((_, i) => i % 3 === q));
    const S = (await Promise.all(pay.map(w => new Promise((ta, re) => { const k = new Worker(yol.resolve(__filename), { workerData: w }); k.on('message', ta); k.on('error', re); })))).flat();
    for (const s of S) { bak(s.bitis.every(Boolean), s.id + ': bitiremeyen araç var'); bak(s.takil < 1.5, s.id + ': takılma ' + s.takil.toFixed(1)); bak(s.disari < .05, s.id + ': yol dışı oranı ' + s.disari.toFixed(3)); if (s.zor === .97) bak(s.bitis[0] > 88 && s.bitis[0] < 170, s.id + ': yarış süresi ' + s.bitis[0].toFixed(0)); }
    const O = S.filter(s => s.zor === .97).sort((a, b) => a.bitis[0] - b.bitis[0]); console.log('yarışlar   ' + S.length + ' yarış; süre', O[0].id, O[0].bitis[0].toFixed(0), '..', O[80].id, O[80].bitis[0].toFixed(0), 'sn; en uzun takılma', Math.max(...S.map(s => s.takil)).toFixed(2), '; en çok yol dışı', Math.max(...S.map(s => s.disari)).toFixed(3));
    if (process.argv.includes('--sure')) console.log(O.map(s => s.id + ' ' + s.bitis[0].toFixed(0)).join(', '));
  }
  if (hata.length) { console.error(hata.length + ' HATA\n' + hata.join('\n')); process.exit(1); }
  console.log('tamam (' + ((Date.now() - bas) / 1000).toFixed(1) + ' sn)');
})().catch(e => { console.error(e); process.exit(1); });
