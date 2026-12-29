// Yarışma 04 — "Comet" masa lambası: 1950'ler retro, pastel boyalı metal, yuvarlak hatlar, krom ayrıntılar.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const UP = V(0, 1, 0);

  // ---- malzemeler ----
  const M = {
    mint: { color: '#5fbca0', metal: 0.2, rough: 0.38, clearcoat: 0.45, clearcoatRough: 0.2, surf: { type: 'paint', dust: 0.15, scale: 1 } },
    cream: { color: '#e9dcc0', metal: 0.05, rough: 0.4, clearcoat: 0.35, clearcoatRough: 0.2 },
    chrome: { color: '#9aa0a8', metal: 1, rough: 0.2, surf: { type: 'chrome' } },
    satin: { color: '#c9ced4', metal: 0.85, rough: 0.25 },
    rubber: { color: '#1d1c1b', rough: 0.85, specular: 0.25, surf: { type: 'rubber' } },
    cable: { color: '#5a2624', rough: 0.75, specular: 0.3, sheen: 0.6, sheenColor: '#c9706a', surf: { type: 'fabric', scale: 3 } },
    bulb: { color: '#ffffff', emissive: '#ffd08a', emissiveStrength: 3.2, rough: 0.3 },
  };

  // kök: yerel +x = lambanın uzandığı yön
  const kok = api.empty({ name: 'Lamba', rot: [0, 0, -72] });
  let nid = 0;
  const add = (geo, mat, name, o = {}) => {
    geo.computeVertexNormals();
    return api.raw(geo, { name: name || `p${nid++}`, parent: o.parent || kok, castShadow: o.cast ?? true, ...mat });
  };
  // y ekseni boyunca kurulmuş geometriyi dir yönüne çevirip origin'e taşı
  const orient = (geo, origin, dir) => {
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
    geo.translate(origin.x, origin.y, origin.z);
    return geo;
  };
  // pürüzsüz lathe profili (Catmull-Rom ile sıklaştırılmış)
  const lathe = (pts, seg = 72, n = 64) => {
    if (pts[0][1] > pts[pts.length - 1][1]) pts = pts.slice().reverse();   // normaller dışa baksın
    const c = new THREE.SplineCurve(pts.map(([r, h]) => V2(r, h)));
    return new THREE.LatheGeometry(c.getPoints(n).map(p => V2(Math.max(0, p.x), p.y)), seg);
  };
  const cyl = (r, len, origin, dir, mat, name, seg = 40, r2 = r) =>
    add(orient(new THREE.CylinderGeometry(r2, r, len, seg, 1), origin, dir), mat, name);
  const capsule = (a, b, r, mat, name) => {
    const d = b.clone().sub(a);
    const g = new THREE.CapsuleGeometry(r, d.length(), 8, 24);
    return add(orient(g, a.clone().add(b).multiplyScalar(0.5), d), mat, name);
  };
  const sphere = (r, p, mat, name) => add(new THREE.SphereGeometry(r, 32, 16).translate(p.x, p.y, p.z), mat, name);
  const torus = (R, r, origin, dir, mat, name, seg = 64) =>
    add(orient(new THREE.TorusGeometry(R, r, 16, seg).rotateX(Math.PI / 2), origin, dir), mat, name);
  const tube = (pts, r, mat, name, n = 200) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 12, false), mat, name);

  // ---- taban: kubbe biçimli döküm gövde ----
  const BR = 0.118;
  add(orient(lathe([[0, 0], [0.11, 0], [0.114, 0.003], [0.114, 0.007]], 72, 16), V(), V(0, 0, 1)), M.rubber, 'Lastik ayak');
  const baseProf = [[0.0, 0.068], [0.025, 0.0672], [0.055, 0.061], [0.085, 0.046], [0.105, 0.028], [0.116, 0.015], [0.118, 0.010], [0.116, 0.007]];
  add(orient(lathe(baseProf), V(), V(0, 0, 1)), M.mint, 'Taban kubbesi');
  const domePts = new THREE.SplineCurve(baseProf.map(([r, h]) => V2(r, h))).getPoints(200);
  const domeZ = r => { let best = domePts[0]; for (const p of domePts) if (Math.abs(p.x - r) < Math.abs(best.x - r)) best = p; return best.y; };
  torus(0.1175, 0.0032, V(0, 0, 0.0095), V(0, 0, 1), M.chrome, 'Taban krom halkası', 96);
  // yatay krom şerit (kubbe üzerinde ikinci ince çizgi)
  for (const r of [0.084, 0.092, 0.100]) torus(r, 0.0013, V(0, 0, domeZ(r) + 0.0004), V(0, 0, 1), M.chrome, 'Taban şeridi', 96);

  // anahtar: kubbenin önünde krom yuva + krem düğme
  {
    const a = V(0.075, 0, domeZ(0.075) - 0.002), n = V(0.5, 0, 0.87).normalize();
    cyl(0.011, 0.008, a, n, M.chrome, 'Anahtar yuvası');
    torus(0.011, 0.0018, a.clone().addScaledVector(n, 0.004), n, M.chrome, 'Anahtar kenarı', 40);
    add(orient(lathe([[0, 0.009], [0.004, 0.0088], [0.007, 0.007], [0.0078, 0.004], [0.0078, 0]], 40, 24), a.clone().addScaledVector(n, 0.003), n), M.cream, 'Anahtar düğmesi');
  }

  // ---- gövde boynu ve alt mafsal (yoke) ----
  const P0 = V(-0.03, 0, 0.106);           // alt kol mafsalı
  add(orient(lathe([[0.024, 0], [0.023, 0.006], [0.015, 0.012], [0.012, 0.022], [0.012, 0.028]], 48, 24), V(-0.03, 0, domeZ(0.03) - 0.004), V(0, 0, 1)), M.chrome, 'Boyun');
  // çatal: iki yuvarlak plaka
  for (const s of [-1, 1]) {
    const g = new THREE.CapsuleGeometry(0.012, 0.022, 8, 24);
    add(orient(g, V(-0.03, s * 0.026, 0.095), V(0, 0, 1)), M.chrome, "Çatal");
  }
  for (const s of [-1, 1]) for (const dz of [-0.008]) {
    add(orient(lathe([[0, 0.0016], [0.0018, 0.0014], [0.0026, 0.0006], [0.0027, 0]], 24, 8), V(-0.03, s * 0.0385, 0.095 + dz), V(0, s, 0)), M.chrome, 'Vida');
  }
  add(orient(new THREE.CylinderGeometry(0.014, 0.014, 0.046, 32), V(-0.03, 0, 0.088), V(0, 0, 1)), M.chrome, 'Çatal köprü');
  cyl(0.0035, 0.064, P0, V(0, 1, 0), M.satin, 'Alt aks');
  for (const s of [-1, 1]) {
    add(orient(lathe([[0, 0.006], [0.005, 0.0058], [0.008, 0.004], [0.0085, 0]], 32, 16), P0.clone().add(V(0, s * 0.032, 0)), V(0, s, 0)), M.chrome, 'Aks başlığı');
  }

  // ---- kollar ----
  const L1 = 0.30, L2 = 0.29;
  const a1 = THREE.MathUtils.degToRad(102), a2 = THREE.MathUtils.degToRad(-14);
  const P1 = P0.clone().add(V(Math.cos(a1) * L1, 0, Math.sin(a1) * L1));   // dirsek
  const P2 = P1.clone().add(V(Math.cos(a2) * L2, 0, Math.sin(a2) * L2));   // baş mafsalı
  const ROD = 0.0062, GAP = 0.018;
  const arm = (A, B, label) => {
    const d = B.clone().sub(A).normalize();
    for (const s of [-1, 1]) {
      const off = V(0, s * GAP, 0);
      const a = A.clone().add(off).addScaledVector(d, 0.016), b = B.clone().add(off).addScaledVector(d, -0.016);
      capsule(a, b, ROD, M.mint, label + ' çubuk');
      // krom yüksükler
      for (const [p, k] of [[a, 1], [b, -1]]) cyl(ROD + 0.0012, 0.014, p.clone().addScaledVector(d, k * 0.004), d, M.chrome, label + ' yüksük', 32);
    }
    // ara bağlantı köprüsü (ortada)
    const m = A.clone().lerp(B, 0.5);
    add(orient(new THREE.CapsuleGeometry(0.0045, 2 * GAP, 6, 16), m, V(0, 1, 0)), M.chrome, label + ' köprü');
  };
  arm(P0, P1, 'Alt kol');
  arm(P1, P2, 'Üst kol');

  // dirsek: iki kol ucunu birleştiren krom göbek + kelebek somun
  const hub = (P, r, name) => {
    for (const s of [-1, 1]) {
      add(orient(lathe([[0, 0.0045], [r * 0.7, 0.0044], [r, 0.0028], [r, -0.0028], [r * 0.7, -0.0044], [0, -0.0045]], 48, 24), P.clone().add(V(0, s * GAP, 0)), V(0, 1, 0)), M.chrome, name + ' göbek');
    }
    cyl(0.0035, 2 * GAP + 0.022, P, V(0, 1, 0), M.satin, name + ' aks');
  };
  hub(P1, 0.0125, 'Dirsek');
  // krem bakalit sıkma topuzları (dış yan, +y): tırtıllı kenar + krom göbek
  const knob = (P, R, name) => {
    const n = V(0, 1, 0), k = P.clone().add(V(0, GAP + 0.0045, 0));
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, h = t * 0.012; pts.push([R * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * (1 - 0.35 * Math.pow(t, 3)), h]); }
    pts.unshift([0, 0]); pts.push([0, 0.0122]);
    const g = lathe(pts, 96, 120);
    // tırtıl: yarıçapı açıya göre dalgalandır
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = pa.getZ(i), y = pa.getY(i), r = Math.hypot(x, z);
      if (r < 1e-5 || y < 0.002 || y > 0.008) continue;
      const a = Math.atan2(z, x), f = 1 - 0.06 * Math.pow(Math.abs(Math.cos(a * 12)), 6);
      pa.setX(i, x * f); pa.setZ(i, z * f);
    }
    add(orient(g, k, n), M.cream, name + ' topuz');
    add(orient(lathe([[0, 0.0035], [0.003, 0.003], [0.0042, 0.0012], [0.0044, 0]], 32, 16), k.clone().addScaledVector(n, 0.0115), n), M.chrome, name + ' topuz başı');
  };
  knob(P1, 0.0135, 'Dirsek');
  knob(P2, 0.011, 'Baş');
  hub(P2, 0.011, 'Baş mafsalı');

  // ---- yaylar (alt kolu dengeleyen iki helezon yay) ----
  const spring = (A, B, R, turns, wire, name) => {
    const d = B.clone().sub(A), L = d.length(); d.normalize();
    const u = V(0, 1, 0).cross(d).normalize(); if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
    const w = d.clone().cross(u).normalize();
    const pts = [], N = turns * 24;
    const hook = 0.012;
    pts.push(A.clone());
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = t * turns * Math.PI * 2;
      pts.push(A.clone().addScaledVector(d, hook + t * (L - 2 * hook)).addScaledVector(u, Math.cos(ang) * R).addScaledVector(w, Math.sin(ang) * R));
    }
    pts.push(B.clone());
    tube(pts, wire, M.chrome, name, N * 4);
  };
  for (const s of [-1, 1]) {
    const yOff = s * (GAP + 0.011);
    const A = V(-0.047, yOff, 0.094);
    const d1 = V(Math.cos(a1), 0, Math.sin(a1));
    const B = P0.clone().addScaledVector(d1, 0.17).add(V(0, yOff, 0)).add(V(-0.006, 0, 0));
    spring(A, B, 0.0045, 22, 0.0011, 'Yay');
    // yay askı pimleri
    sphere(0.0022, A, M.chrome, 'Yay pimi');
    cyl(0.0018, Math.abs(yOff) - GAP + 0.004, P0.clone().addScaledVector(d1, 0.17).add(V(-0.006, s * (GAP + 0.004), 0)), V(0, 1, 0), M.chrome, 'Yay pimi');
  }

  // ---- başlık: çan biçimli abajur ----
  const hd = V(Math.cos(THREE.MathUtils.degToRad(-72)), 0, Math.sin(THREE.MathUtils.degToRad(-72))); // abajur ekseni
  // baş mafsalından abajura kısa krom boyun (yukarı-geri)
  const S0 = P2.clone().add(V(0.004, 0, -0.012));               // abajurun arka tepesi
  const back = S0.clone().addScaledVector(hd, -0.0);
  // dış kabuk profili: (yarıçap, eksen boyunca)
  const prof = [[0.0, 0.0], [0.022, 0.002], [0.036, 0.010], [0.043, 0.024], [0.045, 0.045], [0.047, 0.07], [0.054, 0.10], [0.068, 0.128], [0.085, 0.148], [0.094, 0.156]];
  const shadeO = back.clone().addScaledVector(hd, 0.006);
  add(orient(lathe(prof, 96, 80), shadeO, hd), M.mint, 'Abajur');
  const inner = prof.slice(2).map(([r, h]) => [Math.max(0, r - 0.0022), h + 0.0015]);
  inner.unshift([0.0, 0.006], [0.02, 0.008]);
  add(orient(lathe(inner, 96, 80), shadeO, hd), { ...M.cream, emissive: '#ffd9a0', emissiveStrength: 0.15 }, 'Abajur içi');
  // ağız: yuvarlatılmış krom kenar
  const mouthP = shadeO.clone().addScaledVector(hd, 0.157);
  torus(0.0932, 0.0028, mouthP, hd, M.chrome, 'Abajur krom kenarı', 128);
  // bel bandı (krom) ve arka krom kubbe kapak
  torus(0.0458, 0.0019, shadeO.clone().addScaledVector(hd, 0.058), hd, M.chrome, 'Bel bandı', 96);
  torus(0.0462, 0.0013, shadeO.clone().addScaledVector(hd, 0.050), hd, M.chrome, 'Bel bandı 2', 96);
  add(orient(lathe([[0, -0.004], [0.012, -0.0035], [0.02, -0.001], [0.024, 0.003], [0.0235, 0.006]], 64, 24), shadeO.clone().addScaledVector(hd, 0.002), hd), M.chrome, 'Arka kapak');
  // finial (roket ucu)
  add(orient(lathe([[0, 0.022], [0.003, 0.019], [0.0055, 0.01], [0.006, 0.003], [0.0075, 0]], 32, 24), shadeO.clone().addScaledVector(hd, -0.004), hd.clone().negate()), M.chrome, 'Uç');

  // baş mafsalından abajura bağlantı kolu (krom kulak)
  {
    const side = V(0, 1, 0);
    const tgt = shadeO.clone().addScaledVector(hd, 0.03);
    for (const s of [-1, 1]) {
      const a = P2.clone().add(V(0, s * GAP, 0));
      const b = tgt.clone().add(V(0, s * 0.03, 0));
      // abajur yüzeyine değsin
      capsule(a, b, 0.0035, M.chrome, 'Başlık kulağı');
    }
  }

  // ---- ampul + ışık ----
  const bulbC = shadeO.clone().addScaledVector(hd, 0.085);
  add(orient(lathe([[0.012, 0], [0.013, 0.006], [0.012, 0.014], [0.0125, 0.02]], 32, 16), shadeO.clone().addScaledVector(hd, 0.03), hd), M.satin, 'Duy');
  add(orient(lathe([[0.008, 0.0], [0.012, 0.01], [0.022, 0.028], [0.024, 0.042], [0.018, 0.058], [0.0, 0.064]], 48, 40), shadeO.clone().addScaledVector(hd, 0.05), hd), M.bulb, 'Ampul', { cast: false });
  const bulbObj = api.find('Ampul'); if (bulbObj) bulbObj.castShadow = false;
  // spot: ampulün önünden masaya
  const lw = new THREE.Vector3();
  const spotP = shadeO.clone().addScaledVector(hd, 0.152);
  const toWorld = p => p.clone().applyAxisAngle(V(0, 0, 1), THREE.MathUtils.degToRad(-72));
  const sp = toWorld(spotP), tg = toWorld(spotP.clone().addScaledVector(hd, 0.5));
  const lamp = api.light('spot', { name: 'Lamba ışığı', power: 260, color: '#ffc27a', p: sp.toArray(), target: tg.toArray(), angle: 66, blend: 0.25, shadow: true, radius: 0.04 });
  // gölge kamerasının yakın düzlemi varsayılan 0,5 m: abajur ve taban ışığa daha yakın, gölge düşürmez → küçült
  const tl = lamp.userData.light; if (tl?.shadow) { tl.shadow.camera.near = 0.02; tl.shadow.camera.far = 3; tl.shadow.camera.updateProjectionMatrix(); tl.shadow.bias = -0.0002; tl.shadow.normalBias = 0.004; }
  api.light('point', { name: 'Abajur içi', power: 1.2, color: '#ffd29a', p: toWorld(shadeO.clone().addScaledVector(hd, 0.13)).toArray() });

  // ---- kumaş kaplı kablo: abajurdan kolları izleyip tabanın arkasından masaya ----
  {
    const c = [];
    c.push(shadeO.clone().addScaledVector(hd, 0.01).add(V(-0.01, 0, 0.02)));
    c.push(P2.clone().add(V(-0.02, -0.025, 0.02)));
    c.push(P2.clone().lerp(P1, 0.5).add(V(0, -0.026, 0.012)));
    c.push(P1.clone().add(V(-0.01, -0.03, 0.006)));
    c.push(P1.clone().lerp(P0, 0.4).add(V(-0.012, -0.03, 0)));
    c.push(P1.clone().lerp(P0, 0.8).add(V(-0.02, -0.03, 0)));
    c.push(V(-0.07, -0.025, 0.07));
    c.push(V(-0.10, -0.01, 0.03));
    c.push(V(-0.118, -0.005, 0.016));
    c.push(V(-0.135, 0.0, 0.004));
    c.push(V(-0.17, 0.02, 0.003));
    c.push(V(-0.24, 0.09, 0.003));
    c.push(V(-0.30, 0.20, 0.003));
    tube(c, 0.0026, M.cable, 'Kablo', 400);
    // tabandan çıkışta krom rakor (kablo burada gövdeden çıkar)
    { const g = V(-0.112, -0.004, 0.014), n = V(-0.95, -0.1, 0.3).normalize();
      add(orient(lathe([[0.0048, 0], [0.0052, 0.003], [0.0042, 0.008], [0.0036, 0.011]], 32, 16), g, n), M.chrome, 'Kablo rakoru'); }
    // kablo kelepçeleri (krom halka) kollarda
    for (const [A, B, t, s] of [[P1, P2, 0.5, -1], [P0, P1, 0.6, -1]]) {
      const p = A.clone().lerp(B, t).add(V(0, s * 0.022, 0.0));
      torus(0.0045, 0.0012, p, V(0, 1, 0), M.chrome, 'Kelepçe', 24);
    }
  }
}
