// Ağız içi hata ayıklama: gövde gizli; dişler, diş eti ve dil yakın plan.
import { createRealHuman, addMouth } from './lib/gercek.js';
export default async function t(api) {
  api.clear();
  api.scene({ start: 1, end: 5, fps: 24, w: 1280, h: 720 });
  api.world({ strength: 0.9, color: '#556' });
  api.light('sun', { p: [3, -1, 3], target: [0, 0, 1.55], power: 4 });
  const h = await createRealHuman(api, { name: 'A' });
  const body = h.mk('body', 1, { label: 'Deri', color: '#d8a890', rough: 0.6, opacity: 0.25 });
  addMouth(api, h);
  h.shape('mouth-open', 1, 0); h.shape('mouth-open', 2, 0); h.shape('mouth-open', 3, 0.8); h.shape('mouth-open', 4, 0); h.shape('mouth-open', 5, 0.35);
  h.finish();
  const cams = [[[0.32, 0, 1.56], 20], [[0.25, -0.15, 1.60], 22], [[0.30, -0.12, 1.56], 22], [[0.25, 0.15, 1.58], 22], [[0.36, -0.17, 1.58], 18]];
  cams.forEach(([p, fov], i) => { const c = api.camera({ name: 'K' + i, fov, p }); api.key(c, 1, { p, aim: [0.12, 0, 1.556] }); api.cut(i + 1, c); });
  api.done({ label: 'ağız' });
}
