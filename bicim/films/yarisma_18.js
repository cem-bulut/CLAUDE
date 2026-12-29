// Yarışma 18: "Lupa" — laboratuvar / saatçi lambası
// Halka ışıklı büyüteç başlık (kardan askı + yan ayar düğmeleri), çift çubuklu yaylı kollar,
// tırtıllı hassas ayar düğmeleri, beyaz emaye ve paslanmaz çelik.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';
export default function (api) {
  sahne(api, { eskiIsik: true });
  const T = api.THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const Z = V(0, 0, 1);
  let nid = 0;
  const SC = 1.24; // genel ölçek
  const root = api.empty({ name: 'Lamba kökü', s: SC });

  // ---------- malzemeler ----------
  const M = {
    enamel: { color: '#d9d4c7', rough: 0.4, metal: 0, clearcoat: 0.55, clearcoatRough: 0.14, surf: { type: 'paint', scale: 1 } },
    steel: { color: '#a2a8af', metal: 0.88, rough: 0.26, clearcoat: 0.3, clearcoatRough: 0.1, surf: { type: 'chrome' } },
    brushed: { color: '#9ea4ab', metal: 0.85, rough: 0.3 },
    darkSteel: { color: '#5b6067', metal: 0.7, rough: 0.35 },
    rubber: { color: '#17181a', rough: 0.7, specular: 0.3, surf: { type: 'rubber' } },
    cable: { color: '#1d1e21', rough: 0.45, specular: 0.5, clearcoat: 0.2 },
    ink: { color: '#2a2c30', rough: 0.5, specular: 0.3 },
    glass: { color: '#ffffff', rough: 0.02, metal: 0, transmission: 1, ior: 1.52, thickness: 0.008, specular: 1, opacity: 1 },
    diffuser: { color: '#fff4e0', emissive: '#ffe2b8', emissiveStrength: 2.2, rough: 0.6, specular: 0.2 },
    ledAmber: { color: '#ffb347', emissive: '#ff9d2e', emissiveStrength: 1.2, rough: 0.3 },
  };

  // ---------- yardımcılar ----------
  const add = (geo, mat, name, o = {}) => {
    geo.computeVertexNormals();
    return api.raw(geo, { name: name || `parça ${nid++}`, castShadow: o.cast ?? true, parent: root, ...mat });
  };
  // geometri yerel z boyunca kurulur → yön d, konum p
  const orient = (geo, d, p) => {
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(Z, V(...d).normalize()));
    geo.translate(...p);
    return geo;
  };
  // köşeleri yuvarlatılmış profil: pts [[r,z,yarıçap],...]
  const fillet = (pts, seg = 6) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, y, rad] = pts[i];
      if (!rad || i === 0 || i === pts.length - 1) { out.push([x, y]); continue; }
      const P = new T.Vector2(x, y), A = new T.Vector2(...pts[i - 1]), B = new T.Vector2(...pts[i + 1]);
      const d1 = A.clone().sub(P).normalize(), d2 = B.clone().sub(P).normalize();
      const ang = Math.acos(Math.max(-1, Math.min(1, d1.dot(d2)))) / 2;
      const t = Math.min(rad / Math.tan(ang), P.distanceTo(A) * 0.5, P.distanceTo(B) * 0.5);
      const r = t * Math.tan(ang);
      const bis = d1.clone().add(d2).normalize();
      const C = P.clone().add(bis.multiplyScalar(r / Math.sin(ang)));
      const T1 = P.clone().add(d1.clone().multiplyScalar(t)), T2 = P.clone().add(d2.clone().multiplyScalar(t));
      const a1 = Math.atan2(T1.y - C.y, T1.x - C.x); let a2 = Math.atan2(T2.y - C.y, T2.x - C.x);
      let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      for (let k = 0; k <= seg; k++) { const a = a1 + da * k / seg; out.push([C.x + r * Math.cos(a), C.y + r * Math.sin(a)]); }
    }
    return out;
  };
  const lathe = (prof, seg = 64, fil = 6) => {
    const pts = fillet(prof, fil).map(([r, z]) => new T.Vector2(Math.max(r, 1e-5), z));
    return new T.LatheGeometry(pts, seg).rotateX(Math.PI / 2);
  };
  // tırtıllı düğme: profil + çevresel diş (z0..z1 bandında)
  const knurled = (prof, z0, z1, teeth = 36, depth = 0.0006, seg = 180) => {
    const g = lathe(prof, seg);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      if (z < z0 || z > z1) continue;
      const r = Math.hypot(x, y); if (r < 1e-4) continue;
      const th = Math.atan2(y, x);
      const w = Math.min(1, (z - z0) / 0.0012, (z1 - z) / 0.0012);
      const k = (r - depth * w * (1 - Math.abs(Math.cos(teeth * th / 2)) ** 0.6)) / r;
      pa.setXYZ(i, x * k, y * k, z);
    }
    return g;
  };
  const cyl = (r, len, seg = 32) => new T.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
  const tube = (pts, r, seg = 120, rs = 12) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rs, false);
  class Helix extends T.Curve {
    constructor(a, b, R, turns) { super(); this.a = V(...a); this.b = V(...b); this.R = R; this.n = turns;
      this.d = this.b.clone().sub(this.a); const u = this.d.clone().normalize();
      this.e1 = V(1, 0, 0).cross(u).lengthSq() > 1e-3 ? V(1, 0, 0).cross(u).normalize() : V(0, 1, 0).cross(u).normalize();
      this.e2 = u.clone().cross(this.e1); }
    getPoint(t, tg = V()) {
      const th = t * this.n * 2 * Math.PI;
      return tg.copy(this.a).addScaledVector(this.d, t).addScaledVector(this.e1, this.R * Math.cos(th)).addScaledVector(this.e2, this.R * Math.sin(th));
    }
  }
  const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const addv = (a, b, s = 1) => a.map((v, i) => v + b[i] * s);
  const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };

  // ---------- ölçüler ----------
  const RB = 0.112;                 // taban yarıçapı
  const P0 = [0, 0.012, 0.088];     // omuz pimi
  const a1 = 16 * Math.PI / 180, L1 = 0.385;
  const P1 = [0, P0[1] + L1 * Math.sin(a1), P0[2] + L1 * Math.cos(a1)];   // dirsek
  const C = [0, -0.112, 0.318];     // başlık merkezi
  const RO = 0.072, RI = 0.047;     // başlık dış / lens yarıçapı
  const RY = 0.090;                 // askı yayı yarıçapı
  const P2 = [0, C[1], C[2] + RY + 0.030]; // bilek (döner mafsal)
  const tilt = -17;                 // başlık eğimi (derece, x ekseni çevresinde)

  // ================= TABAN =================
  add(lathe([[0, 0], [0.104, 0, 0.002], [0.106, 0.0035, 0.001], [0, 0.0035]], 96), M.rubber, 'Kauçuk taban');
  // paslanmaz etek
  add(lathe([[0, 0.0035], [RB - 0.002, 0.0035, 0.0015], [RB, 0.006, 0.0015], [RB, 0.012, 0.0008], [0, 0.012]], 128), M.steel, 'Taban eteği');
  // emaye gövde (hafif kubbeli üst)
  add(lathe([[0, 0.012], [RB - 0.0005, 0.012], [RB - 0.0005, 0.0125, 0.001], [RB - 0.004, 0.030, 0.011], [0.06, 0.0345, 0.03], [0, 0.0355]], 128, 10), M.enamel, 'Taban gövdesi');
  // ince çelik ayırma çizgisi
  add(new T.TorusGeometry(RB - 0.0004, 0.0009, 8, 160).translate(0, 0, 0.0124), M.steel, 'Taban çıtası');

  // döner göbek (taret)
  add(orient(lathe([[0, 0], [0.034, 0, 0.002], [0.034, 0.004, 0.0015], [0.028, 0.006, 0.001], [0.026, 0.020, 0.003], [0, 0.020]], 96), [0, 0, 1], [0, 0.012, 0.033]), M.steel, 'Taret');
  add(orient(new T.TorusGeometry(0.0305, 0.0012, 8, 96), [0, 0, 1], [0, 0.012, 0.0375]), M.darkSteel, 'Taret halkası');
  // omuz çatalı: iki emaye yanak
  for (const sx of [-1, 1]) {
    const sh = new T.Shape();
    const w = 0.017, h0 = 0.050, h1 = 0.102; // yerel: x=y_dünya, y=z_dünya
    sh.moveTo(-w, h0); sh.lineTo(w, h0); sh.lineTo(w, P0[2] - 0.0); sh.absarc(0, P0[2], w, 0, Math.PI, false); sh.lineTo(-w, h0);
    const g = new T.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 3, curveSegments: 24 });
    const pa = g.attributes.position;
    const x0 = sx > 0 ? 0.0155 : -0.0215;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); pa.setXYZ(i, z + x0, x + P0[1], y); }
    add(g, M.enamel, `Omuz yanağı ${sx}`);
  }
  // omuz göbeği ve ayar düğmesi (+x)
  add(orient(cyl(0.0135, 0.028, 48), [1, 0, 0], P0), M.steel, 'Omuz göbeği');
  add(orient(knurled([[0, 0], [0.016, 0, 0.0012], [0.0165, 0.003, 0.0006], [0.0165, 0.013, 0.0008], [0.014, 0.0155, 0.002], [0, 0.0158]], 0.003, 0.013, 40), [1, 0, 0], [0.0235, P0[1], P0[2]]), M.brushed, 'Omuz düğmesi');
  add(orient(lathe([[0, 0], [0.0105, 0, 0.0008], [0.0105, 0.0012, 0.0006], [0.006, 0.0022, 0.003], [0, 0.0024]], 64), [1, 0, 0], [0.0393, P0[1], P0[2]]), M.enamel, 'Omuz düğmesi kapağı');
  add(orient(cyl(0.006, 0.003, 32), [-1, 0, 0], [-0.0235, P0[1], P0[2]]), M.steel, 'Omuz somunu');
  add(orient(new T.CylinderGeometry(0.0062, 0.0062, 0.003, 6).rotateX(Math.PI / 2), [-1, 0, 0], [-0.0262, P0[1], P0[2]]), M.steel, 'Omuz somunu 6k');

  // ---------- kontrol paneli (taban üstü, ön sağ) ----------
  const knobAt = (ang, rr, name, r = 0.011, h = 0.013, cap = true) => {
    const x = rr * Math.cos(ang), y = rr * Math.sin(ang);
    const zt = 0.0345 - (rr - 0.06) * 0.1;
    add(orient(lathe([[0, 0], [r + 0.003, 0, 0.0005], [r + 0.003, 0.0012, 0.0004], [0, 0.0012]], 64), [0, 0, 1], [x, y, zt - 0.0008]), M.steel, name + ' pulu');
    add(orient(knurled([[0, 0], [r, 0, 0.0008], [r, h - 0.003, 0.0006], [r - 0.0015, h, 0.0015], [0, h]], 0.001, h - 0.003, 30, 0.0005), [0, 0, 1], [x, y, zt]), M.brushed, name);
    if (cap) add(orient(lathe([[0, 0], [r - 0.002, 0, 0.0005], [r - 0.003, 0.0012, 0.001], [0, 0.0016]], 48), [0, 0, 1], [x, y, zt + h - 0.0002]), M.enamel, name + ' kapağı');
    // gösterge çizgisi
    const ind = new T.BoxGeometry(0.0016, r * 0.75, 0.0006); ind.translate(0, r * 0.45, zt + h + 0.0012);
    ind.rotateZ(0); add(orient(ind, [0, 0, 1], [x, y, 0]), M.ink, name + ' işareti', { cast: false });
    // ölçek çentikleri
    for (let k = 0; k <= 10; k++) {
      const a = (-135 + 27 * k) * Math.PI / 180 + Math.PI / 2;
      const rm = r + 0.0055, len = k % 5 === 0 ? 0.004 : 0.0025;
      const tk = new T.BoxGeometry(0.0007, len, 0.0003);
      tk.rotateZ(a - Math.PI / 2);
      tk.translate(x + (rm + len / 2) * Math.cos(a), y + (rm + len / 2) * Math.sin(a), zt + 0.00005);
      add(tk, M.ink, name + ' çentik ' + k, { cast: false });
    }
  };
  knobAt(-52 * Math.PI / 180, 0.072, 'Parlaklık düğmesi', 0.0115, 0.015);
  knobAt(-18 * Math.PI / 180, 0.080, 'Renk sıcaklığı düğmesi', 0.009, 0.012);
  // gösterge ışığı ve anahtar
  {
    const a = -82 * Math.PI / 180, rr = 0.082, x = rr * Math.cos(a), y = rr * Math.sin(a), zt = 0.032;
    add(orient(lathe([[0, 0], [0.0042, 0, 0.0005], [0.0042, 0.0015, 0.0005], [0, 0.0015]], 32), [0, 0, 1], [x, y, zt]), M.steel, 'LED yuvası');
    add(new T.SphereGeometry(0.0026, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y, zt + 0.0013), M.ledAmber, 'Gösterge LED', { cast: false });
    const a2 = -112 * Math.PI / 180, x2 = 0.08 * Math.cos(a2), y2 = 0.08 * Math.sin(a2);
    const plate = new T.BoxGeometry(0.014, 0.022, 0.003, 1, 1, 1); plate.rotateZ(a2 + Math.PI / 2); plate.translate(x2, y2, zt + 0.0005);
    add(plate, M.steel, 'Anahtar plakası');
    const lever = new T.CylinderGeometry(0.0018, 0.0022, 0.012, 16); // y ekseni boyunca
    lever.rotateX(Math.PI / 2 - 0.45); lever.rotateZ(a2 + Math.PI / 2);
    lever.translate(x2, y2, zt + 0.007);
    add(lever, M.steel, 'Anahtar kolu');
    add(new T.SphereGeometry(0.0026, 16, 10).translate(x2 + 0.0055 * Math.cos(a2 + Math.PI / 2) * Math.sin(0.45), y2 + 0.0055 * Math.sin(a2 + Math.PI / 2) * Math.sin(0.45), zt + 0.0125), M.enamel, 'Anahtar topuzu');
    // plaka vidaları
    for (const s of [-1, 1]) {
      const dx = s * 0.008 * Math.cos(a2), dy = s * 0.008 * Math.sin(a2);
      add(new T.SphereGeometry(0.0013, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x2 + dx, y2 + dy, zt + 0.002), M.darkSteel, 'Plaka vidası');
    }
  }

  // ================= KOL 1 (omuz → dirsek) =================
  const u1 = norm([P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]]);
  const n1 = [0, -u1[2], u1[1]];  // kol düzleminde öne dik
  for (const sx of [-1, 1]) {
    const a = addv(P0, [sx * 0.0095, 0, 0]), b = addv(P1, [sx * 0.0095, 0, 0]);
    const L = Math.hypot(...b.map((v, i) => v - a[i]));
    add(orient(lathe([[0, 0], [0.0052, 0], [0.0052, L], [0, L]], 32), u1, a), M.steel, `Alt kol çubuğu ${sx}`);
  }
  // kol köprüleri (iki çubuğu bağlayan emaye bloklar)
  for (const t of [0.5]) {
    const c = lerp3(P0, P1, t);
    const g = new T.BoxGeometry(0.03, 0.013, 0.02, 2, 2, 2);
    add(orient(g, u1, c), M.enamel, 'Alt kol köprüsü');
  }
  // yaylar (iki yanda) + bağlantı pimleri
  for (const sx of [-1, 1]) {
    const x = sx * 0.024;
    const A = addv(addv(P0, u1, 0.045), n1, 0.020), B = addv(addv(P0, u1, 0.215), n1, 0.020);
    A[0] = x; B[0] = x;
    const ha = addv(A, u1, 0.010), hb = addv(B, u1, -0.010);
    add(new T.TubeGeometry(new Helix(ha, hb, 0.0052, 26), 1400, 0.00085, 6, false), M.steel, `Yay ${sx}`);
    // kancalar
    add(tube([addv(A, u1, -0.022), addv(A, u1, -0.004), ha], 0.0009, 24, 6), M.steel, 'Yay kancası');
    add(tube([hb, addv(B, u1, 0.004), addv(B, u1, 0.03)], 0.0009, 24, 6), M.steel, 'Yay kancası');
  }
  // yay bağlantı pimleri (çubuklardan dışa)
  for (const s of [0.023, 0.245]) {
    const c = addv(addv(P0, u1, s), n1, 0.020);
    add(orient(cyl(0.0022, 0.056, 16), [1, 0, 0], [0, c[1], c[2]]), M.steel, 'Yay pimi');
    add(orient(lathe([[0, 0], [0.0055, 0, 0.001], [0.0055, 0.006, 0.001], [0, 0.006]], 24), [1, 0, 0], [-0.003, c[1], c[2]]), M.enamel, 'Pim kılıfı');
    const g = new T.BoxGeometry(0.03, 0.006, 0.012); add(orient(g, u1, addv(addv(P0, u1, s), n1, 0.010)), M.steel, 'Pim taşıyıcı');
  }

  // ================= DİRSEK =================
  add(orient(lathe([[0, -0.019], [0.019, -0.019, 0.003], [0.019, 0.019, 0.003], [0, 0.019]], 64), [1, 0, 0], P1), M.enamel, 'Dirsek göbeği');
  for (const sx of [-1, 1]) add(orient(new T.TorusGeometry(0.0185, 0.0009, 8, 64), [1, 0, 0], addv(P1, [sx * 0.0125, 0, 0])), M.steel, 'Dirsek çıtası');
  for (const sx of [-1, 1]) add(orient(cyl(0.0165, 0.0018, 48), [1, 0, 0], addv(P1, [sx * 0.0198, 0, 0])), M.rubber, 'Dirsek sürtünme pulu');
  for (const sx of [-1, 1]) add(orient(cyl(0.0125, 0.0016, 48), [1, 0, 0], addv(P0, [sx * 0.0225, 0, 0])), M.rubber, 'Omuz sürtünme pulu');
  for (const sx of [-1, 1]) add(orient(cyl(0.0105, 0.0014, 48), [1, 0, 0], addv(P2, [sx * 0.0155, 0, 0])), M.rubber, 'Bilek sürtünme pulu');
  // büyük tırtıllı gerdirme düğmesi (+x)
  add(orient(lathe([[0, 0], [0.008, 0], [0.008, 0.004], [0, 0.004]], 32), [1, 0, 0], addv(P1, [0.019, 0, 0])), M.steel, 'Dirsek mili');
  add(orient(knurled([[0, 0], [0.0205, 0, 0.0012], [0.0215, 0.003, 0.0006], [0.0215, 0.016, 0.0008], [0.018, 0.019, 0.003], [0, 0.0195]], 0.003, 0.016, 48, 0.0007), [1, 0, 0], addv(P1, [0.0225, 0, 0])), M.brushed, 'Dirsek düğmesi');
  add(orient(lathe([[0, 0], [0.0135, 0, 0.0008], [0.0135, 0.0012, 0.0006], [0.008, 0.0026, 0.004], [0, 0.0028]], 64), [1, 0, 0], addv(P1, [0.042, 0, 0])), M.enamel, 'Dirsek düğmesi kapağı');
  add(orient(cyl(0.0075, 0.004, 6), [1, 0, 0], addv(P1, [-0.021, 0, 0])), M.steel, 'Dirsek somunu');

  // ================= KOL 2 (dirsek → bilek) =================
  const u2 = norm([P2[0] - P1[0], P2[1] - P1[1], P2[2] - P1[2]]);
  for (const sx of [-1, 1]) {
    const a = addv(P1, [sx * 0.0085, 0, 0]), b = addv(P2, [sx * 0.0085, 0, 0]);
    const L = Math.hypot(...b.map((v, i) => v - a[i]));
    add(orient(lathe([[0, 0], [0.0046, 0], [0.0046, L], [0, L]], 32), u2, a), M.steel, `Üst kol çubuğu ${sx}`);
  }
  for (const t of [0.42]) add(orient(new T.BoxGeometry(0.027, 0.011, 0.016), u2, lerp3(P1, P2, t)), M.enamel, 'Üst kol köprüsü');
  // bilek göbeği (x ekseni) + döner boyun
  add(orient(lathe([[0, -0.015], [0.0145, -0.015, 0.0025], [0.0145, 0.015, 0.0025], [0, 0.015]], 48), [1, 0, 0], P2), M.enamel, 'Bilek göbeği');
  add(orient(knurled([[0, 0], [0.012, 0, 0.0008], [0.0125, 0.002, 0.0005], [0.0125, 0.010, 0.0006], [0.010, 0.012, 0.002], [0, 0.0122]], 0.002, 0.010, 32, 0.0005), [1, 0, 0], addv(P2, [0.0155, 0, 0])), M.brushed, 'Bilek düğmesi');
  add(orient(lathe([[0, 0], [0.008, 0, 0.0005], [0.008, 0.001, 0.0005], [0, 0.0018]], 48), [1, 0, 0], addv(P2, [0.0275, 0, 0])), M.enamel, 'Bilek düğmesi kapağı');
  add(orient(lathe([[0, 0], [0.0085, 0, 0.001], [0.0075, 0.004, 0.001], [0.0065, 0.024, 0.0015], [0.0105, 0.027, 0.002], [0.0105, 0.033, 0.002], [0, 0.033]], 48), [0, 0, -1], addv(P2, [0, 0, -0.004])), M.steel, 'Döner boyun');

  // ================= ASKI (kardan yayı) =================
  {
    const g = new T.TorusGeometry(RY, 0.0034, 12, 120, Math.PI);
    g.scale(1, 1, 2.2);       // şerit: yarıçap yönünde ince, derinlikte geniş
    g.rotateX(Math.PI / 2);   // yay: +x → +z → −x
    g.translate(...C);
    add(g, M.steel, 'Askı yayı');
    // uçlarda göbek ve eğim düğmeleri
    for (const sx of [-1, 1]) {
      const e = addv(C, [sx * RY, 0, 0]);
      add(orient(lathe([[0, -0.006], [0.010, -0.006, 0.002], [0.010, 0.006, 0.002], [0, 0.006]], 48), [1, 0, 0], e), M.steel, 'Askı göbeği');
      add(orient(cyl(0.0045, RY - RO - 0.002, 24), [1, 0, 0], addv(C, [sx * (RO + (RY - RO) / 2), 0, 0])), M.steel, 'Başlık mili');
      add(orient(knurled([[0, 0], [0.0125, 0, 0.0008], [0.013, 0.002, 0.0005], [0.013, 0.011, 0.0006], [0.0105, 0.013, 0.0025], [0, 0.0133]], 0.002, 0.011, 32, 0.0005), [sx, 0, 0], addv(e, [sx * 0.006, 0, 0])), M.brushed, 'Eğim düğmesi');
      add(orient(lathe([[0, 0], [0.0085, 0, 0.0005], [0.0085, 0.001, 0.0005], [0, 0.0018]], 48), [sx, 0, 0], addv(e, [sx * 0.0192, 0, 0])), M.enamel, 'Eğim düğmesi kapağı');
    }
  }

  // ================= BAŞLIK (büyüteç + halka ışık) =================
  const head = api.empty({ name: 'Başlık', p: C, rot: [tilt, 0, 0], parent: root });
  const addH = (geo, mat, name, o) => { const m = add(geo, mat, name, o); api.parent(m, head); return m; };
  // emaye gövde: halka (yerel z yukarı)
  addH(lathe([[RI + 0.003, -0.011], [RO - 0.004, -0.011, 0.002], [RO, -0.008, 0.004], [RO, 0.006, 0.006], [RO - 0.012, 0.0135, 0.01], [RI + 0.006, 0.0145, 0.003], [RI + 0.004, 0.012, 0.001], [RI + 0.003, -0.011]], 128, 8), M.enamel, 'Başlık gövdesi');
  // lens çerçevesi (çelik)
  addH(lathe([[RI - 0.002, -0.006], [RI + 0.0045, -0.006, 0.0008], [RI + 0.0045, 0.0145, 0.0012], [RI + 0.001, 0.0162, 0.0015], [RI - 0.002, 0.0155, 0.0008], [RI - 0.002, -0.006]], 128, 5), M.steel, 'Lens çerçevesi');
  // lens: iki yüzü dışbükey
  {
    const prof = [];
    for (let i = 0; i <= 24; i++) { const r = (RI - 0.0012) * i / 24; prof.push([r, 0.0055 + 0.004 * (1 - (r / RI) ** 2)]); }
    prof.reverse();
    const top = prof.map(([r, z]) => new T.Vector2(Math.max(r, 1e-5), z));
    const bot = prof.slice().reverse().map(([r, z]) => new T.Vector2(Math.max(r, 1e-5), 0.011 - z - 0.004));
    const pts = [...top, ...bot];
    const g = new T.LatheGeometry(pts.reverse(), 96).rotateX(Math.PI / 2);
    addH(g, M.glass, 'Büyüteç camı', { cast: false });
  }
  // küçük yüksek büyütmeli ek mercek (saatçi lupu)
  {
    const lx = 0.021, ly = -0.019, r = 0.0115;
    const pr = []; for (let i = 0; i <= 12; i++) { const rr = r * (1 - i / 12); pr.push([rr, 0.0080 + 0.0032 * (1 - (rr / r) ** 2)]); }
    addH(new T.LatheGeometry([new T.Vector2(r, 0.0078), ...pr.map(([a, b]) => new T.Vector2(Math.max(a, 1e-5), b))].reverse(), 64).rotateX(Math.PI / 2).translate(lx, ly, 0), M.glass, 'Ek mercek', { cast: false });
    addH(new T.TorusGeometry(r + 0.0004, 0.0011, 8, 64).translate(lx, ly, 0.0084), M.steel, 'Ek mercek halkası');
  }
  // alt yüz: LED halkası (opal yayıcı) + tek tek LED'ler
  addH(lathe([[RI + 0.006, -0.0112], [RO - 0.005, -0.0112], [RO - 0.005, -0.0106], [RI + 0.006, -0.0106]], 128, 0), M.diffuser, 'LED yayıcı', { cast: false });
  addH(new T.TorusGeometry(RI - 0.0015, 0.0011, 8, 128).translate(0, 0, 0.004), { color: '#fff1da', emissive: '#ffd9a0', emissiveStrength: 0.6, rough: 0.5, specular: 0.3 }, 'Lens kenar ışıması', { cast: false });
  // üstte 4 vida ve havalandırma yarıkları
  for (let k = 0; k < 4; k++) {
    const a = (45 + 90 * k) * Math.PI / 180, r = RO - 0.0075;
    addH(new T.SphereGeometry(0.0017, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1, 0.6).translate(r * Math.cos(a), r * Math.sin(a), 0.0105), M.steel, 'Başlık vidası');
  }
  for (let k = 0; k < 9; k++) {
    const a = (200 + 15 * k) * Math.PI / 180, r = RO - 0.0145;
    const g = new T.CapsuleGeometry(0.0009, 0.007, 4, 8); // y boyunca
    g.rotateZ(a); g.translate(r * Math.cos(a), r * Math.sin(a), 0.0128);
    addH(g, M.ink, 'Havalandırma yarığı', { cast: false });
  }
  // tutamak (öne, -y yönünde)
  addH(orient(lathe([[0, 0], [0.006, 0, 0.001], [0.006, 0.006, 0.001], [0.0048, 0.008], [0.0048, 0.028, 0.001], [0.0065, 0.032, 0.003], [0.0065, 0.040, 0.003], [0, 0.041]], 48), [0, -1, 0], [0, -RO + 0.002, 0.0]), M.steel, 'Tutamak');
  addH(orient(knurled([[0, 0], [0.0068, 0, 0.0006], [0.0068, 0.014, 0.0006], [0, 0.014]], 0.001, 0.013, 24, 0.0004), [0, -1, 0], [0, -RO - 0.024, 0]), M.rubber, 'Tutamak kavrağı');

  // ================= KABLO =================
  {
    const pts = [];
    // tabanın arkasından masaya, oradan duvara
    add(tube([[0, RB - 0.004, 0.009], [0, RB + 0.02, 0.006], [0.01, RB + 0.06, 0.0028], [0.05, 0.25, 0.0028], [0.12, 0.45, 0.0028], [0.15, 0.72, 0.0028]], 0.0028, 160, 10), M.cable, 'Güç kablosu');
    add(orient(lathe([[0, 0], [0.0055, 0, 0.001], [0.0045, 0.012, 0.001], [0.0032, 0.02], [0, 0.02]], 24), [0, 1, 0], [0, RB - 0.006, 0.0085]), M.rubber, 'Kablo rakoru');
    // kol boyunca giden kablo (arkadan, kıvrımlı)
    const back = [0, 0.0, 0];
    const c0 = [-0.004, P0[1] + 0.018, 0.04];
    const k1 = addv(addv(P0, u1, 0.05), [-0.0, 0, 0]);
    const along = t => addv(addv(lerp3(P0, P1, t), [0, 0, 0]), n1, -0.012);
    const cp = [c0, [-0.002, P0[1] + 0.022, 0.07], along(0.18), along(0.45), along(0.72), along(0.95), addv(P1, [0, 0.028, 0.004]), addv(lerp3(P1, P2, 0.2), [0, 0, 0.014]), addv(lerp3(P1, P2, 0.5), [0, 0, 0.016]), addv(lerp3(P1, P2, 0.85), [0, 0, 0.014]), addv(P2, [0, -0.0, 0.017]), addv(P2, [0, -0.012, 0.012])];
    add(tube(cp, 0.0022, 260, 10), M.cable, 'Kol kablosu');
    // kablo kelepçeleri
    for (const t of [0.3, 0.75]) {
      const c = along(t);
      const g = new T.TorusGeometry(0.0034, 0.0009, 6, 24);
      add(orient(g, u1, c), M.steel, 'Kablo kelepçesi');
    }
  }

  // ================= IŞIK =================
  const qd = V(0, 0, -1).applyAxisAngle(V(1, 0, 0), tilt * Math.PI / 180);
  const lp = addv(C, qd.toArray(), 0.016).map(v => v * SC);
  api.light('spot', { name: 'Lamba ışığı', p: lp, target: addv(lp, qd.toArray(), 1), angle: 54, blend: 0.7, power: 100, color: '#ffd29a', shadow: false, radius: 0.05 });
  api.light('point', { name: 'Halka parıltısı', p: addv(C, qd.toArray(), 0.03).map(v => v * SC), power: 0.25, color: '#ffe2b8' });
}
