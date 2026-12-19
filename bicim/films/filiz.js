// "Filiz" — Biçim ile betikle yapılmış ~24 sn'lik kısa film. Doğrudan 60 fps olarak canlandırılmıştır.
// Sabah sisi içinde bir orman çayırı. Başında küçük bir filiz taşıyan Filiz, bir kelebek görür, peşinden
// yürür, çiçeğe konan kelebeğe dokunmaya uzanır... kelebek havalanır, Filiz ona el sallar.
//
// Bu film iki yeniden kullanılabilir kütüphaneyi gösterir:
//   lib/karakter.js — ifadeli karakter (göz kapakları, kornea, kaşlar, ağız), IK'lı yürüyüş döngüsü,
//                     sıçramalı bakış, düzensiz göz kırpma, yay fiziğiyle ikincil hareket
//   lib/doga.js     — arazi, rüzgârda dalgalanan çimen, çiçekler, dallı orman, yosunlu kayalar,
//                     yaprak döküntüsü, havada süzülen polen
//
//   node tools/render.mjs films/filiz.js --1080p -o films/filiz.mp4          (1920×1080, 60 fps)
//   node tools/render.mjs films/filiz.js --4k --start 841 --end 1080           (4K parça)
//   node tools/render.mjs films/filiz.js --engine path --spp 256 --frame 900   (ışın izlenmiş kare)

import * as D from './lib/doga.js';
import { createCharacter } from './lib/karakter.js';

