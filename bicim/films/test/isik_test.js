// Işık konumu regresyon testi (tools/test/isik_test.mjs): spot ışığın gerçek konumu verilen p olmalı
export default function (api) {
  api.clear();
  api.scene({ start: 1, end: 1, w: 64, h: 36 });
  api.mesh('plane', { params: { size: 2 } });
  api.light('spot', { name: 'Spot', power: 20, p: [0.1, -0.2, 0.3], target: [0, 0, 0], angle: 40 });
  api.light('point', { name: 'Nokta', power: 5, p: [-0.3, 0.2, 0.4] });
  api.camera({ p: [2, -2, 1.5], target: [0, 0, 0] });
}
