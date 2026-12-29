// Örnek giriş (kurulum testi): basit küre ve silindir
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';
export default function (api) {
  sahne(api);
  const pm = PM.makePrimitive('cube', { size: 0.2 });
  PM.bevelEdges(pm, new Set(pm.verts.keys()), 0.03, 3);
  api.meshFrom(pm, { name: 'Taban', p: [0, 0, 0.1], color: '#2f6fb3', rough: 0.3, smooth: true });
  api.mesh('uvsphere', { params: { radius: 0.06 }, p: [0, 0, 0.45], emissive: '#ffcf8a', emissiveStrength: 3 });
}
