// Laboratuvar: sabit duruşta yüz, kaş ve el ayrıntısı (kare 1 yüz önden, 2 yüz 3/4, 3 kaş makro,
// 4 sağ el yandan, 5 sağ el önden, 6 sol el arkadan-yandan, 7 tam boy, 8 önden, 9 yandan, 10 baş yandan, 11 baş arkadan).
//   node tools/render.mjs films/lab_test.js --1080p --frame N -o out.png
import { armRig, solveArm, handPose, createRealHuman, applySkin, addEyes, addBrows, addStubble, addLashes, addHair, addShirt, addPants, addMouth, relaxPose } from './lib/gercek.js';

export default async function lab(api) {
  api.clear();
  api.scene({ start: 1, end: 13, fps: 60, w: 1920, h: 1080, shadows: true });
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
  addEyes(api, h); addBrows(api, h, body); addStubble(api, h, body); addLashes(api, h); addMouth(api, h); addHair(api, h, body);
  addPants(api, h); addShirt(api, h);
  relaxPose(api, h);
  const REST = { 'mouth-compression@L': 0.35, 'mouth-compression@R': 0.35, 'mouth-elevation': 0.18, 'mouth-open': -0.14 };
  for (const [n, v] of Object.entries(REST)) h.shape(n, 1, v);
  const ER = h.boneHead('eye.R');
  // kare 12–13: sağ el çenede (düşünme)
  // avuç boyna/orta çizgiye, parmaklar yukarı: başparmak-işaret arası çeneyi taşır
  const g = globalThis.__G || { t: [0.128, -0.016, ER[2] - 0.118], tw: 0, wrist: [0, 0, 0], curl: 2.0, palm: [-0.55, 0.6, 0.25], fingers: [0.25, 0.1, 0.95], elbowRel: [0.13, -0.01, -0.23] };
  const sol = solveArm(h, 'R', g.t, { tw: g.tw, wrist: g.wrist, palm: g.palm, fingers: g.fingers, elbowRel: g.elbowRel });
  console.error('IK hata', sol.err.toFixed(4), sol.upper.map(x => x.toFixed(0)), sol.lower.map(x => x.toFixed(0)), 'tw', sol.tw.toFixed(0), 'E', sol.E.map(x => x.toFixed(3)), 'K', sol.K.map(x => x.toFixed(3)), 'x', sol.x.map(x => x.toFixed(2)), 'S', armRig(h, 'R').S.map(x => x.toFixed(3)));
  for (const [n, r] of [['upperarm01.R', [-34 * -1, 7, 0]], ['lowerarm01.R', [0, 6, 0]]]) api.key(h.bones[n], 11, { rot: r });
  api.key(h.bones['upperarm01.R'], 12, { rot: sol.upper }); api.key(h.bones['lowerarm01.R'], 12, { rot: sol.lower });
  api.key(h.bones['lowerarm02.R'], 12, { rot: [0, 0, 0] }); api.key(h.bones['wrist.R'], 12, { rot: sol.wrist });
  handPose(api, h, 12, { curl: g.curl });
  h.finish();
  const cams = [
    { fov: 13, p: [ER[0] + 1.2, -0.12, ER[2] + 0.02], aim: [ER[0] - 0.05, 0, ER[2] - 0.03], f: 'eye.R' },
    { fov: 13, p: [ER[0] + 0.95, -0.75, ER[2] + 0.02], aim: [ER[0] - 0.05, 0, ER[2] - 0.03], f: 'eye.R' },
    { fov: 5.5, p: [ER[0] + 0.9, -0.3, ER[2] + 0.06], aim: [ER[0], -0.005, ER[2] + 0.012], f: 'eye.R' },
    { fov: 18, p: [0.25, -1.1, 0.95], aim: [0.02, -0.25, 0.86], f: 'wrist.R' },
    { fov: 18, p: [1.1, -0.5, 0.95], aim: [0.02, -0.25, 0.86], f: 'wrist.R' },
    { fov: 18, p: [-0.4, 1.1, 1.0], aim: [0.0, 0.25, 0.86], f: 'wrist.L' },
    { fov: 30, p: [3.4, -1.3, 1.05], aim: [0, 0, 0.92], f: 'eye.R' },
    { fov: 22, p: [3.6, 0, 1.0], aim: [0, 0, 0.95], f: 'eye.R' },
    { fov: 22, p: [0, -3.6, 1.0], aim: [0, 0, 0.95], f: 'eye.R' },
    { fov: 14, p: [ER[0] - 0.08, -1.2, ER[2] + 0.06], aim: [ER[0] - 0.08, 0, ER[2] + 0.02], f: 'eye.R' },
    { fov: 14, p: [-0.9, -0.75, ER[2] + 0.3], aim: [ER[0] - 0.1, 0, ER[2] + 0.02], f: 'eye.R' },
    { fov: 24, p: [1.6, -0.25, 1.45], aim: [0, 0, 1.38], f: 'eye.R' },
    { fov: 24, p: [1.2, -1.1, 1.45], aim: [0, 0, 1.38], f: 'eye.R' },
  ];
  cams.forEach((c, i) => {
    const C = api.camera({ name: 'K' + (i + 1), fov: c.fov, p: c.p, dof: { fstop: 11, focus: h.bones[c.f] } });
    api.key(C, 1, { p: c.p, aim: c.aim }); api.cut(i + 1, C);
  });
  api.done({ label: 'Lab' });
}
