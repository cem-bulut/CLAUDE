// Işın izleyici sınaması: yordamsal kaplamalar (ahşap, beton, mermer, fırçalanmış metal, boya, deri) ve dikdörtgen alan ışığı.
// Raster ile aynı desen görünmeli; ahşap damarı gürültü süzgecinden sonra da seçilmeli.
export default async function (api) {
  api.clear();
  api.scene({ start: 1, end: 1, w: 640, h: 480, engine: 'path', spp: 64, bounces: 5 });
  api.world({ color: '#20242a', strength: 0.25 });
  api.mesh('cube', { name: 'Zemin', params: { size: 1 }, s: [3, 2, 0.04], p: [0, 0.4, -0.02], color: '#6b4a32', rough: 0.45, clearcoat: 0.4, surf: { type: 'wood', scale: 1 } });
  api.mesh('cube', { name: 'Duvar', params: { size: 1 }, s: [3, 0.04, 1.6], p: [0, 1.4, 0.8], color: '#a8a39b', surf: { type: 'concrete' } });
  api.mesh('uvsphere', { name: 'Mermer', p: [-0.75, 0.3, 0.25], s: 0.25, smooth: true, color: '#e8e4dc', rough: 0.12, surf: { type: 'marble', scale: 3 } });
  api.mesh('cylinder', { name: 'Fırça', p: [0, 0.35, 0.2], s: [0.18, 0.18, 0.2], smooth: true, color: '#c9ccd0', metal: 1, rough: 0.25, surf: { type: 'brushed', axis: 'z' } });
  api.mesh('cube', { name: 'Boya', params: { size: 1 }, p: [0.7, 0.3, 0.15], rot: [0, 0, 20], s: 0.3, color: '#2f5d7c', rough: 0.4, clearcoat: 0.5, surf: { type: 'paint', dust: 0.6, dustTop: 0.3 } });
  api.mesh('cube', { name: 'Deri', params: { size: 1 }, p: [0.25, -0.25, 0.04], rot: [0, 0, -10], s: [0.35, 0.22, 0.08], color: '#6a2f1c', rough: 0.55, surf: { type: 'leather' } });
  api.light('area', { name: 'Pencere', p: [-1.2, -0.6, 1.4], rot: [50, 0, -55], size: [1.0, 0.7], power: 40, color: '#e8f0ff', shadow: true });
  api.light('point', { p: [1.2, -0.8, 0.9], power: 4, radius: 0.05, color: '#ffd9a8', shadow: true });
  api.camera({ p: [0.2, -2.2, 0.95], target: [0, 0.3, 0.2], fov: 40 });
}
