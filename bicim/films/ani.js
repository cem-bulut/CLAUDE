// Anı: tek planlık yakın çekim performans (13,5 sn, 60 fps). lib/mimik.js ile oynatılır.
// Hikâye: Arda karşısındakini (kamera) dinliyor. Bir soru üzerine düşünür, bakışı yukarı kayar; aklına gelen
// komik bir anıyla yüzü aydınlanır, içten güler. Gülüşü sıcak bir gülümsemeye döner; derin bir iç çeker,
// sonra yeniden karşısındakine bakıp başını sallar.
//   node tools/render.mjs films/ani.js --1080p -o ani.mp4
// Plan listesi:
//   A 0,0–2,5 sn  tam boy, 3/4, yavaş yaklaşma: dinleme, ağırlık aktarımı, kaş selamı, baş sallama.
//   B 2,5–9,0 sn  bel planı (bakış kaçınca kesme): düşünme, sağ el çenede; fark etme, el iner; içten gülme.
//   C 9,0–13,5 sn yakın: sıcak gülümseme, iç çekme, onay.
// Hareket: lib/mimik.js (min-jerk geçişler, zincir yayları, ters sarkaç salınımı, contrapposto, kol sarkacı).
import { createRealHuman, applySkin, addEyes, addBrows, addStubble, addLashes, addHair, addShirt, addPants, addMouth, relaxPose } from './lib/gercek.js';
import { createPerformer } from './lib/mimik.js';

