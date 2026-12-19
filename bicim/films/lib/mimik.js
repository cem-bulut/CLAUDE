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
  'gülümseme': { 'mouth-corner-puller': 0.55, 'mouth-upward-retraction': 0.06, 'eye-left-slit': 0.12, 'eye-right-slit': 0.12, 'mouth-compression': -0.15 },
  'içten gülüş': { 'mouth-corner-puller': 0.85, 'mouth-upward-retraction': 0.30, 'eye-left-slit': 0.50, 'eye-right-slit': 0.46, 'mouth-parling': 0.18, 'mouth-open': 0.08, 'eyebrows-left-down': 0.08, 'eyebrows-right-down': 0.08, 'mouth-compression': -0.3 },
  'kapalı gülümseme': { 'mouth-corner-puller': 0.40, 'mouth-compression': 0.20, 'eye-left-slit': 0.18, 'eye-right-slit': 0.16, 'mouth-elevation': 0.10 },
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
/** İfade zarfı: hızlı açılış (ease-out), tepede hafif çözülme, yavaş kapanış (ease-in-out). */
function envelope(t, e) {
  const u = t - e.t0; if (u <= 0) return 0;
  if (u < e.on) { const k = u / e.on; return 1 - Math.pow(1 - k, 2.6); }
  if (u < e.on + e.hold) { const k = (u - e.on) / Math.max(1e-3, e.hold); return 1 - e.relax * ss(0, 1, k); }
  const k = (u - e.on - e.hold) / e.off; if (k >= 1) return 0;
  return (1 - e.relax) * (1 - ss(0, 1, k));
}

