// "Deniz" — gerçekçi insan modeli (lib/insan.js) ile ~11 sn'lik kısa film, 60 fps.
// Gün batımına yakın, orman kenarında bir çayır. Deniz başını kaldırıp güneşe bakar, gözlerini
// eliyle gölgeler, sonra elini indirip derin bir nefes alır.
//
// Gösterilenler: heykel tabanlı (SDF) baş, gerçek göz yarığı, kirpikler, kaşlar, tel tel saç,
// sürekli (dikişsiz) parmaklar, deri bağlama (skinning), nefes, sakkad, kırpma, bakış.
//
//   node tools/render.mjs films/deniz.js --1080p -o films/deniz.mp4
//   node tools/render.mjs films/deniz.js --engine path --spp 256 --frame 400 -o deniz_isin.png

import * as D from './lib/doga.js';
import { createHuman } from './lib/insan.js';

export default async function deniz(api) {
  const { THREE } = api;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const FPS = 60, F = t => Math.round(t * FPS) + 1;
  const END = F(11.5);
  const lerp3 = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
  const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, scale: 100, shadows: true, mbps: 24, engine: 'raster', spp: 128, bounces: 5 });
  const sunDir = V(0.72, 0.6, 0.2).normalize();
  api.world({
    strength: 0.85, fog: 0.018, fogColor: '#d9c7b0',
    sky: {
      zenith: '#4f78b0', horizon: '#f3cf9e', ground: '#2a3324', curve: 0.32,
      glow: { dir: sunDir.toArray(), color: '#ffc78a', size: 2.6, power: 6, halo: 0.7 },
    },
  });
  api.post({
    motionBlur: 2, shutter: 0.5, bloom: 0.45, bloomThreshold: 0.88, bloomRadius: 0.7,
    exposure: 0.55, contrast: 1.07, saturation: 1.06, temperature: 0.09, tint: 0.01,
    lift: [0.018, 0.016, 0.03], gain: [1.04, 1.0, 0.94], vignette: 0.24, grain: 0.02,
  });
  api.light('sun', { name: 'Akşam Güneşi', p: sunDir.clone().multiplyScalar(30).toArray(), target: [0, 0, 1], power: 3.4, color: '#ffd2a0', shadow: true, shadowSize: 6, sunAngle: 1.2 });
  api.light('sun', { name: 'Gök Dolgusu', p: [-20, -25, 30], target: [0, 0, 0], power: 0.5, color: '#a8c0ff', shadow: false });
  api.light('point', { name: 'Yüz Dolgusu', p: [1.8, -1.2, 1.7], power: 40, color: '#ffe8d0', shadow: false });

  /* ================= Çevre ================= */
  const H0 = D.hills({ seed: 6, amp: 1.2, scale: 0.05, flat: { x: 0, y: 0, r: 4, z: 0 }, detail: 0.05 });
  const H = (x, y) => H0(x, y);
  D.terrain(api, { size: 90, div: 140, height: H, color: '#4a5f2e', sheen: 0.3, sheenColor: '#c2b77a' });
  D.grass(api, { count: 9000, area: D.ring(0, 0, 0.35, 7), height: H, blade: [0.08, 0.3], wind: { strength: 0.05, fps: FPS }, colors: ['#5b7f34', '#6d8c3a', '#4a6b2c', '#8c9a46'], seed: 3 });
  D.grass(api, { count: 8000, area: D.ring(0, 0, 7, 22), height: H, blade: [0.12, 0.4], width: 0.024, wind: null, colors: ['#5b7f34', '#6d8c3a', '#7c8a3e'], seed: 31, name: 'Uzak Çimen' });
  D.flowers(api, { count: 180, area: D.clusters(D.ring(0, 0, 1.0, 10), 12, 0.9, 8), height: H, colors: ['#f2d14a', '#f5f1ea', '#e08a4a'], seed: 9 });
  D.forest(api, { count: 40, area: D.ring(-4, -3, 14, 34), height: H, seed: 21, heightRange: [7, 12] });
  D.forest(api, { count: 6, area: D.ring(-3, -4, 8, 12), height: H, seed: 77, heightRange: [4, 7], style: 'çam', leafColors: ['#2b4f2c', '#355c30'], name: 'Genç Ağaçlar' });
  D.rocks(api, { count: 10, area: D.ring(0, 0, 3, 12), height: H, seed: 7 });
  D.litter(api, { count: 300, area: D.ring(0, 0, 1.5, 12), height: H, seed: 13 });
  D.motes(api, { count: 90, center: [0.5, 0.4, 1.6], radius: 4, heightRange: 2.2, glow: 1.5, size: 0.007, fps: FPS });

  /* ================= Deniz ================= */
  const h = createHuman(api, { name: 'Deniz', fps: FPS, seed: 3 });
  h.place(1, [0, 0, H(0, 0)], 0);
  // Gövde: hafif ağırlık aktarımı; omuzlar gevşek
  h.torso(1, { bend: 4, side: 1 }).torso(F(2.4), { bend: 0, side: -1, twist: 6 }).torso(F(7.6), { bend: -2, side: -1, twist: 8 }).torso(END, { bend: 1, side: 0, twist: 6 });
  h.leg('L', 1, { forward: 2, out: 2 }).leg('R', 1, { forward: -3, out: 3, knee: 4 });
  h.arm('R', 1, { raise: 5, forward: 4, elbow: 12, twist: 6 }).arm('R', END, { raise: 6, forward: 6, elbow: 16, twist: 6 });
  h.arm('L', 1, { raise: 5, forward: 4, elbow: 12, twist: 6 }).fingers('L', 1, { curl: 0.15 }).fingers('R', 1, { curl: 0.18 });
  // Önce önündeki otlara, sonra güneşe bakar
  const SUN_T = [8, 6.4, 3.0];
  h.lookAt(1, F(2.1), [1.4, -0.5, 0.15], { headAmount: 0.7 });
  h.lookAt(F(2.1), END + 60, SUN_T, { headAmount: 0.85 });
  // Gözlerini sol eliyle gölgeler (5,3 → 6,2 sn), tutar, indirir (8,7 → 9,7 sn)
  h.arm('L', F(5.3), { raise: 5, forward: 4, elbow: 12, twist: 6 });
  // Avuç, güneşe dönük alnın 4–5 cm önünde (yerel uzayda; sayısal çözüm)
  const BROW = [0.13, 0.095, 1.664];
  h.reach('L', F(5.85), [0.16, 0.16, 1.45], { wrist: -5, twistBias: 10 });
  h.reach('L', F(6.3), BROW, { wrist: -10, wristSide: -6, foreTwist: 70, twistBias: 20 });
  h.reach('L', F(8.6), [BROW[0] + 0.004, BROW[1] - 0.004, BROW[2] + 0.004], { wrist: -10, wristSide: -6, foreTwist: 70, twistBias: 20 });
  h.reach('L', F(9.3), [0.17, 0.2, 1.2], { wrist: 4, twistBias: 10 });
  h.arm('L', F(9.9), { raise: 6, forward: 5, elbow: 13, twist: 6 });
  h.fingers('L', F(5.4), { curl: 0.15 }).fingers('L', F(6.2), { curl: 0.0, spread: -0.6, thumb: 0.3 }).fingers('L', F(8.7), { curl: 0.0, spread: -0.6, thumb: 0.3 }).fingers('L', F(9.9), { curl: 0.2 });
  h.blink(F(4.5)).blink(F(6.0), 0.12).blink(F(10.3), 0.32);
  h.finish(1, END, { breath: 1.2, idle: 1 });

  /* ================= Kameralar ================= */
  const camKeys = (cam, f0, f1, fn, step = 8) => { for (let f = f0; f <= f1 + step; f += step) { const { p, aim } = fn(Math.min(f, f1)); api.key(cam, Math.min(f, f1), { p, aim, ease: 'auto' }); if (f >= f1) break; } };
  const HEAD = [0.004, 0, 1.635 + H(0, 0)];
  const c1 = api.camera({ name: 'Kamera 1 — Çayır', fov: 30, dof: { focus: h.bones.head, fstop: 4 } });
  camKeys(c1, 1, F(3.8), f => { const u = ease((f - 1) / F(3.8)); return { p: lerp3([3.7, -2.4, 1.05], [3.0, -1.9, 1.22], u), aim: lerp3([0, 0.15, 1.05], [0, 0.1, 1.3], u) }; }, 12);
  const c2 = api.camera({ name: 'Kamera 2 — Yüz', fov: 24, dof: { focus: h.bones.head, fstop: 5 } });
  camKeys(c2, F(3.8), F(7.8), f => { const u = ease((f - F(3.8)) / F(4)), a = (-16 + 5 * u) * Math.PI / 180, r = 0.95 - 0.14 * u; return { p: [HEAD[0] + Math.cos(a) * r, HEAD[1] + Math.sin(a) * r, HEAD[2] + 0.015], aim: [HEAD[0], HEAD[1] + 0.01, HEAD[2] + 0.01] }; }, 12);
  const c3 = api.camera({ name: 'Kamera 3 — Yakın', fov: 28, dof: { focus: h.bones.head, fstop: 5 } });
  camKeys(c3, F(7.8), END, f => { const u = ease((f - F(7.8)) / (END - F(7.8))), a = (-24 + 6 * u) * Math.PI / 180, r = 0.62 - 0.04 * u; return { p: [HEAD[0] + Math.cos(a) * r, HEAD[1] + Math.sin(a) * r, HEAD[2] - 0.05 + 0.01 * u], aim: [HEAD[0] + 0.02, HEAD[1] + 0.02, HEAD[2] - 0.01] }; }, 12);
  api.cut(1, c1).cut(F(3.8), c2).cut(F(7.8), c3);

  api.title({ start: -60, end: F(0.8), card: true, fade: F(0.8) });
  api.title({ start: F(0.7), end: F(3.3), text: 'DENİZ', sub: 'Biçim ile modellenmiş bir insan • 60 fps', size: 0.1, y: 0.78, fade: 36, color: '#fffaf0' });
  api.title({ start: F(10.9), end: END + 60, card: true, fade: F(0.8) });
  api.done({ label: 'Deniz' });
}
