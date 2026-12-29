// Tasarım yarışması sahnesi: herkes aynı masa, ışık ve üç sabit kamerayla çalışır (adil karşılaştırma).
// Kare 1: ön 3/4, kare 2: yan profil, kare 3: arka-üst 3/4.
// Nesne başlangıç noktasında, masa üstünde (z = 0) durur; taban izi ≤ 0,45 × 0,45 m, yükseklik ≤ 0,65 m.
//
//   import { sahne } from './lib/yarisma.js';
//   export default function (api) { sahne(api); /* lambanızı burada kurun */ }
//
// eskiIsik: yarışma sırasında spot ışıklar (Biçim hatası) nesnenin 1 m gerisinden yanıyordu. Hatayı telafi etmeden
// gücü bu koşulda ayarlamış girişler için, lamba spotlarının gücü ışık havuzunun merkezindeki aydınlığı koruyacak
// biçimde (d / (d + 1))² ile ölçeklenir (d: ışıktan masaya uzaklık). Tasarımcının ayarladığı havuz parlaklığı aynı
// kalır; havuz artık doğru boyutta ve lamba kendi ışığının önünde durmaz.

export function sahne(api, opt = {}) {
  const { THREE } = api;
  api.clear();
  api.scene({ start: 1, end: 3, fps: 24, w: 1280, h: 720, shadows: true });
  api.world({ strength: 0.55, sky: { zenith: '#272c34', horizon: '#545a63', ground: '#1b1c1f', curve: 0.6 } });
  api.post({ samples: 4, bloom: 0.22, bloomThreshold: 0.95, bloomRadius: 0.4, exposure: 0, contrast: 1.04, saturation: 1.02, vignette: 0.22, grain: 0.008 });
  // masa (koyu meşe) ve duvarlar
  api.mesh('cube', { name: 'Masa', params: { size: 1 }, s: [1.8, 1.0, 0.04], p: [0, 0.05, -0.02], color: '#5a3d29', rough: 0.5, clearcoat: 0.3, clearcoatRough: 0.3, surf: { type: 'wood', scale: 1 } });
  api.mesh('cube', { name: 'Duvar', params: { size: 1 }, s: [4, 0.05, 2.5], p: [0, 0.75, 1.0], color: '#b9b2a7', rough: 0.9, castShadow: false });
  api.mesh('cube', { name: 'Yan duvar', params: { size: 1 }, s: [0.05, 3, 2.5], p: [-1.2, -0.7, 1.0], color: '#aaa398', rough: 0.9, castShadow: false });
  api.mesh('cube', { name: 'Zemin', params: { size: 1 }, s: [4, 3, 0.02], p: [0, 0, -0.76], color: '#2a2724', rough: 0.85, castShadow: false });
  // ışıklar: anahtar (sol önden, gölgeli), dolgu, kontur. Güçler, spot hatası düzeltildikten sonra yarışmadaki
  // aydınlığı koruyacak biçimde ölçeklendi (anahtar 2,4 m: ×0,5; kontur 1,8 m: ×0,42).
  api.light('spot', { name: 'Anahtar', power: 130, color: '#fff1de', p: [-1.2, -1.4, 1.6], target: [0, 0, 0.2], angle: 38, blend: 0.6, shadow: true, radius: 0.15, normalBias: 0.004, shadowMap: 2048 });
  api.light('point', { name: 'Dolgu', power: 45, color: '#cfdcff', p: [1.4, -1.0, 0.7] });
  api.light('spot', { name: 'Kontur', power: 68, color: '#ffffff', p: [0.9, 1.3, 1.2], target: [0, 0, 0.3], angle: 40, blend: 0.7 });
  const cams = [
    api.camera({ name: 'Ön 3/4', fov: 30, p: [0.78, -0.98, 0.5], target: [0, -0.03, 0.24] }),
    api.camera({ name: 'Yan', fov: 30, p: [1.3, -0.05, 0.3], target: [0, -0.05, 0.25] }),
    api.camera({ name: 'Arka üst', fov: 32, p: [-0.72, 0.42, 0.9], target: [0.03, -0.06, 0.2] }),
  ];
  cams.forEach((c, i) => api.cut(i + 1, c));
  if (opt.eskiIsik) {
    let done = false;
    api.onFrame(() => {
      if (done) return; done = true;
      const P = new THREE.Vector3(), D = new THREE.Vector3();
      for (const o of api.S.objects) {
        const L = o.userData.lightData, l = o.userData.light;
        if (!L || L.type !== 'spot' || ['Anahtar', 'Kontur'].includes(o.name)) continue;
        l.getWorldPosition(P); l.target.getWorldPosition(D); D.sub(P).normalize();
        const d = D.z < -0.05 ? Math.min(3, P.z / -D.z) : 0.5;
        const k = (d / (d + 1)) ** 2;
        L.power *= k; l.intensity *= k;
        console.error(`[yarışma] '${o.name}': eski ışık uyumu d=${d.toFixed(2)} m, güç ×${k.toFixed(3)} → ${L.power.toFixed(1)} W`);
      }
    });
  }
  return { cams };
}
