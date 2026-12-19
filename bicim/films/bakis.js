// Bakış: gerçekçi insan (lib/gercek.js) ile 8 saniyelik 60 fps portre.
// Hikâye: Arda düşüncelere dalmış, yana bakıyor. Bir şey fark eder, gözleri önce, başı sonra kameraya döner;
// göz kırpar ve yüzüne belli belirsiz bir gülümseme yayılır.
//   node tools/render.mjs films/bakis.js --1080p -o bakis.mp4
// Plan listesi:
//   A 0,0–4,2 sn  orta yakın, 3/4 açı, yavaş yaklaşma. Yana ve aşağı bakış, 1,3 sn'de kırpma.
//   B 4,2–8,0 sn  yakın plan, hareket üstünde kesme. Göz sıçraması (sakkad) → baş takip eder (göz-baş
//                 eşgüdümü), kırpma, 5,0–6,6 sn gülümseme. Nefes ve mikro sakkadlar baştan sona sürer.
import { createRealHuman, applySkin, addEyes, addBrows, addLashes, addHair, addShirt, addPants, relaxPose } from './lib/gercek.js';

const FPS = 60, F = t => Math.round(t * FPS) + 1, END = F(8);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Sakkad: 3–4 karelik hızlı, sonda yumuşayan geçiş (gerçek gözde ≈ 30–50 ms)
const sac = (t0, x) => { const u = Math.max(0, Math.min(1, (x - t0) / 0.055)); return 1 - Math.pow(1 - u, 3); };

