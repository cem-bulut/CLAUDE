// SVG kaynaklarından PNG üretir: node uret.js (playwright ve Chromium gerekir). Android simgelerini de yeniler.
const fs = require('fs'), yol = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const res = yol.join(__dirname, '../../android/app/src/main/res');
const oku = f => fs.readFileSync(yol.join(__dirname, f), 'utf8');
const yazi = ['latin', 'latin-ext'].map(a => `@font-face{font-family:"Oyun Dar";font-weight:900;src:url(data:font/woff2;base64,${
  fs.readFileSync(yol.join(__dirname, `../../yazi/dar-${a}-900.woff2`)).toString('base64')})${a === 'latin' ? '' : ';unicode-range:U+0100-02FF'}}`).join('');
(async () => {
  const t = await pw.chromium.launch(), s = await t.newPage();
  const ciz = async (svg, en, boy, dosya, saydam) => {
    await s.setViewportSize({ width: en, height: boy });
    await s.setContent(`<style>${yazi}body{margin:0;background:transparent}svg{display:block;width:${en}px;height:${boy}px}</style>${svg}`);
    await s.evaluate(() => document.fonts.ready);
    fs.mkdirSync(yol.dirname(dosya), { recursive: true });
    await s.screenshot({ path: dosya, omitBackground: !!saydam });
  };
  const simge = oku('simge.svg');
  // Play 32 bit (alfa kanallı) PNG ister; tuval her zaman öyle yazar.
  const b64 = await s.evaluate(async v => {
    const r = new Image(); r.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(v); await r.decode();
    const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(r, 0, 0, 512, 512);
    return c.toDataURL('image/png').split(',')[1];
  }, simge);
  fs.writeFileSync(yol.join(__dirname, 'simge-512.png'), Buffer.from(b64, 'base64'));
  await ciz(oku('one-cikan.svg'), 1024, 500, yol.join(__dirname, 'one-cikan-1024x500.png'));
  // Android 7 uyarlanabilir simge bilmez; köşesi yuvarlatılmış PNG kullanır.
  const eski = simge.replace('rx="0"', 'rx="14"');
  for (const [ad, n] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]])
    await ciz(eski, n, n, yol.join(res, `mipmap-${ad}/simge.png`), true);
  await t.close();
})().catch(e => { console.error(e); process.exit(1); });