const FPS = 60, F = t => Math.round(t * FPS) + 1, DUR = 13.5, END = F(DUR);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export default async function ani(api) {
  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, shadows: true });
  api.world({ strength: 0.42, sky: { zenith: '#121418', horizon: '#20232a', ground: '#121212', curve: 0.8, glows: [
    { dir: [0.75, 0.55, 0.45], color: '#fff0e0', size: 22, power: 2.0, halo: 0.05 },
    { dir: [0.75, -0.65, 0.15], color: '#d9e4ff', size: 35, power: 0.16, halo: 0.05 },
    { dir: [-0.7, -0.45, 0.5], color: '#ffe2c4', size: 12, power: 5.5, halo: 0.02 },
  ] } });
  api.post({ bloom: 0.08, bloomThreshold: 1.0, exposure: 0.0, vignette: 0.28, contrast: 1.04, grain: 0.025, dofScale: 1 });
  api.mesh('plane', { params: { size: 20 }, color: '#2e2e30', rough: 0.9, castShadow: false });
  api.mesh('plane', { name: 'Fon', params: { size: 16 }, p: [-1.6, 0, 3], rot: [0, 90, 0], color: '#3a3630', rough: 0.95, castShadow: false });
  api.light('sun', { name: 'Anahtar', p: [3, 2.2, 3.2], target: [0, 0, 1.0], power: 4.5, color: '#fff0de', shadow: true, shadowSize: 1.3, sunAngle: 3 });
  // kontur (rim) ışığı: arkadan-üstten, karakterin sol arkası. Silueti fondan ayırır, kulaktan kırmızı ışık sızar
  api.light('sun', { name: 'Kontur', p: [-2.4, 1.9, 2.4], target: [0, 0, 1.55], power: 1.3, color: '#ffe9d6', shadow: true });

  const h = await createRealHuman(api, { name: 'Arda' });
  const body = h.mk('body', 2, { label: 'Deri', color: '#ffffff', rough: 0.5, maps: {} });
  await applySkin(api, h, body, { micro: 3 });
  addEyes(api, h);
  addBrows(api, h, body);
  addStubble(api, h, body);   // 1–2 günlük kirli sakal
  addLashes(api, h);
  addMouth(api, h);
  addHair(api, h, body);
  addPants(api, h);
  addShirt(api, h);
  relaxPose(api, h);

  // --- Performans ---
  // Kamera karakterin sağ önünde (−y): kameraya bakış ≈ yaw −13°.
  const CAM = { yaw: -13, pitch: 1 };
  const P = createPerformer(api, h, { fps: FPS, seed: 5 });
  P.look(0, CAM);
  P.shift(1.6, -0.85, { dur: 1.6 });            // ağırlığı sağ bacağa aktarır (tam boy planında görünür)
  // dinleme: hafif ilgi, kapalı gülümseme ipucu; kaş selamı (≈1/3 sn) ve küçük onay
  P.expr(0.0, 'kapalı gülümseme', { amount: 0.25, onset: 0.6, hold: 2.0, offset: 0.8 });
  P.expr(0.75, 'kaş kaldırma', { amount: 0.75, onset: 0.12, hold: 0.18, offset: 0.35, relax: 0 });
  P.nod(1.45, { count: 2, amp: 4.5, period: 0.38 });
  // soru: düşünme. Bakış yukarı-sola kaçar (sakkad, başı geriden gelir), dudak büzülür, tek kaş iner
  P.look(2.55, { yaw: 24, pitch: -13 }, { head: 0.45 });
  P.expr(2.6, 'düşünceli', { amount: 0.95, onset: 0.5, hold: 1.7, offset: 0.4 });
  P.look(3.5, { yaw: 17, pitch: -9 }, { head: 0.45 });
  P.look(4.15, { yaw: 21, pitch: -15 }, { head: 0.45 });
  P.head(3.0, { roll: -3 }, 1.0, { hold: 1.0 });
  // düşünürken sağ el çeneye gider; fark etme anında (4,85) bırakılır
  P.gesture(2.75, 'R', 'çene', { dur: 0.95, hold: 1.25, back: 0.9 });
  // fark etme: kaşlar kalkar, gözler açılır, çene hafif düşer; bakış hızla karşısındakine döner
  P.expr(4.85, 'şaşkınlık', { amount: 0.5, onset: 0.13, hold: 0.25, offset: 0.45, relax: 0.2 });
  P.look(4.95, CAM, { head: 0.6 });
  // içten gülme: 'ha' darbeleri, baş geriye ve yana
  P.laugh(5.45, 1.75, { amount: 1 });
  // gülüş sıcak gülümsemeye döner, baş hafif yana eğik
  P.expr(7.0, 'gülümseme', { amount: 0.85, onset: 0.6, hold: 2.0, offset: 1.2 });
  P.tilt(7.4, 4, 1.0, 1.4);
  P.look(8.2, { yaw: -9, pitch: 3 });
  // bakış aşağı kayar, derin iç çekme
  P.look(9.55, { yaw: -2, pitch: 13 }, { head: 0.5 });
  P.expr(9.6, 'üzüntü', { amount: 0.25, onset: 0.8, hold: 1.0, offset: 1.0 });
  P.sigh(9.9, { dur: 2.3 });
  // yeniden karşısındakine: kapalı gülümseme ve onay
  P.look(11.75, CAM);
  P.expr(11.85, 'kapalı gülümseme', { amount: 0.7, onset: 0.5, hold: 1.6, offset: 0.8 });
  P.nod(12.2, { count: 2, amp: 5, period: 0.42 });
  P.bake(0, DUR);
  h.finish();

  // --- Kameralar ---
  const dof = { fstop: 4.5, focus: h.bones['eye.R'] };
  const A = api.camera({ name: 'A tam boy', fov: 33, p: [3.3, -1.55, 1.15], dof: { fstop: 8, focus: h.bones['eye.R'] } });
  for (let f = 1; f <= F(2.8); f += 10) { const u = ss(0, 4.8, (f - 1) / FPS); api.key(A, f, { p: [3.3 - 0.35 * u, -1.55 + 0.16 * u, 1.15 + 0.03 * u], aim: [0.02, 0.0, 0.93 + 0.04 * u] }); }
  const B = api.camera({ name: 'B bel', fov: 26, p: [1.55, -0.78, 1.42], dof });
  for (let f = F(2.4); f <= F(9.2); f += 10) { const u = ss(2.4, 9.2, (f - 1) / FPS); api.key(B, f, { p: [1.55 - 0.12 * u, -0.78 + 0.07 * u, 1.42 + 0.02 * u], aim: [0.04, 0.0, 1.41 + 0.02 * u] }); }
  const C = api.camera({ name: 'C yakın', fov: 27, p: [0.68, -0.27, 1.63], dof });
  for (let f = F(8.9); f <= END; f += 10) { const u = ss(8.9, DUR, (f - 1) / FPS); api.key(C, f, { p: [0.68 - 0.05 * u, -0.27 + 0.03 * u, 1.63 + 0.002 * Math.sin(f * 0.04)], aim: [0.05, 0.0, 1.600 + 0.003 * u] }); }
  api.cut(1, A); api.cut(F(2.5), B); api.cut(F(9.0), C);
  api.done({ label: 'Anı' });
}