export default async function bakis(api) {
  api.clear();
  api.scene({ start: 1, end: END, fps: FPS, w: 1920, h: 1080, shadows: true });
  api.world({ strength: 0.42, sky: { zenith: '#121418', horizon: '#20232a', ground: '#121212', curve: 0.8, glows: [
    { dir: [0.75, 0.55, 0.45], color: '#fff0e0', size: 22, power: 2.0, halo: 0.05 },
    { dir: [0.75, -0.65, 0.15], color: '#d9e4ff', size: 35, power: 0.16, halo: 0.05 },
    { dir: [-0.7, -0.45, 0.5], color: '#ffe2c4', size: 12, power: 5.5, halo: 0.02 },
  ] } });
  api.post({ bloom: 0.08, bloomThreshold: 1.0, exposure: 0.0, vignette: 0.28, contrast: 1.04, grain: 0.025, dofScale: 1 });
  api.mesh('plane', { params: { size: 20 }, color: '#2e2e30', rough: 0.9, castShadow: false });
  api.mesh('plane', { name: 'Fon', params: { size: 6 }, p: [-1.6, 0, 2], rot: [0, 90, 0], color: '#343a44', rough: 0.95, castShadow: false });
  api.light('sun', { name: 'Anahtar', p: [3, 2.2, 3.2], target: [0, 0, 1.6], power: 4.5, color: '#fff0de', shadow: true, shadowSize: 0.8, sunAngle: 3 });

  const h = await createRealHuman(api, { name: 'Arda' });
  const body = h.mk('body', 2, { label: 'Deri', color: '#ffffff', rough: 0.5, maps: {} });
  await applySkin(api, h, body, { micro: 3 });
  addEyes(api, h);
  addBrows(api, h, body);
  addLashes(api, h);
  addHair(api, h, body);
  addPants(api, h);
  addShirt(api, h);
  relaxPose(api, h);

  // --- Bakış: dünya yönünde hedef; göz = hedef − baş (göz-baş eşgüdümü, VOR) ---
  const T_LOOK = 3.70;                               // kameraya dönüş anı
  const gazeYaw = t => 20 - 33 * sac(T_LOOK, t);       // + sol (kameranın tersi), − kamera yönü
  const gazePitch = t => 7 - 8 * sac(T_LOOK, t);       // + aşağı
  const headYaw = t => 13 - 22 * ss(T_LOOK + 0.08, T_LOOK + 1.25, t) + 1.2 * Math.sin(t * 0.9);
  const headPitch = t => 5 - 6 * ss(T_LOOK + 0.1, T_LOOK + 1.4, t) + 0.6 * Math.sin(t * 1.3 + 1);
  // Mikro sakkadlar: 0,5–1,1 sn arayla küçük sıçramalar
  const micro = [];
  { let t = 0.3, s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    while (t < 8) { micro.push([t, (r() - 0.5) * 1.6, (r() - 0.5) * 1.0]); t += 0.5 + 0.6 * r(); } }
  const microAt = t => { let y = 0, p = 0; for (const [t0, dy, dp] of micro) { const k = sac(t0, t); y += dy * k * (t0 < T_LOOK - 0.3 || t0 > T_LOOK + 0.3 ? 1 : 0); p += dp * k; } return [y % 2.4, p % 1.6]; };
  const breath = t => Math.sin(t * 2 * Math.PI / 4.2);
  for (let f = 1; f <= END; f += 2) {
    const t = (f - 1) / FPS, [my, mp] = microAt(t), b = breath(t);
    const hy = headYaw(t), hp = headPitch(t);
    api.key(h.bones['neck01'], f, { rot: [0, hp * 0.4, hy * 0.4] });
    api.key(h.bones['head'], f, { rot: [0.8 * Math.sin(t * 0.7), hp * 0.6, hy * 0.6] });
    const ey = gazeYaw(t) - hy + my, ep = gazePitch(t) - hp + mp;
    api.key(h.bones['eye.L'], f, { rot: [0, ep, ey] });
    api.key(h.bones['eye.R'], f, { rot: [0, ep, ey] });
    api.key(h.bones['spine03'], f, { rot: [0, -0.7 * b, 0] });
    api.key(h.bones['clavicle.L'], f, { rot: [-4 - 0.8 * b, 0, 0] });
    api.key(h.bones['clavicle.R'], f, { rot: [4 + 0.8 * b, 0, 0] });
  }

  // --- Yüz: kırpma (kapanış 4 kare, bekleme 2, açılış 8), gülümseme, bakışla kapak takibi ---
  const blinks = [1.30, T_LOOK - 0.02, 6.35];
  const blinkAt = t => { let v = 0; for (const t0 of blinks) { const u = t - t0; if (u < 0 || u > 0.25) continue; v = Math.max(v, u < 0.067 ? ss(0, 0.067, u) : u < 0.1 ? 1 : 1 - ss(0.1, 0.25, u)); } return v; };
  h.addProc(f => {
    const t = (f - 1) / FPS, bl = blinkAt(t);
    const down = Math.max(0, gazePitch(t) - headPitch(t)) / 10;                   // aşağı bakarken üst kapak iner
    const sm = ss(5.0, 6.6, t) * (0.92 + 0.08 * Math.sin(t * 3));
    const lid = Math.min(1, 0.18 * down + bl);
    return {
      'eye-left-closure': lid, 'eye-right-closure': lid,
      'eye-left-slit': 0.14 * sm, 'eye-right-slit': 0.12 * sm,
      'mouth-corner-puller': 0.48 * sm, 'mouth-upward-retraction': 0.10 * sm,
      'eyebrows-left-up': 0.12 * ss(T_LOOK, T_LOOK + 0.4, t) * (1 - 0.6 * sm), 'eyebrows-right-up': 0.10 * ss(T_LOOK, T_LOOK + 0.4, t) * (1 - 0.6 * sm),
      'eyebrows-left-inner-up': 0.25 * (1 - ss(T_LOOK, T_LOOK + 1, t)), 'eyebrows-right-inner-up': 0.25 * (1 - ss(T_LOOK, T_LOOK + 1, t)),
      'mouth-compression': 0.32 - 0.12 * ss(5.0, 6.6, t),   // dudakları kapalı tut (temel ağda hafif aralık)
    };
  });
  h.finish();

  // --- Kameralar ---
  const dof = { fstop: 4.5, focus: h.bones['eye.R'] };
  const A = api.camera({ name: 'A orta yakın', fov: 24, p: [1.05, -0.60, 1.56], dof });
  for (let f = 1; f <= F(4.4); f += 10) { const u = ss(0, 4.4, (f - 1) / FPS); api.key(A, f, { p: [1.05 - 0.17 * u, -0.60 + 0.10 * u, 1.56 + 0.035 * u], aim: [0.05, 0.02 + 0.01 * u, 1.585 + 0.01 * u] }); }
  const B = api.camera({ name: 'B yakın', fov: 27, p: [0.66, -0.26, 1.63], dof });
  for (let f = F(4.2); f <= END; f += 10) { const u = ss(4.2, 8, (f - 1) / FPS); api.key(B, f, { p: [0.66 - 0.07 * u, -0.26 + 0.035 * u, 1.63 + 0.004 * u + 0.002 * Math.sin(f * 0.05)], aim: [0.05, 0.0, 1.600 + 0.004 * u] }); }
  api.cut(1, A); api.cut(F(4.2), B);
  api.done({ label: 'Bakış' });
}
