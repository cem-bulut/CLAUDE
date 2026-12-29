// Yarışma 02 — "Kreis": Bauhaus eklemli masa lambası (saf geometri, krom ve mat siyah)
// Daire taban, çift çubuklu iki kol, küre eklemler, yarım küre başlık.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // eslint-disable-line no-unused-vars
export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const DEG = Math.PI / 180;

  // ---------- malzemeler ----------
  const KROM = { color: '#b5bac1', metal: 1, rough: 0.3, surf: { type: 'chrome' } };
  const SATEN = { color: '#c9ccd1', metal: 1, rough: 0.22 };
  const SIYAH = { color: '#0b0b0c', metal: 0, rough: 0.55, specular: 0.3 };
  const ICBEYAZ = { color: '#f2eee6', metal: 0, rough: 0.45, emissive: '#ffd9a0', emissiveStrength: 0.0 };
  const LASTIK = { color: '#0c0c0c', rough: 0.85, specular: 0.25, surf: { type: 'rubber' } };
  const KABLO = { color: '#1a1a1c', rough: 0.9, specular: 0.2, sheen: 0.6, sheenColor: '#55555a', sheenRough: 0.5, surf: { type: 'fabric', scale: 4 } };
  const KIRMIZI = { color: '#b8261d', metal: 0, rough: 0.35, clearcoat: 0.7 };

  // ---------- yerel çerçeve: f ileri (kolun uzandığı yön), l yanal, z yukarı ----------
  const AZ = -118 * DEG;
  const F = V(Math.cos(AZ), Math.sin(AZ), 0), L = V(-Math.sin(AZ), Math.cos(AZ), 0), Z = V(0, 0, 1);
  const W = (f, l, z) => V().addScaledVector(F, f).addScaledVector(L, l).addScaledVector(Z, z);
  const Y = V(0, 1, 0);

  let n = 0;
  const OBJS = [], LIGHTS = [];
  const add = (geo, mat, o = {}) => {
    if (o.axis) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, o.axis.clone().normalize()));
    if (o.p) geo.translate(o.p.x, o.p.y, o.p.z);
    if (!o.keepNormals) geo.computeVertexNormals();
    const obj = api.raw(geo, { name: o.name || `Lamba ${n++}`, castShadow: o.cast ?? true, ...mat });
    OBJS.push(obj); return obj;
  };
  // eksen boyunca silindir (iki nokta arası)
  const rod = (a, b, r, mat, o = {}) => {
    const d = b.clone().sub(a), len = d.length();
    const g = new THREE.CylinderGeometry(r, o.r2 ?? r, len, o.seg || 28, 1, !!o.open);
    return add(g, mat, { ...o, axis: d, p: a.clone().add(b).multiplyScalar(0.5) });
  };
  // döndürme profili (r, y) — y ekseni axis'e çevrilir
  const lathe = (pts, mat, o = {}) => add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), o.seg || 96), mat, o);
  // köşesi yuvarlatılmış disk/silindir profili (alt merkezden üst merkeze)
  const roundCyl = (R, H, rr, rTop = rr) => {
    const p = [[0, 0]];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI / 2; p.push([R - rr + rr * Math.cos(a), rr + rr * Math.sin(a)]); }
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; p.push([R - rTop + rTop * Math.cos(a), H - rTop + rTop * Math.sin(a)]); }
    p.push([0, H]);
    return p;
  };
  const torus = (R, r, a, b) => new THREE.TorusGeometry(R, r, a, b).rotateX(-Math.PI / 2);
  // normalleri merkeze göre yönlendir (dir=1 dışa, -1 içe)
  const orient = (obj, c, dir) => {
    const g = obj.geometry, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < N.count; i++) {
      const d = (P.getX(i) - c.x) * N.getX(i) + (P.getY(i) - c.y) * N.getY(i) + (P.getZ(i) - c.z) * N.getZ(i);
      if (d * dir < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    }
    N.needsUpdate = true;
  };
  const sphere = (c, r, mat, o = {}) => add(new THREE.SphereGeometry(r, 48, 32), mat, { ...o, p: c });
  // sarmal yay a→b
  const spring = (a, b, R, wire, turns, mat) => {
    const d = b.clone().sub(a), len = d.length(), ax = d.clone().normalize();
    const u = Math.abs(ax.z) < 0.9 ? V(0, 0, 1).cross(ax).normalize() : V(1, 0, 0).cross(ax).normalize();
    const v = ax.clone().cross(u);
    const pts = [], N = turns * 24;
    for (let i = 0; i <= N; i++) {
      const t = i / N, th = t * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(ax, t * len).addScaledVector(u, R * Math.cos(th)).addScaledVector(v, R * Math.sin(th)));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, wire, 8, false);
    return add(g, mat, { keepNormals: true, name: 'Yay' });
  };
  // eklem: yanal eksenli krom disk + vida başları
  const joint = (c, r, w, name) => {
    lathe(roundCyl(r, w, 0.002), SATEN, { axis: L, p: c.clone().addScaledVector(L, -w / 2), name });
    for (const s of [-1, 1]) {
      const cap = c.clone().addScaledVector(L, s * (w / 2));
      const dir = L.clone().multiplyScalar(s);
      lathe(roundCyl(r * 0.55, 0.004, 0.0015, 0.0018), KROM, { axis: dir, p: cap, name: name + ' vida' });
      // tornavida yuvası (ince koyu çubuk)
      const sc = cap.clone().addScaledVector(dir, 0.0042);
      const sl = F.clone().multiplyScalar(r * 0.42);
      rod(sc.clone().sub(sl), sc.clone().add(sl), 0.0007, SIYAH, { seg: 8, cast: false });
    }
  };

  // ---------- ölçüler ----------
  const fB = -0.085;             // taban merkezi (f)
  const RB = 0.088, HB = 0.024;  // taban yarıçapı, kalınlığı
  const A = W(fB + 0.018, 0, 0.075);            // omuz ekseni
  const a1 = 80 * DEG, L1 = 0.34;
  const B = A.clone().addScaledVector(F, L1 * Math.cos(a1)).addScaledVector(Z, L1 * Math.sin(a1));   // dirsek
  const a2 = 16 * DEG, L2 = 0.20;
  const C = B.clone().addScaledVector(F, L2 * Math.cos(a2)).addScaledVector(Z, L2 * Math.sin(a2));   // bilek
  const GAP = 0.016;             // çift çubuk yanal aralığı (yarı)

  // ---------- taban ----------
  const b0 = W(fB, 0, 0);
  lathe(roundCyl(RB - 0.004, 0.004, 0.0015, 0.0015), LASTIK, { axis: Z, p: b0, name: 'Taban lastik' });
  lathe(roundCyl(RB, HB - 0.004, 0.003, 0.006), SIYAH, { axis: Z, p: W(fB, 0, 0.004), name: 'Taban' });
  // üst krom halka (kenar çizgisi)
  add(torus(RB - 0.012, 0.0016, 12, 128), KROM, { axis: Z, p: W(fB, 0, HB), name: 'Taban halka', keepNormals: true });
  // açma/kapama düğmesi (küçük krom yuva + kırmızı nokta)
  const sw = W(fB - 0.05, 0, HB);
  lathe(roundCyl(0.011, 0.004, 0.0015, 0.0015), KROM, { axis: Z, p: sw, name: 'Düğme yuva' });
  lathe(roundCyl(0.0065, 0.0065, 0.001, 0.003), KIRMIZI, { axis: Z, p: sw, name: 'Düğme' });

  // taret: krom silindir + mat siyah çatal
  const t0 = W(fB + 0.018, 0, HB);
  lathe(roundCyl(0.022, 0.012, 0.002, 0.003), KROM, { axis: Z, p: t0.clone(), name: 'Taret' });
  lathe(roundCyl(0.013, 0.03, 0.001, 0.002), SIYAH, { axis: Z, p: t0.clone().addScaledVector(Z, 0.011), name: 'Taret boyun' });
  // çatal yanakları (yuvarlatılmış plakalar)
  for (const s of [-1, 1]) {
    const pc = A.clone().addScaledVector(L, s * (GAP + 0.006));
    lathe(roundCyl(0.016, 0.004, 0.0012, 0.0012), SIYAH, { axis: L.clone().multiplyScalar(s), p: pc.clone().addScaledVector(L, -s * 0.002), name: 'Çatal' });
    rod(pc.clone().addScaledVector(Z, -0.02), pc.clone().addScaledVector(Z, -0.004), 0.004, SIYAH, { seg: 16 });
  }
  joint(A, 0.012, 2 * GAP + 0.02, 'Omuz');

  // ---------- kollar: çift krom çubuk ----------
  for (const s of [-1, 1]) {
    const o = L.clone().multiplyScalar(s * GAP);
    rod(A.clone().add(o), B.clone().add(o), 0.0042, KROM, { name: 'Alt kol' });
    rod(B.clone().add(o), C.clone().add(o), 0.0038, KROM, { name: 'Üst kol' });
    sphere(A.clone().add(o), 0.0062, KROM);
    sphere(B.clone().add(o), 0.0062, KROM);
    sphere(C.clone().add(o), 0.0058, KROM);
  }
  // ara köprüler (kolları bağlayan küçük siyah makaralar)
  const bridge = (P, Q, t) => {
    const c = P.clone().lerp(Q, t);
    lathe(roundCyl(0.0065, 2 * GAP, 0.0015, 0.0015), SIYAH, { axis: L, p: c.clone().addScaledVector(L, -GAP), name: 'Köprü' });
  };
  bridge(A, B, 0.55); bridge(B, C, 0.5);
  // dirsek: büyük küre eklem + topuz
  joint(B, 0.014, 2 * GAP + 0.016, 'Dirsek');
  joint(C, 0.011, 2 * GAP + 0.014, 'Bilek');
  // dirsek ayar topuzu (tırtıllı, bir yanda)
  {
    const kc = B.clone().addScaledVector(L, -(GAP + 0.012));
    const g = new THREE.CylinderGeometry(0.013, 0.013, 0.012, 48, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {   // tırtıl: açıya bağlı yarıçap dalgası
      const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (r > 0.012) { const a = Math.atan2(z, x), k = 1 + 0.05 * (Math.cos(a * 24) > 0 ? 1 : 0); pos.setX(i, x * k); pos.setZ(i, z * k); }
    }
    add(g.toNonIndexed(), SIYAH, { axis: L.clone().negate(), p: kc.clone().addScaledVector(L, -0.006), name: 'Topuz' });
    sphere(kc.clone().addScaledVector(L, -0.0125), 0.0045, KROM, { name: 'Topuz başı' });
  }

  // ---------- dengeleme yayları ----------
  // alt kol: taret çatalından kolun %45'ine giden yay (kolun arkasında, ortada)
  {
    const back = F.clone().multiplyScalar(-1);
    const s0 = W(fB + 0.018 - 0.028, 0, HB + 0.012);
    const s1 = A.clone().lerp(B, 0.42).addScaledVector(back, 0.012);
    const d = s1.clone().sub(s0).normalize();
    spring(s0.clone().addScaledVector(d, 0.02), s1.clone().addScaledVector(d, -0.016), 0.0055, 0.0009, 26, KROM);
    rod(s0, s0.clone().addScaledVector(d, 0.022), 0.0012, KROM, { seg: 10 });
    rod(s1.clone().addScaledVector(d, -0.018), s1, 0.0012, KROM, { seg: 10 });
    sphere(s0, 0.003, SIYAH); sphere(s1, 0.003, SIYAH);
    // yay bağlantı pimi kola
    rod(s1.clone().addScaledVector(L, -GAP), s1.clone().addScaledVector(L, GAP), 0.0016, KROM, { seg: 10 });
    rod(s0.clone().addScaledVector(L, -0.008), s0.clone().addScaledVector(L, 0.008), 0.0018, KROM, { seg: 10 });
  }
  // üst kol: dirsek arkasından üst kolun ortasına kısa yay
  {
    const s0 = B.clone().addScaledVector(Z, 0.024).addScaledVector(F, -0.006);
    const s1 = B.clone().lerp(C, 0.5).addScaledVector(Z, 0.012);
    const d = s1.clone().sub(s0).normalize();
    spring(s0.clone().addScaledVector(d, 0.012), s1.clone().addScaledVector(d, -0.012), 0.0045, 0.0008, 22, KROM);
    rod(s0, s0.clone().addScaledVector(d, 0.014), 0.0011, KROM, { seg: 10 });
    rod(s1.clone().addScaledVector(d, -0.014), s1, 0.0011, KROM, { seg: 10 });
    sphere(s0, 0.0028, SIYAH); sphere(s1, 0.0028, SIYAH);
    rod(s1.clone().addScaledVector(L, -GAP), s1.clone().addScaledVector(L, GAP), 0.0014, KROM, { seg: 10 });
    // dirseğin üstündeki yay tutucu
    rod(B, s0, 0.0018, KROM, { seg: 10 });
  }

  // ---------- başlık: yarım küre ----------
  const tilt = 68 * DEG;                                       // ağız yönünün yataydan aşağı açısı
  const O = F.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(Z, -Math.sin(tilt)).normalize();  // ağız yönü
  const T = O.clone().negate();                                // başlık tepe yönü
  const RS = 0.08;                                            // başlık yarıçapı
  const neck = 0.03;
  const S = C.clone().addScaledVector(O, neck + RS);           // yarım küre merkezi
  const SK = 0.018;                                            // silindirik etek
  // dış kabuk (mat siyah): tepe → ekvator → etek
  {
    const p = [];
    for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI / 2; p.push([RS * Math.sin(a), RS * Math.cos(a)]); }
    p.push([RS, -SK + 0.002]);
    p.push([RS - 0.0005, -SK - 0.0015]);
    p.push([RS - 0.002, -SK - 0.0025]);
    orient(lathe(p.reverse(), { ...SIYAH, color: '#030303', rough: 0.42, specular: 0.4 }, { axis: T, p: S, name: 'Başlık' }), S, 1);
    // iç yüzey (sıcak beyaz) — normaller içe: sırayı ters çevir
    const q = [];
    q.push([RS - 0.0022, -SK - 0.0024]);
    q.push([RS - 0.0022, 0]);
    for (let i = 32; i >= 0; i--) { const a = (i / 32) * Math.PI / 2; q.push([(RS - 0.0022) * Math.sin(a), (RS - 0.0022) * Math.cos(a)]); }
    orient(lathe(q.reverse(), ICBEYAZ, { axis: T, p: S, name: 'Başlık iç', cast: false }), S, -1);
  }
  // ağız kenarı krom halka
  add(torus(RS - 0.001, 0.0019, 14, 160), KROM, { axis: T, p: S.clone().addScaledVector(O, SK + 0.002), name: 'Ağız halkası', keepNormals: true });
  // ekvatorda ince krom çizgi (saf geometri vurgusu)
  add(torus(RS + 0.0004, 0.0009, 10, 160), KROM, { axis: T, p: S.clone(), name: 'Ekvator çizgisi', keepNormals: true });
  // boyun + duy (krom silindir ve küre)
  rod(C, S.clone().addScaledVector(T, RS - 0.004), 0.0075, KROM, { name: 'Boyun' });
  lathe(roundCyl(0.017, 0.012, 0.002, 0.004), KROM, { axis: T, p: S.clone().addScaledVector(T, RS - 0.006), name: 'Tepe kapak' });
  // ampul duyu (içeride) ve ampul
  lathe(roundCyl(0.016, 0.03, 0.002, 0.002), SATEN, { axis: O, p: S.clone().addScaledVector(O, -RS + 0.004), name: 'Duy', cast: false });
  const bulbC = S.clone().addScaledVector(O, 0.004);
  sphere(bulbC, 0.027, { color: '#fff4dc', emissive: '#ffd49a', emissiveStrength: 3.2, rough: 0.4, specular: 0.3 }, { name: 'Ampul', cast: false });
  // ışık: başlık ağzından masaya
  // Not: gölgeli spot (yakın düzlem ≈0,5 m) masada koyu disk bırakıyor; gölgesiz kullanıyoruz.
  const lp = S.clone().addScaledVector(O, 0.045);
  const tgt = lp.clone().addScaledVector(O, 1);
  LIGHTS.push(['spot', { name: 'Lamba ışığı', power: 700, color: '#ffc47a', p: lp, target: tgt, angle: 32, blend: 0.5, shadow: false, radius: 0.02 }]);
  // LIGHTS.push(['point', { name: 'Başlık içi', power: 1.2, color: '#ffcf90', p: S.clone().addScaledVector(O, 0.01) }]);

  // ---------- kablo: başlıktan kol boyunca tabana, oradan masaya ----------
  {
    const back = F.clone().multiplyScalar(-1);
    const off = (P, k) => P.clone().addScaledVector(L, 0).addScaledVector(back, k);
    const pts = [
      S.clone().addScaledVector(T, RS + 0.004).addScaledVector(F, -0.012).addScaledVector(Z, 0.004),
      C.clone().addScaledVector(Z, 0.018).addScaledVector(F, -0.01),
      B.clone().lerp(C, 0.55).addScaledVector(Z, 0.02),
      B.clone().addScaledVector(Z, 0.04).addScaledVector(F, -0.02),
      off(A.clone().lerp(B, 0.75), 0.02),
      off(A.clone().lerp(B, 0.35), 0.026),
      W(fB - 0.03, 0, HB + 0.03),
      W(fB - 0.068, 0, HB - 0.004),
      W(fB - RB - 0.01, 0.0, 0.0035),
      W(fB - RB - 0.06, 0.05, 0.0035),
      W(fB - RB - 0.12, 0.16, 0.0035),
    ];
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 260, 0.0026, 10, false);
    add(g, KABLO, { keepNormals: true, name: 'Kablo' });
    // kablo tutucu kelepçeler (kol üzerinde)
    for (const t of [0.35, 0.75]) {
      const P = A.clone().lerp(B, t);
      const d = B.clone().sub(A).normalize();
      lathe(roundCyl(0.0042, 0.005, 0.0015, 0.0015), SIYAH, { axis: d, p: P.clone().addScaledVector(F, -0.0).addScaledVector(d, -0.0025), name: 'Kelepçe' });
    }
    // tabandan çıkış rakoru
    lathe(roundCyl(0.0055, 0.008, 0.0015, 0.002), SATEN, { axis: back, p: W(fB - RB + 0.004, 0, 0.004), name: 'Rakor' });
  }

  // ölçü denetimi + izi başlangıç noktasına ortala
  const box = new THREE.Box3();
  for (const o of OBJS) { if (o.name === 'Kablo') continue; o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); }
  const sh = V(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, 0);
  for (const o of OBJS) { o.geometry.translate(sh.x, sh.y, 0); api.touch(o); }
  for (const [t, o] of LIGHTS) api.light(t, { ...o, p: o.p.clone().add(sh).toArray(), target: o.target ? o.target.clone().add(sh).toArray() : undefined });
  const sz = box.getSize(V());
  console.error('IZ', sz.x.toFixed(3), sz.y.toFixed(3), 'YUKSEKLIK', box.max.z.toFixed(3), 'min z', box.min.z.toFixed(4));
}
