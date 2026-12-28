// NODE_PATH=<playwright> node sinama/uctan.js [görüntü klasörü] [kademe] [genişlik yükseklik]
// Gerçek motor + gerçek arayüz: ilk açılış, memleket, yarış, sonuç, garaj, ayar, kayıt ve yeniden açılış
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), [, , kl, kad = '0', W = '720', H = '324'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] }), c = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: true }), p = await c.newPage(), hata = [];
  p.on('pageerror', e => hata.push(e.message + ' ' + (e.stack || '').slice(0, 300))); p.on('console', m => { if (m.type() === 'error') hata.push(m.text().slice(0, 300)); }); p.on('request', r => { if (/^https?:/.test(r.url())) hata.push('ağ isteği: ' + r.url()); });
  let n = 0; const t0 = Date.now(), cek = async ad => { console.log(((Date.now() - t0) / 1000).toFixed(1), ad); if (kl) await p.screenshot({ path: path.join(kl, `u${++n}-${ad}.png`) }); };
  const bas = async (s, sn = 25) => { await p.waitForSelector(s, { state: 'visible', timeout: sn * 1000 }); await p.evaluate(s => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null || e.getClientRects().length).click(), s); };
  const url = 'file://' + path.join(__dirname, '..', 'index.html') + '?oto=tam&kademe=' + kad; await p.goto(url);
  const ekran = () => p.evaluate(() => Arayuz.ekran), bekle = (e, sn = 40) => p.waitForFunction(e => Arayuz.ekran === e, e, { timeout: sn * 1000 });
  // yarışı hızlı sarar: sürücü yapay zekâ, adımlar gerçek motorun
  const bitir = async ad => { await bekle('yaris'); await p.waitForTimeout(700); await p.evaluate(() => { __o.duruver(); __o.tanit(0); let n = 0; while (__o.durum === 'sayim' && n++ < 900) __o.adim(1 / 60); for (let i = 0; i < 420; i++) __o.adim(1 / 60); __o.kare(2); __o.koyul(0); }); await p.waitForTimeout(500); await cek('yaris-' + ad);
    assert.equal(await p.evaluate(() => { __o.duruver(); let n = 0; while (__o.durum !== 'bitti' && n++ < 24000) { __o.adim(1 / 60); if (n % 6 === 0) __o.gorsel(.1); } __o.koyul(0); return __o.durum; }), 'bitti'); await bekle('sonuc'); await p.waitForTimeout(600); await cek('sonuc-' + ad); };
  const kayit = () => p.evaluate(() => JSON.stringify(Object.entries(localStorage).map(([k, v]) => [k, v.length])));
  await bekle('harita'); await cek('ilk'); await p.evaluate(() => document.querySelector('[data-is=ara]').click()); await p.fill('#ara input', '50'); await bas('.liste button'); await p.waitForTimeout(500); await cek('memleket'); await bas('[data-is="evsec:50"]');
  await bekle('ana'); await p.waitForFunction(() => window.__o && __o.durum === 'vitrin', null, { timeout: 40000 }); await p.waitForTimeout(700); await cek('ana');
  await bas('[data-is="ac:harita"]'); await p.waitForTimeout(500); await bas('[data-is=ara]'); await p.fill('#ara input', '50'); await bas('.liste button'); await p.waitForTimeout(500); await cek('kart'); await bas('#kart [data-is^="basla:"]'); await bitir('yaris');
  await bas('[data-is="ac:garaj"]'); await p.waitForTimeout(1500); await cek('garaj'); await p.evaluate(() => dispatchEvent(new Event('geri', { cancelable: true }))); await p.waitForTimeout(300); console.log(await ekran(), await kayit());
  for (const m of ['zaman', 'eleme', 'drift'].slice(0, process.env.KIPLER ? 3 : 1)) { await p.evaluate(m => { Kariyer; }, m); await p.goto(url); await bekle('ana'); await bas('[data-is="ac:harita"]'); await p.waitForTimeout(400); await bas('[data-is=ara]'); await p.fill('#ara input', '50'); await bas('.liste button'); await p.waitForTimeout(500); await bas(`[data-is="mod:${m}"]`); await bas('#kart [data-is^="basla:"]'); await bitir(m); }
  assert.deepEqual(hata, []); console.log('tamam'); await b.close();
})().catch(e => { console.error('BAŞARISIZ', e.message); process.exit(1); });
