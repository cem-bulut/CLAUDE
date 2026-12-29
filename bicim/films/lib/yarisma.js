// Tasarım yarışması sahnesi: herkes aynı masa, ışık ve üç sabit kamerayla çalışır (adil karşılaştırma).
// Kare 1: ön 3/4, kare 2: yan profil, kare 3: arka-üst 3/4.
// Nesne başlangıç noktasında, masa üstünde (z = 0) durur; taban izi ≤ 0,45 × 0,45 m, yükseklik ≤ 0,65 m.
//
//   import { sahne } from './lib/yarisma.js';
//   export default function (api) { sahne(api); /* lambanızı burada kurun */ }

export function sahne(api) {
  api.clear();
  api.scene({ start: 1, end: 3, fps: 24, w: 1280, h: 720, shadows: true });
  api.world({ strength: 0.55, sky: { zenith: '#272c34', horizon: '#545a63', ground: '#1b1c1f', curve: 0.6 } });
  api.post({ samples: 4, bloom: 0.22, bloomThreshold: 0.95, bloomRadius: 0.4, exposure: 0, contrast: 1.04, saturation: 1.02, vignette: 0.22, grain: 0.008 });
  // masa (koyu meşe) ve arka duvar
  api.mesh('cube', { name: 'Masa', params: { size: 1 }, s: [1.8, 1.0, 0.04], p: [0, 0.05, -0.02], color: '#5a3d29', rough: 0.5, clearcoat: 0.3, clearcoatRough: 0.3, surf: { type: 'wood', scale: 1 } });
  api.mesh('cube', { name: 'Duvar', params: { size: 1 }, s: [4, 0.05, 2.5], p: [0, 0.75, 1.0], color: '#b9b2a7', rough: 0.9, castShadow: false });
  api.mesh('cube', { name: 'Yan duvar', params: { size: 1 }, s: [0.05, 3, 2.5], p: [-1.2, -0.7, 1.0], color: '#aaa398', rough: 0.9, castShadow: false });
  api.mesh('cube', { name: 'Zemin', params: { size: 1 }, s: [4, 3, 0.02], p: [0, 0, -0.76], color: '#2a2724', rough: 0.85, castShadow: false });
  // ışıklar: anahtar (sol önden, gölgeli), dolgu, kontur
  api.light('spot', { name: 'Anahtar', power: 260, color: '#fff1de', p: [-1.2, -1.4, 1.6], target: [0, 0, 0.2], angle: 38, blend: 0.6, shadow: true, radius: 0.15 });
  api.light('point', { name: 'Dolgu', power: 45, color: '#cfdcff', p: [1.4, -1.0, 0.7] });
  api.light('spot', { name: 'Kontur', power: 160, color: '#ffffff', p: [0.9, 1.3, 1.2], target: [0, 0, 0.3], angle: 40, blend: 0.7 });
  const cams = [
    api.camera({ name: 'Ön 3/4', fov: 30, p: [1.05, -1.25, 0.62], target: [0, 0, 0.26] }),
    api.camera({ name: 'Yan', fov: 30, p: [1.65, 0.05, 0.34], target: [0, 0, 0.28] }),
    api.camera({ name: 'Arka üst', fov: 32, p: [-0.95, 0.55, 1.15], target: [0.05, -0.05, 0.22] }),
  ];
  cams.forEach((c, i) => api.cut(i + 1, c));
  return { cams };
}
