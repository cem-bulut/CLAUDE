// films/otomobil_ses.mjs: "Otomobilin Hikâyesi" film sesi (tools/ses/ses.mjs ile, tamamen kodla) + anlatım.
// Kurgu zaman çizelgesinde (otomobil_kurgu.js) üretilir: yol bölümlerinin sesi yol filmi zamanında üretilip kesilir,
// mekanizma bölümlerinin sesi aynı çizelgeden (otomobil_mekzaman.js) krank açısıyla eşzamanlı üretilir,
// müzik kesintisiz, anlatım kayıtları (films/ses/anlatim/*.mp3, ffmpeg ile çözülür) üstte; müzik ve efekt anlatım
// sırasında kısılır (ducking).
//
//   node films/otomobil_ses.mjs ses.wav
//   node tools/ses/kurgu.mjs   (görüntüyü birleştirip bu sesi ekler)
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
import { EDIT, TOTAL, NARRATION, MEK_PRE, mekStart, mekLen, roadC0, editTime } from './otomobil_kurgu.js';
import { sched, sm as smt, ramp } from './otomobil_mekzaman.js';
import * as S from '../tools/ses/ses.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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
  // motor: devir (dev/sn) hızdan; krank açısı tümlenir, her silindir kendi açısında ateşler
  const eng = (rps, o, gain) => { const th = S.thetaFromRps(len, k => rps(v(k))); add(S.normRms(S.motor(len, th, load, o), -22), gain); };
  const I4 = [0, 180, 540, 360];
  switch (ch.car) {
    case 'cugnot': {
      // buhar puflaması: her piston vuruşunda bir egzoz buharı; durunca kazan tıslaması
      const times = []; { let s = 0; for (let k = 0; k < len; k += 480) { s += v(k / SR) * 0.01 * 1.1; if (s >= 1) { s -= 1; times.push(k / SR); } } }
      add(S.normRms(S.steamChuff(len, times, { seed: 3 }), -22), 0.55);
      const hiss = S.filt(S.white(len, 5), 'hp', 3500), stopT = M.tStop - off;
      for (let k = 0; k < len; k++) { const t = k / SR; hiss[k] *= 0.03 + 0.5 * Math.exp(-Math.max(0, t - stopT) / 0.9) * (t > stopT ? 1 : 0); }
      add(hiss, 0.35);
      const r = rng(9), clank = new Float32Array(len), bp = new Biquad('bp', 1800, 6);
      let e = 0; for (let k = 0; k < len; k++) { if (r() < v(k / SR) * 0.0006) e = 1; e *= 0.9985; clank[k] = bp.tick((r() * 2 - 1) * e); }
      add(clank, 0.5);
      break;
    }
    case 'benz': {
      eng(v => 4.2 + v * 0.7, { fire: [0], pipe: [0.7], muffler: 700, body: 90, bang: 0.9, decay: 0.05, intake: 0.4, tick: 0.35, seed: 4 }, 0.9);
      const r = rng(10), ch2 = new Float32Array(len), bp = new Biquad('bp', 4200, 3);
      for (let k = 0; k < len; k++) ch2[k] = bp.tick(r() < 0.004 + v(k / SR) * 0.003 ? (r() * 2 - 1) : 0) * Math.min(1, v(k / SR) / 2);
      add(ch2, 0.9);
      break;
    }
    case 'modelT': {
      eng(v => 7.5 + v * 0.8, { fire: I4, pipe: [1.6], muffler: 1000, body: 130, bang: 0.6, decay: 0.03, tick: 0.3, rough: 0.2, cylVar: 0.2, seed: 5 }, 0.75);
      const r = rng(11), rat = new Float32Array(len), bp = new Biquad('bp', 2400, 4);
      let e = 0; for (let k = 0; k < len; k++) { if (r() < 0.0015 + v(k / SR) * 0.0004) e = 0.6 + r() * 0.4; e *= 0.996; rat[k] = bp.tick((r() * 2 - 1) * e); }
      add(rat, 0.25);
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
    case 'streamline':   // düz altı: 120°'de bir, pürüzsüz
      eng(v => 10 + v * 0.67, { fire: [0, 480, 240, 600, 120, 360], pipe: [2.8], muffler: 650, body: 150, bang: 0.3, decay: 0.022, tick: 0.12, rough: 0.06, seed: 6 }, 0.6);
      break;
    case 'fins':         // çapraz krank V8: iki egzoz sırasına düzensiz düşen darbeler → homurtu
      eng(v => 10.5 + v * 0.6, { fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [1, 0, 0, 1, 0, 1, 1, 0].map((b, k) => [1, 8, 4, 3, 6, 5, 7, 2][k] % 2), pipe: [2.3, 2.6], muffler: 520, body: 85, bang: 0.6, decay: 0.03, tick: 0.1, rough: 0.1, cylVar: 0.15, seed: 7 }, 0.85);
      break;
    case 'compact':      // küçük dört silindir: sert, vızıltılı
      eng(v => 14 + v * 1.7, { fire: I4, pipe: [1.9], muffler: 1500, body: 210, bang: 0.25, decay: 0.014, tick: 0.25, rough: 0.12, seed: 8 }, 0.55);
      break;
    case 'sedan90':
      eng(v => 12.5 + v * 1.4, { fire: I4, pipe: [2.6], muffler: 780, body: 170, bang: 0.2, decay: 0.016, tick: 0.08, rough: 0.05, seed: 12 }, 0.4);
      break;
    case 'hybrid': {
      // benzin motoru 6 m/s altında susar; elektrik vınlaması devralır
      const th = S.thetaFromRps(len, k => 13 + v(k) * 1.3);
      const e = S.normRms(S.motor(len, th, load, { fire: I4, pipe: [2.6], muffler: 800, body: 170, bang: 0.15, decay: 0.016, tick: 0.06, rough: 0.05, seed: 13 }), -22);
      const sm = S.onePole(0.35);
      for (let k = 0; k < len; k++) e[k] *= sm(v(k / SR) > 6 ? 1 : 0);
      add(e, 0.4);
      add(whine(len, v, 520, 95), 0.05);
      break;
    }
    case 'ev':
      add(whine(len, v, 380, 120), 0.09);
      break;
    case 'future': {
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
}


/* ============================== Mekanizma bölümleri ============================== */
// Yerel zaman t = 0 anlatımın başı; bölüm −MEK_PRE'de başlar. Kurgudaki yeri: editTime('mek', mekStart(i)).
function mekSound(i) {
  const Sx = sched(i), segSec = mekLen(i) / FPS, len = n(segSec), at0 = -MEK_PRE;
  const tEd = editTime('mek', mekStart(i));
  const T = k => at0 + k / SR;
  const out = new Float32Array(len), add = (sig, g) => { for (let k = 0; k < len; k++) out[k] += sig[k] * g; };
  const gate = (sig, fn) => { for (let k = 0; k < len; k++) sig[k] *= fn(T(k)); return sig; };
  const at = (t, sig, g = 1) => { const s0 = Math.round((t - at0) * SR); for (let k = 0; k < sig.length && s0 + k < len; k++) if (s0 + k >= 0) out[s0 + k] += sig[k] * g; };
  const noiseBand = (f, q, seed) => S.filt(S.white(len, seed), 'bp', f, q);
  const crossings = (fn, step = 0.002) => { const L = []; let p = fn(at0); for (let t = at0 + step; t < at0 + segSec; t += step) { const c = fn(t); if (Math.floor(c) > Math.floor(p)) L.push(t); p = c; } return L; };
  const click = (f = 2600, sec = 0.05, seed = 1) => { const c = S.filt(S.white(n(sec), seed), 'bp', f, 3); for (let k = 0; k < c.length; k++) c[k] *= Math.exp(-k / (sec * SR * 0.2)); return c; };
  const motorOf = (o, load = () => 0.7) => S.normRms(S.motor(len, Sx.theta, load, { at: at0, ...o }), -22);
  const I4 = { fire: [0, 180, 540, 360], pipe: [2.0], muffler: 900, body: 170, bang: 0.45, decay: 0.03, tick: 0.25, intake: 0.4 };
  switch (i) {
    case 0: {                                               // Cugnot
      const times = crossings(t => Sx.strokes(t));
      const ch = S.steamChuff(len, times.map(t => t - at0), { strength: k => Sx.pres(k + at0), seed: 5, f: 900 });
      add(S.normRms(ch, -20), 0.9);
      for (const t of times) at(t + 0.45, click(2200, 0.06, Math.round(t * 100)), 0.35);       // cırcır dili
      const hiss = noiseBand(4200, 0.8, 7); add(gate(hiss, t => 0.02 + 0.4 * smt(t, Sx.tStop, Sx.tStop + 0.3) * Math.exp(-Math.max(0, t - Sx.tStop - 0.3) / 1.6)), 0.6);
      const fire = S.filt(S.brown(len, 9), 'lp', 500); const r = rng(13); let e = 0;
      for (let k = 0; k < len; k++) { if (r() < 0.0004) e = 0.5 + r(); e *= 0.9993; fire[k] = fire[k] * 0.3 + e * (r() * 2 - 1) * 0.2; }
      add(S.filt(fire, 'bp', 1400, 0.7), 0.25);                                                  // ateş çıtırtısı
      break;
    }
    case 1: {                                               // Benz: tek çevrim, sonra pat-pat
      add(motorOf({ fire: [0], pipe: [0.7], muffler: 700, body: 90, bang: 1.1, decay: 0.08, intake: 0.2, tick: 0.5, seed: 4 }, () => 1), 1.0);
      add(gate(noiseBand(900, 0.8, 3), t => 0.25 * smt(t, Sx.tI, Sx.tI + 0.3) * (1 - smt(t, Sx.tIe - 0.3, Sx.tIe))), 1);   // emme
      add(gate(noiseBand(2600, 0.7, 4), t => 0.22 * smt(t, Sx.tE0 + 0.3, Sx.tE0 + 0.6) * (1 - smt(t, Sx.tEe - 0.3, Sx.tEe))), 1); // egzoz
      at(Sx.tSp - 0.01, click(6000, 0.03, 9), 0.6);                                                // kıvılcım
      const r = rng(10), ch2 = new Float32Array(len), bp = new Biquad('bp', 4200, 3);
      for (let k = 0; k < len; k++) { const w = smt(T(k), Sx.tEe, Sx.tEe + 1.2); ch2[k] = bp.tick(r() < 0.006 * w ? (r() * 2 - 1) : 0); }
      add(ch2, 1.0);                                                                                  // kayış/zincir
      break;
    }
    case 2: {                                               // Model T
      add(motorOf({ ...I4, pipe: [1.6], muffler: 1000, body: 130, bang: 0.7, decay: 0.05, rough: 0.15, cylVar: 0.2, seed: 5 }), 0.9);
      add(gate(noiseBand(3200, 2, 6), t => 0.12 * smt(t, Sx.tB, Sx.tB + 0.7)), 1);                 // bant sürtünmesi
      const gw = S.osc(len, t => Sx.w(t + at0) / (2 * Math.PI) * 30 * 12 / 2, 'sin');             // dişli uğultusu
      add(gate(gw, t => 0.03 * smt(t, Sx.tB, Sx.tB + 0.8)), 1);
      break;
    }
    case 3: {                                               // akım çizgisi + fren
      const air = noiseBand(700, 0.5, 8), air2 = noiseBand(2200, 0.6, 9);
      const af = t => 1 - smt(t, Sx.tA - 0.6, Sx.tA + 0.4);
      add(gate(air, t => 0.35 * af(t) * (0.8 + 0.2 * Math.sin(t * 1.7))), 1); add(gate(air2, t => 0.12 * af(t)), 1);
      add(S.roadNoise(len, k => Sx.v(k + at0) * (1 - af(k + at0) * 0.6), 'asfalt', 31), 0.5);
      at(Sx.tPedal, click(1200, 0.08, 3), 0.5);
      add(gate(noiseBand(4200, 1.5, 10), t => 0.1 * smt(t, Sx.tLine - 0.2, Sx.tLine + 0.2) * (1 - smt(t, Sx.tDrum + 0.5, Sx.tDrum + 1.2))), 1);  // hidrolik akış
      add(S.squeal(len, k => { const t = k + at0; return 0.05 * smt(t, Sx.tDrum, Sx.tDrum + 0.4) * Math.min(1, Sx.v(t) / 3); }, { f: 2100, seed: 3 }), 1);
      break;
    }
    case 4: {                                               // V8
      add(motorOf({ fire: Sx.fire, bank: Sx.bank, pipe: [2.3, 2.6], muffler: 520, body: 85, bang: 0.7, decay: 0.05, tick: 0.2, rough: 0.08, cylVar: 0.15, seed: 7 }), 1.0);
      add(gate(noiseBand(1300, 1, 11), t => 0.12 * smt(t, Sx.tCarb - 0.2, Sx.tCarb + 0.6)), 1);    // karbüratör emişi
      break;
    }
    case 5: {                                               // önden çekiş
      add(motorOf({ ...I4, pipe: [1.9], muffler: 1400, body: 210, bang: 0.35, seed: 8 }), 0.8);
      const turn = t => smt(t, Sx.tTurn - 0.4, Sx.tTurn + 0.6) * (1 - smt(t, Sx.tFlat + 0.5, Sx.tFlat + 1.5));
      add(gate(S.osc(len, t => 620 + 30 * Math.sin(t * 2), 'sin'), t => 0.02 + 0.03 * turn(t)), 1); // diferansiyel uğultusu
      add(S.roadNoise(len, k => 4 + 2 * turn(k + at0), 'asfalt', 32), 0.25);
      break;
    }
    case 6: {                                               // ABS + enjeksiyon
      add(S.roadNoise(len, k => Sx.vCar(k + at0) * (1 - 0.5 * Sx.abs(k + at0).slip), 'asfalt', 33), 0.6);
      add(S.squeal(len, k => { const a = Sx.abs(k + at0); return 0.12 * ramp(a.slip, 0.35, 0.85); }, { f: 980, seed: 4 }), 1);
      // modülatör valfi: her yarım çevrimde tık; pompa vızıltısı
      for (let t = Sx.tA0; t < Sx.tA1; t += 0.2) at(t, click(t % 0.4 < 0.2 ? 1800 : 1300, 0.05, Math.round(t * 50)), 0.5);
      const pump = S.filt(S.osc(len, () => 52, 'saw'), 'bp', 300, 1.5);
      add(gate(pump, t => 0.15 * smt(t, Sx.tA0, Sx.tA0 + 0.1) * (1 - smt(t, Sx.tA1 - 0.2, Sx.tA1))), 1);
      add(gate(motorOf({ ...I4, pipe: [2.6], muffler: 800, bang: 0.25, tick: 0.05, seed: 12 }), t => 0.25 + 0.75 * smt(t, Sx.tFuel - 0.6, Sx.tFuel)), 0.6);
      // enjektör tıkları: her silindirin emme başında (θ ≡ fire + 380)
      for (const f of Sx.fire) for (const t of crossings(t => (Sx.theta(t) - f - 380) / 720)) if (t > Sx.tFuel - 0.2) at(t, click(7000, 0.012, Math.round(t * 333)), 0.5);
      break;
    }
    case 7: {                                               // hibrit
      add(S.normRms(S.eMotor(len, t => Sx.vCar(t) / 0.31 / (2 * Math.PI) * 9 + 4, { at: at0, poles: 4, level: t => smt(t, Sx.t1 - 0.2, Sx.t1 + 0.3) * Math.min(1, 0.2 + Sx.vCar(t) / 6) }), -24), 0.5);
      add(gate(motorOf({ ...I4, pipe: [2.6], muffler: 800, bang: 0.3, tick: 0.08, seed: 13 }), t => Sx.eOn(t)), 0.7);
      add(S.roadNoise(len, k => Sx.vCar(k + at0), 'asfalt', 34), 0.35);
      break;
    }
    case 8: {                                               // elektrikli
      at(Sx.tInv, click(900, 0.09, 5), 0.6);                                                       // kontaktör
      add(gate(S.osc(len, () => 100, 'sin'), t => 0.015 * smt(t, -1, 0)), 1);                       // batarya uğultusu
      add(S.normRms(S.eMotor(len, t => 30 + 55 * Sx.w(t), { at: at0, poles: 3, level: t => smt(t, Sx.tS - 0.3, Sx.tS + 0.3) }), -24), 0.6);
      break;
    }
    case 9: {                                               // otonom
      const lid = noiseBand(1500, 4, 15); add(gate(lid, t => 0.15 * smt(t, Sx.tL, Sx.tL + 0.4) * (0.7 + 0.3 * Math.sin(t * 2 * Math.PI * Sx.lidarHz * 2))), 1);
      add(gate(S.osc(len, () => 140, 'sin'), t => 0.01 * smt(t, Sx.tL, Sx.tL + 0.4)), 1);
      for (let k = 0; k < 3; k++) for (let m = 0; m < 40; m++) { const t = (m - k / 3) / Sx.pulseHz; if (t > Sx.tRadar - 0.3 && t < Sx.tAI + 0.5) at(t, S.blip(2400, 0.09), 0.1); }
      for (let k = 0; k < 3; k++) at(Sx.tCam + k * 0.22, click(4000, 0.025, 20 + k), 0.4);
      [76, 81, 83, 88].forEach((m, k) => at(Sx.tAI + k * 0.11, S.blip(S.midi(m), 0.18, { drop: 0 }), 0.12));
      at(Sx.tPath - 0.3, S.whoosh(1.2, { f0: 400, f1: 3500, seed: 77 }), 0.25);
      add(S.roadNoise(len, () => 1.5, 'asfalt', 35), 0.2);
      break;
    }
  }
  // stüdyo oda tonu ve bölüm başı/sonu geçişi
  const room = S.filt(S.brown(len, 50 + i), 'lp', 300); add(room, 0.02);
  const fd = n(0.4); for (let k = 0; k < len; k++) out[k] *= Math.min(1, k / fd, (len - k) / fd);
  ed.add(out, { at: tEd, gain: 0.8, pan: 0.05, to: 'mek' });
}

/* ============================== Müzik (kurgu zamanında) ============================== */
const CH4 = [[50, 57, 62, 66, 69], [49, 57, 61, 64, 69], [47, 54, 62, 66, 69], [43, 55, 62, 67, 71]];
function music() {
  const arpTones = c => { const s = c.map(m => m % 12); const o = []; for (let m = 62; m <= 81; m++) if (s.includes(m % 12)) o.push(m); return o; };
  const r = rng(555), half = CH / 2;
  ed.add(S.pad([50, 57, 62, 66, 69, 76].map(S.midi), INTRO + 1.2, { attack: 3.5, release: 1.5, bright: 700 }), { gain: 0.5, to: 'muzik' });
  for (let i = 0; i < N; i++) {
    const tA = editTime('yol', roadC0(i)), prog = i / (N - 1);
    if (i > 0) ed.add(S.whoosh(0.9, { f0: 250, f1: 3000, seed: 200 + i }), { at: tA - 0.25, gain: 0.10, to: 'muzik' });
    const tp = tA + 30 / FPS;
    ed.add(S.pluck(S.midi(86), 1.6, 0.7, 300 + i), { at: tp, gain: 0.10, pan: -0.45, to: 'muzik' });
    ed.add(S.pluck(S.midi(93), 1.2, 0.7, 400 + i), { at: tp + 0.07, gain: 0.05, pan: -0.45, to: 'muzik' });
    for (let h = 0; h < 2; h++) {
      const k = i * 2 + h, c = CH4[k % 4], t0 = tA + h * half;
      ed.add(S.pad(c.map(S.midi), half + 1.4, { attack: 1.0, release: 1.4, bright: 700 + 900 * prog, seed: 60 + k }), { at: t0 - 0.2, gain: 0.42, to: 'muzik' });
      ed.add(S.pluck(S.midi(c[0] - 12), half + 0.5, 0.25, 900 + k), { at: t0, gain: 0.35, to: 'muzik' });
      const tones = arpTones(c), steps = 8, dt = half / steps;
      for (let s = 0; s < steps; s++) {
        if (i < 1 && s % 2) continue;
        const idx = s < steps / 2 ? s : steps - s;
        const m = tones[Math.min(tones.length - 1, Math.floor(idx * tones.length / (steps / 2 + 1)) + (prog > 0.5 ? 2 : 0))];
        ed.add(S.pluck(S.midi(m), 1.8, 0.45 + 0.3 * prog, 1000 + k * 16 + s), { at: t0 + s * dt + (r() - 0.5) * 0.015, gain: 0.11 * (s % 4 === 0 ? 1.25 : 1), pan: (s % 2 ? 0.35 : -0.35), to: 'muzik' });
      }
    }
    // mekanizma bölümü: aynı tonda, sakin ped ve seyrek, yüksek perdeden "saat" notaları
    const tM = editTime('mek', mekStart(i)), dM = mekLen(i) / FPS, blk = 4.4;
    ed.add(S.whoosh(0.8, { f0: 1800, f1: 300, seed: 500 + i }), { at: tM - 0.4, gain: 0.07, to: 'muzik' });
    for (let b = 0; b * blk < dM; b++) {
      const c = CH4[(i * 2 + 1 + b) % 4], d = Math.min(blk, dM - b * blk);
      ed.add(S.pad(c.map(m => S.midi(m - 12 * (m > 60 ? 0 : 0))), d + 1.6, { attack: 1.6, release: 1.6, bright: 500 + 300 * prog, seed: 700 + i * 10 + b }), { at: tM + b * blk - 0.3, gain: 0.3, to: 'muzik' });
      const tones = arpTones(c);
      for (let s = 0; s < 4; s++) ed.add(S.pluck(S.midi(tones[(s * 3 + b) % tones.length] + 12), 2.2, 0.5, 3000 + i * 50 + b * 4 + s), { at: tM + b * blk + s * blk / 4 + 0.15, gain: 0.045, pan: s % 2 ? 0.5 : -0.5, to: 'muzik' });
    }
  }
  const tO = editTime('yol', roadC0(N));
  ed.add(S.pad([38, 50, 57, 62, 66, 69, 74].map(S.midi), OUTRO + 0.1, { attack: 1.2, release: 4.0, bright: 1200, seed: 99 }), { at: tO, gain: 0.55, to: 'muzik' });
  [62, 66, 69, 74, 78, 81, 86].forEach((m, j) => ed.add(S.pluck(S.midi(m), 3.5, 0.6, 2000 + j), { at: tO + 0.8 + j * 0.32, gain: 0.12, pan: (j % 2 ? 0.3 : -0.3), to: 'muzik' }));
}

/* ============================== Anlatım ============================== */
const HERE = path.dirname(fileURLToPath(import.meta.url));
function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4).slice();
}
function narration() {
  const v = ed.bus('ses'), hp = new Biquad('hp', 80, 0.7);
  for (const { id, t } of NARRATION) {
    const x = decode(path.join(HERE, 'ses/anlatim', id + '.mp3'));
    for (let k = 0; k < x.length; k++) x[k] = hp.tick(x[k]);
    ed.add(x, { at: t, gain: S.dbToGain(20 - 14), to: 'ses' });        // ≈ −20 dB → −14 dB RMS
  }
  // anlatım zarfı: hızlı yükselen, yavaş sönen
  const env = new Float32Array(ed.len); let e = 0;
  const up = 1 - Math.exp(-1 / (0.03 * SR)), dn = 1 - Math.exp(-1 / (0.5 * SR));
  for (let k = 0; k < ed.len; k++) { const a = Math.abs(v.L[k]) > 0.004 ? 1 : 0; e += (a - e) * (a > e ? up : dn); env[k] = e; }
  // tutma: sözcük arası boşluklarda kısma geri açılmasın
  let hold = 0; for (let k = 0; k < ed.len; k++) { if (env[k] > 0.5) hold = n(0.35); else if (hold > 0) { hold--; env[k] = Math.max(env[k], 0.5); } }
  return env;
}

