// "Zeytinli Ev", mavi saat: içerde sıcak ışık, saçak spotları, havuz ve ağaç aydınlatması. Model: films/ev.js.
import { ev, cameras } from './ev.js';

export default function (api) {
  ev(api, { aksam: true });
  api.scene({ start: 1, end: 4, fps: 24, w: 1280, h: 720, engine: 'path', spp: 256, bounces: 7, clamp: 2 });
  api.post({ toneMap: 'agx', exposure: 0.6, bloom: 0.06, bloomThreshold: 2, saturation: 1.05, vignette: 0.16, grain: 0.003, dofScale: 1 });
  cameras.exp = 0.6;
  cameras(api);
}
