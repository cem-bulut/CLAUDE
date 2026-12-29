// Yarışma 05 — "Ziggurat": art deco eklemli masa lambası.
// Pirinç, siyah emaye, basamaklı geometrik süslemeler. Tüm parçalar THREE geometrisiyle (api.raw) kurulur;
// lamba yerel çerçevede tasarlanır (kol düzlemi = yerel xz, baş +x yönünde) ve tek matrisle sahneye yerleştirilir.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const D2R = Math.PI / 180;

  // ---- yerleşim: yerel → dünya ----
  const YAW = -95, OX = -0.05;              // yerel +x (lambanın baktığı yön) dünyada ≈ −y'ye döner
  const M = new THREE.Matrix4().makeRotationZ(YAW * D2R).multiply(new THREE.Matrix4().makeTranslation(OX, 0, 0));
  const W = v => v.clone().applyMatrix4(M);

  // ---- malzemeler ----
  const BRASS = { color: '#c89b4a', metal: 0.9, rough: 0.26, clearcoat: 0.3, clearcoatRough: 0.2 };
  const BRASS_POL = { color: '#d9ae5c', metal: 0.95, rough: 0.16 };
  const BRASS_DARK = { color: '#8a6a32', metal: 0.85, rough: 0.4 };
  const ENAMEL = { color: '#08080a', metal: 0.05, rough: 0.3, specular: 0.5, clearcoat: 0.6, clearcoatRough: 0.12 };
  const FELT = { color: '#1d1a17', rough: 0.95, specular: 0.2 };
  const CABLE = { color: '#2b2420', rough: 0.75, specular: 0.4, surf: { type: 'fabric', scale: 1 } };
  const LINER = { color: '#e6d6b4', metal: 0.3, rough: 0.35, emissive: '#ffcf96', emissiveStrength: 0.18 };

  let nid = 0;
  const put = (geo, mat, name, o = {}) => {
    geo.applyMatrix4(M); geo.computeVertexNormals();
    return api.raw(geo, { name: name || `parça ${nid++}`, castShadow: o.cast ?? true, ...mat });
  };
  const Y = V(0, 1, 0);
  // geometriyi yerel Y ekseninden dir eksenine çevirip p'ye taşı
  const orient = (g, p, dir) => {
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()));
    g.translate(p.x, p.y, p.z); return g;
  };
  // eksen boyunca profil döndürme: pts = [[r, t], …], t eksen boyunca uzaklık
  const lathe = (pts, p, dir, seg = 64) => orient(new THREE.LatheGeometry(pts.map(([r, t]) => new THREE.Vector2(Math.max(r, 1e-4), t)), seg), p, dir);
  const cylAB = (a, b, r, seg = 24, r2 = r) => {
    const d = b.clone().sub(a); const g = new THREE.CylinderGeometry(r2, r, d.length(), seg);
    g.translate(0, d.length() / 2, 0); return orient(g, a, d);
  };
  const torus = (R, r, p, dir, seg = 64) => { const g = new THREE.TorusGeometry(R, r, 10, seg).rotateX(Math.PI / 2); return orient(g, p, dir); };
  // yuvarlatılmış kutu (pahlı ekstrüzyon): merkez xy, z0'dan h yükseklik
  const rbox = (w, d, h, rad, bev, cx, cy, z0) => {
    const s = new THREE.Shape(), x = w / 2 - bev, y = d / 2 - bev, r = Math.min(rad, x, y);
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
    s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 });
    g.translate(cx, cy, z0 + bev); return g;
  };
  // kol düzlemindeki (xz) yuvarlak uçlu yassı çubuk: a→b, genişlik w, y'de kalınlık th, y0 merkez
  const slot = (a, b, w, th, y0, bev = 0.0012, holes = 0) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), r = w / 2 - bev, s = new THREE.Shape();
    s.moveTo(0, -r); s.lineTo(L, -r); s.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2); s.lineTo(0, r); s.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5);
    if (holes) for (const x of [0, L]) { const h = new THREE.Path(); h.absarc(x, 0, holes, 0, Math.PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, th - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -(th - 2 * bev) / 2);
    g.rotateZ(Math.atan2(b.z - a.z, b.x - a.x));   // şekil düzleminde döndür
    g.rotateX(Math.PI / 2);                         // şekil xy → dünya xz (şekil y → z)
    g.translate(a.x, y0, a.z); return g;
  };
  // tırtıllı düğme (ekseni dir)
  const knurl = (R, h, lobes, p, dir) => {
    const s = new THREE.Shape(), n = lobes * 8;
    for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, r = R * (1 - 0.06 * (0.5 + 0.5 * Math.cos(t * lobes))); i ? s.lineTo(r * Math.cos(t), r * Math.sin(t)) : s.moveTo(r, 0); }
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.0016, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 4 });
    g.translate(0, 0, 0.0008); g.rotateX(-Math.PI / 2); return orient(g, p, dir);
  };
  // yay: a→b boyunca sarmal tel
  const spring = (a, b, R, wire, turns) => {
    const ax = b.clone().sub(a), L = ax.length(); ax.normalize();
    const u = new THREE.Vector3().crossVectors(ax, Math.abs(ax.y) < 0.9 ? Y : V(1, 0, 0)).normalize(), w = new THREE.Vector3().crossVectors(ax, u);
    const pts = []; const n = turns * 16;
    for (let i = 0; i <= n; i++) {
      const t = i / n, ang = t * turns * Math.PI * 2, rr = (t < 0.04 || t > 0.96) ? R * 0.6 : R;
      pts.push(a.clone().addScaledVector(ax, t * L).addScaledVector(u, Math.cos(ang) * rr).addScaledVector(w, Math.sin(ang) * rr));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, 6, false);
  };

  // ================= TABAN: üç basamaklı ziggurat =================
  const BX = 0.0;   // taban merkezi (yerel x)
  let z = 0;
  // keçe ayaklar
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(new THREE.CylinderGeometry(0.012, 0.012, 0.003, 24).rotateX(Math.PI / 2).translate(BX + sx * 0.1, sy * 0.1, 0.0015), FELT, 'Keçe ayak');
  z = 0.003;
  const tiers = [
    [0.25, 0.022, ENAMEL, 0.012, 0.004], [0.226, 0.005, BRASS_POL, 0.010, 0.0015],
    [0.19, 0.018, ENAMEL, 0.009, 0.0035], [0.166, 0.005, BRASS_POL, 0.008, 0.0015],
    [0.13, 0.016, ENAMEL, 0.007, 0.003], [0.106, 0.004, BRASS_POL, 0.006, 0.0012],
  ];
  const tierTop = [];
  for (const [w, h, m, rad, bev] of tiers) { put(rbox(w, w, h, rad, bev, BX, 0, z), m, 'Taban basamağı'); z += h; tierTop.push(z); }
  const baseTop = z;   // ≈0.073
  // alt basamağın üstünde köşe çivileri (pirinç kubbe başlı vidalar)
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    put(new THREE.SphereGeometry(0.0065, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(BX + sx * 0.108, sy * 0.108, tierTop[0] - 0.0005), BRASS_POL, 'Köşe vidası');
  }
  // basamak yüzlerinde süs: ikinci basamakta yelpaze (sunburst) çıtaları, alt basamakta basamaklı ziggurat kakması
  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    const face = (half, off, z0, w, h, dep = 0.0016) => {
      const g = rbox(w, dep, h, 0.0006, 0.0005, 0, 0, 0);
      g.rotateZ(a + Math.PI / 2);
      g.translate(BX + c * (half + dep * 0.25) - s * off, s * (half + dep * 0.25) + c * off, z0);
      put(g, BRASS_POL, 'Basamak süsü');
    };
    for (let k = -4; k <= 4; k++) face(0.19 / 2, k * 0.017, tierTop[1] + 0.0025, 0.0024, 0.0135 - Math.abs(k) * 0.0022);
    [[0.07, 0], [0.046, 1], [0.022, 2]].forEach(([w, i]) => face(0.25 / 2, 0, 0.006 + i * 0.0042, w, 0.0026));
    for (const sx of [-1, 1]) face(0.25 / 2, sx * 0.075, 0.006, 0.03, 0.0026);
  }
  // anahtar: ön basamakta pirinç bas-düğme, siyah basamaklı yaka
  const SW = V(BX + 0.108, -0.06, tierTop[0]);
  put(lathe([[0, 0], [0.011, 0], [0.011, 0.003], [0.0085, 0.0035], [0.0085, 0.006], [0.0065, 0.0065], [0, 0.0066]], SW, V(0, 0, 1)), ENAMEL, 'Anahtar yakası');
  put(lathe([[0, 0.006], [0.0055, 0.006], [0.0058, 0.0085], [0.0045, 0.0105], [0, 0.0108]], SW, V(0, 0, 1)), BRASS_POL, 'Anahtar düğmesi');

  // ================= KOL GEOMETRİSİ =================
  const P0 = V(-0.06, 0, baseTop + 0.04);           // omuz ekseni
  const L1 = 0.44, A1 = 101 * D2R, L2 = 0.30, A2 = -12 * D2R;
  const E = V(P0.x + L1 * Math.cos(A1), 0, P0.z + L1 * Math.sin(A1));
  const H = V(E.x + L2 * Math.cos(A2), 0, E.z + L2 * Math.sin(A2));
  const TILT = 22 * D2R, d = V(Math.sin(TILT), 0, -Math.cos(TILT));   // abajur ekseni (ileri-aşağı)

  // ---- omuz kulesi: basamaklı pirinç kaide + çatal yanaklar ----
  const C0 = V(P0.x, 0, baseTop);
  put(lathe([[0, 0], [0.034, 0], [0.034, 0.004], [0.028, 0.0045], [0.028, 0.009], [0.022, 0.0095], [0.022, 0.014], [0.0, 0.0142]], C0, V(0, 0, 1)), BRASS, 'Kule kaidesi');
  put(lathe([[0, 0], [0.03, 0], [0.03, 0.0015], [0, 0.0015]], C0.clone().add(V(0, 0, 0.0045)), V(0, 0, 1)), ENAMEL, 'Kule bileziği');
  // dönen tabla
  put(rbox(0.05, 0.064, 0.006, 0.01, 0.0015, P0.x, 0, baseTop + 0.014), ENAMEL, 'Tabla');
  // çatal yanakları (basamaklı kemer biçimi)
  for (const sy of [1, -1]) {
    const s = new THREE.Shape();
    s.moveTo(-0.022, 0); s.lineTo(0.022, 0); s.lineTo(0.022, 0.006); s.lineTo(0.017, 0.006); s.lineTo(0.017, 0.014);
    s.lineTo(0.013, 0.014); s.absarc(0, 0.024, 0.013, 0, Math.PI); s.lineTo(-0.013, 0.014); s.lineTo(-0.017, 0.014); s.lineTo(-0.017, 0.006); s.lineTo(-0.022, 0.006); s.lineTo(-0.022, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 20 });
    g.translate(0, 0, -0.002); g.rotateX(Math.PI / 2); g.translate(P0.x, sy * 0.029, baseTop + 0.02);
    put(g, BRASS, 'Çatal yanağı');
  }

  // ---- eklem göbeği: y ekseni boyunca basamaklı pirinç ----
  const hub = (c, half, R, name, knob) => {
    put(cylAB(c.clone().add(V(0, -half, 0)), c.clone().add(V(0, half, 0)), R * 0.55, 32), BRASS_DARK, name + ' mili');
    for (const sy of [1, -1]) {
      const o = c.clone().add(V(0, sy * half, 0)), dir = V(0, sy, 0);
      put(lathe([[0, -0.001], [R, -0.001], [R, 0.0025], [R * 0.78, 0.003], [R * 0.78, 0.0055], [R * 0.52, 0.006], [R * 0.52, 0.0085], [R * 0.25, 0.0095], [0, 0.0097]], o, dir), BRASS_POL, name + ' kapağı');
      put(torus(R * 0.88, 0.0007, o.clone().add(V(0, sy * 0.0026, 0)), dir, 48), ENAMEL, name + ' halkası');
    }
    if (knob) {
      const o = c.clone().add(V(0, -(half + 0.0095), 0));
      put(cylAB(o, o.clone().add(V(0, -0.006, 0)), 0.0035, 16), BRASS_DARK, name + ' saplaması');
      put(knurl(knob, 0.009, 20, o.clone().add(V(0, -0.006, 0)), V(0, -1, 0)), ENAMEL, name + ' kelebek düğmesi');
      put(lathe([[0, 0], [knob * 0.5, 0], [knob * 0.4, 0.0025], [0, 0.003]], o.clone().add(V(0, -0.015, 0)), V(0, -1, 0)), BRASS_POL, name + ' düğme kapağı');
    }
  };
  hub(P0, 0.031, 0.013, 'Omuz', 0.014);
  hub(E, 0.022, 0.015, 'Dirsek', 0.016);
  hub(H, 0.022, 0.012, 'Bilek', 0);

  // ---- kol çubukları: ikiz siyah emaye yassı lama + pirinç kakma şerit ----
  const arm = (a, b, ys, name) => {
    for (const sy of [1, -1]) {
      const y0 = sy * ys;
      put(slot(a, b, 0.02, 0.006, y0, 0.0013), ENAMEL, name);
      // dış yüzde ince pirinç kakma (basamaklı uçlu)
      const dirv = b.clone().sub(a).normalize(), L = a.distanceTo(b);
      const a2 = a.clone().addScaledVector(dirv, 0.028), b2 = b.clone().addScaledVector(dirv, -0.028);
      put(slot(a2, b2, 0.0045, 0.0012, y0 + sy * 0.0032, 0.0003), BRASS_POL, name + ' kakması');
      const a3 = a.clone().addScaledVector(dirv, 0.05), b3 = b.clone().addScaledVector(dirv, -0.05);
      put(slot(a3, b3, 0.0018, 0.0011, y0 + sy * 0.0042, 0.0002), BRASS_POL, name + ' kakması 2');
    }
  };
  arm(P0, E, 0.016, 'Alt kol');
  arm(E, H, 0.010, 'Üst kol');
  // aralık takozları (pirinç basamaklı)
  const spacer = (p, half) => put(cylAB(p.clone().add(V(0, -half, 0)), p.clone().add(V(0, half, 0)), 0.0045, 20), BRASS, 'Ara takoz');
  spacer(P0.clone().lerp(E, 0.5), 0.014); spacer(E.clone().lerp(H, 0.55), 0.008);

  // ---- denge yayları: omuz arkasından alt kol ortasına ----
  const anchor = P0.clone().add(V(-0.045, 0, -0.02));
  for (const sy of [1, -1]) {
    const ya = sy * 0.04;
    const a = V(anchor.x, ya, anchor.z), b = P0.clone().lerp(E, 0.55); b.y = ya;
    const dir = b.clone().sub(a).normalize();
    const s0 = a.clone().addScaledVector(dir, 0.012), s1 = b.clone().addScaledVector(dir, -0.016);
    put(spring(s0, s1, 0.0055, 0.0009, 34), BRASS_POL, 'Denge yayı');
    put(cylAB(a, s0, 0.0011, 8), BRASS_DARK, 'Yay kancası');
    put(cylAB(s1, b, 0.0011, 8), BRASS_DARK, 'Yay kancası');
    put(cylAB(b.clone().add(V(0, -sy * 0.024, 0)), b, 0.0022, 12), BRASS, 'Yay pimi');
  }
  // yay ankraj kolu (omuzdan geriye kısa çıkıntı)
  for (const sy of [1, -1]) put(slot(P0, anchor, 0.012, 0.004, sy * 0.034, 0.001), BRASS, 'Ankraj kolu');
  put(cylAB(V(anchor.x, -0.042, anchor.z), V(anchor.x, 0.042, anchor.z), 0.0022, 12), BRASS, 'Ankraj pimi');

  // ================= ABAJUR: basamaklı ziggurat kubbe =================
  const S0 = H.clone().addScaledVector(d, 0.03);
  // bilek → abajur boyun bağlantısı
  put(cylAB(H, S0, 0.0065, 24), BRASS, 'Boyun');
  put(lathe([[0.0085, -0.004], [0.0095, -0.004], [0.0095, 0.004], [0.0085, 0.004]], H.clone().addScaledVector(d, 0.018), d, 32), BRASS_POL, 'Boyun bileziği');
  const shell = [
    [0.0, -0.012], [0.012, -0.0115], [0.02, -0.009], [0.026, -0.004],
    [0.028, 0.012], [0.041, 0.0135], [0.043, 0.034], [0.056, 0.0355], [0.058, 0.062], [0.069, 0.0635],
    [0.071, 0.112], [0.076, 0.126], [0.078, 0.13],
  ];
  // iç astar (dış kabuktan 2,5 mm içeride), ağız kenarında kapanır
  const inner = [
    [0.0755, 0.1302], [0.0735, 0.125], [0.0685, 0.112], [0.0665, 0.066], [0.0555, 0.0645], [0.0535, 0.038],
    [0.0405, 0.0365], [0.0385, 0.0165], [0.0255, 0.015], [0.0235, -0.002], [0.018, -0.0065], [0.01, -0.009], [0.0, -0.0095],
  ];
  // kabuk üç kuşak: üst basamaklar emaye, en geniş kuşak içten aydınlanan amber kaburgalı cam, ağız eteği emaye
  put(lathe(shell.slice(0, 10), S0, d, 96), ENAMEL, 'Abajur');
  put(lathe([[0.069, 0.0635], [0.0702, 0.066], [0.0702, 0.11], [0.071, 0.112]], S0, d, 96), { color: '#d9a35c', emissive: '#ffa24a', emissiveStrength: 0.8, rough: 0.45, specular: 0.5, clearcoat: 0.5 }, 'Amber cam kuşak');
  put(lathe([[0.071, 0.112], [0.076, 0.126], [0.078, 0.13], [0.0772, 0.1306]], S0, d, 96), ENAMEL, 'Abajur eteği');
  put(torus(0.0705, 0.0015, S0.clone().addScaledVector(d, 0.1115), d, 96), BRASS_POL, 'Abajur halkası');
  put(torus(0.0695, 0.0015, S0.clone().addScaledVector(d, 0.065), d, 96), BRASS_POL, 'Abajur halkası');
  put(lathe(inner, S0, d, 96), LINER, 'Abajur astarı', { cast: false });
  // basamak kenarlarında pirinç halkalar ve ağız dudağı
  put(torus(0.0285, 0.0016, S0.clone().addScaledVector(d, 0.0125), d), BRASS_POL, 'Abajur halkası');
  put(torus(0.0435, 0.0016, S0.clone().addScaledVector(d, 0.0345), d), BRASS_POL, 'Abajur halkası');
  put(torus(0.0585, 0.0016, S0.clone().addScaledVector(d, 0.0625), d), BRASS_POL, 'Abajur halkası');
  put(torus(0.0772, 0.0024, S0.clone().addScaledVector(d, 0.1305), d, 96), BRASS_POL, 'Ağız dudağı');
  // tepe kapağı: basamaklı pirinç düğme
  put(lathe([[0, -0.0005], [0.016, -0.0005], [0.016, 0.002], [0.011, 0.0025], [0.011, 0.005], [0.006, 0.0055], [0.006, 0.0075], [0, 0.008]], S0.clone().addScaledVector(d, -0.011), d.clone().negate(), 48), BRASS_POL, 'Tepe kapağı');
  // en geniş basamakta ışınsal pirinç kaburgalar (yelpaze süsü)
  for (let i = 0; i < 16; i++) {
    const ang = i / 16 * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.0022, 0.044, 0.0014);
    g.translate(0, 0.087, 0.0717 - 0.0004);   // yerel Y = eksen boyunca t, z = yarıçap
    g.rotateY(ang);
    orient(g, S0, d); put(g, BRASS_POL, 'Abajur kaburgası');
  }
  // ağızda basamaklı (Fresnel halkalı) buzlu cam difüzör: içten aydınlanır
  const lensPts = [[0, 0.1225]];
  for (let i = 1; i <= 6; i++) { const r = 0.0118 * i; lensPts.push([r - 0.004, 0.1225 + i * 0.0006], [r - 0.0005, 0.1235 + i * 0.0006], [r, 0.1225 + i * 0.0006]); }
  lensPts.push([0.0725, 0.1268], [0.0725, 0.1262]);
  put(lathe(lensPts, S0, d, 96), { color: '#fff3df', emissive: '#ffd6a0', emissiveStrength: 1.35, rough: 0.6, specular: 0.4 }, 'Difüzör camı', { cast: false });
  // duy ve ampul
  const sock0 = S0.clone().addScaledVector(d, 0.006);
  put(lathe([[0, 0], [0.016, 0], [0.016, 0.022], [0.014, 0.024], [0.014, 0.03], [0.0125, 0.032], [0, 0.032]], sock0, d, 48), BRASS_DARK, 'Duy', { cast: false });
  const bulbC = S0.clone().addScaledVector(d, 0.07);
  const bulbPts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * Math.PI; const r = 0.026 * Math.sin(a) * (t < 0.5 ? 1 : 1) , tt = -0.026 * Math.cos(a); bulbPts.push([t > 0.85 ? Math.max(r, 0.012) : r, tt]); }
  put(lathe(bulbPts.concat([[0.012, 0.036], [0, 0.036]]).map(([r, t]) => [r, -t]), bulbC, d, 48), { color: '#fff4e0', emissive: '#ffcf8a', emissiveStrength: 3.2, rough: 0.3 }, 'Ampul', { cast: false });

  // ================= KABLO: abajurdan kol içinden tabana, sonra masaya =================
  const cablePts = [
    S0.clone().addScaledVector(d, -0.006).add(V(-0.012, 0, 0.004)),
    H.clone().add(V(-0.02, 0, 0.0)),
    H.clone().lerp(E, 0.35).add(V(0, 0, -0.016)),
    H.clone().lerp(E, 0.7).add(V(0, 0, -0.013)),
    E.clone().add(V(0.012, 0, -0.022)),
    E.clone().lerp(P0, 0.3).add(V(0.016, 0, 0)),
    E.clone().lerp(P0, 0.7).add(V(0.014, 0, 0)),
    P0.clone().add(V(0.028, 0, -0.01)),
    V(P0.x + 0.024, 0, baseTop + 0.018),
  ];
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 120, 0.0026, 8), CABLE, 'Kablo');
  // tabanın arkasından çıkan kablo: pirinç kablo rakoru + masada kıvrılan kablo
  const gl = V(BX - 0.125, 0.04, 0.012);
  put(cylAB(gl.clone().add(V(0.004, 0, 0)), gl.clone().add(V(-0.008, 0, 0)), 0.0055, 24, 0.004), BRASS_POL, 'Kablo rakoru');
  const tail = [gl.clone().add(V(-0.006, 0, 0)), V(BX - 0.15, 0.042, 0.007), V(BX - 0.18, 0.05, 0.003), V(BX - 0.23, 0.09, 0.0028), V(BX - 0.25, 0.16, 0.0028), V(BX - 0.3, 0.22, 0.0028), V(BX - 0.42, 0.26, 0.0028)];
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tail), 100, 0.0026, 8), CABLE, 'Masa kablosu');

  // ================= IŞIK =================
  const Lp = W(S0.clone().addScaledVector(d, 0.136));   // ağız düzleminin hemen önünde: abajur kendi ışığını gölgeleyemiyor (normalBias 2 cm), kabuk ışığın arkasında kalsın
  const Lt = W(S0.clone().addScaledVector(d, 1));
  // Not: spot ışığı p'nin 1 m gerisine konuyor (bkz. rapor); bu yüzden p hedef yönünde 1 m ileri kaydırılır
  api.light('spot', { name: 'Lamba ışığı', power: 105, color: '#ffc98a', p: Lp.clone().toArray(), /* 1 m telafi kaldırıldı (hata düzeltildi) */ target: Lt.clone().addScaledVector(Lt.clone().sub(Lp).normalize(), 1).toArray(), angle: 78, blend: 0.45, shadow: true, radius: 0.02 });
}
