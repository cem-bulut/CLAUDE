// Yarışma 15 — "Aurelia": lüks eklemli masa lambası.
// Beyaz damarlı cilalı mermer taban, fırçalanmış altın ikiz kollar, opal cam difüzörlü altın başlık.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri
export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Z = V(0, 0, 1);
  const D = Math.PI / 180;

  // ---------- dokular ----------
  // değer gürültüsü + fbm (tohumlu, tekrarlanabilir)
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, o = 5) => { let s = 0, a = 0.5; for (let k = 0; k < o; k++) { s += a * vnoise(x, y); x = x * 2.03 + 3.1; y = y * 2.03 + 7.7; a *= 0.5; } return s; };
  const canvasTex = (n, fill, opt = {}) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(n, n);
    fill(img.data, n);
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (opt.repeat) t.repeat.set(...opt.repeat);
    return t;
  };
  // Mermer: Calacatta benzeri beyaz zemin, gri-sıcak ana damarlar ve ince ikincil kılcal damarlar
  const N = 1024;
  const marbleH = new Float32Array(N * N);
  const marbleMap = canvasTex(N, (px, n) => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n * 4, y = j / n * 4;
      const w = fbm(x * 1.3, y * 1.3, 6);
      const t1 = Math.abs(Math.sin((x * 0.9 + y * 0.55) * Math.PI + w * 7.5));
      const t2 = Math.abs(Math.sin((x * 0.35 - y * 1.1) * Math.PI * 2.2 + fbm(x * 2.6 + 9, y * 2.6, 5) * 9));
      const v1 = Math.pow(1 - t1, 7) * (0.7 + 0.7 * fbm(x * 3, y * 3, 3));      // ana damar
      const v2 = Math.pow(1 - t2, 26) * 0.6;                                      // kılcal damar
      const halo = Math.pow(1 - t1, 5) * 0.12;                                      // damar çevresi gölgesi
      const cloud = (fbm(x * 0.8 + 20, y * 0.8, 4) - 0.5) * 0.05;
      const k = Math.min(1, v1 + v2 + halo);
      marbleH[j * n + i] = k;
      const base = [244, 242, 237].map(c => c * (1 + cloud));
      const vein = [92, 88, 84];
      const p = (j * n + i) * 4;
      for (let c = 0; c < 3; c++) px[p + c] = Math.max(0, Math.min(255, base[c] * (1 - k) + vein[c] * k));
      px[p + 3] = 255;
    }
  });
  // Fırçalanmış metal: boyuna çizgiler (sütun başına pürüzlülük) — u yönünde değişir, v boyunca uzar
  const brushRough = canvasTex(512, (px, n) => {
    const col = new Float32Array(n);
    for (let i = 0; i < n; i++) col[i] = 0.62 + 0.38 * hash(i, 3.3) * hash(i * 0.7, 1.1) + 0.1 * Math.sin(i * 0.9);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const g = Math.max(0, Math.min(1, col[i] * (0.93 + 0.07 * vnoise(i * 0.3, j * 0.02)))) * 255;
      const p = (j * n + i) * 4; px[p] = px[p + 1] = px[p + 2] = g; px[p + 3] = 255;
    }
  }, { repeat: [3, 1] });
  const brushNormal = canvasTex(512, (px, n) => {
    const h = new Float32Array(n);
    for (let i = 0; i < n; i++) h[i] = hash(i, 9.1) * 0.6 + hash(i >> 2, 4.4) * 0.4;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = (h[(i + 1) % n] - h[(i + n - 1) % n]) * 0.5;
      const p = (j * n + i) * 4; px[p] = 128 + dx * 90; px[p + 1] = 128; px[p + 2] = 255; px[p + 3] = 255;
    }
  }, { repeat: [3, 1] });

  // ---------- malzemeler ----------
  const GOLD_MAPS = { roughnessMap: brushRough };   // normalMap ham ağda (teğetsiz) çubukları neon gibi parlatıyordu
  const GOLD = { color: '#d6a040', metal: 0.95, rough: 0.46, maps: GOLD_MAPS };
  const GOLD_POL = { color: '#e6b452', metal: 0.95, rough: 0.17 };
  const SHADE = { color: '#cf9a45', metal: 0.8, rough: 0.32, clearcoat: 0.6, clearcoatRough: 0.08, maps: GOLD_MAPS };
  const BRASS_DARK = { color: '#c29a58', metal: 0.85, rough: 0.3 };
  const MARBLE = { color: '#ffffff', rough: 0.14, clearcoat: 0.7, clearcoatRough: 0.04, subsurface: 0.18, subsurfaceColor: '#f3e6d6', maps: { map: marbleMap } };
  const FELT = { color: '#1f2a24', rough: 0.95, sheen: 0.8, sheenColor: '#5b6e62', specular: 0.2 };
  const CABLE = { color: '#1c1a18', rough: 0.75, sheen: 0.5, sheenColor: '#6a625a', surf: { type: 'fabric' } };
  const OPAL = { color: '#fff7ea', rough: 0.4, emissive: '#ffd8a0', emissiveStrength: 1.35, castShadow: false };
  const LINER = { color: '#f2e3c4', metal: 0.6, rough: 0.3, emissive: '#ffcf90', emissiveStrength: 0.22, castShadow: false };
  const DARK = { color: '#2a2622', metal: 0.4, rough: 0.5 };

  let nid = 0;
  const YAW = -18;
  // tüm lamba tek kökte: kameraya göre biraz döndürülür (başlık ön kameraya yönelir)
  const root = api.empty({ name: 'Aurelia', rot: [0, 0, YAW] });
  const add = (geo, mat, name) => {
    geo.computeVertexNormals();
    const { maps, castShadow, ...m } = mat;
    return api.raw(geo, { name: name || `Aurelia ${nid++}`, maps, castShadow: castShadow ?? true, parent: root, ...m });
  };
  // eksen boyunca hizalama (yerel +Z → yön)
  const orient = (geo, dir, pos) => {
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, dir.clone().normalize()));
    if (pos) geo.translate(pos.x, pos.y, pos.z);
    return geo;
  };
  // Döner profil [[r, z]…] → Z ekseni etrafında
  const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-5), z)), seg).rotateX(Math.PI / 2);
  // Yuvarlatılmış disk profili (alt ve üst kenarda yarıçap f)
  const arc = (cx, cz, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * D; return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; });
  const roundDisc = (R, H, fb, ft = fb, z0 = 0) => [[0, z0], ...arc(R - fb, z0 + fb, fb, -90, 0), ...arc(R - ft, z0 + H - ft, ft, 0, 90), [0, z0 + H]];
  // Kapsül çubuk a→b
  const capsule = (a, b, r, seg = 28) => {
    const d = b.clone().sub(a), L = d.length();
    const g = new THREE.CapsuleGeometry(r, L, 8, seg).rotateX(Math.PI / 2);
    return orient(g, d, a.clone().add(b).multiplyScalar(0.5));
  };
  // Yuvarlatılmış kenarlı silindir (eksen dir, merkez c)
  const hub = (c, dir, R, L, f, seg = 64) => orient(lathe(roundDisc(R, L, f, f, -L / 2), seg), dir, c);
  // Tırtıllı düğme: dalgalı çember kesiti + pah, eksen dir
  const knurl = (c, dir, R, L, teeth = 36) => {
    const pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([R * (0.92 + 0.08 * Math.sin(t * Math.PI / 2)), L * t]); }
    const g = lathe([[0, 0], ...pts, [R * 0.85, L * 1.0], [R * 0.6, L * 1.04], [0, L * 1.06]], teeth * 4);
    // tırtıl: dış köşeleri açıya göre içe/dışa it
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y);
      if (r > R * 0.88) { const a = Math.atan2(y, x), s = 1 - 0.045 * (0.5 + 0.5 * Math.cos(a * teeth)); p.setXY(i, x * s, y * s); }
    }
    g.computeVertexNormals();
    return orient(g, dir, c);
  };
  // Yarıklı vida başı (eksen dir, merkez c)
  const screw = (c, dir, r, name) => {
    add(orient(lathe([[0, 0], [r, 0], ...arc(r * 0.55, r * 0.15, r * 0.45, 0, 90, 6), [0, r * 0.6]], 32), dir, c), GOLD_POL, name);
    const sl = new THREE.BoxGeometry(r * 2.1, r * 0.28, r * 0.5).translate(0, 0, r * 0.5);
    add(orient(sl, dir, c), DARK);
  };
  // Helezon yay
  const spring = (a, b, R, wire, turns) => {
    const d = b.clone().sub(a), L = d.length();
    class Helix extends THREE.Curve { getPoint(t) { const ang = t * turns * Math.PI * 2; return V(R * Math.cos(ang), R * Math.sin(ang), t * L); } }
    const g = new THREE.TubeGeometry(new Helix(), turns * 24, wire, 8, false);
    return orient(g, d, a);
  };
  const tube = (pts, r, n = 200, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), n, r, 12, closed);

  // ---------- 1. Mermer taban ----------
  const RB = 0.118, HB = 0.036;
  add(lathe(roundDisc(RB - 0.004, 0.003, 0.0012, 0.0012, 0), 96), FELT, 'Keçe');
  const baseGeo = lathe(roundDisc(RB, HB, 0.006, 0.009, 0.003), 160);
  { // düzlemsel UV (mermer desenini yüzeye yapıştır)
    const p = baseGeo.attributes.position, uv = baseGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 2.6 + 0.3 + p.getZ(i) * 3, p.getY(i) * 2.6 + 0.6 + p.getZ(i) * 1.5);
  }
  add(baseGeo, MARBLE, 'Mermer taban');
  const top = 0.003 + HB;
  // altın ince bilezik (tabanın üst kenarı altında kakma çizgisi)
  add(new THREE.TorusGeometry(RB - 0.0002, 0.0011, 10, 160).translate(0, 0, 0.003 + HB * 0.42), GOLD_POL, 'Kakma halka');

  // ---------- 2. Döner gövde (taret) ----------
  const T = V(0, 0.035, top);
  add(lathe([[0, 0], [0.036, 0], ...arc(0.032, 0.004, 0.004, 0, 90, 6), [0.024, 0.008], ...arc(0.024, 0.011, 0.003, -90, 0, 4), [0.027, 0.014], [0, 0.014]], 128).translate(T.x, T.y, T.z), GOLD, 'Taret flanşı');
  add(lathe([[0, 0], [0.019, 0], [0.019, 0.026], ...arc(0.016, 0.026, 0.003, 0, 90, 5), [0, 0.029]], 96).translate(T.x, T.y, T.z + 0.014), GOLD, 'Taret gövdesi');
  add(new THREE.TorusGeometry(0.0192, 0.0007, 8, 96).translate(T.x, T.y, T.z + 0.022), DARK, 'Döner ek yeri');
  // flanş vidaları
  for (let k = 0; k < 4; k++) { const a = (45 + k * 90) * D; screw(V(T.x + 0.03 * Math.cos(a), T.y + 0.03 * Math.sin(a), T.z + 0.0105), Z, 0.0028); }
  // omuz çatalı (iki kulak)
  const S = V(0, 0.035, top + 0.052);
  for (const sx of [-1, 1]) {
    const ear = new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.012, -0.02); s.lineTo(0.012, -0.02); s.lineTo(0.012, 0); s.absarc(0, 0, 0.012, 0, Math.PI, false); s.lineTo(-0.012, -0.02); return s; })(), { depth: 0.005, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 3, curveSegments: 24 });
    // şekil XY'de; x→y, y→z, ekstrüzyon z→x
    ear.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
    ear.translate(S.x + sx * 0.022 - (sx < 0 ? 0.005 : 0), S.y, S.z);
    add(ear, GOLD, 'Omuz kulağı');
  }

  // ---------- 3. Kollar ----------
  const X = V(1, 0, 0);
  const lowerDir = V(0, Math.sin(16 * D), Math.cos(16 * D));
  const E = S.clone().add(lowerDir.clone().multiplyScalar(0.32));
  const H = V(0, -0.15, 0.525);
  const foreDir = H.clone().sub(E).normalize();
  const rodR = 0.0052, gap = 0.0125;
  // omuz göbeği ve tırtıllı ayar düğmesi (+x yanı)
  add(hub(S, X, 0.0105, 0.046, 0.002), GOLD_POL, 'Omuz mili');
  add(knurl(S.clone().add(V(0.024, 0, 0)), X, 0.0135, 0.011), GOLD_POL, 'Omuz düğmesi');
  screw(S.clone().add(V(-0.0245, 0, 0)), V(-1, 0, 0), 0.0045);
  // alt kol: ikiz çubuklar
  for (const sx of [-1, 1]) add(capsule(S.clone().add(V(sx * gap, 0, 0)), E.clone().add(V(sx * gap, 0, 0)), rodR), GOLD, 'Alt kol çubuğu');
  // ara köprüler (kolları bağlayan küçük traversler)
  for (const t of [0.33, 0.7]) add(hub(S.clone().add(lowerDir.clone().multiplyScalar(0.32 * t)), X, 0.0048, gap * 2 + 0.009, 0.0015, 32), GOLD_POL, 'Travers');
  // dirsek
  add(hub(E, X, 0.0115, 0.044, 0.002), GOLD_POL, 'Dirsek mili');
  add(knurl(E.clone().add(V(0.023, 0, 0)), X, 0.0125, 0.010), GOLD_POL, 'Dirsek düğmesi');
  screw(E.clone().add(V(-0.0235, 0, 0)), V(-1, 0, 0), 0.0042);
  // üst kol: ikiz çubuk, dirseğin arkasına uzanan karşı ağırlık
  const back = E.clone().sub(foreDir.clone().multiplyScalar(0.07));
  for (const sx of [-1, 1]) add(capsule(back.clone().add(V(sx * gap * 0.85, 0, 0)), H.clone().add(V(sx * gap * 0.85, 0, 0)), rodR * 0.92), GOLD, 'Üst kol çubuğu');
  add(orient(lathe(roundDisc(0.016, 0.034, 0.006, 0.006, -0.017), 64), foreDir, back.clone().sub(foreDir.clone().multiplyScalar(0.012))), GOLD_POL, 'Karşı ağırlık');
  add(new THREE.TorusGeometry(0.0161, 0.0007, 8, 64).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, foreDir)).translate(...back.clone().sub(foreDir.clone().multiplyScalar(0.012)).toArray()), DARK);
  add(hub(H, X, 0.0095, 0.036, 0.0018), GOLD_POL, 'Baş mili');
  add(knurl(H.clone().add(V(0.019, 0, 0)), X, 0.0105, 0.009), GOLD_POL, 'Baş düğmesi');

  // denge yayı: alt kolun önünde, omuz pimiyle orta traversin arasında
  const nrm = V(0, -Math.cos(16 * D), Math.sin(16 * D));          // kolun ön normali
  const sa = S.clone().add(nrm.clone().multiplyScalar(0.022)).add(lowerDir.clone().multiplyScalar(0.012));
  const sb = S.clone().add(lowerDir.clone().multiplyScalar(0.19)).add(nrm.clone().multiplyScalar(0.012));
  const sDir = sb.clone().sub(sa).normalize();
  add(spring(sa.clone().add(sDir.clone().multiplyScalar(0.012)), sb.clone().sub(sDir.clone().multiplyScalar(0.012)), 0.0052, 0.0009, 26), BRASS_DARK, 'Denge yayı');
  add(capsule(sa, sa.clone().add(sDir.clone().multiplyScalar(0.013)), 0.0009, 8), BRASS_DARK);
  add(capsule(sb.clone().sub(sDir.clone().multiplyScalar(0.013)), sb, 0.0009, 8), BRASS_DARK);
  // yay bağlantı pimleri (çubuklar arasında)
  add(hub(sa, X, 0.0028, 0.022, 0.0008, 24), GOLD_POL);
  add(hub(sb, X, 0.0028, gap * 2 + 0.006, 0.0008, 24), GOLD_POL);
  // ön bağlantı kulağı: omuz milinden yay pimine
  add(capsule(S.clone().add(V(0, 0, 0)), sa, 0.0032, 16), GOLD);

  // ---------- 4. Başlık (altın kubbe + opal cam) ----------
  const tilt = -24;                                       // aşağı bakan eksen öne (−y) eğik
  const M = new THREE.Matrix4().makeRotationX(tilt * D);
  const axisDown = V(0, 0, -1).applyMatrix4(M).normalize();
  const C = H.clone().add(axisDown.clone().multiplyScalar(0.03)).add(V(0, -0.004, 0));       // kubbe tepe noktası
  const toWorld = g => { g.applyMatrix4(M); g.translate(C.x, C.y, C.z); return g; };
  // boyun: baş milinden kubbe tepesine
  add(capsule(H, C.clone().add(axisDown.clone().multiplyScalar(0.006)), 0.0062, 20), GOLD, 'Boyun');
  // kubbe dış kabuğu: yerel −z aşağı; tepe kapağı, omuz, çan, kıvrık ağız
  const RS = 0.08, HS = 0.094;
  const outer = [[0, 0.004], ...arc(0.010, 0.0, 0.004, 90, 0, 4), [0.014, -0.004], [0.017, -0.012],
    ...Array.from({ length: 22 }, (_, k) => { const t = (k + 1) / 22; return [0.017 + (RS - 0.017) * Math.pow(Math.sin(t * Math.PI / 2), 1.25), -0.012 - (HS - 0.012) * t]; }),
    ...arc(RS - 0.0035, -HS, 0.0035, 0, -180, 10)];      // kıvrık ağız → içe dönüş
  const inner = [[RS - 0.007, -HS + 0.0005], ...Array.from({ length: 20 }, (_, k) => { const t = 1 - (k + 1) / 21; return [0.017 + (RS - 0.024) * Math.pow(Math.sin(t * Math.PI / 2), 1.25), -0.016 - (HS - 0.018) * t]; }), [0.0, -0.014]];
  add(toWorld(lathe(outer.slice().reverse(), 128)), SHADE, 'Kubbe');
  const lin = lathe(inner, 128); lin.scale(1, 1, 1);
  // iç astar: normaller içe baksın diye sırayı ters çevir
  add(toWorld(lathe(inner, 128)), LINER, 'Kubbe astarı');
  // kubbe üstü süs halkası ve havalandırma bileziği
  add(toWorld(new THREE.TorusGeometry(0.0172, 0.0013, 10, 64).translate(0, 0, -0.012)), GOLD_POL);
  add(toWorld(new THREE.TorusGeometry(RS - 0.0002, 0.0009, 8, 128).translate(0, 0, -HS + 0.004)), DARK, 'Ağız çizgisi');
  // opal cam difüzör: ağzın biraz altına taşan basık kubbe
  const RG = RS - 0.0085;
  const opal = [[RG * 0.96, -HS + 0.012], [RG, -HS + 0.004], ...Array.from({ length: 14 }, (_, k) => { const a = (k + 1) / 14 * Math.PI / 2; return [RG * Math.cos(a), -HS + 0.004 - 0.026 * Math.sin(a)]; })];
  add(toWorld(lathe(opal.slice().reverse(), 128)), OPAL, 'Opal difüzör');
  // ampul (difüzörün içinde, sıcak ışıyan): içten parlaklık için
  add(toWorld(new THREE.SphereGeometry(0.018, 24, 16).translate(0, 0, -HS + 0.012)), { color: '#ffe9c4', emissive: '#ffcf8a', emissiveStrength: 2.2, castShadow: false }, 'Ampul');

  // ışık: difüzörün hemen altından masaya
  const Lp = C.clone().add(axisDown.clone().multiplyScalar(HS + 0.03));
  const tgt = Lp.clone().add(axisDown.clone().multiplyScalar(0.5));
  const yaw = q => q.clone().applyAxisAngle(Z, YAW * D).toArray();
  // yön: target yerine açıyla (Euler XYZ, −Z ekseni) — d = (−sin b, cos b·sin a, −cos b·cos a)
  const dW = axisDown.clone().applyAxisAngle(Z, YAW * D);
  const bY = Math.asin(-dW.x), aX = Math.asin(dW.y / Math.cos(bY));
  const spotRot = [aX / D, bY / D, 0];
  api.light('spot', { name: 'Lamba ışığı', power: 330, color: '#ffc985', p: yaw(Lp), rot: spotRot, angle: 50, blend: 0.4, shadow: true, radius: 0.04 });

  // (gölgesiz nokta ışık kubbeden sızıp kolları neon gibi parlatıyordu: kaldırıldı)
  if (0) api.light('point', { name: 'Lamba parıltısı', power: 1.6, color: '#ffd49a', p: C.clone().add(axisDown.clone().multiplyScalar(HS + 0.045)).toArray() });

  // ---------- 5. Kablo ve düğme ----------
  // kumaş kablo: başlıktan arkaya, kol boyunca kıskaçlarla, tarete ve tabandan masaya
  const cab = [
    H.clone().add(axisDown.clone().multiplyScalar(0.012)).add(V(0, 0.0075, 0)),
    H.clone().add(V(0, 0.012, 0.016)),
    H.clone().add(foreDir.clone().multiplyScalar(-0.08)).add(V(0, 0, 0.016)),
    E.clone().add(foreDir.clone().multiplyScalar(0.06)).add(V(0, 0, 0.016)),
    E.clone().add(V(0, 0.02, 0.012)),
    E.clone().add(lowerDir.clone().multiplyScalar(-0.06)).add(V(0, 0.016, 0)),
    S.clone().add(lowerDir.clone().multiplyScalar(0.13)).add(V(0, 0.016, 0)),
    S.clone().add(lowerDir.clone().multiplyScalar(0.03)).add(V(0, 0.022, -0.004)),
    V(0, T.y + 0.028, top + 0.03),
  ];
  add(tube(cab, 0.0022, 300), CABLE, 'Kablo');
  // kıskaçlar
  for (const [p, d] of [[cab[2], foreDir], [cab[6], lowerDir]]) add(orient(new THREE.TorusGeometry(0.0036, 0.0011, 8, 24), d, p), GOLD_POL, 'Kablo kıskacı');
  // kablo giriş rakoru (taretin arkası)
  add(capsule(V(0, T.y + 0.016, top + 0.026), V(0, T.y + 0.03, top + 0.031), 0.0036, 16), GOLD_POL, 'Rakor');
  // tabandan çıkıp masada kıvrılarak arkaya giden kablo
  const deskCable = [V(0, RB - 0.006, 0.014), V(0, RB + 0.012, 0.010), V(0.02, RB + 0.05, 0.0024), V(0.09, 0.2, 0.0024), V(0.06, 0.33, 0.0024), V(0.13, 0.47, 0.0024), V(0.15, 0.54, 0.0024), V(0.155, 0.556, -0.006), V(0.158, 0.556, -0.03), V(0.16, 0.553, -0.12), V(0.16, 0.55, -0.4)];
  add(tube(deskCable, 0.0024, 160), CABLE, 'Masa kablosu');
  add(capsule(V(0, RB - 0.012, 0.016), V(0, RB + 0.006, 0.0125), 0.0038, 16), GOLD_POL, 'Taban rakoru');
  // dokunmatik düğme: mermerin önünde altın topuz
  const B = V(0.04, -0.06, top);
  add(lathe([[0, 0], [0.012, 0], ...arc(0.0095, 0.0025, 0.0025, 0, 90, 5), [0, 0.005]], 64).translate(B.x, B.y, B.z), GOLD, 'Düğme yuvası');
  add(lathe([[0, 0], [0.0068, 0], ...arc(0.004, 0.0035, 0.0028, 0, 90, 6), [0, 0.0063]], 48).translate(B.x, B.y, B.z + 0.004), GOLD_POL, 'Düğme');
}
