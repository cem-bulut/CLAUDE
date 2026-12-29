// Yarışma 19: "Zanaatkâr" — el yapımı eklemli masa lambası.
// Üslup: ceviz ahşap kollar, taba rengi dikişli deri sargılar, pirinç menteşeler.
// Kol düzlemi y–z; lamba başı −y yönüne (ön kameraya) uzanır. Ahşap damarı nesnenin yerel x ekseni boyuncadır
// (surf 'wood' halkaları yerel x çevresindedir), bu yüzden kollar yerel x boyunca kurulup dönüşle yerleştirilir.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';

export default function (api) {
  sahne(api);
  const T = api.THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const X = V(1, 0, 0), Z = V(0, 0, 1);

  // ---------------- malzemeler ----------------
  const CEVIZ = { color: '#5a341a', rough: 0.36, clearcoat: 0.45, clearcoatRough: 0.22, surf: { type: 'wood', scale: 2.4 } };
  const CEVIZ_K = { ...CEVIZ, color: '#3e2312' };
  const DERI = { color: '#8f5524', rough: 0.5, surf: { type: 'leather', scale: 1 } };
  const DERI_T = { ...DERI, color: '#6a3410' };
  const DERI_K = { ...DERI, color: '#5e2f10' };
  const IPLIK = { color: '#eadcbc', rough: 0.85, specular: 0.25 };
  const PIRINC = { color: '#c4924a', metal: 0.55, rough: 0.3, clearcoat: 0.55, clearcoatRough: 0.12, surf: { type: 'metal', scale: 3 } };
  const PIRINC_P = { color: '#dcb462', metal: 0.7, rough: 0.2, clearcoat: 0.4, clearcoatRough: 0.1 };
  const KUMAS = { color: '#3a2416', rough: 0.85, sheen: 0.4, sheenColor: '#8a6040', surf: { type: 'fabric' } };
  const KECE = { color: '#2a3a2c', rough: 0.95, sheen: 0.5, sheenColor: '#55705a' };
  const KREM = { color: '#f1e6cf', rough: 0.6, emissive: '#ffcf8f', emissiveStrength: 0.3 };
  const BAKALIT = { color: '#2a1a12', rough: 0.3, clearcoat: 0.6 };

  // ---------------- yardımcılar ----------------
  let nid = 0;
  const add = (geo, mat, o = {}) => {
    if (!geo.attributes.normal || o.normals) geo.computeVertexNormals();
    const obj = api.raw(geo, { name: o.name || `Lamba ${nid++}`, castShadow: o.cast ?? true, ...mat });
    if (o.p) obj.position.copy(o.p.isVector3 ? o.p : V(...o.p));
    if (o.q) obj.quaternion.copy(o.q);
    obj.updateMatrixWorld(true);
    return obj;
  };
  // Dönüş ekseni Z olan torna (profil: [[r, z], ...])
  // LatheGeometry'nin yüz yönü profil sırasına bağlıdır: (r, z) düzleminde saat yönü tersi profil dışa bakar.
  // Kabuk iç yüzü (inward) için ters. Yanlış sırada tek yüzlü malzeme arka duvarı gösterir ve kabuk kapkara görünür.
  const lathe = (prof, seg = 64, inward = false) => {
    let A = 0; for (let i = 0; i < prof.length; i++) { const [r1, z1] = prof[i], [r2, z2] = prof[(i + 1) % prof.length]; A += r1 * z2 - r2 * z1; }
    if ((A > 0) === inward) prof = prof.slice().reverse();
    return new T.LatheGeometry(prof.map(([r, z]) => new T.Vector2(Math.max(r, 1e-5), z)), seg).rotateX(Math.PI / 2);
  };
  // Yuvarlatılmış profil noktaları: köşe yayı
  const arc = (cx, cz, R, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + R * Math.cos(a), cz + R * Math.sin(a)]; });
  const D = Math.PI / 180;
  // Eksen tabanı: x = d, y = pim ekseni (dünya X), z = d × y
  const basis = (d) => {
    d = d.clone().normalize();
    const y = X.clone(); const z = d.clone().cross(y).normalize(); y.copy(z.clone().cross(d)).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(d, y, z));
  };
  const qAxis = (from, to) => new T.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  // Birleştirme (dizinli ya da dizinsiz geometriler; normaller korunur)
  const merge = (geos) => {
    const P = [], N = [];
    for (let g of geos) {
      if (!g.attributes.normal) g.computeVertexNormals();
      if (g.index) g = g.toNonIndexed();
      P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    return out;
  };
  // Ahşap çıta: yerel x boyunca 0..L, kesit süperelips (yarı genişlik ry [pim ekseni], yarı yükseklik rz),
  // iki ucu yan profilde yarım daire. taper: uçtaki rz çarpanı. Damar için geometri (0, gy, gz) kaydırılır.
  const slat = (L, ry, rz, { taper = 1, n = 28, ex = 4, gy = 0.03, gz = 0.11 } = {}) => {
    const st = [];
    const rzAt = s => rz * (1 + (taper - 1) * (s / L));
    const NE = 9;
    for (let i = 0; i <= NE; i++) { const t = Math.cos((i / NE) * Math.PI / 2); st.push([rzAt(0) * (1 - Math.sqrt(1 - t * t)) , Math.sqrt(1 - t * t)]); }
    for (let i = 1; i < 30; i++) st.push([rzAt(0) + (L - rzAt(0) - rzAt(L)) * i / 30, 1]);
    for (let i = NE; i >= 0; i--) { const t = Math.cos((i / NE) * Math.PI / 2); st.push([L - rzAt(L) * (1 - Math.sqrt(1 - t * t)), Math.sqrt(1 - t * t)]); }
    const pos = [], idx = [];
    st.forEach(([x, k]) => {
      const R = rzAt(x) * k, W = ry * (0.82 + 0.18 * k);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const sy = Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), sz = Math.sign(s) * Math.pow(Math.abs(s), 2 / ex);
        pos.push(x, W * sy + gy, R * sz + gz);
      }
    });
    for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  // Çıtayı A→B arasına yerleştir (A uçtan geri payı 'back' kadar uzatılmış)
  const placeSlat = (A, B, ry, rz, mat, o = {}) => {
    const d = B.clone().sub(A), L = d.length(), back = o.back || 0, fwd = o.fwd || 0;
    const q = basis(d);
    const gy = 0.03, gz = 0.11;
    const g = slat(L + back + fwd, ry, rz, { ...o, gy, gz });
    const start = A.clone().addScaledVector(d.clone().normalize(), -back);
    const p = start.sub(V(0, gy, gz).applyQuaternion(q)).add(o.off || V());
    return add(g, mat, { p, q, name: o.name });
  };
  // Silindir yerel z boyunca
  const cylZ = (r, len, seg = 32, r2 = r) => new T.CylinderGeometry(r2, r, len, seg, 1).rotateX(Math.PI / 2);
  // Kenarı yuvarlatılmış disk (yerel z ekseni), kalınlık t, kenar yarıçapı e
  const roundDisk = (r, t, e = Math.min(t / 2, 0.002), seg = 48) =>
    lathe([[0, -t / 2], ...arc(r - e, -t / 2 + e, e, -Math.PI / 2, 0, 5), ...arc(r - e, t / 2 - e, e, 0, Math.PI / 2, 5), [0, t / 2]], seg);
  // Tırtıllı düğme (yerel z ekseni)
  const knurled = (r, t, ridges = 36, depth = 0.0006) => {
    const g = roundDisk(r, t, Math.min(0.0018, t / 3), ridges * 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), rr = Math.hypot(x, y);
      if (rr > r * 0.8) { const a = Math.atan2(y, x), k = 1 - depth / rr * (0.5 + 0.5 * Math.cos(a * ridges)); p.setXY(i, x * k, y * k); }
    }
    g.computeVertexNormals();
    return g;
  };
  // Dikiş sırası: eğri üzerinde aralıklı küçük kapsüller (normal yönünde kabarık)
  const stitches = (pts, len = 0.0032, r = 0.0006) => {
    const gs = [];
    for (const [p, t, nrm] of pts) {
      const g = new T.CapsuleGeometry(r, len, 3, 6); // y ekseni boyunca
      const q = qAxis(V(0, 1, 0), t);
      const m = new T.Matrix4().compose(p.clone().addScaledVector(nrm, r * 0.35), q, V(1, 1, 1));
      gs.push(g.applyMatrix4(m));
    }
    return merge(gs);
  };
  // Bir çıta etrafında deri sargı: yerel x'te s0..s1, kesite kalınlık th eklenir; üstünde (+z) dikiş sırası
  const wrapOnSlat = (A, B, ry, rz, s0, s1, mat, o = {}) => {
    const d = B.clone().sub(A).normalize(), q = basis(d);
    const th = o.th || 0.0018, n = 32, ex = 4, M = 26;
    const pos = [], idx = [];
    const ring = (x, k) => { for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(x, ((ry + th * k) * Math.sign(c) * Math.pow(Math.abs(c), 2 / ex)), ((rz + th * k) * Math.sign(s) * Math.pow(Math.abs(s), 2 / ex))); } };
    // uçlarda içe kıvrılan yuvarlak ağız
    const prof = [];
    for (let i = 0; i <= 4; i++) prof.push([s0 + th * (1 - Math.sin(i / 4 * Math.PI / 2)), 0.15 + 0.85 * Math.sin(i / 4 * Math.PI / 2)]);
    for (let i = 1; i < M; i++) prof.push([s0 + th + (s1 - s0 - 2 * th) * i / M, 1]);
    for (let i = 4; i >= 0; i--) prof.push([s1 - th * (1 - Math.sin(i / 4 * Math.PI / 2)), 0.15 + 0.85 * Math.sin(i / 4 * Math.PI / 2)]);
    prof.forEach(([x, k]) => ring(x, k));
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const obj = add(g, mat, { p: A.clone().add(o.off || V()), q, name: o.name });
    // dikiş: alt ve üst kenarlarda, ve sargının birleştiği yan dikiş (−y yüzü, dışa bakan değil +y)
    const pts = [];
    const step = 0.0055;
    const side = o.seamSide ?? 1; // +1: +y yüzü (pim yönünde dış)
    for (let s = s0 + 0.005; s < s1 - 0.004; s += step) {
      for (const zz of [rz * 0.55, -rz * 0.55]) pts.push([V(s, side * (ry + th), zz), V(1, 0, 0), V(0, side, 0)]);
    }
    // uç dikişleri: halka boyunca
    for (const s of [s0 + 0.0035, s1 - 0.0035]) for (let j = 0; j < 22; j++) {
      const a = (j / 22) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const y = (ry + th) * Math.sign(c) * Math.pow(Math.abs(c), 0.5), z = (rz + th) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.5);
      const tan = V(0, -Math.sin(a) * (ry + th), Math.cos(a) * (rz + th)).normalize();
      pts.push([V(s, y, z), tan, V(0, y, z).normalize()]);
    }
    add(stitches(pts, 0.0026, 0.00055), IPLIK, { p: A.clone().add(o.off || V()), q, name: (o.name || 'Sargı') + ' dikiş', cast: false });
    return obj;
  };

  // ---------------- ölçüler / eklemler ----------------
  const J0 = V(0, 0.035, 0.078);   // taban menteşesi
  const J1 = V(0, 0.105, 0.425);   // dirsek
  const J2 = V(0, -0.09, 0.505);  // baş menteşesi
  const SX = 0.0135;               // alt kolun ikiz çıtalarının x aralığı (yarısı)

  // ---------------- taban ----------------
  const BR = 0.112, BT = 0.034;
  const baseProf = [[0, 0.003], ...arc(BR - 0.006, 0.009, 0.006, -Math.PI / 2, 0, 6), ...arc(BR - 0.011, BT - 0.011, 0.011, 0, Math.PI / 2, 10), [0.075, BT]];
  baseProf.push([0.075, BT - 0.0025], [0, BT - 0.0025]);
  add(lathe(baseProf, 96), CEVIZ, { name: 'Taban (ceviz)' });
  // keçe ayak
  add(lathe([[0, 0], [BR - 0.012, 0], [BR - 0.01, 0.0015], [BR - 0.012, 0.003], [0, 0.003]], 96), KECE, { name: 'Keçe' });
  // deri kakma üst yüz + dikiş halkası
  add(roundDisk(0.077, 0.004, 0.0016, 96), DERI_T, { p: V(0, 0, BT - 0.0005), name: 'Taban derisi' });
  {
    const pts = [];
    for (const R of [0.071]) { const N = Math.round(2 * Math.PI * R / 0.0058); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; pts.push([V(R * Math.cos(a), R * Math.sin(a), BT + 0.0015), V(-Math.sin(a), Math.cos(a), 0), Z]); } }
    add(stitches(pts, 0.0028, 0.0006), IPLIK, { name: 'Taban dikişi', cast: false });
  }
  // tornalanmış ceviz kaide + pirinç bilezik
  const PED = V(J0.x, J0.y, BT + 0.0015);
  add(lathe([[0, 0], [0.034, 0], ...arc(0.030, 0.004, 0.004, 0, Math.PI / 2, 4), [0.024, 0.0085], [0.021, 0.013], [0.0205, 0.017], [0, 0.017]], 64), CEVIZ_K, { p: PED, name: 'Kaide' });
  add(lathe([[0, 0], [0.0215, 0], ...arc(0.0205, 0.0035, 0.001, -Math.PI / 2, Math.PI / 2, 6), [0, 0.0045]], 64), PIRINC, { p: PED.clone().add(V(0, 0, 0.0165)), name: 'Kaide bileziği' });
  // pirinç çatal (taban menteşesi): iki yanak plakası, pim, tırtıllı düğme
  const cheek = (cx, top, bot, w, t, holeR) => {
    // yanak plakası: x'e dik, y-z düzleminde yuvarlak tepeli dikdörtgen (yerel z = dünya x)
    const shape = new T.Shape();
    const h = top - bot;
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h - w / 2);
    shape.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); shape.lineTo(-w / 2, 0);
    const g = new T.ExtrudeGeometry(shape, { depth: t, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 24 });
    g.translate(0, 0, -t / 2);
    // yerel (x,y,z) → dünya (y, z, x)
    g.applyMatrix4(new T.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
    return g.translate(cx, 0, bot);
  };
  const YB = BT + 0.021, CH = J0.z - YB + 0.013;
  const yoke = merge([cheek(0.024, CH, 0, 0.026, 0.004), cheek(-0.024, CH, 0, 0.026, 0.004)]);
  add(yoke, PIRINC, { p: V(0, J0.y, YB), name: 'Taban çatalı' });
  add(roundDisk(0.029, 0.004, 0.0012, 64), PIRINC, { p: V(0, J0.y, YB + 0.001), name: 'Çatal tabanı' });

  // ---------------- alt kol: ikiz ceviz çıta ----------------
  const lowL = [];
  for (const sx of [SX, -SX]) lowL.push(placeSlat(J0, J1, 0.0042, 0.0105, CEVIZ, { back: 0.0105, fwd: 0.0105, taper: 0.85, off: V(sx, 0, 0), name: 'Alt kol ' + (sx > 0 ? 'sağ' : 'sol') }));
  // çıtalar arası ceviz takoz + deri kuşak (ortada)
  const dLow = J1.clone().sub(J0), Llow = dLow.length(), uLow = dLow.clone().normalize();
  const midLow = J0.clone().addScaledVector(uLow, Llow * 0.5);
  placeSlat(J0.clone().addScaledVector(uLow, Llow * 0.44), J0.clone().addScaledVector(uLow, Llow * 0.56), SX, 0.0075, CEVIZ_K, { name: 'Ara takoz', taper: 1 });
  wrapOnSlat(J0, J1, SX + 0.0042, 0.0105 * 0.93, Llow * 0.40, Llow * 0.60, DERI, { name: 'Alt kol kuşağı', th: 0.0022 });

  // ---------------- üst kol: tek ceviz çıta, arkasında pirinç karşı ağırlık ----------------
  const dUp = J2.clone().sub(J1), Lup = dUp.length(), uUp = dUp.clone().normalize();
  placeSlat(J1, J2, 0.0068, 0.0115, CEVIZ, { back: 0.062, fwd: 0.011, taper: 0.8, name: 'Üst kol' });
  // tutamak sargısı
  wrapOnSlat(J1, J2, 0.0068, 0.0115 * 0.93, Lup * 0.55, Lup * 0.82, DERI, { name: 'Tutamak sargısı', th: 0.0022 });
  // karşı ağırlık: pirinç silindir, üst kolun arka ucunda, x ekseni boyunca
  const CW = J1.clone().addScaledVector(uUp, -0.05);
  add(lathe([[0, -0.022], ...arc(0.0125, -0.0205, 0.0015, -Math.PI / 2, 0, 4), [0.014, -0.012], [0.0128, -0.011], [0.0128, 0.011], [0.014, 0.012], ...arc(0.0125, 0.0205, 0.0015, 0, Math.PI / 2, 4), [0, 0.022]], 64), PIRINC, { p: CW, q: qAxis(Z, X), name: 'Karşı ağırlık' });
  add(knurled(0.0058, 0.006, 20, 0.0004), PIRINC_P, { p: CW.clone().add(V(0.025, 0, 0)), q: qAxis(Z, X), name: 'Ağırlık somunu' });

  // ---------------- menteşeler (pirinç pim, pul, tırtıllı düğme) ----------------
  const hinge = (J, halfW, knobSide = 1, name) => {
    add(cylZ(0.0032, 2 * halfW + 0.012, 24), PIRINC_P, { p: J, q: qAxis(Z, X), name: name + ' pimi' });
    for (const s of [1, -1]) add(roundDisk(0.0085, 0.0018, 0.0006, 48), PIRINC, { p: J.clone().add(V(s * (halfW + 0.0009), 0, 0)), q: qAxis(Z, X), name: name + ' pulu' });
    // düğme: tırtıllı pirinç gövde + ceviz kapak
    const kc = J.clone().add(V(knobSide * (halfW + 0.008), 0, 0));
    add(knurled(0.0105, 0.009, 40, 0.0006), PIRINC, { p: kc, q: qAxis(Z, V(knobSide, 0, 0)), name: name + ' düğmesi' });
    add(lathe([[0, 0], [0.0078, 0], ...arc(0.0062, 0.0018, 0.0016, 0, Math.PI / 2, 4), [0, 0.0034]], 48), CEVIZ_K, { p: kc.clone().add(V(knobSide * 0.0045, 0, 0)), q: qAxis(Z, V(knobSide, 0, 0)), name: name + ' düğme kapağı' });
    // karşı tarafta somun başı
    add(lathe([[0, 0], [0.005, 0], [0.0052, 0.001], [0.0045, 0.0035], [0, 0.004]], 6), PIRINC_P, { p: J.clone().add(V(-knobSide * (halfW + 0.0018), 0, 0)), q: qAxis(Z, V(-knobSide, 0, 0)), name: name + ' somunu' });
  };
  hinge(J0, 0.026, 1, 'Taban menteşesi');
  hinge(J1, SX + 0.0042, 1, 'Dirsek');
  // ---------------- yay: taban arkasından alt kola ----------------
  const helix = (A, B, R, turns, wire) => {
    const d = B.clone().sub(A), L = d.length(), q = qAxis(Z, d);
    class H extends T.Curve { getPoint(t, o = new T.Vector3()) { const a = t * turns * Math.PI * 2; return o.set(R * Math.cos(a), R * Math.sin(a), t * L).applyQuaternion(q).add(A); } }
    return new T.TubeGeometry(new H(), Math.round(turns * 24), wire, 8, false);
  };
  {
    const sx = 0.0285;
    const A = V(sx, J0.y + 0.03, BT + 0.012), B = V(sx, 0, 0).add(J0.clone().addScaledVector(uLow, Llow * 0.36)).add(V(0, 0.016, 0));
    const u = B.clone().sub(A).normalize();
    const A2 = A.clone().addScaledVector(u, 0.012), B2 = B.clone().addScaledVector(u, -0.012);
    add(helix(A2, B2, 0.0042, 22, 0.00075), PIRINC_P, { name: 'Yay' });
    // yay kancaları (halka) ve bağlantı pimleri
    for (const [P, Q] of [[A, A2], [B, B2]]) {
      const c = P.clone().lerp(Q, 0.55);
      add(new T.TorusGeometry(0.0042, 0.00075, 8, 24), PIRINC_P, { p: c, q: qAxis(Z, X), name: 'Yay kancası' });
    }
    add(cylZ(0.0022, 0.012, 16), PIRINC_P, { p: A.clone().add(V(-0.004, 0, 0)), q: qAxis(Z, X), name: 'Yay pimi alt' });
    add(cylZ(0.0022, 0.018, 16), PIRINC_P, { p: B.clone().add(V(-0.008, 0, 0)), q: qAxis(Z, X), name: 'Yay pimi üst' });
    // yay ayağı: tabana vidalı küçük pirinç köşebent
    add(roundDisk(0.006, 0.003, 0.001, 32), PIRINC, { p: V(sx, A.y, BT + 0.0015), name: 'Yay ayağı' });
    add(cylZ(0.0025, A.z - BT, 16), PIRINC, { p: V(sx, A.y, (A.z + BT) / 2), name: 'Yay ayağı direği' });
  }

  // ---------------- baş: pirinç kafa, ceviz tepe, krem iç ----------------
  const aim = V(0, -0.42, -1).normalize();       // ışık ekseni
  const up = aim.clone().negate();
  const qS = qAxis(Z, up);
  const S = J2.clone().addScaledVector(up, -0.03).add(V(0, -0.006, 0)); // kafanın tepe merkezi
  // dış kabuk profili (z=0 tepe, aşağı iner)
  const H = 0.124, RR = 0.084;
  const outer = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; const z = -H * t; const r = 0.026 + (RR - 0.026) * Math.pow(t, 1.9) + 0.006 * Math.sin(Math.PI * t); outer.push([r, z]); }
  const inner = outer.map(([r, z]) => [r - 0.0012, z]).reverse();
  // kıvrık ağız (rulo): dış kabuk + rulo + iç kabuk tek profil
  const lip = arc(RR + 0.0002, -H, 0.0016, Math.PI / 2, -Math.PI / 2 - 0.4, 8);
  add(lathe([[0, 0.0], ...outer.slice(0, -1), ...lip], 96), PIRINC, { p: S, q: qS, name: 'Kafa (pirinç)' });
  add(lathe([...inner, [0.0255, -0.0015], [0, -0.0015]], 96, true), KREM, { p: S, q: qS, name: 'Kafa içi' });
  // ağızda deri şerit (dikişli)
  {
    const z0 = -H + 0.006, z1 = -H + 0.022;
    const rA = (z) => { const t = -z / H; return 0.026 + (RR - 0.026) * Math.pow(t, 1.9) + 0.006 * Math.sin(Math.PI * t); };
    const prof = [];
    for (let i = 0; i <= 8; i++) { const z = z0 + (z1 - z0) * i / 8; prof.push([rA(z) + 0.0016, z]); }
    const band = [[rA(z0) + 0.0003, z0 - 0.0004], ...arc(rA(z0) + 0.0008, z0 + 0.0008, 0.0008, -Math.PI / 2, 0, 3).map(([r, z]) => [r, z]), ...prof.slice(1, -1), ...arc(rA(z1) + 0.0008, z1 - 0.0008, 0.0008, 0, Math.PI / 2, 3), [rA(z1) + 0.0003, z1 + 0.0004]];
    add(lathe(band, 96), DERI, { p: S, q: qS, name: 'Kafa deri şeridi' });
    const pts = [];
    for (const z of [z0 + 0.0035, z1 - 0.0035]) { const R = rA(z) + 0.0018, N = Math.round(2 * Math.PI * R / 0.0055); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; pts.push([V(R * Math.cos(a), R * Math.sin(a), z), V(-Math.sin(a), Math.cos(a), 0), V(Math.cos(a), Math.sin(a), 0.3).normalize()]); } }
    add(stitches(pts, 0.0027, 0.0006), IPLIK, { p: S, q: qS, name: 'Kafa dikişi', cast: false });
  }
  // ceviz tepe kapağı (tornalanmış) + pirinç boyun
  add(lathe([[0, -0.002], [0.0275, -0.002], ...arc(0.0255, 0.004, 0.003, -Math.PI / 4, Math.PI / 2, 5), [0.018, 0.0085], [0.013, 0.013], [0.012, 0.018], [0, 0.018]], 64), CEVIZ, { p: S, q: qS, name: 'Kafa tepesi' });
  add(lathe([[0, 0], [0.0125, 0], ...arc(0.0115, 0.0025, 0.001, -Math.PI / 2, Math.PI / 2, 4), [0, 0.0045]], 48), PIRINC, { p: S.clone().addScaledVector(up, 0.0165), q: qS, name: 'Kafa boynu' });
  // baş menteşesi: kafa boynundan çıkan pirinç çatal kulakları ve kol ucu
  {
    const top = S.clone().addScaledVector(up, 0.021);
    for (const s of [1, -1]) {
      const a = top.clone().add(V(s * 0.0098, 0, 0)), b = J2.clone().add(V(s * 0.0098, 0, 0));
      placeSlat(a, b, 0.0016, 0.0065, PIRINC, { back: 0.004, fwd: 0.0065, name: 'Baş çatalı' });
    }
    add(roundDisk(0.0085, 0.0025, 0.0008, 32), PIRINC, { p: top, q: qS, name: 'Çatal köprüsü' });
    hinge(J2, 0.0068, 1, 'Baş menteşesi');
  }
  // ceviz kulp: kafanın ön yanında, ayarlamak için
  {
    const side = V(0, -1, 0.0).projectOnPlane(up).normalize();
    const zH = -0.055; const rH = 0.026 + (RR - 0.026) * Math.pow(0.055 / H, 1.9) + 0.006 * Math.sin(Math.PI * 0.055 / H);
    const base = S.clone().addScaledVector(up, zH).addScaledVector(side, rH - 0.001);
    const qk = qAxis(Z, side.clone().addScaledVector(up, 0.25));
    add(lathe([[0, 0], [0.0075, 0], ...arc(0.0065, 0.0015, 0.0012, -Math.PI / 2, Math.PI / 2, 3), [0.0045, 0.0045]], 32), PIRINC, { p: base, q: qk, name: 'Kulp rozeti' });
    add(lathe([[0, 0.003], [0.0042, 0.003], [0.0038, 0.008], [0.0055, 0.016], [0.0072, 0.026], ...arc(0.0058, 0.032, 0.0042, -0.35, Math.PI / 2, 6), [0, 0.0362]], 40), CEVIZ, { p: base, q: qk, name: 'Kulp' });
  }
  // duy ve ampul
  const bulbC = S.clone().addScaledVector(up, -0.06);
  add(lathe([[0, 0], [0.0145, 0], [0.0145, -0.028], [0.0125, -0.031], [0, -0.031]], 40), BAKALIT, { p: S.clone().addScaledVector(up, -0.003), q: qS, name: 'Duy', cast: false });
  add(lathe([[0.0165, -0.022], [0.0168, -0.024], [0.0166, -0.026], [0.0148, -0.027], [0.0148, -0.022]], 40), PIRINC_P, { p: S.clone().addScaledVector(up, -0.003), q: qS, name: 'Duy halkası', cast: false });
  {
    // armut ampul (yerel z yukarı, taban duyda)
    const pr = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, a = Math.PI * t; const z = -0.012 - 0.038 * t; const r = 0.011 + 0.017 * Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI / 2), 1.2) * (t < 0.8 ? 1 : Math.cos((t - 0.8) / 0.2 * Math.PI / 2)); pr.push([r, z]); }
    pr.push([0, -0.05]);
    add(lathe([[0, -0.012], ...pr], 48), { color: '#fff3dc', emissive: '#ffc77a', emissiveStrength: 2.2, rough: 0.2 }, { p: S.clone().addScaledVector(up, -0.02), q: qS, name: 'Ampul', cast: false });
  }
  // ışıklar: ampuldeki nokta ışık + masaya düşen spot
  const Lp = api.light('point', { name: 'Ampul ışığı', power: 4, color: '#ffb766', p: bulbC.toArray(), shadow: true, radius: 0.02 });
  const spotP = S.clone().addScaledVector(up, -0.075);
  const Ls = api.light('spot', { name: 'Lamba spotu', power: 45, color: '#ffbf73', p: spotP.toArray(), target: spotP.clone().addScaledVector(aim, 0.5).toArray(), angle: 96, blend: 0.45, shadow: true, radius: 0.02 });

  // three.js gölge kamerasının varsayılan yakın düzlemi 0,5 m: lamba içindeki ışıkta kafa ve masa bunun içinde kalır.
  const nearFix = () => { for (const o of [Lp, Ls]) { const l = o.userData.light; if (l && l.shadow.camera.near !== 0.01 || l.position.lengthSq() > 0) {
      // THREE.SpotLight/PointLight kurucusu konumu Object3D.DEFAULT_UP (Biçim'de 0,0,1) yapar: ışık nesneden 1 m kayık durur
      l.position.set(0, 0, 0); l.updateMatrixWorld(true); l.shadow.camera.near = 0.01; l.shadow.camera.far = 6; l.shadow.camera.updateProjectionMatrix(); l.shadow.bias = -0.0002; l.shadow.normalBias = 0.004; } } };
  nearFix(); api.onFrame(nearFix);

  // ---------------- kablo: örgü kumaş, deri bağlarla kollara tutturulmuş ----------------
  {
    const cx = -0.017;
    const tUp = (s) => J1.clone().addScaledVector(uUp, s);
    const nUp = basis(uUp); const downUp = V(0, 0, -1).applyQuaternion(nUp); // üst kolun alt yüzü yönü
    const zLow = V(0, 0, 1).applyQuaternion(basis(uLow));
    const pts = [
      S.clone().addScaledVector(up, 0.012).add(V(cx * 0.6, 0.012, 0)),
      S.clone().addScaledVector(up, 0.03).add(V(cx, 0.02, 0)),
      tUp(Lup * 0.8).addScaledVector(downUp, 0.016).add(V(cx, 0, 0)),
      tUp(Lup * 0.45).addScaledVector(downUp, 0.016).add(V(cx, 0, 0)),
      tUp(Lup * 0.12).addScaledVector(downUp, 0.02).add(V(cx, 0, 0)),
      J1.clone().add(V(cx - 0.004, 0.012, -0.03)),
      J0.clone().addScaledVector(uLow, Llow * 0.62).addScaledVector(zLow, 0.014).add(V(cx - 0.004, 0, 0)),
      J0.clone().addScaledVector(uLow, Llow * 0.25).addScaledVector(zLow, 0.016).add(V(cx - 0.004, 0, 0)),
      V(cx - 0.006, J0.y + 0.045, BT + 0.02),
      V(cx - 0.012, 0.105, BT * 0.55),
      V(-0.03, 0.14, 0.004),
      V(-0.08, 0.26, 0.004),
      V(-0.04, 0.45, 0.004),
    ];
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal');
    add(new T.TubeGeometry(curve, 260, 0.0028, 10, false), KUMAS, { name: 'Kablo' });
    // kablo kovanı (tabanın arkasında pirinç rakor)
    // deri kablo bağları (üst ve alt kolda)
    const tie = (A, B, s, w, ry, rz, offx, name) => wrapOnSlat(A, B, ry, rz, s, s + w, DERI_K, { name, th: 0.0016, off: V(offx, 0, 0) });
    tie(J1, J2, Lup * 0.3, 0.012, 0.0068, 0.0115 * 0.93, 0, 'Kablo bağı üst');
    tie(J0, J1, Llow * 0.78, 0.012, SX + 0.0042, 0.0105 * 0.9, 0, 'Kablo bağı alt');
  }
  // anahtar: tabanın önünde pirinç kollu düğme
  {
    const p = V(0.0, -0.072, BT + 0.0035);
    add(lathe([[0, 0], [0.0095, 0], ...arc(0.008, 0.0025, 0.0015, -Math.PI / 2, Math.PI / 2, 4), [0, 0.004]], 48), PIRINC, { p, name: 'Anahtar rozeti' });
    add(lathe([[0, 0], [0.0022, 0], [0.0016, 0.012], ...arc(0.0, 0.0138, 0.0028, -Math.PI / 4, Math.PI / 2, 6)], 24), PIRINC_P, { p: p.clone().add(V(0, 0, 0.003)), q: qAxis(Z, V(0, -0.35, 1)), name: 'Anahtar kolu' });
  }
}
