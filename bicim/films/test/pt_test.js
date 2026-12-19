// Işın izleyici sınama sahnesi: kapalı kutu, cam küre, metal küre, kadife, ışıyan panel
export default async function (api) {
  api.clear();
  api.scene({ start: 1, end: 1, w: 640, h: 480, scale: 100, engine: 'path', spp: 64, bounces: 6 });
  api.world({ color: '#000000', strength: 0 });
  const wall = (p, rot, color, s = 2) => api.mesh('plane', { p, rot, s, color, rough: 0.9 });
  wall([0, 0, 0], [0, 0, 0], '#d8d2c8');           // zemin
  wall([0, 0, 4], [180, 0, 0], '#d8d2c8');         // tavan
  wall([0, 2, 2], [90, 0, 0], '#d8d2c8');          // arka
  wall([-2, 0, 2], [0, 90, 0], '#c23a2a');         // sol kırmızı
  wall([2, 0, 2], [0, -90, 0], '#2f8a3a');         // sağ yeşil
  api.mesh('plane', { p: [0, 0, 3.98], rot: [180, 0, 0], s: 0.55, color: '#ffffff', emissive: '#fff2dc', emissiveStrength: 6 });
  api.post({ bloom: 0.15, bloomThreshold: 2, vignette: 0.15, grain: 0 });
  api.mesh('uvsphere', { p: [-0.75, 0.3, 0.6], s: 0.6, smooth: true, color: '#ffffff', rough: 0.02, transmission: 1, ior: 1.5 });
  api.mesh('uvsphere', { p: [0.8, 0.6, 0.55], s: 0.55, smooth: true, color: '#ffd28a', metal: 1, rough: 0.15 });
  api.mesh('cube', { p: [0.2, -0.8, 0.3], rot: [0, 0, 25], s: 0.3, color: '#5a1430', rough: 0.8, sheen: 1, sheenColor: '#ff7fae' });
  api.light('point', { p: [0, 0, 3.6], power: 120, radius: 0.3, color: '#fff2dc' });
  api.camera({ p: [0, -7.2, 2], target: [0, 0, 1.9], fov: 38 });
}
