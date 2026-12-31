#!/usr/bin/env node
// Biçim komut satırı render aracı: bir film betiğini (ya da proje JSON'unu) başsız tarayıcıda
// açar, kare kare işler ve video (WebM/MP4) ya da PNG olarak kaydeder.
//
//   node tools/render.mjs films/fener.js -o fener.mp4
//   node tools/render.mjs sahne.bicim.json --frame 40 -o kare.png
//   node tools/render.mjs films/fener.js --project fener.bicim.json   (yalnızca proje dosyası üret)
//
// Gerekenler: Node 18+, Playwright (Chromium ile), MP4 için ffmpeg.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `Kullanım: node tools/render.mjs <sahne.js | proje.json> [seçenekler]
  -o, --out DOSYA      Çıktı: .mp4, .webm ya da .png (varsayılan: <ad>.webm)
  --frame N            Yalnızca N. kareyi PNG olarak işle
  --start N --end N    Kare aralığı
  --width W --height H Çözünürlük (piksel, %100 ölçekle)
  --scale YÜZDE        Çözünürlük oranı
  --fps N              Animasyonun kare hızı (anahtar kareler bu hıza göre; genelde değiştirmeyin)
  --out-fps N          Çıktı kare hızı, ör. 60: animasyon ara karelerde değerlendirilir
  --4k | --1440p | --1080p | --720p   Hazır çözünürlükler (3840×2160 …)
  --engine path|raster Render motoru (path = ışın izleme)
  --spp N --bounces N  Işın izleme örnek ve sıçrama sayısı
  --tile x,y,w,h       Tam karenin yalnız bu dikdörtgenini işle (birleştirme: tools/doseme.py)
  --no-denoise         Işın izleme gürültü gidermeyi kapat
  --gl auto|llvmpipe|swiftshader|gpu
                       WebGL sürücüsü. auto: Linux'ta Xvfb varsa Mesa llvmpipe (karmaşık
                       gölgelendiricilerde güvenilir), yoksa SwiftShader. gpu: gerçek ekran kartı
                       (pencere açılır; kendi bilgisayarınızda en hızlısı)
  --mbps N             Video bit hızı
  --crf N              MP4 kalitesi (ffmpeg, varsayılan 18)
  --project DOSYA      Sahneyi Biçim proje dosyası (JSON) olarak da kaydet
  --frames             WebCodecs yerine PNG kare dizisi + ffmpeg kullan
  --headed             Tarayıcı penceresini göster`;

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '-o' || x === '--out') a.out = argv[++i];
    else if (['--frames', '--headed', '-h', '--help', '--4k', '--1440p', '--1080p', '--720p', '--no-denoise', '--info'].includes(x)) a[x.replace(/^-+/, '')] = true;
    else if (x.startsWith('--')) a[x.slice(2)] = argv[++i];
    else a._.push(x);
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
if (args.help || args.h || !args._[0]) { console.log(USAGE); process.exit(args._[0] ? 0 : 1); }

const input = path.resolve(args._[0]);
if (!fs.existsSync(input)) { console.error('Dosya bulunamadı: ' + input); process.exit(1); }
const isJSON = input.endsWith('.json');
const base = path.basename(input).replace(/(\.bicim)?\.(js|mjs|json)$/, '');
const out = path.resolve(args.out || (args.frame != null ? `${base}_${args.frame}.png` : args.project && !args.out ? '' : `${base}.webm`));

// ---------- Statik sunucu ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sceneDir = path.dirname(input);
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (url.startsWith('/__scene/')) file = path.join(sceneDir, url.slice(9));
  else file = path.join(ROOT, url === '/' ? 'index.html' : url);
  const okRoot = file.startsWith(ROOT + path.sep) || file.startsWith(sceneDir + path.sep);
  if (!okRoot || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

// ---------- Playwright ----------
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* genel kurulumu dene */ }
  try {
    const g = execSync('npm root -g', { encoding: 'utf8' }).trim();
    return createRequire(path.join(g, 'noop.js'))('playwright');
  } catch { /* */ }
  console.error('Playwright bulunamadı. Kurulum: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}
const { chromium } = await loadPlaywright();
// WebGL sürücüsü seçimi. SwiftShader (Subzero) büyük ışın izleme gölgelendiricilerini hatalı derleyebildiği için
// Linux'ta mümkünse sanal ekran (Xvfb) + Mesa llvmpipe kullanılır.
let gl = args.gl || 'auto', xvfb = null;
const has = cmd => spawnSync('sh', ['-c', `command -v ${cmd}`]).status === 0;
if (gl === 'auto') gl = process.platform === 'linux' && (process.env.DISPLAY || has('Xvfb')) ? 'llvmpipe' : 'swiftshader';
if (gl === 'llvmpipe' && process.platform === 'linux' && !process.env.DISPLAY) {
  const { spawn } = await import('node:child_process');
  const disp = ':' + (90 + (process.pid % 400));
  xvfb = spawn('Xvfb', [disp, '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'], { stdio: 'ignore' });
  process.env.DISPLAY = disp;
  await new Promise(r => setTimeout(r, 800));
}
const launchOpts = {
  swiftshader: { headless: !args.headed, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  llvmpipe: { headless: false, args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-watchdog', '--no-first-run', '--disable-background-networking', '--window-position=0,0'] },
  gpu: { headless: false, args: ['--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] },
}[gl] || (() => { throw new Error('Bilinmeyen --gl: ' + gl); })();
const browser = await chromium.launch(launchOpts);
process.on('exit', () => xvfb?.kill());
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => console.error('[sayfa hatası]', e.message));
// Betikteki console.error/warn/log günlüğe düşer (yalnız betik ve kütüphane iletileri; three.js uyarıları elenir)
page.on('console', m => {
  const t = m.type(), x = m.text();
  if (t === 'error') console.error('[konsol]', x);
  else if ((t === 'warning' || t === 'log') && !/^THREE\.|GPU stall|WebGL/.test(x)) console.error('[konsol:' + (t === 'log' ? 'log' : 'uyarı') + ']', x);
});

const t0 = Date.now();
const log = s => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} sn] ${s}`);
try {
  await page.goto(`http://127.0.0.1:${port}/index.html?headless=1`);
  await page.waitForFunction(() => window.bicim?.api);
  log('Biçim açıldı');

  if (isJSON) {
    const data = JSON.parse(fs.readFileSync(input, 'utf8'));
    await page.evaluate(d => { window.bicim.deserialize(d); window.bicim.api.done({ view: false }); }, data);
  } else {
    await page.evaluate(async u => {
      const m = await import(u);
      await (m.default || m.build)(window.bicim.api);
      window.bicim.api.done({ view: false });
    }, `/__scene/${path.basename(input)}`);
  }
  if (args.info) console.log(await page.evaluate(() => window.bicim.api.info()));
  const ov = {};
  for (const [k, n] of [['start', 'start'], ['end', 'end'], ['fps', 'fps'], ['width', 'w'], ['height', 'h'], ['scale', 'scale'], ['mbps', 'mbps'], ['out-fps', 'outFps'], ['spp', 'spp'], ['bounces', 'bounces'], ['clamp', 'clamp']]) if (args[k] != null) ov[n] = +args[k];
  for (const [k, w, h] of [['4k', 3840, 2160], ['1440p', 2560, 1440], ['1080p', 1920, 1080], ['720p', 1280, 720]]) if (args[k]) { ov.w = w; ov.h = h; }
  if (args.engine) ov.engine = args.engine;
  if (args['no-denoise']) ov.denoise = false;
  if (ov.w || ov.h) ov.scale ??= 100;
  // --tile x,y,w,h: tam karenin (genişlik/yükseklik × ölçek) bir dikdörtgenini işle. Vinyet, renk sapması ve gren ekran
  // konumuna bağlı olduğundan döşemede kapatılır; birleştirici (tools/doseme.py) tam karede uygular.
  let tile = null;
  if (args.tile) {
    const [tx, ty, tw, th] = String(args.tile).split(',').map(Number);
    const full = await page.evaluate(o => { const S = window.bicim.S; const sc = (o.scale ?? S.render.scale) / 100; return [Math.round((o.w ?? S.render.w) * sc), Math.round((o.h ?? S.render.h) * sc)]; }, ov);
    tile = { x: tx, y: ty, w: tw, h: th, fullW: full[0], fullH: full[1] };
    ov.w = tw; ov.h = th; ov.scale = 100;
  }
  const info = await page.evaluate(([o, tile]) => {
    const { api, S } = { api: window.bicim.api, S: window.bicim.S };
    api.scene(o);
    S.render.region = tile ? { fullW: tile.fullW, fullH: tile.fullH, x: tile.x, y: tile.y } : null;
    if (tile) { api.onFrame(() => api.post({ vignette: 0, chroma: 0, grain: 0 })); }
    const outFps = S.render.outFps > 0 ? S.render.outFps : S.fps;
    return { objects: S.objects.length, start: S.start, end: S.end, fps: S.fps, outFps, n: Math.max(1, Math.round((S.end - S.start + 1) * outFps / S.fps)), w: Math.round(S.render.w * S.render.scale / 100), h: Math.round(S.render.h * S.render.scale / 100), video: api.videoSupported(), engine: S.render.engine, spp: S.render.spp, gpu: (() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })() };
  }, [ov, tile]);
  if (tile) log(`Döşeme ${tile.x},${tile.y} ${tile.w}×${tile.h} / tam kare ${tile.fullW}×${tile.fullH}`);
  log(`Sahne kuruldu: ${info.objects} nesne, kareler ${info.start}–${info.end} (animasyon ${info.fps} fps) → ${info.n} kare @ ${info.outFps} fps, ${info.w}×${info.h}, ${info.engine === 'path' ? `ışın izleme ${info.spp} örnek` : 'rasterleştirme'}`);
  log(`WebGL: ${info.gpu}`);

  if (args.project) {
    const json = await page.evaluate(() => JSON.stringify(window.bicim.serialize()));
    fs.writeFileSync(path.resolve(args.project), json);
    log('Proje kaydedildi: ' + args.project);
    if (!args.out && args.frame == null) process.exit(0);
  }

  if (args.frame != null || out.endsWith('.png')) {
    const f = args.frame != null ? +args.frame : info.start;
    const url = await page.evaluate(f => window.bicim.api.renderPNG(f), f);
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    log(`Kare ${f} kaydedildi: ${out}`);
  } else {
    const total = info.n;
    let last = 0;
    await page.exposeFunction('__progress', (i, n) => {
      const now = Date.now();
      if (i === n || now - last > 3000) { last = now; log(`Kare ${i}/${n} (%${Math.round(100 * i / n)})`); }
    });
    const wantMP4 = out.endsWith('.mp4');
    let webm = wantMP4 ? path.join(os.tmpdir(), `bicim_${process.pid}.webm`) : out;
    if (info.video && !args.frames) {
      const size = await page.evaluate(async () => {
        const blob = await window.bicim.api.renderVideo({ onProgress: (i, n) => window.__progress(i, n) });
        window.__bicimOut = blob; return blob.size;
      });
      const fd = fs.openSync(webm, 'w');
      for (let off = 0; off < size; off += 4 << 20) {
        const b64 = await page.evaluate(async ([o, n]) => {
          const buf = new Uint8Array(await window.__bicimOut.slice(o, o + n).arrayBuffer());
          let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          return btoa(s);
        }, [off, 4 << 20]);
        fs.writeSync(fd, Buffer.from(b64, 'base64'));
      }
      fs.closeSync(fd);
      log(`WebM yazıldı (${(size / 1048576).toFixed(1)} MB)`);
    } else {
      // PNG kare dizisi → ffmpeg
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bicim_frames_'));
      await page.exposeFunction('__frame', (f, url) => { fs.writeFileSync(path.join(dir, `f_${String(f).padStart(5, '0')}.png`), Buffer.from(url.split(',')[1], 'base64')); });
      await page.evaluate(async start => {
        await window.bicim.api.renderFrames({ onFrame: async (c, f, i, n) => { await window.__frame(i + 1, c.toDataURL('image/png')); window.__progress(i + 1, n); } });
      }, info.start);
      webm = null;
      const target = wantMP4 ? out : out.replace(/\.webm$/, '') + '.webm';
      const codec = wantMP4 ? ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(args.crf || 18), '-movflags', '+faststart'] : ['-c:v', 'libvpx-vp9', '-b:v', `${info.video ? 8 : 8}M`];
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(info.outFps), '-i', path.join(dir, 'f_%05d.png'), ...codec, target], { stdio: 'inherit' });
      fs.rmSync(dir, { recursive: true, force: true });
      if (r.status !== 0) throw new Error('ffmpeg başarısız oldu (kurulu mu?)');
      log('Video yazıldı: ' + target);
    }
    if (webm && wantMP4) {
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(args.crf || 18), '-preset', 'slow', '-movflags', '+faststart', out], { stdio: 'inherit' });
      fs.rmSync(webm, { force: true });
      if (r.status !== 0) throw new Error('ffmpeg ile MP4 dönüştürme başarısız (kurulu mu?)');
    }
    if (webm || wantMP4) log(`Tamamlandı: ${out} (${total} kare)`);
  }
} catch (err) {
  console.error('Hata:', err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
  xvfb?.kill();
}