export default async function filiz(api) {
  const { THREE } = api;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const FPS = 60, F = t => Math.round(t * FPS) + 1;
  const END = F(24);

  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, scale: 100, shadows: true, mbps: 24, engine: 'raster', spp: 128, bounces: 5 });
  const sunDir = V(0.5, 0.8, 0.32).normalize();
  api.world({
    strength: 0.9, fog: 0.02, fogColor: '#c9d3cf',
    sky: {
      zenith: '#5b88c4', horizon: '#f0dcc0', ground: '#2a3324', curve: 0.35,
      glow: { dir: sunDir.toArray(), color: '#ffd9a0', size: 2.2, power: 7, halo: 0.6 },
    },
  });
  // 60 fps'de 180° obtüratör = 1/120 sn: daha az bulanıklık gerekir, 2 alt kare yeterli
  api.post({
    motionBlur: 2, shutter: 0.5, bloom: 0.55, bloomThreshold: 0.85, bloomRadius: 0.75,
    exposure: 0.6, contrast: 1.06, saturation: 1.08, temperature: 0.05, tint: 0.01,
    lift: [0.015, 0.018, 0.03], gain: [1.03, 1.0, 0.96], vignette: 0.22, grain: 0.02,
  });

  /* ================= Çevre ================= */
  const START = [-3.1, -1.1], STOP = [0.72, 0.48], FL = [1.32, 0.72];
  const PATH = [START, [-1.7, -0.35], [-0.4, 0.25], STOP];
  const H0 = D.hills({ seed: 4, amp: 1.4, scale: 0.05, flat: { x: -1, y: 0, r: 5, z: 0 }, detail: 0.05 });
  const H = (x, y) => H0(x, y);
  D.terrain(api, { size: 90, div: 150, height: H, color: '#44602f', sheen: 0.3 });
  const distPath = (x, y) => {
    let d = 1e9;
    for (let i = 1; i < PATH.length; i++) {
      const [ax, ay] = PATH[i - 1], [bx, by] = PATH[i], vx = bx - ax, vy = by - ay;
      const u = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      d = Math.min(d, Math.hypot(x - ax - vx * u, y - ay - vy * u));
    }
    return d;
  };
  // Çimen: patikada seyrek ve kısa (karakterin ayakları okunsun), dışarıda gür
  D.grass(api, { count: 9000, area: D.ring(-1, 0, 0, 7), height: H, blade: [0.07, 0.26], density: (x, y) => 0.25 + 0.75 * D.smooth(distPath(x, y), 0.25, 0.9), wind: { strength: 0.05 }, seed: 3 });
  D.grass(api, { count: 9000, area: D.ring(-1, 0, 7, 22), height: H, blade: [0.12, 0.4], width: 0.024, wind: null, seed: 31, name: 'Uzak Çimen' });
  const flowerArea = D.clusters(D.ring(-1, 0, 1.2, 12), 14, 0.9, 8);
  D.flowers(api, { count: 320, area: flowerArea, height: H, exclude: [[FL[0], FL[1], 0.25]], seed: 9 });
  D.forest(api, { count: 46, area: D.ring(-1, 0, 13, 34), height: H, seed: 21, heightRange: [6, 11] });
  D.forest(api, { count: 8, area: D.ring(-1, 0, 9, 13), height: H, seed: 77, heightRange: [4, 7], style: 'çam', leafColors: ['#2b4f2c', '#355c30'], name: 'Genç Ağaçlar' });
  D.rocks(api, { count: 16, area: D.ring(-1, 0, 3.5, 14), height: H, seed: 7 });
  D.rocks(api, { count: 1, area: () => [-3.95, -2.05], height: H, size: [0.75, 0.75], seed: 12, name: 'Büyük Kaya' });
  D.rocks(api, { count: 40, area: D.ring(-1, 0, 0.8, 6), height: H, size: [0.03, 0.09], seed: 15, name: 'Çakıl' });
  D.litter(api, { count: 500, area: D.ring(-1, 0, 2, 16), height: H, seed: 13 });
  D.motes(api, { count: 110, center: [-0.8, 0.2, 1.6], radius: 6, heightRange: 2.4, glow: 1.6, size: 0.008, fps: FPS });

  // Ana çiçek: kelebeğin konacağı büyük, pembe çiçek (hafif salınım)
  const flower = api.empty({ name: 'Ana Çiçek', p: [FL[0], FL[1], H(...FL)] });
  api.mesh('cylinder', { name: 'Ana Çiçek Sapı', parent: flower, params: { radius: 0.008, depth: 0.42, vertices: 8 }, p: [0, 0, 0.21], color: '#3f7a2c', rough: 0.6, smooth: true });
  const bloom = api.empty({ name: 'Çiçek Başı', parent: flower, p: [0, 0, 0.42] });
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * 360;
    const pv = api.empty({ name: 'Taç Pivot', parent: bloom, rot: [0, 0, a] });
    api.mesh('uvsphere', { name: 'Taç Yaprak', parent: pv, params: { radius: 1, segments: 16, rings: 8 }, p: [0.045, 0, 0.012], rot: [0, -22, 0], s: [0.05, 0.024, 0.006], color: '#f07fb5', rough: 0.5, sheen: 0.8, sheenColor: '#ffffff', subsurface: 0.6, subsurfaceColor: '#ff6fa8', smooth: true });
  }
  api.mesh('uvsphere', { name: 'Çiçek Göbeği', parent: bloom, params: { radius: 0.022, segments: 16, rings: 8 }, p: [0, 0, 0.01], s: [1, 1, 0.6], color: '#f3b62a', rough: 0.85, smooth: true });
  for (let f = 1; f <= END; f += 6) {
    const t = f / FPS;
    api.key(flower, f, { rot: [3 * Math.sin(t * 1.3), 2.5 * Math.sin(t * 1.1 + 1), 0], ease: 'auto' });
  }
  const FLTOP = [FL[0], FL[1], H(...FL) + 0.44];

  /* ================= Işık ================= */
  api.light('sun', { name: 'Sabah Güneşi', p: sunDir.clone().multiplyScalar(30).toArray(), target: [0, 0, 0], power: 3.6, color: '#ffe0b0', shadow: true, shadowSize: 12, sunAngle: 1.5 });
  api.light('sun', { name: 'Gök Dolgusu', p: [-20, -25, 30], target: [0, 0, 0], power: 0.45, color: '#a8c0ff', shadow: false });

  /* ================= Karakter ================= */
  const k = createCharacter(api, { name: 'Filiz', palette: 'filiz', fps: FPS });
  k.place(1, START, 25);
  k.blink(F(2.6));
  const walkEnd = k.walk(F(7.0), PATH, { speed: 0.6 });

  /* ================= Kelebek ================= */
  const bf = api.empty({ name: 'Kelebek', s: 2.2 });
  api.mesh('uvsphere', { name: 'Kelebek Gövdesi', parent: bf, params: { radius: 1, segments: 12, rings: 8 }, s: [0.03, 0.006, 0.006], color: '#2a1d14', rough: 0.6, smooth: true });
  const wings = [1, -1].map(side => {
    const hinge = api.empty({ name: 'Kanat Menteşesi', parent: bf });
    const wingMat = { color: '#ff9a2e', rough: 0.45, sheen: 0.9, sheenColor: '#ffe6b0', subsurface: 0.8, subsurfaceColor: '#ffb040', emissive: '#ff8a20', emissiveStrength: 0.12, castShadow: true };
    api.mesh('uvsphere', { name: 'Ön Kanat', parent: hinge, params: { radius: 1, segments: 16, rings: 8 }, p: [0.008, side * 0.03, 0], rot: [0, 0, side * 25], s: [0.024, 0.032, 0.0015], smooth: true, ...wingMat });
    api.mesh('uvsphere', { name: 'Arka Kanat', parent: hinge, params: { radius: 1, segments: 16, rings: 8 }, p: [-0.014, side * 0.022, 0], rot: [0, 0, side * -20], s: [0.018, 0.022, 0.0015], smooth: true, ...wingMat, color: '#e8742a' });
    api.mesh('uvsphere', { name: 'Kanat Beneği', parent: hinge, params: { radius: 1, segments: 10, rings: 6 }, p: [0.014, side * 0.045, 0.0012], s: [0.006, 0.006, 0.0008], color: '#2a1d14', rough: 0.6, smooth: true });
    return { side, hinge };
  });
  // Uçuş yolu: Filiz'in çevresinde merakla dolaşır, patika boyunca önden gider, çiçeğe konar, güneşe doğru yükselir
  const fly1 = new THREE.CatmullRomCurve3([
    V(-6.5, 1.8, 1.7), V(-4.6, 0.4, 1.2), V(-3.4, -0.2, 1.05), V(-2.6, -1.3, 1.0), V(-3.2, -1.9, 1.2),
    V(-2.4, -0.9, 1.05), V(-1.4, -0.1, 1.0), V(-0.2, 0.6, 0.95), V(0.8, 1.0, 0.8), V(FLTOP[0] - 0.12, FLTOP[1] + 0.1, FLTOP[2] + 0.12), V(FLTOP[0], FLTOP[1], FLTOP[2] + 0.012),
  ], false, 'centripetal');
  const fly2 = new THREE.CatmullRomCurve3([V(FLTOP[0], FLTOP[1], FLTOP[2] + 0.012), V(1.5, 0.9, 0.9), V(1.2, 1.4, 1.5), V(2.0, 1.6, 2.1), V(3.4, 2.8, 3.0), V(5.5, 5.5, 4.4)], false, 'centripetal');
  const T_IN = F(4.0), T_LAND = F(14.6), T_LIFT = F(17.4);
  const bfPos = f => {
    if (f < T_LAND) {
      const u = D.smooth(f, T_IN - 30, T_LAND) * 0.3 + 0.7 * Math.max(0, Math.min(1, (f - T_IN) / (T_LAND - T_IN)));
      const p = fly1.getPointAt(Math.max(0, Math.min(1, u)));
      const near = 1 - D.smooth(f, T_LAND - 50, T_LAND);
      return p.add(V(0, 0, near * (0.05 * Math.sin(f / FPS * 9) + 0.03 * Math.sin(f / FPS * 23))));
    }
    if (f < T_LIFT) return V(FLTOP[0], FLTOP[1], FLTOP[2] + 0.012);
    const u = Math.min(1, ((f - T_LIFT) / (END - T_LIFT)) ** 1.3);
    return fly2.getPointAt(u).add(V(0, 0, 0.04 * Math.sin(f / FPS * 10)));
  };
  let prevYaw = 0;
  for (let f = 1; f <= END; f++) {
    const p = bfPos(f), q = bfPos(f + 3), t = f / FPS;
    const landed = f >= T_LAND && f < T_LIFT;
    let yaw = Math.hypot(q.x - p.x, q.y - p.y) > 1e-4 ? Math.atan2(q.y - p.y, q.x - p.x) / Math.PI * 180 : prevYaw;
    if (landed) yaw = prevYaw + 0.15 * Math.sin(t * 2);
    while (yaw - prevYaw > 180) yaw -= 360; while (yaw - prevYaw < -180) yaw += 360;
    prevYaw = yaw;
    api.key(bf, f, { p: p.toArray(), rot: [0, landed ? 0 : -12, yaw], ease: 'linear' });
    // Kanat çırpma: uçarken ~9 Hz, konmuşken yavaş açılıp kapanma
    const flap = landed ? 35 + 30 * Math.sin(t * 2.2) : 10 + 60 * Math.sin(t * Math.PI * 2 * 9);
    for (const w of wings) api.key(w.hinge, f, { rot: [w.side * -flap, 0, 0], ease: 'linear' });
  }
  const bfAt = f => bfPos(f).toArray();

  /* ================= Oyunculuk ================= */
  // 0–4 sn: hareketli bekleme (nefes, küçük baş hareketleri, göz kırpma)
  k.look(F(1.2), F(3.4), [-0.5, 3, 1.4]);             // uzaklara, ormana bakar
  // 4–7 sn: kelebek gelir — önce gözler, sonra baş; merak
  k.look(F(4.4), END, bfAt);
  k.expr(F(4.8), 'meraklı', F(0.4) - 1);
  k.expr(F(6.2), 'mutlu', F(0.35) - 1);
  // 7–14 sn: peşinden yürür (k.walk yukarıda)
  k.expr(F(13.6), 'hayran', F(0.5) - 1);
  // 14–17 sn: çiçeğe konan kelebeğe yavaşça uzanır
  k.reach(F(15.0), F(2.2), -1);
  // 17.4: kelebek havalanır — şaşkınlık, küçük zıplama
  k.expr(F(17.45), 'şaşkın', F(0.12));
  k.hop(F(17.6), null, { height: 0.16, air: F(0.35) });
  // 19+: mutluluk ve el sallama
  k.expr(F(19.0), 'mutlu', F(0.4) - 1);
  k.turn(F(18.9), 55, F(0.6));
  k.wave(F(19.3), F(3.4), -1);
  k.bake(1, END, H);

  /* ================= Kameralar ================= */
  const head = f => k.posAt(f, H, 0.66);
  const camKeys = (cam, f0, f1, fn, step = 6) => { for (let f = f0; f <= f1 + step; f += step) { const { p, aim } = fn(Math.min(f, f1)); api.key(cam, Math.min(f, f1), { p, aim, ease: 'auto' }); if (f >= f1) break; } };
  const lerp3 = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const ease = u => u * u * (3 - 2 * u);

  // 1) Açılış: yüksekten alçalan geniş vinç planı (çayır, sis, orman)
  const c1 = api.camera({ name: 'Kamera 1 — Açılış', fov: 34 });
  camKeys(c1, 1, F(4.3), f => { const u = ease((f - 1) / (F(4.3) - 1)); return { p: lerp3([-9.6, -8.2, 3.6], [-7.6, -6.2, 1.7], u), aim: lerp3([-1.5, 1.5, 1.4], [-3.0, -1.0, 0.7], u) }; }, 12);
  // 2) Orta plan, 3/4 önden: kelebeği fark eder
  const c2 = api.camera({ name: 'Kamera 2 — Fark ediş', fov: 30, dof: { focus: k.head, fstop: 2.2 } });
  camKeys(c2, F(4.3), F(7.3), f => { const u = ease((f - F(4.3)) / F(3)); const hd = head(f); return { p: lerp3([-1.75, 0.1, 0.82], [-2.0, -0.1, 0.76], u), aim: [hd[0], hd[1], hd[2] - 0.05] }; }, 12);
  // 3) Yandan takip: yürüyüş (kamera karakterle birlikte, hafif gecikmeyle)
  const c3 = api.camera({ name: 'Kamera 3 — Takip', fov: 32, dof: { focus: k.head, fstop: 3.2 } });
  let c3yaw = null;
  camKeys(c3, F(7.3), F(13.9), f => {
    const g = k.posAt(f - 10, H, 0.5), y = k.yawAt(f - 10);
    c3yaw = c3yaw == null ? y : c3yaw + (y - c3yaw) * 0.25;      // yön değişimlerini yumuşat
    const a = (c3yaw - 45) * Math.PI / 180;
    return { p: [g[0] + Math.cos(a) * 2.5, g[1] + Math.sin(a) * 2.5, g[2] + 0.2], aim: k.posAt(f, H, 0.46) };
  }, 6);
  // 4) Omuz üstü yakın plan: çiçek ve uzanan el
  const c4 = api.camera({ name: 'Kamera 4 — Çiçek', fov: 28, dof: { focus: 1.3, fstop: 2.2 } });
  camKeys(c4, F(13.9), F(17.4), f => { const u = ease((f - F(13.9)) / F(3.5)); return { p: lerp3([1.0, -0.75, 0.78], [1.08, -0.55, 0.74], u), aim: lerp3([1.12, 0.62, 0.5], [1.2, 0.68, 0.5], u) }; }, 12);
  // 5) Yakın plan önden: şaşkınlık (yüz ifadesi ve zıplama)
  const c5 = api.camera({ name: 'Kamera 5 — Şaşkınlık', fov: 30, dof: { focus: k.head, fstop: 2 } });
  camKeys(c5, F(17.4), F(19.3), f => { const hd = head(F(17.4)), y = k.yawAt(F(17.4)) * Math.PI / 180 - 0.55; const u = ease((f - F(17.4)) / F(1.9)); return { p: [hd[0] + Math.cos(y) * (1.25 + 0.15 * u), hd[1] + Math.sin(y) * (1.25 + 0.15 * u), hd[2] + 0.02], aim: [hd[0], hd[1], hd[2] + 0.02 + 0.06 * u] }; }, 12);
  // 6) Alçak açı geniş plan: el sallama, kelebek güneşe doğru (arka ışık, polen parıltısı)
  const c6 = api.camera({ name: 'Kamera 6 — Veda', fov: 36, dof: { focus: k.head, fstop: 4 } });
  camKeys(c6, F(19.3), END, f => { const u = ease((f - F(19.3)) / (END - F(19.3))); const g = k.posAt(F(19.3), H, 0); return { p: lerp3([g[0] + 1.6, g[1] - 0.95, g[2] + 0.3], [g[0] + 1.9, g[1] - 1.35, g[2] + 0.33], u), aim: lerp3([g[0] + 0.1, g[1] + 0.35, g[2] + 0.72], [g[0] + 0.5, g[1] + 0.9, g[2] + 1.25], u) }; }, 12);
  api.shake(c3, { pos: [0.012, 0.012, 0.008], rot: [0.25, 0.25, 0.15], freq: 0.02 });
  api.shake(c6, { pos: [0.01, 0.01, 0.006], rot: [0.2, 0.2, 0.1], freq: 0.015 });
  api.cut(1, c1).cut(F(4.3), c2).cut(F(7.3), c3).cut(F(13.9), c4).cut(F(17.4), c5).cut(F(19.3), c6);

  /* ================= Yazılar ================= */
  api.title({ start: -60, end: F(0.9), card: true, fade: F(0.9) });
  api.title({ start: F(0.8), end: F(3.6), text: 'FİLİZ', sub: 'Biçim ile yapılmış kısa bir film • 60 fps', size: 0.11, y: 0.4, fade: 36, color: '#fffaf0' });
  api.title({ start: F(22.8), end: END + 60, card: true, fade: F(1.2) });
  api.title({ start: F(23.0), end: END + 60, text: 'SON', sub: 'Biçim • tarayıcıda 3B animasyon ve ışın izleme', size: 0.08, fade: 30, color: '#fffaf0' });

  api.done({ label: 'Filiz' });
  return { walkEnd };
}
