// Otomobil belgeseli kurgusu: yol filmi ve mekanizma filmini kurgu çizelgesine (films/otomobil_kurgu.js) göre
// parça parça işler, sırayla birleştirir ve sesi ekler.
//
//   node tools/ses/kurgu.mjs render --dir parca [--jobs 2] [--only yol|mek]   # her kurgu parçası ayrı .webm
//   node films/otomobil_ses.mjs ses.wav
//   node tools/ses/kurgu.mjs birlestir --dir parca --ses ses.wav -o films/otomobil.mp4
//
// Her kurgu girdisi (EDIT) tam olarak bir render parçasıdır; parça bitince yanına .ok yazılır, böylece yarıda kalan
// iş yeniden başlatıldığında yalnız eksik parçalar işlenir. Uzun işi arka planda `setsid nohup …` ile başlatın.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EDIT, FPS, TOTAL } from '../../films/otomobil_kurgu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), cmd = args[0];
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const dir = path.resolve(opt('--dir') || 'parca');
fs.mkdirSync(dir, { recursive: true });
const SRC = { yol: 'films/otomobil.js', mek: 'films/otomobil_mekanizma.js' };
const name = (e, k) => path.join(dir, `${String(k).padStart(2, '0')}_${e.src}${e.i}.webm`);

if (cmd === 'render') {
  const jobs = +(opt('--jobs') || 2), only = opt('--only');
  // uzun parçalar önce (iki işçi dengeli biter)
  const todo = EDIT.map((e, k) => ({ e, k, file: name(e, k) }))
    .filter(x => (!only || x.e.src === only) && !fs.existsSync(x.file + '.ok'))
    .sort((a, b) => (b.e.src === 'yol') - (a.e.src === 'yol') || (b.e.b - b.e.a) - (a.e.b - a.e.a));
  console.log(`${todo.length} parça, ${todo.reduce((s, x) => s + x.e.b - x.e.a + 1, 0)} kare`);
  const work = async () => {
    for (let x; (x = todo.shift());) {
      const t0 = Date.now();
      await new Promise((res, rej) => {
        const p = spawn('node', ['tools/render.mjs', SRC[x.e.src], '--start', String(x.e.a), '--end', String(x.e.b), '-o', x.file], { cwd: ROOT, stdio: ['ignore', fs.openSync(x.file + '.log', 'w'), fs.openSync(x.file + '.log', 'a')] });
        p.on('exit', c => c === 0 ? res() : rej(new Error(`${x.file}: çıkış ${c}`)));
      });
      fs.writeFileSync(x.file + '.ok', `${((Date.now() - t0) / 1000).toFixed(0)} sn\n`);
      console.log(new Date().toISOString().slice(11, 19), path.basename(x.file), `${x.e.b - x.e.a + 1} kare, ${((Date.now() - t0) / 60000).toFixed(1)} dk`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, work));
  console.log('BİTTİ');
} else if (cmd === 'birlestir') {
  const out = path.resolve(opt('-o') || 'otomobil.mp4'), ses = opt('--ses');
  const list = path.join(dir, 'liste.txt'), miss = [];
  fs.writeFileSync(list, EDIT.map((e, k) => { const f = name(e, k); if (!fs.existsSync(f + '.ok')) miss.push(path.basename(f)); return `file '${f}'`; }).join('\n') + '\n');
  if (miss.length) { console.error('eksik parçalar:', miss.join(' ')); process.exit(1); }
  const a = ['-y', '-v', 'error', '-stats', '-f', 'concat', '-safe', '0', '-i', list];
  if (ses) a.push('-i', path.resolve(ses));
  a.push('-map', '0:v', ...(ses ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '192k'] : []),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', opt('--crf') || '19', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', '-shortest', out);
  execFileSync('ffmpeg', a, { stdio: 'inherit' });
  const nf = execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', out]).toString().trim();
  console.log(`${out}: ${nf} kare (beklenen ${TOTAL})`);
} else {
  console.log('kullanım: render --dir D [--jobs 2] [--only yol|mek] | birlestir --dir D --ses ses.wav -o out.mp4');
}
