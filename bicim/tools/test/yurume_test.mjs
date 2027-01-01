// Yürüme kipi testi (Zeytinli Ev): kapıdan giriş, merdiven, duvar, ışınlanma noktaları. Önce: python3 -m http.server 8765 (bicim/).
// Çalıştırma: node tools/test/yurume_test.mjs [çıktı klasörü]. Kare hızından bağımsız: tick(1/60) döngüde çağrılır.
import { createRequire } from 'module'; import { execSync } from 'child_process';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const out = (process.argv[2] || '/tmp') + '/yurume_';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8765/index.html'); await p.waitForFunction(() => window.bicim);
await p.evaluate(async () => { await window.bicim.loadFilm('films/ev.js'); window.bicim.walkMode(); });
// simülasyon: tuşlar basılı, 60 Hz adımlar
const sim = (keys, sec, setup) => p.evaluate(([keys, sec, setup]) => {
  const w = window.bicim.walk; if (setup) Object.assign(w, setup);
  w.keys = new Set(keys); const t0 = performance.now();
  for (let i = 0; i < sec * 60; i++) w.tick(1 / 60);
  w.keys.clear(); return [w.P.x.toFixed(2), w.P.y.toFixed(2), w.P.z.toFixed(2), Math.round((performance.now() - t0) / (sec * 60) * 10) / 10 + ' ms/adım'];
}, [keys, sec, setup]);
const shot = async n => { await p.waitForTimeout(600); await p.screenshot({ path: out + n + '.png' }); };
console.log('giriş', await sim([], 0.5)); await shot('1_giris');
console.log('kapıdan içeri 4 sn', await sim(['KeyW'], 4)); await shot('2_ic');
console.log('devam 5 sn', await sim(['KeyW'], 5));
await p.keyboard.press('Digit4'); console.log('merdiven noktası', await sim([], 0.3)); await shot('3_merdiven');
console.log('merdiven tabanı', await sim([], 0.2, { yaw: Math.PI, pitch: 0.2 }));
await p.evaluate(() => { window.bicim.walk.P.set(3.5, 7.25, 0); });
console.log('merdiveni çık 6 sn', await sim(['KeyW'], 6)); await shot('4_ust');
console.log('üst katta devam', await sim(['KeyW', 'KeyA'], 3));
await p.keyboard.press('Digit2'); console.log('salon → batı duvarı', await sim(['KeyW'], 8, { yaw: Math.PI, pitch: 0 })); await shot('5_duvar');
await p.keyboard.press('Digit7'); console.log('teras → güneye koş', await sim(['KeyW', 'ShiftLeft'], 4, { yaw: -Math.PI / 2 })); await shot('6_teras');
await p.keyboard.press('Digit3'); console.log('mutfak → salona (batı)', await sim(['KeyW'], 6, { yaw: Math.PI })); 
for (const k of ['Digit5', 'Digit6', 'Digit8', 'Digit9', 'Digit2', 'Digit3']) { await p.keyboard.press(k); console.log(k, await sim([], 0.5)); await shot('n' + k); }
console.log('HATALAR', errs.slice(0, 10));
if (errs.length) { console.log('BAŞARISIZ: konsol hatası'); process.exitCode = 1; }
await b.close();
