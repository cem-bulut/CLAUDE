// films/otomobil_ses.mjs: "Otomobilin Hikâyesi" film sesi (tools/ses/ses.mjs ile, tamamen kodla).
//
//   node films/otomobil_ses.mjs ses.wav
//   ffmpeg -i films/otomobil.mp4 -i ses.wav -c:v copy -c:a aac -b:a 192k -shortest out.mp4
//
// Katmanlar:
//   - Motor: her dönemin kendi karakteri (Cugnot buhar puflaması ve tıslama, Benz tek silindir pat-pat ve zincir,
//     Model T dört silindir takırtı ve korna, 1934 düzgün altılı, 1957 V8 homurtusu, 1974 dört silindir vızıltı,
//     1990 sessiz enjeksiyon, hibrit motor susup elektrik vınlamasına geçer, elektrikli vınlama, gelecek: sentez uğultu).
//     Devir, filmdeki aracın hız eğrisinden (yavaşlayarak durma) hesaplanır.
//   - Yol: lastik/toprak/çakıl gürültüsü hızla.
//   - Ortam: rüzgâr, kuşlar (yankılı), bölüm geçişlerinde hışırtı, bilgi paneli girişinde yumuşak tel tınısı.
//   - Müzik: D majör ambiyans; ped + Karplus-Strong arpej, bölüm başına iki akor (I–V–vi–IV), sonda çözülüş.

import { CHAPTERS, INTRO, CH, OUTRO, FPS } from './otomobil.js';
import * as S from '../tools/ses/ses.mjs';

const { SR, n, rng, clamp, smooth, Biquad, Mix } = S;
const N = CHAPTERS.length, DUR = INTRO + N * CH + OUTRO + 0.1;
const out = process.argv[2] || 'otomobil_ses.wav';
const mx = new Mix(DUR);
const minjerk = t => { t = clamp(t, 0, 1); return t * t * t * (10 - 15 * t + 6 * t * t); };

/* ============================== Araç hız eğrileri (filmle aynı) ============================== */
function motion(i) {
  const ch = CHAPTERS[i], t0 = INTRO + i * CH + 0.15;
  const s = t => {
    const u = clamp((t - t0) / ch.tin, 0, 1);
    return ch.car === 'cugnot' ? ch.din * (u < 0.85 ? u / 0.85 * 0.97 : 0.97 + 0.03 * minjerk((u - 0.85) / 0.15)) : ch.din * (1 - Math.pow(1 - u, 3));
  };
  const v = t => (s(t + 0.02) - s(t - 0.02)) / 0.04;
  return { s, v, t0, tStop: t0 + ch.tin, tA: INTRO + i * CH, tB: i < N - 1 ? INTRO + (i + 1) * CH : DUR };
}

