// İnsan modeli poz/deri testi: her kare ayrı poz (kemik eğilmeleri, yumruk, baş dönüşü)
import { createHuman } from './lib/insan.js';
export default async function poz(api) {
  api.clear();
  api.scene({ start: 1, end: 6, fps: 24, w: 1280, h: 720, shadows: true });
  api.world({ color: '#2a2f38', strength: 0.5 });
  api.post({ bloom: 0.15, bloomThreshold: 0.95, exposure: 0.2, vignette: 0.15 });
  api.mesh('plane', { params: { size: 20 }, color: '#4a4a4c', rough: 0.9, castShadow: false });
  api.light('sun', { p: [4, 3, 5], target: [0, 0, 1.2], power: 3.0, color: '#fff1e0', shadow: true, shadowSize: 3, sunAngle: 2 });
  api.light('point', { p: [2.5, -2.5, 1.8], power: 160, color: '#c8d8ff', shadow: false });
  const h = createHuman(api, { name: 'Deniz', fps: 24 });
  const E = 'constant';
  // 1: dinlenme
  h.arm('R', 1, { raise: 4, forward: 6, elbow: 10 }, E).arm('L', 1, { raise: 4, forward: 6, elbow: 10 }, E);
  // 2: sağ el gözleri gölgeler
  h.arm('R', 2, { raise: 30, forward: 70, twist: -20, elbow: 125, wrist: 10, wristSide: 10 }, E).fingers('R', 2, { curl: 0.05 }, E);
  // 3: sol yumruk havada
  h.arm('R', 3, { raise: 4, forward: 6, elbow: 10 }, E).fingers('R', 3, {}, E);
  h.arm('L', 3, { raise: 70, forward: 20, elbow: 95 }, E).fingers('L', 3, { curl: 1, thumb: 1 }, E);
  // 4: diz bükme, öne eğilme
  h.arm('L', 4, { raise: 4, forward: 6, elbow: 10 }, E).fingers('L', 4, {}, E);
  h.leg('L', 4, { forward: 50, knee: 70 }, E).leg('R', 4, { forward: 10, knee: 20 }, E).torso(4, { bend: 15 }, E);
  // 5: baş ve gövde dönüşü
  h.leg('L', 5, {}, E).leg('R', 5, {}, E).torso(5, { twist: 25, side: 5 }, E);
  h.lookAt(5, 6, [1.5, 2.0, 1.7], { headAmount: 0.9 });
  h.finish(1, 6, { breath: 0, idle: 0 });
  const cam = api.camera({ name: 'K', fov: 30 });
  api.key(cam, 1, { p: [2.6, -1.6, 1.35], aim: [0, 0, 1.0] });
  api.cut(1, cam);
  api.done({ label: 'Poz testi' });
}
