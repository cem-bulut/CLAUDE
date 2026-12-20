// Mimik ve jest katmanı (lib/gercek.js insanı için).
// Amaç: "oyuncu" gibi davranan bir yüz. Gerçekçiliği ifadelerin biçiminden çok ZAMANLAMASI ve
// KUSURLARI verir: hızlı açılış / yavaş sönüş, tepe noktasında hafif çözülme, sol-sağ asimetrisi ve
// gecikmesi, hiç durmayan küçük kıpırtılar, bakış değişimine eşlik eden kırpma, gözü önce başı sonra
// döndüren bakış, nefesle oynayan omuzlar.
//
//   const P = createPerformer(api, h, { fps: 60 });
//   P.expr(1.0, 'gülümseme', { amount: 0.8, onset: 0.35, hold: 2, offset: 0.8 });
//   P.look(2.0, { yaw: -15, pitch: 5 });   P.nod(3.0);   P.laugh(5, 1.6);
//   P.bake(0, 10);                          // en sonda (h.finish()'ten ÖNCE)
//
// Açılar derece; zaman saniye. Bakış açıları gövdeye göre: yaw + karakterin solu, pitch + aşağı.
import { armRig, addCheekShapes, handPose, solveArm, forearmTwist, quat, quatToEulerXYZ } from './gercek.js';

// --- FACS eylem birimlerinin MakeHuman karşılıkları (yaklaşık) ---
//  AU1 iç kaş kaldırma: eyebrows-*-inner-up   AU2 dış kaş: eyebrows-*-extern-up / -up
//  AU4 kaş çatma: eyebrows-*-down             AU5 üst kapak kaldırma: eye-*-opened-up
//  AU6 yanak kaldırma (göz kısma): eye-*-slit AU7 kapak germe: eye-*-slit (az)
//  AU9 burun kırıştırma: nose-*-elevation, nose-compression
//  AU10 üst dudak kaldırma: mouth-upward-retraction   AU12 dudak köşesi çekme: mouth-corner-puller
//  AU15 dudak köşesi indirme: mouth-depression        AU17 çene kaldırma: mouth-elevation
//  AU18 büzme: mouth-pursing   AU20 dudak germe: mouth-retraction   AU23/24 sıkma: mouth-compression
//  AU25 dudak aralama: mouth-parling   AU26 çene düşürme: mouth-open
export const IFADELER = {
  // Gülüş ailesi: gözü daraltan yanak kaldırmadır (AU6, 'cheek-raise', gercek.js addCheekShapes), kapak sıkma değil.
  // Üst dişler görünür, alt dudak hafifçe aşağı-geri çekilir (mouth-depression-retraction).
  'gülümseme': { 'mouth-corner-puller': 0.60, 'cheek-raise': 0.6, 'mouth-upward-retraction': 0.15, 'mouth-depression-retraction': 0.10, 'mouth-parling': 0.06, 'eye-left-slit': 0.05, 'eye-right-slit': 0.04, 'mouth-compression': -0.25 },
  'içten gülüş': { 'mouth-corner-puller': 0.75, 'cheek-raise': 0.8, 'mouth-upward-retraction': 0.45, 'mouth-depression-retraction': 0.35, 'mouth-parling': 0.25, 'mouth-open': 0.20, 'eye-left-slit': 0.08, 'eye-right-slit': 0.07, 'eyebrows-left-down': 0.06, 'eyebrows-right-down': 0.06, 'mouth-compression': -0.35 },
  'kapalı gülümseme': { 'mouth-corner-puller': 0.45, 'cheek-raise': 0.5, 'mouth-compression': 0.12, 'eye-left-slit': 0.04, 'eye-right-slit': 0.03, 'mouth-elevation': 0.06 },
  'şaşkınlık': { 'eyebrows-left-up': 0.85, 'eyebrows-right-up': 0.85, 'eyebrows-left-inner-up': 0.3, 'eyebrows-right-inner-up': 0.3, 'eye-left-opened-up': 0.55, 'eye-right-opened-up': 0.55, 'mouth-open': 0.25, 'mouth-compression': -0.3 },
  'üzüntü': { 'eyebrows-left-inner-up': 0.75, 'eyebrows-right-inner-up': 0.75, 'eyebrows-left-down': 0.15, 'eyebrows-right-down': 0.15, 'mouth-depression': 0.45, 'mouth-elevation': 0.25, 'eye-left-closure': 0.12, 'eye-right-closure': 0.12 },
  'kızgınlık': { 'eyebrows-left-down': 0.9, 'eyebrows-right-down': 0.9, 'eye-left-slit': 0.22, 'eye-right-slit': 0.22, 'eye-left-opened-up': 0.15, 'eye-right-opened-up': 0.15, 'mouth-compression': 0.55, 'nose-compression': 0.25, 'nose-left-dilatation': 0.3, 'nose-right-dilatation': 0.3 },
  'tiksinme': { 'nose-left-elevation': 0.7, 'nose-right-elevation': 0.55, 'nose-compression': 0.4, 'mouth-upward-retraction': 0.45, 'eyebrows-left-down': 0.35, 'eyebrows-right-down': 0.35, 'eye-left-slit': 0.3, 'eye-right-slit': 0.3, 'mouth-depression': 0.2 },
  'korku': { 'eyebrows-left-inner-up': 0.8, 'eyebrows-right-inner-up': 0.8, 'eyebrows-left-up': 0.45, 'eyebrows-right-up': 0.45, 'eyebrows-left-down': 0.25, 'eyebrows-right-down': 0.25, 'eye-left-opened-up': 0.7, 'eye-right-opened-up': 0.7, 'mouth-retraction': 0.5, 'mouth-open': 0.12 },
  'düşünceli': { 'eyebrows-left-inner-up': 0.25, 'eyebrows-right-down': 0.25, 'mouth-compression': 0.25, 'mouth-pursing': 0.12, 'mouth-elevation': 0.15, 'eye-left-slit': 0.1, 'eye-right-slit': 0.15 },
  'şüphe': { 'eyebrows-left-up': 0.65, 'eyebrows-right-down': 0.35, 'eye-right-slit': 0.2, 'mouth-corner-puller@L': 0.2, 'mouth-compression': 0.2 },
  'küçümseme': { 'mouth-corner-puller@R': 0.45, 'mouth-compression': 0.2, 'eye-right-slit': 0.1, 'eyebrows-left-up': 0.15 },
  'kaş kaldırma': { 'eyebrows-left-up': 0.7, 'eyebrows-right-up': 0.7, 'eye-left-opened-up': 0.2, 'eye-right-opened-up': 0.2 },
  'yorgun': { 'eye-left-closure': 0.3, 'eye-right-closure': 0.32, 'eyebrows-left-inner-up': 0.2, 'eyebrows-right-inner-up': 0.2, 'mouth-depression': 0.1 },
  'dudak ısırma': { 'mouth-compression': 0.6, 'mouth-pursing': 0.2, 'mouth-corner-puller@L': 0.15, 'mouth-elevation': 0.2 },
};