/* ============================== Motor sesleri ============================== */
function carSound(i) {
  const ch = CHAPTERS[i], M = motion(i), len = n(M.tB - M.tA + 0.6), off = M.tA - 0.3;
  const T = k => off + k;                       // yerel zaman → film zamanı
  const v = k => Math.max(0, M.v(T(k))), acc = k => (M.v(T(k) + 0.05) - M.v(T(k) - 0.05)) / 0.1;
  const load = k => clamp(0.35 + acc(k) * 0.1, 0, 1);   // frende gaz kesik
  const parts = [];
  const add = (sig, gain) => parts.push([sig, gain]);
  const surface = ['toprak', 'toprak2'].includes(ch.road) ? 'toprak' : ch.road === 'cakil' ? 'cakil' : 'asfalt';
  switch (ch.car) {
    case 'cugnot': {
      // buhar puflaması: yavaş, iri gürültü darbeleri; durunca kazan tıslaması ve fokurtu
      const chuff = S.engine(len, k => 1.3 + v(k) * 1.2, k => 0.4 + 0.6 * smooth(0.05, 0.4, v(k)), { body: 320, tone: 2600, noise: 1, thump: 0.25, decay: 0.11, seed: 3 });
      for (let k = 0; k < len; k++) chuff[k] *= 0.25 + 0.75 * smooth(0.05, 0.3, v(k / SR));
      add(chuff, 0.55);
      const hiss = S.filt(S.white(len, 5), 'hp', 3500), stopT = M.tStop - off;
      for (let k = 0; k < len; k++) { const t = k / SR; hiss[k] *= 0.03 + 0.5 * Math.exp(-Math.max(0, t - stopT) / 0.9) * (t > stopT ? 1 : 0); }
      add(hiss, 0.35);
      // demir tekerlek ve tahta gıcırtısı: seyrek metalik tıkırtılar
      const r = rng(9), clank = new Float32Array(len), bp = new Biquad('bp', 1800, 6);
      let e = 0; for (let k = 0; k < len; k++) { if (r() < v(k / SR) * 0.0006) e = 1; e *= 0.9985; clank[k] = bp.tick((r() * 2 - 1) * e); }
      add(clank, 0.5);
      break;
    }
    case 'benz': {
      add(S.engine(len, k => 3.2 + v(k) * 0.35, load, { body: 75, tone: 650, noise: 0.5, thump: 1, decay: 0.045, seed: 4 }), 0.9);
      // zincir şıkırtısı
      const r = rng(10), ch2 = new Float32Array(len), bp = new Biquad('bp', 4200, 3);
      for (let k = 0; k < len; k++) ch2[k] = bp.tick(r() < 0.004 + v(k / SR) * 0.003 ? (r() * 2 - 1) : 0) * Math.min(1, v(k / SR) / 2);
      add(ch2, 0.9);
      break;
    }
    case 'modelT': {
      add(S.engine(len, k => 15 + v(k) * 1.6, load, { body: 115, tone: 1100, noise: 0.7, thump: 0.7, decay: 0.016, seed: 5 }), 0.75);
      // gövde takırtısı
      const r = rng(11), rat = new Float32Array(len), bp = new Biquad('bp', 2400, 4);
      let e = 0; for (let k = 0; k < len; k++) { if (r() < 0.0015 + v(k / SR) * 0.0004) e = 0.6 + r() * 0.4; e *= 0.996; rat[k] = bp.tick((r() * 2 - 1) * e); }
      add(rat, 0.25);
      // durunca iki kez puar korna (lastik puarlı pirinç korna)
      const hornAt = M.tStop - off + 0.6;
      for (const [d, dur] of [[0, 0.32], [0.45, 0.5]]) {
        const s0 = n(hornAt + d), L = n(dur);
        const hs = S.osc(L, t => 360 * (1 - 0.12 * t / dur) * (1 + 0.01 * Math.sin(t * 40)), 'saw');
        const f1 = new Biquad('bp', 900, 1.5), f2 = new Biquad('lp', 2200);
        for (let k = 0; k < L && s0 + k < len; k++) { const env = Math.min(1, k / 600) * Math.min(1, (L - k) / 2400); parts.hornBuf ||= new Float32Array(len); parts.hornBuf[s0 + k] += f2.tick(f1.tick(hs[k])) * env; }
      }
      if (parts.hornBuf) add(parts.hornBuf, 0.55);
      break;
    }
    case 'streamline':
      add(S.engine(len, k => 30 + v(k) * 2.0, load, { body: 140, tone: 850, noise: 0.35, thump: 0.9, decay: 0.022, seed: 6 }), 0.6);
      break;
    case 'fins':
      add(S.engine(len, k => 42 + v(k) * 2.4, load, { body: 75, tone: 650, noise: 0.45, thump: 1.0, decay: 0.024, uneven: 0.35, pattern: [1.3, 0.8, 1, 0.9, 1.25, 0.85, 1.05, 0.9], seed: 7 }), 0.85);
      break;
    case 'compact':
      add(S.engine(len, k => 28 + v(k) * 3.4, load, { body: 170, tone: 1500, noise: 0.8, thump: 0.6, decay: 0.014, seed: 8 }), 0.55);
      break;
    case 'sedan90':
      add(S.engine(len, k => 25 + v(k) * 2.8, load, { body: 150, tone: 950, noise: 0.3, thump: 0.8, decay: 0.018, seed: 12 }), 0.4);
      break;
    case 'hybrid': {
      // benzin motoru 6 m/s altında susar; elektrik vınlaması devralır
      const eng = S.engine(len, k => 26 + v(k) * 2.6, load, { body: 150, tone: 950, noise: 0.3, thump: 0.8, decay: 0.018, seed: 13 });
      const sm = S.onePole(0.35);
      for (let k = 0; k < len; k++) eng[k] *= sm(v(k / SR) > 6 ? 1 : 0);
      add(eng, 0.4);
      add(whine(len, v, 520, 95), 0.05);
      break;
    }
    case 'ev':
      add(whine(len, v, 380, 120), 0.09);
      break;
    case 'future': {
      // yumuşak sentez uğultusu (hızla açılan alçak geçiren) + durunca yükselen üç notalı tını
      const L = S.osc(len, k => 110 + v(k) * 9, 'saw'), R = S.osc(len, k => 110.6 + v(k) * 9, 'saw');
      const fl = new Biquad('lp', 300, 0.9), fr = new Biquad('lp', 300, 0.9);
      for (let k = 0; k < len; k++) { const g = 0.3 + 0.7 * smooth(0, 12, v(k / SR)); if (k % 64 === 0) { fl.set(250 + 900 * g); fr.set(250 + 900 * g); } L[k] = fl.tick(L[k]) * g; R[k] = fr.tick(R[k]) * g; }
      const mono = new Float32Array(len); for (let k = 0; k < len; k++) mono[k] = (L[k] + R[k]) * 0.5;
      add(mono, 0.12);
      add(whine(len, v, 600, 60), 0.035);
      const stopK = M.tStop - off + 0.3, chime = new Float32Array(len);
      [S.midi(81), S.midi(85), S.midi(88)].forEach((f, j) => {
        const p = S.pluck(f, 2.0, 0.8, 70 + j), s0 = n(stopK + j * 0.12);
        for (let k = 0; k < p.length && s0 + k < len; k++) chime[s0 + k] += p[k];
      });
      add(chime, 0.25);
      break;
    }
  }
  add(S.roadNoise(len, k => v(k), surface, 20 + i), surface === 'asfalt' ? 0.28 : 0.4);
  // karıştır, bölüm sınırlarında yumuşak geçiş
  const sig = new Float32Array(len);
  for (const [p, g] of parts) for (let k = 0; k < len; k++) sig[k] += p[k] * g;
  const fade = n(0.3);
  for (let k = 0; k < len; k++) sig[k] *= Math.min(1, k / fade, (len - k) / fade);
  // uzaklık: kamera aracın yörüngesinde döner (d, h); yakın plan daha yüksek
  const d0 = Math.hypot((ch.cam.d[0] + ch.cam.d[1]) / 2, (ch.cam.h[0] + ch.cam.h[1]) / 2);
  mx.add(sig, { at: off, gain: 0.9 * 7 / d0, pan: t => 0.18 + 0.12 * Math.sin((t - M.tA) * 0.4), to: 'sfx' });
}

