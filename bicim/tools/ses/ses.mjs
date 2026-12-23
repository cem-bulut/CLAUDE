// tools/ses/ses.mjs: Biçim filmleri için betikle ses üretimi (bağımlılıksız, Node).
//
//   import { Mix, noise, Biquad, ... } from '../tools/ses/ses.mjs';
//   const mx = new Mix(100);                       // 100 sn, 48 kHz stereo
//   mx.add(sig, { at: 2.0, gain: 0.5, pan: -0.3 }) // sig: Float32Array (mono) ya da [L, R]
//   mx.reverb(...); mx.writeWav('ses.wav');
//
// Yapı taşları: gürültü (beyaz/pembe/kahverengi), biquad süzgeçler, osilatörler, zarflar, Karplus-Strong tel,
// Schroeder yankısı, eşit güçte kaydırma, yumuşak sınırlayıcı. Tüm üreteçler saniye tabanlıdır (SR'den bağımsız).

import fs from 'node:fs';

export const SR = 48000;

/** Tekrarlanabilir rastgele sayı (mulberry32) */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dbToGain = db => Math.pow(10, db / 20);
export const n = sec => Math.max(1, Math.round(sec * SR));

/* ============================== Gürültü ============================== */
export function white(len, seed = 1) { const r = rng(seed), o = new Float32Array(len); for (let i = 0; i < len; i++) o[i] = r() * 2 - 1; return o; }
/** Pembe gürültü (Paul Kellet süzgeci) */
export function pink(len, seed = 2) {
  const r = rng(seed), o = new Float32Array(len); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
    o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return o;
}
/** Kahverengi gürültü (tümlev, sızıntılı) */
export function brown(len, seed = 3) { const r = rng(seed), o = new Float32Array(len); let y = 0; for (let i = 0; i < len; i++) { y = (y + (r() * 2 - 1) * 0.02) * 0.998; o[i] = y * 3.5; } return o; }

/* ============================== Süzgeçler ============================== */
/** RBJ biquad. type: lp, hp, bp, notch, peak, lowshelf, highshelf. Frekans/Q her örnekte değiştirilebilir (set). */
export class Biquad {
  constructor(type = 'lp', f = 1000, q = 0.707, gainDb = 0) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q, gainDb); }
  set(f, q = this.q, gainDb = this.g ?? 0) {
    this.f = f; this.q = q; this.g = gainDb;
    const w = 2 * Math.PI * clamp(f, 10, SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, gainDb / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (this.type) {
      case 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'notch': b0 = 1; b1 = -2 * c; b2 = 1; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'peak': b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
      case 'lowshelf': { const sq = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * c + sq); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - sq); a0 = (A + 1) + (A - 1) * c + sq; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - sq; break; }
      case 'highshelf': { const sq = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * c + sq); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sq); a0 = (A + 1) - (A - 1) * c + sq; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sq; break; }
      default: b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  tick(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
  run(buf) { const o = new Float32Array(buf.length); for (let i = 0; i < buf.length; i++) o[i] = this.tick(buf[i]); return o; }
}
export const filt = (buf, type, f, q = 0.707, g = 0) => new Biquad(type, f, q, g).run(buf);
/** Tek kutuplu yumuşatıcı (zarf izleme, parametre yumuşatma) */
export const onePole = (sec) => { const k = 1 - Math.exp(-1 / (sec * SR)); let y = 0; return x => (y += (x - y) * k); };

/* ============================== Osilatörler ============================== */
/** Frekans eğrisi f(t) (Hz) ile faz biriktiren osilatör. shape: sin, saw, square, tri. Bant sınırlı değil: alçak geçiren ile kullanın. */
export function osc(len, fOf, shape = 'sin', phase0 = 0) {
  const o = new Float32Array(len); let ph = phase0;
  for (let i = 0; i < len; i++) {
    const f = typeof fOf === 'function' ? fOf(i / SR) : fOf; ph += f / SR; ph -= Math.floor(ph);
    o[i] = shape === 'saw' ? 2 * ph - 1 : shape === 'square' ? (ph < 0.5 ? 1 : -1) : shape === 'tri' ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(2 * Math.PI * ph);
  }
  return o;
}

