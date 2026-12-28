// NODE_PATH=<playwright> node magaza/ekran/cek.js <klasör> <genişlik> <yükseklik> <ölçek> <iş>[,<iş>...]
// Gerçek oyundan mağaza ekran görüntüsü. İş: ad:plaka:saniye:kip | harita | garaj:araç | ana:plaka
const { chromium } = require('playwright'), path = require('path'), [, , kl, W, H, O, isler] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  for (const q of isler.split(',')) {
    const [ad, pl = '50', sn = '8', kip = 'yaris', arac = ''] = q.split(':'), c = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +O, hasTouch: true }), p = await c.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', e => console.log('HATA', e.message));
    const url = 'file://' + path.join(__dirname, '..', '..', 'index.html') + '?oto=tam&kademe=4';
    await p.goto(url); await p.waitForTimeout(300);
    // kurgu kayıt: memleket seçilmiş, öğretim bitmiş, birkaç il tamamlanmış
    await p.evaluate(([pl, arac, sahne]) => { const k = JSON.parse(localStorage.getItem('ralli-kayit') || 'null') || { surum: 1 }; k.ev = +pl; k.ogretim = true; k.para = 24650; k.iller = {}; for (const i of ILLER.filter(i => sahne ? ['icanadolu', 'ege', 'marmara'].includes(i.bolge) : i.plaka % 7 === 3)) k.iller[i.plaka] = { y: i.plaka % 5 ? 3 : 2 }; if (arac) { k.araclar = {}; for (const a of Garaj.ARACLAR.slice(0, 8)) k.araclar[a.id] = { motor: 3, lastik: 2, nitro: 2 }; k.arac = arac; } window.__k = k; addEventListener('pagehide', () => localStorage.setItem('ralli-kayit', JSON.stringify(k))); }, [pl, arac, /harita/.test(ad)]);
    await p.goto(url); await p.waitForFunction(() => window.__o && __o.durum === 'vitrin', null, { timeout: 240000 }); await p.evaluate(() => { Oyun.uyu(true); Oyun.uyu = () => {}; const b = Oyun.basla; Oyun.basla = async o => { const r = await b(o); __o.duruver(); return r; }; }); // yazılımla çizimde döngü sayfayı kilitlemesin
    const tik = async s => { await p.waitForSelector(s); await p.evaluate(s => document.querySelector(s).click(), s); };
    if (/harita/.test(ad)) { await tik('[data-is="ac:harita"]'); await p.waitForTimeout(900); }
    else if (/garaj/.test(ad)) { await tik('[data-is="ac:garaj"]'); await p.waitForTimeout(1500); await p.evaluate(() => __o.kare(1)); await p.waitForTimeout(500); }
    else if (!/ana/.test(ad)) { await tik('[data-is="ac:harita"]'); await tik('[data-is=ara]'); await p.fill('#ara input', pl.padStart(2, '0')); await tik('.liste button'); await p.waitForTimeout(500); await tik(`[data-is="mod:${kip}"]`); await tik('#kart [data-is^="basla:"]'); await p.waitForFunction(() => Arayuz.ekran === 'yaris', null, { timeout: 240000 });
      await p.evaluate(sn => { __o.tanit(0); __o.duruver(); while (__o.durum === 'sayim') __o.adim(1 / 60); for (let i = 0; i < sn * 60; i++) { __o.adim(1 / 60); if (i % 3 === 0) __o.gorsel(1 / 20); __o.kamera(1 / 60); } __o.kare(2); }, +sn); await p.waitForTimeout(2600); await p.evaluate(() => __o.kare(1)); }
    await p.screenshot({ timeout: 240000, path: path.join(kl, ad + '.png') }); console.log(ad, 'tamam'); await c.close();
  }
  await b.close();
})().catch(e => { console.error('BAŞARISIZ', e.message); process.exit(1); });
