// "Fener" — Biçim ile betikle kurulmuş kısa animasyon filmi (≈25 sn, 1280×720, 24 fps).
// Gece, sakin bir deniz; adadaki deniz feneri dönerken küçük bir tekne iskeleye yanaşıyor,
// fener bekçisinin evinin ışıkları yanıyor.
//
// Uygulamada: Render › Örnek Film: Fener (sonra Ctrl+F12)
// Komut satırında: node tools/render.mjs films/fener.js -o fener.mp4

export default async function fener(api) {
  const { THREE } = api;
  const rand = mulberry32(7);

  api.clear();
  api.scene({ start: 1, end: 600, fps: 24, w: 1280, h: 720, scale: 100, shadows: true, mbps: 10 });
  const SKY = '#0a1324';
  api.world({ color: SKY, strength: 0.55, env: false, fog: 0.0055, fogColor: '#111d33' });

  /* ---------------- Deniz ---------------- */
  const sea = api.mesh('grid', {
    name: 'Deniz', params: { size: 600, xDiv: 150, yDiv: 150 },
    color: '#0b2238', metal: 0.35, rough: 0.22, smooth: true, castShadow: false,
  });
  api.edit(sea, pm => {
    for (const v of pm.verts) v.z = waves(v.x, v.y);
  });
  // Dalga deseni yavaşça kayar
  api.key(sea, 1, { p: [0, 0, 0], ease: 'linear' }).key(sea, 600, { p: [14, 7, 0] });

  /* ---------------- Ada ---------------- */
  const island = api.mesh('icosphere', {
    name: 'Ada', params: { radius: 1, subdivisions: 3 }, p: [0, 0, -0.6], s: [9, 8, 2.2],
    color: '#3a3833', rough: 0.95,
  });
  api.edit(island, pm => {
    for (const v of pm.verts) {
      const n = 1 + 0.16 * noise3(v.x * 2.3, v.y * 2.3, v.z * 2.3) + 0.07 * noise3(v.x * 6, v.y * 6, v.z * 6);
      v.multiplyScalar(n);
    }
  });
  const grass = api.mesh('icosphere', {
    name: 'Çimen', params: { radius: 1, subdivisions: 3 }, p: [0.6, 0.4, 0.15], s: [6.2, 5.4, 1.35],
    color: '#2c4128', rough: 1,
  });
  api.edit(grass, pm => { for (const v of pm.verts) v.multiplyScalar(1 + 0.08 * noise3(v.x * 3 + 9, v.y * 3, v.z * 3)); });
  // Kıyı kayaları
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2, r = 8.2 + rand() * 2.2, sc = 0.5 + rand() * 1.1;
    api.mesh('icosphere', {
      name: 'Kaya', params: { radius: 1, subdivisions: 1 },
      p: [Math.cos(a) * r, Math.sin(a) * r * 0.9, -0.15], s: [sc * 1.3, sc, sc * 0.7], rot: [0, 0, rand() * 360],
      color: '#2f2e2b', rough: 0.9,
    });
  }

  /* ---------------- Deniz feneri ---------------- */
  const baseZ = 1.3, seg = 1.2, N = 6;
  for (let i = 0; i < N; i++) {
    const r0 = 1.25 - i * 0.07;
    const part = api.mesh('cylinder', {
      name: 'Kule', params: { radius: r0, depth: seg, vertices: 40 }, p: [0, 0, baseZ + seg * (i + 0.5)],
      color: i % 2 ? '#b02e28' : '#e9e4d8', rough: 0.55, smooth: true,
    });
    // Hafif koniklik: üst halkayı daralt
    api.edit(part, pm => { for (const v of pm.verts) if (v.z > 0) { v.x *= 0.94; v.y *= 0.94; } });
  }
  const topZ = baseZ + seg * N; // 8.5
  api.mesh('cylinder', { name: 'Balkon', params: { radius: 1.3, depth: 0.16, vertices: 40 }, p: [0, 0, topZ + 0.08], color: '#24262a', metal: 0.6, rough: 0.4 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    api.mesh('cylinder', { name: 'Korkuluk', params: { radius: 0.025, depth: 0.55, vertices: 6 }, p: [Math.cos(a) * 1.22, Math.sin(a) * 1.22, topZ + 0.43], color: '#24262a', metal: 0.6, rough: 0.4 });
  }
  api.mesh('torus', { name: 'Korkuluk Halkası', params: { major: 1.22, minor: 0.03, majorSeg: 48, minorSeg: 6 }, p: [0, 0, topZ + 0.7], color: '#24262a', metal: 0.6, rough: 0.4 });
  const lanternZ = topZ + 0.75;
  api.mesh('cylinder', {
    name: 'Fener Camı', params: { radius: 0.72, depth: 1.1, vertices: 12 }, p: [0, 0, lanternZ],
    color: '#ffe2a0', emissive: '#ffc061', emissiveStrength: 1.6, rough: 0.1, opacity: 0.55, castShadow: false,
  });
  api.mesh('cone', { name: 'Çatı', params: { radius: 0.98, depth: 0.85, vertices: 40 }, p: [0, 0, lanternZ + 0.98], color: '#4d1b18', rough: 0.5, smooth: true });
  api.mesh('uvsphere', { name: 'Tepe', params: { radius: 0.13, segments: 16, rings: 8 }, p: [0, 0, lanternZ + 1.48], color: '#24262a', metal: 0.8, rough: 0.3, smooth: true });
  // Kapı ve küçük pencereler
  api.mesh('cube', { name: 'Kule Kapısı', p: [0, -1.2, baseZ + 0.55], s: [0.32, 0.08, 0.55], color: '#3b2516', rough: 0.8 });
  api.light('point', { name: 'Fener Işığı', p: [0, 0, lanternZ], power: 220, color: '#ffb25a', shadow: false });

  // Dönen ışık: göbek + iki ışık huzmesi (çocuk nesneler)
  const hub = api.mesh('uvsphere', {
    name: 'Fener Lambası', params: { radius: 0.3, segments: 20, rings: 10 }, p: [0, 0, lanternZ],
    color: '#fff6d8', emissive: '#fff1c2', emissiveStrength: 6, smooth: true, castShadow: false,
  });
  for (const dir of [1, -1]) {
    // Huzme, uzaklaştıkça sönen halkalardan oluşur
    const cuts = [0.25, 3, 6, 10, 14, 19, 25, 32, 44];
    for (let i = 0; i < cuts.length - 1; i++) {
      const x0 = cuts[i], x1 = cuts[i + 1], str = 0.22 * Math.exp(-((x0 + x1) / 2) / 13);
      const r = x => 0.18 + (x / 44) * 2.6;
      api.meshFrom(beamMesh(x0, x1, r(x0), r(x1), 4, 28), {
        name: 'Işık Huzmesi', parent: hub, p: [0, 0, 0], rot: [0, 0, dir > 0 ? 0 : 180],
        color: '#000000', emissive: '#ffcf7a', emissiveStrength: str, opacity: 0.5, blend: 'add', rough: 1, smooth: true, castShadow: false,
      });
    }
    api.light('spot', {
      name: 'Huzme Işığı', parent: hub, p: [0, 0, 0], rot: [0, dir > 0 ? -86 : 86, 0],
      power: 90000, angle: 5, blend: 0.3, color: '#ffe8b8', shadow: false,
    });
  }
  // 600 karede ~6 tur
  api.spin(hub, 'z', 1, 600, 360 * 6.2, [0, 0, -30]);

  /* ---------------- Bekçi evi ---------------- */
  const house = { x: 3.4, y: -2.6, z: 1.35 };
  api.mesh('cube', { name: 'Ev', p: [house.x, house.y, house.z + 0.8], s: [1.5, 1.1, 0.8], color: '#d8d0bf', rough: 0.85 });
  api.meshFrom(
    [[-1.7, -1.3, 0], [1.7, -1.3, 0], [1.7, 1.3, 0], [-1.7, 1.3, 0], [-1.7, 0, 1.1], [1.7, 0, 1.1]],
    [[0, 1, 5, 4], [2, 3, 4, 5], [0, 4, 3], [1, 2, 5], [3, 2, 1, 0]],
    { name: 'Ev Çatısı', p: [house.x, house.y, house.z + 1.6], color: '#5b2320', rough: 0.7 });
  api.mesh('cube', { name: 'Baca', p: [house.x + 0.9, house.y + 0.4, house.z + 2.45], s: [0.18, 0.18, 0.45], color: '#6a5f55', rough: 0.9 });
  api.mesh('cube', { name: 'Ev Kapısı', p: [house.x - 0.6, house.y - 1.11, house.z + 0.55], s: [0.3, 0.02, 0.55], color: '#3b2516', rough: 0.8 });
  const windows = [];
  for (const wx of [0.25, 0.95]) {
    windows.push(api.mesh('cube', {
      name: 'Pencere', p: [house.x + wx, house.y - 1.115, house.z + 0.95], s: [0.24, 0.02, 0.26],
      color: '#1a1d22', emissive: '#000000', emissiveStrength: 0, rough: 0.2, castShadow: false,
    }));
  }
  const houseLight = api.light('point', { name: 'Ev Işığı', p: [house.x + 0.6, house.y - 1.5, house.z + 1.0], power: 0, color: '#ffae4a', shadow: false });
  const ON = 412;
  for (const w of windows) api.key(w, ON - 1, { color: '#1a1d22', emissive: '#000000', emissiveStrength: 0 }).key(w, ON, { color: '#ffcf80', emissive: '#ffb04a', emissiveStrength: 3.2 });
  api.key(houseLight, ON - 1, { power: 0 }).key(houseLight, ON, { power: 160 }).key(houseLight, ON + 4, { power: 120 }).key(houseLight, ON + 7, { power: 150 });

  /* ---------------- İskele ---------------- */
  api.mesh('cube', { name: 'İskele', p: [-3, -10.8, 0.62], s: [0.8, 3.6, 0.07], color: '#5a3f2a', rough: 0.9 });
  for (let i = 0; i < 5; i++) {
    for (const sx of [-0.75, 0.75]) {
      api.mesh('cylinder', { name: 'İskele Direği', params: { radius: 0.09, depth: 1.8, vertices: 10 }, p: [-3 + sx, -7.6 - i * 1.6, 0.0], color: '#3e2b1d', rough: 0.9 });
    }
  }

  /* ---------------- Tekne ---------------- */
  const boat = api.meshFrom(hullMesh(), { name: 'Tekne', color: '#6b4024', rough: 0.75 });
  api.mesh('cube', { name: 'Güverte', parent: boat, p: [-0.1, 0, 0.3], s: [1.5, 0.55, 0.03], color: '#8a6a48', rough: 0.85 });
  api.mesh('cylinder', { name: 'Direk', parent: boat, params: { radius: 0.05, depth: 3, vertices: 8 }, p: [0.3, 0, 1.8], color: '#4a3020', rough: 0.8 });
  api.meshFrom([[0.36, 0, 0.6], [0.36, 0, 3.15], [-1.5, 0, 0.7]], [[0, 1, 2]],
    { name: 'Yelken', parent: boat, color: '#e7dcc2', rough: 0.9 });
  // Kayıkçı
  api.mesh('cylinder', { name: 'Kayıkçı', parent: boat, params: { radius: 0.17, depth: 0.6, vertices: 12 }, p: [-0.9, 0, 0.6], color: '#2b4a6b', rough: 0.9, smooth: true });
  api.mesh('uvsphere', { name: 'Kayıkçı Başı', parent: boat, params: { radius: 0.14, segments: 14, rings: 8 }, p: [-0.9, 0, 1.03], color: '#d9a27a', rough: 0.7, smooth: true });
  api.mesh('cone', { name: 'Şapka', parent: boat, params: { radius: 0.2, depth: 0.16, vertices: 14 }, p: [-0.9, 0, 1.2], color: '#3a2a1a', rough: 0.9 });
  api.mesh('cylinder', { name: 'Fener Direği', parent: boat, params: { radius: 0.025, depth: 0.7, vertices: 6 }, p: [-1.55, 0, 0.75], color: '#2a2a2a' });
  api.mesh('uvsphere', { name: 'Tekne Feneri', parent: boat, params: { radius: 0.1, segments: 12, rings: 6 }, p: [-1.55, 0, 1.15], color: '#ffd9a0', emissive: '#ff9c3a', emissiveStrength: 6, smooth: true, castShadow: false });
  api.light('point', { name: 'Tekne Işığı', parent: boat, p: [-1.55, 0, 1.15], power: 70, color: '#ffa04a', shadow: false });

  // Rota: kuadratik Bézier, sona doğru yavaşlar; iskeleye yanaşınca durur
  const P0 = [-38, -48], P1 = [-5, -45], P2 = [-4.7, -12.6];
  const DOCK = 560;
  const boatAt = f => {
    const t = Math.min(1, Math.max(0, (f - 1) / (DOCK - 1)));
    const u = 1 - (1 - t) ** 2.2;
    const b = (i, d) => d === 0
      ? (1 - u) ** 2 * P0[i] + 2 * u * (1 - u) * P1[i] + u * u * P2[i]
      : 2 * (1 - u) * (P1[i] - P0[i]) + 2 * u * (P2[i] - P1[i]);
    const calm = f > DOCK ? 0.4 : 1;
    return {
      x: b(0, 0), y: b(1, 0), z: 0.02 + 0.14 * calm * Math.sin(f * 2 * Math.PI / 46) + waves(b(0, 0), b(1, 0)) * 0.5,
      yaw: Math.atan2(b(1, 1), b(0, 1)) / api.DEG,
      roll: 4.5 * calm * Math.sin(f * 2 * Math.PI / 52), pitch: 2.2 * calm * Math.sin(f * 2 * Math.PI / 37 + 1),
    };
  };
  let prevYaw = null;
  for (let f = 1; f <= 600; f += 8) {
    const b = boatAt(f);
    let yaw = b.yaw; if (prevYaw !== null) while (yaw - prevYaw > 180) yaw -= 360; prevYaw = yaw;
    api.key(boat, f, { p: [b.x, b.y, b.z], rot: [b.roll, b.pitch, yaw] });
  }

  /* ---------------- Gökyüzü ---------------- */
  const moonPos = new THREE.Vector3(30, 110, 42);
  api.mesh('uvsphere', { name: 'Ay', params: { radius: 6, segments: 32, rings: 16 }, p: moonPos.toArray(), color: '#f6f1dc', emissive: '#f3ecd2', emissiveStrength: 3.5, smooth: true, castShadow: false });
  const moonDir = moonPos.clone().normalize();
  api.light('sun', { name: 'Ay Işığı', p: moonDir.clone().multiplyScalar(30).toArray(), target: [0, 0, 0], power: 0.9, color: '#9db4ff', shadow: true });
  api.light('sun', { name: 'Dolgu', p: [-30, -20, 25], target: [0, 0, 0], power: 0.4, color: '#5a6f9a', shadow: false });
  // Yıldızlar: tek bir mesh içinde yüzlerce küçük sekizyüzlü
  const sv = [], sf = [];
  for (let i = 0; i < 420; i++) {
    const az = rand() * Math.PI * 2, el = (6 + rand() * 70) * Math.PI / 180, R = 135;
    const c = [Math.cos(el) * Math.cos(az) * R, Math.cos(el) * Math.sin(az) * R, Math.sin(el) * R];
    const s = 0.12 + rand() ** 3 * 0.35, b = sv.length;
    for (const d of [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]]) sv.push([c[0] + d[0], c[1] + d[1], c[2] + d[2]]);
    for (const [x, y, z] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) sf.push([b + x, b + y, b + z]);
  }
  api.meshFrom(sv, sf, { name: 'Yıldızlar', color: '#ffffff', emissive: '#dfe8ff', emissiveStrength: 5, castShadow: false });
  // Bulutlar
  for (let i = 0; i < 6; i++) {
    const c = api.mesh('icosphere', {
      name: 'Bulut', params: { radius: 1, subdivisions: 2 }, p: [-80 + i * 32, 70 + (i % 2) * 25, 34 + (i % 3) * 6],
      s: [14 + i % 3 * 4, 5, 2.2], color: '#1b2538', emissive: '#1d2a44', emissiveStrength: 0.6, rough: 1, smooth: true, castShadow: false,
    });
    api.key(c, 1, { p: [c.position.x, c.position.y, c.position.z], ease: 'linear' }).key(c, 600, { p: [c.position.x + 18, c.position.y, c.position.z] });
  }

  /* ---------------- Kameralar ve kurgu ---------------- */
  // 1) Açılış: denizin üstünden adaya doğru, önde tekne
  const cam1 = api.camera({ name: 'Kamera 1 — Açılış', fov: 34 });
  api.key(cam1, 1, { p: [-64, -60, 2.8], aim: [-6, -6, 5], ease: 'linear' });
  api.key(cam1, 130, { p: [-50, -52, 3.4], aim: [-2, -2, 6] });
  // 2) Fenerin etrafında alçak açıyla dönüş
  const cam2 = api.camera({ name: 'Kamera 2 — Fener', fov: 42 });
  for (let i = 0; i <= 12; i++) {
    const f = 131 + i * 10, a = (-75 + i * 8) * api.DEG, r = 12.5 - i * 0.15;
    api.key(cam2, f, { p: [Math.cos(a) * r, Math.sin(a) * r, 3.6 + i * 0.22], aim: [0, 0, 7.4 + i * 0.08], ease: i === 0 ? 'out' : 'linear' });
  }
  // 3) Tekneyi takip
  const cam3 = api.camera({ name: 'Kamera 3 — Tekne', fov: 38 });
  for (let f = 251; f <= 390; f += 10) {
    const b = boatAt(f), yaw = b.yaw * api.DEG;
    const off = [-6.5, -5.5, 2.4]; // teknenin arka-sağ çaprazı
    const ox = Math.cos(yaw) * off[0] - Math.sin(yaw) * off[1], oy = Math.sin(yaw) * off[0] + Math.cos(yaw) * off[1];
    api.key(cam3, f, { p: [b.x + ox, b.y + oy, off[2]], aim: [b.x + Math.cos(yaw) * 2, b.y + Math.sin(yaw) * 2, 1.2], ease: 'linear' });
  }
  // 4) Bekçi evi, ışıklar yanıyor
  const cam4 = api.camera({ name: 'Kamera 4 — Ev', fov: 36 });
  api.key(cam4, 381, { p: [6.8, -14.5, 2.4], aim: [house.x - 0.2, house.y, house.z + 1.2], ease: 'linear' });
  api.key(cam4, 470, { p: [5.4, -11.2, 2.2], aim: [house.x - 0.3, house.y, house.z + 1.6] });
  // 5) Kapanış: vinç çekimi, tekne iskelede
  const cam5 = api.camera({ name: 'Kamera 5 — Kapanış', fov: 40 });
  api.key(cam5, 471, { p: [-17, -30, 3.2], aim: [-4, -12, 1.2], ease: 'inout' });
  api.key(cam5, 600, { p: [-24, -40, 17], aim: [-1, -2, 5] });

  api.cut(1, cam1).cut(131, cam2).cut(251, cam3).cut(381, cam4).cut(471, cam5);

  /* ---------------- Yazılar ---------------- */
  api.title({ start: -30, end: 20, card: true, fade: 20 });                      // karanlıktan açılış
  api.title({ start: 18, end: 118, text: 'FENER', sub: 'Biçim ile yapılmış kısa bir animasyon', size: 0.13, y: 0.4, fade: 18 });
  api.title({ start: 548, end: 640, card: true, fade: 22 });                     // karartma
  api.title({ start: 566, end: 640, text: 'SON', sub: 'Biçim • tarayıcıda 3B', size: 0.1, fade: 14 });
}

