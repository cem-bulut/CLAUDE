// "Ateşböceği" — Biçim ile betikle yapılmış ~30 sn'lik karakter animasyonu (1280×720, 24 fps).
// Alacakaranlıkta bir orman açıklığı. Küçük, yuvarlak Pıt yalnız başına bir kütüğün üstünde oturuyor.
// Bir ateşböceği gelir, etrafında döner; Pıt peşinden zıplar, onu kaybeder... ve sonra.
//
// Uygulanan animasyon ilkeleri: hazırlık (anticipation), sıkışma/uzama (hacim korunarak), kavisler,
// yavaş giriş/çıkış, devam eden hareket (yay benzetimli anten), ikincil hareket (göz takibi, göz kırpma,
// nefes alma = "hareketli bekleme"), sahneleme (planlar, alan derinliği, ışıkla yönlendirme).
//
//   node tools/render.mjs films/atesbocegi.js -o atesbocegi.mp4

export default async function atesbocegi(api) {
  const { THREE, PM } = api;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rand = mulberry32(11);
  const END = 720;

  api.clear();
  api.scene({ start: 1, end: END, fps: 24, w: 1280, h: 720, scale: 100, shadows: true, mbps: 12 });
  const sunDir = V(0.74, 0.64, 0.2).normalize();
  api.world({
    strength: 0.75, fog: 0.02, fogColor: '#3a3f60',
    sky: {
      zenith: '#0a1638', horizon: '#c9704c', ground: '#141812', curve: 0.28,
      glow: { dir: sunDir.toArray(), color: '#ffb36b', size: 3, power: 5, halo: 0.55 },
    },
  });
  api.post({
    motionBlur: 4, shutter: 0.5, bloom: 0.7, bloomThreshold: 0.75, bloomRadius: 0.7,
    exposure: 0.6, contrast: 1.07, saturation: 1.12, temperature: 0.04,
    lift: [0.012, 0.018, 0.04], gain: [1.03, 1.0, 0.95], vignette: 0.28, grain: 0.035,
  });

  /* ================= Arazi ================= */
  const H = (x, y) => {
    const r = Math.hypot(x + 3, y - 2);
    const hills = THREE.MathUtils.smoothstep(r, 10, 24) * (1.6 + 1.2 * Math.sin(x * 0.11 + 1) * Math.cos(y * 0.13));
    return hills + 0.07 * Math.sin(x * 0.9 + y * 0.4) * Math.cos(y * 0.7 - x * 0.2);
  };
  const ground = api.mesh('grid', { name: 'Zemin', params: { size: 140, xDiv: 110, yDiv: 110 }, color: '#2c4227', rough: 1, smooth: true, castShadow: false });
  api.edit(ground, pm => pm.verts.forEach(v => { v.z = H(v.x, v.y); }));

  // Çimen: yüzlerce ince yaprak tek mesh içinde
  const grass = new PM.PolyMesh([], []);
  for (let i = 0; i < 4200; i++) {
    const a = rand() * Math.PI * 2, r = 1 + Math.sqrt(rand()) * 22;
    const x = -3 + Math.cos(a) * r, y = 2 + Math.sin(a) * r;
    if (Math.hypot(x, y) < 1.1) continue; // kütüğün altı
    const h = 0.1 + rand() * 0.2, w = 0.016, lean = (rand() - 0.5) * 0.18, rot = rand() * Math.PI;
    const cx = Math.cos(rot) * w, cy = Math.sin(rot) * w, z0 = H(x, y) - 0.02;
    const b = grass.verts.length;
    grass.verts.push(V(x - cx, y - cy, z0), V(x + cx, y + cy, z0), V(x + lean, y + lean * 0.5, z0 + h));
    grass.faces.push([b, b + 1, b + 2]);
  }
  api.meshFrom(grass, { name: 'Çimen', color: '#4d7a3a', rough: 0.85, castShadow: false });

  // Ağaçlar: gövdeler ve yapraklar ayrı ayrı tek mesh
  const trunks = new PM.PolyMesh([], []), leaves = new PM.PolyMesh([], []);
  const addPrim = (target, type, params, pos, scale, rotZ = 0, jitter = 0) => {
    const pm = PM.makePrimitive(type, params);
    const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rotZ), scale);
    const base = target.verts.length;
    for (const v of pm.verts) {
      const w = v.clone();
      if (jitter) w.multiplyScalar(1 + jitter * Math.sin(v.x * 5.1 + v.y * 3.3 + pos.x) * Math.cos(v.z * 4.7 + pos.y));
      target.verts.push(w.applyMatrix4(m));
    }
    for (const f of pm.faces) target.faces.push(f.map(i => i + base));
  };
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.2, r = 13 + rand() * 12;
    const x = -3 + Math.cos(a) * r, y = 2 + Math.sin(a) * r;
    // Gün batımı yönünü biraz açık bırak (arka ışık görünsün)
    if (Math.abs(Math.atan2(y - 2, x + 3) - Math.atan2(sunDir.y, sunDir.x)) < 0.22 && r < 20) continue;
    const z = H(x, y), th = 5 + rand() * 4, tr = 0.22 + rand() * 0.18;
    addPrim(trunks, 'cylinder', { radius: tr, depth: th, vertices: 10 }, V(x, y, z + th / 2 - 0.2), V(1, 1, 1));
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const s = 1.6 + rand() * 1.4;
      addPrim(leaves, 'icosphere', { radius: 1, subdivisions: 2 },
        V(x + (rand() - 0.5) * 2, y + (rand() - 0.5) * 2, z + th - 0.6 + k * 0.9 + rand() * 0.6),
        V(s, s, s * (0.75 + rand() * 0.2)), rand() * 6, 0.12);
    }
  }
  api.meshFrom(trunks, { name: 'Ağaç Gövdeleri', color: '#3d2b20', rough: 0.95 });
  api.meshFrom(leaves, { name: 'Yapraklar', color: '#1f3b25', rough: 0.9, smooth: true });

  // Kütük, yosun, mantarlar, taşlar
  api.mesh('cylinder', { name: 'Kütük', params: { radius: 0.4, depth: 3.2, vertices: 24 }, p: [0, 0, 0.36], rot: [90, 0, 20], color: '#5a4030', rough: 0.9, smooth: true });
  api.mesh('cylinder', { name: 'Kütük Kesiti', params: { radius: 0.36, depth: 0.02, vertices: 24 }, p: [0.55, -1.5, 0.36], rot: [90, 0, 20], color: '#a07a55', rough: 0.8 });
  const moss = api.mesh('icosphere', { name: 'Yosun', params: { radius: 1, subdivisions: 2 }, p: [0.1, 0.25, 0.62], s: [0.5, 1.1, 0.2], rot: [0, 0, 20], color: '#4f7a37', rough: 1, smooth: true });
  void moss;
  const shrooms = [[0.9, 0.7, 1], [1.2, 0.35, 0.8], [-0.7, -0.9, 1.1], [-1.0, -0.55, 0.7], [1.6, -1.2, 0.9], [-1.6, 1.4, 1.2]];
  for (const [x, y, s] of shrooms) {
    const z = H(x, y);
    api.mesh('cylinder', { name: 'Mantar Sapı', params: { radius: 0.035 * s, depth: 0.22 * s, vertices: 10 }, p: [x, y, z + 0.11 * s], color: '#e8e0cc', rough: 0.7 });
    const cap = api.mesh('uvsphere', { name: 'Mantar Şapkası', params: { radius: 0.11 * s, segments: 16, rings: 8 }, p: [x, y, z + 0.22 * s], s: [1, 1, 0.55], color: '#3d7d9a', emissive: '#5fd8ff', emissiveStrength: 0.9, rough: 0.5, smooth: true, castShadow: false });
    void cap;
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2, r = 3 + rand() * 8, x = -3 + Math.cos(a) * r, y = 2 + Math.sin(a) * r, s = 0.15 + rand() * 0.35;
    api.mesh('icosphere', { name: 'Taş', params: { radius: 1, subdivisions: 1 }, p: [x, y, H(x, y)], s: [s * 1.4, s, s * 0.7], rot: [0, 0, rand() * 360], color: '#55524c', rough: 0.9 });
  }
  // Yıldızlar (yalnızca gökyüzünün üst kısmında)
  const stars = new PM.PolyMesh([], []);
  for (let i = 0; i < 300; i++) {
    const az = rand() * Math.PI * 2, el = (32 + rand() * 55) * Math.PI / 180, R = 140, s = 0.1 + rand() ** 3 * 0.3;
    const c = V(Math.cos(el) * Math.cos(az) * R, Math.cos(el) * Math.sin(az) * R, Math.sin(el) * R), b = stars.verts.length;
    for (const d of [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]]) stars.verts.push(c.clone().add(V(...d)));
    for (const [x, y, z] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) stars.faces.push([b + x, b + y, b + z]);
  }
  api.meshFrom(stars, { name: 'Yıldızlar', color: '#000000', emissive: '#dfe6ff', emissiveStrength: 3, castShadow: false });

  /* ================= Işıklar ================= */
  const sun = api.light('sun', { name: 'Gün Batımı', p: sunDir.clone().multiplyScalar(30).toArray(), target: [0, 0, 0], power: 2.2, color: '#ffa260', shadow: true, shadowSize: 14 });
  api.key(sun, 1, { power: 2.2 }).key(sun, END, { power: 0.9 });
  api.light('sun', { name: 'Gök Dolgusu', p: [-20, -25, 30], target: [0, 0, 0], power: 0.25, color: '#7f9cff', shadow: false });

  /* ================= Pıt ================= */
  const R = 0.34;                       // gövde yarıçapı
  const LOG = 0.76;                     // kütüğün üstü
  const root = api.empty({ name: 'Pıt' });
  const body = api.empty({ name: 'Pıt Gövde Pivotu', parent: root });   // sıkışma/uzama tabandan
  const bodyMesh = api.mesh('uvsphere', { name: 'Pıt Gövdesi', parent: body, params: { radius: R, segments: 40, rings: 20 }, p: [0, 0, R], s: [1, 1, 1.02], color: '#ee8a3c', rough: 0.55, smooth: true });
  void bodyMesh;
  api.mesh('uvsphere', { name: 'Yanak', parent: body, params: { radius: 0.05, segments: 12, rings: 6 }, p: [0.27, 0.19, 0.27], s: [0.5, 1, 0.6], color: '#ff6f61', rough: 0.6, smooth: true });
  api.mesh('uvsphere', { name: 'Yanak', parent: body, params: { radius: 0.05, segments: 12, rings: 6 }, p: [0.27, -0.19, 0.27], s: [0.5, 1, 0.6], color: '#ff6f61', rough: 0.6, smooth: true });
  const eyes = api.empty({ name: 'Gözler', parent: body, p: [0, 0, 0.42] });
  const pupils = [];
  for (const side of [1, -1]) {
    const eye = api.mesh('uvsphere', { name: 'Göz', parent: eyes, params: { radius: 0.1, segments: 24, rings: 12 }, p: [0.255, side * 0.12, 0], color: '#f7f4ee', rough: 0.25, smooth: true });
    const pu = api.mesh('uvsphere', { name: 'Göz Bebeği', parent: eye, params: { radius: 0.058, segments: 18, rings: 10 }, p: [0.06, 0, 0], s: [0.6, 1, 1], color: '#15110f', rough: 0.15, smooth: true });
    api.mesh('uvsphere', { name: 'Parıltı', parent: pu, params: { radius: 0.016, segments: 8, rings: 4 }, p: [0.03, 0.022, 0.025], color: '#ffffff', emissive: '#ffffff', emissiveStrength: 2.5, smooth: true, castShadow: false });
    pupils.push({ eye, pu });
  }
  for (const side of [1, -1]) {
    api.mesh('uvsphere', { name: 'Ayak', parent: root, params: { radius: 0.09, segments: 14, rings: 8 }, p: [0.06, side * 0.15, 0.035], s: [1.5, 1, 0.5], color: '#c96a28', rough: 0.6, smooth: true });
  }
  const antBase = api.empty({ name: 'Anten Pivotu', parent: body, p: [-0.04, 0, 2 * R - 0.02] });
  api.mesh('cylinder', { name: 'Anten', parent: antBase, params: { radius: 0.012, depth: 0.3, vertices: 8 }, p: [0, 0, 0.15], color: '#7a4a28', rough: 0.6 });
  const tip = api.mesh('uvsphere', { name: 'Anten Ucu', parent: antBase, params: { radius: 0.035, segments: 14, rings: 8 }, p: [0, 0, 0.31], color: '#fff6c8', emissive: '#d9ff7a', emissiveStrength: 0.25, smooth: true, castShadow: false });
  const tipLight = api.light('point', { name: 'Anten Işığı', parent: antBase, p: [0, 0, 0.34], power: 0, color: '#c8ff70', shadow: false });

  // ---- Pıt'in eylemleri: kök konumu, yön (yaw), gövde ölçeği ----
  const P = new Map(), YAW = new Map(), SZ = new Map(), busy = [];
  const P0 = V(0.05, -0.1, LOG), P5 = V(-6.2, 4.0, 0);
  const atGround = (x, y) => V(x, y, H(x, y));
  const setP = (f, v) => P.set(Math.round(f), v.clone());
  const setS = (f, s) => SZ.set(Math.round(f), s);
  const yawTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) / api.DEG;
  // Zıplama: 4 kare hazırlık (sıkışma) → kalkış (uzama) → parabol kavis → iniş (sıkışma) → yaylanarak oturma
  const hop = (f0, A, B, h, air, opt = {}) => {
    const t0 = f0 + 4, t1 = t0 + air;
    busy.push([f0 - 2, t1 + 10]);
    setP(f0, A); setP(t0, A);
    setS(f0, 1); setS(f0 + 3, opt.antic ?? 0.8); setS(t0, 1.2); setS(t0 + 3, 1.1);
    setS(t0 + Math.round(air / 2), 1.0); setS(t1 - 2, 1.12);
    setS(t1, opt.land ?? 0.76); setS(t1 + 3, 1.08); setS(t1 + 6, 0.97); setS(t1 + 9, 1.0);
    for (let i = 1; i < air; i++) {
      const t = i / air;
      const p = A.clone().lerp(B, t); p.z = A.z + (B.z - A.z) * t + 4 * h * t * (1 - t);
      setP(t0 + i, p);
    }
    setP(t1, B); setP(t1 + 9, B);
    if (A.distanceTo(B) > 0.2) { YAW.set(f0, yawTo(A, B)); YAW.set(t1 + 4, yawTo(A, B)); }
    return t1;
  };
  const camYaw2 = Math.atan2(-2.9 - P0.y, 3.3 - P0.x) / api.DEG;
  // 1–190: kütükte sıkılmış oturuyor
  setP(1, P0); setP(330, P0);
  YAW.set(1, camYaw2 + 18); YAW.set(150, camYaw2 + 12);
  // 190–210: fark etme — önce küçük sıkışma (hazırlık), sonra şaşkınlıkla uzama
  busy.push([188, 216]);
  setS(188, 1); setS(194, 0.9); setS(199, 1.16); setS(203, 1.1); setS(209, 0.98); setS(214, 1);
  YAW.set(192, camYaw2 + 10); YAW.set(201, camYaw2 - 2);
  // Yakın planda ateşböceği başının etrafında dönerken gövde en fazla ±35° döner, gerisini gözler yapar
  for (let f = 216; f <= 316; f += 12) {
    const a = -20 + ((f - 216) / 8) * 52;
    let d = ((a - camYaw2) % 360 + 540) % 360 - 180;
    YAW.set(f, camYaw2 + THREE.MathUtils.clamp(d, -35, 35) * 0.8);
  }
  YAW.set(322, camYaw2 + 20);
  // 330–450: ateşböceğinin peşinden dört zıplama
  const h1 = atGround(-1.3, 1.0), h2 = atGround(-2.9, 2.2), h3 = atGround(-4.6, 3.2), h4 = atGround(P5.x, P5.y);
  let t = hop(334, P0, h1, 0.55, 17);
  t = hop(t + 8, h1, h2, 0.6, 19);
  t = hop(t + 6, h2, h3, 0.62, 19);
  t = hop(t + 6, h3, h4, 0.5, 18, { land: 0.8 });
  const landed = t; // ≈ 450
  // 470–515: etrafa bakınma, sonra üzülme (yavaşça çökme)
  const fwd = yawTo(h3, h4);
  YAW.set(landed + 16, fwd); YAW.set(482, fwd + 42); YAW.set(492, fwd + 42); YAW.set(503, fwd - 30); YAW.set(512, fwd - 30); YAW.set(522, fwd);
  busy.push([505, 534]);
  setS(505, 1); setS(518, 0.93); setS(524, 0.93);
  // 524–560: anten parlıyor → arkasında yüzlerce ışık → dönüp bakar, sevinçle zıplar
  setS(528, 0.86); setS(532, 1.14); setS(537, 1.0);
  YAW.set(538, fwd); YAW.set(552, fwd + 180);
  t = hop(556, h4, h4, 0.38, 14, { antic: 0.82, land: 0.8 });
  // 600–720: yükselen ışıkları izler, kameraya bakar, son minik zıplama
  YAW.set(600, fwd + 180); YAW.set(640, fwd + 165);
  t = hop(668, h4, h4, 0.24, 11, { antic: 0.86, land: 0.84 });
  setP(END, h4);
  // Nefes alma ("hareketli bekleme"): boş anlarda gövde hafifçe şişip iner
  for (let f = 1; f <= END; f += 22) {
    if (busy.some(([a, b]) => f >= a - 3 && f <= b + 3)) continue;
    if (!SZ.has(f)) setS(f, (f / 22) % 2 < 1 ? 1.0 : 1.028);
  }
  // Anahtarları yaz
  for (const [f, v] of [...P].sort((a, b) => a[0] - b[0])) api.key(root, f, { p: v.toArray() });
  let prevYaw = null;
  for (const [f, y0] of [...YAW].sort((a, b) => a[0] - b[0])) {
    let y = y0; if (prevYaw !== null) { while (y - prevYaw > 180) y -= 360; while (y - prevYaw < -180) y += 360; }
    prevYaw = y; api.key(root, f, { rot: [0, 0, y] });
  }
  for (const [f, s] of [...SZ].sort((a, b) => a[0] - b[0])) { const w = 1 / Math.sqrt(s); api.key(body, f, { s: [w, w, s] }); }
  // Göz kırpma
  for (const b of [140, 193, 262, 312, 470, 509, 563, 640, 700]) {
    api.key(eyes, b - 1, { s: 1, ease: 'in' }).key(eyes, b + 1, { s: [1, 1, 0.08], ease: 'out' }).key(eyes, b + 4, { s: 1 });
  }
  // Anten ucu: ateşböceği konunca parlar
  api.key(tip, 520, { emissiveStrength: 0.25 }).key(tip, 528, { emissiveStrength: 7, ease: 'out' }).key(tip, 600, { emissiveStrength: 5 }).key(tip, END, { emissiveStrength: 6 });
  api.key(tipLight, 520, { power: 0 }).key(tipLight, 528, { power: 6 });

  /* ================= Ateşböcekleri ================= */
  const FF = '#d6ff6a';
  const ff = api.mesh('uvsphere', { name: 'Işıltı', params: { radius: 0.035, segments: 12, rings: 6 }, color: '#f4ffd0', emissive: FF, emissiveStrength: 0, smooth: true, castShadow: false });
  const ffLight = api.light('point', { name: 'Işıltı Işığı', parent: ff, power: 0, color: '#c8ff60', shadow: false });
  const path = [
    [150, [7, -3.5, 2.8]], [168, [4.6, -2.2, 2.3]], [182, [2.8, -1.3, 1.9]], [196, [1.3, -0.6, 1.6]], [208, [0.75, -0.2, 1.7]],
  ];
  const C0 = V(P0.x, P0.y, P0.z + 0.95);
  for (let i = 0; i <= 14; i++) {
    const f = 216 + i * 8, a = (-20 + i * 52) * api.DEG, r = 0.62 + 0.08 * Math.sin(i * 1.3);
    path.push([f, [C0.x + Math.cos(a) * r, C0.y + Math.sin(a) * r, C0.z + 0.12 * Math.sin(i * 0.9)]]);
  }
  path.push([338, [-0.5, 0.7, 1.7]], [354, [-1.7, 1.5, 1.6]], [374, [-2.8, 2.5, 1.65]], [396, [-4.2, 3.1, 1.55]],
    [418, [-5.6, 3.9, 1.7]], [440, [-7.3, 4.7, 2.0]], [458, [-9.4, 5.8, 2.5]], [474, [-12, 7.2, 3.1]],
    [496, [-10.5, 6.2, 2.6]], [506, [-8.4, 5.2, 1.9]], [514, [-7.0, 4.5, 1.5]], [521, [P5.x + 0.02, P5.y, H(P5.x, P5.y) + 1.12]],
    [560, [P5.x + 0.02, P5.y, H(P5.x, P5.y) + 1.12]], [610, [P5.x + 0.6, P5.y - 0.4, 2.6]], [680, [P5.x + 1.6, P5.y - 1.6, 5.2]], [END, [P5.x + 2.2, P5.y - 2.2, 6.4]]);
  for (const [f, p] of path) api.key(ff, f, { p });
  api.shake(ff, { pos: [0.05, 0.05, 0.04], freq: 0.18 });
  // Parlama: içeri gir, kalp atışı gibi atımlar, kaybolurken sön
  const glow = (obj, f, s) => api.key(obj, f, { emissiveStrength: s });
  glow(ff, 148, 0); glow(ff, 160, 9);
  for (let f = 176; f < 450; f += 26) { glow(ff, f, 6); glow(ff, f + 13, 10); }
  glow(ff, 456, 8); glow(ff, 474, 0); glow(ff, 494, 0); glow(ff, 504, 9); glow(ff, END, 9);
  api.key(ffLight, 148, { power: 0 }).key(ffLight, 162, { power: 5 }).key(ffLight, 456, { power: 5 }).key(ffLight, 474, { power: 0 })
    .key(ffLight, 494, { power: 0 }).key(ffLight, 504, { power: 5 });

  // Sürü: Pıt'in arkasında (kamera 5'in baktığı tarafta) dalga hâlinde yanar, sonra göğe yükselir
  const swarm = [];
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2, r = 1.2 + Math.sqrt(rand()) * 11;
    let x = P5.x + 3 + Math.cos(a) * r, y = P5.y - 3 + Math.sin(a) * r * 0.9;
    const z = H(x, y) + 0.25 + rand() * 2.6;
    const d = Math.hypot(x - P5.x, y - P5.y);
    const on = Math.round(522 + d * 2.0 + rand() * 6);
    const o = api.mesh('uvsphere', { name: 'Ateşböceği', params: { radius: 0.03, segments: 8, rings: 4 }, p: [x, y, z], color: '#f4ffd0', emissive: FF, emissiveStrength: 0, smooth: true, castShadow: false });
    glow(o, on - 1, 0); glow(o, on + 6, 7 + rand() * 4);
    const ph = rand() * 30;
    for (let f = on + 20 + Math.round(ph); f < END; f += 34) glow(o, f, 4 + rand() * 3), glow(o, f + 17, 9 + rand() * 3);
    api.key(o, 1, { p: [x, y, z] }).key(o, 600, { p: [x, y, z] }).key(o, END, { p: [x + (rand() - 0.5) * 2, y + (rand() - 0.5) * 2, z + 2.5 + rand() * 3.5], ease: 'in' });
    api.shake(o, { pos: [0.12, 0.12, 0.1], freq: 0.03 + rand() * 0.03, seed: i * 7 + 3 });
    swarm.push({ o, on });
  }
  // Sürünün bir kısmı ortama ışık saçar
  swarm.slice(0, 8).forEach(({ o, on }, i) => {
    const l = api.light('point', { name: 'Sürü Işığı', parent: o, power: 0, color: '#c8ff60', shadow: false });
    api.key(l, on - 1, { power: 0 }).key(l, on + 8, { power: 7 + (i % 3) * 2 });
  });

  /* ================= Kameralar ================= */
  // 1) Açılış: geniş plan, ağaçların arasından açıklığa yavaş yaklaşma
  const cam1 = api.camera({ name: 'Kamera 1 — Açılış', fov: 34 });
  api.key(cam1, 1, { p: [-12.5, -14.5, 2.2], aim: [0.2, 0, 1.0], ease: 'linear' }).key(cam1, 120, { p: [-9.6, -11.2, 1.9], aim: [0.1, 0, 1.0] });
  api.shake(cam1, { rot: [0.12, 0.08, 0.1], freq: 0.03, seed: 2 });
  // 2) Orta plan: sıkılmış Pıt, ateşböceği gelir
  const cam2 = api.camera({ name: 'Kamera 2 — Pıt', fov: 30, dof: { focus: root, fstop: 2.8 } });
  api.key(cam2, 121, { p: [3.3, -2.9, 1.35], aim: [P0.x, P0.y, P0.z + 0.45], ease: 'linear' }).key(cam2, 220, { p: [2.9, -2.5, 1.32], aim: [P0.x, P0.y, P0.z + 0.5] });
  api.shake(cam2, { rot: [0.15, 0.1, 0.12], freq: 0.035, seed: 3 });
  // 3) Yakın plan: ateşböceği başının etrafında döner (sığ alan derinliği)
  const cam3 = api.camera({ name: 'Kamera 3 — Yakın', fov: 31, dof: { focus: root, fstop: 1.6 } });
  api.key(cam3, 221, { p: [1.75, -1.45, 1.25], aim: [P0.x, P0.y, P0.z + 0.42], ease: 'linear' }).key(cam3, 330, { p: [1.45, -1.75, 1.2], aim: [P0.x, P0.y, P0.z + 0.45] });
  api.shake(cam3, { rot: [0.25, 0.15, 0.2], freq: 0.04, seed: 4 });
  // 4) Takip: zıplamalar boyunca yandan izleme (konum yumuşatılarak)
  const cam4 = api.camera({ name: 'Kamera 4 — Takip', fov: 34, dof: { focus: root, fstop: 4 } });
  const rootAt = f => { let lo = null, hi = null; for (const k of [...P.keys()].sort((a, b) => a - b)) { if (k <= f) lo = k; if (k >= f && hi === null) hi = k; } const A = P.get(lo ?? hi), B = P.get(hi ?? lo); return lo === hi ? A.clone() : A.clone().lerp(B, (f - lo) / (hi - lo)); };
  const smooth = f => { const acc = V(0, 0, 0); let n = 0; for (let k = -14; k <= 14; k += 2) { acc.add(rootAt(Math.max(1, Math.min(END, f + k)))); n++; } return acc.divideScalar(n); };
  const dir = V(P5.x - P0.x, P5.y - P0.y, 0).normalize(), side = V(dir.y, -dir.x, 0);
  for (let f = 331; f <= 470; f += 6) {
    const c = smooth(f);
    const p = c.clone().addScaledVector(side, 3.6).addScaledVector(dir, 2.2); p.z = Math.max(H(p.x, p.y) + 0.6, c.z + 0.5);
    api.key(cam4, f, { p: p.toArray(), aim: c.clone().addScaledVector(dir, 0.4).add(V(0, 0, 0.42)).toArray(), ease: 'auto' });
  }
  api.shake(cam4, { rot: [0.3, 0.2, 0.2], freq: 0.045, seed: 5 });
  // 5) Alçak açı, Pıt'in yüzüne: arkasında ışıklar yanar (seyirci önce görür)
  const cam5 = api.camera({ name: 'Kamera 5 — Işıklar', fov: 30, dof: { focus: root, fstop: 2.4 } });
  const g5 = H(P5.x, P5.y);
  const back = V(Math.cos(fwd * api.DEG), Math.sin(fwd * api.DEG), 0);
  const c5a = P5.clone().addScaledVector(back, 3.1).add(V(0, 0, g5 + 0.45)), c5b = P5.clone().addScaledVector(back, 2.4).add(V(0, 0, g5 + 0.4));
  api.key(cam5, 471, { p: c5a.toArray(), aim: [P5.x, P5.y, g5 + 0.55], ease: 'linear' }).key(cam5, 590, { p: c5b.toArray(), aim: [P5.x, P5.y, g5 + 0.6] });
  api.shake(cam5, { rot: [0.18, 0.12, 0.12], freq: 0.035, seed: 6 });
  // 6) Kapanış: omzunun üstünden ışık denizine, sonra vinçle yükselme
  const cam6 = api.camera({ name: 'Kamera 6 — Kapanış', fov: 38 });
  const c6a = P5.clone().addScaledVector(back, 3.0).add(V(0, 0, g5 + 1.1)), c6b = P5.clone().addScaledVector(back, 7.5).add(V(0, 0, g5 + 6.5));
  api.key(cam6, 591, { p: c6a.toArray(), aim: P5.clone().addScaledVector(back, -6).add(V(0, 0, 1.6)).toArray(), ease: 'inout' });
  api.key(cam6, END, { p: c6b.toArray(), aim: P5.clone().addScaledVector(back, -5).add(V(0, 0, 2.8)).toArray() });
  api.cut(1, cam1).cut(121, cam2).cut(221, cam3).cut(331, cam4).cut(471, cam5).cut(591, cam6);

  /* ================= İkincil hareket: göz takibi ve anten yayı (benzetim) ================= */
  const wp = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(V(0, 0, 0)); };
  const camOf = f => (f < 121 ? cam1 : f < 221 ? cam2 : f < 331 ? cam3 : f < 471 ? cam4 : f < 591 ? cam5 : cam6);
  const lookTarget = f => {
    const local = v => { root.updateWorldMatrix(true, false); return v.applyMatrix4(root.matrixWorld); };
    if (f < 191) return local(V(1.6, 0.25, -0.35));                  // sıkılmış, aşağı bakıyor
    if (f < 470) return wp(ff);                                          // ateşböceğini izliyor
    if (f < 506) return local(V(2.2, 0, 0.35));                          // arıyor
    if (f < 520) return local(V(1.5, 0, -0.55));                         // üzgün
    if (f < 540) return wp(ff);                                          // antendeki ışığa bakar
    if (f < 650) return wp(swarm[(Math.floor(f / 30) * 7) % swarm.length].o);
    if (f < 690) return wp(camOf(f));                                    // seyirciye bakar
    return wp(ff);
  };
  const st = { tx: 0, ty: 0, vx: 0, vy: 0 };
  let prev = null, prev2 = null, look = null;
  const inv = new THREE.Matrix4();
  for (let f = 1; f <= END; f++) {
    api.frame(f);
    const base = wp(antBase);
    // Göz bebekleri: hedefe doğru, hızlı ama yumuşak (sakkad benzeri)
    const tg = lookTarget(f);
    look = look ? look.lerp(tg, 0.45) : tg.clone();
    for (const { eye, pu } of pupils) {
      eye.updateWorldMatrix(true, false);
      const d = look.clone().sub(wp(eye)).transformDirection(inv.copy(eye.matrixWorld).invert());
      if (d.x < 0.35) { d.x = 0.35; d.normalize(); }
      if (f % 2 === 1) api.key(pu, f, { p: d.multiplyScalar(0.062).toArray() });
    }
    // Anten: kök ivmesinin tersine eğilen sönümlü yay (devam eden hareket)
    if (prev && prev2) {
      const acc = base.clone().sub(prev).sub(prev.clone().sub(prev2));
      root.updateWorldMatrix(true, false);
      const q = root.getWorldQuaternion(new THREE.Quaternion()).invert();
      acc.applyQuaternion(q);
      for (let k = 0; k < 4; k++) {
        const dt = 0.25, K = 0.16, Cd = 0.11, G = 9;
        st.vx += (-K * st.tx - Cd * st.vx + G * acc.y) * dt; st.tx += st.vx * dt;
        st.vy += (-K * st.ty - Cd * st.vy - G * acc.x) * dt; st.ty += st.vy * dt;
      }
      st.tx = THREE.MathUtils.clamp(st.tx, -0.9, 0.9); st.ty = THREE.MathUtils.clamp(st.ty, -0.9, 0.9);
    }
    const sway = 0.04 * Math.sin(f * 0.07);
    api.key(antBase, f, { rot: [(st.tx + sway) / api.DEG, st.ty / api.DEG, 0] });
    prev2 = prev; prev = base;
  }

  /* ================= Yazılar ================= */
  api.title({ start: -30, end: 26, card: true, fade: 26 });
  api.title({ start: 26, end: 112, text: 'ATEŞBÖCEĞİ', sub: 'Biçim ile yapılmış kısa bir film', size: 0.11, y: 0.42, fade: 18, color: '#fff4e0' });
  api.title({ start: 682, end: 760, card: true, fade: 30 });
  api.title({ start: 700, end: 760, text: 'SON', sub: 'Biçim • tarayıcıda 3B animasyon', size: 0.09, fade: 14, color: '#fff4e0' });
  api.frame(1);
}

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