/** ADSR benzeri üstel zarf: atak (sn), bozunma süresi sabiti (sn) */
export function envAD(len, attack, decay) {
  const o = new Float32Array(len), na = Math.max(1, attack * SR);
  for (let i = 0; i < len; i++) o[i] = i < na ? i / na : Math.exp(-(i - na) / (decay * SR));
  return o;
}

/** Karplus-Strong tel (harp/gitar): frekans, süre, parlaklık (0..1), seed */
export function pluck(freq, sec, bright = 0.5, seed = 7) {
  const len = n(sec), o = new Float32Array(len), r = rng(seed);
  const D = SR / freq, Di = Math.floor(D), frac = D - Di, buf = new Float32Array(Di + 2);
  let lp = 0;
  for (let i = 0; i < buf.length; i++) { const w = r() * 2 - 1; lp += (w - lp) * (0.25 + 0.7 * bright); buf[i] = lp; }
  let idx = 0; const decay = 0.996 + 0.0035 * bright;
  for (let i = 0; i < len; i++) {
    const a = buf[idx % buf.length], b = buf[(idx + 1) % buf.length];
    const y = a * (1 - frac) + b * frac;
    o[i] = y;
    buf[idx % buf.length] = decay * 0.5 * (a + b);
    idx++;
  }
  // tını yumuşatma ve atak tıkırtısını alma
  const f = new Biquad('lp', freq * (4 + 10 * bright), 0.6); for (let i = 0; i < len; i++) o[i] = f.tick(o[i]) * Math.min(1, i / 48);
  return o;
}

/* ============================== Karışım ============================== */
export const pan2 = (p) => { const a = (clamp(p, -1, 1) + 1) * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; };

export class Mix {
  constructor(sec) { this.len = n(sec); this.L = new Float32Array(this.len); this.R = new Float32Array(this.len); this.buses = {}; }
  /** Bir yol (bus) al: ayrı işlenip (yankı) sonra ana karışıma eklenir */
  bus(name) { return this.buses[name] ||= { L: new Float32Array(this.len), R: new Float32Array(this.len) }; }
  /**
   * sig (mono Float32Array ya da [L, R]) ekle. opt: at (sn), gain, pan (sabit ya da t → pan), gainOf (t → kazanç), to (bus adı)
   */
  add(sig, { at = 0, gain = 1, pan = 0, gainOf = null, to = null } = {}) {
    const dst = to ? this.bus(to) : this, s0 = Math.round(at * SR);
    const st = Array.isArray(sig), len = st ? sig[0].length : sig.length;
    let pp = typeof pan === 'function' ? null : pan2(pan);
    for (let i = 0; i < len; i++) {
      const j = s0 + i; if (j < 0) continue; if (j >= this.len) break;
      let g = gain; const t = j / SR;
      if (gainOf) g *= gainOf(t);
      if (typeof pan === 'function' && (i & 63) === 0) pp = pan2(pan(t));
      if (st) { dst.L[j] += sig[0][i] * g; dst.R[j] += sig[1][i] * g; }
      else { dst.L[j] += sig[i] * g * pp[0]; dst.R[j] += sig[i] * g * pp[1]; }
    }
  }
  /** Bus'ı Schroeder yankısından geçirip ana karışıma ekle (wet: yankı oranı, size: oda boyutu çarpanı) */
  reverb(name, { wet = 0.3, dry = 1, size = 1, damp = 0.4 } = {}) {
    const b = this.buses[name]; if (!b) return;
    const combs = [1557, 1617, 1491, 1422, 1277, 1356].map(d => Math.round(d * size * SR / 44100));
    const aps = [556, 441, 341].map(d => Math.round(d * SR / 44100));
    for (const [src, dstArr, sp] of [[b.L, this.L, 0], [b.R, this.R, 23]]) {
      const out = new Float32Array(this.len);
      for (const d0 of combs) {
        const d = d0 + sp, buf = new Float32Array(d); let k = 0, lp = 0;
        for (let i = 0; i < this.len; i++) { const y = buf[k]; lp = y * (1 - damp) + lp * damp; buf[k] = src[i] + lp * 0.84; k = (k + 1) % d; out[i] += y / combs.length; }
      }
      for (const d0 of aps) {
        const d = d0 + sp, buf = new Float32Array(d); let k = 0;
        for (let i = 0; i < this.len; i++) { const bv = buf[k], x = out[i]; const y = -x + bv; buf[k] = x + bv * 0.5; k = (k + 1) % d; out[i] = y; }
      }
      for (let i = 0; i < this.len; i++) dstArr[i] += src[i] * dry + out[i] * wet;
    }
  }
  /** Yumuşak sınırlayıcı ve tepe normalleştirme (hedef dBFS) */
  master({ peakDb = -1.0, drive = 1.0 } = {}) {
    let pk = 1e-9;
    for (let i = 0; i < this.len; i++) { this.L[i] = Math.tanh(this.L[i] * drive); this.R[i] = Math.tanh(this.R[i] * drive); pk = Math.max(pk, Math.abs(this.L[i]), Math.abs(this.R[i])); }
    const g = dbToGain(peakDb) / pk;
    for (let i = 0; i < this.len; i++) { this.L[i] *= g; this.R[i] *= g; }
    return pk;
  }
  writeWav(file) {
    const N = this.len, buf = Buffer.alloc(44 + N * 4);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
    buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
    for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(clamp(this.L[i], -1, 1) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(clamp(this.R[i], -1, 1) * 32767), 46 + i * 4); }
    fs.writeFileSync(file, buf);
  }
}

