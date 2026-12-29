// Yarışma 01 — "Dökümhane": endüstriyel döküm demir ve çelik eklemli fabrika lambası.
// Döküm demir taban ve eklem göbekleri, çift çelik çubuklu alt kol, tek çelik boru üst kol, açık gergi yayları,
// boyalı sac çelik abajur (içi beyaz emaye), tel koruma kafesi, Edison ampul ve örgülü kumaş kablo.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';

export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // ---- Lamba düzlemi: s (kol düzleminde ileri), z (yukarı), w (düzleme dik) ----
  const U = V(-0.55, -0.83, 0).normalize();          // kolun uzandığı yön (ön kameraya doğru)
  const Zv = V(0, 0, 1);
  const W = V().crossVectors(Zv, U);                   // ön kameraya bakan yan
  const O = U.clone().multiplyScalar(-0.1);           // taban merkezi (lamba ortalansın)
  const P = (s, z, w = 0) => O.clone().addScaledVector(U, s).addScaledVector(Zv, z).addScaledVector(W, w);
  const D = (s, z, w = 0) => V().addScaledVector(U, s).addScaledVector(Zv, z).addScaledVector(W, w).normalize();

  // ---- Malzemeler ----
  const IRON = { color: '#2a2b2d', metal: 0.5, rough: 0.52, clearcoat: 0.12, clearcoatRough: 0.5, surf: { type: 'iron', scale: 2.5 } };
  const IRON_MACH = { color: '#8d9094', metal: 0.85, rough: 0.32, surf: { type: 'metal', scale: 4 } };  // işlenmiş döküm yüzü
  const STEEL = { color: '#b4b9be', metal: 0.9, rough: 0.24, surf: { type: 'chrome' } };
  const BOLT = { color: '#7d8186', metal: 0.85, rough: 0.38, surf: { type: 'metal', scale: 8 } };
  const PAINT = { color: '#18221d', metal: 0.1, rough: 0.55, specular: 0.6, clearcoat: 0.3, clearcoatRough: 0.25, surf: { type: 'paint', dust: 0 } };
  const ENAMEL = { color: '#ece6d8', metal: 0, rough: 0.22, clearcoat: 0.6, clearcoatRough: 0.1, emissive: '#ffb066', emissiveStrength: 0.6 };
  const BRASS = { color: '#b8923f', metal: 0.85, rough: 0.3, surf: { type: 'metal', scale: 6 } };
  const CABLE = { color: '#1d1c1b', rough: 0.75, sheen: 0.4, sheenColor: '#6b625a', specular: 0.3, surf: { type: 'fabric' } };
  const RUBBER = { color: '#141414', rough: 0.85, specular: 0.3, surf: { type: 'rubber', dust: 0.4 } };
  const PORC = { color: '#f1ece2', metal: 0, rough: 0.3, clearcoat: 0.5 };
  const SPRING = { color: '#5c5f63', metal: 0.8, rough: 0.35 };

  let nid = 0;
  const add = (geo, mat, name, o = {}) => {
    geo.computeVertexNormals();
    return api.raw(geo, { name: name || `parça ${nid++}`, castShadow: o.cast ?? true, ...mat });
  };
  // yerel Y eksenini 'ax' yönüne, merkezi 'at' noktasına taşı
  const orient = (geo, at, ax, ref) => {
    const Y = ax.clone().normalize();
    let X = (ref || (Math.abs(Y.z) < 0.9 ? Zv : U)).clone();
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    const Zl = V().crossVectors(X, Y);
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Zl).setPosition(at));
    return geo;
  };
  // köşeleri yuvarlatılmış profil (her iç köşe ikinci dereceden Bezier yayıyla)
  const fillet = (pts, r, n = 6) => {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const A = new THREE.Vector2(...pts[i - 1]), B = new THREE.Vector2(...pts[i]), C = new THREE.Vector2(...pts[i + 1]);
      const rr = Array.isArray(r) ? r[i] : r;
      if (!rr) { out.push(pts[i]); continue; }
      const d1 = A.clone().sub(B), d2 = C.clone().sub(B);
      const t = Math.min(rr, d1.length() * 0.45, d2.length() * 0.45);
      const p1 = B.clone().add(d1.normalize().multiplyScalar(t)), p2 = B.clone().add(d2.normalize().multiplyScalar(t));
      for (let k = 0; k <= n; k++) {
        const u = k / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
        out.push([a * p1.x + b * B.x + c * p2.x, a * p1.y + b * B.y + c * p2.y]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };
  const lathe = (prof, at, ax, mat, name, o = {}) => {
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(r, 0), h)), o.seg || 64);
    return add(orient(g, at, ax, o.ref), mat, name, o);
  };
  const cylAB = (a, b, r, mat, name, o = {}) => {
    const d = b.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, L, o.seg || 24, 1, !!o.open);
    return add(orient(g, a.clone().add(b).multiplyScalar(0.5), d, o.ref), mat, name, o);
  };
  // yuvarlatılmış silindir (pahlı uçlu), a → b ekseni boyunca
  const roundCyl = (a, b, r, f, mat, name, o = {}) => {
    const L = b.distanceTo(a);
    const prof = fillet([[0, 0], [r, 0], [r, L], [0, L]], f, 5);
    return lathe(prof, a, b.clone().sub(a), mat, name, o);
  };
  // altıgen başlı cıvata: baş + rondela, eksen ax (başın dışa baktığı yön)
  const hexBolt = (at, ax, size, name) => {
    ax = ax.clone().normalize();
    lathe(fillet([[0, 0], [size * 1.15, 0], [size * 1.15, size * 0.18], [0, size * 0.18]], size * 0.05, 3), at, ax, BOLT, name + ' rondela', { seg: 32 });
    const g = new THREE.CylinderGeometry(size * 0.8, size * 0.8, size * 0.55, 6, 1);
    // pahlı altıgen: üst kenarı hafifçe daralt
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * 0.9); pos.setZ(i, pos.getZ(i) * 0.9); }
    add(orient(g, at.clone().addScaledVector(ax, size * 0.18 + size * 0.275), ax), BOLT, name);
    lathe(fillet([[0, 0], [size * 0.42, 0], [size * 0.42, size * 0.12], [0, size * 0.2]], size * 0.05, 2), at.clone().addScaledVector(ax, size * 0.73), ax, BOLT, name + ' uç', { seg: 20 });
  };
  // pahlı ekstrüzyon (döküm plaka): shape (s,z) düzleminde, kalınlık w boyunca, merkez wc
  const plate = (shape, wc, depth, bevel, mat, name) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 32 });
    g.translate(0, 0, -depth / 2);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(U, Zv, W).setPosition(P(0, 0, wc)));
    return add(g, mat, name);
  };
  // mezar taşı biçimli yanak (alt dikdörtgen, üst yarım daire, delikli)
  const cheekShape = (cx, cz, R, bottom, holeR, lean = 0) => {
    const sh = new THREE.Shape();
    sh.moveTo(cx - R + lean, bottom); sh.lineTo(cx + R + lean, bottom);
    sh.lineTo(cx + R, cz); sh.absarc(cx, cz, R, 0, Math.PI, false); sh.lineTo(cx - R + lean, bottom);
    if (holeR) { const h = new THREE.Path(); h.absarc(cx, cz, holeR, 0, Math.PI * 2, true); sh.holes.push(h); }
    return sh;
  };
  // tırtıllı yıldız topuz (sıkma kolu)
  const starKnob = (at, ax, R, name) => {
    ax = ax.clone().normalize();
    const sh = new THREE.Shape(), n = 5;
    for (let i = 0; i <= 120; i++) {
      const t = i / 120 * Math.PI * 2, rr = R * (0.78 + 0.22 * Math.cos(n * t));
      const x = rr * Math.cos(t), y = rr * Math.sin(t);
      i ? sh.lineTo(x, y) : sh.moveTo(x, y);
    }
    const dep = R * 0.45;
    const g = new THREE.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: true, bevelThickness: R * 0.12, bevelSize: R * 0.1, bevelSegments: 3, curveSegments: 120 });
    g.rotateX(-Math.PI / 2);                     // ekstrüzyon ekseni → yerel Y
    add(orient(g, at.clone().addScaledVector(ax, R * 0.32), ax), IRON, name);
    // göbek
    lathe(fillet([[0, 0], [R * 0.42, 0], [R * 0.42, R * 1.1], [R * 0.25, R * 1.25], [0, R * 1.25]], R * 0.12, 3), at, ax, IRON_MACH, name + ' göbek', { seg: 32 });
  };
  // sarmal yay: a → b, uçlarda kanca teli
  const spring = (a, b, rc, rw, turns, name) => {
    const d = b.clone().sub(a), L = d.length(), ax = d.clone().normalize();
    const e1 = V().crossVectors(ax, Math.abs(ax.z) < 0.9 ? Zv : U).normalize(), e2 = V().crossVectors(ax, e1);
    const hook = rc * 1.6, L0 = hook, L1 = L - hook;
    const curve = new THREE.Curve();
    curve.getPoint = t => {
      const ang = t * turns * Math.PI * 2;
      return a.clone().addScaledVector(ax, L0 + (L1 - L0) * t).addScaledVector(e1, rc * Math.cos(ang)).addScaledVector(e2, rc * Math.sin(ang));
    };
    add(new THREE.TubeGeometry(curve, Math.round(turns * 24), rw, 8, false), SPRING, name);
    // kanca: uçtaki sarımdan eksene ve bağlantı noktasına
    const hk = (p, q, t) => {
      const c = new THREE.CatmullRomCurve3([curve.getPoint(t), p.clone().addScaledVector(ax, t ? -hook * 0.35 : hook * 0.35).addScaledVector(e1, rc * 0.5), p]);
      add(new THREE.TubeGeometry(c, 16, rw, 8, false), SPRING, name + ' kanca');
    };
    hk(a, null, 0); hk(b, null, 1);
  };

  // =================== TABAN ===================
  const baseR = 0.115;
  lathe(fillet([[0, 0.0], [baseR - 0.004, 0.0], [baseR, 0.004], [baseR, 0.012], [baseR - 0.006, 0.02], [0.088, 0.026],
    [0.082, 0.032], [0.05, 0.04], [0.042, 0.048], [0, 0.048]], [0, 0.002, 0.003, 0.004, 0.008, 0.01, 0.004, 0.012, 0.004, 0], 6),
    P(0, 0.003), Zv, IRON, 'Taban döküm', { seg: 96 });
  // işlenmiş üst halka ve alt kauçuk ayak halkası
  lathe(fillet([[0.087, 0], [0.091, 0], [0.091, 0.0015], [0.087, 0.0015]], 0.0005, 2), P(0, 0.0257), Zv, IRON_MACH, 'Taban işlenmiş halka', { seg: 96 });
  lathe(fillet([[0.06, 0], [baseR - 0.008, 0], [baseR - 0.008, 0.004], [0.06, 0.004]], 0.0015, 3), P(0, 0), Zv, RUBBER, 'Kauçuk ayak', { seg: 96 });
  // döküm nervürleri (taban sırtından göbeğe 6 kaburga)
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const dir = U.clone().multiplyScalar(Math.cos(t)).addScaledVector(W, Math.sin(t));
    const sh = new THREE.Shape();
    sh.moveTo(0.045, 0.0); sh.lineTo(0.086, 0.0); sh.quadraticCurveTo(0.07, 0.004, 0.05, 0.014); sh.lineTo(0.045, 0.014);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, -0.002);
    const side = V().crossVectors(Zv, dir);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(dir, Zv, side).setPosition(P(0, 0.034)));
    add(g, IRON, 'Nervür ' + i);
  }
  // taban cıvataları (4 adet)
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = P(0, 0.0215).addScaledVector(U, 0.1 * Math.cos(t)).addScaledVector(W, 0.1 * Math.sin(t));
    // eğimli yüzeye otursun: hafif dışa yatık
    const n = Zv.clone().addScaledVector(U, 0.25 * Math.cos(t)).addScaledVector(W, 0.25 * Math.sin(t)).normalize();
    hexBolt(p, n, 0.0055, 'Taban cıvatası ' + i);
  }
  // döner göbek (taret)
  lathe(fillet([[0, 0], [0.04, 0], [0.04, 0.006], [0.034, 0.01], [0.034, 0.02], [0.03, 0.024], [0, 0.024]], [0, 0, 0.002, 0.003, 0.003, 0.003, 0], 5),
    P(0, 0.047), Zv, IRON_MACH, 'Taret', { seg: 64 });

  // =================== GEOMETRİ: eklem noktaları ===================
  const deg = Math.PI / 180;
  const P0 = [0, 0.092];
  const L1 = 0.40, A1 = 100 * deg, L2 = 0.28, A2 = -12 * deg;
  const P1 = [P0[0] + L1 * Math.cos(A1), P0[1] + L1 * Math.sin(A1)];
  const P2 = [P1[0] + L2 * Math.cos(A2), P1[1] + L2 * Math.sin(A2)];
  const v1 = [Math.cos(A1), Math.sin(A1)], v2 = [Math.cos(A2), Math.sin(A2)];
  const along = (p, v, t) => [p[0] + v[0] * t, p[1] + v[1] * t];

  // ---- Taban çatalı (iki yanak) ----
  const cheekW = 0.029, cheekT = 0.007;
  for (const sg of [-1, 1]) {
    plate(cheekShape(P0[0], P0[1], 0.02, 0.068, 0.0045), sg * cheekW, cheekT, 0.0018, IRON, 'Taban yanağı ' + sg);
  }
  // yanakları bağlayan köprü (taret üstünde)
  {
    const sh = new THREE.Shape();
    const x0 = -0.022, x1 = 0.022;
    sh.moveTo(x0, 0); sh.lineTo(x1, 0); sh.lineTo(x1, 0.008); sh.lineTo(x0, 0.008); sh.lineTo(x0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 2 * cheekW, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3 });
    g.translate(0, 0, -cheekW);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(U, Zv, W).setPosition(P(0, 0.064)));
    add(g, IRON, 'Çatal köprüsü');
  }
  // yay bağlantı tırnağı (arkada) + pim
  const Q0 = [-0.034, 0.078];
  {
    const sh = new THREE.Shape();
    sh.moveTo(-0.02, 0.064); sh.lineTo(Q0[0] + 0.002, 0.064); sh.absarc(Q0[0], Q0[1], 0.007, -Math.PI / 2, Math.PI / 2, true);
    sh.lineTo(-0.02, Q0[1] + 0.004); sh.lineTo(-0.02, 0.064);
    const h = new THREE.Path(); h.absarc(Q0[0], Q0[1], 0.0022, 0, Math.PI * 2, true); sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 24 });
    g.translate(0, 0, -0.004);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(U, Zv, W).setPosition(P(0, 0, 0)));
    add(g, IRON, 'Yay tırnağı');
  }
  cylAB(P(...Q0, -0.008), P(...Q0, 0.008), 0.002, STEEL, 'Yay pimi');

  // ---- Alt kol göbeği (taban ekseninde) ----
  const hub = (pc, w0, w1, R, mat, name) => roundCyl(P(...pc, w0), P(...pc, w1), R, 0.0025, mat, name, { seg: 48 });
  hub(P0, -0.0215, 0.0215, 0.017, IRON, 'Alt göbek');
  // eksen cıvatası + yıldız topuz
  cylAB(P(...P0, -0.04), P(...P0, 0.04), 0.0042, STEEL, 'Taban mili');
  hexBolt(P(...P0, -cheekW - cheekT / 2 - 0.0018), W.clone().negate(), 0.007, 'Taban mil somunu');
  starKnob(P(...P0, cheekW + cheekT / 2 + 0.0018), W, 0.017, 'Taban topuzu');

  // ---- Alt kol: çift çelik çubuk ----
  const rodW = 0.0145, rodR = 0.0052;
  const a0 = along(P0, v1, 0.012), a1 = along(P1, v1, -0.012);
  for (const sg of [-1, 1]) {
    roundCyl(P(...a0, sg * rodW), P(...a1, sg * rodW), rodR, 0.0012, STEEL, 'Alt kol çubuğu ' + sg, { seg: 24 });
    // çubuk uç bilezikleri (göbeğe giriş)
    for (const [p, dir] of [[a0, 1], [a1, -1]]) {
      const q = along(p, v1, dir * 0.004);
      roundCyl(P(...q, sg * rodW), P(...along(q, v1, dir * 0.012), sg * rodW), rodR * 1.45, 0.0015, IRON, 'Bilezik', { seg: 24 });
    }
  }
  // ara bağlantılar (çubukları birleştiren köprüler) ve yay pimi
  const spPin1 = along(P0, v1, L1 * 0.55);
  for (const t of [0.55, 0.8]) {
    const q = along(P0, v1, L1 * t);
    roundCyl(P(...q, -rodW - rodR * 1.3), P(...q, rodW + rodR * 1.3), 0.0055, 0.0015, IRON, 'Ara köprü ' + t, { seg: 24 });
  }
  // yay gerçekte köprünün arkasındaki pime bağlanır
  const back1 = [-v1[1], v1[0]];             // kol düzleminde, kola dik (arkaya)
  const spA = [spPin1[0] - back1[0] * 0.0, spPin1[1]];

  // alt yay: taban tırnağı → ara köprü (0,55)
  spring(P(...Q0, 0), P(...along(P0, v1, L1 * 0.55 - 0.006), 0).addScaledVector(U, -0.0), 0.0058, 0.0009, 26, 'Alt gergi yayı');

  // ---- Dirsek eklemi ----
  hub(P1, -0.0215, -0.0085, 0.018, IRON, 'Dirsek göbeği sol');
  hub(P1, 0.0085, 0.0215, 0.018, IRON, 'Dirsek göbeği sağ');
  hub(P1, -0.0078, 0.0078, 0.0165, IRON_MACH, 'Dirsek orta disk');
  cylAB(P(...P1, -0.026), P(...P1, 0.026), 0.0042, STEEL, 'Dirsek mili');
  hexBolt(P(...P1, -0.0215 - 0.0002), W.clone().negate(), 0.0065, 'Dirsek somunu');
  starKnob(P(...P1, 0.0215 + 0.0002), W, 0.016, 'Dirsek topuzu');

  // ---- Üst kol: tek çelik boru, dirsekte kısa kuyruk ----
  const b0 = along(P1, v2, 0.012), b1 = along(P2, v2, -0.03);
  roundCyl(P(...along(P1, v2, -0.03)), P(...b1), 0.0072, 0.0015, STEEL, 'Üst kol borusu', { seg: 32 });
  // boru başı döküm manşonları
  roundCyl(P(...along(P1, v2, 0.008)), P(...along(P1, v2, 0.03)), 0.0105, 0.0025, IRON, 'Üst kol manşonu', { seg: 32 });
  roundCyl(P(...along(P1, v2, -0.038)), P(...along(P1, v2, -0.022)), 0.0095, 0.003, IRON, 'Kuyruk ağırlığı', { seg: 32 });
  // üst yay: alt kol (0,8 köprü) → üst kol altındaki tırnak
  const tabT = 0.075;
  const tabC = along(P1, v2, tabT);
  const nrm2 = [v2[1], -v2[0]];   // borunun altı
  const tabP = [tabC[0] + nrm2[0] * 0.016, tabC[1] + nrm2[1] * 0.016];
  {
    // kelepçe + tırnak
    roundCyl(P(...along(tabC, v2, -0.007)), P(...along(tabC, v2, 0.007)), 0.0098, 0.002, IRON, 'Yay kelepçesi', { seg: 32 });
    const sh = new THREE.Shape();
    sh.moveTo(-0.005, 0); sh.lineTo(0.005, 0); sh.lineTo(0.004, -0.016); sh.absarc(0, -0.016, 0.0045, 0, Math.PI, true); sh.lineTo(-0.005, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -0.0025);
    const ang = Math.atan2(v2[1], v2[0]);
    g.rotateZ(ang);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(U, Zv, W).setPosition(P(...tabC)));
    add(g, IRON, 'Yay tırnağı üst');
  }
  spring(P(...along(P0, v1, L1 * 0.8), 0), P(...tabP, 0), 0.0048, 0.0008, 16, 'Üst gergi yayı');

  // ---- Baş çatalı (üst kol ucunda) ----
  roundCyl(P(...along(P2, v2, -0.042)), P(...along(P2, v2, -0.022)), 0.0105, 0.0025, IRON, 'Baş manşonu', { seg: 32 });
  {
    // çatal köprüsü: manşondan iki yanağa
    const c = along(P2, v2, -0.024);
    roundCyl(P(...c, -0.027), P(...c, 0.027), 0.008, 0.0025, IRON, 'Çatal köprüsü baş', { seg: 32 });
  }
  for (const sg of [-1, 1]) {
    const sh = new THREE.Shape();
    const c = along(P2, v2, -0.024);
    const n = [-v2[1], v2[0]];
    // kapsül biçimli yanak: köprüden eksene
    const r0 = 0.009, r1 = 0.0125;
    const ang = Math.atan2(P2[1] - c[1], P2[0] - c[0]);
    sh.absarc(c[0], c[1], r0, ang + Math.PI / 2, ang + 3 * Math.PI / 2, false);
    sh.absarc(P2[0], P2[1], r1, ang - Math.PI / 2, ang + Math.PI / 2, false);
    const h = new THREE.Path(); h.absarc(P2[0], P2[1], 0.004, 0, Math.PI * 2, true); sh.holes.push(h);
    plate(sh, sg * 0.0275, 0.005, 0.0015, IRON, 'Baş yanağı ' + sg);
  }
  cylAB(P(...P2, -0.034), P(...P2, 0.034), 0.0038, STEEL, 'Baş mili');
  hexBolt(P(...P2, -0.0275 - 0.004), W.clone().negate(), 0.006, 'Baş somunu');
  starKnob(P(...P2, 0.0275 + 0.004), W, 0.0145, 'Baş topuzu');

  // =================== ABAJUR ===================
  const AX = D(0.36, -0.94);            // abajur ekseni (aşağı-ileri)
  const sp = P(...P2);                  // eksen mafsal merkezinden geçer
  const Ts = -0.03;                     // gövde arka kapağı
  // döküm duy gövdesi: arka kubbe, pivot boğumu, yivler
  lathe(fillet([[0, Ts - 0.006], [0.012, Ts - 0.005], [0.019, Ts], [0.021, Ts + 0.006], [0.021, 0.026], [0.024, 0.029], [0.024, 0.036], [0.018, 0.04]],
    [0, 0.004, 0.004, 0.002, 0.001, 0.0012, 0.0012, 0], 5), sp, AX, IRON, 'Duy gövdesi', { seg: 48 });
  // soğutma yivleri
  for (let k = 0; k < 4; k++) {
    const t = -0.012 + k * 0.008;
    add(orient(new THREE.TorusGeometry(0.0213, 0.0014, 8, 48).rotateX(Math.PI / 2), sp.clone().addScaledVector(AX, t), AX), IRON, 'Yiv ' + k);
  }
  // pivot boğumu (gövdenin yan göbekleri, yanakların içinde)
  roundCyl(P(...P2, -0.025), P(...P2, 0.025), 0.011, 0.002, IRON_MACH, 'Duy pivotu', { seg: 32 });
  // kablo girişi: arka kapakta pirinç rakor
  const glandDir = AX.clone().negate().addScaledVector(U, -0.4).normalize();
  const gland0 = sp.clone().addScaledVector(AX, Ts + 0.002).addScaledVector(W, -0.012).addScaledVector(Zv, 0.004);
  roundCyl(gland0, gland0.clone().addScaledVector(glandDir, 0.012), 0.0055, 0.0012, BRASS, 'Kablo rakoru', { seg: 6 });
  // anahtar: duy gövdesinde döner düğme (pirinç)
  {
    const sw = sp.clone().addScaledVector(AX, 0.012);
    const sd = V().crossVectors(AX, W).normalize();            // yukarı-arka yön
    roundCyl(sw.clone().addScaledVector(sd, 0.02), sw.clone().addScaledVector(sd, 0.03), 0.0055, 0.0015, BRASS, 'Anahtar düğmesi', { seg: 20 });
    roundCyl(sw.clone().addScaledVector(sd, 0.028), sw.clone().addScaledVector(sd, 0.034), 0.0018, 0.0006, BRASS, 'Anahtar tırnağı', { seg: 12 });
  }
  // sac çelik abajur: dış boya, iç emaye
  const T0 = 0.036, T1 = 0.148, Rmax = 0.082;
  const shadeProf = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const r = 0.022 + (Rmax - 0.022) * (1 - Math.pow(1 - u, 1.9)) * (0.25 + 0.75 * u);
    const r2 = 0.022 + (Rmax - 0.022) * Math.pow(u, 1.6);
    shadeProf.push([0.5 * r + 0.5 * r2, T0 + (T1 - T0) * u]);
  }
  const shell = shadeProf.map(([r, t]) => [r, t]);
  const inner = shadeProf.slice().reverse().map(([r, t]) => [r - 0.0012, t]);
  lathe(shell, sp, AX, PAINT, 'Abajur dış', { seg: 96 });
  lathe(inner, sp, AX, ENAMEL, 'Abajur iç emaye', { seg: 96, cast: true });
  // kıvrık ağız (rulo kenar) ve boğaz bileziği
  const rimC = sp.clone().addScaledVector(AX, T1 + 0.001);
  add(orient(new THREE.TorusGeometry(Rmax - 0.0003, 0.0032, 12, 128).rotateX(Math.PI / 2), rimC, AX), PAINT, 'Abajur rulo kenarı');
  add(orient(new THREE.TorusGeometry(0.0235, 0.0026, 10, 48).rotateX(Math.PI / 2), sp.clone().addScaledVector(AX, T0 + 0.001), AX), IRON_MACH, 'Boğaz bileziği');
  // abajuru duy gövdesine bağlayan 3 küçük vida
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI * 2 + 0.4;
    const e1 = V().crossVectors(AX, W).normalize(), e2 = V().crossVectors(AX, e1);
    const rd = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    const at = sp.clone().addScaledVector(AX, 0.0405).addScaledVector(rd, 0.025);
    lathe(fillet([[0, 0], [0.0028, 0], [0.0028, 0.0012], [0.002, 0.002], [0, 0.0022]], 0.0006, 2), at, AX.clone().multiplyScalar(-0.4).add(rd).normalize(), BOLT, 'Abajur vidası ' + k, { seg: 16 });
  }

  // ---- Duy ve ampul ----
  lathe(fillet([[0, 0.036], [0.0155, 0.036], [0.0155, 0.058], [0.0135, 0.062], [0, 0.062]], 0.0015, 3), sp, AX, PORC, 'Porselen duy', { seg: 40 });
  lathe(fillet([[0.0, 0.06], [0.0128, 0.06], [0.0128, 0.074], [0.009, 0.078], [0, 0.078]], 0.0012, 3), sp, AX, BRASS, 'Ampul dip', { seg: 40 });
  // Edison yuvarlak ampul (buzlu, ışıyan)
  const bulbProf = [];
  const bc = 0.103, bR = 0.031;
  bulbProf.push([0.0105, 0.074]);
  for (let i = 0; i <= 30; i++) {
    const th = -Math.PI / 2 + 0.33 + (Math.PI - 0.33) * (i / 30);  // boyundan uca
    bulbProf.push([bR * Math.cos(th), bc + bR * Math.sin(th)]);
  }
  bulbProf.push([0, bc + bR]);
  const bulb = lathe(bulbProf, sp, AX, { color: '#fff4dc', emissive: '#ffbf6e', emissiveStrength: 2.6, rough: 0.35, specular: 0.4 }, 'Ampul', { seg: 48, cast: false });
  // ampulün içinde daha sıcak çekirdek (filaman parıltısı)
  add(orient(new THREE.SphereGeometry(0.009, 20, 12), sp.clone().addScaledVector(AX, bc), AX), { color: '#000000', emissive: '#ffd59a', emissiveStrength: 3.5 }, 'Filaman parıltısı', { cast: false });

  // ---- Koruma kafesi (ağızda, hafif kubbeli tel ızgara) ----
  const WIRE = { color: '#3a3c3f', metal: 0.7, rough: 0.4 };
  const e1 = V().crossVectors(AX, W).normalize(), e2 = V().crossVectors(AX, e1).normalize();
  const cageP = (r, ang, dome) => sp.clone().addScaledVector(AX, T1 + 0.004 + dome).addScaledVector(e1, r * Math.cos(ang)).addScaledVector(e2, r * Math.sin(ang));
  const domeH = 0.022;
  const domeAt = r => domeH * (1 - (r / Rmax) * (r / Rmax));
  for (const r of [0.022, 0.044, 0.064]) {
    add(orient(new THREE.TorusGeometry(r, 0.0011, 6, 96).rotateX(Math.PI / 2), sp.clone().addScaledVector(AX, T1 + 0.004 + domeAt(r)), AX), WIRE, 'Kafes halkası');
  }
  for (let k = 0; k < 8; k++) {
    const ang = k / 8 * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= 12; i++) { const r = 0.006 + (Rmax - 0.002 - 0.006) * i / 12; pts.push(cageP(r, ang, domeAt(r))); }
    pts.push(cageP(Rmax - 0.001, ang, 0.0));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0011, 6, false), WIRE, 'Kafes teli ' + k);
  }
  add(orient(new THREE.CylinderGeometry(0.007, 0.007, 0.003, 20), sp.clone().addScaledVector(AX, T1 + 0.004 + domeH), AX), WIRE, 'Kafes göbeği');
  // kafes kelepçeleri (rulo kenara 4 tırnak)
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4 + 1 / 16) * Math.PI * 2;
    const p = cageP(Rmax, ang, -0.003);
    add(orient(new THREE.BoxGeometry(0.006, 0.01, 0.004), p, AX, e1.clone().multiplyScalar(-Math.sin(ang)).addScaledVector(e2, Math.cos(ang))), BOLT, 'Kafes tırnağı ' + k);
  }

  // ---- Işıklar ----
  const bulbC = sp.clone().addScaledVector(AX, bc);
  const mouthC = sp.clone().addScaledVector(AX, T1 + 0.01);
  api.light('spot', { name: 'Lamba huzmesi', power: 26, color: '#ffc47c', p: mouthC.toArray(), target: mouthC.clone().addScaledVector(AX, 1).toArray(), angle: 36, blend: 0.35, shadow: false, radius: 0.03 });

  // Işık havuzu: koni kesitinden hesaplanan, iç içe toplamalı elipsler (yumuşak geçişli sıcak leke)
  {
    const e1 = V().crossVectors(AX, W).normalize(), e2 = V().crossVectors(AX, e1).normalize();
    const N = 96, layers = 14;
    for (let k = 0; k < layers; k++) {
      const th = (8 + 26 * (k / (layers - 1))) * Math.PI / 180;
      const pts = [];
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2;
        const d = AX.clone().multiplyScalar(Math.cos(th)).addScaledVector(e1, Math.sin(th) * Math.cos(a)).addScaledVector(e2, Math.sin(th) * Math.sin(a));
        const t = (mouthC.z - 0.0008) / -d.z;
        const q = mouthC.clone().addScaledVector(d, t); q.y = Math.max(q.y, -0.443); q.x = Math.max(q.x, -0.88); pts.push(q);
      }
      const c = mouthC.clone().addScaledVector(AX, (mouthC.z - 0.0008) / -AX.z);
      const pos = [c.x, c.y, c.z], idx = [];
      for (const q of pts) pos.push(q.x, q.y, q.z);
      for (let i = 0; i < N; i++) idx.push(0, 1 + i, 1 + (i + 1) % N);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
      g.setIndex(idx);
      add(g, { color: '#000000', emissive: '#ffb262', emissiveStrength: 0.042, opacity: 0.999, blend: 'add', rough: 1, specular: 0.02 }, 'Işık havuzu ' + k, { cast: false });
    }
  }

  // =================== KABLO ===================
  const cw = -0.024; // kolların -w yanında
  const cablePts = [
    gland0.clone().addScaledVector(glandDir, 0.012),
    gland0.clone().addScaledVector(glandDir, 0.03).addScaledVector(Zv, 0.01),
    P(...along(P2, v2, -0.07), cw).addScaledVector(Zv, 0.014),
    P(...along(P1, v2, 0.12), cw).addScaledVector(Zv, 0.012),
    P(...along(P1, v2, 0.04), cw - 0.004).addScaledVector(Zv, 0.02),
    P(...along(P1, [0, 1], 0.02), cw - 0.012),
    P(...along(P1, v1, -0.05), cw - 0.008),
    P(...along(P0, v1, L1 * 0.68), cw),
    P(...along(P0, v1, L1 * 0.4), cw),
    P(...along(P0, v1, L1 * 0.16), cw - 0.004),
    P(-0.03, 0.07, cw - 0.022),
    P(-0.07, 0.045, cw - 0.02),
    P(-0.112, 0.03, cw - 0.012),
    P(-0.14, 0.006, cw - 0.03),
    P(-0.2, 0.0045, cw - 0.07),
    P(-0.3, 0.0045, cw - 0.06),
    P(-0.45, 0.0045, cw + 0.02),
  ];
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts, false, 'centripetal'), 400, 0.0034, 10, false), CABLE, 'Kumaş kablo');
  // kablo kelepçeleri (kola bağlayan çelik bant)
  for (const [pt, v, tag] of [[along(P0, v1, L1 * 0.4), v1, 'alt'], [along(P1, v2, 0.12), v2, 'üst']]) {
    const c = P(...pt, cw * 0.5);
    add(orient(new THREE.TorusGeometry(0.0072, 0.0014, 8, 32, Math.PI * 2).scale(1, 1, 1.6).rotateX(Math.PI / 2), c, D(...v), W), STEEL, 'Kablo kelepçesi ' + tag);
  }
  // tabanda kablo geçiş rakoru
  const gb = P(-0.108, 0.028, cw - 0.012);
  roundCyl(gb.clone().addScaledVector(U, 0.006), gb.clone().addScaledVector(U, -0.01), 0.006, 0.0015, BRASS, 'Taban kablo rakoru', { seg: 6 });
}
