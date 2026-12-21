// Biçim'in kendi insan tabanı (varlik/bicim_erkek.json, tools/insan/uret.mjs) test sahnesi. gercek_test.js'in eşi;
// giysisiz beden, arka ve el kareleri de var. globalThis.__URL ile başka varlık, __GIYSI = 1 ile giysili.
//   node tools/render.mjs films/taban_test.js --1080p --frame 1 -o yuz.png
//   kareler: 1 önden yüz, 2 yüz 3/4, 3 profil, 4 tam boy, 5 göz yakın, 6 el / arka (giysisiz: arka),
//   7 kırpma (yarı kapalı), 8 gülümseme, 9 kaygı, 10 şaşkınlık, 11 kızgınlık, 12 içten gülüş (ifade şekilleri)
import { createRealHuman, applySkin, addEyes, addBrows, addLashes, addHair, addShirt, addPants, addMouth, relaxPose } from './lib/gercek.js';
export default async function test(api) {
  api.clear();
  api.scene({ start: 1, end: 12, fps: 24, w: 1280, h: 720, shadows: true });
  // Portre stüdyosu: ortam haritasında yumuşak kutular (anahtar, dolgu, kenar) + gölge için yön ışığı
  api.world({ strength: 0.45, sky: { zenith: '#15171b', horizon: '#24262b', ground: '#141414', curve: 0.8, glows: [
    { dir: [0.75, 0.55, 0.45], color: '#fff3e6', size: 22, power: 2.0, halo: 0.05 },
    { dir: [0.75, -0.65, 0.15], color: '#dfe8ff', size: 35, power: 0.35, halo: 0.05 },
    { dir: [-0.7, -0.45, 0.5], color: '#ffe6cc', size: 12, power: 5, halo: 0.02 },
  ] } });
  api.post({ bloom: 0.08, bloomThreshold: 1.0, exposure: 0.0, vignette: 0.2, contrast: 1.02, grain: 0.02, dofScale: 1 });
  api.mesh('plane', { params: { size: 20 }, color: '#3a3a3c', rough: 0.9, castShadow: false });
  api.mesh('plane', { name: 'Fon', params: { size: 6 }, p: [-1.6, 0, 2], rot: [0, 90, 0], color: '#3b4048', rough: 0.95, castShadow: false });
  api.light('sun', { name: 'Anahtar', p: [3, 2.2, 3.2], target: [0, 0, 1.6], power: 4.5, color: '#fff1e2', shadow: true, shadowSize: 0.8, sunAngle: 3 });
  const h = await createRealHuman(api, { name: 'Arda', url: globalThis.__URL || '../varlik/bicim_erkek.json' });
  const body = h.mk('body', 2, { label: 'Deri', color: '#ffffff', rough: 0.5, maps: {} });
  await applySkin(api, h, body, { debug: 0, micro: 3 });
  addEyes(api, h);
  addBrows(api, h, body);
  addLashes(api, h);
  addMouth(api, h);
  addHair(api, h, body);
  if (globalThis.__GIYSI) { addPants(api, h); addShirt(api, h); }
  relaxPose(api, h);
  const ex = { 7: { 'eye-left-closure': 0.55, 'eye-right-closure': 0.55 },
    8: { 'mouth-corner-puller': 0.7, 'mouth-upward-retraction': 0.2, 'eye-left-slit': 0.35, 'eye-right-slit': 0.35 },
    9: { 'eyebrows-left-inner-up': 0.8, 'eyebrows-right-inner-up': 0.8, 'mouth-depression': 0.35, 'mouth-compression': 0.3 },
    10: { 'eyebrows-left-up': 1, 'eyebrows-right-up': 1, 'eye-left-opened-up': 0.6, 'eye-right-opened-up': 0.6, 'mouth-open': 0.35 },
    11: { 'eyebrows-left-down': 1, 'eyebrows-right-down': 1, 'nose-compression': 0.6, 'mouth-compression': 0.6, 'eye-left-slit': 0.4, 'eye-right-slit': 0.4 },
    12: { 'mouth-corner-puller': 1, 'mouth-upward-retraction': 0.4, 'eye-left-slit': 0.7, 'eye-right-slit': 0.65, 'mouth-parling': 0.3 } };
  const used = new Set(Object.values(ex).flatMap(o => Object.keys(o)));
  for (const n of used) for (let f = 1; f <= 12; f++) h.shape(n, f, ex[f]?.[n] || 0);
  h.finish();
  const cams = [
    ["Önden", [0.70, 0.0, 1.60], [0.0, 0.0, 1.60], 14],
    ['Yüz 3/4', [0.60, -0.36, 1.66], [0.05, 0.0, 1.63], 24],
    ['Profil', [0.06, -0.70, 1.64], [0.06, 0.0, 1.62], 24],
    ['Tam boy', [3.4, -1.4, 1.0], [0, 0, 0.88], 30],
    ['Göz', [0.40, -0.08, 1.635], [0.12, 0.03, 1.625], 14],
    ['Arka', [-1.45, -0.55, 1.05], [0, 0, 0.9], 62],
    ['Kırpma', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20], ['Gülümseme', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20], ['Kaygı', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20], ['Şaşkın', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20], ['Kızgın', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20], ['İçten gülüş', [0.62, -0.30, 1.62], [0.05, 0.0, 1.59], 20],
  ];
  cams.forEach(([n, p, aim, fov], i) => { const c = api.camera({ name: n, fov, p, dof: { fstop: 11, focus: h.bones['eye.R'] } }); api.key(c, 1, { p, aim }); api.cut(i + 1, c); });
  api.done({ label: 'Biçim insan tabanı testi' });
}
