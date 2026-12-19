// Biçim karakter kütüphanesi: yeniden kullanılabilir, ifadeli bir "orman perisi" karakteri ve
// prosedürel animasyon katmanları (yürüyüş döngüsü, bakış, göz kırpma, ifadeler, el sallama, zıplama,
// nefes alma, yay benzetimli ikincil hareket). Karakter +X yönüne bakar, Z yukarıdır.
//
//   import { createCharacter } from './lib/karakter.js';
//   const k = createCharacter(api, { name: 'Filiz', fps: 60 });
//   k.place(1, [0, 0, 0], 90);                  // kare, konum, yön (derece)
//   const f = k.walk(60, [[0, 0], [3, 1]]);     // yürüyüş: bitiş karesini döndürür
//   k.look(30, 200, () => kelebek.pos);         // bakış hedefi (nokta ya da işlev)
//   k.expr(120, 'şaşkın', 40);                  // ifade
//   k.bake(1, 1440, H);                         // tüm katmanları anahtar karelere dök (H: zemin yüksekliği)
//
// Animasyon ilkeleri: yürüyüşte temas–çöküş–geçiş–yükselme pozları, kalça salınımı ve karşı kol
// hareketi; bakışta önce gözler, sonra baş (gözler hedefe "sıçrar"); göz kırpmaları düzensiz ve
// bakış değişimlerine denk gelir; ifadeler hazırlık + aşma + yerleşme ile girer; uzantılar yay
// fiziğiyle gecikir (devam eden hareket).

const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOutBack = (t, k = 1.6) => { t = clamp(t, 0, 1); const c = k + 1; return 1 + c * (t - 1) ** 3 + k * (t - 1) ** 2; };
const wrap180 = a => ((a + 180) % 360 + 360) % 360 - 180;

export const PALETTES = {
  filiz: { skin: '#8cc86a', belly: '#d9efb0', sss: '#c8ff7a', cheek: '#ff8f80', iris: '#b5651d', limb: '#7cb85c', sprout: '#5fae3c', brow: '#4b7a2e', mouth: '#5a1f22', tongue: '#e8746e' },
  pıt: { skin: '#ee8a3c', belly: '#ffd3a0', sss: '#ff7a3c', cheek: '#ff6f61', iris: '#3a6fb0', limb: '#d9772f', sprout: '#7a4a28', brow: '#7a3a18', mouth: '#4a1414', tongue: '#e8746e' },
};

// İfade = göz kapağı açıklığı, alt kapak, kaş yüksekliği/eğimi, ağız açıklığı/genişliği/gülümseme
export const EXPRESSIONS = {
  nötr:     { lid: 0.0,  low: 0.0, brow: 0.0,  browTilt: 0,   mouthOpen: 0.05, mouthWide: 1.0, smile: 0.25 },
  mutlu:    { lid: 0.1,  low: 0.45, brow: 0.35, browTilt: -8, mouthOpen: 0.35, mouthWide: 1.35, smile: 1.0 },
  şaşkın:   { lid: -0.35, low: -0.2, brow: 1.0, browTilt: -4, mouthOpen: 0.9, mouthWide: 0.7, smile: 0.0 },
  meraklı:  { lid: -0.1, low: 0.1, brow: 0.55, browTilt: 12, mouthOpen: 0.12, mouthWide: 0.85, smile: 0.15 },
  üzgün:    { lid: 0.35, low: 0.0, brow: 0.2,  browTilt: 18, mouthOpen: 0.05, mouthWide: 0.8, smile: -0.6 },
  kararlı:  { lid: 0.3,  low: 0.25, brow: -0.4, browTilt: -14, mouthOpen: 0.04, mouthWide: 0.9, smile: 0.1 },
  hayran:   { lid: -0.15, low: 0.2, brow: 0.7, browTilt: 8, mouthOpen: 0.55, mouthWide: 1.0, smile: 0.6 },
};