/* ============================== Hazır sesler ============================== */

/**
 * Motor: ateşleme darbeleri dizisi. fire(t): ateşleme frekansı (Hz); load(t): 0..1 yük (gaz).
 * opt: body (gövde rezonansı Hz), tone (alçak geçiren Hz), noise (darbe gürültüsü 0..1), uneven (V8 düzensizliği 0..1),
 *      thump (alçak sinüs darbesi 0..1), decay (darbe bozunması sn), seed
 */
export function engine(len, fire, load, opt = {}) {
  const { body = 90, tone = 900, noise: nz = 0.6, uneven = 0, thump = 0.6, decay = 0.012, seed = 11, pattern = null } = opt;
  const r = rng(seed), o = new Float32Array(len);
  let ph = 0, k = 0, env = 0, amp = 0, bodyPh = 0;
  const res = new Biquad('bp', body, 2.5), lp = new Biquad('lp', tone, 0.8), dc = new Biquad('hp', 25, 0.7);
  const ed = Math.exp(-1 / (decay * SR));
  for (let i = 0; i < len; i++) {
    const t = i / SR, f = fire(t), L = load ? load(t) : 0.5;
    // V8 düzensizliği: ardışık darbelerin aralığı ±uneven
    const pat = pattern ? pattern[k % pattern.length] : 1;
    ph += f / SR * (1 + uneven * (pat - 1));
    if (ph >= 1) { ph -= 1; k++; env = 1; amp = (0.75 + 0.25 * r()) * (0.6 + 0.4 * L) * (pattern ? pattern[k % pattern.length] : 1); bodyPh = 0; }
    env *= ed;
    const w = r() * 2 - 1;
    bodyPh += body / SR;
    const s = env * amp * (nz * w + thump * Math.sin(2 * Math.PI * bodyPh));
    o[i] = dc.tick(lp.tick(res.tick(s) * 3 + s * 0.6));
  }
  return o;
}

/** Yol/lastik gürültüsü: hız (m/s) eğrisine göre; surface: 'asfalt' | 'toprak' | 'cakil' */
export function roadNoise(len, speed, surface = 'asfalt', seed = 21) {
  const base = surface === 'asfalt' ? pink(len, seed) : brown(len, seed);
  const r = rng(seed + 5), o = new Float32Array(len);
  const f1 = new Biquad('lp', 600, 0.7), f2 = new Biquad('hp', surface === 'asfalt' ? 120 : 60, 0.7), sm = onePole(0.05);
  let crunch = 0;
  for (let i = 0; i < len; i++) {
    const v = sm(speed(i / SR)), g = clamp(v / 14, 0, 1);
    if (i % 64 === 0) f1.set(surface === 'asfalt' ? 300 + 900 * g : 500 + 1500 * g, 0.7);
    let x = base[i];
    if (surface !== 'asfalt') { if (r() < v * 0.004) crunch = 1; crunch *= 0.995; x += (r() * 2 - 1) * crunch * 0.8; }
    o[i] = f2.tick(f1.tick(x)) * Math.sqrt(g);
  }
  return o;
}

