// Gülüş laboratuvarı: her kare bir ifade sürümü (tek kare render edin). Kareler 1–6 yüz 3/4, 7–12 aynı ifadeler önden.
// Eski başlık: Laboratuvar: sabit duruşta yüz, kaş ve el ayrıntısı (kare 1 yüz önden, 2 yüz 3/4, 3 kaş makro,
// 4 sağ el yandan, 5 sağ el önden, 6 sol el arkadan-yandan, 7 tam boy, 8 önden, 9 yandan, 10 baş yandan, 11 baş arkadan).
//   node tools/render.mjs films/lab_test.js --1080p --frame N -o out.png
import { addCheekShapes, solveArm, handPose, createRealHuman, applySkin, addEyes, addBrows, addLashes, addHair, addShirt, addPants, addMouth, relaxPose } from './lib/gercek.js';

export default async function lab(api) {
  api.clear();
  api.scene({ start: 1, end: 12, fps: 60, w: 1920, h: 1080, shadows: true });
  api.world({ strength: 0.42, sky: { zenith: '#121418', horizon: '#20232a', ground: '#121212', curve: 0.8, glows: [
    { dir: [0.75, 0.55, 0.45], color: '#fff0e0', size: 22, power: 2.0, halo: 0.05 },
    { dir: [0.75, -0.65, 0.15], color: '#d9e4ff', size: 35, power: 0.16, halo: 0.05 },
    { dir: [-0.7, -0.45, 0.5], color: '#ffe2c4', size: 12, power: 5.5, halo: 0.02 },
  ] } });
  api.post({ bloom: 0.08, bloomThreshold: 1.0, exposure: 0.0, vignette: 0.2, contrast: 1.04, grain: 0.0, dofScale: 1 });
  api.mesh('plane', { params: { size: 20 }, color: '#2e2e30', rough: 0.9, castShadow: false });
  api.mesh('plane', { name: 'Fon', params: { size: 16 }, p: [-1.6, 0, 3], rot: [0, 90, 0], color: '#3a3630', rough: 0.95, castShadow: false });
  api.light('sun', { name: 'Anahtar', p: [3, 2.2, 3.2], target: [0, 0, 1.0], power: 4.5, color: '#fff0de', shadow: true, shadowSize: 1.3, sunAngle: 3 });
  // kontur (rim) ışığı: arkadan-üstten, karakterin sol arkası. Silueti fondan ayırır, kulaktan kırmızı ışık sızar
  api.light('sun', { name: 'Kontur', p: [-2.4, 1.9, 2.4], target: [0, 0, 1.55], power: 1.3, color: '#ffe9d6', shadow: true });
  const h = await createRealHuman(api, { name: 'Arda' });
  const body = h.mk('body', 2, { label: 'Deri', color: '#ffffff', rough: 0.5, maps: {} });
  await applySkin(api, h, body, { micro: 3 });
  addEyes(api, h); addBrows(api, h, body); addLashes(api, h); addMouth(api, h); addHair(api, h, body);
  addPants(api, h); addShirt(api, h);
  relaxPose(api, h);
  const REST = { 'mouth-compression@L': 0.35, 'mouth-compression@R': 0.35, 'mouth-elevation': 0.18, 'mouth-open': -0.14 };
  addCheekShapes(h);
  const ER = h.boneHead('eye.R');
  const B = { 'mouth-corner-puller': 0.80, 'cheek-raise': 1.0, 'eye-left-slit': 0.14, 'eye-right-slit': 0.12, 'eyebrows-left-down': 0.06, 'eyebrows-right-down': 0.06, 'mouth-compression': -0.35 };
  const V = globalThis.__V || [
    { ...B, 'mouth-upward-retraction': 0.60, 'mouth-parling': 0.20, 'mouth-open': 0.10 },
    { ...B, 'mouth-upward-retraction': 0.85, 'mouth-parling': 0.30, 'mouth-open': 0.06, 'mouth-depression-retraction': 0.2 },
    { ...B, 'mouth-upward-retraction': 0.50, 'mouth-parling': 0.20, 'mouth-open': 0.08, 'mouth-depression-retraction': 0.6 },
    { ...B, 'mouth-upward-retraction': 0.50, 'mouth-parling': 0.20, 'mouth-open': 0.08, 'mouth-part-later': 0.6 },
    { ...B, 'mouth-upward-retraction': 0.50, 'mouth-parling': 0.20, 'mouth-open': 0.08, 'mouth-retraction': 0.4 },
    { ...B, 'mouth-upward-retraction': 0.50, 'mouth-parling': 0.20, 'mouth-open': 0.08, 'mouth-eversion': 0.5 },
  ];
  const REST2 = { 'mouth-compression@L': 0.35, 'mouth-compression@R': 0.35, 'mouth-elevation': 0.18, 'mouth-open': -0.14 };
  const names = new Set(Object.keys(REST2)); V.forEach(v => Object.keys(v).forEach(n => names.add(n)));
  for (let f = 1; f <= 12; f++) {
    const v = V[(f - 1) % 6];
    for (const n of names) h.shape(n, f, (v[n] || 0) + (REST2[n] || 0));
  }
  h.finish();
  for (let f = 1; f <= 12; f++) {
    const c = f <= 6 ? { fov: 11, p: [ER[0] + 0.95, -0.75, ER[2] + 0.0], aim: [ER[0] - 0.05, 0, ER[2] - 0.04] } : { fov: 11, p: [ER[0] + 1.2, -0.12, ER[2] + 0.0], aim: [ER[0] - 0.05, 0, ER[2] - 0.04] };
    const C = api.camera({ name: 'K' + f, fov: c.fov, p: c.p, dof: { fstop: 11, focus: h.bones['eye.R'] } });
    api.key(C, 1, { p: c.p, aim: c.aim }); api.cut(f, C);
  }
  api.done({ label: 'Gülüş' });
}
