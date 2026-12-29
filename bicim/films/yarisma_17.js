// Yarışma 17 — "Zikzak": 1980'ler Memphis üslubunda eklemli masa lambası.
// Pembe lake taban (siyah dalga çizgileri, konfeti), sarı bilye mafsal, kobalt çift kol + yay,
// turkuaz dirsek, sarı şimşek-zikzak üst kol + siyah paralel bağlantı, kırmızı koni abajur (puantiyeli).
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // eslint-disable-line no-unused-vars
import { kit } from './lib/mekanizma.js';

export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const YAW = 22;                                   // kol düzlemi YZ; ön kameraya biraz döndür
  const SC = 1.2;                                   // tüm lamba ölçeği
  const root = api.empty({ name: 'Zikzak lamba', rot: [0, 0, YAW], s: SC });
  const K = kit(api, root);
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const toWorld = v => v.clone().multiplyScalar(SC).applyAxisAngle(V(0, 0, 1), YAW * Math.PI / 180);

  // ---------- malzemeler (Memphis paleti, lake/plastik) ----------
  const lake = (color, o = {}) => ({ color, metal: 0, rough: 0.42, specular: 0.35, clearcoat: 0.25, clearcoatRough: 0.1, ...o });
  const M = {
    pink: lake('#b8215f', { surf: { type: 'paint', scale: 1 } }),
    yellow: lake('#b38c00'),
    cobalt: lake('#0b22b0'),
    teal: lake('#00705f'),
    red: lake('#7a0803', { surf: { type: 'paint', scale: 1 } }),
    black: { color: '#121214', metal: 0, rough: 0.38, clearcoat: 0.5, clearcoatRough: 0.2 },
    rubber: { color: '#151515', rough: 0.85, specular: 0.3 },
    cable: { color: '#18181a', rough: 0.55, specular: 0.5 },
    steel: { color: '#c3c8cf', metal: 0.85, rough: 0.24 },
    cream: { color: '#fff4e2', rough: 0.6, emissive: '#ffd9a8', emissiveStrength: 0.35 },
    white: lake('#dcd7cd'),
  };

  // ---------- yardımcılar ----------
  // köşe yuvarlatmalı profil: [[r, z, yuvarlama], ...] → nokta listesi (kuadratik Bezier fileto)
  const fillet = (pts, n = 6) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, y, rad = 0] = pts[i];
      if (!rad || i === 0 || i === pts.length - 1) { out.push(new THREE.Vector2(x, y)); continue; }
      const B = new THREE.Vector2(x, y), A = new THREE.Vector2(...pts[i - 1]), C = new THREE.Vector2(...pts[i + 1]);
      const p1 = B.clone().add(A.clone().sub(B).setLength(Math.min(rad, A.distanceTo(B) * 0.49)));
      const p2 = B.clone().add(C.clone().sub(B).setLength(Math.min(rad, C.distanceTo(B) * 0.49)));
      for (let k = 0; k <= n; k++) {
        const t = k / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
        out.push(new THREE.Vector2(a * p1.x + b * B.x + c * p2.x, a * p1.y + b * B.y + c * p2.y));
      }
    }
    return out;
  };
  // dönel yüzey: profil (r, z) yerel z ekseni çevresinde
  const lathe = (pts, mat, o = {}) => {
    const g = new THREE.LatheGeometry(fillet(pts, o.fn || 6), o.seg || 64).rotateX(Math.PI / 2);
    return K.add(g, mat, o);
  };
  const Q = new THREE.Quaternion();
  const toLocalAxis = (geo, axis) => geo.applyQuaternion(Q.setFromUnitVectors(V(0, 0, 1), axis.clone().normalize()));

  // ---------- TABAN ----------
  const RB = 0.118, HB = 0.034;
  lathe([[0, 0.012], [RB - 0.006, 0.012, 0.004], [RB, HB - 0.01, 0.009], [RB - 0.012, HB, 0.01], [0, HB]], M.pink, { name: 'Taban', fn: 8 });
  // siyah kaide (Memphis: siyah üstüne beyaz benekler)
  lathe([[0, 0.004], [RB + 0.004, 0.004, 0.003], [RB + 0.004, 0.0135, 0.003], [0, 0.0135]], M.black, { name: 'Kaide', fn: 5 });
  for (let k = 0; k < 44; k++) {
    const a = k / 44 * Math.PI * 2, rr = RB + 0.0041;
    const g = new THREE.SphereGeometry(0.0019, 12, 6).scale(1, 1, 0.3);
    toLocalAxis(g, V(Math.cos(a), Math.sin(a), 0));
    K.add(g, M.white, { p: [Math.cos(a) * rr, Math.sin(a) * rr, 0.0088 + (k % 2 ? 0.0018 : -0.0018)], name: 'Benek' });
  }
  lathe([[0, 0], [RB - 0.012, 0, 0.002], [RB - 0.01, 0.0045], [0, 0.0045]], M.rubber, { name: 'Taban lastiği' });
  // üst yüzde siyah Memphis dalgaları (yarı gömülü teller)
  const squig = (r0, a0, a1, amp, freq, rad) => {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, a = a0 + (a1 - a0) * t, r = r0 + amp * Math.sin(t * freq * Math.PI * 2);
      pts.push([Math.cos(a) * r, Math.sin(a) * r, HB + rad * 0.35]);
    }
    return K.tube(pts, rad, M.black, { seg: 240, rseg: 8, name: 'Dalga' });
  };
  squig(0.088, -2.9, 0.15, 0.007, 5.5, 0.0024);
  squig(0.088, 0.75, 2.45, 0.007, 3.5, 0.0024);
  // konfeti: küçük diskler ve üçgenler
  const confetti = [
    [-0.055, -0.03, 'yellow', 'disk'], [0.045, -0.05, 'teal', 'disk'], [-0.03, -0.068, 'cobalt', 'tri', 30],
    [0.07, 0.02, 'yellow', 'tri', 75], [-0.07, 0.035, 'teal', 'tri', 10], [0.02, -0.09, 'cobalt', 'disk'],
    [-0.085, -0.035, 'cobalt', 'disk'], [0.068, -0.025, 'cobalt', 'tri', 200], [-0.04, 0.075, 'yellow', 'disk'],
  ];
  for (const [x, y, c, kind, rot = 0] of confetti) {
    if (kind === 'disk') K.cyl(0.0055, 0.0016, M[c], { p: [x, y, HB + 0.0005], seg: 24, name: 'Konfeti' });
    else {
      const s = new THREE.Shape(); const R = 0.008;
      for (let k = 0; k < 3; k++) { const a = rot * Math.PI / 180 + k * Math.PI * 2 / 3; k ? s.lineTo(Math.cos(a) * R, Math.sin(a) * R) : s.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0006, bevelSegments: 2 });
      K.add(g, M[c], { p: [x, y, HB], name: 'Konfeti üçgen' });
    }
  }
  // anahtar: ön kenarda siyah yuva + kırmızı düğme
  lathe([[0, 0], [0.011, 0, 0.002], [0.011, 0.005, 0.003], [0, 0.005]], M.black, { p: [0, -0.078, HB - 0.001], name: 'Anahtar yuvası' });
  lathe([[0, 0], [0.007, 0, 0.001], [0.007, 0.006, 0.004], [0, 0.0075]], M.red, { p: [0, -0.078, HB + 0.003], name: 'Anahtar düğmesi' });

  // ---------- ALT MAFSAL ----------
  const P0 = V(0, 0.035, 0.078);
  lathe([[0, 0], [0.024, 0, 0.003], [0.024, 0.004, 0.003], [0.013, 0.01, 0.006], [0.011, P0.z - HB - 0.02], [0, P0.z - HB - 0.02]], M.cobalt, { p: [0, P0.y, HB - 0.001], name: 'Ayak' });
  K.sphere(0.024, M.yellow, { p: P0, seg: 48, name: 'Bilye mafsal' });
  const knob = (c, dir, name, hw = 0.024) => {   // tırtıllı sıkma topuzu + karşı tarafta yarıklı vida
    const d = dir.clone().normalize();
    const g = new THREE.CylinderGeometry(0.011, 0.011, 0.009, 40, 1).rotateX(Math.PI / 2);
    // tırtıl: çevrede ince oluklar
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y);
      if (r > 0.0105) { const a = Math.atan2(y, x), k = 1 - 0.06 * (Math.cos(a * 20) > 0 ? 1 : 0); pos.setX(i, x * k); pos.setY(i, y * k); }
    }
    toLocalAxis(g, d);
    K.add(g, M.black, { p: c.clone().add(d.clone().multiplyScalar(hw + 0.0055)), name });
    lathe([[0, 0], [0.0055, 0, 0.001], [0.006, 0.003, 0.002], [0, 0.0045]], M.black, { p: c.clone().add(d.clone().multiplyScalar(hw + 0.0098)), axis: d, name: name + ' kapak' });
    K.cyl(0.003, 2 * hw + 0.004, M.steel, { p: c, axis: d, name: 'Mil' });
    // karşı taraf: yarıklı çelik vida başı
    const nd = d.clone().negate();
    lathe([[0, 0], [0.006, 0, 0.0008], [0.0058, 0.0022, 0.0025], [0, 0.0032]], M.steel, { p: c.clone().add(nd.clone().multiplyScalar(hw - 0.0004)), axis: nd, name: 'Vida' });
    const slot = new THREE.BoxGeometry(0.0095, 0.0014, 0.002);
    toLocalAxis(slot, nd);
    K.add(slot, M.black, { p: c.clone().add(nd.clone().multiplyScalar(hw + 0.0024)), name: 'Vida yarığı' });
  };
  // mil: kollar ile mafsal arasında
  K.cyl(0.0035, 0.056, M.steel, { p: P0, axis: 'x', name: 'Alt mil' });
  knob(P0, V(1, 0, 0), 'Alt topuz');

  // ---------- ALT KOL (kobalt çift çubuk) ----------
  const P1 = V(0, 0.105, 0.355);
  const armDir = P1.clone().sub(P0).normalize();
  for (const sx of [-1, 1]) {
    const a = P0.clone().add(V(sx * 0.0205, 0, 0)), b = P1.clone().add(V(sx * 0.0205, 0, 0));
    K.bar(a, b, 0.0062, M.cobalt, { seg: 28, name: 'Alt kol' });
    // uç pulları (yuvarlak göz)
    K.cyl(0.0095, 0.006, M.cobalt, { p: a, axis: 'x', seg: 32, name: 'Kol gözü' });
    K.cyl(0.0095, 0.006, M.cobalt, { p: b, axis: 'x', seg: 32, name: 'Kol gözü' });
    for (const t of [0.14, 0.18, 0.82, 0.86]) K.torus(0.0063, 0.0012, (t * 100) % 8 < 3 ? M.white : M.black, { p: a.clone().lerp(b, t), axis: armDir, seg: 32, rseg: 8, name: 'Bilezik' });
  }
  // ara köprü (sarı küçük küre — Memphis detayı)
  const mid = P0.clone().lerp(P1, 0.5);
  K.cyl(0.0032, 0.041, M.steel, { p: mid, axis: 'x', name: 'Köprü mili' });
  K.sphere(0.0085, M.yellow, { p: mid, seg: 32, name: 'Köprü bilyesi' });

  // ---------- YAY (çelik helis, tabandan alt kola) ----------
  const spring = (A, B, R, wr, turns, name) => {
    const ax = B.clone().sub(A), L = ax.length(); ax.normalize();
    const u = V(1, 0, 0).sub(ax.clone().multiplyScalar(ax.x)).normalize(), w = ax.clone().cross(u);
    const pts = [], hook = 0.012;
    pts.push(A.clone());
    for (let i = 0; i <= turns * 24; i++) {
      const t = i / (turns * 24), a = t * turns * Math.PI * 2, s = hook + t * (L - 2 * hook);
      pts.push(A.clone().add(ax.clone().multiplyScalar(s)).add(u.clone().multiplyScalar(Math.cos(a) * R)).add(w.clone().multiplyScalar(Math.sin(a) * R)));
    }
    pts.push(B.clone());
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    K.add(new THREE.TubeGeometry(c, pts.length * 3, wr, 8, false), M.steel, { name, axis: 'z' });
  };
  const sA = V(0, 0.072, 0.052), sB = P0.clone().lerp(P1, 0.62).add(V(0, 0.016, -0.004));
  spring(sA, sB, 0.0065, 0.0011, 18, 'Yay');
  K.cyl(0.006, 0.006, M.black, { p: sA.clone().add(V(0, 0, -0.003)), name: 'Yay tutucu' });
  K.bar(sB, sB.clone().add(V(0, -0.016, 0.004)), 0.0018, M.steel, { name: 'Yay askısı' });

  // ---------- DİRSEK ----------
  lathe([[0, -0.016], [0.021, -0.016, 0.004], [0.021, 0.016, 0.004], [0, 0.016]], M.teal, { p: P1, axis: V(1, 0, 0), name: 'Dirsek' });
  knob(P1, V(1, 0, 0), 'Dirsek topuzu', 0.0168);

  // ---------- ÜST KOL: sarı şimşek zikzak ----------
  const P2 = V(0, -0.125, 0.468);
  {
    const a = new THREE.Vector2(P1.y, P1.z), b = new THREE.Vector2(P2.y, P2.z);
    const u = b.clone().sub(a), L = u.length(); u.normalize();
    const n = new THREE.Vector2(-u.y, u.x);
    const lead = 0.034, N = 5, amp = 0.017;
    const pts = [a.clone(), a.clone().add(u.clone().multiplyScalar(lead))];
    for (let k = 1; k < N; k++) pts.push(a.clone().add(u.clone().multiplyScalar(lead + (L - 2 * lead) * k / N)).add(n.clone().multiplyScalar(amp * (k % 2 ? 1 : -1))));
    pts.push(b.clone().sub(u.clone().multiplyScalar(lead)), b.clone());
    const hw = 0.0055, left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const d0 = i > 0 ? pts[i].clone().sub(pts[i - 1]).normalize() : null;
      const d1 = i < pts.length - 1 ? pts[i + 1].clone().sub(pts[i]).normalize() : null;
      const n0 = d0 && new THREE.Vector2(-d0.y, d0.x), n1 = d1 && new THREE.Vector2(-d1.y, d1.x);
      let m = n0 && n1 ? n0.clone().add(n1).normalize() : (n0 || n1).clone();
      const k = n0 && n1 ? 1 / Math.max(0.35, m.dot(n1)) : 1;
      left.push(pts[i].clone().add(m.clone().multiplyScalar(hw * k)));
      right.push(pts[i].clone().sub(m.clone().multiplyScalar(hw * k)));
    }
    const s = new THREE.Shape(left.concat(right.reverse()));
    const T = 0.009;
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0022, bevelSegments: 4, curveSegments: 4 });
    g.translate(0, 0, -T / 2);
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));   // (a,b,c) → (c,a,b)
    K.add(g, M.yellow, { name: 'Zikzak kol' });
  }
  // paralel bağlantı çubuğu (siyah, +x yanda)
  {
    const off = V(0.0215, 0, 0);
    const a = P1.clone().add(off).add(V(0, -0.012, -0.012)), b = P2.clone().add(off).add(V(0, 0.01, -0.016));
    K.bar(a, b, 0.0035, M.black, { seg: 20, name: 'Bağlantı çubuğu' });
    K.sphere(0.0055, M.black, { p: a, name: 'Bağlantı ucu' });
    K.sphere(0.0055, M.black, { p: b, name: 'Bağlantı ucu' });
    spring(a.clone().add(V(0.008, 0.02, 0.006)), b.clone().add(V(0.008, -0.03, 0.002)), 0.004, 0.0008, 22, 'Üst yay');
  }

  // ---------- BAŞ MAFSALI ----------
  K.sphere(0.0155, M.cobalt, { p: P2, seg: 48, name: 'Baş bilyesi' });
  knob(P2, V(1, 0, 0), 'Baş topuzu', 0.0145);

  // ---------- ABAJUR: kırmızı koni ----------
  const d = V(0, -0.3, -1).normalize();          // ışık yönü
  const T0 = P2.clone().add(d.clone().multiplyScalar(0.03));   // abajur tepe merkezi
  K.bar(P2, T0, 0.0065, M.black, { seg: 24, name: 'Boyun' });
  const up = d.clone().negate();                  // yerel +z = abajurun tepesi
  const H = 0.122, R1 = 0.023, R2 = 0.08, wall = 0.0035;
  lathe([[R2 + 0.001, -H - 0.004], [R2, -H, 0.004], [R1 + 0.004, 0.006, 0.01], [0, 0.006]], M.red, { p: T0, axis: up, fn: 8, name: 'Abajur' });
  lathe([[0, 0.001], [R1 + 0.002 - wall * 0.3, 0.0, 0.008], [R2 - wall, -H - 0.001]], M.cream, { p: T0, axis: up, fn: 8, name: 'Abajur içi' });
  // dudak: turkuaz simit halka
  K.torus(R2 - 0.0005, 0.0042, M.teal, { p: T0.clone().add(d.clone().multiplyScalar(H + 0.002)), axis: up, seg: 96, rseg: 16, name: 'Abajur dudağı' });
  // tepe başlığı: sarı koni (Memphis)
  K.cone(0.015, 0.026, M.yellow, { p: T0.clone().add(up.clone().multiplyScalar(0.017)), axis: up, seg: 40, name: 'Tepe konisi' });
  // puantiye: abajur yüzeyine siyah yassı noktalar
  {
    const bx = V(1, 0, 0), by = up.clone().cross(bx).normalize();
    let i = 0;
    for (const [hf, n0, ph] of [[0.3, 7, 0], [0.55, 9, 0.5], [0.8, 11, 0]]) {
      const z = -H * hf, r = R1 + (R2 - R1) * hf + 0.0012;
      for (let k = 0; k < n0; k++) {
        const a = (k + ph) / n0 * Math.PI * 2;
        const radial = bx.clone().multiplyScalar(Math.cos(a)).add(by.clone().multiplyScalar(Math.sin(a)));
        const p = T0.clone().add(up.clone().multiplyScalar(z)).add(radial.clone().multiplyScalar(r));
        // koni yüzey normali
        const slope = (R2 - R1) / H, nrm = radial.clone().add(up.clone().multiplyScalar(slope)).normalize();
        const g = new THREE.SphereGeometry(0.0052, 20, 10).scale(1, 1, 0.18);
        toLocalAxis(g, nrm);
        K.add(g, i++ % 3 === 1 ? M.white : M.black, { p, name: 'Puantiye' });
      }
    }
  }
  // duy + ampul
  const sock = T0.clone().add(d.clone().multiplyScalar(0.026));
  K.cyl(0.0125, 0.03, M.black, { p: sock, axis: d, seg: 32, name: 'Duy' });
  const bulbC = T0.clone().add(d.clone().multiplyScalar(0.062));
  K.cyl(0.009, 0.012, M.steel, { p: T0.clone().add(d.clone().multiplyScalar(0.044)), axis: d, name: 'Ampul dibi' });
  lathe([[0, -0.006], [0.009, -0.006], [0.012, 0.004, 0.006], [0.021, 0.024, 0.02], [0, 0.046]], { color: '#fff2d6', emissive: '#ffd79a', emissiveStrength: 2.6, rough: 0.3 },
    { p: T0.clone().add(d.clone().multiplyScalar(0.044)), axis: d, fn: 10, name: 'Ampul' });
  // ışıklar (dünya koordinatı)
  const bw = toWorld(T0.clone().add(d.clone().multiplyScalar(0.098)));
  const tw = toWorld(bulbC.clone().add(d.clone().multiplyScalar(0.5)));
  const spot = api.light('spot', { name: 'Lamba ışığı', power: 150, color: '#ffc98a', p: bw.toArray(), target: tw.toArray(), angle: 58, blend: 0.5, shadow: false, radius: 0.02 });
  // Not: shadow: true bu ışıkta tüm koniyi karartıyor (masada koyu elips; yakın düzlem 0,02 yapılsa da,
  // ışık abajur dışına alınsa da sürüyor). Bu yüzden lamba ışığı gölgesiz.
  void spot;
  api.light('point', { name: 'Abajur içi', power: 1.2, color: '#ffd39a', p: toWorld(bulbC.clone().add(d.clone().multiplyScalar(-0.01))).toArray() });

  // ---------- KABLO ----------
  {
    const c0 = T0.clone().add(up.clone().multiplyScalar(0.012)).add(V(-0.012, 0.01, 0));
    const pts = [c0,
      P2.clone().add(V(-0.022, 0.03, -0.012)),
      P2.clone().lerp(P1, 0.5).add(V(-0.02, 0.0, -0.022)),
      P1.clone().add(V(-0.03, -0.02, -0.022)),
      P1.clone().add(V(-0.03, 0.022, -0.012)),
      P0.clone().lerp(P1, 0.6).add(V(-0.03, 0.012, 0)),
      P0.clone().lerp(P1, 0.25).add(V(-0.031, 0.014, 0)),
      V(-0.03, 0.095, 0.048), V(-0.022, 0.118, 0.02), V(-0.015, 0.14, 0.006), V(0.0, 0.2, 0.0034), V(0.04, 0.3, 0.0034), V(0.05, 0.42, 0.0034)];
    K.tube(pts, 0.0028, M.cable, { seg: 400, rseg: 10, name: 'Kablo' });
    // kablo kelepçeleri
    for (const [p, ax] of [[P0.clone().lerp(P1, 0.45).add(V(-0.026, 0.013, 0)), armDir], [P2.clone().lerp(P1, 0.5).add(V(-0.012, 0, -0.016)), P1.clone().sub(P2)]]) {
      K.torus(0.0042, 0.0013, M.teal, { p, axis: ax, seg: 24, rseg: 8, name: 'Kelepçe' });
    }
    // kablo girişi lastik kovan
    K.cyl(0.0048, 0.012, M.rubber, { p: V(-0.018, 0.122, 0.016), axis: V(0.25, 1, -0.5), name: 'Kovan' });
  }
}
