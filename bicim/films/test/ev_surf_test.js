// Mimari kaplamalar sınaması: taş duvar, karo, dış sıva, parke (raster ile ışın izleyici aynı görünmeli).
export default async function (api) {
  api.clear();
  api.scene({ start: 1, end: 1, w: 640, h: 480, engine: 'path', spp: 64, bounces: 5 });
  api.world({ color: '#9fb4cc', strength: 0.6 });
  const B = (s, p, o) => api.box(s, { p, round: 0.004, segments: 1, ...o });
  B([1.2, 1.2, 0.04], [-0.6, 0.6, -0.02], { name: 'Parke', color: '#9a6a44', rough: 0.35, clearcoat: 0.3, surf: { type: 'parquet', axis: 'z', scale: 6 } });
  B([1.2, 1.2, 0.04], [0.6, 0.6, -0.02], { name: 'Karo', color: '#d9d4cb', rough: 0.25, surf: { type: 'tile', axis: 'z', scale: 1.67 } });
  B([1.2, 0.2, 1.4], [-0.6, 1.3, 0.7], { name: 'Taş', color: '#a8957a', surf: { type: 'stone', scale: 4 } });
  B([1.2, 0.2, 1.4], [0.6, 1.3, 0.7], { name: 'Sıva', color: '#eeebe4', surf: { type: 'plaster', dust: 0.8, dustTop: 0.35, offset: [0, 0, 0.7] } });
  B([0.5, 0.02, 0.5], [0.6, 1.19, 0.45], { name: 'Mozaik', color: '#3f8fa6', rough: 0.15, surf: { type: 'tile', axis: 'y', scale: 40, vein: '#d8dcd8' } });
  api.light('sun', { p: [2, -2, 3], target: [0, 0.6, 0], power: 3, color: '#fff1dc', shadow: true, sunAngle: 1 });
  api.camera({ p: [0.1, -1.6, 1.0], target: [0, 0.8, 0.35], fov: 45 });
}