export function createCharacter(api, { name = 'Filiz', palette = 'filiz', fps = 24, scale = 1, seed = 7 } = {}) {
  const { THREE } = api;
  const C = typeof palette === 'string' ? PALETTES[palette] : palette;
  const S = scale, secs = s => Math.round(s * fps);
  let rs = seed; const rand = () => { rs = (rs * 16807) % 2147483647; return (rs - 1) / 2147483646; };

  /* ================== Model ================== */
  const skin = { color: C.skin, rough: 0.5, sheen: 0.6, sheenColor: '#f4ffe0', sheenRough: 0.4, subsurface: 0.55, subsurfaceColor: C.sss, clearcoat: 0.05, clearcoatRough: 0.4 };
  const root = api.empty({ name });
  const footL = api.empty({ name: name + ' Sol Ayak Hedefi', parent: root }), footR = api.empty({ name: name + ' Sağ Ayak Hedefi', parent: root });
  const hips = api.empty({ name: name + ' Kalça', parent: root, p: [0, 0, 0.16 * S] });
  const body = api.empty({ name: name + ' Gövde', parent: hips });
  api.mesh('uvsphere', { name: name + ' Gövde', parent: body, params: { radius: 0.24 * S, segments: 40, rings: 24 }, p: [0, 0, 0.2 * S], s: [1, 0.95, 1.06], smooth: true, ...skin });
  api.mesh('uvsphere', { name: name + ' Karın', parent: body, params: { radius: 0.18 * S, segments: 28, rings: 16 }, p: [0.105 * S, 0, 0.17 * S], s: [0.55, 1, 1.1], smooth: true, ...skin, color: C.belly });
  const neck = api.empty({ name: name + ' Boyun', parent: body, p: [0, 0, 0.36 * S] });
  const head = api.empty({ name: name + ' Baş', parent: neck });
  api.mesh('uvsphere', { name: name + ' Baş', parent: head, params: { radius: 0.25 * S, segments: 48, rings: 28 }, p: [0, 0, 0.17 * S], s: [1, 1.02, 0.97], smooth: true, ...skin });
  const face = api.empty({ name: name + ' Yüz', parent: head, p: [0, 0, 0.17 * S] });

  // Gözler: göz akı, iris diski, göz bebeği, kırıcı kornea; kapaklar yarım küre kabuklar
  const eyes = [];
  for (const side of [1, -1]) {
    const socket = api.empty({ name: name + ' Göz Yuvası', parent: face, p: [0.188 * S, side * 0.092 * S, 0.035 * S], rot: [0, 0, side * 14] });
    const ball = api.empty({ name: name + ' Göz Küresi', parent: socket });
    const R = 0.072 * S;
    api.mesh('uvsphere', { name: name + ' Göz Akı', parent: ball, params: { radius: R, segments: 32, rings: 18 }, color: '#f6f2ec', rough: 0.3, subsurface: 0.3, subsurfaceColor: '#ffb0a0', smooth: true });
    // İris: göz akından hafifçe taşan basık elipsoit (kenarı doğal bir halka oluşturur); bebek ortasında
    api.mesh('uvsphere', { name: name + ' İris', parent: ball, params: { radius: 1, segments: 32, rings: 16 }, p: [R * 0.82, 0, 0], s: [R * 0.18, R * 0.68, R * 0.68], color: C.iris, rough: 0.35, emissive: C.iris, emissiveStrength: 0.06, smooth: true });
    api.mesh('uvsphere', { name: name + ' Göz Bebeği', parent: ball, params: { radius: 1, segments: 24, rings: 12 }, p: [R * 0.962, 0, 0], s: [R * 0.05, R * 0.33, R * 0.33], color: '#050404', rough: 0.2, smooth: true });
    api.mesh('uvsphere', { name: name + ' Kornea', parent: ball, params: { radius: R * 1.03, segments: 32, rings: 18 }, color: '#ffffff', rough: 0.02, transmission: 1, ior: 1.33, opacity: 0.999, clearcoat: 1, clearcoatRough: 0.02, smooth: true, castShadow: false });
    // Raster önizlemede de göz parıltısı olsun: çok küçük ışıyan nokta (ışın izlemede gerçek yansıma zaten var)
    api.mesh('uvsphere', { name: name + ' Parıltı', parent: ball, params: { radius: R * 0.06, segments: 8, rings: 4 }, p: [R * 0.97, -R * 0.14, R * 0.26], color: '#ffffff', emissive: '#ffffff', emissiveStrength: 0.45, castShadow: false, smooth: true });
    const lidMat = { ...skin, color: C.skin };
    const up = api.mesh('uvsphere', { name: name + ' Üst Kapak', parent: socket, params: { radius: R * 1.12, segments: 32, rings: 18 }, smooth: true, ...lidMat });
    api.edit(up, pm => halfShell(pm, +1));
    const lo = api.mesh('uvsphere', { name: name + ' Alt Kapak', parent: socket, params: { radius: R * 1.1, segments: 32, rings: 18 }, smooth: true, ...lidMat });
    api.edit(lo, pm => halfShell(pm, -1));
    const brow = api.mesh('uvsphere', { name: name + ' Kaş', parent: face, params: { radius: 1, segments: 16, rings: 8 }, p: [0.215 * S, side * 0.098 * S, 0.135 * S], s: [0.014 * S, 0.05 * S, 0.011 * S], rot: [side * -6, 0, side * 10], color: C.brow, rough: 0.8, smooth: true });
    api.mesh('uvsphere', { name: name + ' Yanak', parent: face, params: { radius: 1, segments: 16, rings: 8 }, p: [0.172 * S, side * 0.158 * S, -0.08 * S], s: [0.012 * S, 0.036 * S, 0.022 * S], rot: [0, 0, side * 32], color: C.cheek, rough: 0.6, subsurface: 0.6, subsurfaceColor: '#ff6050', smooth: true, castShadow: false });
    eyes.push({ side, socket, ball, up, lo, brow, browP: [0.215 * S, side * 0.098 * S, 0.135 * S] });
  }
  function halfShell(pm, sign) {
    // Yarım küre kabuk: işaretin tersindeki yarıyı sil
    const keep = pm.verts.map(v => v.z * sign >= -1e-6);
    const map = new Map(), verts = [];
    pm.verts.forEach((v, i) => { if (keep[i]) { map.set(i, verts.length); verts.push(v); } });
    pm.faces = pm.faces.filter(f => f.every(i => keep[i])).map(f => f.map(i => map.get(i)));
    pm.verts = verts;
  }
  // Ağız: koyu iç boşluk + dil; açıklık ve genişlik ölçekle, gülümseme yukarı kıvrık uçlarla
  const mouth = api.empty({ name: name + ' Ağız', parent: face, p: [0.226 * S, 0, -0.085 * S], rot: [0, -18, 0] });
  const mouthIn = api.mesh('uvsphere', { name: name + ' Ağız İçi', parent: mouth, params: { radius: 1, segments: 24, rings: 12 }, s: [0.02 * S, 0.055 * S, 0.02 * S], color: C.mouth, rough: 0.7, smooth: true });
  api.mesh('uvsphere', { name: name + ' Dil', parent: mouthIn, params: { radius: 1, segments: 16, rings: 8 }, p: [0.15, 0, -0.55], s: [0.6, 0.6, 0.35], color: C.tongue, rough: 0.5, subsurface: 0.5, smooth: true });
  const corners = [1, -1].map(side => api.mesh('uvsphere', { name: name + ' Ağız Köşesi', parent: mouth, params: { radius: 1, segments: 12, rings: 6 }, p: [0.004 * S, side * 0.055 * S, 0], s: [0.008 * S, 0.016 * S, 0.006 * S], color: C.mouth, rough: 0.7, smooth: true }));

  // Filiz: baş üstünde sap ve iki yaprak (yay fiziği ile)
  const sprout = api.empty({ name: name + ' Filiz', parent: head, p: [-0.02 * S, 0, 0.405 * S] });
  api.mesh('cylinder', { name: name + ' Filiz Sapı', parent: sprout, params: { radius: 0.012 * S, depth: 0.13 * S, vertices: 10 }, p: [0, 0, 0.06 * S], color: C.sprout, rough: 0.6, smooth: true });
  const leafTop = api.empty({ name: name + ' Yaprak Pivotu', parent: sprout, p: [0, 0, 0.125 * S] });
  for (const side of [1, -1]) api.mesh('uvsphere', { name: name + ' Yaprak', parent: leafTop, params: { radius: 1, segments: 20, rings: 10 }, p: [0, side * 0.06 * S, 0.02 * S], s: [0.03 * S, 0.065 * S, 0.008 * S], rot: [side * -25, 0, 0], color: C.sprout, rough: 0.55, sheen: 0.5, subsurface: 0.7, subsurfaceColor: '#b8ff60', smooth: true });

  // Kollar: omuz → üst kol → dirsek → ön kol → el (eldiven)
  const arms = [];
  for (const side of [1, -1]) {
    const sh = api.empty({ name: name + ' Omuz', parent: body, p: [0, side * 0.215 * S, 0.27 * S] });
    api.mesh('uvsphere', { name: name + ' Üst Kol', parent: sh, params: { radius: 1, segments: 16, rings: 10 }, p: [0, 0, -0.065 * S], s: [0.042 * S, 0.042 * S, 0.08 * S], color: C.limb, ...skin, smooth: true });
    const el = api.empty({ name: name + ' Dirsek', parent: sh, p: [0, 0, -0.13 * S] });
    api.mesh('uvsphere', { name: name + ' Ön Kol', parent: el, params: { radius: 1, segments: 16, rings: 10 }, p: [0, 0, -0.06 * S], s: [0.037 * S, 0.037 * S, 0.075 * S], ...skin, color: C.limb, smooth: true });
    const hand = api.mesh('uvsphere', { name: name + ' El', parent: el, params: { radius: 0.052 * S, segments: 20, rings: 12 }, p: [0.005 * S, 0, -0.135 * S], s: [1, 0.8, 1.05], ...skin, color: C.limb, smooth: true });
    api.mesh('uvsphere', { name: name + ' Başparmak', parent: hand, params: { radius: 0.022 * S, segments: 12, rings: 8 }, p: [0.03 * S, side * 0.025 * S, 0.012 * S], ...skin, color: C.limb, smooth: true });
    arms.push({ side, sh, el });
  }
  // Bacaklar: kalça eklemi hedef ayağa yönelir ve gerekirse esner (çizgi film IK'sı)
  const legs = [];
  const LEG = 0.16 * S;
  for (const side of [1, -1]) {
    const hj = api.empty({ name: name + ' Kalça Eklemi', parent: hips, p: [0, side * 0.1 * S, 0.02 * S] });
    api.mesh('uvsphere', { name: name + ' Bacak', parent: hj, params: { radius: 1, segments: 16, rings: 10 }, p: [0, 0, -LEG / 2], s: [0.058 * S, 0.058 * S, LEG / 2 + 0.02 * S], ...skin, color: C.limb, smooth: true });
    const target = side > 0 ? footL : footR;
    api.mesh('uvsphere', { name: name + ' Ayak', parent: target, params: { radius: 1, segments: 20, rings: 12 }, p: [0.03 * S, 0, 0.03 * S], s: [0.1 * S, 0.065 * S, 0.04 * S], ...skin, color: C.limb, smooth: true });
    legs.push({ side, hj, target });
  }

  /* ================== Animasyon katmanları ================== */
  const segs = [];      // kök hareketi: { f0, f1, kind: 'walk'|'hop'|'move', ... }
  const places = [];    // { f, p:[x,y], yaw }
  const looks = [];     // { f0, f1, target }
  const exprs = [];     // { f, name, dur }
  const gestures = [];  // { f0, f1, kind, side }
  const blinksExtra = [];
  const stats = {};

  const k = {
    root, hips, body, head, face, eyes, mouth, arms, legs, sprout, leafTop, fps,
    secs,
    /** Başlangıç yeri ve yönü (derece) */
    place(f, p, yaw = 0) { places.push({ f, p: [p[0], p[1]], yaw }); return k; },
    /** Belirli yöne dönüş (adım adım, yerinde) */
    turn(f0, yaw, dur = secs(0.5)) { segs.push({ kind: 'turn', f0, f1: f0 + dur, yaw }); return f0 + dur; },
    /** Yol boyunca yürüyüş. Bitiş karesini döndürür. opt: { speed (m/sn), stride (m), bounce } */
    walk(f0, path, { speed = 0.55 * S, stride = 0.2 * S, bounce = 1 } = {}) {
      const pts = path.map(p => new THREE.Vector2(p[0], p[1]));
      let len = 0; const cum = [0];
      for (let i = 1; i < pts.length; i++) { len += pts[i].distanceTo(pts[i - 1]); cum.push(len); }
      const ramp = secs(0.35), dur = Math.round(len / speed * fps) + ramp;
      segs.push({ kind: 'walk', f0, f1: f0 + dur, pts, cum, len, speed, stride, bounce, ramp });
      return f0 + dur;
    },
    /** Zıplama: hazırlık sıkışması, uzama, kavis, iniş sıkışması, yerleşme. to: [x,y] (yerinde için null) */
    hop(f0, to = null, { height = 0.3 * S, air = secs(0.45) } = {}) {
      segs.push({ kind: 'hop', f0, f1: f0 + secs(0.18) + air + secs(0.35), to, height, air, antic: secs(0.18) });
      return f0 + secs(0.18) + air + secs(0.35);
    },
    look(f0, f1, target) { looks.push({ f0, f1, target }); return k; },
    expr(f, name, dur = secs(0.35)) { exprs.push({ f, name, dur }); return k; },
    wave(f0, dur = secs(1.6), side = 1) { gestures.push({ f0, f1: f0 + dur, kind: 'wave', side }); return f0 + dur; },
    reach(f0, dur = secs(1.2), side = 1) { gestures.push({ f0, f1: f0 + dur, kind: 'reach', side }); return f0 + dur; },
    cheer(f0, dur = secs(1.2)) { gestures.push({ f0, f1: f0 + dur, kind: 'cheer' }); return f0 + dur; },
    blink(f) { blinksExtra.push(f); return k; },
    stats,
  };

  /* ---- Kök hareketi: konum, yön, ağırlık (yürüyüş fazı) ---- */
  function rootAt(f) {
    // Son yerleşim
    let pl = places.filter(p => p.f <= f).sort((a, b) => b.f - a.f)[0] || places[0] || { p: [0, 0], yaw: 0 };
    let x = pl.p[0], y = pl.p[1], yaw = pl.yaw, walkW = 0, phase = 0, stride = 0.2 * S, bounce = 1, hopZ = 0, squash = 1, lean = 0;
    // Tüm segmentleri sırayla uygula (bitmiş olanlar son konumlarını bırakır)
    const sorted = segs.filter(s => s.f0 >= (pl.f ?? -1e9)).sort((a, b) => a.f0 - b.f0);
    for (const s of sorted) {
      if (f < s.f0) break;
      if (s.kind === 'walk') {
        const t = Math.min(f, s.f1) - s.f0, T = s.f1 - s.f0, R = s.ramp;
        // Hız profili: yavaş kalkış / yavaş duruş (yürüme ağırlığı w)
        const v = s.speed / fps;
        const dist = clamp(distRamp(t, T, R) * v, 0, s.len);
        let i = 1; while (i < s.cum.length - 1 && s.cum[i] < dist) i++;
        const a = s.pts[i - 1], b = s.pts[i], u = (dist - s.cum[i - 1]) / Math.max(1e-6, s.cum[i] - s.cum[i - 1]);
        x = lerp(a.x, b.x, u); y = lerp(a.y, b.y, u);
        // Yön: yolun ileri bir noktasına bakarak yumuşak dönüş
        const ahead = clamp(dist + 0.25 * S, 0, s.len);
        let j = 1; while (j < s.cum.length - 1 && s.cum[j] < ahead) j++;
        const a2 = s.pts[j - 1], b2 = s.pts[j], u2 = (ahead - s.cum[j - 1]) / Math.max(1e-6, s.cum[j] - s.cum[j - 1]);
        const hx = lerp(a2.x, b2.x, u2) - x, hy = lerp(a2.y, b2.y, u2) - y;
        if (Math.hypot(hx, hy) > 1e-4) yaw = Math.atan2(hy, hx) / DEG;
        if (f <= s.f1) { walkW = ss(t / R) * ss((T - t) / R); phase = dist / (2 * s.stride); stride = s.stride; bounce = s.bounce; lean = walkW * 5; }
      } else if (s.kind === 'turn') {
        // Yerinde dönüş: küçük adımlarla (ayaklar kısa adım atar)
        const u = ss((f - s.f0) / (s.f1 - s.f0));
        const from = yaw;
        yaw = from + wrap180(s.yaw - from) * u;
        if (f < s.f1) { walkW = 0.45 * Math.sin(Math.PI * u); phase = (f - s.f0) / secs(0.55); stride = 0.03 * S; }
      } else if (s.kind === 'hop') {
        const t = f - s.f0, A = s.antic, air = s.air;
        const from = [x, y], to = s.to || from;
        if (t < A) { squash = 1 - 0.22 * ss(t / A); }
        else if (t < A + air) {
          const u = (t - A) / air; squash = lerp(1.18, 1.0, ss(u * 2)) * (u > 0.75 ? lerp(1, 1.1, (u - 0.75) / 0.25) : 1);
          hopZ = 4 * s.height * u * (1 - u);
          x = lerp(from[0], to[0], u); y = lerp(from[1], to[1], u);
          if (s.to) yaw = Math.atan2(to[1] - from[1], to[0] - from[0]) / DEG;
        } else if (t <= s.f1 - s.f0) {
          const u = (t - A - air) / (s.f1 - s.f0 - A - air);
          squash = 1 - 0.24 * Math.exp(-u * 5) * Math.cos(u * 9);
          x = to[0]; y = to[1];
        } else { x = to[0]; y = to[1]; }
        if (f > s.f1) { x = to[0]; y = to[1]; }
      }
    }
    return { x, y, yaw, walkW, phase, stride, bounce, hopZ, squash, lean };
  }
  // Yumuşak hızlanma/yavaşlama ile alınan yol (kare cinsinden hız birimi)
  function distRamp(t, T, R) {
    const full = T - R; // rampalar dahil etkin süre
    if (t <= 0) return 0;
    const acc = (tt) => tt < R ? tt * tt / (2 * R) : R / 2 + (tt - R);
    if (t < T - R) return acc(t);
    const d0 = acc(T - R), u = t - (T - R);
    return d0 + u - u * u / (2 * R) + 0 * full;
  }

  /* ---- İfade karışımı ---- */
  function exprAt(f) {
    const list = exprs.filter(e => e.f <= f).sort((a, b) => a.f - b.f);
    let cur = { ...EXPRESSIONS.nötr };
    for (const e of list) {
      const tgt = EXPRESSIONS[e.name] || EXPRESSIONS.nötr, u = (f - e.f) / e.dur;
      const w = u >= 1 ? 1 : easeOutBack(u, 1.2);   // aşma ile otur
      for (const key in cur) cur[key] = lerp(cur[key], tgt[key], w);
    }
    return cur;
  }

  /* ---- Bakış hedefi ---- */
  function lookAt(f) {
    for (let i = looks.length - 1; i >= 0; i--) {
      const L = looks[i];
      if (f >= L.f0 && f <= L.f1) { const t = typeof L.target === 'function' ? L.target(f) : L.target; return { t, w: ss((f - L.f0) / secs(0.25)) * ss((L.f1 - f) / secs(0.25)) }; }
    }
    return null;
  }

  /* ---- Göz kırpma programı: düzensiz aralıklar + ifade/bakış değişimlerinde ---- */
  function blinkTimes(f0, f1) {
    const out = [...blinksExtra];
    let f = f0 + secs(1 + rand() * 1.5);
    while (f < f1) { out.push(f); if (rand() < 0.18) out.push(f + secs(0.28)); f += secs(2.2 + rand() * 3); }
    for (const L of looks) out.push(L.f0 + secs(0.05));
    return out.sort((a, b) => a - b);
  }
  function blinkAmt(f, times) {
    let b = 0;
    for (const t of times) {
      const d = f - t; if (d < -secs(0.06) || d > secs(0.2)) continue;
      // 2–3 kare kapanış (hızlı), kısa tutuş, 4–5 kare açılış (yavaş)
      const close = secs(0.07), hold = secs(0.03), open = secs(0.14);
      const v = d < 0 ? 0 : d < close ? ss(d / close) : d < close + hold ? 1 : 1 - ss((d - close - hold) / open);
      b = Math.max(b, v);
    }
    return b;
  }

  /* ---- Hareketler (kol) ---- */
  function armPose(f, side, rt) {
    // Yürüyüşte karşı kol salınımı (hafif gecikmeli → devam eden hareket)
    const sw = Math.sin((rt.phase - 0.06) * Math.PI * 2) * side;
    let shY = -22 * rt.walkW * sw, shX = side * (8 + 4 * rt.walkW), elY = -(14 + 18 * rt.walkW * Math.max(0, -sw));
    // Nefes: omuzlar hafif yükselir
    shX += side * 1.5 * Math.sin(f / fps * Math.PI * 0.5);
    for (const g of gestures) {
      if (f < g.f0 - secs(0.3) || f > g.f1 + secs(0.4)) continue;
      const w = ss((f - g.f0 + secs(0.3)) / secs(0.3)) * ss((g.f1 + secs(0.4) - f) / secs(0.4));
      const t = (f - g.f0) / fps;
      if (g.kind === 'wave' && g.side === side) {
        shY = lerp(shY, -40, w); shX = lerp(shX, side * 150, w);
        elY = lerp(elY, -25 + 30 * Math.sin(t * Math.PI * 2 * 2.2), w);
      } else if (g.kind === 'reach' && g.side === side) {
        shY = lerp(shY, -95, w); shX = lerp(shX, side * 20, w); elY = lerp(elY, -8, w);
      } else if (g.kind === 'cheer') {
        const pump = Math.sin(t * Math.PI * 2 * 1.8) * 12;
        shY = lerp(shY, -30, w); shX = lerp(shX, side * (155 + pump), w); elY = lerp(elY, -30, w);
      }
    }
    return { shX, shY, elY };
  }

  /* ================== Anahtar karelere dökme ================== */
  /**
   * Tüm katmanları f0..f1 arasındaki her kare için hesaplayıp anahtarlar.
   * H(x, y): zemin yüksekliği (ayakların yere basması için).
   */
  k.bake = (f0, f1, H = () => 0) => {
    const times = blinkTimes(f0, f1);
    const key = (o, f, ch) => api.key(o, f, { ...ch, ease: 'linear' });
    // Yay durumları: filiz yaprağı (baş ivmesine tepki), baş gecikmesi
    const dt = 1 / fps;
    let spr = new THREE.Vector2(), sprV = new THREE.Vector2();   // derece, derece/sn
    let prevV = null, prevP = null, prevYaw = null;
    const eyeCur = new THREE.Vector2(), eyeGoal = new THREE.Vector2(); let eyeHold = 0;
    const headCur = new THREE.Vector2();
    const aHead = 1 - Math.pow(0.88, 24 / fps), aEye = 1 - Math.pow(0.35, 24 / fps);
    for (let f = f0; f <= f1; f++) {
      const rt = rootAt(f);
      const ground = H(rt.x, rt.y);
      const t = f / fps;
      // --- Kök ---
      let yaw = rt.yaw;
      if (prevYaw != null) { while (yaw - prevYaw > 180) yaw -= 360; while (yaw - prevYaw < -180) yaw += 360; }
      prevYaw = yaw;
      key(root, f, { p: [rt.x, rt.y, ground + rt.hopZ], rot: [0, 0, yaw] });
      // --- Yürüyüş döngüsü (yerel uzayda): ayaklar ve kalça ---
      const ph = rt.phase, W = rt.walkW, L = rt.stride;
      for (const leg of legs) {
        const p = ((ph + (leg.side > 0 ? 0 : 0.5)) % 1 + 1) % 1;
        let fx, fz = 0, pitch = 0;
        if (p < 0.5) { fx = L / 2 - (p / 0.5) * L; }                                // destek: ayak geriye kayar (yerde sabit)
        else { const s = (p - 0.5) / 0.5, e = ss(s); fx = -L / 2 + e * L; fz = 0.055 * S * Math.sin(Math.PI * s) * rt.bounce; pitch = -25 * Math.sin(Math.PI * s * 1.2) + 15 * Math.max(0, s - 0.8) * 5; }
        fx *= W; fz *= W; pitch *= W;
        const fy = leg.side * 0.1 * S;
        // Yerden yükseklik farkı (eğimli zemin): kökün yere göre ayak yüksekliği
        const c = Math.cos(rt.yaw * DEG), s2 = Math.sin(rt.yaw * DEG);
        const wx = rt.x + c * fx - s2 * fy, wy = rt.y + s2 * fx + c * fy;
        const dz = H(wx, wy) - ground - rt.hopZ * 0.0;
        const hopLift = rt.hopZ > 0 ? -rt.hopZ * 0.15 : 0;
        key(leg.target, f, { p: [fx, fy, fz + dz + hopLift], rot: [0, pitch, 0] });
        leg._t = [fx, fy, fz + dz + hopLift];
      }
      // Kalça: temas anında çöküş, geçişte yükselme (adım başına iki kez), yana salınım
      const bob = W * (0.018 * S * Math.cos(ph * Math.PI * 4 - 0.6)) * rt.bounce;
      const sway = W * 0.018 * S * Math.sin(ph * Math.PI * 2);
      const breath = Math.sin(t * Math.PI * 2 * 0.28);
      const hz = 0.16 * S * (0.9 + 0.1 * rt.squash) + bob - (1 - W) * 0.004 * S * breath;
      key(hips, f, { p: [0, sway, hz], rot: [W * 3 * Math.sin(ph * Math.PI * 2), rt.lean, W * 4 * Math.sin(ph * Math.PI * 2)] });
      // Gövde: sıkış/uz (hacim korunur) + nefes
      const sq = rt.squash * (1 + 0.012 * breath * (1 - W));
      key(body, f, { s: [1 / Math.sqrt(sq), 1 / Math.sqrt(sq), sq] });
      // Bacak IK: kalça ekleminden ayak hedefine yönel, uzunluğu esnet
      for (const leg of legs) {
        const [fx, fy, fz] = leg._t;
        const jx = 0, jy = sway + leg.side * 0.1 * S, jz = hz + 0.02 * S;
        let dx = fx + 0.0 - jx, dy = fy - jy, dz = fz + 0.035 * S - jz;
        const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
        const ry = Math.asin(clamp(-dx, -1, 1)), rx = Math.atan2(dy, -dz);
        // Kalça dönüşünü telafi etmeden küçük hata kabul edilir (çizgi film esnekliği)
        key(leg.hj, f, { rot: [rx / DEG, ry / DEG - rt.lean, 0], s: [1, 1, clamp(len / LEG, 0.7, 1.25)] });
      }
      // --- Bakış: baş ve gözler (yerel uzaya dönüştürülmüş hedef) ---
      const lk = lookAt(f);
      let tYaw = 0, tPitch = 0, w = 0;
      if (lk) {
        const T = lk.t, hx = T[0] - rt.x, hy = T[1] - rt.y, hzz = T[2] - (ground + rt.hopZ + 0.7 * S);
        const c = Math.cos(-rt.yaw * DEG), s2 = Math.sin(-rt.yaw * DEG);
        const lx = c * hx - s2 * hy, ly = s2 * hx + c * hy;
        tYaw = Math.atan2(ly, lx) / DEG; tPitch = Math.atan2(hzz, Math.hypot(lx, ly)) / DEG; w = lk.w;
      }
      // Yürürken baş hafif aşağı, yürüyüşün tersine dengeleyici sallanma
      const idleYaw = 4 * Math.sin(t * 0.37) + 2 * Math.sin(t * 0.91), idlePitch = 2 * Math.sin(t * 0.53);
      const wantHead = new THREE.Vector2(lerp(idleYaw, clamp(tYaw * 0.65, -45, 45), w), lerp(idlePitch - W * 4, clamp(tPitch * 0.6, -25, 30), w));
      headCur.lerp(wantHead, aHead);       // baş gözlerden yavaş gelir
      key(head, f, { rot: [W * -3 * Math.sin(ph * Math.PI * 2) + 2 * Math.sin(t * 0.7), -headCur.y, headCur.x] });
      // Gözler: hedefe sıçrama (saccade) ile ulaşır; kalan açıyı göz yapar
      const ex = exprAt(f);
      const eyeYaw = clamp(lerp(idleYaw * 0.3, tYaw - headCur.x, w), -28, 28), eyePitch = clamp(lerp(0, tPitch - headCur.y, w), -20, 20);
      // Sıçrama (saccade): hedef ara ara güncellenir, göz ona birkaç karede hızla varır ve orada durur
      if (eyeHold <= 0 || Math.hypot(eyeYaw - eyeGoal.x, eyePitch - eyeGoal.y) > 6) { eyeGoal.set(eyeYaw, eyePitch); eyeHold = secs(0.25 + rand() * 0.6); }
      else eyeHold--;
      eyeCur.lerp(eyeGoal, aEye);
      // Mikro hareket: göz hiç tamamen durmaz
      const micro = 0.35 * Math.sin(t * 7.3) + 0.25 * Math.sin(t * 11.9 + 2);
      const bl = blinkAmt(f, times);
      eyes.forEach((e, i) => {
        key(e.ball, f, { rot: [0, -(eyeCur.y + micro), eyeCur.x - e.side * 14 + micro * 0.7] });
        // Kapaklar: açık = −58°, tam kapalı = +88°; ifade (lid) ve aşağı bakışta kapak takibi
        const open = -58 + ex.lid * 70 - Math.min(0, eyeCur.y) * 0.6;
        const upA = lerp(open, 88, bl);
        const lowOpen = 62 - ex.low * 40 + Math.max(0, eyeCur.y) * 0.3;
        const loA = lerp(lowOpen, 30, bl);
        key(e.up, f, { rot: [0, upA, 0] });
        key(e.lo, f, { rot: [0, loA, 0] });
        // Kaşlar: yükseklik ve eğim (iç uç)
        key(e.brow, f, { p: [e.browP[0], e.browP[1], e.browP[2] + ex.brow * 0.035 * S + bl * -0.006 * S], rot: [e.side * (-6 + ex.browTilt), 0, e.side * 10] });
      });
      // Ağız: açıklık, genişlik, gülümseme (köşeler yukarı)
      const talk = 0;
      key(mouthIn, f, { s: [0.02 * S, 0.055 * S * ex.mouthWide, 0.02 * S * Math.max(0.12, ex.mouthOpen + talk)] });
      corners.forEach((cn, i) => { const sd = i === 0 ? 1 : -1; key(cn, f, { p: [0.004 * S, sd * 0.055 * S * ex.mouthWide, ex.smile * 0.012 * S], rot: [sd * -ex.smile * 35, 0, 0] }); });
      // Kollar
      for (const a of arms) {
        const P = armPose(f, a.side, rt);
        key(a.sh, f, { rot: [P.shX, P.shY, 0] });
        key(a.el, f, { rot: [0, P.elY, 0] });
      }
      // --- İkincil hareket: filiz yaprakları baş ivmesine yay gibi tepki verir ---
      const hp = new THREE.Vector3(rt.x, rt.y, ground + rt.hopZ + hz);
      if (prevP) {
        const v = hp.clone().sub(prevP);
        if (prevV) {
          // İvme (m/sn²), karakterin yerel uzayında
          const acc = v.clone().sub(prevV).multiplyScalar(fps * fps);
          const c = Math.cos(-rt.yaw * DEG), s2 = Math.sin(-rt.yaw * DEG);
          const ax = c * acc.x - s2 * acc.y, ay = s2 * acc.x + c * acc.y;
          // Sönümlü yay (≈2.2 Hz, sönüm oranı 0.22): atalet yüzünden ivmenin tersine eğilir, salınarak yerleşir
          const w0 = 2 * Math.PI * 2.2, K = w0 * w0, Cd = 2 * 0.22 * w0, G = 2.5 * K;
          sprV.x += (-K * spr.x - Cd * sprV.x - G * clamp(ax, -12, 12)) * dt;
          sprV.y += (-K * spr.y - Cd * sprV.y - G * clamp(ay, -12, 12) * 0.7 - G * 0.25 * clamp(acc.z, -20, 20)) * dt;
          spr.addScaledVector(sprV, dt);
        }
        prevV = v;
      }
      prevP = hp;
      const sx = clamp(spr.x, -35, 35), sy = clamp(spr.y, -35, 35);
      key(sprout, f, { rot: [sy * 0.6 + 3 * Math.sin(t * 1.1), -sx * 0.6, 0] });
      key(k.leafTop, f, { rot: [sy * 0.8 + 4 * Math.sin(t * 1.3 + 1), -sx * 0.8, 6 * Math.sin(t * 0.8)] });
    }
    stats.frames = f1 - f0 + 1;
    return k;
  };
  /** Kökün dünya konumu (diğer nesneler için, ör. kamera hedefi) */
  k.posAt = (f, H = () => 0, z = 0.55) => { const rt = rootAt(f); return [rt.x, rt.y, H(rt.x, rt.y) + rt.hopZ + z * S]; };
  k.yawAt = f => rootAt(f).yaw;
  return k;
}