/* ============================== Ana akış ============================== */
const t00 = Date.now();
for (let i = 0; i < N; i++) carSound(i);
ambience();
for (const ch of ['L', 'R']) {
  const b = mx.buses.sfx[ch], f1 = new Biquad('hp', 40, 0.7), f2 = new Biquad('lowshelf', 130, 0.7, -6);
  for (let k = 0; k < b.length; k++) b[k] = f2.tick(f1.tick(b[k]));
}
mx.reverb('sfx', { wet: 0.12, size: 0.6, damp: 0.5 });
mx.reverb('kus', { wet: 0.5, size: 1.2, damp: 0.3 });

const ED = TOTAL / FPS + 0.3, ed = new Mix(ED);
// yol filmi sesini kurguya kes-yapıştır (12 ms kenar yumuşatma)
{
  const yl = ed.bus('yol'), xf = n(0.012);
  for (const e of EDIT) if (e.src === 'yol') {
    const s0 = Math.round((e.a - 1) / FPS * SR), s1 = Math.round(e.b / FPS * SR), d0 = Math.round(e.at / FPS * SR), L = s1 - s0;
    for (let k = 0; k < L; k++) { const g = Math.min(1, (k + 1) / xf, (L - k) / xf); if (d0 + k < ed.len && s0 + k < mx.len) { yl.L[d0 + k] += mx.L[s0 + k] * g; yl.R[d0 + k] += mx.R[s0 + k] * g; } }
  }
}
for (let i = 0; i < N; i++) mekSound(i);
for (const ch of ['L', 'R']) { const b = ed.buses.mek[ch], f1 = new Biquad('hp', 40, 0.7), f2 = new Biquad('lowshelf', 130, 0.7, -5); for (let k = 0; k < b.length; k++) b[k] = f2.tick(f1.tick(b[k])); }
music();
const duck = narration();
// kısma: müzik −10 dB, efekt −5 dB anlatım sırasında
for (const [name, db] of [['muzik', -10], ['yol', -5], ['mek', -4]]) {
  const b = ed.buses[name], lo = S.dbToGain(db);
  for (let k = 0; k < ed.len; k++) { const g = 1 + (lo - 1) * duck[k]; b.L[k] *= g; b.R[k] *= g; }
}
if (process.env.SES_RAPOR) {      // anlatım / arka plan oranı (dB), her kayıt için
  const rms = (b, a, z) => { let q = 0; for (let k = a; k < z; k++) q += b[k] * b[k]; return Math.sqrt(q / Math.max(1, z - a)); };
  for (const { id, t } of NARRATION) {
    const a = n(t), z = Math.min(ed.len, a + n(5));
    const v = rms(ed.buses.ses.L, a, z), bg = Math.hypot(rms(ed.buses.muzik.L, a, z), rms(ed.buses.yol.L, a, z), rms(ed.buses.mek.L, a, z));
    console.error(id.padEnd(6), 'anlatım', (20 * Math.log10(v)).toFixed(1), 'arka', (20 * Math.log10(bg)).toFixed(1), 'fark', (20 * Math.log10(v / bg)).toFixed(1),
      'müzik', (20 * Math.log10(rms(ed.buses.muzik.L, a, z))).toFixed(1), 'efekt', (20 * Math.log10(Math.hypot(rms(ed.buses.yol.L, a, z), rms(ed.buses.mek.L, a, z)))).toFixed(1));
  }
}
ed.reverb('mek', { wet: 0.1, size: 0.5, damp: 0.5 });
ed.reverb('muzik', { wet: 0.35, size: 1.3, damp: 0.45 });
ed.reverb('ses', { wet: 0.04, size: 0.4, damp: 0.6 });
for (const ch of ['L', 'R']) { const b = ed.buses.yol[ch]; for (let k = 0; k < ed.len; k++) ed[ch][k] += b[k]; }
const fi = n(0.8), fo = n(2.2);
for (let k = 0; k < ed.len; k++) { const g = Math.min(1, k / fi, (ed.len - k) / fo); ed.L[k] *= g; ed.R[k] *= g; }
for (const ch of ['L', 'R']) {
  const b = ed[ch], f1 = new Biquad('hp', 35, 0.7), f2 = new Biquad('hp', 35, 0.7), f3 = new Biquad('lowshelf', 110, 0.7, -4);
  for (let k = 0; k < b.length; k++) b[k] = f3.tick(f2.tick(f1.tick(b[k])));
}
const pk = ed.master({ peakDb: -1.0, drive: 1.15 });
ed.writeWav(out);
console.log(`${out}: ${ED.toFixed(1)} sn, tepe ${pk.toFixed(2)} (normalleştirildi), ${((Date.now() - t00) / 1000).toFixed(1)} sn`);