/** Elektrik motoru vınlaması: temel f0 + hızla artan, iki harmonik + evirici ıslığı */
function whine(len, v, f0, k) {
  const sm = S.onePole(0.08), o = new Float32Array(len);
  let p1 = 0, p2 = 0, p3 = 0;
  for (let i = 0; i < len; i++) {
    const vv = sm(v(i / SR)), f = f0 + vv * k;
    p1 += f / SR; p2 += 2.01 * f / SR; p3 += (6200 + vv * 40) / SR;
    const a = 0.25 + 0.75 * smooth(0, 15, vv);
    o[i] = a * (Math.sin(2 * Math.PI * p1) + 0.35 * Math.sin(2 * Math.PI * p2) + 0.08 * Math.sin(2 * Math.PI * p3));
  }
  return o;
}

/* ============================== Ortam ============================== */
function ambience() {
  const len = mx.len;
  // rüzgâr: alçak geçirilmiş pembe gürültü, yavaş salınım; stereo için iki tohum
  for (const [seed, pan] of [[101, -0.6], [102, 0.6]]) {
    const w = S.pink(len, seed), f = new Biquad('lp', 380, 0.6), r = rng(seed);
    let g = 0.5, tg = 0.5;
    for (let i = 0; i < len; i++) { if (i % 24000 === 0) tg = 0.3 + r() * 0.7; g += (tg - g) * 0.00003; w[i] = f.tick(w[i]) * g; }
    mx.add(w, { gain: 0.10, pan });
  }
  // kuşlar: gelecek bölümünde azalır
  const r = rng(77); let t = 0.4;
  const tFut = INTRO + (N - 1) * CH;
  while (t < DUR - 2) {
    const dens = t > tFut ? 0.35 : 1;
    if (r() < dens) mx.add(S.chirp(0.5 + r() * 0.6, Math.floor(r() * 1e6)), { at: t, gain: 0.035 + r() * 0.04, pan: r() * 1.6 - 0.8, to: 'kus' });
    t += 0.6 + r() * 2.2;
  }
  // bölüm geçişi hışırtısı ve bilgi paneli tınısı
  for (let i = 0; i < N; i++) {
    const tA = INTRO + i * CH;
    if (i > 0) mx.add(S.whoosh(0.9, { f0: 250, f1: 3000, seed: 200 + i }), { at: tA - 0.45, gain: 0.10, pan: 0, to: 'muzik' });
    const tp = tA + 30 / FPS;   // panel girişi (f0 + 30)
    const note = S.pluck(S.midi(86), 1.6, 0.7, 300 + i);
    mx.add(note, { at: tp, gain: 0.10, pan: -0.45, to: 'muzik' });
    mx.add(S.pluck(S.midi(93), 1.2, 0.7, 400 + i), { at: tp + 0.07, gain: 0.05, pan: -0.45, to: 'muzik' });
  }
}

