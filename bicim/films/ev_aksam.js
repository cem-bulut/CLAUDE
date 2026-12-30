// "Zeytinli Ev", mavi saat: içerde sıcak ışık, saçak spotları, havuz ve ağaç aydınlatması. Model: films/ev.js.
import { ev, cameras } from './ev.js';

export default function (api) {
  ev(api, { aksam: true });
  api.scene({ start: 1, end: 4, fps: 24, w: 1280, h: 536, engine: 'path', spp: 256, bounces: 7, clamp: 2 });
  api.post({
    toneMap: 'agx', exposure: 0.6, bloom: 0.09, bloomThreshold: 1.6, bloomRadius: 0.75, bloomTint: [1.0, 0.72, 0.5],
    contrast: 1.05, curve: 0.4, saturation: 1.1, shadowTint: [-0.01, 0.0, 0.03], highlightTint: [0.03, 0.01, -0.025],
    vignette: 0.26, grain: 0.024, chroma: 0.3, dofScale: 1,
  });
  cameras.exp = 0.6; cameras.inEV = 0.6;
  cameras(api);
}
