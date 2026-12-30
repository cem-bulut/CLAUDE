// Yarışma 12 — "Kazan Dairesi": steampunk eklemli masa lambası
// Bakır ve pirinç, perçinler, dişli eklemler, manometre, karşı ağırlık, filamanlı Edison ampulü.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';
import { kit } from './lib/mekanizma.js';

export default function (api) {
  sahne(api);
  lamba(api);
}

/** Lambayı kurar (başlangıç noktasında, masa üstü z = 0). Vitrin sahnesi (kazan_vitrin.js) de bunu kullanır. */
export function lamba(api) {
  const { THREE } = api;
  const root = api.empty({ name: 'Lamba' });
  const K = kit(api, root);
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Z = V(0, 0, 1), X = V(1, 0, 0);

  // ---- malzemeler ----
  const COPPER = { color: '#8e3f1c', metal: 0.9, rough: 0.27, clearcoat: 0.35, clearcoatRough: 0.25, surf: { type: 'metal', scale: 1 } };
  const COPPER_D = { color: '#6e3420', metal: 0.75, rough: 0.36, clearcoat: 0.2, surf: { type: 'metal', scale: 1 } };
  const BRASS = { color: '#b98d3c', metal: 0.86, rough: 0.27, clearcoat: 0.3, clearcoatRough: 0.2 };
  const BRASS_D = { color: '#8a6a30', metal: 0.8, rough: 0.34 };
  const IRON = { color: '#3b3632', metal: 0.55, rough: 0.42 };
  const ENAMEL = { color: '#efe0bd', rough: 0.32, clearcoat: 0.5 };
  const CABLE = { color: '#4a2a1a', rough: 0.78, sheen: 0.6, sheenColor: '#a0704a', sheenRough: 0.6, specular: 0.3, surf: { type: 'fabric', scale: 1 } };
  const FACE = { color: '#d9cba6', rough: 0.6 };
  const GLASS = { color: '#ffc070', opacity: 0.13, rough: 0.03, clearcoat: 1, emissive: '#ff8a2a', emissiveStrength: 0.18, castShadow: false, thin: true };
  const FIL = { color: '#000000', emissive: '#ffa040', emissiveStrength: 12, rough: 1, specular: 0.02 };
  const FELT = { color: '#1d1a17', rough: 0.95, specular: 0.2 };

  // ---- yardımcılar ----
  const toV = a => a?.isVector3 ? a.clone() : V(...a);
  /** Dönel yüzey: prof [[r, z], …] yerel z ekseninde; dir ekseni, p konum */
  const lathe = (prof, mat, o = {}) => {
    const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-5), z)), o.seg || 72).rotateX(Math.PI / 2);
    return K.add(g, mat, { ...o, axis: o.dir || 'z' });
  };
  /** Pürüzsüz köşeli profil: yuvarlatma için köşe noktalarını yay ile değiştirir */
  const fillet = (pts, rad = 0.002, n = 4) => {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = V(...pts[i], 0), a = V(...pts[i - 1], 0), b = V(...pts[i + 1], 0);
      const ua = a.clone().sub(p), ub = b.clone().sub(p);
      const r = Math.min(rad, ua.length() * 0.45, ub.length() * 0.45);
      const A = p.clone().add(ua.normalize().multiplyScalar(r)), B = p.clone().add(ub.normalize().multiplyScalar(r));
      for (let k = 0; k <= n; k++) { const t = k / n; const q = A.clone().multiplyScalar((1 - t) ** 2).add(p.clone().multiplyScalar(2 * t * (1 - t))).add(B.clone().multiplyScalar(t * t)); out.push([q.x, q.y]); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };
  const hexNut = (p, axis, r = 0.006, h = 0.004, mat = BRASS) => {
    const g = new THREE.CylinderGeometry(r, r, h, 6).rotateX(Math.PI / 2);
    K.add(g, mat, { p, axis });
    const d = toV(axis).normalize();
    K.add(new THREE.SphereGeometry(r * 0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), mat, { p: toV(p).add(d.clone().multiplyScalar(h * 0.5)), axis });
  };
  const rivet = (p, n, r = 0.0022, mat = BRASS) =>
    K.add(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), mat, { p, axis: n, cast: false });
  const tube = (pts, r, mat, o = {}) => {
    const c = new THREE.CatmullRomCurve3(pts.map(toV), false, 'centripetal');
    return K.add(new THREE.TubeGeometry(c, o.seg || 160, r, o.rseg || 10, false), mat, { ...o, axis: 'z' });
  };
  const helix = (a, b, R, turns, wire, mat, o = {}) => {
    a = toV(a); b = toV(b); const d = b.clone().sub(a), L = d.length(); d.normalize();
    const e1 = V().crossVectors(d, Math.abs(d.z) < 0.9 ? Z : X).normalize(), e2 = V().crossVectors(d, e1);
    const pts = [], N = turns * 24;
    for (let i = 0; i <= N; i++) {
      const t = i / N, th = t * turns * Math.PI * 2;
      const rr = R * (i < 12 || i > N - 12 ? 0.85 : 1);
      pts.push(a.clone().add(d.clone().multiplyScalar(t * L)).add(e1.clone().multiplyScalar(Math.cos(th) * rr)).add(e2.clone().multiplyScalar(Math.sin(th) * rr)));
    }
    const c = new THREE.CatmullRomCurve3(pts);
    return K.add(new THREE.TubeGeometry(c, N * 2, wire, 8, false), mat, { ...o, axis: 'z' });
  };
  const ring = (p, axis, R, r, mat, o = {}) => K.torus(R, r, mat, { p, axis, rseg: 14, seg: 48, ...o });

  // ---- yerleşim ----
  const B = V(0, 0.06, 0);                 // taban merkezi
  const P0 = V(0, 0.06, 0.088);            // alt eklem
  const P1 = V(0, 0.135, 0.395);           // dirsek
  const P2 = V(0, -0.115, 0.465);          // baş eklemi
  const d = V(0, -0.36, -1).normalize();   // abajur ekseni (aşağı-ileri)

  // ==== TABAN ====
  // keçe ayak
  lathe([[0, 0.0], [0.1, 0.0], [0.1, 0.003], [0, 0.003]], FELT, { p: B });
  // bakır kaide (basamaklı)
  lathe(fillet([[0, 0.003], [0.108, 0.003], [0.108, 0.013], [0.1, 0.016], [0.093, 0.016], [0.088, 0.02], [0.07, 0.034], [0.05, 0.043], [0.034, 0.046], [0, 0.046]], 0.003), COPPER, { p: B });
  // pirinç şerit ve perçin halkası
  ring(V(B.x, B.y, 0.0085), 'z', 0.1085, 0.0028, BRASS);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, n = V(Math.cos(a), Math.sin(a), 0);
    rivet(V(B.x + n.x * 0.1085, B.y + n.y * 0.1085, 0.0085).add(n.clone().multiplyScalar(0.0022)), n, 0.0018);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i + 0.5) / 16 * Math.PI * 2, n = V(Math.cos(a), Math.sin(a), 0);
    rivet(V(B.x + n.x * 0.096, B.y + n.y * 0.096, 0.016), Z, 0.0016);
  }
  // üst pirinç göbek (döner tabla)
  lathe(fillet([[0, 0.045], [0.04, 0.045], [0.04, 0.05], [0.036, 0.054], [0, 0.054]], 0.0025), BRASS, { p: B });
  ring(V(B.x, B.y, 0.0475), 'z', 0.040, 0.0018, BRASS_D);

  // çatal (yoke) yanakları: yuvarlatılmış levhalar
  const cheek = (x) => {
    const s = new THREE.Shape();
    s.moveTo(-0.02, 0); s.lineTo(0.02, 0); s.lineTo(0.016, 0.03);
    s.absarc(0, 0.034, 0.016, -0.25, Math.PI + 0.25, false); s.lineTo(-0.02, 0);
    const g2 = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 3, curveSegments: 24 });
    g2.translate(0, 0, -0.0025);
    g2.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    K.add(g2, COPPER_D, { p: V(x, B.y, 0.053) });
  };
  cheek(0.026); cheek(-0.026);
  // alt eklem mili, somunlar
  K.cyl(0.004, 0.066, IRON, { p: P0, axis: 'x' });
  hexNut(V(0.0315, P0.y, P0.z), 'x', 0.007, 0.005); hexNut(V(-0.0315, P0.y, P0.z), V(-1, 0, 0), 0.007, 0.005);
  // alt eklem dişlisi (kola bağlı) + pinyon ve kurma kolu
  const g0 = K.gear({ teeth: 26, r: 0.03, w: 0.007, hole: 0, mat: BRASS, p: P0, axis: 'x' });
  ring(P0.clone().add(V(0.004, 0, 0)), 'x', 0.017, 0.0015, BRASS_D);
  const pin = P0.clone().add(V(0, -0.046, -0.004));
  K.gear({ teeth: 13, r: 0.0155, w: 0.007, mat: COPPER, p: pin, axis: 'x' });
  K.cyl(0.003, 0.07, IRON, { p: pin, axis: 'x' });
  hexNut(V(0.033, pin.y, pin.z), 'x', 0.0055, 0.004);
  // kurma kolu (dışarıda, -x yanında)
  K.cyl(0.009, 0.006, BRASS, { p: V(-0.037, pin.y, pin.z), axis: 'x' });
  K.bar(V(-0.04, pin.y, pin.z), V(-0.04, pin.y - 0.012, pin.z - 0.018), 0.0022, BRASS);
  K.cyl(0.004, 0.014, { color: '#3a1f14', rough: 0.45, clearcoat: 0.6 }, { p: V(-0.047, pin.y - 0.012, pin.z - 0.018), axis: 'x' });
  // pinyon yatağı (dayanak)
  K.bar(V(0.029, pin.y, pin.z), V(0.029, pin.y + 0.004, 0.05), 0.0025, COPPER_D);
  K.bar(V(-0.029, pin.y, pin.z), V(-0.029, pin.y + 0.004, 0.05), 0.0025, COPPER_D);

  // manometre (ön, kameraya dönük)
  {
    const h = V(0.5, -0.86, 0).normalize();
    const n = h.clone().multiplyScalar(0.62).add(V(0, 0, 0.78)).normalize();
    const c = B.clone().add(h.clone().multiplyScalar(0.068)).add(V(0, 0, 0.033));
    const q = new THREE.Quaternion().setFromUnitVectors(Z, n);
    const lp = (x, y, z) => c.clone().add(V(x, y, z).applyQuaternion(q));
    lathe(fillet([[0, -0.006], [0.0195, -0.006], [0.0205, 0.0], [0.0205, 0.004], [0.017, 0.006], [0.0165, 0.003], [0, 0.003]], 0.0012), BRASS, { p: c, dir: n });
    lathe([[0, 0.0032], [0.0166, 0.0032]], FACE, { p: c, dir: n });
    // kadran çizgileri ve ibre
    for (let i = 0; i <= 10; i++) {
      const a = (-135 + i * 27) * Math.PI / 180, L = i % 5 ? 0.0028 : 0.0045;
      const u = V(Math.sin(a), Math.cos(a), 0);
      K.bar(lp(u.x * 0.0145, u.y * 0.0145, 0.0035), lp(u.x * (0.0145 - L), u.y * (0.0145 - L), 0.0035), i % 5 ? 0.00035 : 0.0005, { color: '#1a1410', rough: 0.6 }, { cast: false });
    }
    const a = 40 * Math.PI / 180, u = V(Math.sin(a), Math.cos(a), 0);
    K.bar(lp(-u.x * 0.003, -u.y * 0.003, 0.0042), lp(u.x * 0.0128, u.y * 0.0128, 0.0042), 0.0005, { color: '#8a1d12', rough: 0.4 }, { cast: false, r2: 0.0001 });
    // kırmızı sınır yayı
    K.torus(0.0125, 0.0006, { color: '#9a2414', rough: 0.5 }, { p: lp(0, 0, 0.0034), axis: n, arc: 0.7, rot: undefined, cast: false });
    K.add(new THREE.SphereGeometry(0.0013, 12, 6), BRASS, { p: lp(0, 0, 0.0042) });
    // cam
    K.add(new THREE.SphereGeometry(0.0168, 32, 8, 0, Math.PI * 2, 0, 0.5).rotateX(Math.PI / 2).translate(0, 0, -0.012), { color: '#ffffff', opacity: 0.12, rough: 0.02, clearcoat: 1 }, { p: c.clone().add(n.clone().multiplyScalar(0.0012)), axis: n });
  }

  // ==== ALT KOL ====
  const armRods = (a, b, half, r, mat) => {
    for (const s of [-1, 1]) K.bar(V(s * half, a.y, a.z), V(s * half, b.y, b.z), r, mat, { seg: 20 });
  };
  const u1 = P1.clone().sub(P0).normalize();
  armRods(P0, P1, 0.0155, 0.0052, BRASS);
  // kol uç göbekleri
  for (const s of [-1, 1]) for (const P of [P0, P1]) K.cyl(0.0085, 0.006, COPPER, { p: V(s * 0.0155, P.y, P.z), axis: 'x' });
  // ara bağlantı kelepçeleri
  for (const t of [0.33, 0.66]) {
    const p = P0.clone().lerp(P1, t);
    K.bar(V(-0.0165, p.y, p.z), V(0.0165, p.y, p.z), 0.0028, COPPER_D);
    for (const s of [-1, 1]) ring(V(s * 0.0155, p.y, p.z), u1, 0.0055, 0.0016, COPPER);
  }
  // yaylar (iki yanda, alt kolun altında)
  {
    const nrm = V().crossVectors(X, u1).normalize(); // kolun "üstü"
    for (const s of [-1, 1]) {
      const a = V(s * 0.0155, B.y - 0.02, 0.07), b = P0.clone().lerp(P1, 0.58).add(nrm.clone().multiplyScalar(-0.012)); b.x = s * 0.0155;
      const a2 = a.clone().add(b.clone().sub(a).normalize().multiplyScalar(0.012)), b2 = b.clone().sub(b.clone().sub(a).normalize().multiplyScalar(0.012));
      helix(a2, b2, 0.0042, 26, 0.0008, COPPER);
      // yay kancaları
      K.bar(a, a2, 0.0009, COPPER); K.bar(b, b2, 0.0009, COPPER);
      K.add(new THREE.SphereGeometry(0.0025, 12, 8), BRASS, { p: b });
    }
    // alt bağlantı pimi
    K.cyl(0.0022, 0.038, BRASS_D, { p: V(0, B.y - 0.02, 0.07), axis: 'x' });
  }

  // ==== DİRSEK ====
  K.gear({ teeth: 24, r: 0.027, w: 0.006, mat: COPPER, p: P1, axis: 'x' });
  ring(P1.clone().add(V(0.0035, 0, 0)), 'x', 0.014, 0.0015, BRASS);
  K.cyl(0.0042, 0.06, IRON, { p: P1, axis: 'x' });
  hexNut(V(0.0215, P1.y, P1.z), 'x', 0.0072, 0.005); hexNut(V(-0.0215, P1.y, P1.z), V(-1, 0, 0), 0.0072, 0.005);
  // dirsekte ikinci (aracı) dişli: alt kola bağlı pirinç pinyon
  {
    const c = P1.clone().sub(u1.clone().multiplyScalar(0.0395));
    K.gear({ teeth: 11, r: 0.0122, w: 0.005, mat: BRASS, p: c, axis: 'x' });
    K.cyl(0.0025, 0.036, IRON, { p: c, axis: 'x' });
    for (const sx of [-1, 1]) K.add(new THREE.SphereGeometry(0.0028, 12, 8), BRASS, { p: V(sx * 0.019, c.y, c.z) });
  }
  // kelebek vida (sıkma kolu, +x yanında)
  {
    const c = V(0.03, P1.y, P1.z);
    K.cyl(0.004, 0.012, BRASS, { p: c, axis: 'x' });
    const w = new THREE.SphereGeometry(0.0075, 20, 12); w.scale(0.35, 1, 0.55);
    K.add(w, BRASS, { p: c.clone().add(V(0.006, 0, 0.008)) });
    K.add(w.clone(), BRASS, { p: c.clone().add(V(0.006, 0, -0.008)) });
  }

  // ==== ÜST KOL + KARŞI AĞIRLIK ====
  const u2 = P2.clone().sub(P1).normalize();
  const Pc = P1.clone().sub(u2.clone().multiplyScalar(0.085));
  armRods(Pc, P2, 0.0095, 0.0038, BRASS);
  for (const s of [-1, 1]) K.cyl(0.0072, 0.005, COPPER, { p: V(s * 0.0095, P2.y, P2.z), axis: 'x' });
  for (const t of [0.4, 0.75]) {
    const p = P1.clone().lerp(P2, t);
    K.bar(V(-0.011, p.y, p.z), V(0.011, p.y, p.z), 0.0024, COPPER_D);
  }
  // karşı ağırlık: pirinç silindir, tırtıllı bilezikler
  {
    const c = Pc.clone().sub(u2.clone().multiplyScalar(0.012));
    lathe(fillet([[0.004, -0.03], [0.016, -0.03], [0.019, -0.027], [0.019, 0.027], [0.016, 0.03], [0.004, 0.03]], 0.003), BRASS, { p: c, dir: u2 });
    for (const z of [-0.018, 0, 0.018]) ring(c.clone().add(u2.clone().multiplyScalar(z)), u2, 0.0193, 0.0016, COPPER);
    hexNut(c.clone().sub(u2.clone().multiplyScalar(0.03)), u2.clone().negate(), 0.006, 0.004, IRON);
  }

  // ==== BAŞ EKLEMİ ====
  K.gear({ teeth: 16, r: 0.017, w: 0.005, mat: COPPER, p: P2, axis: 'x' });
  K.cyl(0.0035, 0.034, IRON, { p: P2, axis: 'x' });
  hexNut(V(0.0145, P2.y, P2.z), 'x', 0.0058, 0.004); hexNut(V(-0.0145, P2.y, P2.z), V(-1, 0, 0), 0.0058, 0.004);
  // çatal: eklemden abajur boynuna iki kısa kol
  const S0 = P2.clone().add(d.clone().multiplyScalar(0.03)); // abajur tepe
  for (const s of [-1, 1]) K.bar(V(s * 0.0125, P2.y, P2.z), V(s * 0.0125, S0.y, S0.z).add(d.clone().multiplyScalar(0.006)), 0.003, COPPER_D);
  K.bar(V(-0.013, S0.y, S0.z), V(0.013, S0.y, S0.z), 0.0035, COPPER_D);

  // ==== ABAJUR ====
  // dış bakır kabuk (çan profili) + kıvrık ağız
  const shadeProf = [];
  const L = 0.1, R0 = 0.024, R1 = 0.074;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, z = 0.01 + t * L;
    const r = R0 + (R1 - R0) * Math.pow(t, 1.9) + 0.006 * Math.sin(Math.PI * t);
    shadeProf.push([r, z]);
  }
  // kubbe tepe
  const top = [];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; top.push([R0 * Math.sin(a), 0.01 - 0.012 * Math.cos(a)]); }
  lathe([...top, ...shadeProf], COPPER, { p: S0, dir: d, seg: 96 });
  // iç emaye (ters sıra → normaller içe)
  lathe([...shadeProf.map(([r, z]) => [r - 0.0016, z])].reverse(), ENAMEL, { p: S0, dir: d, seg: 96, cast: false });
  // ağız kıvrımı (pirinç boru)
  ring(S0.clone().add(d.clone().multiplyScalar(0.01 + L)), d, R1 + 0.0005, 0.0032, BRASS, { seg: 96 });
  // tepe topuzu
  lathe(fillet([[0, -0.008], [0.006, -0.008], [0.008, -0.004], [0.006, 0.0], [0, 0.0]], 0.002), BRASS, { p: S0.clone().sub(d.clone().multiplyScalar(0.0015)), dir: d });
  // boyun bileziği ve havalandırma delikleri
  ring(S0.clone().add(d.clone().multiplyScalar(0.012)), d, R0 + 0.0012, 0.0026, BRASS);
  ring(S0.clone().add(d.clone().multiplyScalar(0.05)), d, R0 + 0.006 * Math.sin(Math.PI * 0.3) + (R1 - R0) * Math.pow(0.296, 1.9) + 0.0008, 0.0018, BRASS);
  {
    // perçin halkası (ağza yakın) ve dikey dikiş
    const q = new THREE.Quaternion().setFromUnitVectors(Z, d);
    const at = (r, z, a) => S0.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, z).applyQuaternion(q));
    const nOut = (a, slope = 0.5) => V(Math.cos(a), Math.sin(a), -slope).normalize().applyQuaternion(q);
    const zr = 0.01 + L * 0.86, tr = 0.86, rr = R0 + (R1 - R0) * Math.pow(tr, 1.9) + 0.006 * Math.sin(Math.PI * tr);
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; rivet(at(rr + 0.0003, zr, a), nOut(a, 0.6), 0.0017); }
    // dikiş: ön yüzde dikey perçin sırası
    for (let i = 0; i < 7; i++) {
      const t = 0.18 + i * 0.1, z = 0.01 + t * L, r = R0 + (R1 - R0) * Math.pow(t, 1.9) + 0.006 * Math.sin(Math.PI * t);
      const a = -Math.PI / 2 + 0.55;
      rivet(at(r + 0.0002, z, a), nOut(a, 0.4), 0.0014);
    }
    // havalandırma yarıkları: boyuna yakın küçük kabartı lamelleri
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, t = 0.12, z = 0.01 + t * L, r = R0 + (R1 - R0) * Math.pow(t, 1.9) + 0.006 * Math.sin(Math.PI * t);
      const g = new THREE.CapsuleGeometry(0.0016, 0.007, 4, 10); // y ekseninde
      const o = K.add(g, IRON, { p: at(r - 0.0004, z + 0.006, a) });
      const ax = V(0, 0, 1).applyQuaternion(q);
      o.quaternion.setFromUnitVectors(V(0, 1, 0), ax.clone().add(nOut(a, 0).multiplyScalar(0.15)).normalize());
    }
  }

  // ==== DUY + EDISON AMPULÜ ====
  const SK = S0.clone().add(d.clone().multiplyScalar(0.012));
  lathe(fillet([[0, 0], [0.013, 0], [0.0135, 0.004], [0.0135, 0.026], [0.012, 0.028], [0.0105, 0.03], [0, 0.03]], 0.0015), BRASS, { p: SK, dir: d });
  for (const z of [0.008, 0.014, 0.02]) ring(SK.clone().add(d.clone().multiplyScalar(z)), d, 0.0136, 0.0009, BRASS_D);
  // vida dişi (bakır helis)
  helix(SK.clone().add(d.clone().multiplyScalar(0.029)), SK.clone().add(d.clone().multiplyScalar(0.043)), 0.0118, 5, 0.0012, { color: '#c08a50', metal: 0.75, rough: 0.3 });
  K.cyl(0.0115, 0.015, { color: '#a9815a', metal: 0.7, rough: 0.35 }, { p: SK.clone().add(d.clone().multiplyScalar(0.036)), axis: d });
  // cam (ST64 profili)
  const BG = SK.clone().add(d.clone().multiplyScalar(0.043));
  const bulb = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30, z = t * 0.105;
    let r;
    if (z < 0.022) r = 0.0118 + (0.0175 - 0.0118) * (z / 0.022) ** 1.4;
    else { const u = (z - 0.022) / 0.083; r = 0.0175 + 0.0145 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62); }
    if (z > 0.07) { const u = (z - 0.07) / 0.035; r = r * Math.sqrt(Math.max(0, 1 - u * u)); }
    bulb.push([r, z]);
  }
  bulb[bulb.length - 1][0] = 0;
  lathe(bulb, GLASS, { p: BG, dir: d, seg: 64 });
  // iç sap ve filaman tutucuları
  const q = new THREE.Quaternion().setFromUnitVectors(Z, d);
  const bp = (x, y, z) => BG.clone().add(V(x, y, z).applyQuaternion(q));
  K.bar(bp(0, 0, 0.004), bp(0, 0, 0.05), 0.0018, { color: '#f4ead8', opacity: 0.45, rough: 0.1 }, { r2: 0.0012, cast: false });
  // "kafes" filaman: tepe ve alt halka arasında ışıyan zikzak
  const NF = 8, fil = [];
  for (let i = 0; i <= NF * 2; i++) {
    const a = i / (NF * 2) * Math.PI * 2, top = i % 2 === 0;
    fil.push(bp(Math.cos(a) * (top ? 0.0055 : 0.0115), Math.sin(a) * (top ? 0.0055 : 0.0115), top ? 0.05 : 0.066));
  }
  const fc = new THREE.CatmullRomCurve3(fil, true, 'catmullrom', 0.1);
  K.add(new THREE.TubeGeometry(fc, 400, 0.0007, 6, true), FIL, { cast: false, axis: 'z' });
  for (let i = 0; i < NF; i++) {
    const a = i / NF * Math.PI * 2;
    K.bar(bp(0, 0, 0.05), bp(Math.cos(a) * 0.0055, Math.sin(a) * 0.0055, 0.05), 0.00025, { color: '#bbbbbb', metal: 0.8, rough: 0.3 }, { cast: false });
    K.bar(bp(0, 0, 0.068), bp(Math.cos(a + Math.PI / NF) * 0.0115, Math.sin(a + Math.PI / NF) * 0.0115, 0.066), 0.00025, { color: '#bbbbbb', metal: 0.8, rough: 0.3 }, { cast: false });
  }
  K.bar(bp(0, 0, 0.05), bp(0, 0, 0.068), 0.0006, { color: '#f4ead8', opacity: 0.5, rough: 0.1 }, { cast: false });
  // ışıyan çekirdek (ampulün sıcak hâlesi)
  K.add(new THREE.SphereGeometry(0.0125, 24, 16), { color: '#000000', emissive: '#ff9c3e', emissiveStrength: 0.9, opacity: 0.35, blend: 'add', specular: 0.02 }, { p: bp(0, 0, 0.058), cast: false });

  // ==== TEL KAFES (ampul koruyucu) ====
  {
    const qd = new THREE.Quaternion().setFromUnitVectors(Z, d);
    const mz = 0.01 + L; // ağız düzlemi (S0'dan)
    const at = (r, z, a) => S0.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, z).applyQuaternion(qd));
    const tipZ = 0.012 + 0.043 + 0.105; // ampul ucunun biraz altı
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.26, pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, z = mz + (tipZ + 0.008 - mz) * Math.sin(t * Math.PI / 2), r = (R1 - 0.004) * Math.cos(t * Math.PI / 2) + 0.004 * (1 - t);
        pts.push(at(Math.max(r, 0.0001), z, a));
      }
      tube(pts, 0.0011, BRASS, { seg: 48, rseg: 6 });
    }
    // ara halka
    const zr = mz + (tipZ + 0.008 - mz) * Math.sin(0.5 * Math.PI / 2), rr = (R1 - 0.004) * Math.cos(0.5 * Math.PI / 2) + 0.002;
    ring(S0.clone().add(d.clone().multiplyScalar(zr)), d, rr, 0.0011, BRASS, { seg: 64 });
    K.add(new THREE.SphereGeometry(0.003, 12, 8), BRASS, { p: S0.clone().add(d.clone().multiplyScalar(tipZ + 0.008)) });
  }

  // ==== IŞIKLAR ====
  const LP = bp(0, 0, 0.06);
  // NOT: Biçim'de spot ışığın three.js çocuğu yerel (0,0,1)'de durur (SpotLight yapıcısı position = DEFAULT_UP),
  // yani gerçek ışık nesnenin 1 m gerisindedir. Telafi: nesneyi ekseni boyunca 1 m ileri koy.
  const SP = api.light('spot', { name: 'Lamba ışığı', power: 45, color: '#ffb468', p: LP.clone().toArray(), /* 1 m telafi kaldırıldı (hata düzeltildi) */ target: LP.clone().add(d.clone().multiplyScalar(2)).toArray(), angle: 80, blend: 0.6, shadow: true, radius: 0.02 });
  api.light('point', { name: 'Ampul parıltısı', power: 0.6, color: '#ffa04a', shadow: false, radius: 0.006, p: bp(0, 0, 0.035).toArray() });   // ışın izleyicide küçük yarıçap: 0,1 m'lik küre çevresindeki parçalarda parıltı noktaları yapıyordu

  // ==== KABLO (örgülü kumaş) ====
  {
    const off = (p, dz, dx = 0) => V(p.x + dx, p.y, p.z + dz);
    const c1 = [
      S0.clone().sub(d.clone().multiplyScalar(0.012)).add(V(0, 0.01, 0.004)),
      off(P2, 0.016, 0).add(V(0, 0.02, 0)),
      off(P1.clone().lerp(P2, 0.7), -0.016),
      off(P1.clone().lerp(P2, 0.3), -0.018),
      P1.clone().add(V(0, -0.028, -0.02)),
      P1.clone().add(V(0, -0.02, -0.04)),
      off(P0.clone().lerp(P1, 0.7), 0, 0).add(V(0, -0.018, 0)),
      off(P0.clone().lerp(P1, 0.4), 0, 0).add(V(0, -0.02, 0)),
      V(0, B.y + 0.012, 0.072), V(0, B.y + 0.03, 0.056), V(0, B.y + 0.045, 0.047),
    ];
    tube(c1, 0.0028, CABLE, { seg: 320 });
    // kablo kelepçeleri
    for (const t of [0.4, 0.75]) {
      const p = P1.clone().lerp(P2, t);
      ring(off(p, -0.009), u2, 0.0042, 0.0011, BRASS);
    }
    // tabandan çıkan kablo: arka kenardan rakorla çıkıp masa üstünde kıvrılır
    const E = V(0, B.y + 0.108, 0.01);
    lathe(fillet([[0, -0.012], [0.006, -0.012], [0.006, 0.0], [0.0045, 0.006], [0.0045, 0.012], [0, 0.012]], 0.001), BRASS, { p: E.clone().add(V(0, 0.002, 0)), dir: V(0, 1, 0) });
    tube([E.clone().add(V(0, 0.01, 0)), V(0.008, B.y + 0.15, 0.0045), V(0.05, B.y + 0.2, 0.003), V(0.12, B.y + 0.22, 0.003), V(0.2, B.y + 0.3, 0.003), V(0.24, B.y + 0.42, 0.003)], 0.0028, CABLE, { seg: 200 });
    // ayrıca tabandaki anahtar (döner şalter, -x yan)
    const sw = B.clone().add(V(-0.074, -0.04, 0.03));
    const n = V(-0.074, -0.04, 0).normalize().multiplyScalar(0.6).add(V(0, 0, 0.8)).normalize();
    lathe(fillet([[0, 0], [0.008, 0], [0.008, 0.004], [0.006, 0.006], [0, 0.006]], 0.001), BRASS, { p: sw, dir: n });
    K.add(new THREE.BoxGeometry(0.003, 0.013, 0.007), { color: '#2a1810', rough: 0.4, clearcoat: 0.8 }, { p: sw.clone().add(n.clone().multiplyScalar(0.009)), axis: n, rot: undefined });
  }
}
