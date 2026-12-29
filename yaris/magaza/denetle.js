// Mağaza metinlerinin ve görsellerinin Play sınırlarına uyduğunu denetler: node denetle.js
const fs = require('fs'), yol = require('path');
let hata = 0;
const bak = (ok, y) => { console.log((ok ? 'tamam ' : 'HATA  ') + y); if (!ok) hata++; };
const png = f => { const b = fs.readFileSync(f); return { en: b.readUInt32BE(16), boy: b.readUInt32BE(20), alfa: b[25] === 6, kb: b.length / 1024 }; };
for (const [ad, enCok] of [['baslik', 30], ['kisa', 80], ['tam', 4000], ['surum-notu', 500]])
  for (const dil of ['tr', 'en']) {
    const n = [...fs.readFileSync(yol.join(__dirname, 'metin', `${ad}-${dil}.txt`), 'utf8').trim()].length;
    bak(n > 0 && n <= enCok, `${ad}-${dil}: ${n}/${enCok}`);
  }
const jpg = f => { const b = fs.readFileSync(f); let i = 2; while (b[i + 1] < 0xc0 || b[i + 1] > 0xc2) i += 2 + b.readUInt16BE(i + 2); return { boy: b.readUInt16BE(i + 5), en: b.readUInt16BE(i + 7), alfa: false, kb: b.length / 1024 }; };
const s = png(yol.join(__dirname, 'gorsel/simge-512.png')), o = png(yol.join(__dirname, 'gorsel/one-cikan-1024x500.png'));
bak(s.en === 512 && s.boy === 512 && s.alfa && s.kb <= 1024, `simge ${s.en}x${s.boy}, ${s.kb | 0} KB`);
bak(o.en === 1024 && o.boy === 500 && !o.alfa, `öne çıkan ${o.en}x${o.boy}`);
const oran = (r, h) => Math.abs(r - h) < .002;
const KURAL = {
  telefon: [p => oran(p.en / p.boy, 16 / 9) && p.en >= 1920 && p.en <= 3840, '16:9, en az 1920x1080', 2],
  katlanir: [p => [1, 4 / 3, 16 / 10, 10 / 16].some(r => oran(p.en / p.boy, r)) && Math.max(p.en, p.boy) <= 3840, '1:1, 4:3, 16:10 ya da 10:16', 3],
  tablet7: [p => oran(p.en / p.boy, 16 / 10) && p.boy >= 1080 && p.en <= 3840, '16:10, 1080-3840 px', 1],
  tablet10: [p => oran(p.en / p.boy, 16 / 10) && p.boy >= 1080 && p.en <= 3840, '16:10, 1080-3840 px', 1],
};
for (const k in KURAL) {
  const d = yol.join(__dirname, 'ekran', k), l = fs.existsSync(d) ? fs.readdirSync(d).filter(f => /\.(png|jpg)$/.test(f)) : [];
  if (l.length < KURAL[k][2] || l.length > 8) console.log(`eksik  ekran/${k}: ${l.length} görüntü (${KURAL[k][2]}-8 gerekir)`);
  for (const f of l) { const p = (f.endsWith('.jpg') ? jpg : png)(yol.join(d, f)); bak(KURAL[k][0](p) && !p.alfa && p.kb <= 8192, `ekran/${k}/${f} ${p.en}x${p.boy}${p.alfa ? ' ALFA KANALI VAR' : ''} (${KURAL[k][1]})`); }
}
process.exit(hata ? 1 : 0);