// çene tek parça: bunlar sol/sağa bölünmez
const NOSPLIT = new Set(['mouth-open', 'mouth-parling', 'nose-compression']);
const REST = { 'mouth-compression@L': 0.35, 'mouth-compression@R': 0.35, 'mouth-elevation': 0.18, 'mouth-open': -0.07 };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = x => Math.max(0, Math.min(1, x));
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
// 1B yumuşak gürültü (tohumlu değer gürültüsü)
function noise1(seed) {
  const R = rng(seed), T = Array.from({ length: 256 }, () => R() * 2 - 1);
  return x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return T[i & 255] * (1 - u) + T[(i + 1) & 255] * u; };
}
/** 1/f (pembe) gürültü: oktavlar 1/2 genlikle. İnsan duruş ve baş titreşimi beyaz değil, düşük frekans ağırlıklıdır. */
function fbm(seed, oct = 4) { const N = Array.from({ length: oct }, (_, i) => noise1(seed + i * 101)); return x => { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * N[i](x * (1 << i) + i * 17.3); n += a; a *= 0.5; } return s / n * 1.6; }; }
/** Minimum sarsıntı (Flash & Hogan 1985): 10t³−15t⁴+6t⁵. Hız çan biçimli, başta/sonda ivme 0. smoothstep'in
 *  başlangıç/bitişteki ani ivme sıçraması "robotik" duruş-kalkışın baş nedenidir. */
const mj = x => { const t = clamp01(x); return t * t * t * (10 + t * (-15 + 6 * t)); };
/** İfade zarfı: hızlı açılış (önü çarpık min-jerk), tepede hafif çözülme, yavaş kapanış. Her yerde C² sürekli. */
function envelope(t, e) {
  const u = t - e.t0; if (u <= 0) return 0;
  if (u < e.on) { const k = u / e.on; return mj(1 - Math.pow(1 - k, 1.7)); }
  if (u < e.on + e.hold) { const k = (u - e.on) / Math.max(1e-3, e.hold); return 1 - e.relax * mj(k); }
  const k = (u - e.on - e.hold) / e.off; if (k >= 1) return 0;
  return (1 - e.relax) * (1 - mj(Math.pow(k, 0.85)));
}
/** İkinci dereceden yay-sönümleyici (PD denetleyici): x'' = ω²(hedef−x) − 2ζωx'. Kas-tendon ve kütle tepkisini
 *  taklit eder: hedefe gecikmeyle ulaşır, ζ<1 ise hafifçe taşar ve yerleşir. Saniye tabanlı, alt adımlı. */