export function createPerformer(api, h, opt = {}) {
  const fps = opt.fps ?? 60, R = rng(opt.seed ?? 11);
  const exprs = [], looks = [], heads = [], blinks = [], body = [];
  const P = { exprs, looks, heads, blinks, body };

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
    P.expr(t - 0.05, 'içten gülüş', { amount: 1, onset: 0.25, hold: dur, offset: 1.4, relax: 0.3 });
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
    let prev = { yaw: 0, pitch: 0, head: 0.65 };
    for (const l of L) {
      if (t < l.t) break;
      const amp = Math.hypot(l.yaw - prev.yaw, l.pitch - prev.pitch);
      const sd = 0.025 + 0.0022 * amp, k = clamp01((t - l.t) / sd), ks = 1 - Math.pow(1 - k, 3);
      ey = prev.yaw + (l.yaw - prev.yaw) * ks; ep = prev.pitch + (l.pitch - prev.pitch) * ks;
      const hd = l.headDur ?? (0.35 + 0.012 * amp);
      const kh = ss(0, 1, (t - l.t - l.headDelay) / hd);
      const hy0 = prev.yaw * prev.head, hp0 = prev.pitch * prev.head * 0.6;
      hy = hy0 + (l.yaw * l.head - hy0) * kh; hp = hp0 + (l.pitch * l.head * 0.6 - hp0) * kh;
      prev = { yaw: l.yaw, pitch: l.pitch, head: l.head };
    }
    if (!L.length || t < L[0].t) { hy = 0; hp = 0; }
    return { ey, ep, hy, hp };
  }
  function headGesture(t) {
    let y = 0, p = 0, r = 0;
    for (const g of heads) {
      const u = t - g.t; if (u < 0) continue;
      let k;
      if (g.back) { const tot = g.dur + g.hold; if (u > tot) continue; k = u < g.dur / 2 ? ss(0, 1, u / (g.dur / 2)) : u < g.dur / 2 + g.hold ? 1 : 1 - ss(0, 1, (u - g.dur / 2 - g.hold) / (g.dur / 2)); }
      else k = ss(0, 1, u / g.dur);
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
      if (b.kind === 'laugh') { const env = ss(0, 0.2, u) * (1 - ss(b.dur - 0.3, b.dur + 0.5, u)); const pulse = Math.pow(Math.max(0, Math.sin(2 * Math.PI * b.hz * u)), 1.6) * (0.75 + 0.25 * Math.sin(u * 2.3)); o.chest += -2.0 * env * pulse * b.amt; o.shoulder += 1.6 * env * pulse * b.amt; o.jaw += 0.22 * env * pulse * b.amt; o.back += 3 * env * b.amt; }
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
      add(`eye-${s}-closure`, Math.min(1, 0.03 + Math.max(0, eyeP) * 0.022 + blS));
      add(`eye-${s}-opened-up`, Math.max(0, -eyeP) * 0.02 * (1 - blS));
    }
    // gülmede çene darbeleri
    if (b.jaw) add('mouth-open', b.jaw);
    // temel ağdaki hafif dudak aralığı: dinlenmede kapalı tut (ifade açarsa negatif ağırlıklar bunu geri alır)
    // MakeHuman temel ağında dudaklar ≈1 mm aralıktır: hafif sıkma + alt dudağı kaldırma + çeneyi biraz kapatma
    for (const [n, v] of Object.entries(opt.rest ?? REST)) add(n, v);
    return W;
  }

  /** Kareleri işler: ifadeler addProc ile, kemikler anahtarlarla. h.finish()'ten önce çağırın. */
  P.bake = (t0, t1, o = {}) => {
    BL = autoBlinks(t0, t1);
    h.addProc(f => faceAt((f - 1) / fps));
    const step = o.step ?? 1, k = (n, f, r) => h.bones[n] && api.key(h.bones[n], f, { rot: r });
    const armA = o.arm ?? 34, el = o.elbow ?? 14;
    for (let f = Math.round(t0 * fps) + 1; f <= Math.round(t1 * fps) + 1; f += step) {
      const t = (f - 1) / fps;
      const g = gazeAt(t), hg = headGesture(t), b = bodyAt(t);
      const br = Math.sin(t * 2 * Math.PI / (opt.breath ?? 4.2));
      // baş: bakış payı + jest + boşta salınım (yaklaşık 0,5°, düşük frekans)
      const sy = 0.8 * nz[10](t * 0.23), sp = 0.6 * nz[11](t * 0.19), sr = 0.7 * nz[12](t * 0.17);
      const HY = g.hy + hg.y + sy, HP = g.hp + hg.p + sp - b.back + 0.4 * br, HR = hg.r + sr;
      k('neck01', f, [HR * 0.3, HP * 0.35, HY * 0.35]);
      k('neck02', f, [HR * 0.2, HP * 0.15, HY * 0.15]);
      k('head', f, [HR * 0.5, HP * 0.5, HY * 0.5]);
      // gözler: hedef − baş (VOR) + mikro sakkadlar
      const ms = Math.floor(t / 0.7), mj = rng(ms * 97 + 3); const mU = clamp01((t - ms * 0.7 - 0.3) / 0.03);
      const my = (mj() - 0.5) * 0.9 * mU, mp = (mj() - 0.5) * 0.6 * mU;
      const EY = g.ey - HY + my, EP = g.ep - HP + mp;
      k('eye.L', f, [0, EP, EY]); k('eye.R', f, [0, EP, EY]);
      // gövde: nefes, gülme, iç çekme, omuz silkme
      k('spine03', f, [0.3 * nz[13](t * 0.15), -0.6 * br + b.chest * 0.5, 0.4 * nz[14](t * 0.12)]);
      k('spine04', f, [0, b.chest * 0.5, 0]);
      const sh = 0.7 * br + b.shoulder;
      k('clavicle.L', f, [-4 - sh, 0, 0]); k('clavicle.R', f, [4 + sh, 0, 0]);
      k('upperarm01.L', f, [-armA + sh * 0.4, 4, 0]); k('upperarm01.R', f, [armA - sh * 0.4, 4, 0]);
      k('lowerarm01.L', f, [0, el, 0]); k('lowerarm01.R', f, [0, el, 0]);
    }
    return P;
  };
  P.faceAt = faceAt; P.gazeAt = gazeAt;
  return P;
}