/* ---------------- Yardımcılar ---------------- */
function waves(x, y) {
  return 0.22 * Math.sin(x * 0.21 + y * 0.07) + 0.15 * Math.sin(y * 0.29 - x * 0.11 + 1.3) +
    0.07 * Math.sin(x * 0.63 + y * 0.52 + 2.1) + 0.05 * Math.sin(-x * 0.47 + y * 0.81);
}
function noise3(x, y, z) {
  return (Math.sin(x * 1.7 + Math.sin(y * 2.3)) + Math.sin(y * 1.9 + Math.sin(z * 2.9 + x)) + Math.sin(z * 2.1 + Math.sin(x * 1.3 - y))) / 3;
}
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// +X yönünde uzanan, hafifçe aşağı eğik, uçları açık ışık konisi parçası (x0→x1)
function beamMesh(x0, x1, r0, r1, tiltDeg, segs) {
  const verts = [], faces = [], tilt = tiltDeg * Math.PI / 180;
  for (const [x, r] of [[x0, r0], [x1, r1]]) {
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, y = Math.cos(a) * r, z = Math.sin(a) * r;
      verts.push([x * Math.cos(tilt) + z * Math.sin(tilt), y, -x * Math.sin(tilt) + z * Math.cos(tilt)]);
    }
  }
  for (let i = 0; i < segs; i++) { const j = (i + 1) % segs; faces.push([i, j, segs + j, segs + i]); }
  return { verts, faces };
}
// Basit tekne gövdesi: X ekseni boyunca kesitler
function hullMesh() {
  const xs = [-1.85, -1.3, -0.2, 0.9, 1.7, 2.15];
  const tw = [0.55, 0.7, 0.76, 0.62, 0.32, 0.03];
  const bw = [0.25, 0.33, 0.36, 0.26, 0.09, 0.01];
  const zt = [0.55, 0.5, 0.48, 0.52, 0.62, 0.75], zb = [-0.18, -0.25, -0.28, -0.25, -0.12, 0.1];
  const verts = [], faces = [];
  xs.forEach((x, i) => { verts.push([x, -tw[i], zt[i]], [x, -bw[i], zb[i]], [x, bw[i], zb[i]], [x, tw[i], zt[i]]); });
  for (let i = 0; i < xs.length - 1; i++) {
    const a = i * 4, b = a + 4;
    faces.push([a, b, b + 1, a + 1], [a + 1, b + 1, b + 2, a + 2], [a + 2, b + 2, b + 3, a + 3]);
  }
  faces.push([3, 2, 1, 0]);
  const e = (xs.length - 1) * 4; faces.push([e, e + 1, e + 2, e + 3]);
  return { verts, faces };
}
