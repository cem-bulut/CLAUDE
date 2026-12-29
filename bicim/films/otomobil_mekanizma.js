// "Otomobilin Hikâyesi" mekanizma bölümleri: her aracın nasıl çalıştığını gösteren on kısa animasyon.
// Karanlık stüdyoda araç yarı saydam (röntgen) gövdeyle durur; içinde düzenek çalışır, anlatıcı konuşurken
// parçalar etiketlenir. Zamanlama anlatım kaydındaki sözcüklere bağlıdır (otomobil_kurgu.js → cue).
// Yol filmiyle birleştirme: otomobil_kurgu.js (EDIT listesi) ve tools/ses/kurgu.mjs.
//
//   node tools/render.mjs films/otomobil_mekanizma.js --720p --frame 300 -o kare.png

import { loadCar, addCar } from './lib/araba.js';
import { kit, MATS, glowMat, planet, mj } from './lib/mekanizma.js';
import { FPS, N, ZAMAN, mekStart, mekLen, MEK_END, MEK_PRE } from './otomobil_kurgu.js';
import { CHAPTERS } from './otomobil.js';
import { sched, D2R, clamp, lerp, ramp, sm, integ } from './otomobil_mekzaman.js';

const SP = 40;                                   // bölümler arası x aralığı (m)

export default async function mekanizma(api) {
  api.clear();
  api.scene({ start: 1, end: MEK_END, fps: FPS, w: 1920, h: 1080, scale: 100, shadows: true, mbps: 28 });
  api.world({ strength: 0.42, sky: { zenith: '#0a1019', horizon: '#26313f', ground: '#0c0f14', curve: 0.55 } });
  api.post({ motionBlur: globalThis.__MB ?? 0, bloom: 0.38, bloomThreshold: 0.9, bloomRadius: 0.5, exposure: 0.1, contrast: 1.06, saturation: 1.04, vignette: 0.32, grain: 0.012 });

  /* ---------- stüdyo zemini: koyu parlak zemin + ince ışıyan ızgara ---------- */
  const R0 = api.empty({ name: 'Stüdyo' });
  const G = kit(api, R0);
  const X0 = -20, X1 = (N - 1) * SP + 20;
  G.box(X1 - X0 + 40, 60, 0.02, { color: '#080b0f', metal: 0.25, rough: 0.55, clearcoat: 0.25, clearcoatRough: 0.45 }, { p: [(X0 + X1) / 2, 0, -0.01], cast: false });
  {
    const { THREE } = api, list = [], lx = new THREE.BoxGeometry(X1 - X0 + 40, 0.006, 0.002), ly = new THREE.BoxGeometry(0.006, 60, 0.002);
    for (let y = -30; y <= 30; y += 1) list.push([lx, [(X0 + X1) / 2, y, 0.001]]);
    for (let x = Math.ceil(X0 - 20); x <= X1 + 20; x += 1) list.push([ly, [x, 0, 0.001]]);
    G.merge(list, glowMat('#3d6a96', 0.35), { cast: false });
  }
  const sun = api.light('sun', { power: 2.6, color: '#fff3e2', shadow: true, shadowSize: 9, p: [3, -4, 8], target: [0, 0, 0] });
  const rim = api.light('sun', { power: 0.9, color: '#9fc4ff', p: [-6, 5, 4], target: [0, 0, 0] });

  const assets = await Promise.all(CHAPTERS.map(c => loadCar(c.car)));
  const updates = [];

  for (let i = 0; i < N; i++) {
    const ch = CHAPTERS[i], A = assets[i], X = i * SP;
    const f0 = mekStart(i), f1 = f0 + mekLen(i) - 1;
    const car = addCar(api, A, { name: 'Röntgen ' + ch.car, p: [X, 0, 0] });
    ghost(api, car);
    const K = kit(api, car.root);
    const W = (x, y, z) => [X + x, y, z];
    const words = ZAMAN['mek' + i].words;
    const cs = (w, n = 0) => { const m = words.filter(x => x[0].toLocaleLowerCase('tr').startsWith(w.toLocaleLowerCase('tr'))); if (!m[n]) throw new Error(`mek${i}: "${w}"`); return m[n][1]; };
    const fr = s => f0 + Math.round((MEK_PRE + s) * FPS);
    const tn = f => (f - f0) / FPS - MEK_PRE;
    const label = (at, text, s0, o = {}) => api.title({ label: true, at: Array.isArray(at) ? W(...at) : at, local: o.local, text, sub: o.sub, start: fr(s0), end: o.end != null ? fr(o.end) : f1 - 4, dx: o.dx, dy: o.dy, accent: o.accent || ch.accent, size: o.size, fade: 9 });
    const cam = api.camera({ name: 'Mekanizma Kamera ' + i, fov: o_fov(i) });
    const shot = (keys) => { for (const [s, p, a, fov] of keys) api.key(cam, fr(s), { p: W(...p), aim: W(...a), ...(fov ? { fov } : {}) }); };
    const wheels = (ang, steer = 0, which = () => true) => {
      for (const w of car.wheels) {
        if (!which(w)) continue;
        w.spin.rotation.y = (typeof ang === 'function' ? ang(w) : ang) * (w.flip ? -1 : 1);
        if (w.front) w.pivot.rotation.z = (w.flip ? Math.PI : 0) + steer;
      }
    };
    const c = { api, K, car, A, X, W, f0, f1, cs, fr, tn, label, shot, wheels, ch, i, S: sched(i) };
    const update = SCENES[i](c);

    api.cut(f0, cam);
    api.key(sun, Math.max(1, f0 - 1), { p: W(3, -4.5, 8), ease: 'constant' });
    api.key(rim, Math.max(1, f0 - 1), { p: W(-6, 5, 4), ease: 'constant' });
    // başlık ve geçişler
    api.title({ start: f0 + 8, end: f1 - 8, text: 'NASIL ÇALIŞIR', align: 'left', y: 0.065, size: 0.022, spacing: 0.3, color: ch.accent, fade: 12 });
    api.title({ start: f0 + 8, end: f1 - 8, text: HEAD[i], align: 'left', y: 0.105, size: 0.034, spacing: 0.04, weight: 500, color: '#eef3f8', fade: 12 });
    api.title({ card: true, start: f0 - 12, end: f0 + 12, fade: 12 });
    api.title({ card: true, start: f1 - 12, end: f1 + 12, fade: 12 });
    updates.push({ f0, f1, car, update, K });
  }

  api.onFrame(f => {
    for (const u of updates) {
      const on = f >= u.f0 - 1 && f <= u.f1 + 1;
      u.car.root.visible = on;
      if (on) { u.update(f); for (const h of u.K.hooks) h(f); }
    }
  });
}

const o_fov = i => [30, 30, 30, 28, 30, 30, 30, 30, 30, 34][i];
const HEAD = [
  'Buhar kazanı ve cırcır', 'Dört zamanlı tek silindir', 'Dört silindir ve planet vites', 'Aerodinamik ve hidrolik fren',
  'V8 motor', 'Önden çekiş ve diferansiyel', 'ABS ve yakıt enjeksiyonu', 'Hibrit güç bölüşümü', 'Batarya ve elektrik motoru', 'Otonom sürüş algılayıcıları',
];

/** Gövdeyi röntgen camına çevir; koltuk vb. iç parçaları gizle. Tekerlekler yarı saydam (düzeneği örtmesin) */
function ghost(api, car) {
  for (const w of car.wheels) w.spin.traverse(o => { if (o.userData.mat && o.geometry?.attributes?.position?.count) { o.userData.castShadow = false; api.setMaps(o, {}, { opacity: 0.32 }); } });
  for (const o of car.body.children) {
    if (!o.userData.mat || !o.geometry?.attributes?.position?.count || /Teker/.test(o.name)) continue;
    const m = o.name.split(' ').pop();
    if (/seat|leather|wiper|gap|plateText/.test(m)) { o.visible = false; continue; }
    o.userData.castShadow = false; o.userData.mat.surf = undefined;
    const glass = m === 'glass';
    api.setMaps(o, {}, { color: glass ? '#8fb4d8' : '#6d93ba', metal: 0, rough: 0.16, opacity: glass ? 0.2 : 0.34, rim: { min: glass ? 0.1 : 0.06, pow: 3 }, clearcoat: 0.25, clearcoatRough: 0.2, emissive: '#29496b', emissiveStrength: 0.1, specular: 0.35, sheen: 0, transmission: 0 });
  }
}

