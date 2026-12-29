// Yarışma 06 — "Çizgi": minimal çağdaş eklemli masa lambası.
// Grafit anodize alüminyum ince profiller, doğal (kumlanmış) alüminyum eklemler, şerit LED başlık.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const D = Math.PI / 180;

  // ---------- malzemeler ----------
  const M = {
    graphite: { color: '#4d5158', metal: 0.55, rough: 0.36, clearcoat: 0.25, clearcoatRough: 0.35 },
    alu: { color: '#c4c8cd', metal: 0.6, rough: 0.3, clearcoat: 0.15, clearcoatRough: 0.3 },
    steel: { color: '#a9afb6', metal: 0.75, rough: 0.22 },
    spring: { color: '#3a3d42', metal: 0.6, rough: 0.35 },
    washer: { color: '#d8d6cf', metal: 0, rough: 0.45, specular: 0.4 },
    rubber: { color: '#141415', rough: 0.85, specular: 0.25 },
    cable: { color: '#1d1d20', rough: 0.75, specular: 0.3, surf: { type: 'fabric', scale: 1 } },
    groove: { color: '#202226', metal: 0.3, rough: 0.6 },
    diffuser: { color: '#fff4e2', emissive: '#ffd49a', emissiveStrength: 3.2, rough: 0.6, specular: 0.3 },
    guide: { color: '#fff1dc', emissive: '#ffcf8f', emissiveStrength: 1.6, rough: 0.4, specular: 0.3 },
    dot: { color: '#ffffff', emissive: '#ffcf8a', emissiveStrength: 0.45, rough: 0.5 },
  };
  let nid = 0;
  const put = (geo, mat, name, mtx) => {
    if (mtx) geo.applyMatrix4(mtx);
    geo.computeVertexNormals();
    return api.raw(geo, { name: name || `p${nid++}`, castShadow: true, ...mat });
  };

  // ---------- geometri yardımcıları ----------
  // Uçları tam yuvarlak düz lama (stadyum kesit), kenarları pahlı. a,b: [y,z] düzlem noktaları; x: kalınlık merkezi.
  const lama = (a, b, w, t, x, bv = 0.0009) => {
    const A = V(0, a[0], a[1]), B = V(0, b[0], b[1]);
    const d = B.clone().sub(A), L = d.length(); d.normalize();
    const n = V(0, -d.z, d.y);
    const r = w / 2 - bv;
    const s = new THREE.Shape();
    s.moveTo(0, -r); s.lineTo(L, -r); s.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, r); s.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 24 });
    g.translate(0, 0, -(t - 2 * bv) / 2);
    const m = new THREE.Matrix4().makeBasis(d, n, V(1, 0, 0)).setPosition(x, A.y, A.z);
    g.applyMatrix4(m);
    return g;
  };
  // Yuvarlatılmış kutu (merkezli), uzun ekseni X: sx×sy×sz, köşe yarıçapı rc, kenar pahı bv
  const rkutu = (sx, sy, sz, rc, bv) => {
    const w = sy - 2 * bv, h = sz - 2 * bv, r = Math.min(rc, w / 2, h / 2);
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: sx - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 4, curveSegments: 10 });
    g.translate(0, 0, -(sx - 2 * bv) / 2);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));  // şekil x→Y, y→Z, ekstrüzyon→X
    return g;
  };
  // Torna profili: [[r, z], …] noktaları Z ekseni etrafında
  const torna = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);
  // Yuvarlatılmış profil noktaları: dikdörtgen (r0..r1, z0..z1) üst dış köşesi ro, alt dış köşesi ru yarıçaplı
  const yay = (cx, cz, R, a0, a1, n = 8) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; o.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]); } return o; };
  // X ekseni boyunca silindir (merkez c), kenarları pahlı
  const pim = (c, r, len, bv = 0.0006, seg = 40) => {
    const h = len / 2;
    const g = torna([[0, -h], [r - bv, -h], ...yay(r - bv, -h + bv, bv, -90, 0, 4), ...yay(r - bv, h - bv, bv, 0, 90, 4), [0, h]], seg);
    g.rotateY(Math.PI / 2).translate(c.x, c.y, c.z);
    return g;
  };
  // Tırtıllı düğme (X ekseninde): sgn ile dışa doğru
  const tirtil = (c, r, len, sgn) => {
    const bv = 0.0012;
    const g = torna([[0, 0], [r * 0.8, 0], [r - bv, 0.0004], [r, bv + 0.0004], [r, len - bv * 1.6], ...yay(r - bv * 1.6, len - bv * 1.6, bv * 1.6, 0, 90, 5), [r * 0.55, len], ...yay(0, len - 0.0006, r * 0.55, 90, 90, 1), [0, len - 0.0004]], 144);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), rr = Math.hypot(x, y);
      if (rr > r * 0.97) { const a = Math.atan2(y, x), k = 1 + 0.045 * Math.max(-0.6, Math.cos(36 * a)); p.setX(i, x * k); p.setY(i, y * k); }
    }
    g.rotateY(sgn * Math.PI / 2).translate(c.x, c.y, c.z);
    return g;
  };
  // İki nokta arasında helis yay
  const yayHelis = (A, B, R, tel, adim) => {
    const d = B.clone().sub(A), L = d.length();
    const n = Math.max(4, Math.round(L / adim));
    class H extends THREE.Curve {
      getPoint(t, o = V()) {
        const kanca = 0.06;  // uçlarda düz kanca bölgesi
        let rr = R, z = t * L, a = t * n * Math.PI * 2;
        if (t < kanca) rr = R * (t / kanca); else if (t > 1 - kanca) rr = R * ((1 - t) / kanca);
        return o.set(rr * Math.cos(a), rr * Math.sin(a), z);
      }
    }
    const g = new THREE.TubeGeometry(new H(), n * 24, tel, 8, false);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize());
    g.applyQuaternion(q).translate(A.x, A.y, A.z);
    return g;
  };
  const boru = (pts, r, seg = 200, rseg = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), seg, r, rseg, false);

  // ---------- yerleşim (kol düzlemi: y–z) ----------
  const BC = [0, 0.03];                     // taban merkezi (x=0, y, z=0)
  const P0 = [0.03, 0.041];                 // alt kol pivotu (y, z)
  const L1 = 0.45, a1 = 10 * D;             // alt kol: dikeyden geriye 10°
  const E = [P0[0] + L1 * Math.sin(a1), P0[1] + L1 * Math.cos(a1)];
  const L2 = 0.39, a2 = -12 * D;             // üst kol: öne, 9° aşağı
  const u2 = [-Math.cos(a2), Math.sin(a2)];
  const W = [E[0] + L2 * u2[0], E[1] + L2 * u2[1]];
  const kuyruk = [E[0] - 0.032 * u2[0], E[1] - 0.032 * u2[1]];

  // ---------- taban ----------
  const RB = 0.094, HB = 0.017;
  put(torna([[0, 0.0025], [RB - 0.004, 0.0025], ...yay(RB - 0.004, 0.0025 + 0.003, 0.003, -90, 0, 6), [RB - 0.001, HB - 0.006],
    ...yay(RB - 0.0055, HB - 0.0055, 0.0055, 0, 90, 10), [0, HB]], 160), M.graphite, 'Taban', new THREE.Matrix4().makeTranslation(0, BC[0], 0));
  // elmas kesim parlak pah halkası (üst kenar)
  put(torna(yay(RB - 0.0055, HB - 0.0055, 0.00565, 8, 82, 12), 200), M.alu, 'Elmas pah', new THREE.Matrix4().makeTranslation(0, BC[0], 0));
  // kauçuk taban halkası
  put(torna([[0, 0], [RB - 0.008, 0], [RB - 0.006, 0.0012], [RB - 0.007, 0.0027], [0, 0.0027]], 120), M.rubber, 'Kaucuk', new THREE.Matrix4().makeTranslation(0, BC[0], 0));
  // dokunmatik ayar halkası (ince oluk) ve gösterge noktası
  put(new THREE.TorusGeometry(0.072, 0.0007, 8, 200), M.groove, 'Ayar olugu', new THREE.Matrix4().makeTranslation(0, BC[0], HB - 0.0001));
  put(new THREE.SphereGeometry(0.0018, 16, 8).scale(1, 1, 0.35), M.dot, 'Gosterge', new THREE.Matrix4().makeTranslation(0, BC[0] - 0.072, HB));
  // döner kule (doğal alüminyum)
  const RT = 0.021;
  put(torna([[0, HB - 0.001], [RT, HB - 0.001], [RT, HB + 0.009], ...yay(RT - 0.002, HB + 0.009, 0.002, 0, 90, 5), [0, HB + 0.011]], 96), M.alu, 'Kule', new THREE.Matrix4().makeTranslation(0, P0[0], 0));
  // çatal plakaları (kuleden pivota)
  for (const sx of [-1, 1]) put(lama([P0[0], HB + 0.006], P0, 0.019, 0.003, sx * 0.0145), M.alu, 'Catal');
  // yay bağlantı tırnağı (kule arkasında)
  const S0 = V(0, P0[0] + 0.024, HB + 0.017);
  put(lama([P0[0] + 0.012, HB + 0.008], [S0.y, S0.z], 0.008, 0.003, 0), M.alu, 'Tirnak');
  put(pim(S0, 0.0016, 0.007), M.steel, 'Tirnak pimi');

  // ---------- alt kol: ikiz lama ----------
  for (const sx of [-1, 1]) put(lama(P0, E, 0.015, 0.004, sx * 0.011), M.graphite, 'Alt kol');
  // pivot pimi + kapaklar
  put(pim(V(0, ...P0), 0.0026, 0.034), M.steel, 'Taban pimi');
  for (const sx of [-1, 1]) put(pim(V(sx * 0.0172, ...P0), 0.0052, 0.0022, 0.0007), M.alu, 'Pim kapagi');
  // ara burç
  put(pim(V(0, ...P0), 0.0062, 0.017), M.washer, 'Burc');
  // yay: tırnaktan alt kol üzerindeki çapraz pime
  const d1 = [Math.sin(a1), Math.cos(a1)], n1 = [Math.cos(a1), -Math.sin(a1)]; // n1: kolun arka (+y) normali
  const sA = 0.155;
  const YA = V(0, P0[0] + sA * d1[0] + 0.0045 * n1[0], P0[1] + sA * d1[1] + 0.0045 * n1[1]);
  put(pim(YA, 0.0016, 0.026), M.steel, 'Yay pimi');
  for (const sx of [-1, 1]) put(pim(V(sx * 0.0135, YA.y, YA.z), 0.0028, 0.0012, 0.0004), M.steel, 'Yay pim basi');
  put(yayHelis(S0, YA, 0.0036, 0.00065, 0.0021), M.spring, 'Yay');
  // ---------- dirsek ----------
  put(lama(kuyruk, W, 0.017, 0.012, 0, 0.0016), M.graphite, 'Ust kol');
  put(pim(V(0, ...E), 0.0026, 0.034), M.steel, 'Dirsek pimi');
  for (const sx of [-1, 1]) put(pim(V(sx * 0.0075, ...E), 0.0078, 0.0026, 0.0005), M.washer, 'Pul');
  put(tirtil(V(0.013, ...E), 0.0125, 0.013, 1), M.alu, 'Gerdirme dugmesi');
  put(pim(V(-0.0145, ...E), 0.0075, 0.003, 0.0008), M.alu, 'Dirsek kapagi');

  // ---------- bilek ve başlık ----------
  const tilt = -6 * D;
  const HC = V(0, W[0] - 0.003, W[1] - 0.031);
  const rotH = new THREE.Matrix4().makeRotationX(tilt);
  const hp = (y, z) => V(0, y, z).applyMatrix4(rotH).add(HC);   // başlık yerel noktası → dünya
  const HL = 0.30, HY = 0.036, HZ = 0.013;
  const mH = new THREE.Matrix4().makeRotationX(tilt).setPosition(HC);
  put(rkutu(HL, HY, HZ, 0.004, 0.0018), M.graphite, 'Baslik', mH.clone());
  // çevre ışık kılavuzu: gövdeyi saran 1,2 mm'lik ışıyan hat (LED'in yan sızıntısı)
  { const g = rkutu(HL + 0.0009, HY + 0.0009, 0.0012, 0.0005, 0.0004); g.translate(0, 0, -0.0016); put(g, M.guide, 'Isik kilavuzu', mH.clone()); }
  // uç kapakları: doğal alüminyum ince bant
  for (const sx of [-1, 1]) {
    const g = rkutu(0.004, HY + 0.0006, HZ + 0.0006, 0.0042, 0.0014);
    g.translate(sx * (HL / 2 - 0.0035), 0, 0);
    put(g, M.alu, 'Uc kapagi', mH.clone());
  }
  // altta opal difüzör şerit (hafif içe gömülü) ve çevresindeki koyu çerçeve
  { const g = rkutu(HL - 0.026, 0.0175, 0.002, 0.0009, 0.0004); g.translate(0, 0.0015, -HZ / 2 + 0.0006); put(g, M.diffuser, 'LED serit', mH.clone()); }
  { const g = rkutu(HL - 0.022, 0.0215, 0.0016, 0.0012, 0.0004); g.translate(0, 0.0015, -HZ / 2 + 0.0002); put(g, M.groove, 'Serit cercevesi', mH.clone()); }
  // üstte dokunmatik anahtar noktası
  { const g = new THREE.CylinderGeometry(0.0032, 0.0032, 0.0006, 32).rotateX(Math.PI / 2); g.translate(0.07, 0.0, HZ / 2 + 0.0001); put(g, M.groove, 'Dokunmatik', mH.clone()); }
  // bilek kulakları: başlık üstünden üst kol ucuna
  const ust = hp(0, HZ / 2 - 0.001);
  for (const sx of [-1, 1]) put(lama([ust.y, ust.z], W, 0.012, 0.0028, sx * 0.0078), M.graphite, 'Bilek kulagi');
  put(pim(V(0, ...W), 0.0022, 0.0215), M.steel, 'Bilek pimi');
  for (const sx of [-1, 1]) put(pim(V(sx * 0.0103, ...W), 0.004, 0.0012, 0.0004), M.steel, 'Bilek pim basi');
  { const g = new THREE.CylinderGeometry(0.0075, 0.0085, 0.003, 40).rotateX(Math.PI / 2); g.translate(0, 0, HZ / 2 + 0.0012); put(g, M.alu, 'Bilek tabani', mH.clone()); }

  // ---------- kablo (tabanın arkasından masaya) ----------
  const ky = BC[0] + RB;
  put(torna([[0.0042, 0], [0.0042, 0.003], [0.0034, 0.010], [0.0026, 0.014], [0, 0.014]], 32), M.rubber, 'Kablo rakoru',
    new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, ky - 0.002, 0.0065));
  put(boru([[0, ky + 0.008, 0.0065], [0, ky + 0.03, 0.004], [0.01, ky + 0.07, 0.0026], [0.05, ky + 0.14, 0.0026], [0.08, ky + 0.24, 0.0026], [0.07, 0.42, 0.0026], [0.12, 0.6, 0.0026]], 0.0026, 260, 12), M.cable, 'Kablo');

  // ---------- ışık: şerit boyunca üç spot ----------
  for (const x of [-0.09, 0, 0.09]) {
    const p = hp(0.0015, -HZ / 2 - 0.004); p.x = x;
    const tgt = p.clone().add(V(0, 0, -1).applyMatrix4(rotH).multiplyScalar(0.4));
    const LL = api.light('spot', { name: 'LED ' + x, power: 17, color: '#ffc988', p: [p.x, p.y, p.z], target: [tgt.x, tgt.y, tgt.z], angle: 66, blend: 0.8, shadow: x === 0, radius: 0.03 });
    // Biçim'de SpotLight çocuğu yapıcıdan (0,0,1) konumuyla gelir: ışık 1 m geride kalır. Sıfırla.
    const SL = LL.children.find(c => c.isSpotLight);
    SL.position.set(0, 0, 0);
    // yakın ışık: gölge kamerası yakın düzlemi (varsayılan 0,5 m) ve normal sapması küçük nesneler için ayarlanır
    Object.assign(SL.shadow.camera, { near: 0.01, far: 2 }); SL.shadow.camera.updateProjectionMatrix();
    SL.shadow.normalBias = 0.002; SL.shadow.bias = -0.0002; SL.shadow.mapSize.set(2048, 2048);
  }
}