/* ============================== Müzik ============================== */
function music() {
  // akorlar (MIDI): D, A/C#, Bm, G
  const CH4 = [[50, 57, 62, 66, 69], [49, 57, 61, 64, 69], [47, 54, 62, 66, 69], [43, 55, 62, 67, 71]];
  const arpTones = c => { const s = c.map(m => m % 12); const o = []; for (let m = 62; m <= 81; m++) if (s.includes(m % 12)) o.push(m); return o; };
  const r = rng(555);
  // giriş: yükselen D ped
  mx.add(S.pad([50, 57, 62, 66, 69, 76].map(S.midi), INTRO + 1.2, { attack: 3.5, release: 1.5, bright: 700 }), { gain: 0.5, to: 'muzik' });
  const half = CH / 2;
  for (let i = 0; i < N; i++) for (let h = 0; h < 2; h++) {
    const k = i * 2 + h, c = CH4[k % 4], t0 = INTRO + i * CH + h * half;
    const prog = i / (N - 1);                      // ilerledikçe daha parlak ve hareketli
    mx.add(S.pad(c.map(S.midi), half + 1.4, { attack: 1.0, release: 1.4, bright: 700 + 900 * prog, seed: 60 + k }), { at: t0 - 0.2, gain: 0.42, to: 'muzik' });
    // bas
    const bass = S.pluck(S.midi(c[0] - 12), half + 0.5, 0.25, 900 + k);
    mx.add(bass, { at: t0, gain: 0.35, pan: 0, to: 'muzik' });
    // arpej: sekizlikler, yukarı-aşağı
    const tones = arpTones(c), steps = 8, dt = half / steps;
    for (let s = 0; s < steps; s++) {
      if (i < 1 && s % 2) continue;                // ilk bölüm seyrek
      const idx = s < steps / 2 ? s : steps - s;
      const m = tones[Math.min(tones.length - 1, Math.floor(idx * tones.length / (steps / 2 + 1)) + (prog > 0.5 ? 2 : 0))];
      mx.add(S.pluck(S.midi(m), 1.8, 0.45 + 0.3 * prog, 1000 + k * 16 + s), { at: t0 + s * dt + (r() - 0.5) * 0.015, gain: 0.11 * (s % 4 === 0 ? 1.25 : 1), pan: (s % 2 ? 0.35 : -0.35), to: 'muzik' });
    }
  }
  // kapanış: D'ye çözülüş, uzun ped ve yükselen arpej
  const tO = INTRO + N * CH;
  mx.add(S.pad([38, 50, 57, 62, 66, 69, 74].map(S.midi), OUTRO + 0.1, { attack: 1.2, release: 4.0, bright: 1200, seed: 99 }), { at: tO, gain: 0.55, to: 'muzik' });
  [62, 66, 69, 74, 78, 81, 86].forEach((m, j) => mx.add(S.pluck(S.midi(m), 3.5, 0.6, 2000 + j), { at: tO + 0.8 + j * 0.32, gain: 0.12, pan: (j % 2 ? 0.3 : -0.3), to: 'muzik' }));
}

const t0 = Date.now();
for (let i = 0; i < N; i++) carSound(i);
ambience();
music();
// efekt yolu EQ: 40 Hz altını kes, alçak uğultuyu biraz bastır (V8 ve gövde darbeleri karışımı boğmasın)
for (const ch of ['L', 'R']) {
  const b = mx.buses.sfx[ch], f1 = new Biquad('hp', 40, 0.7), f2 = new Biquad('lowshelf', 130, 0.7, -6);
  for (let k = 0; k < b.length; k++) b[k] = f2.tick(f1.tick(b[k]));
}
mx.reverb('sfx', { wet: 0.12, size: 0.6, damp: 0.5 });
mx.reverb('kus', { wet: 0.5, size: 1.2, damp: 0.3 });
mx.reverb('muzik', { wet: 0.35, size: 1.3, damp: 0.45 });
// baş ve son kararması
const fi = n(0.8), fo = n(2.2);
for (let k = 0; k < mx.len; k++) { const g = Math.min(1, k / fi, (mx.len - k) / fo); mx.L[k] *= g; mx.R[k] *= g; }
// ana EQ: 35 Hz altı (duyulmayan, tepe payını yiyen) kesilir; 100 Hz çevresi hafif bastırılır
for (const ch of ['L', 'R']) {
  const b = mx[ch], f1 = new Biquad('hp', 35, 0.7), f2 = new Biquad('hp', 35, 0.7), f3 = new Biquad('lowshelf', 110, 0.7, -4);
  for (let k = 0; k < b.length; k++) b[k] = f3.tick(f2.tick(f1.tick(b[k])));
}
const pk = mx.master({ peakDb: -1.0, drive: 1.6 });
mx.writeWav(out);
console.log(`${out}: ${DUR.toFixed(1)} sn, tepe ${pk.toFixed(2)} (normalleştirildi), ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
