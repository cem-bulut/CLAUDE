// node sinama/kariyer.js: kayıt dayanıklılığı, göç, bölge açılması (çıkmaz yok), ekonomi benzetimi, günlük yarış, hayalet, aktarım
const assert = require('assert'), fs = require('fs'), yol = require('path').join(__dirname, '..') + '/', { Kariyer } = require('../kariyer.js'), { ILLER, BOLGELER } = require('../iller.js'), { HARITAYOL } = require('../haritayol.js');
const var_ = f => fs.existsSync(yol + f);
let ARACLAR = Array.from({ length: 10 }, (_, i) => ({ id: 'a' + i, ad: 'Araç ' + i, sinif: 'CCCBBBAASS'[i], fiyat: [0, 6000, 9000, 15000, 21000, 28000, 42000, 55000, 80000, 110000][i], renkler: [0xef4a32] })), gercek = false;
if (var_('garaj.js')) try { const g = require('../garaj.js'); if ((g.Garaj || g).ARACLAR) { ARACLAR = (g.Garaj || g).ARACLAR; gercek = true; } } catch (e) { console.log('garaj.js yüklenemedi, sahte araçlar:', e.message); }
const kur = (depo = Kariyer.bellek(), ek = {}) => Kariyer.kur({ depo, iller: ILLER, bolgeler: BOLGELER, araclar: ARACLAR, harita: HARITAYOL, ...ek });
const sonuc = (plaka, ek) => ({ plaka, mod: 'yaris', zorluk: 1, sira: 1, sure: 100, enTur: 32, carpma: 2, driftPuan: 0, enHiz: 220, nitroSure: 6, temiz: false, siralama: [], hayalet: null, ...ek });