/** Kuş cıvıltısı öbeği: t0'dan başlayarak birkaç hece (FM sinüs süpürmeleri) */
export function chirp(sec, seed = 31) {
  const r = rng(seed), len = n(sec), o = new Float32Array(len);
  let t = 0.02;
  const f0 = 2600 + r() * 2400, notes = 2 + Math.floor(r() * 5), kind = r();
  for (let k = 0; k < notes && t < sec - 0.1; k++) {
    const d = 0.04 + r() * 0.09, s = n(d), a = Math.round(t * SR), fa = f0 * (0.85 + r() * 0.3), fb = fa * (kind < 0.5 ? 1.3 + r() * 0.4 : 0.6 + r() * 0.2);
    let ph = 0;
    for (let i = 0; i < s && a + i < len; i++) {
      const u = i / s, f = fa + (fb - fa) * u + Math.sin(u * 40) * 120 * kind;
      ph += f / SR;
      o[a + i] += Math.sin(2 * Math.PI * ph) * Math.sin(Math.PI * u) ** 2;
    }
    t += d + 0.02 + r() * 0.08;
  }
  return o;
}

/** Hışırtı geçişi (whoosh): bant geçiren gürültü kabarması, merkez frekans süpürmesi */
export function whoosh(sec, { f0 = 300, f1 = 2500, q = 1.2, seed = 41 } = {}) {
  const len = n(sec), src = pink(len, seed), bq = new Biquad('bp', f0, q), o = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const u = i / len; if (i % 32 === 0) bq.set(f0 * Math.pow(f1 / f0, u), q);
    o[i] = bq.tick(src[i]) * Math.sin(Math.PI * u) ** 1.5 * 3;
  }
  return o;
}

/** Yumuşak ped akoru: frekans listesi, süre, atak/bırakma (sn), parlaklık */
export function pad(freqs, sec, { attack = 1.5, release = 2.0, bright = 900, seed = 51 } = {}) {
  const len = n(sec), L = new Float32Array(len), R = new Float32Array(len), r = rng(seed);
  for (const f of freqs) for (const [det, side] of [[-0.004, 0], [0.004, 1], [0.0015, 0], [-0.0015, 1]]) {
    const ph0 = r(), lfo = 0.1 + r() * 0.2;
    const s = osc(len, t => f * (1 + det + 0.0008 * Math.sin(2 * Math.PI * lfo * t)), 'saw', ph0);
    const dst = side ? R : L; for (let i = 0; i < len; i++) dst[i] += s[i];
  }
  const fl = new Biquad('lp', bright, 0.5), fr = new Biquad('lp', bright, 0.5);
  for (let i = 0; i < len; i++) {
    const t = i / SR, e = Math.min(1, t / attack) * Math.min(1, (sec - t) / release);
    L[i] = fl.tick(L[i]) * e / freqs.length * 0.5; R[i] = fr.tick(R[i]) * e / freqs.length * 0.5;
  }
  return [L, R];
}

export const midi = m => 440 * Math.pow(2, (m - 69) / 12);

/* ============================== Fiziksel esinli motor modeli ============================== */
/**
 * Silindir silindir motor sesi. Krank açısı θ(t) (derece) verilir; her silindir θ ≡ fire[k] (mod 720) olduğunda
 * ateşler. Ses zinciri: egzoz üfleme darbesi (yük ve silindir farkıyla) → egzoz borusu dalga kılavuzu (ters işaretli
 * açık uç yansıması: c/4L tek katlı rezonanslar) → susturucu (alçak geçiren + Helmholtz bandı) + motor bloğu
 * çınlaması; emme hışırtısı (emme zamanında, gazla), sübap tıkırtısı (kam), dişli uğultusu.
 *
 * opt: fire [derece], bank [her ateşleme hangi egzoz sırasına: V8 çapraz krankta homurtu buradan çıkar],
 *      pipe [m] (sıra başına), muffler Hz, body Hz (blok), bang 0..1 (düşük devirde patlama gövdesi),
 *      intake, tick, whine, rough (darbe düzensizliği), cylVar (silindirler arası fark), decay (darbe sn, devirle kısalır),
 *      gas (egzoz gazı ses hızı m/s), seed
 */
