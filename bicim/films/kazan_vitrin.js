// Kazan Dairesi: yarışma birincisi lambanın mimari görselleştirme tarzında vitrin sahnesi.
// Mavi saat (gün batımından hemen sonra) bir çalışma odası: arkada pencereden soğuk gök ışığı, masada lambanın sıcak havuzu.
// Gerçekçilik için: kapalı oda (ışık yalnız pencereden girer, duvarlardan seker), her kenar yuvarlatılmış, yordamsal
// kaplamalar (ceviz, sıva, beton, deri), fiziksel alan derinliği (dofScale 1), düşük dolaylı ışık kırpması.
//
//   node tools/render.mjs films/kazan_vitrin.js --engine path --spp 512 --frame 1 -o vitrin.png
import { lamba } from './yarisma_12.js';

export default function (api) {
  const { THREE } = api;
  api.clear();
  api.scene({ start: 1, end: 2, fps: 24, w: 1280, h: 720, shadows: true, engine: 'path', spp: 256, bounces: 8, clamp: 1 });
  // mavi saat göğü: tepede koyu lacivert, ufukta soluk turuncu kuşak
  api.world({ strength: 1.6, sky: { zenith: '#22365e', horizon: '#6f8fc4', ground: '#2b2a2c', curve: 0.5,
    glow: { dir: [-0.3, 1, 0.05], color: '#ffb27a', size: 40, power: 0.6, halo: 0.5 } } });
  api.post({ samples: 4, toneMap: 'agx', exposure: 0.45, bloom: 0.06, bloomThreshold: 2.5, bloomRadius: 0.35, contrast: 1.06,
    saturation: 1.1, vignette: 0.16, grain: 0.004, dofScale: 1 });

  // ---- oda (x: −1,6…1,6; y: −2,4…0,48; zemin z = −0,75, tavan 1,85) ----
  const WALL = { color: '#cfc7bb', rough: 0.88, specular: 0.25, surf: { type: 'paint', scale: 0.6 } };
  const WY = 0.48, FZ = -0.75, CZ = 1.85;
  const win = { x0: -0.98, x1: -0.22, z0: 0.22, z1: 1.32 };                 // pencere açıklığı (arka duvarda)
  const wbox = (x0, x1, z0, z1, name) => api.box([x1 - x0, 0.12, z1 - z0], { name, round: 0.002, segments: 1, p: [(x0 + x1) / 2, WY + 0.06, (z0 + z1) / 2], ...WALL });
  wbox(-1.6, win.x0, FZ, CZ, 'Duvar sol');
  wbox(win.x1, 1.6, FZ, CZ, 'Duvar sağ');
  wbox(win.x0, win.x1, FZ, win.z0, 'Duvar alt');
  wbox(win.x0, win.x1, win.z1, CZ, 'Duvar üst');
  api.box([0.12, 2.9, CZ - FZ], { name: 'Yan duvar', p: [-1.66, -0.95, (FZ + CZ) / 2], segments: 1, ...WALL, color: '#c9c0b3' });
  api.box([0.12, 2.9, CZ - FZ], { name: 'Sağ duvar', p: [1.66, -0.95, (FZ + CZ) / 2], segments: 1, ...WALL });
  api.box([3.4, 0.12, CZ - FZ], { name: 'Ön duvar', p: [0, -2.46, (FZ + CZ) / 2], segments: 1, ...WALL });
  api.box([3.4, 2.9, 0.1], { name: 'Tavan', p: [0, -0.95, CZ + 0.05], segments: 1, ...WALL, color: '#e2ddd5' });
  api.box([3.3, 2.9, 0.04], { name: 'Parke', p: [0, -0.95, FZ - 0.02], segments: 1, color: '#6a4a33', rough: 0.42, clearcoat: 0.3, clearcoatRough: 0.35, surf: { type: 'wood', scale: 0.5, axis: 'y' } });
  api.box([3.2, 0.015, 0.09], { name: 'Süpürgelik', p: [0, WY - 0.008, FZ + 0.045], round: 0.002, color: '#e9e5de', rough: 0.4, clearcoat: 0.4 });

  // pencere: boyalı ahşap kasa, orta kayıt, denizlik, cam
  const FRAME = { color: '#ece8e1', rough: 0.35, clearcoat: 0.5, clearcoatRough: 0.2, surf: { type: 'paint', scale: 1.5 } };
  const fw = 0.045, fd = 0.06, wcx = (win.x0 + win.x1) / 2, wcz = (win.z0 + win.z1) / 2, ww = win.x1 - win.x0, wh = win.z1 - win.z0;
  api.box([fw, fd, wh], { name: 'Kasa sol', p: [win.x0 + fw / 2, WY + 0.04, wcz], ...FRAME });
  api.box([fw, fd, wh], { name: 'Kasa sağ', p: [win.x1 - fw / 2, WY + 0.04, wcz], ...FRAME });
  api.box([ww, fd, fw], { name: 'Kasa üst', p: [wcx, WY + 0.04, win.z1 - fw / 2], ...FRAME });
  api.box([ww, fd, fw], { name: 'Kasa alt', p: [wcx, WY + 0.04, win.z0 + fw / 2], ...FRAME });
  api.box([0.028, 0.04, wh - 2 * fw], { name: 'Kayıt', p: [wcx, WY + 0.0425, wcz], ...FRAME });
  api.box([ww + 0.12, 0.16, 0.028], { name: 'Denizlik', p: [wcx, WY - 0.03, win.z0 - 0.012], round: 0.005, color: '#d8d3cb', rough: 0.25, clearcoat: 0.6, surf: { type: 'marble', scale: 4, vein: '#9a948c' } });
  for (const sx of [-1, 1]) {
    api.box([ww / 2 - fw - 0.014, 0.006, wh - 2 * fw], { name: 'Cam', p: [wcx + sx * (ww / 4 - 0.004), WY + 0.07, wcz], round: 0.001, segments: 1,
      color: '#f4f8fa', rough: 0.01, transmission: 1, ior: 1.5, castShadow: false });
  }
  // dışarıdan giren gök ışığı: her cam bölmesini tam kaplayan, odaya bakan alan ışığı. Işık camın iç yüzüyle kasanın arasında
  // durur (gölge ışınları cama çarpmaz) ve kasanın içinde kalır: alan ışığına çok yakın noktalar 1/d² ile parıltı noktası yapar.
  const pw = ww / 2 - fw - 0.014 - 0.004, ph = wh - 2 * fw - 0.004;
  for (const sx of [-1, 1])
    api.light('area', { name: 'Pencere ışığı', p: [wcx + sx * (ww / 4 - 0.004), WY + 0.064, wcz], rot: [-90, 0, 0], size: [pw, ph], power: 10, color: '#a9c3ff', shadow: true });
  // karşı bina (mavi saatte cephe, birkaç pencerede sıcak ışık): pencerenin gerçek bir dünyaya açıldığını gösterir
  {
    const by = 9, FAC = { color: '#3a3f4a', rough: 0.8, surf: { type: 'concrete', scale: 0.3 } };
    api.box([14, 0.5, 6], { name: 'Karşı bina', p: [-3, by, -0.6], segments: 1, round: 0.01, ...FAC });
    let k = 0;
    for (let fx = -6; fx <= 1.5; fx += 1.5) for (let fz = -2.2; fz <= 1.6; fz += 1.9) {
      k++;
      const lit = (k * 7) % 5 === 0 || (k * 3) % 7 === 1;
      api.box([0.9, 0.05, 1.2], { name: 'Karşı pencere', p: [fx, by - 0.26, fz], segments: 1, round: 0.005,
        color: lit ? '#000000' : '#151a22', rough: 0.1, emissive: lit ? (k % 2 ? '#ffc98a' : '#ffe2b8') : '#000000', emissiveStrength: lit ? 1.6 : 0 });
    }
    api.box([30, 30, 0.2], { name: 'Sokak', p: [0, 6, -4], segments: 1, round: 0.01, color: '#24262b', rough: 0.9 });
  }
  // denizlikte beton saksıda etli bitki
  {
    const px = wcx + 0.2, py = WY - 0.06, pz = win.z0 + 0.002;
    api.lathe([[0, 0], [0.034, 0], [0.04, 0.004], [0.043, 0.055], [0.038, 0.055], [0.034, 0.012], [0, 0.012]], { name: 'Saksı', p: [px, py, pz], segments: 64, color: '#9d9a94', rough: 0.85, surf: { type: 'concrete', scale: 2 } });
    api.mesh('cylinder', { name: 'Toprak', p: [px, py, pz + 0.048], s: [0.037, 0.037, 0.003], color: '#2e241c', rough: 1 });
    const LEAF = { color: '#5f7d5a', rough: 0.45, clearcoat: 0.3, sheen: 0.3, sheenColor: '#b9d3b0', subsurface: 0.25, subsurfaceColor: '#a8d08a' };
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.006 + (i % 3) * 0.008, tilt = 18 + (i % 3) * 16;
      const len = 0.03 + 0.012 * ((i * 7) % 3);
      api.mesh('uvsphere', { name: 'Yaprak', p: [px + Math.cos(a) * r, py + Math.sin(a) * r, pz + 0.05 + len * 0.45], rot: [tilt * Math.sin(a), -tilt * Math.cos(a), a * 57], s: [0.009, 0.013, len * 0.6], smooth: true, ...LEAF });
    }
  }

  // ---- masa (ceviz, yuvarlatılmış kenar), masa üstü z = 0 ----
  const WOOD = { color: '#5b3b26', rough: 0.38, clearcoat: 0.25, clearcoatRough: 0.3, surf: { type: 'wood', scale: 0.6, axis: 'x', offset: [0.3, 0.16, 0.42] } };   // öz (pith) tablanın dışında: düz biçilmiş katedral damar
  api.box([1.6, 0.74, 0.034], { name: 'Masa', round: 0.006, segments: 4, p: [-0.12, 0.1, -0.017], ...WOOD });
  api.box([1.5, 0.02, 0.09], { name: 'Kuşak', round: 0.003, p: [-0.12, -0.24, -0.08], ...WOOD, color: '#4e321f' });
  for (const [x, y] of [[-0.88, -0.22], [0.64, -0.22], [-0.88, 0.42], [0.64, 0.42]])
    api.box([0.045, 0.045, 0.72], { name: 'Ayak', round: 0.004, p: [x, y, -0.39], ...WOOD, color: '#4e321f', surf: { type: 'wood', scale: 0.8, axis: 'z' } });

  // ---- masa üstü eşyalar ----
  // kitap yığını (lambanın solunda, duvara yakın)
  const book = (p, s, rz, cover, name) => {
    const g = api.empty({ name, p, rot: [0, 0, rz] });
    api.parent(api.box([s[0], s[1], s[2]], { name: name + ' cilt', round: 0.0025, color: cover, rough: 0.6, sheen: 0.2, sheenColor: '#ffffff', surf: { type: 'fabric', scale: 1 } }), g);
    // sayfa bloğu: ön/yan/arka kenarda görünür, kapaktan 3 mm içeride
    api.parent(api.box([s[0] - 0.006, s[1] - 0.004, s[2] - 0.005], { name: name + ' sayfa', round: 0.001, p: [0.004, 0, 0], color: '#e8dfcc', rough: 0.9, surf: { type: 'fabric', scale: 3 } }), g);
    return g;
  };
  book([-0.43, 0.24, 0.016], [0.25, 0.18, 0.032], 6, '#3b4a3e', 'Kitap 1');
  book([-0.425, 0.235, 0.048], [0.23, 0.165, 0.032], -4, '#7a2e24', 'Kitap 2');
  book([-0.435, 0.245, 0.0775], [0.215, 0.15, 0.027], 11, '#c3a676', 'Kitap 3');
  // deri defter ve dolma kalem (sağ önde)
  {
    const g = api.empty({ name: 'Defter', p: [0.21, -0.17, 0.0095], rot: [0, 0, 17] });
    api.parent(api.box([0.21, 0.145, 0.019], { name: 'Defter kapak', round: 0.004, color: '#5a2c18', rough: 0.55, clearcoat: 0.15, surf: { type: 'leather' } }), g);
    api.parent(api.box([0.202, 0.14, 0.015], { name: 'Defter sayfa', round: 0.001, p: [0.006, 0, 0], color: '#ece2cc', rough: 0.9 }), g);
    api.parent(api.box([0.004, 0.147, 0.0205], { name: 'Lastik', round: 0.0015, p: [0.075, 0, 0], color: '#1c1a19', rough: 0.5 }), g);
    // kalem: reçine gövde (torna), pirinç halka ve klips
    const pen = api.empty({ name: 'Kalem', p: [0.0, -0.01, 0.0135], rot: [0, 90, -28] });
    api.parent(api.lathe([[0, -0.07], [0.0045, -0.068], [0.0055, -0.05], [0.0058, 0.0], [0.0058, 0.002], [0.0062, 0.004], [0.0062, 0.055], [0.0052, 0.066], [0, 0.068]],
      { name: 'Kalem gövde', segments: 40, color: '#0e1a24', rough: 0.12, clearcoat: 1, clearcoatRough: 0.05 }), pen);
    api.parent(api.lathe([[0.0059, 0.0], [0.0064, 0.0], [0.0064, 0.0045], [0.0059, 0.0045]], { name: 'Halka', segments: 40, color: '#c9a14c', metal: 1, rough: 0.18 }), pen);
    api.parent(api.box([0.0016, 0.004, 0.045], { name: 'Klips', round: 0.0006, p: [0.0068, 0, 0.038], color: '#c9a14c', metal: 1, rough: 0.2 }), pen);
  }
  // seramik kupa (sağ arkada), içinde kahve
  {
    const mp = [0.33, 0.17, 0];
    api.lathe([[0, 0.002], [0.026, 0.0], [0.034, 0.004], [0.04, 0.03], [0.041, 0.088], [0.0375, 0.09], [0.0365, 0.088], [0.0355, 0.03], [0.03, 0.009], [0, 0.009]],
      { name: 'Kupa', p: mp, segments: 72, color: '#e4ddd0', rough: 0.22, clearcoat: 0.6, clearcoatRough: 0.1, subsurface: 0.08, subsurfaceColor: '#fff0dd' });
    api.mesh('cylinder', { name: 'Kahve', p: [mp[0], mp[1], 0.068], s: [0.0358, 0.0358, 0.0015], smooth: true, color: '#1d0f07', rough: 0.05, clearcoat: 1 });
    const h = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20, a = -Math.PI / 2 + t * Math.PI; h.push([mp[0] + 0.04 + Math.cos(a) * 0.024, mp[1], 0.05 + Math.sin(a) * 0.026]); }
    api.tube(h, 0.0055, { name: 'Kulp', segments: 14, color: '#e4ddd0', rough: 0.22, clearcoat: 0.6, clearcoatRough: 0.1 });
  }
  // duvarda çerçeveli baskı (özgün soyut kompozisyon: kum rengi zemin, pas kırmızısı daire, lacivert şerit)
  {
    const fx = 0.36, fz = 0.47, y = WY - 0.012;
    api.box([0.36, 0.024, 0.46], { name: 'Çerçeve', p: [fx, y, fz], round: 0.002, color: '#2a221c', rough: 0.45, clearcoat: 0.3, surf: { type: 'wood', scale: 2, axis: 'z' } });
    api.box([0.32, 0.004, 0.42], { name: 'Paspartu', p: [fx, y - 0.013, fz], round: 0.0005, segments: 1, color: '#efebe3', rough: 0.9 });
    api.box([0.22, 0.002, 0.30], { name: 'Baskı', p: [fx, y - 0.0155, fz], round: 0.0003, segments: 1, color: '#d9c7a6', rough: 0.85, surf: { type: 'fabric', scale: 2 } });
    api.mesh('cylinder', { name: 'Daire', p: [fx + 0.02, y - 0.0168, fz + 0.04], rot: [90, 0, 0], s: [0.06, 0.06, 0.0004], color: '#a5442b', rough: 0.85 });
    api.box([0.22, 0.0008, 0.035], { name: 'Şerit', p: [fx, y - 0.0168, fz - 0.07], round: 0.0002, segments: 1, color: '#22314a', rough: 0.85 });
    // çerçevenin üzerine düşen cam yansıması için ince cam
    api.box([0.32, 0.002, 0.42], { name: 'Çerçeve camı', p: [fx, y - 0.02, fz], round: 0.0005, segments: 1, color: '#ffffff', rough: 0.02, transmission: 1, ior: 1.5, castShadow: false });
  }

  // ---- lamba ----
  lamba(api);
  { const g = api.find('Ampul parıltısı'); g.userData.light.castShadow = true; }   // abajurun dışını aydınlatmasın
  // fiziksel bakır: gerçek bakırın yansıma rengi (f0) parlak turuncu-somondur; yarışma rengi (#8e3f1c) ışın izlemede boyalı
  // gibi koyu ve pembe okunuyordu. Eskimiş bakır için f0'ı biraz karartıp kahveye çekiyoruz.
  for (const o of api.S.objects) {
    const c = o.userData.mat?.color;
    if (c === '#8e3f1c') api.setMaps(o, {}, { color: '#b5683f', rough: 0.24 });
    else if (c === '#6e3420') api.setMaps(o, {}, { color: '#8f4f2e' });
  }
  // lamba ışık gücü: gerçek bir 40 W filaman ampulü ≈ 400 lm; sahnenin pozlamasına göre ayarlı
  const SP = api.find('Lamba ışığı'), PW = 60;
  SP.userData.lightData.power = PW; SP.userData.light.intensity = PW * 0.2;

  // ---- kamera: 40 mm'ye yakın, göz hizasının biraz altı, f/4 ----
  const c1 = api.camera({ name: 'Vitrin', fov: 30, p: [0.6, -1.05, 0.42], target: [-0.06, 0.05, 0.17] });
  api.dof(c1, { focus: 1.2, fstop: 4 });
  // yakın plan: ampule bakar (baş eklemi 0,−0,115,0,465; ampul ≈ 0,−0,13,0,36), odak ampulde
  const c2 = api.camera({ name: 'Yakın', fov: 24, p: [0.34, -0.6, 0.31], target: [-0.02, -0.11, 0.33] });
  api.dof(c2, { focus: 0.6, fstop: 4 });
  api.cut(1, c1); api.cut(2, c2);
}