/* ===================================================================================================== */
const SCENES = [
  /* ---------------------------------------- 0 · Cugnot: buhar ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const AX = [1.55, 0, 0.62];                           // ön aks
    // ateş kutusu ve kazan
    K.cyl(0.34, 0.26, 'iron', { p: [2.42, 0, 0.62] });
    const fire = K.glowBall(0.24, '#ff6a14', { p: [2.42, 0, 0.66], strength: 1.5 });
    const fire2 = K.glowBall(0.14, '#ffc24a', { p: [2.42, 0, 0.7], strength: 1.2 });
    K.sphere(0.47, 'copper', { p: [2.42, 0, 1.2], s: [1, 1, 0.92] });
    K.torus(0.47, 0.025, 'brass', { p: [2.42, 0, 1.2] });
    // basınç göstergesi (yandan, kameraya bakar)
    K.cyl(0.09, 0.03, { color: '#efe8d8', rough: 0.4 }, { axis: 'y', p: [2.3, -0.47, 1.36] });
    K.torus(0.09, 0.012, 'brass', { axis: 'y', p: [2.3, -0.475, 1.36] });
    const needle = K.spinner([2.3, -0.49, 1.36], [0, -1, 0]);
    K.box(0.006, 0.075, 0.004, { color: '#b3261e' }, { p: [0, 0.035, 0], parent: needle });
    // buhar borusu → iki silindir
    const cylY = [0.3, -0.3], cx = 1.86;
    K.tube([[2.42, 0, 1.6], [2.2, 0, 1.72], [1.95, 0, 1.6], [cx, 0, 1.45]], 0.028, 'brass');
    K.bar([cx, -0.3, 1.45], [cx, 0.3, 1.45], 0.026, 'brass');
    const steam = cylY.map(y => K.flow([[2.42, 0, 1.62], [2.2, 0, 1.72], [1.95, 0, 1.6], [cx, 0, 1.47], [cx, y, 1.45], [cx, y, 1.3]], { n: 16, r: 0.018, color: '#dff3ff', strength: 1.8 }));
    const parts = cylY.map(y => {
      K.cyl(0.12, 0.46, 'sleeve', { p: [cx, y, 1.12] });
      K.cyl(0.135, 0.04, 'brass', { p: [cx, y, 1.36] });
      K.cyl(0.135, 0.04, 'brass', { p: [cx, y, 0.89] });
      const pis = K.cyl(0.11, 0.07, 'bright', { p: [cx, y, 1.1] });
      const rodP = K.rod(0.016, 'steel');
      const arm = K.rod(0.022, 'iron');
      const puff = K.glowBall(0.06, '#e8f6ff', { strength: 1.2 });
      const hot = K.glowBall(1, '#cfe9ff', { strength: 1.1 });
      return { y, pis, rodP, arm, puff, hot };
    });
    // cırcır dişlisi ve tetik dili, tekerlek göbeğinin iki yanında
    const ratchet = cylY.map(y => { const s = K.spinner([AX[0], y * 0.62, AX[2]], 'y'); K.gear({ teeth: 16, r: 0.2, w: 0.035, depth: 0.045, parent: s, mat: 'iron' }); return s; });
    const pawls = cylY.map(() => K.rod(0.018, 'brass'));
    K.bar([AX[0], -0.3, AX[2]], [AX[0], 0.3, AX[2]], 0.03, 'iron');

    const { strokes, pres: presOf, tStop } = c.S;
    label([2.42, 0.1, 1.5], 'Bakır kazan', cs('bakır'), { dx: 0.14, dy: -0.1 });
    label([2.42, 0, 0.62], 'Ateş', cs('kaynar') - 0.3, { dx: 0.12, dy: 0.06 });
    label([cx, -0.3, 1.25], 'Buhar silindirleri', cs('silindire'), { dx: -0.16, dy: -0.12 });
    label([AX[0], -0.19, AX[2] + 0.2], 'Cırcır dişlisi', cs('mandal'), { dx: -0.16, dy: 0.1 });
    label([AX[0], -0.2, AX[2] - 0.62], 'Her vuruşta ¼ tur', cs('vuruşta'), { dx: 0.1, dy: 0.06 });
    label([2.3, -0.5, 1.36], 'Basınç', cs('basınç'), { dx: 0.12, dy: -0.08 });
    shot([
      [-1.0, [6.6, -6.4, 2.8], [1.7, 0, 1.05]],
      [cs('silindire') - 0.4, [4.6, -3.9, 2.0], [2.0, 0, 1.05]],
      [cs('mandal') + 0.2, [3.2, -2.9, 1.2], [1.75, 0, 0.85]],
      [cs('basınç') + 0.5, [4.4, -3.6, 1.6], [2.0, 0, 1.0]],
      [tn(c.f1) + 0.2, [4.9, -4.3, 1.9], [2.0, 0, 1.0]],
    ]);
    return f => {
      const t = tn(f), n = strokes(t), k = Math.floor(n), u = n - k;
      // her vuruşta tekerlek 90° döner (vuruşun ortasında hızlı)
      const wa = (k + mj(u)) * Math.PI / 2;
      wheels(w => w.front ? wa : wa * 0.62 / 0.72);
      for (const s of ratchet) s.spin(wa);
      const p = 0.5 + 0.5 * Math.sin(t * 9.1) * 0.3 + 0.2 * Math.sin(t * 23.7);
      fire.set(0.75 + 0.25 * p, [1, 1, 0.8 + 0.2 * p]); fire2.set(0.7 + 0.3 * Math.sin(t * 17.3));
      const pres = presOf(t);
      needle.spin((-60 + 120 * pres) * D2R);
      parts.forEach((P, j) => {
        // j = 0 çift vuruşlarda iner, 1 tek vuruşlarda; iniş: buhar dolu
        const down = (k % 2 === j);
        const d = down ? mj(u) : 1 - mj(u);                // 0 üst → 1 alt
        const z = lerp(1.25, 1.0, n === 0 ? 0.5 * j + 0.25 : d);
        P.pis.position.z = z;
        const ph = lerp(20, -30, n === 0 ? 0.5 * j + 0.25 : d) * D2R;
        const pin = [AX[0] + 0.3 * Math.cos(ph), P.y, AX[2] + 0.3 * Math.sin(ph)];
        P.rodP.set([cx, P.y, z - 0.03], pin);
        P.arm.set([AX[0], P.y, AX[2]], pin);
        pawls[j].set(pin, [AX[0] + 0.2 * Math.cos(ph + 0.5), P.y * 0.62, AX[2] + 0.2 * Math.sin(ph + 0.5)]);
        const act = n > 0 && t < tStop + 1.2 && down ? Math.sin(Math.PI * u) : 0;
        P.hot.set(act * 0.6 * pres, [0.1, 0.1, Math.max(0.01, (1.33 - z) / 2)]);
        P.hot.position.set(cx, P.y, (z + 1.33) / 2 + 0.02);
        // vuruş sonunda egzoz buharı püf
        const pu = n > 0 && !down && u < 0.6 && t < tStop + 1.6 ? 1 - u / 0.6 : 0;
        P.puff.set(pu * 0.9 * pres, [1 + 3 * (1 - pu), 1 + 3 * (1 - pu), 1 + 3 * (1 - pu)]);
        P.puff.position.set(cx - 0.05, P.y * 1.5, 1.45 + 0.35 * (1 - pu));
        steam[j].update(t * 1.6, { scale: (down && n > 0 && t < tStop + 0.6 ? 1 : 0) * pres });
      });
    };
  },

  /* ---------------------------------------- 1 · Benz: dört zaman ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn, api } = c;
    const CC = [-0.95, 0, 0.66];
    const E = K.engine({ c: CC, ax: 'z', up: 'x', cyl: [{ s: 0, ang: 0, fire: 720 }], r: 0.075, l: 0.3, bore: 0.05, plug: true });
    // volan (yatay) ve krank mili
    const fly = K.spinner([CC[0], 0, 0.47], 'z');
    K.cyl(0.3, 0.05, 'iron', { parent: fly }); K.cyl(0.26, 0.052, 'dark', { parent: fly });
    for (let k = 0; k < 6; k++) K.box(0.2, 0.025, 0.054, 'iron', { parent: fly, p: [0.13 * Math.cos(k * Math.PI / 3), 0.13 * Math.sin(k * Math.PI / 3), 0], rot: [0, 0, k * 60] });
    K.cyl(0.02, 0.44, 'steel', { p: [CC[0], 0, 0.67] });
    // konik dişli → yatay mil → kayış kasnağı
    const bvA = K.spinner([CC[0], 0, 0.86], 'z'); K.bevel({ teeth: 14, r: 0.06, w: 0.03, parent: bvA });
    const bvB = K.spinner([CC[0], 0.07, 0.92], 'y'); K.bevel({ teeth: 14, r: 0.06, w: 0.03, parent: bvB });
    K.bar([CC[0], 0.07, 0.92], [CC[0], 0.28, 0.92], 0.014, 'steel');
    const pul1 = K.spinner([CC[0], 0.28, 0.92], 'y'); K.cyl(0.08, 0.05, 'wood', { parent: pul1 }); K.box(0.15, 0.052, 0.01, 'iron', { parent: pul1 });
    const pul2 = K.spinner([-0.3, 0.28, 0.56], 'y'); K.cyl(0.13, 0.05, 'wood', { parent: pul2 }); K.box(0.24, 0.052, 0.012, 'iron', { parent: pul2 });
    const belt = K.chain(K.beltPath([CC[0], 0.92], 0.082, [-0.3, 0.56], 0.132, 0.28), { link: 0.03, r: 0.012, mat: { color: '#6b4a2a', rough: 0.8 } });
    // ara mil (diferansiyel) ve zincirler
    K.bar([-0.3, -0.56, 0.56], [-0.3, 0.56, 0.56], 0.018, 'steel');
    const spr = [0.55, -0.55].map(y => { const s = K.spinner([-0.3, y, 0.56], 'y'); K.gear({ teeth: 12, r: 0.06, w: 0.015, parent: s, mat: 'dark' }); return s; });
    const sprW = [0.55, -0.55].map(y => { const s = K.spinner([-0.7, y, 0.56], 'y'); K.gear({ teeth: 32, r: 0.16, w: 0.015, parent: s, mat: 'dark' }); return s; });
    const chains = [0.55, -0.55].map(y => K.chain(K.beltPath([-0.3, 0.56], 0.062, [-0.7, 0.56], 0.162, y).reverse(), { link: 0.022, r: 0.007 }));
    // karbüratör → emme borusu, egzoz borusu
    K.box(0.12, 0.12, 0.14, 'brass', { p: [-0.42, -0.2, 0.86] });
    const head = [-0.95 + 0.3 + 0.075 + 0.0575 + 0.041 + 0.0125, 0, 0.66];
    K.tube([[-0.42, -0.2, 0.8], [-0.45, -0.1, 0.72], [head[0] + 0.01, -0.04, 0.7]], 0.014, 'brass');
    K.tube([[head[0] + 0.01, 0.04, 0.7], [-0.45, 0.12, 0.72], [-0.3, 0.3, 0.42], [-0.15, 0.32, 0.3]], 0.016, 'iron');
    const fIn = K.flow([[-0.42, -0.2, 0.8], [-0.45, -0.1, 0.72], [head[0] + 0.01, -0.04, 0.7]], { n: 10, r: 0.012, color: '#4aa3ff', strength: 2 });
    const fEx = K.flow([[head[0] + 0.01, 0.04, 0.7], [-0.45, 0.12, 0.72], [-0.3, 0.3, 0.42], [-0.15, 0.32, 0.3]], { n: 14, r: 0.014, color: '#ffae6a', strength: 1.2 });
    // çevrim açısı: anlatımla eşlenmiş yavaş tek çevrim, sonra çalışma hızı
    const { tI, tIe, tCe, tPe, tE0, tEe, theta: cyc } = c.S;
    const hx = head[0] - 0.02;
    label([-0.8, 0, 0.73], 'Silindir', -0.5, { dx: -0.1, dy: -0.12, end: tI - 0.2 });
    const st = [['1 · Emme', 'yakıt + hava içeri', tI, tIe], ['2 · Sıkıştırma', 'karışım sıkışır', tIe, tCe + 0.3], ['3 · Ateşleme', 'kıvılcım, patlama', tCe + 0.3, tPe], ['4 · Egzoz', 'yanmış gaz dışarı', tE0 - 0.2, tEe]];
    for (const [a, b, s0, s1] of st) label([hx, 0, 0.72], a, s0, { sub: b, end: s1, dx: 0.1, dy: -0.15 });
    label([CC[0] - 0.2, -0.05, 0.47], 'Volan', cs('volan'), { dx: -0.12, dy: 0.1 });
    label([-0.62, 0.28, 0.76], 'Kayış', cs('kayış'), { dx: 0.1, dy: -0.12 });
    label([-0.5, -0.55, 0.5], 'Zincir', cs('zincirler'), { dx: 0.08, dy: 0.12 });
    shot([
      [-1.0, [-0.6, -1.45, 1.75], [-0.78, 0, 0.64]],
      [tEe - 0.6, [-0.55, -1.35, 1.7], [-0.78, 0, 0.64]],
      [cs('volan') - 0.2, [0.25, -2.6, 1.9], [-0.7, 0, 0.6]],
      [cs('kayış'), [1.2, -2.9, 1.5], [-0.55, 0, 0.62]],
      [tn(c.f1) + 0.2, [1.6, -3.2, 1.4], [-0.45, 0, 0.58]],
    ]);
    return f => {
      const t = tn(f), cy = cyc(t), th = cy * D2R;
      E.update(cy, { glow: 1 });
      fly.spin(th); bvA.spin(th); bvB.spin(-th); pul1.spin(-th);
      const a2 = -th * 0.082 / 0.132; pul2.spin(a2); belt.update(th * 0.082);
      for (const s of spr) s.spin(a2);
      const aw = a2 * 0.062 / 0.162; for (const s of sprW) s.spin(aw);
      for (const ch of chains) ch.update(-a2 * 0.062);
      wheels(w => w.front ? aw * 0.56 / 0.38 : aw);
      const q = E.cyl[0].q;
      fIn.update(t * 0.5, { scale: q >= 360 && q < 540 ? 1 : 0 });
      fEx.update(t * 0.7, { scale: q >= 180 && q < 360 ? 1 : 0 });
    };
  },

  /* ---------------------------------------- 2 · Model T ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const ord = [0, 180, 540, 360];                       // 1-2-4-3 ateşleme sırası
    const E = K.engine({ c: [1.22, 0, 0.66], ax: 'x', up: 'z', cyl: [0.18, 0.06, -0.06, -0.18].map((s, k) => ({ s, ang: 0, fire: ord[k] })), r: 0.05, l: 0.17, bore: 0.048 });
    K.bar([0.95, 0, 0.66], [1.45, 0, 0.66], 0.018, 'steel');
    const fly = K.spinner([0.9, 0, 0.66], 'x'); K.cyl(0.2, 0.05, 'iron', { parent: fly }); K.box(0.3, 0.04, 0.052, 'dark', { parent: fly });
    // planet vites: güneş (girdi), 3 uydu, taşıyıcı (çıktı), halka/kampana
    const PG = [0.68, 0, 0.66], Zs = 12, Zp = 9, Zr = 30, m = 0.011;
    const sun = K.spinner(PG, 'x'); K.gear({ teeth: Zs, r: Zs * m / 2, w: 0.05, parent: sun, mat: 'bright' });
    const carrier = K.spinner(PG, 'x'); K.cyl(0.16, 0.012, 'dark', { parent: carrier, p: [0, 0, -0.035] });
    const plan = [0, 1, 2].map(k => { const s = K.spinner([0, 0, 0], 'z', { parent: carrier }); s.position.set(Math.cos(k * 2.094) * (Zs + Zp) * m / 2, Math.sin(k * 2.094) * (Zs + Zp) * m / 2, 0); K.gear({ teeth: Zp, r: Zp * m / 2, w: 0.05, parent: s, mat: 'steel' }); return s; });
    const ring = K.spinner(PG, 'x'); K.gear({ teeth: Zr, r: Zr * m / 2, w: 0.05, internal: true, rim: 0.02, parent: ring, mat: 'iron' });
    const band = K.torus(0.205, 0.012, { color: '#6b4a2a', rough: 0.7 }, { axis: 'x', p: PG });
    const bandGlow = K.torus(0.205, 0.02, glowMat('#ff8a3a', 1.6), { axis: 'x', p: PG, cast: false });
    // pedal
    const pedal = K.spinner([0.45, -0.18, 0.5], 'y'); K.box(0.03, 0.06, 0.3, 'dark', { parent: pedal, p: [0, 0, 0.15] }); K.box(0.06, 0.08, 0.015, 'bright', { parent: pedal, p: [0, 0, 0.3] });
    // kardan mili ve arka diferansiyel
    const shaft = K.spinner([-0.3, 0, 0.5], [-1, 0, -0.08]); K.cyl(0.025, 1.85, 'steel', { parent: shaft }); for (let k = 0; k < 6; k++) K.box(0.06, 0.015, 0.02, 'dark', { parent: shaft, p: [0.02, 0, -0.8 + k * 0.32] });
    const crown = K.spinner([-1.27, 0, 0.38], 'y'); K.bevel({ teeth: 36, r: 0.13, w: 0.03, parent: crown });
    K.bar([-1.27, -0.71, 0.38], [-1.27, 0.71, 0.38], 0.025, 'iron');
    K.sphere(0.16, { color: '#2c2d30', metal: 0.6, rough: 0.4, opacity: 0.35 }, { p: [-1.27, 0, 0.38] });
    const num = ['1', '2', '3', '4'];
    const sx = [0.18, 0.06, -0.06, -0.18], top = 0.66 + 0.17 + 0.05 + 0.1;
    [['bir', 0, 0], ['iki', 1, 0], ['dört', 3, 1], ['üç', 2, 0]].forEach(([w, k, nn]) => label([1.22 + sx[k], 0, top], num[k], cs(w, nn), { dx: k === 0 ? 0.05 : 0.04, dy: -0.07 - (k % 2) * 0.04, end: cs('krank') }));
    label([1.0, -0.02, 0.6], 'Krank mili', cs('krank'), { dx: -0.1, dy: 0.12, end: cs('vites') });
    label([PG[0], -0.05, 0.66], 'Güneş dişlisi', cs('güneş'), { dx: -0.12, dy: -0.12 });
    label([PG[0], -0.03, 0.66 + 0.115], 'Uydu dişliler', cs('uydu'), { dx: 0.08, dy: -0.16 });
    label([PG[0], -0.08, 0.66 - 0.205], 'Kampana + fren bandı', cs('kampana'), { dx: 0.1, dy: 0.12 });
    const tB = c.S.tB;
    const { ws, w: wsR } = c.S;
    let ang = { t: -9, s: 0, r: 0, c: 0, p: 0 };
    shot([
      [-1.0, [2.9, -2.4, 1.8], [1.15, 0, 0.8]],
      [cs('krank') - 0.4, [2.4, -1.75, 1.35], [1.15, 0, 0.74]],
      [cs('vites') - 0.1, [1.25, -1.05, 1.0], [0.68, 0, 0.66]],
      [tB + 0.2, [1.1, -1.25, 1.05], [0.64, 0, 0.64]],
      [tn(c.f1) + 0.2, [0.4, -3.3, 1.9], [-0.2, 0, 0.55]],
    ]);
    return f => {
      const t = tn(f), th = ws(t);
      E.update(th / D2R);
      fly.spin(th); sun.spin(th);
      // bant sıkılınca halka durur, taşıyıcı (çıkış) döner. Önce taşıyıcı yükle tutulur.
      const b = sm(t, tB, tB + 0.7), w = wsR(t);
      const wr = (1 - b) * (-Zs / Zr) * w, wcTarget = b * Zs / (Zs + Zr) * w;
      const { wp } = planet(w, wr, Zs, Zr);
      // açıları sayısal tümleme ile (kare aralığı küçük, sırayla çağrılır)
      if (t < ang.t || t - ang.t > 0.5) ang = { t, s: 0, r: 0, c: 0, p: 0 };
      const dt = t - ang.t; ang.t = t; ang.r += wr * dt; ang.c += wcTarget * dt; ang.p += wp * dt;
      ring.spin(ang.r); carrier.spin(ang.c); for (const p of plan) p.spin(ang.p);
      bandGlow.material.emissiveIntensity = 1.6 * b * (0.7 + 0.3 * Math.sin(t * 12)); bandGlow.visible = b > 0.01;
      band.scale.setScalar(1 - 0.03 * b);
      pedal.spin(-0.35 * b);
      shaft.spin(ang.c); crown.spin(-ang.c * 11 / 36);
      wheels(wl => wl.front ? -ang.c * 11 / 36 : -ang.c * 11 / 36);
    };
  },

  /* ---------------------------------------- 3 · Akım çizgisi + hidrolik fren ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn, car } = c;
    // gövdenin orta çizgi profili (üst) ve yan genişliği: röntgen ağının köşelerinden
    const NB = 120, x0 = -2.7, x1 = 2.7, top = new Float32Array(NB).fill(0.3), bot = new Float32Array(NB).fill(0.9), hw = new Float32Array(NB).fill(0);
    for (const o of car.body.children) {
      if (!/paint|glass/.test(o.name)) continue;
      const P = o.geometry.attributes.position;
      for (let k = 0; k < P.count; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k), b = Math.floor((x - x0) / (x1 - x0) * NB);
        if (b < 0 || b >= NB) continue;
        if (Math.abs(y) < 0.2) top[b] = Math.max(top[b], z);
        if (z > 0.55 && z < 0.95) hw[b] = Math.max(hw[b], Math.abs(y));
      }
    }
    const prof = (arr, x, s = 0.25) => { let a = 0, wsum = 0; for (let b = 0; b < NB; b++) { const xb = x0 + (b + 0.5) * (x1 - x0) / NB, w = Math.exp(-(((xb - x) / s) ** 2)); a += arr[b] * w; wsum += w; } return a / wsum; };
    const smax = (a, b, k = 0.12) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(a, b, h) + k * h * (1 - h); };
    const lines = [];
    for (const [h0, gap] of [[0.55, 0.07], [0.85, 0.09], [1.15, 0.12], [1.45, 0.16], [1.8, 0.24], [2.2, 0.32]]) {
      const P = [];
      for (let x = 5.5; x >= -6.5; x -= 0.15) P.push([x, -0.05, smax(h0, prof(top, x, 0.35) + gap)]);
      lines.push(P);
    }
    for (const [y0, gap, z] of [[0.75, 0.06, 0.72], [1.1, 0.12, 0.72], [1.5, 0.2, 0.9]]) {
      const P = [];
      for (let x = 5.5; x >= -6.5; x -= 0.15) P.push([x, -smax(y0, prof(hw, x, 0.35) + gap), z]);
      lines.push(P);
    }
    const flows = lines.map(P => K.flow(P, { n: 70, r: 0.016, color: '#7fe0ff', strength: 1.6, stretch: 3 }));
    // arka uçta küçük girdaplar
    const wake = [0, 1, 2].map(k => K.flow(Array.from({ length: 13 }, (_, j) => [-2.75 - 0.12 * k, -0.05, 0.62 + 0.15 * k + 0.1 * Math.cos(j / 12 * 6.283)].map((v, a) => a === 0 ? v + 0.1 * Math.sin(j / 12 * 6.283) : v)), { n: 6, r: 0.012, color: '#7fe0ff', strength: 1, closed: true }));
    // hidrolik fren
    const MC = [1.0, 0.32, 0.62];
    K.cyl(0.035, 0.18, 'brass', { axis: 'x', p: MC }); K.cyl(0.045, 0.06, { color: '#2b2d31', metal: 0.4, rough: 0.4 }, { p: [MC[0], MC[1], MC[2] + 0.06] });
    const pedal = K.spinner([0.86, 0.32, 0.66], 'y'); K.box(0.03, 0.05, 0.36, 'dark', { parent: pedal, p: [0, 0, -0.18] }); K.box(0.07, 0.08, 0.015, 'bright', { parent: pedal, p: [0, 0, -0.36] });
    const wpos = car.wheels.map(w => [w.x, w.y, w.z]);
    const pipes = wpos.map(([x, y, z]) => {
      const sy = Math.sign(y), P = [[MC[0] + 0.09, MC[1], MC[2]], [1.15, 0.25, 0.42], [x > 0 ? 1.2 : 0.9, sy * 0.25, 0.34], [x, sy * 0.25, 0.34], [x, sy * (Math.abs(y) - 0.12), z]];
      if (x < 0) P.splice(3, 0, [-0.5, sy * 0.25, 0.32]);
      K.tube(P, 0.009, 'copper');
      return K.flow(P, { n: 18, r: 0.013, color: '#ffb347', strength: 2.2 });
    });
    const drums = wpos.map(([x, y, z]) => { K.cyl(0.19, 0.07, 'iron', { axis: 'y', p: [x, y - Math.sign(y) * 0.14, z] }); return K.torus(0.19, 0.018, glowMat('#ff5a2a', 2), { axis: 'y', p: [x, y - Math.sign(y) * 0.14, z], cast: false }); });
    const tA = c.S.tA;
    label([2.3, -0.1, 0.72], 'Yuvarlak burun', cs('yuvarlak'), { dx: 0.1, dy: -0.14, end: tA });
    label([-2.4, -0.1, 0.85], 'Sivrilen kuyruk', cs('sivrilen'), { dx: -0.1, dy: -0.14, end: tA });
    label([MC[0], MC[1], MC[2] + 0.1], 'Ana silindir', cs('pedalına'), { dx: 0.1, dy: -0.12 });
    label([wpos[1][0], wpos[1][1] + 0.14, wpos[1][2] + 0.19], 'Fren kampanası', cs('dört'), { dx: 0.08, dy: -0.12 });
    label([-0.5, -0.25, 0.32], 'Hidrolik hat', cs('hidrolik'), { dx: -0.06, dy: 0.12 });
    shot([
      [-1.0, [0.6, -10.5, 1.7], [-0.2, 0, 1.0]],
      [tA - 1.2, [-0.6, -9.6, 1.6], [-0.2, 0, 1.0]],
      [tA + 0.6, [2.9, -3.2, 1.6], [0.9, 0, 0.45]],
      [cs('borular'), [1.6, -4.2, 3.3], [0.1, 0, 0.3]],
      [tn(c.f1) + 0.2, [1.0, -4.4, 3.5], [0, 0, 0.3]],
    ]);
    const vel = c.S.vel;
    return f => {
      const t = tn(f), af = 1 - sm(t, tA - 0.6, tA + 0.4);
      flows.forEach((F, k) => F.update(t * 6 + k * 0.37, { scale: af }));
      wake.forEach((F, k) => F.update(t * (1.2 + 0.3 * k), { scale: af * 0.8 }));
      const b = sm(t, cs('pedalına'), cs('pedalına') + 0.5);
      pedal.spin(0.3 * b);
      pipes.forEach(F => F.update(t * 1.2, { fill: sm(t, cs('hidrolik') - 0.2, cs('dört')), scale: b }));
      drums.forEach(d => { const g = sm(t, cs('dört') - 0.2, cs('dört') + 0.4); d.visible = g > 0.01; d.material.emissiveIntensity = 2 * g * (0.75 + 0.25 * Math.sin(t * 9)); });
      wheels(w => -vel(t) / w.R);
    };
  },

  /* ---------------------------------------- 4 · V8 ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    const cyl = [];
    for (let n = 1; n <= 8; n++) {
      const left = n % 2 === 1, row = Math.floor((n - 1) / 2);
      cyl.push({ s: 0.2 - row * 0.12 + (left ? 0.02 : -0.02), ang: left ? -45 : 45, fire: order.indexOf(n) * 90 });
    }
    const CC = [1.45, 0, 0.62];
    const E = K.engine({ c: CC, ax: [-1, 0, 0], up: 'z', cyl, r: 0.042, l: 0.16, bore: 0.046, head: null, plug: false });
    // boyalı dökme blok rengi, saten alüminyum, krom: koyu stüdyoda tam metal siyah görünür, bu yüzden metal < 1
    const PAINT = { color: '#9c3b26', metal: 0.25, rough: 0.38, clearcoat: 0.7, clearcoatRough: 0.25 };
    const ALU = { color: '#b9c0c8', metal: 0.55, rough: 0.3, clearcoat: 0.4 };
    const CHROME = { color: '#dfe5ec', metal: 0.6, rough: 0.24, clearcoat: 0.5, clearcoatRough: 0.22 };
    const xs = E.cyl.map(k => k.O.x), x0 = Math.min(...xs) - 0.07, x1 = Math.max(...xs) + 0.07, xm = (x0 + x1) / 2, XL = x1 - x0;
    K.bar([1.12, 0, 0.62], [1.78, 0, 0.62], 0.02, 'steel');
    // titreşim sönümleyici + iki oluklu kasnak; sarı işaret çentiği dönüşü gösterir
    const pul = K.spinner([1.79, 0, 0.62], 'x'), PM = { color: '#c4cad1', metal: 0.5, rough: 0.3 };
    K.cyl(0.075, 0.03, PM, { parent: pul });
    K.cyl(0.06, 0.012, 'black', { parent: pul, p: [0, 0, 0.022] });
    for (const z of [0.038, 0.058]) { K.cyl(0.062, 0.006, PM, { parent: pul, p: [0, 0, z] }); K.cyl(0.05, 0.012, 'dark', { parent: pul, p: [0, 0, z + 0.008] }); }
    K.box(0.012, 0.02, 0.032, { color: '#ffd35a', emissive: '#ffd35a', emissiveStrength: 0.4 }, { parent: pul, p: [0.064, 0, 0] });
    const HX = 0.262;                                   // kapak merkezinin krank ekseninden uzaklığı (D boyunca)
    const ports = { 1: [], [-1]: [] };
    for (const ang of [-45, 45]) {
      const side = Math.sign(Math.sin(ang * D2R)), D = [0, Math.sin(ang * D2R), Math.cos(ang * D2R)], n = [0, -D[1], D[2]];
      const at = (h, w = 0, x = xm) => [x, CC[1] + D[1] * h + n[1] * w, CC[2] + D[2] * h + n[2] * w];
      const rot = [-ang, 0, 0];
      K.box(XL, 0.13, 0.045, PAINT, { p: at(HX), rot });                                // silindir kapağı
      K.box(XL - 0.02, 0.1, 0.03, CHROME, { p: at(HX + 0.037), rot });                   // külbütör kapağı
      for (let k = 0; k < 6; k++) K.box(XL - 0.06, 0.006, 0.006, ALU, { p: at(HX + 0.054, -0.035 + k * 0.014), rot });   // kaburgalar
      K.cyl(0.012, 0.03, 'black', { p: at(HX + 0.065, 0.02, x0 + 0.06), rot });          // yağ kapağı
      K.box(XL + 0.02, 0.012, 0.05, PAINT, { p: at(HX - 0.012, -0.068), rot });          // blok eteği / conta
      for (const k of E.cyl.filter(k => Math.sign(k.D.y) === side)) {
        // buji dışa yatık, kablo dağıtıcıya
        const sp = at(HX - 0.005, -0.075, k.O.x), tip = at(HX + 0.01, -0.11, k.O.x);
        K.bar(sp, tip, 0.006, 'bright'); K.cyl(0.009, 0.02, 'black', { p: tip, axis: [0, n[1], n[2]] });
        K.tube([tip, [k.O.x, tip[1] * 1.15, tip[2] + 0.05], [x0 - 0.02, side * 0.07, 0.93], [x0 - 0.05, side * 0.02, 0.9]], 0.004, { color: '#1c1c1f', rough: 0.6, specular: 0.3 });
        ports[side].push({ x: k.O.x, in: at(HX - 0.01, 0.07, k.O.x), out: at(HX - 0.01, -0.072, k.O.x) });
      }
    }
    // dağıtıcı (motorun arkasında, V aralığında)
    K.cyl(0.03, 0.06, 'black', { p: [x0 - 0.05, 0, 0.88] }); K.cyl(0.035, 0.02, 'dark', { p: [x0 - 0.05, 0, 0.915] });
    // ön kapak, devirdaim pompası, kasnaklar
    K.box(0.03, 0.22, 0.2, PAINT, { p: [x1 + 0.02, 0, 0.66] });
    K.cyl(0.04, 0.12, PAINT, { p: [x1 + 0.09, 0, 0.74], axis: 'x' });
    const fan = K.spinner([x1 + 0.16, 0, 0.74], 'x');
    for (let k = 0; k < 3; k++) K.box(0.17, 0.035, 0.004, { color: '#6b7178', metal: 0.4, rough: 0.4 }, { parent: fan, rot: [0, 0, k * 60] });
    K.cyl(0.025, 0.02, 'dark', { parent: fan });
    // emme manifoldu (V aralığında), karbüratör, hava filtresi
    const MZ = 0.79, carb = [xm, 0, 0.865];
    K.box(XL - 0.06, 0.12, 0.05, ALU, { p: [xm, 0, MZ] });
    K.box(0.09, 0.09, 0.03, ALU, { p: [xm, 0, MZ + 0.035] });
    K.box(0.075, 0.075, 0.07, 'brass', { p: carb });
    const AC = carb[2] + 0.05;
    K.cyl(0.17, 0.008, CHROME, { p: [xm, 0, AC] });                                     // taban
    const pleat = [];
    for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2; pleat.push([new K.THREE.BoxGeometry(0.004, 0.022, 0.05).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0), [xm, 0, AC + 0.029]]); }
    K.merge(pleat, { color: '#d9c48a', rough: 0.85, specular: 0.2 });               // katlanmış kâğıt filtre
    K.cyl(0.172, 0.012, CHROME, { p: [xm, 0, AC + 0.06], r2: 0.16 });               // kapak
    K.cyl(0.11, 0.004, { color: '#2a3442', metal: 0.3, rough: 0.4, clearcoat: 1 }, { p: [xm, 0, AC + 0.067] });
    K.cyl(0.018, 0.012, 'brass', { p: [xm, 0, AC + 0.075] });                         // kelebek somun
    K.box(0.06, 0.01, 0.012, 'brass', { p: [xm, 0, AC + 0.075] });
    const intakes = [], exh = [];
    for (const side of [1, -1]) for (const pt of ports[side]) {
      const P = [[xm, 0, AC + 0.03], [xm, 0, carb[2]], [lerp(xm, pt.x, 0.6), side * 0.03, MZ], pt.in];
      K.tube([[lerp(xm, pt.x, 0.7), side * 0.04, MZ], pt.in], 0.016, ALU);           // kısa emme kanalı
      intakes.push(K.flow(P, { n: 7, r: 0.01, color: '#4aa3ff', strength: 2 }));
      exh.push(pt.out);
    }
    for (const side of [1, -1]) {
      const pts = exh.filter(p => Math.sign(p[1]) === side).sort((a, b) => b[0] - a[0]);
      for (const p of pts) K.tube([p, [p[0], p[1] + side * 0.03, p[2] - 0.05]], 0.014, { color: '#5b4338', metal: 0.6, rough: 0.55 });
      const lg = pts.map(p => [p[0], p[1] + side * 0.03, p[2] - 0.06]);
      const P = [...lg, [x1 - 0.02, side * 0.34, 0.5], [0.6, side * 0.32, 0.36], [0.2, side * 0.3, 0.28], [-1.8, side * 0.32, 0.28], [-2.6, side * 0.4, 0.3]];
      K.tube(P, 0.02, { color: '#6a4c3c', metal: 0.6, rough: 0.5 });
      exh.push(K.flow(P, { n: 40, r: 0.016, color: '#ff9a5a', strength: 1.1 }));
    }
    const exFlows = exh.filter(e => e.update);
    // kardan mili
    const shaft = K.spinner([-0.05, 0, 0.42], [-1, 0, 0]); K.cyl(0.03, 2.8, 'steel', { parent: shaft }); for (let k = 0; k < 7; k++) K.box(0.07, 0.016, 0.025, 'dark', { parent: shaft, p: [0.025, 0, -1.3 + k * 0.42] });
    const crown = K.spinner([-1.5, 0, 0.36], 'y'); K.bevel({ teeth: 40, r: 0.12, w: 0.03, parent: crown });
    K.bar([-1.5, -0.78, 0.36], [-1.5, 0.78, 0.36], 0.026, 'iron');
    label([1.45, -0.18, 0.86], 'V8 motor', cs('kalbi'), { dx: -0.14, dy: -0.1, end: cs('sekiz', 1) });
    label([1.55, -0.2, 0.84], 'Sol sıra', cs('iki'), { dx: -0.12, dy: -0.06, end: cs('her') });
    label([1.55, 0.2, 0.84], 'Sağ sıra', cs('sıra'), { dx: 0.1, dy: -0.06, end: cs('her') });
    label([1.3, 0, 0.62], 'Krank mili', cs('krank'), { dx: 0.08, dy: 0.12, end: cs('her') + 0.4 });
    label([1.45, -0.14, 0.8], 'Ağır çekim: her 90°de bir ateşleme', cs('her'), { dx: -0.12, dy: -0.12, end: cs('güç') + 0.6 });
    label([carb[0], -0.1, carb[2] + 0.02], 'Karbüratör', cs('karbüratör'), { dx: -0.1, dy: -0.1 });
    label([1.35, 0.05, 0.81], 'Emme manifoldu', cs('manifold'), { dx: 0.1, dy: -0.1 });
    label([0.2, -0.3, 0.28], 'Egzoz', cs('homurtu'), { dx: -0.08, dy: 0.1, end: cs('karbüratör') });
    const om = c.S.om;
    shot([
      [-1.0, [4.3, -2.9, 2.3], [1.45, 0, 0.72]],
      [cs('sekiz', 1) - 0.4, [3.5, -0.55, 1.05], [1.45, 0, 0.78]],
      [cs('her') + 0.4, [3.2, -0.45, 1.0], [1.45, 0, 0.76]],
      [cs('homurtu'), [2.9, -2.5, 1.2], [0.6, 0, 0.5]],
      [cs('karbüratör') + 0.3, [2.4, -1.4, 1.9], [1.45, 0, 0.85]],
      [tn(c.f1) + 0.2, [2.2, -1.3, 1.95], [1.45, 0, 0.85]],
    ]);
    return f => {
      const t = tn(f), th = om(t);
      E.update(th / D2R, { glow: 1 });
      pul.spin(th); fan.spin(th); shaft.spin(th / 3); crown.spin(-th / 3 * 11 / 40);
      wheels(-th / 3 * 11 / 40);
      const fl = sm(t, cs('karbüratör') - 0.2, cs('karbüratör') + 0.6);
      intakes.forEach((F, k) => F.update(t * 0.35 + k * 0.03, { scale: fl }));
      const ex = sm(t, cs('homurtu') - 0.4, cs('homurtu') + 0.4);
      exFlows.forEach(F => F.update(t * 2.5, { scale: ex }));
    };
  },

  /* ---------------------------------------- 5 · Önden çekiş ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const ord = [0, 180, 540, 360];
    const E = K.engine({ c: [1.52, 0.1, 0.55], ax: 'y', up: [0.25, 0, 1], cyl: [0.27, 0.18, 0.09, 0.0].map((s, k) => ({ s: s - 0.13, ang: 0, fire: ord[k] })), r: 0.038, l: 0.13, bore: 0.038 });
    K.bar([1.52, -0.1, 0.55], [1.52, 0.27, 0.55], 0.016, 'steel');
    // vites kutusu (yarı saydam kutu, içinde iki dişli)
    K.box(0.26, 0.16, 0.26, { color: '#8e99a6', metal: 0.5, rough: 0.35, opacity: 0.25 }, { p: [1.42, -0.2, 0.46] });
    const g1 = K.spinner([1.52, -0.2, 0.55], 'y'); K.gear({ teeth: 14, r: 0.05, w: 0.03, parent: g1 });
    const g2 = K.spinner([1.42, -0.2, 0.42], 'y'); K.gear({ teeth: 22, r: 0.08, w: 0.03, parent: g2 });
    // diferansiyel: halka dişli + taşıyıcı + uydu ve yan dişliler
    const DF = [1.2, -0.2, 0.285];
    const g3 = K.spinner([1.32, -0.29, 0.38], 'y'); K.gear({ teeth: 12, r: 0.045, w: 0.03, parent: g3 });
    const ringD = K.spinner(DF, 'y'); K.gear({ teeth: 40, r: 0.11, w: 0.03, parent: ringD, mat: 'brass', hole: 0.07 });
    const cage = K.spinner(DF, 'y'); K.torus(0.06, 0.008, 'steel', { parent: cage, axis: 'x' });
    const spid = [1, -1].map(sg => { const s = K.spinner([0, sg * 0.045, 0], [0, sg, 0], { parent: cage }); K.bevel({ teeth: 10, r: 0.03, w: 0.018, parent: s, mat: 'bright' }); return s; });
    // uydular taşıyıcı içinde x ekseninde: kafes yerel eksenleri y→ (taşıyıcının z'si dünya y)
    const sideL = K.spinner([DF[0], DF[1] + 0.045, DF[2]], 'y'); K.bevel({ teeth: 14, r: 0.04, w: 0.02, parent: sideL, mat: 'steel' });
    const sideR = K.spinner([DF[0], DF[1] - 0.045, DF[2]], [0, -1, 0]); K.bevel({ teeth: 14, r: 0.04, w: 0.02, parent: sideR, mat: 'steel' });
    // aks milleri ve homojen mafsallar
    const axL = K.spinner([1.2, 0.0, 0.285], 'y'), axR = K.spinner([1.2, 0.0, 0.285], 'y');
    K.cyl(0.018, 0.52, 'steel', { parent: axL, p: [0, 0, 0.33] }); K.cyl(0.018, 0.36, 'steel', { parent: axR, p: [0, 0, -0.43] });
    for (const y of [0.1, 0.6, -0.27, -0.6]) K.sphere(0.04, 'black', { p: [1.2, y, 0.285] });
    // düz taban vurgusu
    const floor = K.box(1.9, 1.2, 0.01, glowMat('#58dcff', 0.15), { p: [-0.3, 0, 0.3], cast: false });
    label([1.52, 0.1, 0.75], 'Enine motor', cs('enine'), { dx: 0.1, dy: -0.1, end: cs('virajda') - 0.3 });
    label([1.42, -0.28, 0.58], 'Vites kutusu', cs('vites'), { dx: -0.12, dy: -0.12, end: cs('virajda') - 0.3 });
    label([DF[0], DF[1] - 0.03, DF[2] + 0.11], 'Diferansiyel', cs('diferansiyel'), { dx: -0.1, dy: -0.14, end: cs('kardan') });
    label([1.2, -0.45, 0.285], 'Aks mili', cs('aks'), { dx: -0.1, dy: 0.1, end: cs('virajda') - 0.3 });
    label([1.2, 0.69, 0.57], 'Dış teker: daha hızlı', cs('dış'), { dx: 0.1, dy: -0.12, end: cs('kardan') });
    label([1.2, -0.69, 0.57], 'İç teker: daha yavaş', cs('dış') + 0.4, { dx: -0.1, dy: -0.12, end: cs('kardan') });
    label([-0.4, -0.3, 0.3], 'Kardan tüneli yok, düz taban', cs('kardan'), { dx: -0.1, dy: -0.1 });
    shot([
      [-1.0, [3.5, -2.8, 1.9], [1.3, 0, 0.45]],
      [cs('vites') - 0.4, [2.35, -1.35, 0.95], [1.3, -0.15, 0.4]],
      [cs('aks') + 0.4, [2.3, -1.25, 0.8], [1.22, -0.15, 0.32]],
      [cs('virajda') - 0.3, [2.8, -0.2, 3.2], [1.0, 0, 0.3]],
      [cs('kardan') - 0.2, [2.6, -0.1, 3.3], [0.9, 0, 0.3]],
      [cs('kabin') + 0.3, [0.5, -4.2, 2.1], [-0.2, 0, 0.45]],
      [tn(c.f1) + 0.2, [0.1, -4.4, 2.2], [-0.3, 0, 0.45]],
    ]);
    const om = c.S.om;
    return f => {
      const t = tn(f), th = om(t);
      E.update(th / D2R);
      g1.spin(th); g2.spin(-th * 14 / 22);
      const wc = th * 14 / 22 * 12 / 40;                 // diferansiyel taşıyıcı açısı
      g3.spin(-th * 14 / 22); ringD.spin(wc); cage.spin(wc);
      // viraj: dış (sol, +y) teker hızlı. Fark açısı birikir.
      const turn = sm(t, cs('virajda') - 0.4, cs('virajda') + 0.6) * (1 - sm(t, cs('kardan') + 0.5, cs('kardan') + 1.5));
      c._d = (c._d ?? 0); if (c._t == null || t < c._t || t - c._t > 0.5) { c._d = 0; c._t = t; }
      c._d += 0.25 * turn * 2 * Math.PI * 1.2 * 14 / 22 * 12 / 40 * (t - c._t); c._t = t;
      const aL = wc + c._d, aR = wc - c._d;
      axL.spin(aL); axR.spin(aR); sideL.spin(aL); sideR.spin(-aR);
      for (const s of spid) s.spin(c._d * 1.4);
      wheels(w => w.front ? (w.y > 0 ? aL : aR) : wc * 1.0, 18 * D2R * turn);
      floor.material.emissiveIntensity = 0.15 * sm(t, cs('kardan'), cs('kardan') + 0.6); floor.visible = t > cs('kardan') - 0.1;
    };
  },

  /* ---------------------------------------- 6 · ABS + enjeksiyon ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn, car } = c;
    const wf = car.wheels.find(w => w.front && w.y < 0);
    const WC = [wf.x, wf.y + 0.13, wf.z];
    const disc = K.spinner(WC, 'y'); K.cyl(0.21, 0.025, 'steel', { parent: disc }); K.cyl(0.13, 0.027, 'dark', { parent: disc });
    const tone = K.spinner([WC[0], WC[1] + 0.04, WC[2]], 'y'); K.gear({ teeth: 40, r: 0.1, w: 0.012, depth: 0.012, parent: tone, mat: 'bright' });
    const sensor = K.cyl(0.012, 0.06, 'black', { axis: 'z', p: [WC[0], WC[1] + 0.04, WC[2] - 0.135] });
    const sLed = K.glowBall(0.016, '#7dff9a', { p: [WC[0], WC[1] + 0.04, WC[2] - 0.17], strength: 3 });
    const cal = K.box(0.1, 0.06, 0.09, { color: '#b3261e', metal: 0.3, rough: 0.35, clearcoat: 0.6 }, { p: [WC[0] - 0.12, WC[1], WC[2] + 0.15] });
    const calGlow = K.glowBall(0.055, '#ff5a2a', { p: [WC[0] - 0.12, WC[1], WC[2] + 0.15], strength: 2.4 });
    const MOD = [1.75, -0.45, 0.66];
    K.box(0.16, 0.12, 0.12, { color: '#4a5560', metal: 0.7, rough: 0.35 }, { p: MOD });
    const valve = K.glowBall(0.03, '#ffd04a', { p: [MOD[0], MOD[1] - 0.065, MOD[2] + 0.03], strength: 3 });
    const lineP = [[MOD[0] - 0.05, MOD[1] - 0.06, MOD[2] - 0.05], [1.6, -0.55, 0.55], [WC[0] - 0.12, WC[1], WC[2] + 0.22]];
    K.tube(lineP, 0.008, 'copper');
    const fluid = K.flow(lineP, { n: 12, r: 0.012, color: '#ffb347', strength: 2 });
    K.tube([[WC[0], WC[1] + 0.04, WC[2] - 0.17], [1.5, -0.55, 0.4], [MOD[0], MOD[1], MOD[2] - 0.06]], 0.005, 'black');
    const sig = K.flow([[WC[0], WC[1] + 0.04, WC[2] - 0.17], [1.5, -0.55, 0.4], [MOD[0], MOD[1], MOD[2] - 0.06]], { n: 10, r: 0.008, color: '#7dff9a', strength: 2.5 });
    // enjeksiyonlu motor (enine dört silindir) ve enjektörler
    const ord = [0, 180, 540, 360];
    const E = K.engine({ c: [1.8, 0.12, 0.6], ax: 'y', up: [0.2, 0, 1], cyl: [0.27, 0.18, 0.09, 0.0].map((s, k) => ({ s: s - 0.13, ang: 0, fire: ord[k] })), r: 0.038, l: 0.13, bore: 0.038 });
    const rail = [];
    for (const k of E.cyl) {
      const hd = k.O.clone().add(k.D.clone().multiplyScalar(0.13 + 0.038 + 0.044 + 0.021));
      const inj = [hd.x - 0.06, hd.y, hd.z + 0.02];
      K.cyl(0.01, 0.07, 'bright', { axis: [0.6, 0, 0.8], p: [inj[0] - 0.02, inj[1], inj[2] + 0.03] });
      const spray = K.glowBall(1, '#9fe0ff', { p: [inj[0] + 0.012, inj[1], inj[2] - 0.02], strength: 2 });
      spray.quaternion.setFromUnitVectors(new K.THREE.Vector3(0, 0, 1), new K.THREE.Vector3(0.5, 0, -0.85));
      k.spray = spray; rail.push([inj[0] - 0.045, inj[1], inj[2] + 0.07]);
    }
    K.tube([[rail[0][0], rail[0][1] + 0.08, rail[0][2]], ...rail, [rail[3][0], rail[3][1] - 0.1, rail[3][2]]], 0.012, 'steel');
    K.box(0.14, 0.1, 0.03, { color: '#1f4a2c', rough: 0.4 }, { p: [1.95, -0.35, 0.9] });
    label([WC[0], WC[1] + 0.04, WC[2] - 0.17], 'Hız algılayıcı', cs('dönüşünü') - 0.3, { dx: 0.1, dy: 0.1, end: cs('yakıt') - 0.3 });
    label([MOD[0], MOD[1], MOD[2] + 0.07], 'ABS valfi', cs('valf'), { dx: 0.08, dy: -0.12, end: cs('yakıt') - 0.3 });
    label([WC[0] - 0.12, WC[1] - 0.03, WC[2] + 0.2], 'Kaliper', cs('basıncı'), { dx: -0.12, dy: -0.1, end: cs('böylece') });
    label([WC[0] - 0.12, WC[1] - 0.03, WC[2] + 0.2], 'Ağır çekim: gerçekte saniyede 15 kez', cs('saniyede'), { dx: -0.12, dy: -0.1, end: cs('direksiyon') });
    label([1.95, -0.35, 0.92], 'Kontrol birimi', cs('yakıt') + 0.1, { dx: -0.1, dy: -0.1 });
    label([rail[1][0], rail[1][1], rail[1][2]], 'Enjektörler', cs('enjeksiyonu'), { dx: 0.1, dy: -0.12 });
    shot([
      [-1.0, [3.3, -2.25, 0.85], [1.3, -0.6, 0.38]],
      [cs('valf') - 0.6, [2.9, -1.9, 1.0], [1.45, -0.55, 0.45]],
      [cs('böylece'), [3.2, -1.9, 1.1], [1.45, -0.5, 0.45]],
      [cs('direksiyon') - 0.2, [4.4, -1.0, 3.0], [1.0, 0, 0.3]],
      [cs('yakıt') - 0.3, [3.9, -1.4, 2.5], [1.3, 0, 0.4]],
      [cs('enjeksiyonu') + 0.4, [2.85, -0.95, 1.35], [1.8, 0.05, 0.72]],
      [tn(c.f1) + 0.2, [2.75, -0.85, 1.3], [1.8, 0.05, 0.72]],
    ]);
    const { tB, tA0, tA1, vCar: vOf, abs, om: omE } = c.S;
    let st = { t: -9, a: 0, car: 0 };
    return f => {
      const t = tn(f);
      if (t < st.t || t - st.t > 0.5) st = { t, a: 0, car: 0 };
      const dt = t - st.t; st.t = t;
      const vCar = vOf(t), { slip, press } = abs(t);
      const vW = vCar * (1 - slip);
      st.a += vW / wf.R * dt; st.car += vCar / wf.R * dt;
      disc.spin(st.a); tone.spin(st.a);
      const steer = sm(t, cs('direksiyon') - 0.3, cs('direksiyon') + 0.6) * (1 - sm(t, cs('yakıt') - 0.2, cs('yakıt') + 0.6)) * 22 * D2R;
      wheels(w => (w === wf ? st.a : st.car), steer);
      calGlow.set(press * (t > tB ? 1 : 0)); cal.position.y = WC[1] - 0.004 * press;
      valve.set(t >= tA0 && t < tA1 ? (press > 0.5 ? 0.25 : 1) : 0.15);
      fluid.update(t * (press > 0.5 ? 1.2 : -1.2), { scale: t > tB ? 1 : 0 });
      sLed.set(0.4 + 0.6 * ((Math.floor(st.a / (2 * Math.PI / 40)) % 2 + 2) % 2));
      sig.update(t * 1.5, { scale: sm(t, cs('frenlemede') - 0.2, cs('frenlemede') + 0.3) });
      const ein = sm(t, cs('yakıt') - 0.6, cs('yakıt'));
      const th = omE(t);
      E.update(th / D2R, { glow: ein });
      for (const k of E.cyl) { const q = k.q, on = q >= 380 && q < 470 ? Math.sin((q - 380) / 90 * Math.PI) : 0; k.spray.set(on * ein, [0.022, 0.022, 0.05]); }
    };
  },

  /* ---------------------------------------- 7 · Hibrit ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const PS = [1.3, -0.08, 0.45], Zs = 30, Zr = 78, Zp = 24, m = 0.0032;
    const E = K.engine({ c: [1.5, 0.38, 0.56], ax: 'y', up: [0.2, 0, 1], cyl: [0.18, 0.09, 0, -0.09].map((s, k) => ({ s, ang: 0, fire: [0, 180, 540, 360][k] })), r: 0.035, l: 0.12, bore: 0.035 });
    K.bar([1.5, 0.2, 0.56], [1.5, 0.62, 0.56], 0.015, 'steel');
    const eg = K.spinner([1.5, 0.2, 0.56], 'y'); K.gear({ teeth: 16, r: 0.06, w: 0.02, parent: eg });
    // güç bölüşüm planet dişlisi (yarı saydam muhafaza)
    K.cyl(0.18, 0.12, { color: '#8e99a6', metal: 0.4, rough: 0.3, opacity: 0.18 }, { axis: 'y', p: PS });
    const sun = K.spinner(PS, 'y'); K.gear({ teeth: Zs, r: Zs * m / 2, w: 0.04, parent: sun, mat: 'bright' });
    const carrier = K.spinner(PS, 'y'); K.cyl(0.13, 0.01, 'dark', { parent: carrier, p: [0, 0, 0.03] });
    const plan = [0, 1, 2, 3].map(k => { const s = K.spinner([0, 0, 0], 'z', { parent: carrier }); s.position.set(Math.cos(k * Math.PI / 2) * (Zs + Zp) * m / 2, Math.sin(k * Math.PI / 2) * (Zs + Zp) * m / 2, 0); K.gear({ teeth: Zp, r: Zp * m / 2, w: 0.04, parent: s }); return s; });
    const ring = K.spinner(PS, 'y'); K.gear({ teeth: Zr, r: Zr * m / 2, w: 0.04, internal: true, rim: 0.015, parent: ring, mat: 'iron' });
    // jeneratör (MG1) ve elektrik motoru (MG2)
    const mg = (y, r, len, col) => { K.cyl(r, len, { color: '#5b6672', metal: 0.6, rough: 0.35, opacity: 0.3 }, { axis: 'y', p: [PS[0], y, PS[2]] }); const s = K.spinner([PS[0], y, PS[2]], 'y'); K.cyl(r * 0.72, len * 0.9, 'coil', { parent: s }); K.box(r * 1.4, 0.02, len * 0.92, col, { parent: s }); return s; };
    const mg1 = mg(-0.2, 0.1, 0.1, 'green'), mg2 = mg(-0.36, 0.13, 0.16, 'blue');
    K.bar([PS[0], -0.5, PS[2]], [PS[0], 0.2, PS[2]], 0.012, 'steel');
    const out = K.spinner([1.18, -0.08, 0.32], 'y'); K.gear({ teeth: 24, r: 0.07, w: 0.03, parent: out });
    // batarya (arka koltuk altı), evirici, kablolar
    const BAT = [-0.85, 0, 0.42];
    K.box(0.45, 1.05, 0.22, { color: '#26303b', metal: 0.4, rough: 0.4, opacity: 0.45 }, { p: BAT });
    const level = K.box(0.4, 1.0, 1, glowMat('#58ff9a', 0.8), { p: [BAT[0], 0, BAT[2] - 0.1], cast: false });
    const INV = [1.0, -0.25, 0.8];
    K.box(0.22, 0.18, 0.1, { color: '#b9c2cc', metal: 0.6, rough: 0.3 }, { p: INV });
    const cab1 = [[BAT[0] + 0.2, -0.3, BAT[2] + 0.08], [0.0, -0.35, 0.36], [0.8, -0.3, 0.5], [INV[0], INV[1], INV[2] - 0.05]];
    const cab2 = [[INV[0] + 0.05, INV[1] - 0.05, INV[2] - 0.05], [1.2, -0.38, 0.62], [PS[0], -0.36, PS[2] + 0.14]];
    const cab3 = [[INV[0] + 0.08, INV[1] + 0.05, INV[2] - 0.05], [1.25, -0.2, 0.62], [PS[0], -0.2, PS[2] + 0.11]];
    for (const P of [cab1, cab2, cab3]) K.tube(P, 0.012, { color: '#e06a1a', rough: 0.5 });
    const fBat = K.flow(cab1, { n: 22, r: 0.015, color: '#58dcff' }), fMot = K.flow(cab2, { n: 10, r: 0.015, color: '#58dcff' }), fGen = K.flow(cab3, { n: 10, r: 0.015, color: '#ffd04a' });
    label([1.5, 0.38, 0.82], 'Benzin motoru', cs('benzin'), { dx: 0.1, dy: -0.12, end: cs('kalkışta') });
    label([PS[0], -0.36, PS[2] + 0.13], 'Elektrik motoru', cs('elektrik'), { dx: -0.12, dy: -0.12, end: cs('kalkışta') + 0.4 });
    label([PS[0], -0.2, PS[2] + 0.1], 'Jeneratör', cs('jeneratör'), { dx: 0.06, dy: -0.18, end: cs('kalkışta') });
    label([PS[0], PS[1], PS[2] - 0.1], 'Planet dişli', cs('planet'), { dx: 0.1, dy: 0.12, end: cs('kalkışta') + 0.4 });
    label([BAT[0], -0.5, BAT[2] + 0.1], 'Batarya', cs('elektrikle'), { dx: -0.1, dy: -0.12 });
    label([PS[0], -0.36, PS[2]], 'Yalnız elektrik', cs('kalkışta'), { dx: 0.1, dy: 0.12, end: cs('artınca') });
    label([1.5, 0.38, 0.82], 'Motor devrede', cs('devreye'), { dx: 0.1, dy: -0.12, end: cs('frenlemede') });
    label([PS[0], -0.36, PS[2]], 'Rejeneratif fren: motor → jeneratör', cs('frenlemede') + 0.2, { dx: 0.1, dy: 0.12 });
    shot([
      [-1.0, [3.6, -2.7, 2.0], [1.15, 0.05, 0.5]],
      [cs('jeneratör') - 0.4, [2.35, -1.45, 1.0], [1.3, -0.1, 0.45]],
      [cs('kalkışta') + 0.2, [1.9, -4.1, 2.2], [0.3, 0, 0.45]],
      [cs('devreye') - 0.2, [2.6, -2.1, 1.5], [1.2, 0.05, 0.5]],
      [cs('frenlemede') + 0.4, [1.4, -4.0, 2.4], [0.1, 0, 0.45]],
      [tn(c.f1) + 0.2, [1.0, -4.5, 2.3], [0.25, 0, 0.45]],
    ]);
    const { t1, t3, vCar, eOn, carrier: carAng } = c.S;
    let st = { t: -9, r: 0, c: 0, s: 0, p: 0, w: 0 };
    return f => {
      const t = tn(f);
      if (t < st.t || t - st.t > 0.5) st = { t, r: 0, c: 0, s: 0, p: 0, w: 0 };
      const dt = t - st.t; st.t = t;
      const v = vCar(t), ww = v / 0.31, wr = ww * 4, wc = eOn(t) * 2 * Math.PI * 2.2;
      const ws = ((Zs + Zr) * wc - Zr * wr) / Zs;          // güneş = jeneratör
      const { wp } = planet(ws, wr, Zs, Zr);
      st.r += wr * dt; st.s += ws * dt; st.p += wp * dt; st.w += ww * dt; st.c = carAng(t);
      ring.spin(st.r); carrier.spin(st.c); sun.spin(st.s); for (const p of plan) p.spin(st.p);
      mg1.spin(st.s); mg2.spin(st.r); out.spin(-st.r * 0.5); eg.spin(st.c);
      E.update(st.c / D2R, { glow: eOn(t) });
      wheels(st.w);
      const regen = t > t3 && v > 0.2, drive = t > t1 && t < t3;
      fBat.update(t * (regen ? -0.9 : 0.9), { scale: drive || regen ? 1 : 0 }); fMot.update(t * (regen ? -0.6 : 0.6), { scale: drive || regen ? 1 : 0 });
      fBat.setColor(regen ? '#58ff9a' : '#58dcff'); fMot.setColor(regen ? '#58ff9a' : '#58dcff');
      fGen.update(t * 0.6, { scale: eOn(t) });
      const lv = 0.55 - 0.12 * ramp(t, t1, t3) + 0.3 * ramp(t, t3, t3 + 4);
      level.scale.z = 0.18 * lv; level.position.z = 0.42 - 0.1 + 0.09 * lv;
      level.material.emissiveIntensity = regen ? 1.4 : 0.7;
    };
  },

  /* ---------------------------------------- 8 · Elektrikli ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn } = c;
    const { THREE } = K;
    // taban bataryası: modüller + hücre tepeleri (tek ağ)
    K.box(2.3, 1.3, 0.12, { color: '#2a3542', metal: 0.5, rough: 0.35, opacity: 0.35 }, { p: [0, 0, 0.3] });
    const cg = new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10).rotateX(Math.PI / 2), list = [];
    for (let ix = 0; ix < 36; ix++) for (let iy = 0; iy < 20; iy++) list.push([cg, [-1.08 + ix * 0.0617, -0.59 + iy * 0.062, 0.3]]);
    const cells = K.merge(list, { color: '#3a4a5c', metal: 0.6, rough: 0.3 });
    const cellGlow = K.box(2.24, 1.24, 0.005, glowMat('#58dcff', 0.22), { p: [0, 0, 0.346], cast: false });
    // evirici ve kablolar
    const INV = [-0.95, 0, 0.62];
    K.box(0.3, 0.36, 0.12, { color: '#b9c2cc', metal: 0.6, rough: 0.3 }, { p: INV });
    const dc = [[-0.9, -0.2, 0.37], [-0.95, -0.2, 0.5], [INV[0], -0.12, INV[2] - 0.06]];
    K.tube(dc, 0.016, { color: '#e06a1a', rough: 0.5 });
    const fdc = K.flow(dc, { n: 10, r: 0.016, color: '#58dcff' });
    const M = [-1.48, 0.12, 0.35];
    const phCol = ['#ff5a5a', '#5aff8a', '#5a9aff'];
    const ph = [0, 1, 2].map(k => { const P = [[INV[0] - 0.12, -0.06 + k * 0.06, INV[2] - 0.02], [-1.25, -0.04 + k * 0.06, 0.62], [M[0] + 0.05, M[1] - 0.12 + k * 0.03, M[2] + 0.17]]; K.tube(P, 0.009, { color: phCol[k], rough: 0.5 }); return K.flow(P, { n: 8, r: 0.012, color: phCol[k], strength: 2 }); });
    // motor: stator bobinleri (6), mıknatıslı rotor
    K.cyl(0.17, 0.2, { color: '#7f8a96', metal: 0.6, rough: 0.3, opacity: 0.18 }, { axis: 'y', p: M });
    const coils = [];
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, p = [M[0] + Math.cos(a) * 0.125, M[1], M[2] + Math.sin(a) * 0.125];
      const cl = K.box(0.05, 0.16, 0.05, 'coil', { p, rot: [0, -a / D2R, 0] });
      const gl = K.box(0.056, 0.165, 0.056, glowMat(phCol[k % 3], 1.0), { p, rot: [0, -a / D2R, 0], cast: false });
      coils.push({ gl, k, a });
    }
    const rotor = K.spinner(M, 'y'); K.cyl(0.08, 0.17, 'steel', { parent: rotor });
    for (let k = 0; k < 4; k++) K.box(0.04, 0.03, 0.17, k % 2 ? 'blue' : 'red', { parent: rotor, p: [Math.cos(k * Math.PI / 2) * 0.085, Math.sin(k * Math.PI / 2) * 0.085, 0], rot: [0, 0, k * 90] });
    const fieldArrow = K.spinner([M[0], M[1] - 0.13, M[2]], 'y'); K.cone(0.025, 0.06, glowMat('#ffd04a', 2.5), { parent: fieldArrow, axis: 'x', p: [0.13, 0, 0] }); K.bar([0, 0, 0], [0.1, 0, 0], 0.008, glowMat('#ffd04a', 2.5), { parent: fieldArrow });
    // tek kademeli redüktör
    const gS = K.spinner([M[0], M[1] + 0.16, M[2]], 'y'); K.gear({ teeth: 12, r: 0.04, w: 0.03, parent: gS });
    const gB = K.spinner([M[0] + 0.15, M[1] + 0.16, M[2] - 0.02], 'y'); K.gear({ teeth: 40, r: 0.112, w: 0.03, parent: gB, mat: 'brass' });
    label([0.4, -0.6, 0.36], 'Lityum-iyon hücreler', cs('binlerce'), { dx: 0.1, dy: 0.12, end: cs('statordaki') - 0.2 });
    label([0, -0.66, 0.3], 'Taban bataryası', cs('tabandaki'), { dx: -0.12, dy: -0.12, end: cs('binlerce') });
    label([INV[0], -0.18, INV[2] + 0.06], 'Evirici: DC → 3 faz AC', cs('evirici'), { dx: -0.1, dy: -0.14, end: cs('statordaki') - 0.2 });
    label([M[0], M[1] - 0.12, M[2] + 0.15], 'Stator bobinleri', cs('statordaki'), { dx: 0.1, dy: -0.13 });
    label([M[0], M[1] - 0.13, M[2]], 'Dönen alan → rotor', cs('dönen'), { dx: 0.12, dy: 0.1 });
    label([M[0] + 0.15, M[1] + 0.16, M[2] + 0.1], 'Tek kademeli dişli', cs('tek'), { dx: -0.1, dy: -0.12 });
    shot([
      [-1.0, [2.6, -3.4, 2.9], [-0.1, 0, 0.3]],
      [cs('evirici') - 0.4, [-0.4, -2.3, 1.8], [-0.95, 0, 0.5]],
      [cs('statordaki') - 0.3, [-2.65, -1.35, 1.25], [-1.45, 0.05, 0.36]],
      [cs('tek') - 0.2, [-2.7, -1.3, 1.3], [-1.42, 0.1, 0.36]],
      [tn(c.f1) + 0.2, [-1.2, -3.6, 1.6], [-0.8, 0, 0.35]],
    ]);
    const om = c.S.om;
    return f => {
      const t = tn(f), th = om(t), on = sm(t, cs('statordaki') - 0.3, cs('statordaki') + 0.3);
      cellGlow.material.emissiveIntensity = 0.22 * sm(t, -0.2, 0.6) * (0.7 + 0.3 * Math.sin(t * 3)); cells.visible = true;
      fdc.update(t * 0.6, { scale: sm(t, cs('evirici') - 0.3, cs('evirici') + 0.3) });
      const fa = th + 0.35;                                // alan rotoru az önde götürür
      ph.forEach((F, k) => F.update(t * 0.5, { scale: Math.max(0.15, Math.cos(2 * fa - k * 2 * Math.PI / 3)) * sm(t, cs('alternatif') - 0.3, cs('alternatif') + 0.3) }));
      for (const C of coils) { const I = Math.max(0, Math.cos(2 * (fa - C.a))); C.gl.visible = on * I > 0.02; C.gl.material.emissiveIntensity = 0.9 * on * I; }
      rotor.spin(th); fieldArrow.spin(fa); fieldArrow.visible = on > 0.05;
      gS.spin(th); gB.spin(-th * 12 / 40);
      wheels(w => w.front ? th * 12 / 40 : th * 12 / 40);
    };
  },

  /* ---------------------------------------- 9 · Otonom ---------------------------------------- */
  (c) => {
    const { K, cs, label, shot, wheels, tn, api } = c;
    const { THREE } = K;
    // çevre: öndeki araç, yaya, tabela, şeritler
    const env = kit(api, c.car.root);
    const ahead = [9, 0, 0];
    env.box(4.2, 1.8, 0.7, { color: '#5b6470', metal: 0.4, rough: 0.4 }, { p: [ahead[0], 0, 0.6] });
    env.box(2.2, 1.6, 0.55, { color: '#5b6470', metal: 0.4, rough: 0.4 }, { p: [ahead[0] - 0.3, 0, 1.2] });
    for (const [x, y] of [[-1.4, 0.8], [-1.4, -0.8], [1.4, 0.8], [1.4, -0.8]]) env.cyl(0.34, 0.24, 'rubber', { axis: 'y', p: [ahead[0] + x, y, 0.34] });
    const ped = [6.5, -3.2, 0]; env.cyl(0.2, 1.2, { color: '#8a6a4a', rough: 0.6 }, { p: [ped[0], ped[1], 0.85] }); env.sphere(0.13, { color: '#c49a7a', rough: 0.6 }, { p: [ped[0], ped[1], 1.58] });
    const sign = [12, -3.6, 0]; env.cyl(0.04, 2.2, 'steel', { p: [sign[0], sign[1], 1.1] }); env.cyl(0.38, 0.04, { color: '#c81e1e', rough: 0.4 }, { axis: 'x', p: [sign[0] - 0.03, sign[1], 2.2] }); env.cyl(0.3, 0.045, { color: '#f2f2f2', rough: 0.4 }, { axis: 'x', p: [sign[0] - 0.035, sign[1], 2.2] });
    const lanes = [];
    for (const y of [1.75, -1.75]) for (let x = -6; x < 22; x += 3) lanes.push(env.box(1.6, 0.12, 0.01, { color: '#d8d8d8', rough: 0.6 }, { p: [x, y, 0.006], cast: false }));
    const laneGlow = [];
    for (const y of [1.75, -1.75]) for (let x = -6; x < 22; x += 3) laneGlow.push(env.box(1.62, 0.14, 0.012, glowMat('#7dff9a', 1.6), { p: [x, y, 0.009], cast: false }));
    // lidar
    const LZ = 1.82, L = [0.1, 0, LZ];
    env.cyl(0.11, 0.1, { color: '#1b1d21', metal: 0.5, rough: 0.3 }, { p: [L[0], 0, LZ - 0.04] });
    const lid = env.spinner(L, 'z');
    env.cyl(0.1, 0.08, { color: '#2b2f36', metal: 0.6, rough: 0.25 }, { parent: lid });
    env.box(0.03, 0.08, 0.05, glowMat('#ff3b3b', 2), { parent: lid, p: [0.1, 0, 0] });
    const beams = [];
    for (let k = 0; k < 12; k++) { const el = (-22 + k * 2.4) * D2R, len = Math.min(14, (LZ - 0.05) / Math.max(0.03, Math.sin(-el))); beams.push(env.bar([0, 0, 0], [Math.cos(el) * len, 0, Math.sin(el) * len], 0.004, glowMat('#ff4a4a', 1.4), { parent: lid, cast: false })); }
    // nokta bulutu: çevre yüzeylerinden örnekler, lidar taradıkça belirir
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const P = [], az = [];
    const addPts = (fn, n) => { for (let k = 0; k < n; k++) { const p = fn(k); P.push(p); az.push(Math.atan2(p[1], p[0] - L[0])); } };
    addPts(() => [ahead[0] - 2.1, (rnd() - 0.5) * 1.8, 0.3 + rnd() * 0.6], 160);
    addPts(() => [ahead[0] - 2.1 + rnd() * 3, -0.9, 0.3 + rnd() * 0.6], 120);
    addPts(() => { const a = rnd() * 6.283; return [ped[0] + Math.cos(a) * 0.2, ped[1] + Math.sin(a) * 0.2, 0.3 + rnd() * 1.4]; }, 90);
    addPts(() => [sign[0] - 0.06, sign[1] + (rnd() - 0.5) * 0.7, 1.85 + rnd() * 0.7], 50);
    for (let k = 0; k < 600; k++) { const r = 2.5 + rnd() * 16, a = (rnd() - 0.5) * 2 * Math.PI; P.push([L[0] + Math.cos(a) * r, Math.sin(a) * r, 0.02]); az.push(a); }
    const cloud = env.dots(P, { r: 0.028, color: '#ff6a6a', strength: 2 });
    // radar konisi ve darbeler
    const RD = [2.12, 0, 0.5];
    const cone = env.cone(1.2, 6.6, { color: '#58dcff', emissive: '#58dcff', emissiveStrength: 0.25, opacity: 0.08, rough: 0.2 }, { axis: [-1, 0, 0], p: [RD[0] + 3.3, 0, RD[2]], cast: false });
    const pulses = [0, 1, 2].map(() => env.torus(1, 0.02, glowMat('#58dcff', 2), { axis: 'x', cast: false }));
    const box = env.box(4.4, 2.0, 1.5, { color: '#58dcff', emissive: '#58dcff', emissiveStrength: 0.4, opacity: 0.1 }, { p: [ahead[0], 0, 0.85], cast: false });
    // kameralar: görüş konileri
    const camCone = env.cone(2.4, 5, { color: '#ffd04a', emissive: '#ffd04a', emissiveStrength: 0.25, opacity: 0.07 }, { axis: [-1, 0, 0.12], p: [1.0 + 2.5, 0, 1.35 - 0.3], seg: 4, cast: false });
    // yapay zekâ: çip + algılayıcı bağlantıları + planlanan yol
    const chip = env.box(0.22, 0.22, 0.03, glowMat('#b07dff', 1.5), { p: [0, 0, 0.75], cast: false });
    const wires = [[L[0], 0, LZ - 0.1], [RD[0] - 0.1, 0, RD[2]], [1.0, 0, 1.3]].map(s => env.flow([s, [lerp(s[0], 0, 0.5), 0, lerp(s[2], 0.75, 0.5) + 0.1], [0, 0, 0.76]], { n: 8, r: 0.014, color: '#b07dff', strength: 2.2 }));
    const pathPts = []; for (let k = 0; k <= 40; k++) { const x = 2.3 + k * 0.3; pathPts.push([x, -1.6 * mj(ramp(x, 4, 8)), 0.02]); }
    const path = env.flow(pathPts, { n: 40, r: 0.05, color: '#7dff9a', strength: 1.8, stretch: 2.5 });
    label([L[0], 0, LZ + 0.05], 'Lidar', cs('tavandaki'), { dx: 0.08, dy: -0.12 });
    label([ahead[0] - 2.1, 0.3, 1.0], 'Nokta bulutu', cs('noktalarıyla'), { dx: 0.1, dy: -0.12, end: cs('radar') });
    label([RD[0], 0, RD[2]], 'Radar', cs('radar'), { dx: -0.1, dy: 0.12 });
    label([ahead[0], 0.2, 1.55], 'Mesafe 7 m · hız 38 km/sa', cs('uzaklığını'), { dx: 0.08, dy: -0.12, end: cs('yapay') });
    label([1.0, 0, 1.35], 'Kameralar', cs('kameralar'), { dx: -0.1, dy: -0.12, end: cs('yapay') });
    label([sign[0], sign[1], 2.2], 'İşaret', cs('işaretleri'), { dx: 0.08, dy: -0.1, end: cs('yapay') });
    label([0, 0, 0.78], 'Yapay zekâ', cs('yapay'), { dx: -0.1, dy: -0.12 });
    label([6.5, -1.2, 0.02], 'Seçilen yol', cs('sonraki'), { dx: 0.06, dy: -0.12 });
    shot([
      [-1.0, [-6.5, -5.2, 4.4], [3.0, 0, 0.6]],
      [cs('radar') - 0.6, [-5.2, -6.0, 3.0], [4.0, 0, 0.6]],
      [cs('radar') + 0.6, [3.2, -6.6, 2.4], [5.5, 0, 0.6]],
      [cs('kameralar'), [-1.5, -5.2, 2.6], [5.0, -1.0, 0.6]],
      [cs('yapay') + 0.2, [-3.6, -4.6, 5.0], [3.5, -0.5, 0.2]],
      [tn(c.f1) + 0.2, [-4.2, -4.0, 5.4], [3.8, -0.6, 0.2]],
    ], 34);
    const seen = new Float32Array(P.length).fill(-99);
    const tL = cs('tavandaki') - 0.3;
    return f => {
      const t = tn(f), sw = t * 2 * Math.PI * c.S.lidarHz;
      lid.spin(sw);
      const lon = sm(t, tL, tL + 0.4) * (1 - 0.6 * sm(t, cs('yapay') - 0.2, cs('yapay') + 0.5));
      for (const b of beams) b.visible = lon > 0.02;
      // tarama açısını geçen noktalar yanar, sonra yavaşça söner (ilk turdan sonra görünür kalır)
      const swN = ((sw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      cloud.update(k => {
        if (t < tL) return 0;
        let a = ((az[k] % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), d = swN - a; if (d < 0) d += 2 * Math.PI;
        const age = d / (2 * Math.PI * 0.9);
        if (t - age < tL) return 0;
        return lon > 0.05 ? (0.5 + 0.5 * Math.exp(-age * 3)) : 0.35;
      });
      const rOn = sm(t, cs('radar') - 0.3, cs('radar') + 0.3) * (1 - 0.7 * sm(t, cs('yapay') - 0.2, cs('yapay') + 0.5));
      cone.visible = rOn > 0.02; cone.material.opacity = 0.08 * rOn;
      pulses.forEach((p, k) => { const u = ((t * 0.8 + k / 3) % 1); p.visible = rOn > 0.05; p.position.set(RD[0] + u * 6.6, 0, RD[2]); p.scale.setScalar(0.05 + 1.15 * u); p.material.emissiveIntensity = 2 * rOn * (1 - u); });
      box.visible = t > cs('uzaklığını') - 0.2 && t < cs('yapay') + 0.4;
      const cOn = sm(t, cs('kameralar') - 0.3, cs('kameralar') + 0.3) * (1 - 0.7 * sm(t, cs('yapay') - 0.2, cs('yapay') + 0.5));
      camCone.visible = cOn > 0.02; camCone.material.opacity = 0.07 * cOn;
      const lg = sm(t, cs('şeritleri') - 0.2, cs('şeritleri') + 0.3) * (1 - sm(t, cs('yapay'), cs('yapay') + 0.6));
      for (const g of laneGlow) { g.visible = lg > 0.02; g.material.emissiveIntensity = 1.6 * lg; }
      const ai = sm(t, cs('yapay') - 0.3, cs('yapay') + 0.3);
      chip.material.emissiveIntensity = 0.4 + 1.6 * ai * (0.8 + 0.2 * Math.sin(t * 8));
      wires.forEach(w => w.update(t * 0.5, { scale: ai }));
      path.update(t * 2.0, { scale: sm(t, cs('sonraki') - 0.4, cs('sonraki') + 0.4) });
      wheels(t * 1.2);
    };
  },
];