export function motor(len, theta, load = () => 0.5, opt = {}) {
  const { fire = [0], bank = null, pipe = [1.2], muffler = 900, body = 160, bang = 0.4, intake = 0.25, tick = 0.15, whine = 0.03,
    rough = 0.12, cylVar = 0.12, decay = 0.02, gas = 480, refl = -0.62, seed = 17, at = 0 } = opt;
  const r = rng(seed), o = new Float32Array(len), nb = Math.max(1, ...((bank || [0]).map(b => b + 1)));
  const cylAmp = fire.map(() => 1 + (r() * 2 - 1) * cylVar), cylTone = fire.map(() => 0.85 + r() * 0.3);
  // her egzoz sırası: dalga kılavuzu + sönüm
  const pipes = Array.from({ length: nb }, (_, b) => {
    const L = pipe[b % pipe.length], D = Math.max(8, Math.round(2 * L / gas * SR));
    return { D, buf: new Float32Array(D), k: 0, lp: 0, env: 0, amp: 0, tone: 1 };
  });
  const muf = new Biquad('lp', muffler, 0.9), helm = new Biquad('bp', muffler * 0.35, 3), blk = new Biquad('bp', body, 6);
  const inF = new Biquad('bp', 1400, 1.2), tkF = new Biquad('bp', 5200, 4), dc = new Biquad('hp', 28, 0.7), dc2 = new Biquad('hp', 28, 0.7);
  let prev = theta(at), inEnv = 0, tkEnv = 0, blkEnv = 0, gearPh = 0, rpsS = 0;
  const lpk = 0.35;                                       // boru sönümü (yansımada yüksek frekans kaybı)
  for (let i = 0; i < len; i++) {
    const t = at + i / SR, th = theta(t), L = clamp(load(t), 0, 1);
    const dth = th - prev, rps = Math.abs(dth) * SR / 360; rpsS += (rps - rpsS) * 0.001;
    // olaylar: ateşleme, emme (ateşlemeden 360° sonra), sübap (her 180°'de bir kam)
    if (dth > 0) for (let k = 0; k < fire.length; k++) {
      const c0 = ((prev - fire[k]) % 720 + 720) % 720, c1 = c0 + dth;
      if (c1 >= 720) {                                   // ateşleme: θ ≡ fire[k]
        const p = pipes[bank ? bank[k] : 0];
        p.env = 1; p.amp = cylAmp[k] * (1 + (r() * 2 - 1) * rough) * (0.35 + 0.65 * L); p.tone = cylTone[k];
        blkEnv = Math.max(blkEnv, p.amp);
      }
      if (c0 < 360 && c1 >= 360) inEnv = Math.max(inEnv, 0.6 + 0.4 * L);
      for (const v of [170, 530]) if (c0 < v && c1 >= v) tkEnv = 0.5 + 0.5 * r();
    }
    prev = th;
    // darbe süresi devirle kısalır (yüksek devirde darbeler birbirine karışır)
    const dec = Math.exp(-1 / (Math.max(0.004, Math.min(decay, 0.6 / Math.max(1, rpsS * fire.length))) * SR));
    let ex = 0;
    for (const p of pipes) {
      const w = r() * 2 - 1;
      const src = p.env * p.amp * (0.75 + 0.5 * w * p.tone * 0.6);   // basınç darbesi + türbülans
      p.env *= dec;
      const y = p.buf[p.k]; p.lp += (y - p.lp) * (1 - lpk);
      const out = src + refl * p.lp;
      p.buf[p.k] = out; p.k = (p.k + 1) % p.D;
      ex += out;
    }
    let s = muf.tick(ex) * 0.8 + helm.tick(ex) * 1.2;
    // blok çınlaması: düşük devirde patlamanın "gümlemesi"
    blkEnv *= 0.9992; s += blk.tick((r() * 2 - 1) * blkEnv * blkEnv) * bang * 2.2;
    // emme hışırtısı ve sübap tıkırtısı
    inEnv *= 0.9993; s += inF.tick((r() * 2 - 1) * inEnv) * intake * 0.5 * L;
    tkEnv *= 0.985; s += tkF.tick((r() * 2 - 1) * tkEnv) * tick * 0.6;
    // zamanlama dişlisi uğultusu: krank frekansının 24 katı
    gearPh += rpsS * 24 / SR; s += Math.sin(2 * Math.PI * gearPh) * whine * Math.min(1, rpsS / 10);
    o[i] = dc2.tick(dc.tick(s));
  }
  return o;
}

