// node sinama/motor.js — kalite seçimi, kare süresi denetçisi, araç/simge/dekor verisinin illerle uyumu
const assert = require('assert'), fs = require('fs'), yol = require('path').join(__dirname, '..');
const depo = {}; global.window = global; global.location = { search: '' }; global.matchMedia = () => ({ matches: true }); global.localStorage = { getItem: k => depo[k], setItem: (k, v) => { depo[k] = String(v); } };
global.THREE = require('../vendor/three.min.js');
global.kis = (x, a, b) => Math.min(b, Math.max(a, x));
const yukle = l => (0, eval)(l.map(f => fs.readFileSync(yol + '/' + f + '.js', 'utf8').replace(/^(const|let) /gm, 'var ').replace(/^if \(typeof module.*$/gm, '')).join('\n'));
yukle(['iller', 'gurultu', 'geo', 'kalite', 'dekorlar', 'simgeler1', 'simgeler2', 'garaj']);
{ // GPU adı -> kademe
  const B = [['Adreno (TM) 830', 12, 8, 4], ['Adreno (TM) 660', 8, 8, 3], ['Adreno (TM) 619', 6, 8, 2], ['Adreno (TM) 506', 3, 8, 0], ['Mali-G715-Immortalis MC11', 12, 8, 4], ['Mali-G52 MC2', 4, 8, 1], ['PowerVR Rogue GE8320', 3, 8, 0], ['', 2, 4, 0]];
  for (const [ad, ram, c, k] of B) assert.equal(Kalite.tahmin(ad, ram, c, true), k, ad);
}
{ // denetçi: yavaş cihazda iner, tabanda takılırsa kademeyi kalıcı düşürür; hızlı cihazda tavanda kalır; ikisi de salınmaz
  const A = Kalite.ayarci, sur = (f, sn) => { let t = 0, d = 0; while (t < sn) { const ms = f(A.satir || Kalite.k.satir[0]); t += ms / 1000; if (A.olc(ms, 60)) d++; } return d; };
  Kalite.kademe = 3; Kalite.oto = 3; A.kur(); assert.equal(sur(() => 16.6, 60), 0); assert.equal(A.satir, 0);
  A.kur(); const yuk = s => 6 + 18 * (s / 1080) ** 2, d = sur(yuk, 120); assert(yuk(A.satir) < 19, 'yetişemedi ' + A.satir); assert(d < 30, 'salınım ' + d);
  A.kur(); sur(() => 60, 60); assert.equal(A.satir, Kalite.k.satir[1]); assert.equal(+depo['ralli-kalite-duzelt'], -1);
  // ekran hızı ve kare sınırı birleşimleri: yetişen cihaz tam çözünürlükte kalır; 90 Hz'e yetişemeyen ama 60'ı tutan cihaz kademe düşürmez
  const kareBolen = (hz, s) => dene(hz).kareBolen(s), etkinHz = (hz, s) => dene(hz).etkinHz(s);
  function dene(hz) { return new Function('hz', fs.readFileSync(yol + '/oyun.js', 'utf8').match(/const kareBolen[^;]*;/)[0] + 'return { kareBolen, etkinHz };')(hz); }
  for (const [hz, s, fps] of [[60, 60, 60], [90, 60, 90], [120, 60, 60], [144, 60, 72], [120, 90, 120], [90, 90, 90], [120, 120, 120], [90, 30, 30], [60, 30, 30], [60, 120, 60]]) {
    assert.equal(Math.round(etkinHz(hz, s)), fps, hz + '/' + s); depo['ralli-kalite-duzelt'] = 0; Kalite.sinir = s; A.kur(); let t = 0, son = 0; const b = kareBolen(hz, s), h = 1000 / hz; for (let i = 1; i < hz * 40; i++) { t = i * h; if (son && t - son < (b - .4) * h) continue; if (son) A.olc(t - son, etkinHz(hz, s)); son = t; } assert.equal(A.satir, 0, hz + '/' + s); assert.equal(+depo['ralli-kalite-duzelt'], 0);
  }
  Kalite.sinir = 60; A.kur(); for (let i = 0; i < 6000; i++) A.olc(16, 90); assert(A.satir >= Kalite.k.satir[0] * .74); assert.equal(+depo['ralli-kalite-duzelt'], 0);
  depo['ralli-kalite-duzelt'] = 0; location.search = '?kurtarma'; const once = Kalite.tahmin('', navigator.deviceMemory || 0, navigator.hardwareConcurrency || 0, true); Kalite.belirle(); assert.equal(Kalite.kademe, Math.max(0, once - 1)); Kalite.belirle(); assert.equal(Kalite.kademe, Math.max(0, once - 1), 'iki kez düştü');
}
const S = { ...SIMGELER1, ...SIMGELER2 }; for (const i of ILLER) { assert(S[i.id], 'simge yok: ' + i.id); assert(DEKORLAR[i.biyom], 'dekor yok: ' + i.biyom); }
assert.equal(ILLER.length, 81); assert.equal(new Set(ILLER.map(i => i.plaka)).size, 81);
for (const a of Garaj.ARACLAR) { const f = Garaj.fizik(a.id, {}); for (const k of ['vmax', 'ivme', 'tutus', 'nitro']) assert(f[k] > 0, a.id + k); }
console.log('tamam');
