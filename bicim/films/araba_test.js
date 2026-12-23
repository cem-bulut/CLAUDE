// Araç yakın inceleme sahnesi: tek aracı 12 sabit kamerayla (kare başına bir görüş) gösterir.
//   node tools/render.mjs films/araba_test.js --720p --frame 6 -o kare.png
import { loadCar, addCar } from './lib/araba.js';
const CAR = globalThis.__CAR || 'sedan90';
// [azimut (0 = önden), uzaklık, yükseklik, bakış z, fov]
const V = [
  [-35, 6.5, 1.5, 0.7, 30], [-90, 6.5, 1.1, 0.7, 30], [-145, 6.5, 1.6, 0.7, 30], [0, 5.5, 1.0, 0.6, 30],
  [180, 5.5, 1.0, 0.7, 30], [-60, 3.4, 1.3, 0.9, 26], [-120, 3.4, 1.3, 0.9, 26], [-80, 3.0, 0.5, 0.35, 22],
  [-20, 3.4, 0.8, 0.5, 26], [-160, 3.4, 0.9, 0.55, 26], [-90, 3.2, 2.6, 0.8, 34], [-40, 3.0, 0.45, 0.32, 26],
];
export default async function detay(api) {
  api.clear();
  api.scene({ start: 1, end: V.length, fps: 30, w: 1920, h: 1080, scale: 100, shadows: true });
  const sunDir = [0.45, -0.62, 0.64];
  api.world({ strength: 0.85, sky: { zenith: '#2c66b8', horizon: '#bfd2e6', ground: '#3a4130', curve: 0.42, clouds: { cover: 0.42, scale: 1.5, seed: 5 }, glow: { dir: sunDir, color: '#ffe2b0', size: 2.4, power: 6, halo: 0.55 } } });
  api.post({ exposure: 0.35, contrast: 1.07, saturation: 1.06, bloom: 0.3, bloomThreshold: 0.9 });
  api.mesh('plane', { name: 'Zemin', params: { size: 1 }, s: [60, 60, 1], color: '#4f6a36', rough: 1 });
  api.mesh('plane', { name: 'Yol', params: { size: 1 }, s: [60, 6, 1], p: [0, 0, 0.01], color: '#3a3a3c', rough: 0.85 });
  api.light('sun', { rot: [48, 0, 146], power: 3.4, shadow: true, shadowSize: 8, color: '#fff3e2' });
  const A = await loadCar(CAR);
  const c = addCar(api, A, { p: [0, 0, 0], yaw: 0 });
  // tekerleği biraz döndür (diş deseni hizası rastgele görünsün)
  for (const w of c.wheels) api.key(w.spin, 1, { rot: [0, 17, 0] });
  const cam = api.camera({ name: 'Kamera', p: [5, -5, 1.5], target: [0, 0, 0.7], fov: 30 });
  const k = Math.max(1, (A.meta?.length || 4.4) / 4.4);
  V.forEach(([a, d, h, tz, fov], i) => {
    const r = a * Math.PI / 180; d *= k;
    api.key(cam, i + 1, { p: [Math.cos(r) * d, Math.sin(r) * d, h], aim: [0, 0, tz], fov, ease: 'constant' });
  });
}