{ // harita ve il listesi aynı 81 ili gösterir
  assert.equal(ILLER.length, 81); for (const i of ILLER) { const h = HARITAYOL.iller[i.plaka]; assert(h && h.id === i.id, i.id); assert(h.yol[0] === 'M'); for (const q of h.komsu) assert(HARITAYOL.iller[q].komsu.includes(i.plaka), 'komşuluk'); }
  assert(fs.statSync(yol + 'haritayol.js').size < 150e3);
}
{ // boş başlangıç
  const K = kur(); assert.equal(K.durum, 'yeni'); assert.equal(K.k.bolgeler.length, 1); assert(K.evSec(53)); assert(K.ilAcik(53) && K.ilAcik(50) && !K.ilAcik(34)); assert.equal(K.siradaki(), 53); assert.equal(K.k.arac, ARACLAR[0].id);
}
{ // göç: eski üç pistli oyunun anahtarları
  const d = Kariyer.bellek(); d.setItem('ralli-ayar', '{"zor":2,"pist":1}'); d.setItem('ralli-ses', '0'); d.setItem('ralli-rekor-istanbul', '{"yaris":98.5,"tur":31.2}');
  const K = kur(d); assert.equal(K.ayar.zorluk, 2); assert.equal(K.ayar.muzik, 0); assert.equal(K.k.iller[34].yaris.t, 98.5); assert.equal(K.k.iller[34].tur, 31.2); assert.equal(K.k.surum, Kariyer.SURUM);
  const iz = []; assert.deepEqual(Kariyer.gocEt({ surum: 1, x: 1 }, null, [k => iz.push(0) && k, k => { iz.push(1); k.x = 2; return k; }, k => { iz.push(2); k.x *= 5; return k; }]), { surum: 3, x: 10 }); assert.deepEqual(iz, [1, 2]);
}
{ // bozuk veri: yedeğe dönüş ve saçma alanlar
  const d = Kariyer.bellek(), K = kur(d); K.evSec(6); K.sonucIsle(sonuc(6)); const p = K.para; const K2 = kur(d); assert.equal(K2.para, p); K2.kaydet(); // ikinci oturum yedeği yazar
  d.setItem(Kariyer.ANAHTAR, d.getItem(Kariyer.ANAHTAR).slice(0, 80)); const K3 = kur(d); assert.equal(K3.durum, 'yedek'); assert.equal(K3.para, p); assert.equal(K3.k.ev, 6);
  d.setItem(Kariyer.ANAHTAR, 'xx'); d.setItem(Kariyer.YEDEK, '[]'); const K4 = kur(d); assert.equal(K4.durum, 'bozuk'); assert.equal(K4.para, 0); assert(d.getItem(Kariyer.ANAHTAR + '-bozuk'));
  const cop = [null, 7, 'a', [], {}, NaN, -5, 1e99, true, { y: 'x' }]; let t = 12345; const rg = () => (t = (t * 48271) % 2147483647) / 2147483647, sec = () => cop[rg() * cop.length | 0];
  for (let i = 0; i < 3000; i++) { const h = { surum: rg() < .5 ? 1 : sec() }; for (const a of ['para', 'ev', 'bolgeler', 'iller', 'araclar', 'arac', 'gunluk', 'basarim', 'ist', 'ayar', 'son']) h[a] = rg() < .4 ? { 6: sec(), 34: { y: sec(), n: sec(), yaris: sec(), zaman: { t: sec() } }, 999: {}, [ARACLAR[0].id]: sec(), gun: sec(), seri: sec(), kalite: sec(), hassas: sec(), yaris: sec() } : sec();
    const m = Kariyer.bellek(); m.setItem(Kariyer.ANAHTAR, JSON.stringify(h)); const Q = kur(m); assert(Number.isFinite(Q.para) && Q.para >= 0); assert(Q.k.arac); assert(Q.k.bolgeler.length >= 1); assert(Q.siradaki() >= 1); Q.gunluk(); Q.basarimlar(); Q.sonucIsle(sonuc(6)); assert(Q.para > 0 && Number.isFinite(Q.para)); }
}
{ // çıkmaz yok: her ana ilde, her ilden yalnız 1 yıldızla (zaman turunu bitirerek) 81 il açılır
  for (const e of ILLER) { const K = kur(); K.evSec(e.plaka); let n = 0; while (n < 81) { const p = K.siradaki(); assert(K.ilAcik(p)); assert.equal(K.ilKaydi(p).y, 0, `${e.id}: ${n} ilden sonra yeni il yok`); K.sonucIsle(sonuc(p, { mod: 'zaman', sure: 999, sira: 4 })); n++; } assert.equal(K.damga(), 81); assert.equal(K.k.bolgeler.length, 7); }
}
{ // ekonomi: üç oyuncu tipi. Hep yarış; para yettikçe en ucuz yükseltme ya da araç
  let t = 99; const rg = () => (t = (t * 48271) % 2147483647) / 2147483647;
  for (const [ad, dag, ust] of [['acemi', [.1, .3, .55, .75, .9], 420], ['orta', [.35, .65, .85, .95, 1], 260], ['usta', [.75, .95, 1, 1, 1], 200]]) {
    const K = kur(); K.evSec(35); let y = 0, ilk = 0, ikinci = 0, ilk81 = 0, altin = 0, hepsi = 0, bol = [];
    while (y < 1200 && !(ilk81 && hepsi)) {
      const z = rg(), s = 1 + (dag.findIndex(d => z < d) + 6) % 6 , p = K.siradaki(); y++; const r = K.sonucIsle(sonuc(p, { sira: s, zorluk: 1, temiz: rg() < .15 })); r.acilan.forEach(() => bol.push(y)); if (!ilk && K.para >= K.yukseltmeFiyati(K.k.arac, 'motor')) { ilk = y; assert(K.yukselt(K.k.arac, 'motor')); }
      for (;;) { const a = K.k.arac, u = Kariyer.PARCALAR.map(q => [K.yukseltmeFiyati(a, q), q]).filter(q => q[0]).sort((a, b) => a[0] - b[0])[0], v = ARACLAR.find(c => !K.k.araclar[c.id]);
        if (v && K.para >= v.fiyat) { assert(K.satinAl(v.id)); if (!ikinci) ikinci = y; continue; } if (u && (!v || u[0] < v.fiyat * .15) && K.yukselt(a, u[1])) continue; break; }
      if (!ilk81 && K.damga() === 81) ilk81 = y; if (!hepsi && ARACLAR.every(c => K.k.araclar[c.id])) hepsi = y; altin = K.damga(3);
    }
    console.log(`ekonomi ${ad.padEnd(5)} ilk yükseltme ${ilk}. yarış, ikinci araç ${ikinci}., bölgeler ${bol.join(' ')}, 81 il ${ilk81}. (${(ilk81 * 2.6 / 60).toFixed(1)} saat), bütün araçlar ${hepsi}., altın ${altin}`);
    let top = 0; for (let d = 0; d < 300; d++) { const Q = kur(); Q.evSec(35); do { const z = rg(); top++; Q.sonucIsle(sonuc(Q.siradaki(), { sira: 1 + (dag.findIndex(d => z < d) + 6) % 6 })); } while (Q.para < Q.yukseltmeFiyati(Q.k.arac, 'motor')); }
    console.log(`  ilk yükseltme ortalama ${(top / 300).toFixed(1)} yarışta`); assert(top / 300 > 1.1 && top / 300 < 3.5, 'ilk yükseltme'); assert(ilk81 && ilk81 <= ust, '81 il çok uzun'); if (ad !== 'acemi') assert(hepsi && hepsi < 700, 'araçlar çok pahalı');
  }
}
{ // satın alma sınırları
  const K = kur(); assert.equal(K.satinAl(ARACLAR[1].id), null); K.k.para = 1e7; assert(K.satinAl(ARACLAR[1].id)); assert.equal(K.satinAl(ARACLAR[1].id), null); for (let i = 0; i < 5; i++) assert(K.yukselt(ARACLAR[1].id, 'motor')); assert.equal(K.yukselt(ARACLAR[1].id, 'motor'), null); assert.equal(K.yukselt(ARACLAR[2].id, 'motor'), null); assert.equal(K.yukselt(ARACLAR[1].id, 'para'), null); assert(K.renkSec(ARACLAR[1].id, 0x123456)); assert.equal(K.renkAl(), 0x123456);
}
{ // günlük yarış: belirlenimli, günde bir ödül, seri, saat geri alma
  let g = new Date(2027, 1, 27, 9); const K = kur(undefined, { saat: () => g }), modlar = new Set(), iller = new Set(); assert.deepEqual(K.gunluk(), K.gunluk());
  for (let i = 0; i < 5; i++) { const q = K.gunluk(); assert(!q.yapildi); const r = K.sonucIsle(sonuc(q.plaka, { mod: q.mod, driftPuan: 1e5 }), { gunluk: true }); assert.equal(r.gunluk.seri, i + 1); assert(K.gunluk().yapildi); assert.equal(K.sonucIsle(sonuc(q.plaka), { gunluk: true }).gunluk, null); g = new Date(+g + 864e5); }
  const s = g; g = new Date(+g - 3 * 864e5); assert(K.gunluk().yapildi, 'saat geri alınınca yeniden ödül yok'); g = new Date(+s + 5 * 864e5); assert.equal(K.gunluk().seri, 0);
  for (let i = 0; i < 365; i++) { g = new Date(+g + 864e5); const q = K.gunluk(); modlar.add(q.mod); iller.add(q.plaka); } assert.equal(modlar.size, 4); assert(iller.size > 70, 'il dağılımı ' + iller.size);
}
{ // hayalet: kayıpsız (0,01), küçük, 20 il sınırı, kota
  const d = Array.from({ length: 1000 }, (_, i) => [Math.sin(i / 40) * 300, Math.cos(i / 40) * 300, i / 60]), s = Kariyer.sikistir(d), a = Kariyer.ac(s); a.forEach((q, i) => q.forEach((v, j) => assert(Math.abs(v - d[i][j]) < .0051))); const duz = [].concat(...d), s2 = Kariyer.sikistir(duz); assert.equal(Kariyer.ac(s2).length, 3000); assert(s2.length < JSON.stringify(duz).length / 4, 'sıkıştırma'); assert.equal(Kariyer.sikistir(['a']), null); assert.equal(Kariyer.ac('bozuk'), null);
  const m = [31250].concat(...d.map(q => q.map(v => Math.round(v * 20)).concat(Math.round(q[2] * 100)))), sm = Kariyer.sikistir(m); assert.deepEqual(Kariyer.ac(sm), m); console.log('hayalet', m.length, 'sayı', sm.length, 'karakter');
  const K = kur(); for (let p = 1; p <= 30; p++) K.hayaletYaz(p, d, 90); assert.equal(K.hayaletSayisi(), 20); assert(!K.hayalet(10) && K.hayalet(11) && K.hayalet(30));
  const b = Kariyer.bellek(), kota = { ...b, setItem(a, v) { let n = v.length; for (const q of [Kariyer.ANAHTAR, Kariyer.YEDEK, Kariyer.HAYALET]) if (q !== a) n += (b.getItem(q) || '').length; if (n > 40000) throw new Error('QuotaExceededError'); b.setItem(a, v); } }, Q = kur(kota); for (let p = 1; p <= 12; p++) Q.hayaletYaz(p, d, 90); assert(Q.hayalet(12) && !Q.hayalet(1)); Q.k.para = 77; for (let i = 1; i <= 81; i++) Q.k.iller[i] = { y: 3, n: 9, yaris: { s: 1, t: 99.123456 }, zaman: { t: 88.1234 }, tur: 31.123 }; assert(Q.kaydet(), 'kota dolunca kayıt hayaletten önce gelir'); assert.equal(kur(kota).para, 77);
  const Z = kur(); Z.sonucIsle(sonuc(5, { mod: 'zaman', enTur: 30, hayalet: d })); const r = Z.sonucIsle(sonuc(5, { mod: 'zaman', enTur: 31, hayalet: d.slice(0, 5) })); assert.equal(Z.hayalet(5).length, 1000); assert(!r.rekor.includes('sure')); assert(Z.sonucIsle(sonuc(5, { mod: 'zaman', enTur: 29, hayalet: d.slice(0, 9) })).rekor.includes('sure')); assert.equal(Z.hayalet(5).length, 9);
}
{ // aktarma ve sıfırlama
  const K = kur(); K.evSec(61); K.sonucIsle(sonuc(61)); const m = K.disaAktar(), L = kur(); assert.equal(L.iceAktar(m.slice(0, 40) + '\n ' + m.slice(40)), ''); assert.equal(L.para, K.para); assert.equal(L.k.ev, 61); assert.equal(L.iceAktar('merhaba'), 'bicim'); assert.equal(L.iceAktar(m.slice(0, -9)), 'eksik'); assert.equal(L.para, K.para);
  L.ayar.birim = 'mil'; L.sifirla(); assert.equal(L.para, 0); assert.equal(L.k.ev, 0); assert.equal(L.ayar.birim, 'mil'); assert.equal(L.k.bolgeler.length, 1);
}
console.log('tamam', gercek ? '(gerçek araç listesi)' : '(sahte araç listesi)');