/** Devir (dev/sn) eğrisinden krank açısı fonksiyonu (sayısal tümlev, örnek aralığında tablo) */
export function thetaFromRps(len, rps, at = 0) {
  const step = 32, tab = new Float64Array(Math.ceil(len / step) + 2); let a = 0;
  for (let j = 1; j < tab.length; j++) { a += 360 * rps(at + (j - 0.5) * step / SR) * step / SR; tab[j] = a; }
  return t => { const x = (t - at) * SR / step; if (x <= 0) return 0; const j = Math.min(tab.length - 2, Math.floor(x)); return tab[j] + (tab[j + 1] - tab[j]) * (x - j); };
}

/** Buhar puflaması: olay anlarında (sn) gürültü patlaması; strength(t) ile ölçeklenir */
export function steamChuff(len, times, { strength = () => 1, seed = 61, f = 1100 } = {}) {
  const r = rng(seed), o = new Float32Array(len), bp = new Biquad('bp', f, 0.9), lp = new Biquad('lp', 400, 0.7), hp = new Biquad('hp', 2600, 0.7);
  const ev = times.map(t => Math.round(t * SR)).sort((a, b) => a - b); let e = 0, k = 0, att = 0;
  for (let i = 0; i < len; i++) {
    while (k < ev.length && ev[k] <= i) { att = 1; k++; }
    if (att > 0) { e += (1 - e) * 0.004; if (e > 0.97) att = 0; }
    e *= 0.99975;
    const w = r() * 2 - 1, g = strength(i / SR);
    o[i] = (bp.tick(w) * 0.9 + lp.tick(w) * 1.4 * e + hp.tick(w) * 0.12) * e * g;
  }
  return o;
}

/** Lastik ciyaklaması: amt(t) 0..1; dar bant gürültü + hafif frekans kayması */
export function squeal(len, amt, { f = 1050, seed = 71 } = {}) {
  const r = rng(seed), o = new Float32Array(len), b1 = new Biquad('bp', f, 14), b2 = new Biquad('bp', f * 2.03, 10), b3 = new Biquad('bp', f * 0.5, 4);
  for (let i = 0; i < len; i++) {
    if ((i & 255) === 0) { const t = i / SR, m = 1 + 0.035 * Math.sin(t * 7.3) + 0.02 * Math.sin(t * 17.1); b1.set(f * m); b2.set(f * 2.03 * m); }
    const w = r() * 2 - 1, a = amt(i / SR);
    o[i] = a * (b1.tick(w) * 3 + b2.tick(w) * 1.2 + b3.tick(w) * 0.6);
  }
  return o;
}

/** Elektrik motoru: rotor frekansı (Hz) eğrisi → kutup harmonikleri + evirici PWM ıslığı */
export function eMotor(len, fHz, { poles = 4, pwm = 7800, level = () => 1, at = 0 } = {}) {
  const o = new Float32Array(len); let p1 = 0, p2 = 0, p3 = 0, ps = 0;
  for (let i = 0; i < len; i++) {
    const t = at + i / SR, f = fHz(t), a = level(t);
    p1 += f * poles / SR; p2 += f * poles * 3 / SR; p3 += f * poles * 6.5 / SR; ps += (pwm + 30 * Math.sin(t * 3)) / SR;
    const k = Math.min(1, f / 15);
    o[i] = a * (Math.sin(2 * Math.PI * p1) * (0.4 + 0.6 * k) + 0.35 * Math.sin(2 * Math.PI * p2) * k + 0.12 * Math.sin(2 * Math.PI * p3) * k + 0.05 * Math.sin(2 * Math.PI * ps));
  }
  return o;
}

/** Kısa sinüs bip: [f Hz, süre sn]; hafif alçalan */
export function blip(f, sec, { drop = 0.04 } = {}) {
  const L = n(sec), o = new Float32Array(L); let p = 0;
  for (let i = 0; i < L; i++) { const u = i / L; p += f * (1 - drop * u) / SR; o[i] = Math.sin(2 * Math.PI * p) * Math.min(1, i / 120) * Math.pow(1 - u, 2); }
  return o;
}

/** RMS'i hedefe (dBFS) getir (sessiz bölümleri saymadan) */
export function normRms(sig, db = -20) {
  let s = 0, c = 0; for (let i = 0; i < sig.length; i++) { const v = sig[i] * sig[i]; if (v > 1e-8) { s += v; c++; } }
  if (!c) return sig; const g = dbToGain(db) / Math.sqrt(s / c); for (let i = 0; i < sig.length; i++) sig[i] *= g; return sig;
}
