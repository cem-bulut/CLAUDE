// Yarışma 20 — "PERGEL": teknik çizim pergelinden doğmuş eklemli masa lambası.
// İki bacaklı pergel gövdesi: arka bacak ağır dökme tabana oturur, ön bacak ucunda (kurşun kalem yerine)
// LED kafa taşır. Bacaklar arasındaki pirinç yay (pergel yayı) açıyı kilitler; tepedeki tırtıllı sap
// karartma düğmesidir. Kumaş kaplı kablo bacaklar boyunca pirinç kelepçelerle taşınır.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';

export default function (api) {
  sahne(api);
  const T = api.THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const Zax = V(0, 0, 1);
  const D2R = Math.PI / 180;

  // ---------- malzemeler ----------
  const STEEL = { color: '#c3c8ce', metal: 0.85, rough: 0.3 };
  const STEEL_D = { color: '#8d939a', metal: 0.85, rough: 0.32 };
  const BRASS = { color: '#d2a552', metal: 0.85, rough: 0.27 };
  const GRAPH = { color: '#1f2b45', metal: 0.3, rough: 0.4, clearcoat: 0.25, clearcoatRough: 0.4, surf: { type: 'paint', dust: 0.2 } };
  const FELT = { color: '#3d3a36', rough: 0.95, specular: 0.2 };
  const CABLE = { color: '#c25a2c', rough: 0.75, sheen: 0.6, sheenColor: '#f0a070', sheenRough: 0.5, specular: 0.3, surf: { type: 'fabric', scale: 3 } };
  const RUBBER = { color: '#171717', rough: 0.8, specular: 0.3 };

  // ---------- yardımcılar ----------
  let nid = 0;
  const NOSHADOW = new Set(['Yansıtıcı', 'Dağıtıcı']);
  const add = (geo, mat, name) => { geo.computeVertexNormals(); return api.raw(geo, { name: name || `Pergel ${nid++}`, castShadow: !NOSHADOW.has(name), ...mat }); };
  // yuvarlatılmış profil: köşe listesi [[r,z,yarıçap],...] → yumuşak eğri (kuadratik Bezier köşe)
  const fillet = (pts, n = 6) => {
    const out = [];
    pts.forEach((p, i) => {
      const rad = p[2] || 0;
      if (!rad || i === 0 || i === pts.length - 1) { out.push([p[0], p[1]]); return; }
      const A = pts[i - 1], B = pts[i + 1];
      const da = Math.hypot(A[0] - p[0], A[1] - p[1]), db = Math.hypot(B[0] - p[0], B[1] - p[1]);
      const ra = Math.min(rad, da * 0.5), rb = Math.min(rad, db * 0.5);
      const p0 = [p[0] + (A[0] - p[0]) / da * ra, p[1] + (A[1] - p[1]) / da * ra];
      const p1 = [p[0] + (B[0] - p[0]) / db * rb, p[1] + (B[1] - p[1]) / db * rb];
      for (let k = 0; k <= n; k++) {
        const t = k / n, u = 1 - t;
        out.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p1[1]]);
      }
    });
    return out;
  };
  // dönel yüzey: profil [[r,z]] yerel Z ekseni boyunca
  const lathe = (prof, seg = 64) => new T.LatheGeometry(prof.map(([r, z]) => new T.Vector2(Math.max(r, 1e-5), z)), seg).rotateX(Math.PI / 2);
  // tırtıl: z bandında yarıçapı n dişle oy
  const knurl = (geo, z0, z1, n, amp) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z < z0 || z > z1) continue;
      const th = Math.atan2(y, x), s = 1 - amp * Math.pow(0.5 - 0.5 * Math.cos(n * th), 2);
      p.setXY(i, x * s, y * s);
    }
    return geo;
  };
  // geometriyi yerel +Z → dir olacak biçimde döndür, a noktasına taşı (roll: Z etrafında ön dönüş)
  const place = (geo, a, dir, roll = 0) => {
    if (roll) geo.rotateZ(roll);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(Zax, dir.clone().normalize()));
    geo.translate(a.x, a.y, a.z);
    return geo;
  };
  // birden çok geometriyi tek ağda birleştir (indeksli/indekssiz karışık olabilir)
  const mergeGeos = gs => {
    const pos = [];
    for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
  };
  // yuvarlatılmış kutu (polymesh pah)
  const rbox = (sx, sy, sz, bev, seg = 3) => {
    const pm = PM.makePrimitive('cube', { size: 1 });
    for (const v of pm.verts) { v.x *= sx; v.y *= sy; v.z *= sz; }
    PM.bevelEdges(pm, new Set(pm.verts.keys()), bev, seg);
    return PM.toGeometry(pm, true);
  };
  // konik boru (iki nokta arası)
  const taper = (a, b, r0, r1, mat, name, seg = 32) => {
    const L = a.distanceTo(b);
    const g = new T.CylinderGeometry(r1, r0, L, seg, 8).rotateX(Math.PI / 2).translate(0, 0, L / 2);
    return add(place(g, a, b.clone().sub(a)), mat, name);
  };
  // tırtıllı düğme (yerel Z boyunca 0..len), domlu uç
  const knob = (r, len, nTeeth = 28) => {
    const prof = fillet([[0, 0], [r * 0.8, 0, 0], [r, len * 0.12, r * 0.15], [r, len * 0.82, r * 0.2], [r * 0.82, len, r * 0.35], [0, len + r * 0.12]], 5);
    return knurl(lathe(prof, nTeeth * 4), len * 0.14, len * 0.8, nTeeth, 0.07);
  };

  // ---------- ana ölçüler ----------
  const OY = 0.02;
  const H = V(0, 0.04 + OY - 0.02, 0.52);            // pergel başı (menteşe) merkezi
  const F = V(0, 0.15 + OY - 0.02, 0.056);           // arka bacak ayağı (taban yuvası)
  const BC = V(0, 0.12 + OY - 0.02, 0);              // taban merkezi
  const angB = 40 * D2R;
  const dirB = V(0, -Math.sin(angB), -Math.cos(angB));
  const dirA = F.clone().sub(H).normalize();
  const E = H.clone().addScaledVector(dirB, 0.30);   // ön bacak ucu
  const P = H.clone().addScaledVector(dirB, 0.345);  // kafa mafsalı
  const dH = V(0, -0.21, -1).normalize();            // kafanın ışık yönü
  const X = V(1, 0, 0);

  // ---------- taban ----------
  const R0 = 0.112, TH = 0.036;
  const baseProf = fillet([[0, 0.003], [R0 - 0.004, 0.003, 0], [R0, 0.008, 0.004], [R0, TH - 0.012, 0.004], [R0 - 0.013, TH, 0.012], [0.05, TH, 0.0], [0.046, TH - 0.0015, 0.001], [0, TH - 0.0015]], 6);
  add(place(lathe(baseProf, 96), BC, Zax), GRAPH, 'Taban');
  add(place(lathe([[0, 0], [R0 - 0.006, 0], [R0 - 0.004, 0.003], [0, 0.003]], 96), BC, Zax), FELT, 'Keçe');
  // tabanın üst yüzeyine gömülü pirinç halka
  add(place(new T.TorusGeometry(0.048, 0.0018, 12, 120), BC.clone().add(V(0, 0, TH - 0.0012)), Zax), BRASS, 'Taban halkası');
  // ayak yuvası (pergel iğnesi kabı)
  const cupProf = fillet([[0, TH - 0.002], [0.019, TH - 0.002], [0.019, TH + 0.002, 0.003], [0.0145, TH + 0.009, 0.006], [0.0115, F.z - 0.004, 0.002], [0.0125, F.z, 0.001], [0.0075, F.z, 0.001], [0.0075, F.z - 0.01]], 5);
  add(place(lathe(cupProf, 64), V(F.x, F.y, 0), Zax), BRASS, 'Ayak yuvası');
  // yuva sıkma vidası (+x yönünde)
  add(place(knob(0.0042, 0.009, 16), V(0.012, F.y, F.z - 0.011), X), STEEL, 'Yuva vidası');
  // karartma göstergesi: tabanda küçük ışıklı nokta
  add(place(new T.SphereGeometry(0.0022, 16, 8).scale(1, 1, 0.4), BC.clone().add(V(0.0, -0.075, TH - 0.0004)), Zax), { color: '#000', emissive: '#ffb066', emissiveStrength: 1.2, rough: 0.3 }, 'Gösterge');

  // ---------- bacaklar ----------
  const Atop = H.clone().addScaledVector(dirA, 0.012);
  taper(F.clone().addScaledVector(dirA, 0.004), Atop, 0.0058, 0.0074, STEEL, 'Arka bacak');
  // arka bacak alt bileziği
  add(place(lathe(fillet([[0.0075, 0], [0.0088, 0.001, 0.001], [0.0088, 0.016, 0.001], [0.0072, 0.019]], 4), 48), F.clone().addScaledVector(dirA, -0.004), dirA.clone().negate()), BRASS, 'Bilezik A');
  taper(H.clone().addScaledVector(dirB, 0.012), E, 0.0074, 0.0056, STEEL, 'Ön bacak');
  add(place(lathe(fillet([[0.0062, 0], [0.0075, 0.002, 0.001], [0.0075, 0.016, 0.001], [0.0058, 0.018]], 4), 48), E.clone().addScaledVector(dirB, 0.004), dirB.clone().negate()), BRASS, 'Bilezik B');

  // ---------- menteşe (pergel başı), eksen x ----------
  const disc = (r, t, rr) => lathe(fillet([[0, -t / 2], [r, -t / 2, rr], [r, t / 2, rr], [0, t / 2]], 5), 96);
  add(place(disc(0.03, 0.008, 0.003), H.clone().add(V(0.012, 0, 0)), X), STEEL, 'Yanak +');
  add(place(disc(0.03, 0.008, 0.003), H.clone().add(V(-0.012, 0, 0)), X), STEEL, 'Yanak −');
  add(place(disc(0.026, 0.016, 0.002), H, X), BRASS, 'Göbek');
  // bacak çatalları: yanakları bacaklara bağlayan kulaklar
  for (const s of [1, -1]) {
    const g = rbox(0.008, 0.018, 0.03, 0.0025);
    g.translate(0, 0, -0.03);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, -1), dirA)); g.translate(H.x + 0.012 * s, H.y, H.z);
    add(g, STEEL, 'Çatal A');
  }
  {
    const g = rbox(0.016, 0.016, 0.034, 0.003);
    g.translate(0, 0, -0.032);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, -1), dirB)); g.translate(H.x, H.y, H.z);
    add(g, BRASS, 'Dil B');
  }
  // eksen: +x tarafında tırtıllı germe düğmesi, −x tarafında domlu vida başı
  add(place(knob(0.0145, 0.011, 36), H.clone().add(V(0.016, 0, 0)), X), BRASS, 'Germe düğmesi');
  add(place(lathe(fillet([[0, 0], [0.008, 0, 0.002], [0.007, 0.003, 0.002], [0, 0.0045]], 5), 48), H.clone().add(V(-0.016, 0, 0)), X.clone().negate()), STEEL, 'Vida başı');
  // sap (karartma düğmesi)
  const top = H.clone().add(V(0, 0, 0.026));
  add(place(lathe(fillet([[0.0065, 0], [0.0065, 0.008, 0.002], [0.0045, 0.012, 0.002], [0.0045, 0.018], [0, 0.018]], 4), 48), top.clone().add(V(0, 0, -0.006)), Zax), STEEL, 'Sap boynu');
  add(place(knob(0.0095, 0.058, 32), top.clone().add(V(0, 0, 0.012)), Zax), STEEL_D, 'Sap');

  // ---------- pergel yayı (açı kilidi) ----------
  const RA = 0.17, phiA = Math.atan2(-dirA.y, -dirA.z) * -1; // açı: (0, sinφ, −cosφ)
  const phi = d => Math.atan2(d.y, -d.z);
  const pA = phi(dirA), pB = phi(dirB);
  {
    const sh = new T.Shape();
    const a1 = pB - 12 * D2R, a2 = pA + 3 * D2R, r1 = RA - 0.0055, r2 = RA + 0.0055;
    const P2 = (r, f) => [r * Math.sin(f), -r * Math.cos(f)];
    sh.moveTo(...P2(r1, a1));
    for (let i = 0; i <= 48; i++) sh.lineTo(...P2(r1, a1 + (a2 - a1) * i / 48));
    for (let i = 0; i <= 48; i++) sh.lineTo(...P2(r2, a2 - (a2 - a1) * i / 48));
    const g = new T.ExtrudeGeometry(sh, { depth: 0.0025, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 3, curveSegments: 4 });
    g.translate(0, 0, -0.00125);
    g.applyMatrix4(new T.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
    g.translate(H.x - 0.0095, H.y, H.z);
    add(g, BRASS, 'Yay');
    // yay ucu durdurma topuzu
    const tip = V(0, RA * Math.sin(a1), -RA * Math.cos(a1)).add(H);
    add(place(new T.SphereGeometry(0.0042, 24, 12), tip.clone().add(V(-0.0095, 0, 0)), X), BRASS, 'Yay topuzu');
    // açı bölmeleri: yayın dış (+x) yüzüne kazınmış derece çizgileri
    const ticks = [];
    for (let d = -50; d <= 10; d += 2.5) {
      const f = d * D2R, big = Math.abs(d % 10) < 0.01, len = big ? 0.0065 : 0.0035;
      const g = new T.BoxGeometry(0.0006, 0.0005, len);
      g.translate(0, 0, (RA + 0.0055) - len / 2 + 0.0002);
      g.applyMatrix4(new T.Matrix4().makeRotationX(-(Math.PI - f)));
      g.translate(H.x - 0.0095 + 0.002, H.y, H.z);
      ticks.push(g);
    }
    const tg = mergeGeos(ticks);
    add(tg, { color: '#2a2118', metal: 0.3, rough: 0.6 }, 'Bölmeler');
  }
  // yayın arka bacağa perçinlendiği kelepçe
  const clampAt = (dir, name, withKnob) => {
    const c = H.clone().addScaledVector(dir, RA);
    const g = rbox(0.024, 0.018, 0.022, 0.003);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Zax, dir)); g.translate(c.x - 0.003, c.y, c.z);
    add(g, STEEL_D, name);
    if (withKnob) add(place(knob(0.0085, 0.013, 24), c.clone().add(V(0.009, 0, 0)), X), BRASS, name + ' düğmesi');
    else add(place(lathe(fillet([[0, 0], [0.004, 0, 0.0015], [0, 0.002]], 3), 24), c.clone().add(V(-0.0155, 0, 0)), X.clone().negate()), STEEL, name + ' perçini');
  };
  clampAt(dirA, 'Yay kelepçesi A', false);
  clampAt(dirB, 'Yay kilidi B', true);

  // ---------- kafa çatalı ----------
  {
    // ön bacak ucundan x ekseninde geçen köprü + iki yan plaka
    const W = 0.0305;
    add(place(lathe(fillet([[0, -W - 0.002], [0.0055, -W - 0.002, 0.002], [0.0055, W + 0.002, 0.002], [0, W + 0.002]], 4), 32), E, X), STEEL, 'Çatal köprüsü');
    for (const s of [1, -1]) {
      const sh = new T.Shape();
      const L = P.distanceTo(E), w1 = 0.0065, w2 = 0.0095;
      // yerel u: E→P boyunca, v: dikey
      sh.moveTo(0, -w1);
      sh.lineTo(L, -w2);
      sh.absarc(L, 0, w2, -Math.PI / 2, Math.PI / 2, false);
      sh.lineTo(0, w1);
      sh.absarc(0, 0, w1, Math.PI / 2, Math.PI * 1.5, false);
      const g = new T.ExtrudeGeometry(sh, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 16 });
      g.translate(0, 0, -0.0011);
      const u = P.clone().sub(E).normalize(), w = X.clone(), v = w.clone().cross(u);
      g.applyMatrix4(new T.Matrix4().makeBasis(u, v, w));
      g.translate(E.x + W * s, E.y, E.z);
      add(g, STEEL, 'Çatal plakası');
    }
    add(place(knob(0.0085, 0.011, 24), P.clone().add(V(W + 0.0015, 0, 0)), X), BRASS, 'Kafa düğmesi');
    add(place(lathe(fillet([[0, 0], [0.0065, 0, 0.002], [0.0055, 0.0025, 0.002], [0, 0.0035]], 4), 32), P.clone().add(V(-W - 0.0015, 0, 0)), X.clone().negate()), STEEL, 'Kafa vidası');
    // kafa yanlarında pivot göbekleri (kafa yüzeyi → plaka arası pul)
    for (const s of [1, -1]) add(place(lathe(fillet([[0, 0], [0.0075, 0, 0.0008], [0.0075, W - 0.02, 0.0008], [0, W - 0.02]], 3), 40), P.clone().add(V(0.02 * s, 0, 0)), X.clone().multiplyScalar(s)), BRASS, 'Pivot pulu');
  }

  // ---------- kafa: altıgen "kurşun kalem" gövde ----------
  const up = dH.clone().negate();
  const HR = 0.0265;   // altıgen köşe yarıçapı
  {
    // altıgen gövde (kalem): üstte sivriltilmiş altıgen piramit, altta pirinç bileziğe oturur
    const hex = fillet([[0, -0.085], [HR - 0.0012, -0.085, 0], [HR, -0.0835, 0.001], [HR, -0.006, 0.0], [HR * 0.62, 0.006, 0.0], [0.006, 0.0135, 0.003], [0, 0.0142]], 4);
    add(place(lathe(hex, 6).toNonIndexed(), P, up, Math.PI / 6), GRAPH, 'Kafa');
    add(place(lathe(fillet([[HR * 0.86, 0], [HR + 0.0008, 0.0006, 0.0005], [HR + 0.0008, 0.0075, 0.0005], [HR * 0.86, 0.0081]], 3), 96), P.clone().addScaledVector(up, -0.0205), up), BRASS, 'Kafa bileziği');
    // alt pirinç bilezik ve yuvarlak, hafif açılan başlık (abajur)
    add(place(lathe(fillet([[0, -0.0915], [0.0262, -0.0915, 0.0008], [0.0262, -0.084, 0.0008], [0, -0.084]], 3), 96), P, up), BRASS, 'Başlık bileziği');
    add(place(lathe(fillet([[0.0322, -0.132], [0.0336, -0.1365, 0.0008], [0.0362, -0.1365, 0.0015], [0.0352, -0.131, 0.006], [0.0252, -0.096, 0.002], [0.0248, -0.091]], 5), 96), P, up), { ...BRASS, rough: 0.33 }, 'Başlık');
    // iç yansıtıcı (saten beyaz) ve LED dağıtıcı
    add(place(lathe([[0.0323, -0.1322], [0.0175, -0.103], [0.0, -0.103]], 96), P, up), { color: '#e9e5dd', metal: 0.5, rough: 0.25 }, 'Yansıtıcı');
    add(place(lathe(fillet([[0, -0.1072], [0.0168, -0.1072, 0], [0.0174, -0.106, 0.0006], [0.0174, -0.1035], [0, -0.1035]], 3), 64), P, up), { color: '#fff6e8', emissive: '#ffcf8f', emissiveStrength: 2.4, rough: 0.4 }, 'Dağıtıcı');
  }
  // ışık
  const lampPos = P.clone().addScaledVector(dH, 0.112);
  const lamba = api.light('spot', { name: 'Lamba', power: 17, color: '#ffcf96', p: lampPos.toArray(), target: lampPos.clone().addScaledVector(dH, 1).toArray(), angle: 108, blend: 0.45, shadow: false, radius: 0.015 });
  lamba.quaternion.setFromUnitVectors(V(0, 0, -1), dH); lamba.updateMatrixWorld(true);
  // Hata geçici çözümü: THREE.SpotLight kurucusu konumu DEFAULT_UP'a (Biçim'de 0,0,1) koyuyor; ışık nesnenin 1 m
  // gerisinde kalıyor. İç ışığı nesne merkezine geri al.
  lamba.userData.light.position.set(0, 0, 0); lamba.userData.light.target.position.set(0, 0, -1); lamba.updateMatrixWorld(true);
  api.light('point', { name: 'Lamba sızıntısı', power: 0.25, color: '#ffc98a', p: lampPos.clone().addScaledVector(dH, 0.02).toArray() });

  // ---------- kablo ----------
  const nB = V(0, Math.cos(angB), -Math.sin(angB));      // ön bacağın iç yüzü (arka bacağa bakan)
  const nA = V(0, -dirA.z, dirA.y).multiplyScalar(-1);    // arka bacağın iç yüzü
  const backH = V(0, up.z, -up.y).normalize();            // kafanın arka yüzü
  const cablePts = [
    P.clone().addScaledVector(up, -0.03).addScaledVector(backH, 0.0235),
    P.clone().addScaledVector(up, -0.024).addScaledVector(backH, 0.036),
    E.clone().addScaledVector(nB, 0.02).addScaledVector(dirB, 0.01),
    E.clone().addScaledVector(nB, 0.0115).addScaledVector(dirB, -0.04),
    H.clone().addScaledVector(dirB, 0.2).addScaledVector(nB, 0.0115),
    H.clone().addScaledVector(dirB, 0.08).addScaledVector(nB, 0.0115),
    H.clone().add(V(-0.022, 0, -0.04)),
    H.clone().addScaledVector(dirA, 0.08).addScaledVector(nA, 0.0115),
    H.clone().addScaledVector(dirA, 0.3).addScaledVector(nA, 0.0115),
    F.clone().addScaledVector(dirA, -0.05).addScaledVector(nA, 0.0115),
    F.clone().addScaledVector(dirA, -0.022).addScaledVector(nA, 0.011),
    F.clone().addScaledVector(dirA, -0.006).addScaledVector(nA, 0.006),
  ];
  const feed = new T.CatmullRomCurve3([V(0, BC.y + R0 - 0.01, 0.014), V(0, BC.y + R0 + 0.01, 0.006), V(0.004, BC.y + R0 + 0.05, 0.0028), V(0.04, BC.y + R0 + 0.16, 0.0028), V(0.02, 0.72, 0.0028)], false, 'centripetal');
  add(new T.TubeGeometry(feed, 300, 0.0027, 12, false), CABLE, 'Besleme kablosu');
  add(place(lathe(fillet([[0.0036, 0], [0.006, 0.0, 0.0015], [0.0052, 0.009, 0.002], [0.0032, 0.011]], 4), 32), V(0, BC.y + R0 - 0.003, 0.014), V(0, 1, -0.25)), RUBBER, 'Taban kablo koruması');
  const curve = new T.CatmullRomCurve3(cablePts, false, 'centripetal');
  add(new T.TubeGeometry(curve, 600, 0.0027, 12, false), CABLE, 'Kablo');
  // kablo kelepçeleri
  const clip = (pt, dir, nrm) => {
    const g = new T.TorusGeometry(0.0115 * 0.5 + 0.004, 0.0012, 8, 32);
    g.scale(1, 1.35, 1);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Zax, dir.clone().normalize()));
    g.translate(...pt.clone().addScaledVector(nrm, 0.0055).toArray());
    add(g, BRASS, 'Kablo kelepçesi');
  };
  clip(H.clone().addScaledVector(dirB, 0.14), dirB, nB);
  clip(H.clone().addScaledVector(dirB, 0.25), dirB, nB);
  clip(H.clone().addScaledVector(dirA, 0.15), dirA, nA);
  clip(H.clone().addScaledVector(dirA, 0.33), dirA, nA);
  // kablo girişi (lastik koruma)
  add(place(lathe(fillet([[0.0036, 0], [0.0052, 0.0, 0.001], [0.0046, 0.01, 0.002], [0.0032, 0.012]], 4), 32), cablePts[0].clone().addScaledVector(backH, -0.002), backH), RUBBER, 'Kablo koruması');
}
