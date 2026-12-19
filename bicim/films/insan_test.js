// İnsan modeli test sahnesi: stüdyo ışığı, yüz/beden kameraları.
//   node tools/render.mjs films/insan_test.js --720p --frame 1 -o yuz.png   (yüz, 3/4)
//   kare 2: profil, 3: tam boy, 4: eller, 5: önden yüz, 6: bel üstü
import { createHuman } from './lib/insan.js';
export default async function test(api) {
  api.clear();
  api.scene({ start: 1, end: 6, fps: 24, w: 1280, h: 720, shadows: true });
  api.world({ color: '#2a2f38', strength: 0.5 });
  api.post({ bloom: 0.2, bloomThreshold: 0.95, exposure: 0.2, vignette: 0.15, contrast: 1.04 });
  api.mesh('plane', { params: { size: 20 }, color: '#4a4a4c', rough: 0.9, castShadow: false });
  api.light('sun', { name: 'Anahtar', p: [4, 3, 5], target: [0, 0, 1.4], power: 3.0, color: '#fff1e0', shadow: true, shadowSize: 3, sunAngle: 2 });
  api.light('point', { name: 'Dolgu', p: [2.5, -2.5, 1.8], power: 160, color: '#c8d8ff', shadow: false });
  api.light('point', { name: 'Kenar', p: [-2.5, 1.0, 2.4], power: 260, color: '#ffe0c0', shadow: false });
  const h = createHuman(api, { name: 'Deniz', fps: 24 });
  h.arm('L', 1, { raise: 4, forward: 6, elbow: 10 });
  h.arm('R', 1, { raise: 4, forward: 6, elbow: 10 });
  h.finish(1, 5, { breath: 0, idle: 0 });
  const cams = [
    ['Yüz 3/4', [0.55, -0.32, 1.66], [0.0, 0.0, 1.635], 24],
    ['Profil', [0.0, -0.62, 1.64], [0.02, 0.0, 1.63], 24],
    ['Tam boy', [3.2, -1.4, 1.1], [0, 0, 0.9], 30],
    ['Eller', [0.42, -0.60, 0.86], [0.02, -0.25, 0.76], 20],
    ['Önden', [0.62, 0.0, 1.64], [0.0, 0.0, 1.625], 20],
    ['Bel üstü', [1.7, -0.95, 1.45], [0, 0, 1.3], 28],
  ];
  cams.forEach(([n, p, aim, fov], i) => { const c = api.camera({ name: n, fov, p }); api.key(c, 1, { p, aim }); api.cut(i + 1, c); });
  api.done({ label: 'İnsan testi' });
}
