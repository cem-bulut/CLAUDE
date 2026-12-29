// Yarışma 07 — "Pergel": yaylı paralel kollu mimar lambası.
// Paralelkenar bağlantılı iki kol, görünür dengeleme yayları, pirinç kelebek somunlar, emaye çan başlık.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // eslint-disable-line no-unused-vars

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const XA = V3(1, 0, 0), YA = V3(0, 1, 0), ZA = V3(0, 0, 1);

  // Kol düzlemi: x = 0 düzlemi; (u, v) = (y, z). Lambanın kapladığı alanı ortalamak için u kaydırması.
  const U0 = 0.06;
  const P = (u, v, x = 0) => V3(x, u + U0, v);

  // ---------- malzemeler ----------
  const M = {
    enamel: { color: '#1f3442', metal: 0.25, rough: 0.32, clearcoat: 0.8, clearcoatRough: 0.12, surf: { type: 'paint', scale: 1 } },
    enamelIn: { color: '#f2efe8', metal: 0, rough: 0.55, emissive: '#ffd9a0', emissiveStrength: 0.5 },
    steel: { color: '#aab1b9', metal: 0.7, rough: 0.24, clearcoat: 0.5, clearcoatRough: 0.1 },
    spring: { color: '#b9bfc6', metal: 0.7, rough: 0.18, clearcoat: 0.4, clearcoatRough: 0.08 },
    brushed: { color: '#8e959c', metal: 0.55, rough: 0.34, clearcoat: 0.3, clearcoatRough: 0.2 },
    brass: { color: '#c79a48', metal: 0.7, rough: 0.24, clearcoat: 0.5, clearcoatRough: 0.1 },
    black: { color: '#17191c', metal: 0.2, rough: 0.5, specular: 0.4 },
    rubber: { color: '#121212', rough: 0.85, specular: 0.3 },
    cable: { color: '#1c1c1e', rough: 0.75, sheen: 0.6, sheenColor: '#5a5a5a', sheenRough: 0.5, specular: 0.3, surf: { type: 'fabric', scale: 1 } },
    ceramic: { color: '#ece7dc', metal: 0, rough: 0.3, clearcoat: 0.6, clearcoatRough: 0.1 },
    bulb: { color: '#fff3dc', emissive: '#ffcf85', emissiveStrength: 2.2, rough: 0.2, specular: 0.5 },
  };
  let nid = 0;
  const ALL = [];
  const PIV = api.empty({ name: 'Lamba kökü', rot: [0, 0, -20] });
  const add = (geo, mat, name, o = {}) => { const ob = api.raw(geo, { name: name || `parça ${nid++}`, parent: PIV, castShadow: o.cast ?? true, ...M[mat], ...(o.mat || {}) }); ALL.push(ob); return ob; };

  // ---------- geometri yardımcıları ----------
  // y ekseni boyunca yerel geometriyi axis yönüne çevirip pos'a taşı
  const orientY = (geo, axis, pos) => {
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(YA, axis.clone().normalize()));
    geo.translate(pos.x, pos.y, pos.z);
    return geo;
  };
  // yuvarlatılmış silindir profili (lathe): yarıçap r, boy h, pah f; y=0..h
  const rcProf = (r, h, f, n = 4, r2 = r) => {
    const pts = [V2(0, 0)];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push(V2(r - f + Math.cos(a) * f, f + Math.sin(a) * f)); }
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push(V2(r2 - f + Math.cos(a) * f, h - f + Math.sin(a) * f)); }
    pts.push(V2(0, h));
    return pts;
  };
  const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts, seg);
  // eksen boyunca ortalanmış yuvarlatılmış silindir
  const rcyl = (r, h, axis, center, mat, name, o = {}) => {
    const g = lathe(rcProf(r, h, o.f ?? Math.min(r, h) * 0.25, 4, o.r2 ?? r), o.seg || 40);
    g.translate(0, -h / 2, 0);
    return add(orientY(g, axis, center), mat, name, o);
  };
  // iki nokta arasında uçları yuvarlak çubuk
  const rod = (a, b, r, mat, name, o = {}) => {
    const d = b.clone().sub(a), L = d.length();
    const g = lathe(rcProf(r, L, r * 0.45, 3), o.seg || 24);
    return add(orientY(g, d, a), mat, name, o);
  };
  // dışbükey örtü (monoton zincir)
  const hull = (pts) => {
    pts = pts.slice().sort((p, q) => p.x - q.x || p.y - q.y);
    const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  // kol düzleminde, verilen (u,v) merkezlerinin r yarıçaplı dairelerinin örtüsü olan, x kalınlıklı plaka
  const plate = (centers, r, x, t, mat, name, holes = []) => {
    const pts = [];
    for (const [u, v, rr] of centers) for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, R = rr ?? r; pts.push(V2(u + Math.cos(a) * R, v + Math.sin(a) * R)); }
    const h = hull(pts), s = new THREE.Shape();
    h.forEach((p, i) => i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y));
    for (const [u, v, hr] of holes) { const hp = new THREE.Path(); for (let i = 24; i >= 0; i--) { const a = i / 24 * Math.PI * 2; i === 24 ? hp.moveTo(u + hr, v) : hp.lineTo(u + Math.cos(a) * hr, v + Math.sin(a) * hr); } s.holes.push(hp); }
    const bv = Math.min(0.0009, t * 0.25);
    const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 8 });
    g.translate(0, 0, -(t - 2 * bv) / 2);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(YA, ZA, XA));
    g.translate(x, U0, 0);
    return add(g, mat, name);
  };
  // yuvarlatılmış dikdörtgen kutu (z ekseninde kalınlık), pah b
  const rbox = (w, d, h, rc, b, c, mat, name, o = {}) => {
    const s = new THREE.Shape(), x0 = -w / 2 + b, y0 = -d / 2 + b, x1 = w / 2 - b, y1 = d / 2 - b, r = rc - b;
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0); s.lineTo(x1, y1 - r);
    s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2); s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: o.bs || 4, curveSegments: 12 });
    g.translate(c.x, c.y, c.z + b);
    return add(g, mat, name, o);
  };

  // kelebek somun: eksen +x (ya da -x) yönünde, pos yüzeye oturduğu nokta
  const wingNut = (pos, dir = 1, tilt = 20, name = 'Kelebek somun') => {
    const ax = V3(dir, 0, 0);
    // gövde (konik göbek)
    const prof = [V2(0, 0), V2(0.0072, 0), V2(0.0074, 0.0008), V2(0.0062, 0.0085), V2(0.0055, 0.0098), V2(0, 0.0098)];
    add(orientY(lathe(prof, 32), ax, pos), 'brass', name + ' göbek');
    // kanatlar (eksen düzleminde iki yuvarlak kulak)
    const s = new THREE.Shape();
    s.moveTo(-0.0055, 0.0005); s.lineTo(0.0055, 0.0005);
    s.bezierCurveTo(0.0095, 0.0012, 0.0150, 0.0040, 0.0168, 0.0105);
    s.bezierCurveTo(0.0176, 0.0150, 0.0150, 0.0172, 0.0122, 0.0158);
    s.bezierCurveTo(0.0095, 0.0142, 0.0072, 0.0112, 0.0052, 0.0092);
    s.lineTo(-0.0052, 0.0092);
    s.bezierCurveTo(-0.0072, 0.0112, -0.0095, 0.0142, -0.0122, 0.0158);
    s.bezierCurveTo(-0.0150, 0.0172, -0.0176, 0.0150, -0.0168, 0.0105);
    s.bezierCurveTo(-0.0150, 0.0040, -0.0095, 0.0012, -0.0055, 0.0005);
    const th = 0.0026, bv = 0.0007;
    const g = new THREE.ExtrudeGeometry(s, { depth: th - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 16 });
    g.translate(0, 0, -(th - 2 * bv) / 2);
    const tr = tilt * Math.PI / 180;
    const sd = V3(0, Math.cos(tr), Math.sin(tr));          // kanat açıklık yönü (yz düzleminde)
    const zd = sd.clone().cross(ax).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeBasis(sd, ax, zd));
    g.translate(pos.x, pos.y, pos.z);
    add(g, 'brass', name + ' kanat');
    // cıvata ucu (dişli görünüm için halkalar)
    const tp = [];
    for (let i = 0; i <= 10; i++) tp.push(V2(0.0029 - (i % 2) * 0.00035, 0.009 + i * 0.0005));
    tp.unshift(V2(0, 0.009)); tp.push(V2(0.0025, 0.0145), V2(0, 0.0148));
    add(orientY(lathe(tp, 20), ax, pos), 'steel', name + ' cıvata');
  };
  // kapak somunu (diğer taraf): altıgen + kubbe
  const capNut = (pos, dir = -1, name = 'Kapak somunu') => {
    const ax = V3(dir, 0, 0);
    const hex = new THREE.CylinderGeometry(0.0062, 0.0062, 0.0045, 6, 1);
    hex.translate(0, 0.00225, 0);
    add(orientY(hex, ax, pos), 'steel', name + ' altıgen', { mat: { rough: 0.3 } });
    const dome = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; dome.push(V2(Math.cos(a) * 0.0052, 0.0045 + Math.sin(a) * 0.0042)); }
    dome.unshift(V2(0, 0.0045));
    add(orientY(lathe(dome, 28), ax, pos), 'steel', name + ' kubbe');
  };
  // pul (rondela)
  const washer = (pos, dir, r = 0.0085, name = 'Pul') => {
    const g = lathe([V2(0.003, 0), V2(r - 0.0004, 0), V2(r, 0.0004), V2(r, 0.0008), V2(r - 0.0004, 0.0012), V2(0.003, 0.0012)], 36);
    add(orientY(g, V3(dir, 0, 0), pos), 'steel', name);
  };
  // eklem: x boyunca pim + iki uçta pul/somun
  const joint = (u, v, half, o = {}) => {
    const c = P(u, v);
    rcyl(o.pinR || 0.0032, half * 2, XA, c, 'steel', o.name + ' pimi', { f: 0.0006, seg: 20 });
    washer(P(u, v, half), 1, o.wr || 0.0085, o.name + ' pulu+');
    washer(P(u, v, -half), -1, o.wr || 0.0085, o.name + ' pulu-');
    if (o.wing !== false) wingNut(P(u, v, half + 0.0012), 1, o.tilt ?? 25, o.name + ' kelebek');
    else capNut(P(u, v, half + 0.0012), 1, o.name + ' somunu+');
    capNut(P(u, v, -half - 0.0012), -1, o.name + ' somunu-');
  };
  // kol düzleminde göbek (burç): x ekseninde kısa silindir
  const boss = (u, v, x, r, w, mat = 'brushed', name = 'Burç') => rcyl(r, w, XA, P(u, v, x), mat, name, { f: 0.0008, seg: 32 });

  // çekme yayı: a ve b pim noktaları (dünya), kancalı uçlar
  const spring = (a, b, name, o = {}) => {
    const R = o.R || 0.0055, wr = o.wr || 0.00085, hook = o.hook || 0.010;
    const d = b.clone().sub(a), L = d.length(); d.normalize();
    const e1 = XA.clone().cross(d).normalize();          // kol düzleminde dik
    const e2 = d.clone().cross(e1).normalize();          // ≈ x
    const pts = [];
    // kanca: pimi saran halka (d–e1 düzleminde), sonra eksene iniş
    const loop = (c, sgn) => {
      const out = [];
      for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 1.6 - Math.PI * 0.3; out.push(c.clone().addScaledVector(d, sgn * Math.sin(t) * 0.0042).addScaledVector(e1, Math.cos(t) * 0.0042)); }
      return sgn > 0 ? out : out.reverse();
    };
    pts.push(...loop(a, -1).reverse());
    const c0 = a.clone().addScaledVector(d, hook), c1 = b.clone().addScaledVector(d, -hook);
    const coilL = L - 2 * hook, N = Math.max(6, Math.floor(coilL / (wr * 2.15)));
    pts.push(a.clone().addScaledVector(d, hook * 0.55).addScaledVector(e1, R * 0.4));
    const steps = N * 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, ang = t * N * Math.PI * 2;
      pts.push(c0.clone().lerp(c1, t).addScaledVector(e1, Math.cos(ang) * R).addScaledVector(e2, Math.sin(ang) * R));
    }
    pts.push(b.clone().addScaledVector(d, -hook * 0.55).addScaledVector(e1, R * 0.4));
    pts.push(...loop(b, 1).reverse());
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const g = new THREE.TubeGeometry(curve, pts.length * 2, wr, 7, false);
    add(g, 'spring', name);
  };

  // ---------- yerleşim (u, v) ----------
  const th1 = 11 * Math.PI / 180, d1 = [Math.sin(th1), Math.cos(th1)], L1 = 0.31;
  const S = [0.03, 0.092];
  const E = [S[0] + L1 * d1[0], S[1] + L1 * d1[1]];
  const n0 = [-0.026, 0];                                   // alt paralel bağlantı kaydırması
  const ph = 6 * Math.PI / 180, d2 = [-Math.cos(ph), Math.sin(ph)], L2 = 0.26;
  const W = [E[0] + L2 * d2[0], E[1] + L2 * d2[1]];
  const m0 = [0, 0.024];                                    // üst paralel bağlantı kaydırması
  const T = [E[0] - 0.045 * d2[0], E[1] - 0.045 * d2[1]];   // dirsek kuyruğu (üst yay)
  const along1 = t => [S[0] + t * L1 * d1[0], S[1] + t * L1 * d1[1]];
  const Pa = along1(0.36), Qa = along1(0.55);
  const A = [-0.034, 0.064];                                // alt yay çapası (taban çatalı önü)
  const al = 18 * Math.PI / 180, a2 = [-Math.sin(al), -Math.cos(al)];   // başlık ekseni
  const H = [W[0] - 0.03, W[1] - 0.012];
  const K = [H[0] + 0.015 * a2[0], H[1] + 0.015 * a2[1]];
  const ax3 = V3(0, a2[0], a2[1]);
  const Kw = P(K[0], K[1]);
  const at = (t, x = 0) => Kw.clone().addScaledVector(ax3, t).add(V3(x, 0, 0));

  // ---------- taban ----------
  const BC = [0.03, 0];
  const bw = 0.205, bd = 0.185;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = P(BC[0] + sy * (bd / 2 - 0.022), 0.0015, sx * (bw / 2 - 0.022));
    rcyl(0.009, 0.003, ZA, c, 'rubber', 'Lastik ayak', { f: 0.001, seg: 24 });
  }
  rbox(bw, bd, 0.026, 0.03, 0.005, P(BC[0], 0.003), 'enamel', 'Taban dökümü');
  // üst plaka: fırçalanmış çelik, dört havşa vida
  rbox(bw - 0.03, bd - 0.03, 0.0035, 0.018, 0.0008, P(BC[0], 0.0285), 'brushed', 'Taban plakası', { bs: 2 });
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = P(BC[0] + sy * (bd / 2 - 0.028), 0.032, sx * (bw / 2 - 0.028));
    const g = lathe([V2(0, 0), V2(0.0042, 0), V2(0.0042, 0.0004), V2(0.0036, 0.0011), V2(0, 0.0013)], 24);
    add(orientY(g, ZA, c), 'steel', 'Havşa vida');
    const sl = new THREE.BoxGeometry(0.0062, 0.0008, 0.0006); sl.rotateZ(sx * sy * 0.6); sl.translate(c.x, c.y, c.z + 0.0012);
    add(sl, 'black', 'Vida yuvası', { cast: false });
  }
  // kulenin çevresinde açı ölçeği: her 10°'de çizgi, 30°'de uzun çizgi (mühendislik kadranı)
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * Math.PI * 2, long = k % 3 === 0, r0 = 0.0395, len = long ? 0.009 : 0.005;
    const g = new THREE.BoxGeometry(len, long ? 0.0011 : 0.0007, 0.0003);
    g.translate(r0 + len / 2, 0, 0); g.rotateZ(a);
    const c = P(S[0], 0.03225); g.translate(c.x, c.y, c.z);
    add(g, 'black', 'Ölçek çizgisi', { cast: false });
  }
  // döner kule: pirinç bilezikli yuvarlak göbek
  const tc = P(S[0], 0.0318);
  add(orientY(lathe(rcProf(0.036, 0.006, 0.0015), 48), ZA, tc), 'brushed', 'Kule flanşı');
  add(orientY(lathe(rcProf(0.030, 0.012, 0.002), 48), ZA, tc.clone().add(V3(0, 0, 0.006))), 'enamel', 'Kule gövdesi');
  // tırtıllı pirinç bilezik
  {
    const pts = []; const z0 = 0.0175;
    const N = 72, g = new THREE.BufferGeometry();
    // tırtıl: yarıçapı açıya göre dalgalanan silindir
    const pos = [], idx = [], rows = 6;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, h = j / rows * 0.006, edge = Math.sin(j / rows * Math.PI);
      const r = 0.0315 + 0.0006 * edge * (0.5 + 0.5 * Math.cos(a * 36)) - 0.0008 * (1 - edge);
      pos.push(tc.x + Math.cos(a) * r, tc.y + Math.sin(a) * r, tc.z + z0 + h);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, 'brass', 'Tırtıllı bilezik'); void pts;
  }
  add(orientY(lathe(rcProf(0.027, 0.006, 0.002, 4, 0.024), 48), ZA, tc.clone().add(V3(0, 0, 0.0235))), 'enamel', 'Kule başı');

  // çatal yanakları (x = ±0.0195)
  const cheekC = [[S[0] - 0.026, 0.058, 0.012], [S[0] + 0.024, 0.058, 0.012], [S[0], S[1], 0.0125], [S[0] + n0[0], S[1] + n0[1], 0.010], [A[0], A[1], 0.0095]];
  for (const sx of [-1, 1]) plate(cheekC, 0.012, sx * 0.0195, 0.004, 'enamel', 'Çatal yanağı');
  // yay çapası pimi
  joint(A[0], A[1], 0.0365, { name: 'Yay çapası', wing: false, wr: 0.006, pinR: 0.0028 });

  // ---------- alt kol ----------
  const Sw = P(...S), Ew = P(...E);
  for (const sx of [-1, 1]) rod(P(S[0], S[1], sx * 0.0115), P(E[0], E[1], sx * 0.0115), 0.0042, 'steel', 'Alt kol çubuğu');
  rod(P(S[0] + n0[0], S[1] + n0[1]), P(E[0] + n0[0], E[1] + n0[1]), 0.0032, 'steel', 'Alt paralel bağlantı');
  // çubuk uç burçları
  for (const sx of [-1, 1]) { boss(S[0], S[1], sx * 0.0115, 0.0068, 0.0085); boss(E[0], E[1], sx * 0.0115, 0.0068, 0.0085); }
  boss(S[0] + n0[0], S[1] + n0[1], 0, 0.0055, 0.008); boss(E[0] + n0[0], E[1] + n0[1], 0, 0.0055, 0.008);
  joint(S[0], S[1], 0.0222, { name: 'Omuz', tilt: 30 });
  joint(S[0] + n0[0], S[1] + n0[1], 0.0222, { name: 'Alt bağlantı', wing: false, wr: 0.0065, pinR: 0.0026 });
  // yay bağlantı kelepçeleri (kol üstünde)
  for (const [q, half, nm] of [[Pa, 0.0365, 'Alt yay pimi'], [Qa, 0.006, 'Üst yay pimi']]) {
    rcyl(0.0026, half * 2 + 0.004, XA, P(...q), 'steel', nm, { f: 0.0006, seg: 16 });
    for (const sx of [-1, 1]) boss(q[0], q[1], sx * 0.0115, 0.0062, 0.007, 'brushed', 'Kelepçe');
    if (half > 0.01) for (const sx of [-1, 1]) capNut(P(q[0], q[1], sx * (half + 0.002)), sx, 'Yay pimi somunu');
  }

  // ---------- dirsek ----------
  const elbowC = [[E[0], E[1], 0.0125], [E[0] + n0[0], E[1] + n0[1], 0.010], [E[0] + m0[0], E[1] + m0[1], 0.010], [T[0], T[1], 0.0095]];
  for (const sx of [-1, 1]) plate(elbowC, 0.011, sx * 0.0195, 0.004, 'enamel', 'Dirsek plakası');
  joint(E[0], E[1], 0.0222, { name: 'Dirsek', tilt: -20 });
  joint(E[0] + n0[0], E[1] + n0[1], 0.0222, { name: 'Dirsek alt', wing: false, wr: 0.0065, pinR: 0.0026 });
  joint(E[0] + m0[0], E[1] + m0[1], 0.0222, { name: 'Dirsek üst', wing: false, wr: 0.0065, pinR: 0.0026 });
  joint(T[0], T[1], 0.0222, { name: 'Kuyruk', wing: false, wr: 0.0065, pinR: 0.0026 });

  // ---------- üst kol ----------
  const Ws = P(...W);
  for (const sx of [-1, 1]) rod(P(E[0], E[1], sx * 0.0115), P(W[0], W[1], sx * 0.0115), 0.0040, 'steel', 'Üst kol çubuğu');
  rod(P(E[0] + m0[0], E[1] + m0[1]), P(W[0] + m0[0], W[1] + m0[1]), 0.0030, 'steel', 'Üst paralel bağlantı');
  for (const sx of [-1, 1]) boss(W[0], W[1], sx * 0.0115, 0.0065, 0.0085);
  boss(E[0] + m0[0], E[1] + m0[1], 0, 0.0052, 0.008); boss(W[0] + m0[0], W[1] + m0[1], 0, 0.0052, 0.008);
  void Sw; void Ew; void Ws;

  // ---------- yaylar ----------
  for (const sx of [-1, 1]) spring(P(A[0], A[1], sx * 0.031), P(Pa[0], Pa[1], sx * 0.031), 'Alt denge yayı', { R: 0.0064, wr: 0.001 });
  spring(P(Qa[0], Qa[1], 0), P(T[0], T[1], 0), 'Üst denge yayı', { R: 0.0048, wr: 0.0008 });

  // ---------- başlık ----------
  const headC = [[W[0], W[1], 0.0115], [W[0] + m0[0], W[1] + m0[1], 0.0095], [H[0], H[1], 0.012], [K[0] + 0.03 * a2[0], K[1] + 0.03 * a2[1], 0.010]];
  for (const sx of [-1, 1]) plate(headC, 0.011, sx * 0.0215, 0.004, 'enamel', 'Başlık çatalı');
  joint(W[0], W[1], 0.0242, { name: 'Bilek', tilt: 10 });
  joint(W[0] + m0[0], W[1] + m0[1], 0.0242, { name: 'Bilek üst', wing: false, wr: 0.0065, pinR: 0.0026 });
  // başlık sıkma kelebeği (boyun kelepçesi)
  joint(K[0] + 0.022 * a2[0], K[1] + 0.022 * a2[1], 0.0242, { name: 'Boyun', tilt: 70, wr: 0.008 });

  // çan başlık profili (t eksen boyu, r yarıçap)
  const prof = [];
  const shadeR = t => {
    if (t < 0.036) return 0.0175;
    if (t < 0.052) { const k = (t - 0.036) / 0.016; return 0.0175 + (0.031 - 0.0175) * (k * k * (3 - 2 * k)); }
    const k = (t - 0.052) / (0.15 - 0.052); return 0.031 + (0.070 - 0.031) * Math.pow(k, 1.25);
  };
  // dış kabuk: kubbe kapak + boyun + çan
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; prof.push(V2(Math.sin(a) * 0.0175, -0.010 + (1 - Math.cos(a)) * 0.010 - 0.0)); }
  for (let i = 1; i <= 60; i++) { const t = 0.15 * i / 60; prof.push(V2(shadeR(t), t)); }
  const outer = prof.map(p => V2(p.x, p.y)).sort((p, q) => p.y - q.y);
  // lathe dışa dönük normal için y artan sırada; kubbe tepe noktası (0,-0.01) başta
  const outG = lathe([V2(0, -0.0125), ...outer.filter(p => p.x > 0)], 96);
  add(orientY(outG, ax3, Kw), 'enamel', 'Başlık dış kabuk');
  // iç yüzey (ters sıra → içe dönük normal)
  const inner = [];
  for (let i = 0; i <= 50; i++) { const t = 0.05 + (0.1478 - 0.05) * i / 50; inner.push(V2(shadeR(t) - 0.0012, t)); }
  inner.unshift(V2(0.0, 0.05));
  {
    // dışa dönük çizip sarımı ve normalleri elle ters çevir (içe dönük yüzey)
    const g = lathe(inner, 96), ix = g.index.array, nr = g.attributes.normal.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    for (let i = 0; i < nr.length; i++) nr[i] = -nr[i];
    add(orientY(g, ax3, Kw), 'enamelIn', 'Başlık iç yüzey', { cast: false });
  }
  // kıvrık ağız (rulo kenar)
  {
    // torus yerine lathe çemberi: pürüzsüz normaller, ince parlak kenarda testere dişi yok
    const cp = [];
    for (let i = 0; i <= 32; i++) { const a = -Math.PI / 2 + i / 32 * Math.PI * 2; cp.push(V2(0.0703 + Math.cos(a) * 0.0024, Math.sin(a) * 0.0024)); }
    add(orientY(lathe(cp, 128), ax3, at(0.1505)), 'brushed', 'Başlık rulo kenarı');
  }
  // boyunda havalandırma bileziği ve iki pirinç halka
  add(orientY(lathe(rcProf(0.0192, 0.004, 0.0012), 48), ax3, at(0.004)), 'brass', 'Boyun halkası');
  add(orientY(lathe(rcProf(0.0192, 0.003, 0.001), 48), ax3, at(0.033)), 'brass', 'Boyun halkası 2');
  // havalandırma delikleri: boyun etrafında koyu yuvalar
  {
    const e1 = XA.clone(), e2 = ax3.clone().cross(XA).normalize();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, n = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
      const g = new THREE.CapsuleGeometry(0.0016, 0.012, 3, 8);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(YA, ax3));
      const c = at(0.019).addScaledVector(n, 0.0170);
      g.translate(c.x, c.y, c.z);
      add(g, 'black', 'Havalandırma yuvası', { cast: false });
    }
  }
  // ayar sapı: başlığın sırtından çıkan çelik sap ve bakalit topuz
  {
    const up = V3(0, a2[1], -a2[0]);            // eksene dik, yukarı-geriye
    const base0 = at(0.085).addScaledVector(up, shadeR(0.085) - 0.001);
    const tip = base0.clone().addScaledVector(up, 0.03).addScaledVector(ax3, 0.012);
    add(orientY(lathe(rcProf(0.0075, 0.004, 0.0012, 3, 0.006), 32), up, base0.clone().addScaledVector(up, -0.001)), 'brass', 'Sap tabanı');
    rod(base0, tip, 0.0026, 'steel', 'Ayar sapı');
    const kp = [V2(0, 0)];
    for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI; kp.push(V2(0.0075 * Math.cos(a) * (1 - 0.15 * Math.sin(a)), 0.011 + 0.011 * Math.sin(a))); }
    kp.push(V2(0, 0.022));
    const dir = tip.clone().sub(base0).normalize();
    add(orientY(lathe(kp, 32), dir, tip.clone().addScaledVector(dir, -0.004)), 'black', 'Bakalit topuz', { mat: { rough: 0.25, clearcoat: 0.8, clearcoatRough: 0.1, color: '#1a1412' } });
  }
  // duy ve ampul
  add(orientY(lathe(rcProf(0.0145, 0.022, 0.002), 40), ax3, at(0.034)), 'ceramic', 'Duy');
  add(orientY(lathe(rcProf(0.0125, 0.008, 0.0015), 40), ax3, at(0.055)), 'brass', 'Duy halkası');
  {
    const bp = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, y = t * 0.058;
      const r = t < 0.25 ? 0.0105 + (t / 0.25) * 0.004 : Math.sqrt(Math.max(0, 0.026 * 0.026 - Math.pow(y - 0.032, 2))) * (t < 0.4 ? 1 : 1);
      bp.push(V2(Math.max(r, t < 0.3 ? 0.011 : 0), y));
    }
    bp.unshift(V2(0, 0)); bp.push(V2(0, 0.058));
    add(orientY(lathe(bp, 48), ax3, at(0.06)), 'bulb', 'Ampul', { cast: false });
  }

  // ---------- kablo ----------
  const cableR = 0.0027;
  const tube = (pts, name, segs = 160) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    add(new THREE.TubeGeometry(c, segs, cableR, 10, false), 'cable', name);
    return c;
  };
  const cx = -0.0245;
  tube([
    P(S[0] + 0.02, 0.05, -0.024), P(S[0] + 0.012, 0.068, cx), P(S[0] + 0.01, S[1] + 0.01, cx),
    P(...along1(0.3).map((v, i) => v + (i === 0 ? 0.008 : 0)), cx), P(...along1(0.7).map((v, i) => v + (i === 0 ? 0.008 : 0)), cx),
    P(E[0] + 0.03, E[1] - 0.005, cx - 0.004), P(E[0] + 0.02, E[1] + 0.045, cx - 0.006), P(E[0] - 0.04, E[1] + 0.022, cx),
    P(W[0] + 0.07, W[1] + 0.02, cx), P(W[0] + 0.02, W[1] + 0.012, cx), P(H[0] + 0.01, H[1] + 0.01, cx - 0.002),
    at(-0.004, cx + 0.004).add(V3(0, 0, 0.012)), at(-0.006, -0.006).add(V3(0, 0.004, 0.012)),
  ], 'Kol kablosu', 260);
  // kablo kelepçeleri
  for (const t of [0.3, 0.7]) {
    const q = along1(t), c = P(q[0] + 0.008, q[1], cx);
    const tg = new THREE.TorusGeometry(0.0041, 0.0011, 8, 24);
    tg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(ZA, V3(0, d1[0], d1[1])));
    tg.translate(c.x, c.y, c.z); add(tg, 'black', 'Kablo kelepçesi');
    rod(c.clone().add(V3(0.003, 0, 0)), P(q[0], q[1], -0.0115), 0.0012, 'black', 'Kelepçe tırnağı');
  }
  for (const t of [0.35, 0.75]) {
    const u = E[0] + t * L2 * d2[0], v = E[1] + t * L2 * d2[1];
    const pp = [E[0] - 0.04, E[1] + 0.022], qq = [W[0] + 0.07, W[1] + 0.02];
    const k = (u - pp[0]) / (qq[0] - pp[0]);
    const c = P(u, pp[1] + (qq[1] - pp[1]) * Math.min(1, Math.max(0, k)), cx);
    const tg = new THREE.TorusGeometry(0.0041, 0.0011, 8, 24);
    tg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(ZA, V3(0, d2[0], d2[1])));
    tg.translate(c.x, c.y, c.z); add(tg, 'black', 'Kablo kelepçesi');
    rod(c.clone().add(V3(0.003, 0, 0)), P(u, v, -0.0115), 0.0012, 'black', 'Kelepçe tırnağı');
  }
  // tabandan çıkan kablo: masada duvara doğru kıvrılır
  const by = BC[0] + bd / 2;
  rcyl(0.0055, 0.008, YA, P(by + 0.002, 0.012, -0.05), 'black', 'Kablo rakoru', { f: 0.0015 });
  tube([P(by, 0.012, -0.05), P(by + 0.02, 0.011, -0.052), P(by + 0.05, cableR + 0.0004, -0.06), P(by + 0.11, cableR, -0.04),
    P(by + 0.2, cableR, -0.09), P(by + 0.3, cableR, -0.06), P(by + 0.42, cableR, -0.1)], 'Besleme kablosu', 120);
  // kablo üzerindeki ara anahtar
  {
    const c = P(by + 0.16, 0.0075, -0.075);
    rbox(0.022, 0.05, 0.012, 0.009, 0.0035, c.clone().add(V3(0, 0, -0.0075)), 'black', 'Ara anahtar', { bs: 3 });
    rbox(0.011, 0.014, 0.004, 0.004, 0.0013, c.clone().add(V3(0, 0, 0.0035)), 'brass', 'Anahtar düğmesi', { bs: 2 });
    add(orientY(lathe(rcProf(0.0022, 0.0012, 0.0006), 16), ZA, c.clone().add(V3(0, 0.015, 0.0043))), 'bulb', 'Pilot ışığı', { cast: false, mat: { emissiveStrength: 1.2, emissive: '#ffb347' } });
  }

  // ---------- ışık ----------
  const bulbC = at(0.09);
  const LL = api.light('spot', { name: 'Lamba ışığı', power: 30, color: '#ffc982', parent: PIV, p: bulbC.toArray(), target: bulbC.clone().addScaledVector(ax3, 1).applyAxisAngle(ZA, -20 * Math.PI / 180).toArray(), angle: 80, blend: 0.5, shadow: false, radius: 0.02 });
  { const sl = LL.userData.light; sl.position.set(0, 0, 0); sl.updateMatrixWorld(true); sl.shadow.camera.near = 0.02; sl.shadow.camera.far = 3; sl.shadow.bias = -0.0002; sl.shadow.normalBias = 0.003; sl.shadow.mapSize.set(2048, 2048); }
  api.light('point', { name: 'Ampul parıltısı', parent: PIV, power: 1.2, color: '#ffcf8a', p: at(0.135).toArray() });
}