function spring(f, z) {
  const w = 2 * Math.PI * f; let x = null, v = 0;
  const S = (target, dt) => {
    if (x === null) { x = target; return x; }
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) { v += (w * w * (target - x) - 2 * z * w * v) * h; x += v * h; }
    return x;
  };
  S.vel = () => v; S.set = (a, b = 0) => { x = a; v = b; };
  return S;
}
export function createPerformer(api, h, opt = {}) {
  const fps = opt.fps ?? 60, R = rng(opt.seed ?? 11);
  addCheekShapes(h);
  const exprs = [], looks = [], heads = [], blinks = [], body = [], shifts = [], gestures = [];
  const P = { exprs, looks, heads, blinks, body, shifts };
  /** Ağırlık aktarımı: side +1 sol bacak, −1 sağ bacak taşır (0 iki ayak). */
  P.shift = (t, side, o = {}) => { shifts.push({ t, side, dur: o.dur ?? 1.5 }); return t + (o.dur ?? 1.5); };
  /** Kol jesti: el bir hedefe uzanır, tutar, bırakır. hedef: 'çene' (düşünme) ya da kök yerelinde [x,y,z] (göğüs
   *  dinlenme çerçevesi). 'çene' başın o anki açısını izler (IK her karede sıcak başlangıçla çözülür). Uzanma ve
   *  dönüş minimum sarsıntılı; dinlenme kolu ile jest kolu arasında kuaterniyon küresel ara değeri. */
  P.gesture = (t, side, target, o = {}) => {
    const sg = side === 'L' ? 1 : -1, chin = target === 'çene';
    // 'çene' (düşünme): çene yumruğun üstünde; avuç boyna ve orta çizgiye, parmaklar yukarı, dirsek göğsün önünde
    gestures.push({ t, side, target, dur: o.dur ?? 0.85, hold: o.hold ?? 1.5, back: o.back ?? 0.95, tw: o.tw ?? (chin ? 0 : -60), curl: o.curl ?? (chin ? 2.0 : 1.8), wrist: o.wrist || [0, 0, 0], elbowOut: o.elbowOut,
      palm: o.palm ?? (chin ? [-0.55, -sg * 0.6, 0.25] : null), fingers: o.fingers ?? (chin ? [0.25, -sg * 0.1, 0.95] : null), elbowRel: o.elbowRel ?? (chin ? [0.13, -0.01, -0.23] : null) });
    return t + (o.dur ?? 0.85) + (o.hold ?? 1.5); };

  /** İfade: ad (IFADELER) ya da {şekil: ağırlık}. Dönüş: bitiş zamanı. */
  P.expr = (t, name, o = {}) => {
    const w = typeof name === 'string' ? IFADELER[name] : name;
    if (!w) throw new Error('İfade yok: ' + name);
    const e = { t0: t, w, amount: o.amount ?? 1, on: o.onset ?? 0.35, hold: o.hold ?? 1.2, off: o.offset ?? 0.8, relax: o.relax ?? 0.12,
      asym: o.asym ?? (R() - 0.5) * 0.25, lag: o.lag ?? (0.02 + R() * 0.05) };
    exprs.push(e); return t + e.on + e.hold + e.off;
  };
  /** Bakış hedefi (gövdeye göre derece). head: başın üstlendiği pay (0–1), headDelay: s. */
  P.look = (t, tgt, o = {}) => { looks.push({ t, yaw: tgt.yaw ?? 0, pitch: tgt.pitch ?? 0, head: o.head ?? 0.65, headDur: o.headDur, headDelay: o.headDelay ?? 0.07, blink: o.blink }); return t; };
  /** Baş jesti ekleri: {yaw, pitch, roll} derece, süre boyunca yumuşak git-gel ya da kal. */
  P.head = (t, d, dur = 0.8, o = {}) => { heads.push({ t, d, dur, hold: o.hold ?? 0, back: o.back ?? true }); return t + dur; };
  P.nod = (t, o = {}) => { const n = o.count ?? 2, a = o.amp ?? 7, sp = o.period ?? 0.42; for (let i = 0; i < n; i++) heads.push({ t: t + i * sp, d: { pitch: a * (1 - 0.3 * i) }, dur: sp, hold: 0, back: true }); return t + n * sp; };
  P.shake = (t, o = {}) => { const n = o.count ?? 3, a = o.amp ?? 9, sp = o.period ?? 0.38; for (let i = 0; i < n; i++) heads.push({ t: t + i * sp, d: { yaw: a * (i % 2 ? -1 : 1) * (1 - 0.25 * i) }, dur: sp, hold: 0, back: true }); return t + n * sp; };
  P.tilt = (t, roll, dur = 1.2, hold = 1) => P.head(t, { roll }, dur, { hold });
  P.blink = (t, o = {}) => { blinks.push({ t, amt: o.amount ?? 1, dur: o.dur ?? 0.26 }); return t; };
  /** İç çekme: göğüs kalkar (2 s) sonra omuzlar düşer; gözler kısa süre kapanır. */
  P.sigh = (t, o = {}) => { body.push({ kind: 'sigh', t, dur: o.dur ?? 2.4, amt: o.amount ?? 1 }); P.blink(t + 1.05, { dur: 0.55, amount: 0.9 }); P.head(t + 0.9, { pitch: 5, roll: -2 }, 1.4); return t + 2.4; };
  /** Gülme: 'ha' darbeleri (≈4,5 Hz) göğüs, omuz ve çenede; baş geriye ve yana; altta içten gülüş. */
  P.laugh = (t, dur = 1.5, o = {}) => {
    body.push({ kind: 'laugh', t, dur, amt: o.amount ?? 1, hz: o.hz ?? 4.6 });
    P.expr(t - 0.05, 'içten gülüş', { amount: 1, onset: 0.25, hold: dur, offset: o.offset ?? 1.0, relax: 0.3 });
    P.head(t, { pitch: -7, roll: 4, yaw: -3 }, 0.5, { hold: dur - 0.3 });
    return t + dur;
  };
  P.shrug = (t, o = {}) => { body.push({ kind: 'shrug', t, dur: o.dur ?? 1.3, amt: o.amount ?? 1 }); P.head(t + 0.05, { roll: 5, pitch: -2 }, 0.6, { hold: 0.4 }); return t + (o.dur ?? 1.3); };

  // ---------------------------------------------------------------- değerlendirme
  const nz = Array.from({ length: 24 }, (_, i) => noise1((opt.seed ?? 11) * 31 + i * 7));
  const looksS = () => looks.slice().sort((a, b) => a.t - b.t);
  /** t anında bakış: göz (dünya) ve baş katkısı. Sakkad süresi genliğe bağlı (≈25 ms + 2,2 ms/°). */
  function gazeAt(t) {
    const L = looksS(); let ey = 0, ep = 0, hy = 0, hp = 0;
    let prev = L.length ? { yaw: L[0].yaw, pitch: L[0].pitch, head: L[0].head } : { yaw: 0, pitch: 0, head: 0.65 };
    for (const l of L) {
      if (t < l.t) break;
      const amp = Math.hypot(l.yaw - prev.yaw, l.pitch - prev.pitch);
      const sd = 0.025 + 0.0022 * amp, k = clamp01((t - l.t) / sd), ks = 1 - Math.pow(1 - k, 3);
      ey = prev.yaw + (l.yaw - prev.yaw) * ks; ep = prev.pitch + (l.pitch - prev.pitch) * ks;
      const hd = l.headDur ?? (0.35 + 0.012 * amp);
      const kh = mj((t - l.t - l.headDelay) / hd);
      const hy0 = prev.yaw * prev.head, hp0 = prev.pitch * prev.head * 0.6;
      hy = hy0 + (l.yaw * l.head - hy0) * kh; hp = hp0 + (l.pitch * l.head * 0.6 - hp0) * kh;
      prev = { yaw: l.yaw, pitch: l.pitch, head: l.head };
    }
    if (L.length && t < L[0].t) { ey = prev.yaw; ep = prev.pitch; hy = prev.yaw * prev.head; hp = prev.pitch * prev.head * 0.6; }
    return { ey, ep, hy, hp };
  }
  function headGesture(t) {
    let y = 0, p = 0, r = 0;
    for (const g of heads) {
      const u = t - g.t; if (u < 0) continue;
      let k;
      // gidiş kısa (%40), dönüş uzun (%60): baş sallamada iniş hızlı, kalkış yavaş (yerçekimi + kas)
      if (g.back) { const tot = g.dur + g.hold, a = g.dur * 0.4, b = g.dur * 0.6; if (u > tot) continue; k = u < a ? mj(u / a) : u < a + g.hold ? 1 : 1 - mj((u - a - g.hold) / b); }
      else k = mj(u / g.dur);
      y += (g.d.yaw || 0) * k; p += (g.d.pitch || 0) * k; r += (g.d.roll || 0) * k;
    }
    return { y, p, r };
  }
  // Kendiliğinden kırpma: ortalama ≈3,4 s (dakikada ≈17), en az 1,2 s arayla; büyük bakış değişimlerinde de
  function autoBlinks(t0, t1) {
    const out = blinks.slice();
    if (opt.autoBlink !== false) {
      let t = t0 + 0.6 + R() * 1.5;
      while (t < t1) { if (!out.some(b => Math.abs(b.t - t) < 1.0)) out.push({ t, amt: 1, dur: 0.22 + 0.08 * R() }); t += 1.2 + -Math.log(1 - R() * 0.95) * 2.6; }
      let prev = { yaw: 0, pitch: 0 };
      for (const l of looksS()) { const amp = Math.hypot(l.yaw - prev.yaw, l.pitch - prev.pitch); if ((l.blink ?? amp > 14) && !out.some(b => Math.abs(b.t - l.t) < 0.4)) out.push({ t: l.t - 0.03, amt: 1, dur: 0.24 }); prev = l; }
    }
    return out.sort((a, b) => a.t - b.t);
  }
  let BL = [];
  const blinkAt = t => { let v = 0; for (const b of BL) { const u = t - b.t; if (u < 0 || u > b.dur) continue; const c = b.dur * 0.27, hd = b.dur * 0.13; v = Math.max(v, b.amt * (u < c ? ss(0, c, u) : u < c + hd ? 1 : 1 - ss(c + hd, b.dur, u))); } return v; };
  function bodyAt(t) {
    const o = { chest: 0, shoulder: 0, jaw: 0, back: 0 };
    for (const b of body) {
      const u = t - b.t; if (u < 0 || u > b.dur + 1.2) continue;
      if (b.kind === 'sigh') { const inh = ss(0, 1.0, u) * (1 - ss(1.1, b.dur, u)); o.chest += 2.2 * inh * b.amt; o.shoulder += 2.5 * inh * b.amt - 1.0 * ss(1.2, b.dur, u) * (1 - ss(b.dur, b.dur + 1.2, u)) * b.amt; }
      if (b.kind === 'laugh') { const env = ss(0, 0.2, u) * (1 - ss(b.dur - 0.3, b.dur + 0.5, u)); const pulse = Math.pow(Math.max(0, Math.sin(2 * Math.PI * b.hz * u)), 1.6) * (0.75 + 0.25 * Math.sin(u * 2.3)); o.chest += -2.0 * env * pulse * b.amt; o.shoulder += 1.6 * env * pulse * b.amt; o.jaw += 0.30 * env * pulse * b.amt; o.back += 3 * env * b.amt; }
      if (b.kind === 'shrug') { const k = u < b.dur * 0.35 ? ss(0, b.dur * 0.35, u) : 1 - ss(b.dur * 0.55, b.dur, u); o.shoulder += 9 * k * b.amt; }
    }
    return o;
  }
  /** Şekil ağırlıkları (her kare). */
  function faceAt(t) {
    const W = {};
    const add = (n, v) => { W[n] = (W[n] || 0) + v; };
    for (const e of exprs) {
      const kL = envelope(t, e), kR = envelope(t - e.lag, e);
      if (kL <= 0 && kR <= 0) continue;
      for (const [n, v] of Object.entries(e.w)) {
        const a = v * e.amount;
        if (n.includes('@') ) add(n, a * (n.endsWith('@L') ? kL : kR));
        else if (n.includes('-left-')) add(n, a * kL * (1 + e.asym));
        else if (n.includes('-right-')) add(n, a * kR * (1 - e.asym));
        else if (NOSPLIT.has(n)) add(n, a * (kL + kR) / 2);
        else { add(n + '@L', a * kL * (1 + e.asym)); add(n + '@R', a * kR * (1 - e.asym)); }
      }
    }
    // yüz kıpırtısı: ifade kaslarında hiç durmayan küçük, yavaş oynamalar (sol-sağ bağımsız)
    const fa = opt.facialNoise ?? 1, n = (i, f) => nz[i](t * f);
    add('eyebrows-left-inner-up', fa * 0.05 * n(0, 0.35)); add('eyebrows-right-inner-up', fa * 0.05 * n(1, 0.33));
    add('eyebrows-left-up', fa * 0.04 * n(2, 0.27)); add('eyebrows-right-up', fa * 0.04 * n(3, 0.29));
    add('mouth-corner-puller@L', fa * 0.035 * n(4, 0.4)); add('mouth-corner-puller@R', fa * 0.035 * n(5, 0.37));
    add('mouth-compression@L', fa * 0.04 * n(6, 0.22)); add('mouth-compression@R', fa * 0.04 * n(7, 0.24));
    add('eye-left-slit', fa * 0.03 * (n(8, 0.3) + 0.5)); add('eye-right-slit', fa * 0.03 * (n(9, 0.3) + 0.5));
    add('nose-left-dilatation', fa * 0.06 * Math.max(0, Math.sin(t * 2 * Math.PI / (opt.breath ?? 4.2)))); add('nose-right-dilatation', fa * 0.06 * Math.max(0, Math.sin(t * 2 * Math.PI / (opt.breath ?? 4.2))));
    // kapaklar: kırpma + bakışla birlikte hareket (aşağı bakışta üst kapak iner, yukarıda açılır)
    const g = gazeAt(t), hg = headGesture(t), b = bodyAt(t);
    const eyeP = g.ep - (g.hp + hg.p);                 // göz küresinin başa göre eğimi (+ aşağı)
    for (const [s, lag] of [['left', 0], ['right', 0.008]]) {
      const blS = blinkAt(t - lag);
      add(`eye-${s}-closure`, Math.min(1, 0.03 + Math.max(0, eyeP) * 0.012 + blS));
      add(`eye-${s}-opened-up`, Math.max(0, -eyeP) * 0.02 * (1 - blS));
    }
    // gülmede çene darbeleri
    if (b.jaw) add('mouth-open', b.jaw);
    // temel ağdaki hafif dudak aralığı: dinlenmede kapalı tut (ifade açarsa negatif ağırlıklar bunu geri alır)
    // MakeHuman temel ağında dudaklar ≈1 mm aralıktır: hafif sıkma + alt dudağı kaldırma + çeneyi biraz kapatma
    for (const [n, v] of Object.entries(opt.rest ?? REST)) add(n, v);
    return W;
  }

  /** Kareleri işler: yüz şekilleri önceden hesaplanır (addProc), kemikler her kare anahtarlanır. h.finish()'ten önce.
   *  Gövde, niyet katmanlarından (bakış, jest, ağırlık, nefes, salınım) hedef açıları kurar; her eklem zinciri ayrı
   *  frekansta bir yayla bu hedefi izler. Böylece büyük kütleler yavaş, küçükler hızlı tepki verir ve hareket
   *  kalçadan başa doğru sırayla "kırılır" (successive breaking of joints), sonunda hafifçe taşıp yerleşir. */
  P.bake = (t0, t1, o = {}) => {
    BL = autoBlinks(t0, t1);
    const f0 = Math.round(t0 * fps) + 1, f1 = Math.round(t1 * fps) + 1, dt = 1 / fps;
    const k = (n, f, r) => h.bones[n] && api.key(h.bones[n], f, { rot: r });
    const armA = o.arm ?? 34, el = o.elbow ?? 6, aFwd = o.armFwd ?? 7, sd = (opt.seed ?? 11) * 1000;
    const D = 180 / Math.PI, r2d = x => x * D, d2r = x => x / D;
    // --- dinlenme geometrisi (kök yereli) ---
    const H = n => h.boneHead(n), RH = H('root');
    const hip = { L: H('upperleg01.L'), R: H('upperleg01.R') }, ank = { L: H('foot.L'), R: H('foot.R') };
    const feetY = o.feet ?? 0.12;                      // ayak bileği yanal konumu (kalça genişliği kadar)
    const auto = opt.autoShift !== false;
    // ağırlık aktarımları: verilenler + kendiliğinden (6–11 sn'de bir taraf değiştirir)
    const SH = shifts.slice().sort((a, b) => a.t - b.t);
    if (auto) { let t = t0 + 4 + R() * 4, side = -(o.stance ?? 0.7); while (t < t1 - 1) { if (!SH.some(x => Math.abs(x.t - t) < 3)) SH.push({ t, side: side * (0.6 + 0.4 * R()), dur: 1.3 + 0.6 * R() }); side = -side; t += 6 + R() * 5; } SH.sort((a, b) => a.t - b.t); }
    const stanceAt = t => { let s = o.stance ?? 0.7; for (const x of SH) { if (t < x.t) break; s = s + (x.side - s) * mj((t - x.t) / x.dur); } return s; };
    // free feet: serbest ayak biraz önde ve dışa
    const N = Array.from({ length: 18 }, (_, i) => fbm(sd + i * 13));
    const sp = {}; const S = (name, f, z) => (sp[name] ||= spring(f, z));
    let ph = 0;
    const FW = {}, curlG = {};
    const gestureAt = (t, sd_) => { for (const g of gestures) { if (g.side !== sd_) continue; const u = t - g.t; if (u < 0 || u > g.dur + g.hold + g.back) continue;
      // uzanma: dirsek önden gider (el gövdeye yakın yükselir), omuz ≈%25 gecikir; bırakma: tersi
      let k, ke, ku;
      if (u < g.dur) { ke = mj(u / (0.7 * g.dur)); ku = mj((u - 0.25 * g.dur) / (0.75 * g.dur)); }
      else if (u < g.dur + g.hold) ke = ku = 1;
      else { const v = u - g.dur - g.hold; ku = 1 - mj(v / (0.75 * g.back)); ke = 1 - mj((v - 0.25 * g.back) / (0.75 * g.back)); }
      k = Math.max(ke, ku);
      // yol parametresi: el, dinlenme konumundan hedefe min-jerk yay üzerinde gider (eklem açıları değil)
      const sP = u < g.dur ? mj(u / g.dur) : u < g.dur + g.hold ? 1 : 1 - mj((u - g.dur - g.hold) / g.back);
      return { g, k, ke, ku, sP, back: u >= g.dur + g.hold }; } return null; };
    // küçük dönme yardımcıları (kök yereli, XYZ sırası, derece)
    const rot = (v, rx, ry, rz) => { let [x, y, z] = v; const a = d2r(rx), b = d2r(ry), c = d2r(rz);
      [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
      [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)]; return [x, y, z]; };
    for (let f = f0; f <= f1; f++) {
      const t = (f - 1) / fps;
      const g = gazeAt(t), hg = headGesture(t), b = bodyAt(t);
      // --- nefes: düzensiz dönem (≈3,6–4,8 sn), iç çekmede derin ---
      ph += dt * 2 * Math.PI / ((opt.breath ?? 4.2) * (1 + 0.12 * N[0](t * 0.1)));
      const br = Math.sin(ph);
      // --- ağırlık ve duruş salınımı (ayak bileğinden ters sarkaç; 0,1–0,5 Hz pembe gürültü) ---
      const s = S('stance', 0.8, 0.9)(stanceAt(t), dt);
      const swX = 0.006 * N[1](t * 0.22), swY = 0.0045 * N[2](t * 0.18);
      const phi = 2.4 * s;                                         // pelvis eğimi: taşıyan kalça yukarı
      const pYaw = 2.0 * s + 0.6 * N[3](t * 0.12);                 // pelvis hafif döner (taşıyan taraf geri)
      const pitchR = r2d(Math.atan2(swX, 0.95)) * 0.6;              // öne-arkaya eğilme (gövde kısmen telafi eder)
      const T = [swX + 0.004 * Math.abs(s), 0.040 * s + swY, 0];
      // kalçaları yerleştir, taşıyan bacak boyunu koruyacak dz'yi bul
      const hipW = {}, legL = {}, v0 = {};
      for (const sd_ of ['L', 'R']) { v0[sd_] = [ank[sd_][0] - hip[sd_][0], ank[sd_][1] - hip[sd_][1], ank[sd_][2] - hip[sd_][2]]; legL[sd_] = Math.hypot(...v0[sd_]); }
      const foot = sd_ => { const sg = sd_ === 'L' ? 1 : -1, free = clamp01(-s * sg); return [ank[sd_][0] + 0.035 * free, sg * (feetY + 0.012 * free), ank[sd_][2]]; };
      let dz = Infinity;
      for (const sd_ of ['L', 'R']) { const q = rot([hip[sd_][0] - RH[0], hip[sd_][1] - RH[1], hip[sd_][2] - RH[2]], phi, pitchR, pYaw); const hw = [RH[0] + T[0] + q[0], RH[1] + T[1] + q[1], RH[2] + T[2] + q[2]]; hipW[sd_] = hw;
        const ft = foot(sd_), dx = ft[0] - hw[0], dy = ft[1] - hw[1], need = Math.sqrt(Math.max(0, (legL[sd_] * 0.998) ** 2 - dx * dx - dy * dy)); dz = Math.min(dz, (ft[2] + need) - hw[2]); }
      dz -= 0.003 + 0.004 * (1 - Math.abs(s));                       // dizler hiç kilitlenmez
      T[2] = dz; for (const sd_ of ['L', 'R']) hipW[sd_][2] += dz;
      api.key(h.bones['root'], f, { p: [RH[0] + T[0], RH[1] + T[1], RH[2] + T[2]], rot: [phi, pitchR, pYaw] });
      for (const sd_ of ['L', 'R']) {
        const sg = sd_ === 'L' ? 1 : -1, ft = foot(sd_), v = [ft[0] - hipW[sd_][0], ft[1] - hipW[sd_][1], ft[2] - hipW[sd_][2]], len = Math.hypot(...v);
        const roll = r2d(Math.atan2(v[1], -v[2]) - Math.atan2(v0[sd_][1], -v0[sd_][2]));
        const pit = r2d(Math.atan2(-v[0], -v[2]) - Math.atan2(-v0[sd_][0], -v0[sd_][2]));
        const a = r2d(Math.acos(Math.min(1, len / legL[sd_])));       // diz bükümü (eşit uzun iki parça)
        k('upperleg01.' + sd_, f, [roll - phi, pit - pitchR - a, sg * 3 - pYaw * 0.5]);
        k('lowerleg01.' + sd_, f, [0, 2 * a, 0]);
        k('foot.' + sd_, f, [-roll, -(pit + a), sg * 7 - pYaw * 0.5]);
      }
      // --- omurga: pelvis eğimine karşı (omuzlar ters eğilir), öne eğilmeyi telafi, bakışa gövde katkısı, nefes, gülme ---
      const torsoYawT = Math.sign(g.hy) * Math.max(0, Math.abs(g.hy) - 8) * 0.25 - pYaw * 0.8 + 0.8 * N[4](t * 0.15);
      const sRoll = S('sRoll', 1.1, 0.9)(-1.5 * phi + 0.6 * N[5](t * 0.17), dt);
      const sYaw = S('sYaw', 0.9, 0.85)(torsoYawT, dt);
      const chestP = S('chest', 4.5, 0.45)(b.chest, dt);              // gülme darbeleri yaydan geçer
      const sPitch = S('sPitch', 1.0, 0.9)(-pitchR * 0.8 + 0.5 * N[6](t * 0.13) - b.back * 0.4, dt);
      k('spine05', f, [sRoll * 0.2, sPitch * 0.3, sYaw * 0.15]);
      k('spine04', f, [sRoll * 0.35, sPitch * 0.3 + chestP * 0.4, sYaw * 0.3]);
      k('spine03', f, [sRoll * 0.25, sPitch * 0.2 - 0.55 * br + chestP * 0.4, sYaw * 0.3]);
      k('spine02', f, [sRoll * 0.2, sPitch * 0.2 - 0.25 * br + chestP * 0.2, sYaw * 0.25]);
      const chest = [phi + sRoll, pitchR + sPitch - 0.8 * br + chestP, pYaw + sYaw];   // göğsün dünya açısı (yaklaşık)
      // --- baş-boyun: dünya hedefi − göğüs; dört yay, aşağıdan yukarı artan frekans ---
      const nY = 1.6 * N[7](t * 0.35), nP = 1.1 * N[8](t * 0.4), nR = 0.9 * N[9](t * 0.3);
      const HYw = g.hy + hg.y + nY, HPw = g.hp + hg.p + nP - b.back + 0.3 * br, HRw = hg.r + nR;
      const loc = [HRw - chest[0], HPw - chest[1], HYw - chest[2]];
      const chain = [['neck01', 0.30, 1.5, 0.85], ['neck02', 0.22, 1.9, 0.8], ['neck03', 0.13, 2.3, 0.75], ['head', 0.35, 2.7, 0.62]];
      const hw = [chest[0], chest[1], chest[2]];
      for (const [n, w, fq, z] of chain) { const r = [0, 1, 2].map(c => S(n + c, fq, z)(loc[c] * w, dt)); k(n, f, r); hw[0] += r[0]; hw[1] += r[1]; hw[2] += r[2]; }
      // --- gözler: dünya hedefi − başın gerçek (yaylı) açısı = VOR; mikro sakkadlar ---
      const ms = Math.floor(t / 0.7), mjr = rng(ms * 97 + 3); const mU = clamp01((t - ms * 0.7 - 0.3) / 0.03);
      const my = (mjr() - 0.5) * 0.9 * mU, mp = (mjr() - 0.5) * 0.6 * mU;
      const EY = g.ey - hw[2] + my, EP = g.ep - hw[1] + mp;
      k('eye.L', f, [0, EP, EY]); k('eye.R', f, [0, EP, EY]);
      // --- omuzlar: nefes, gülme, silkme (köprücük yayları) ---
      const shT = 0.8 * br + b.shoulder;
      const sh = { L: S('clL', 3.0, 0.55)(shT + 0.3 * N[10](t * 0.3), dt), R: S('clR', 3.0, 0.55)(shT + 0.3 * N[11](t * 0.3), dt) };
      k('clavicle.L', f, [-4 - sh.L, 0, 0]); k('clavicle.R', f, [4 + sh.R, 0, 0]);
      // --- kollar: dünya açısında sarkaç (atalet: gövde döner, kol önce dünyada kalır, sonra sallanıp yerleşir) ---
      for (const sd_ of ['L', 'R']) {
        const sg = sd_ === 'L' ? 1 : -1;
        const restRoll = -sg * armA, restPitch = aFwd + 1.5 * N[12 + (sg > 0 ? 0 : 1)](t * 0.2);
        const parentRoll = chest[0] + (sg > 0 ? -sh.L : sh.R) * 0.5, parentPitch = chest[1];
        // dünya hedefi: dinlenme açısı + göğsün yalnızca bir kısmı (kol omuza asılı ama sarkar)
        const wR = S('aR' + sd_, 1.05, 0.28)(restRoll + parentRoll * 0.35, dt), wP = S('aP' + sd_, 0.95, 0.25)(restPitch + parentPitch * 0.4, dt);
        const e = S('el' + sd_, 1.6, 0.4)(el + 1.2 * N[14 + (sg > 0 ? 0 : 1)](t * 0.25), dt);
        const up0 = [wR - parentRoll, wP - parentPitch, 0], lo0 = [0, e, 0];
        // kol jesti (varsa): göğüs çerçevesinde IK, dinlenme kolundan kuaterniyonla geçiş
        const G = gestureAt(t, sd_);
        if (G) {
          const { g, k: gk, ke, ku } = G;
          let tgt = g.target;
          if (tgt === 'çene') {     // çene noktası, başın göğse göre açısıyla boyun dibinden döndürülür
            const EZ = h.L.eyeL[2], c = [0.124 + (g.dx || 0), sg * 0.016, EZ - 0.110], pv = H('neck01');
            const q = rot([c[0] - pv[0], c[1] - pv[1], c[2] - pv[2]], hw[0] - chest[0], hw[1] - chest[1], hw[2] - chest[2]);
            tgt = [pv[0] + q[0], pv[1] + q[1], pv[2] + q[2]];
          }
          const hr = v => v && (g.target === 'çene' ? rot(v, hw[0] - chest[0], hw[1] - chest[1], hw[2] - chest[2]) : v);
          if (g.palm || g.elbowRel) {
            // YOL KİPİ: el hedefe yay üzerinde gider, her kare IK. Yön ve dirsek hedefleri yol boyunca güçlenir.
            const R = armRig(h, sd_), qu0 = quat.fromEulerXYZ(up0), ql0 = quat.fromEulerXYZ(lo0);
            const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]);
            const E_ = add(R.S, quat.rot(qu0, sub(R.E0, R.S))), qul0 = quat.mul(qu0, ql0);
            const K_ = add(add(E_, quat.rot(qul0, sub(R.W0, R.E0))), quat.rot(qul0, sub(R.K0, R.W0)));
            const sP = G.sP, arc = Math.sin(Math.PI * sP);
            // yay: önce öne-yukarı (gövdeden uzak), sonra hedefe; bırakırken aynı yol
            const pt = [K_[0] + (tgt[0] - K_[0]) * sP + 0.07 * arc, K_[1] + (tgt[1] - K_[1]) * sP - sg * 0.015 * arc, K_[2] + (tgt[2] - K_[2]) * sP];
            const eR0 = sub(E_, R.S), eT = g.elbowRel || [eR0[0], sg * eR0[1], eR0[2]];
            const eRel = [eR0[0] + (eT[0] - eR0[0]) * sP, sg * eR0[1] + (eT[1] - sg * eR0[1]) * sP, eR0[2] + (eT[2] - eR0[2]) * sP];
            if (!g.x) { const l = quat.log(qu0); g.x = [l[0], l[1], l[2], d2r(e), 0]; }
            const sol = solveArm(h, sd_, pt, { tw: g.tw, wrist: g.wrist, elbowOut: g.elbowOut, palm: hr(g.palm), fingers: hr(g.fingers), orientW: 0.004 * sP * sP, elbowRel: eRel, elbowW: 0.3, x0: g.x }); g.x = sol.x;
            const b = mj(Math.min(1, sP / 0.25));
            k('upperarm01.' + sd_, f, quatToEulerXYZ(quat.slerp(qu0, sol.qu, b)));
            k('lowerarm01.' + sd_, f, quatToEulerXYZ(quat.slerp(ql0, sol.ql, b)));
            if (G.sP <= 0.001 && G.back) g.x = null;
            k('lowerarm02.' + sd_, f, forearmTwist(h, sd_, 40 * (1 - b)));
            k('wrist.' + sd_, f, quatToEulerXYZ(quat.slerp([0, 0, 0, 1], sol.qw, b)));
            curlG[sd_] = [g.curl, gk];
            continue;
          }
          const sol = solveArm(h, sd_, tgt, { tw: g.tw, wrist: g.wrist, elbowOut: g.elbowOut, x0: g.x }); g.x = sol.x;
          k('upperarm01.' + sd_, f, quatToEulerXYZ(quat.slerp(quat.fromEulerXYZ(up0), sol.qu, ku)));
          k('lowerarm01.' + sd_, f, quatToEulerXYZ(quat.slerp(quat.fromEulerXYZ(lo0), sol.ql, ke)));
          k('lowerarm02.' + sd_, f, forearmTwist(h, sd_, 40 * (1 - gk)));
          k('wrist.' + sd_, f, quatToEulerXYZ(quat.slerp([0, 0, 0, 1], sol.qw, gk)));
          curlG[sd_] = [g.curl, gk];
        } else {
          k('upperarm01.' + sd_, f, up0); k('lowerarm01.' + sd_, f, lo0);
          if (gestures.length) { k('lowerarm02.' + sd_, f, forearmTwist(h, sd_, 40)); k('wrist.' + sd_, f, [0, 0, 0]); }
          curlG[sd_] = null;
        }
      }
      // --- eller: gevşek parmaklar hiç tam durmaz; bükülme yavaşça gezinir, kol sallanınca hafif açılır ---
      const cL = 1 + 0.16 * N[16](t * 0.17), cR = 1 + 0.16 * N[17](t * 0.17), mixC = (c, g) => g ? c + (g[0] - c) * g[1] : c;
      if (o.hands !== false && (f % 3 === 0 || curlG.L || curlG.R)) handPose(api, h, f, { ...(o.hand || {}), curlL: mixC(cL, curlG.L), curlR: mixC(cR, curlG.R) });
      // --- yüz: önceden hesapla; çene darbeleri yaydan geçer ---
      const W = faceAt(t);
      if (W['mouth-open'] !== undefined) W['mouth-open'] = S('jaw', 6, 0.5)(W['mouth-open'], dt);
      FW[f] = W;
    }
    h.addProc(f => FW[f] || faceAt((f - 1) / fps));
    return P;
  };
  P.faceAt = faceAt; P.gazeAt = gazeAt;
  return P;
}
