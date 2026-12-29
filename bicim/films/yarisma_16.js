// Yarışma 16: "Kamara" — denizcilik üslubunda eklemli masa lambası.
// Zeytin yeşili fırın boyalı döküm gövde, pirinç mafsal ve bağlantılar, ampulü saran pirinç tel kafes.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri
export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const D = Math.PI / 180;

  // ---------- malzemeler ----------
  const M = {
    boya: { color: '#323f1d', metal: 0.05, rough: 0.45, clearcoat: 0.55, clearcoatRough: 0.28, surf: { type: 'paint', dust: 0.25, scale: 1 } },
    boyaIc: { color: '#e9e1c8', metal: 0, rough: 0.35, clearcoat: 0.3, clearcoatRough: 0.3 },
    pirinc: { color: '#d6a84f', metal: 0.85, rough: 0.27, clearcoat: 0.2, clearcoatRough: 0.35 },
    pirincKoyu: { color: '#a97c34', metal: 0.85, rough: 0.38, surf: { type: 'metal', scale: 1 } },
    celik: { color: '#8f959b', metal: 0.8, rough: 0.35 },
    bakalit: { color: '#1d1a17', metal: 0, rough: 0.35, clearcoat: 0.5, clearcoatRough: 0.2 },
    lastik: { color: '#141414', rough: 0.85, specular: 0.3, surf: { type: 'rubber' } },
    kablo: { color: '#3a3527', rough: 0.75, specular: 0.25, sheen: 0.4, sheenColor: '#6b6450', surf: { type: 'fabric', scale: 1 } },
    ampul: { color: '#fff4dc', emissive: '#ffc982', emissiveStrength: 2.6, rough: 0.6, specular: 0.3 },
    cam: { color: '#fff8ee', rough: 0.08, transmission: 0.9, ior: 1.5, thickness: 0.002, opacity: 0.35, specular: 1 },
  };

  // ---------- çerçeve: lamba yerel x = uzanma yönü, z = yukarı ----------
  const YAW = -100, OFS = -0.12;     // dönüş ve taban kaydırması (lamba merkezde dursun)
  const ROOT = new THREE.Matrix4().makeRotationZ(YAW * D).multiply(new THREE.Matrix4().makeTranslation(OFS, 0, 0));
  let nid = 0;
  const add = (geo, mat, m, o = {}) => {
    const T = ROOT.clone(); if (m) T.multiply(m);
    geo.applyMatrix4(T);
    if (!o.keepNormals) geo.computeVertexNormals();
    return api.raw(geo, { name: o.name || `Lamba ${nid++}`, castShadow: o.cast ?? true, ...mat });
  };
  const Tm = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  // y ekseninden (THREE silindir/lathe ekseni) verilen yöne döndüren matris, konum p
  const alongY = (dir, p) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
    return new THREE.Matrix4().compose(p, q, V(1, 1, 1));
  };
  const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(Math.max(r, 0), y)), seg);
  const arc = (cx, cy, R, a0, a1, n = 8) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; o.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); } return o; };
  // pahlı silindir (yuvarlatılmış kenarlı disk) profili: yarıçap r, yükseklik h, kenar yarıçapı e
  const pill = (r, h, e, n = 5) => [[0, 0], ...arc(r - e, e, e, -90, 0, n), ...arc(r - e, h - e, e, 0, 90, n), [0, h]];
  const cylY = (r, len, mat, dir, p, o = {}) => add(lathe(pill(r, len, o.e ?? Math.min(r, len) * 0.25), o.seg || 32).translate(0, -len / 2, 0), mat, alongY(dir, p), o);
  const bar = (a, b, r, mat, o = {}) => { const d = b.clone().sub(a); return cylY(r, d.length(), mat, d, a.clone().add(b).multiplyScalar(0.5), o); };
  const tube = (pts, r, mat, o = {}) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    return add(new THREE.TubeGeometry(c, o.n || 120, r, o.rs || 10, false), mat, null, o);
  };
  const ring = (R, r, mat, dir, p, o = {}) => add(new THREE.TorusGeometry(R, r, o.rs || 12, o.seg || 64).rotateX(Math.PI / 2), mat, alongY(dir, p), o);
  const Y = V(0, 1, 0), Z = V(0, 0, 1);
  // yarık başlı vida: başı dir yönüne bakar
  const vida = (p, dir, r = 0.0052, mat = M.pirinc) => {
    const m = alongY(dir, p);
    add(lathe([[0, 0], [r, 0], ...arc(r * 0.55, r * 0.15, r * 0.45, 0, 80, 5), [0, r * 0.62]], 24), mat, m, { cast: false });
    add(new THREE.BoxGeometry(r * 1.7, r * 0.22, r * 0.22).translate(0, r * 0.6, 0), M.pirincKoyu, m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.random() * Math.PI)), { cast: false });
  };

  // ================= TABAN: döküm, yuvarlak, ağır =================
  const RB = 0.102;
  // lastik taban halkası
  add(lathe([[0, 0], [RB - 0.004, 0], ...arc(RB - 0.004, 0.003, 0.003, -90, 90, 4), [0, 0.006]]), M.lastik, new THREE.Matrix4().makeRotationX(Math.PI / 2), { name: 'Lastik taban' });
  // gövde profili (yerel y = yukarı): yuvarlak kenarlı alçak kubbe
  const tabanP = [[0, 0.005], [RB - 0.002, 0.005], ...arc(RB - 0.012, 0.016, 0.011, -30, 90, 10), [0.07, 0.028], [0.045, 0.036], ...arc(0.038, 0.036, 0.007, 0, 90, 5), [0, 0.043]];
  add(lathe(tabanP, 96), M.boya, new THREE.Matrix4().makeRotationX(Math.PI / 2), { name: 'Taban' });
  // pirinç süs halkası (alt kenar)
  ring(RB - 0.0005, 0.0022, M.pirinc, Z, V(0, 0, 0.0085), { name: 'Taban halkası', seg: 96 });
  // vidalar
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; const r = 0.08; const z = 0.0255; vida(V(r * Math.cos(a), r * Math.sin(a), z), V(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 1)); }
  // döner tabla (pirinç) ve mafsal ayağı
  add(lathe(pill(0.028, 0.012, 0.003)), M.pirinc, new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(Tm(0, 0, 0.040)), { name: 'Döner tabla' });
  add(lathe(pill(0.019, 0.012, 0.002)), M.pirincKoyu, new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(Tm(0, 0, 0.050)));
  // çatal (iki pirinç levha), mafsal pimi
  const P0 = V(0, 0, 0.078);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-0.016, 0).lineTo(0.016, 0).lineTo(0.014, 0.018).absarc(0, 0.018, 0.014, 0, Math.PI, false).lineTo(-0.016, 0),
      { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 24 });
    add(g, M.pirinc, new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(Tm(0, s * 0.031 + (s > 0 ? 0.004 : 0), 0.06)), { name: 'Çatal' });
  }
  // anahtar (şalter) kutusu tabanın önünde
  const swA = 0.35;   // yerel açı (rad) sağa
  {
    const p = V(0.062 * Math.cos(swA), 0.062 * Math.sin(swA), 0.03);
    const dir = V(Math.cos(swA), Math.sin(swA), 0);
    const m = new THREE.Matrix4().makeRotationZ(swA).premultiply(Tm(p.x, p.y, p.z));
    add(new THREE.BoxGeometry(0.03, 0.024, 0.012, 1, 1, 1).translate(0, 0, 0.004), M.pirinc, m, { name: 'Şalter yuvası' });
    add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 24).rotateX(Math.PI / 2).translate(0, 0, 0.011), M.pirincKoyu, m);
    // kol: öne yatık
    const lm = m.clone().multiply(new THREE.Matrix4().makeRotationY(25 * D));
    add(lathe([[0, 0], [0.0018, 0], [0.0014, 0.014], ...arc(0, 0.0145, 0.0022, -90, 90, 5)], 16).rotateX(Math.PI / 2).translate(0, 0, 0.011), M.celik, lm, { name: 'Şalter kolu' });
    vida(p.clone().add(V(-0.011 * Math.sin(swA) * 0, 0, 0)).add(dir.clone().multiplyScalar(-0.011)).add(V(0, 0, 0.0105)), Z, 0.0018);
  }

  // ================= KOLLAR =================
  const L1 = 0.33, L2 = 0.30;
  const a1 = -11 * D, a2 = 19 * D;              // alt kol düşeyden geriye, üst kol yataydan yukarı
  const P1 = P0.clone().add(V(Math.sin(a1) * L1, 0, Math.cos(a1) * L1));
  const P2 = P1.clone().add(V(Math.cos(a2) * L2, 0, Math.sin(a2) * L2));
  const W = 0.017;      // çift kol aralığı (yarım)
  // alt kol: iki boyalı boru, uçlarında pirinç yüksük
  const u1 = P1.clone().sub(P0).normalize();
  for (const s of [-1, 1]) {
    const a = P0.clone().add(V(0, s * W, 0)), b = P1.clone().add(V(0, s * W, 0));
    bar(a.clone().addScaledVector(u1, 0.012), b.clone().addScaledVector(u1, -0.012), 0.0058, M.boya, { name: 'Alt kol', seg: 24 });
    for (const [q, k] of [[a, 1], [b, -1]]) bar(q.clone().addScaledVector(u1, k * 0.004), q.clone().addScaledVector(u1, k * 0.026), 0.0068, M.pirinc, { name: 'Yüksük', e: 0.0015, seg: 24 });
  }
  // ara köprü (kolları birleştiren pirinç pim)
  const B1 = P0.clone().addScaledVector(u1, 0.17);
  bar(B1.clone().add(V(0, -W - 0.006, 0)), B1.clone().add(V(0, W + 0.006, 0)), 0.0032, M.pirinc, { name: 'Köprü' });
  // üst kol: iki boru, dirsekten geriye uzanan karşı ağırlık
  const u2 = P2.clone().sub(P1).normalize();
  const Wu = 0.011;
  for (const s of [-1, 1]) {
    const a = P1.clone().add(V(0, s * Wu, 0)), b = P2.clone().add(V(0, s * Wu, 0));
    bar(a.clone().addScaledVector(u2, -0.045), b.clone().addScaledVector(u2, -0.012), 0.0052, M.boya, { name: 'Üst kol', seg: 24 });
    bar(b.clone().addScaledVector(u2, -0.004), b.clone().addScaledVector(u2, -0.024), 0.0062, M.pirinc, { name: 'Yüksük', e: 0.0015, seg: 24 });
    bar(a.clone().addScaledVector(u2, 0.012), a.clone().addScaledVector(u2, 0.03), 0.0062, M.pirinc, { name: 'Yüksük', e: 0.0015, seg: 24 });
  }
  // karşı ağırlık topuzu (pirinç, tırtıllı)
  const CW = P1.clone().addScaledVector(u2, -0.058);
  {
    const prof = [[0, -0.016], [0.011, -0.016], ...arc(0.011, -0.012, 0.004, -90, 0, 4)];
    for (let i = 0; i <= 12; i++) { const y = -0.008 + i * 0.012 / 12; prof.push([0.0145 + (i % 2 ? 0.0006 : 0), y]); }
    prof.push(...arc(0.009, 0.006, 0.006, 0, 90, 6), [0, 0.012]);
    add(lathe(prof, 48), M.pirinc, alongY(u2.clone().negate(), CW), { name: 'Karşı ağırlık' });
  }
  // mafsal göbekleri (y ekseni boyunca) + germe topuzları
  const hub = (p, half, r, name) => {
    bar(p.clone().add(V(0, -half, 0)), p.clone().add(V(0, half, 0)), r, M.pirinc, { name, e: 0.002, seg: 40 });
    // tırtıllı kelebek topuz (+y tarafında)
    const prof = [[0, 0], [0.006, 0], [0.006, 0.003]];
    for (let i = 0; i <= 10; i++) prof.push([0.0115 + (i % 2 ? 0.0005 : 0), 0.003 + i * 0.008 / 10]);
    prof.push(...arc(0.008, 0.011, 0.0035, 0, 90, 5), [0, 0.0145]);
    add(lathe(prof, 40), M.pirincKoyu, alongY(Y, p.clone().add(V(0, half, 0))), { name: name + ' topuzu' });
    // öbür yanda somun
    add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.004, 6).translate(0, -0.002, 0), M.pirinc, alongY(Y, p.clone().add(V(0, -half, 0))), { name: 'Somun' });
  };
  hub(P0, 0.036, 0.0085, 'Taban mafsalı');
  hub(P1, 0.026, 0.0105, 'Dirsek');
  hub(P2, 0.021, 0.0085, 'Baş mafsalı');

  // yaylar: tabandaki arka pimden alt kolun ortasına
  const SA = V(-0.024, 0, 0.068), SB = P0.clone().addScaledVector(u1, 0.17).add(V(-0.0, 0, 0));
  bar(SA.clone().add(V(0, -0.033, 0)), SA.clone().add(V(0, 0.033, 0)), 0.0025, M.pirinc, { name: 'Yay pimi' });
  for (const s of [-1, 1]) {
    const a = SA.clone().add(V(0, s * 0.027, 0)), b = SB.clone().add(V(0, s * (W + 0.0035), 0));
    const d = b.clone().sub(a), L = d.length(); d.normalize();
    const e1 = V(0, 1, 0).cross(d).normalize(), e2 = d.clone().cross(e1);
    const pts = [], turns = 44, rc = 0.0046, l0 = 0.016, l1 = L - 0.016;
    // kanca + sarım + kanca
    pts.push(a.clone());
    pts.push(a.clone().addScaledVector(d, 0.008).addScaledVector(e1, 0.002));
    const N = turns * 12;
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = t * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(d, l0 + (l1 - l0) * t).addScaledVector(e1, rc * Math.cos(ang)).addScaledVector(e2, rc * Math.sin(ang)));
    }
    pts.push(a.clone().addScaledVector(d, L - 0.008).addScaledVector(e1, 0.002));
    pts.push(b.clone());
    tube(pts, 0.00085, M.celik, { n: N * 2, rs: 6, name: 'Yay' });
  }

  // ================= BAŞLIK =================
  // başlık çerçevesi: y = ışık ekseni (ağız yönü), z = mafsal ekseni (lamba y)
  const TH = 66 * D;    // eksen yataydan aşağı
  const hY = V(Math.cos(TH), 0, -Math.sin(TH));
  const hZ = V(0, 1, 0);
  const hX = hY.clone().cross(hZ);
  const HC = P2.clone().addScaledVector(V(-Math.sin(TH), 0, -Math.cos(TH)), -0.0);  // mafsal noktası
  const HM = new THREE.Matrix4().makeBasis(hX, hY, hZ).setPosition(HC);
  const hm = (m) => HM.clone().multiply(m || new THREE.Matrix4());
  const head = (geo, mat, m, o) => add(geo, mat, hm(m), o);
  // kap profili (r, y): arka kubbe → boyun → koni → kıvrık dudak
  const y0 = -0.045;
  const dis = [...arc(0, y0 + 0.030, 0.030, -90, 0, 8), [0.031, y0 + 0.045], ...arc(0.034, y0 + 0.052, 0.004, 180, 90, 4), [0.040, y0 + 0.058], [0.062, y0 + 0.118], [0.0655, y0 + 0.128]];
  const ic = [[0.0640, y0 + 0.128], [0.0605, y0 + 0.119], [0.0385, y0 + 0.060], [0.0295, y0 + 0.050], [0.0285, y0 + 0.032], [0, y0 + 0.004]];
  head(lathe(dis, 96), M.boya, null, { name: 'Kap' });
  head(lathe(ic, 96), M.boyaIc, null, { name: 'Kap içi' });   // ters sıra → normaller içe
  // ağız: pirinç kıvrık bilezik
  const yM = y0 + 0.129;
  head(new THREE.TorusGeometry(0.0650, 0.0032, 14, 96).rotateX(Math.PI / 2).translate(0, yM, 0), M.pirinc, null, { name: 'Ağız bileziği' });
  // boyun bileziği ve mafsal kulakları
  head(lathe([[0.0335, -0.006], [0.0345, -0.006], [0.0345, 0.006], [0.0335, 0.006]], 64).translate(0, y0 + 0.040, 0), M.pirinc, null, { name: 'Boyun bileziği' });
  head(lathe(pill(0.0352, 0.012, 0.002), 64).translate(0, y0 + 0.034, 0), M.pirinc, null);
  // başlığı tutan çatal: kol ucundan iki pirinç levha mafsal kulaklarına
  for (const s of [-1, 1]) {
    head(new THREE.CylinderGeometry(0.0075, 0.0075, 0.006, 32).rotateX(Math.PI / 2).translate(0, y0 + 0.040, s * 0.038), M.pirinc, null, { name: 'Kulak' });
    head(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 6).rotateX(Math.PI / 2).translate(0, y0 + 0.040, s * 0.0425), M.pirincKoyu, null);
  }
  // kollardan kulaklara giden U-çatal (dünya çerçevesinde hesap)
  {
    const ear = s => HC.clone().addScaledVector(hY, y0 + 0.040).addScaledVector(hZ, s * 0.0395);
    for (const s of [-1, 1]) {
      const a = P2.clone().add(V(0, s * 0.021, 0)), b = ear(s);
      bar(a, a.clone().add(V(0, s * 0.0185, 0)), 0.0042, M.pirinc, { name: 'Çatal kolu' });
      bar(a.clone().add(V(0, s * 0.0185, 0)), b, 0.0042, M.pirinc, { name: 'Çatal kolu' });
    }
  }
  // kaburgalar (preste basılmış kabartma halkalar)
  const shR = (yy) => 0.040 + (0.062 - 0.040) * (yy - (y0 + 0.058)) / 0.060;
  for (const yy of [y0 + 0.078, y0 + 0.100]) head(new THREE.TorusGeometry(shR(yy) + 0.0002, 0.0016, 10, 96).rotateX(Math.PI / 2).translate(0, yy, 0), M.boya, null, { name: 'Kaburga' });
  // pirinç tutamak (kabın üstünde, ayar için)
  {
    const ya = y0 + 0.066, yb = y0 + 0.108, off = 0.017;
    const H = (r, yy) => V(r, yy, 0).applyMatrix4(HM);
    for (const yy of [ya, yb]) {
      add(lathe(pill(0.0042, off + 0.004, 0.0012), 24), M.pirinc, hm(new THREE.Matrix4().makeRotationZ(-Math.PI / 2).premultiply(Tm(shR(yy) - 0.003, yy, 0))), { name: 'Tutamak ayağı' });
      add(new THREE.CylinderGeometry(0.0056, 0.0056, 0.0018, 24).rotateZ(Math.PI / 2).translate(shR(yy) + 0.0006, yy, 0), M.pirinc, hm(), { name: 'Pul' });
    }
    const hp = [H(shR(ya) + off, ya - 0.004)];
    for (let i = 0; i <= 8; i++) { const t = i / 8; const yy = ya + (yb - ya) * t; hp.push(H(shR(yy) + off + 0.003 * Math.sin(Math.PI * t), yy)); }
    hp.push(H(shR(yb) + off, yb + 0.004));
    tube(hp, 0.0042, M.pirinc, { n: 40, rs: 14, name: 'Tutamak' });
  }
  // duy (bakalit) ve ampul
  head(lathe([[0.0, 0], [0.019, 0], [0.019, 0.028], [0.0165, 0.032], [0.0, 0.032]], 48).translate(0, y0 + 0.012, 0), M.bakalit, null, { name: 'Duy' });
  head(lathe([[0, 0], [0.0135, 0], ...[0, 1, 2, 3, 4, 5].flatMap(i => [[0.0135, 0.002 + i * 0.0024], [0.0145, 0.0032 + i * 0.0024]]), [0.0135, 0.017], [0, 0.017]], 32).translate(0, y0 + 0.044, 0), M.pirincKoyu, null, { name: 'Ampul dişi' });
  const bulbP = [[0.0135, 0]];
  for (let i = 1; i <= 24; i++) { const t = i / 24; const y = t * 0.072; const r = t < 0.35 ? 0.0135 + (0.031 - 0.0135) * Math.sin((t / 0.35) * Math.PI / 2) ** 1.4 : 0.031 * Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.65) ** 2.2)); bulbP.push([r, y]); }
  bulbP.push([0, 0.072]);
  head(lathe(bulbP, 64).translate(0, y0 + 0.060, 0), M.ampul, null, { name: 'Ampul', cast: false });
  const bulbTip = y0 + 0.060 + 0.072;
  // tel kafes: ağız bileziğinden öne kubbe; 8 meridyen tel, 2 paralel halka, uçta pirinç göbek
  const cageR = (t) => 0.063 * Math.cos(t * Math.PI / 2 * 0.92) + 0.002;
  const cageY = (t) => yM + 0.064 * Math.sin(t * Math.PI / 2);
  for (let k = 0; k < 8; k++) {
    const ph = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; const r = cageR(t); pts.push(V(r * Math.cos(ph), cageY(t), r * Math.sin(ph)).applyMatrix4(HM)); }
    tube(pts, 0.0013, M.pirinc, { n: 60, rs: 8, name: 'Kafes teli' });
  }
  for (const t of [0.42, 0.75]) head(new THREE.TorusGeometry(cageR(t), 0.0013, 8, 96).rotateX(Math.PI / 2).translate(0, cageY(t), 0), M.pirinc, null, { name: 'Kafes halkası' });
  head(new THREE.TorusGeometry(cageR(1), 0.0019, 10, 40).rotateX(Math.PI / 2).translate(0, cageY(1), 0), M.pirinc, null, { name: 'Kafes tepe halkası' });
  // kafes tutturma vidaları ağız bileziğinde
  for (let k = 0; k < 4; k++) { const ph = (k / 4) * Math.PI * 2 + Math.PI / 8; head(new THREE.SphereGeometry(0.0032, 16, 8).scale(1, 0.7, 1).translate(0.067 * Math.cos(ph), yM, 0.067 * Math.sin(ph)), M.pirinc, null, { name: 'Kelepçe' }); }

  // ================= KABLO =================
  {
    const back = HC.clone().addScaledVector(hY, y0 - 0.013);   // başlığın arkasındaki rakor
    bar(HC.clone().addScaledVector(hY, y0 + 0.006), HC.clone().addScaledVector(hY, y0 - 0.006), 0.0055, M.pirinc, { name: 'Başlık rakoru', e: 0.0015 });
    bar(HC.clone().addScaledVector(hY, y0 - 0.005), HC.clone().addScaledVector(hY, y0 - 0.014), 0.0038, M.pirincKoyu, { name: 'Kablo ağzı', e: 0.001 });
    const dn = V(Math.sin(a2), 0, -Math.cos(a2));          // üst kola dik, aşağı
    const bk = V(-Math.cos(a1), 0, Math.sin(a1));          // alt kola dik, arkaya
    const pts = [back, back.clone().addScaledVector(hY, -0.012).add(V(0, 0, -0.006)),
      P2.clone().addScaledVector(u2, -0.06).addScaledVector(dn, 0.016), P2.clone().addScaledVector(u2, -0.16).addScaledVector(dn, 0.017),
      P1.clone().addScaledVector(u2, 0.05).addScaledVector(dn, 0.02), P1.clone().add(V(-0.004, 0, -0.03)).addScaledVector(bk, 0.012),
      P1.clone().addScaledVector(u1, -0.11).addScaledVector(bk, 0.009), P0.clone().addScaledVector(u1, 0.1).addScaledVector(bk, 0.009),
      V(-0.05, 0, 0.09), V(-0.066, -0.008, 0.052), V(-0.074, -0.011, 0.036)];
    // kelepçeler: kabloyu kola bağlayan pirinç halkalar
    for (const [pp, u, d] of [[P2.clone().addScaledVector(u2, -0.11), u2, dn], [P0.clone().addScaledVector(u1, 0.22), u1, bk]]) {
      const c = pp.clone().addScaledVector(d, 0.0085);
      ring(0.0125, 0.0013, M.pirinc, u, c, { name: 'Kablo kelepçesi', seg: 32, rs: 8 });
    }
    tube(pts, 0.0028, M.kablo, { n: 260, rs: 10, name: 'Kablo' });
    // kablo kelepçeleri (pirinç halkalar) alt kol üzerinde
    // tabandan arkaya çıkan kablo, masada kıvrılıp fişte biter
    const k2 = [V(-0.075, -0.01, 0.03), V(-0.094, -0.004, 0.014), V(-0.112, 0.012, 0.003), V(-0.124, 0.06, 0.003), V(-0.112, 0.115, 0.003), V(-0.07, 0.155, 0.003), V(-0.025, 0.168, 0.003), V(0.01, 0.165, 0.003)];
    tube(k2, 0.0028, M.kablo, { n: 200, rs: 10, name: 'Besleme kablosu' });
    // kablo rakoru (tabanın arkası)
    bar(V(-0.068, -0.012, 0.035), V(-0.084, -0.008, 0.024), 0.0048, M.pirinc, { name: 'Rakor', e: 0.0012 });
    // fiş
    const fp = V(0.016, 0.1645, 0.0105), fd = V(0.99, -0.1, 0).normalize();
    bar(fp.clone().addScaledVector(fd, -0.006), fp.clone().addScaledVector(fd, 0.022), 0.0095, M.bakalit, { name: 'Fiş', e: 0.004 });
    bar(fp.clone().addScaledVector(fd, 0.020), fp.clone().addScaledVector(fd, 0.026), 0.0098, M.pirinc, { name: 'Fiş bileziği', e: 0.001 });
    for (const s of [-1, 1]) { const q = fp.clone().addScaledVector(fd, 0.026).add(V(-fd.y * s * 0.0045, fd.x * s * 0.0045, 0)); bar(q, q.clone().addScaledVector(fd, 0.016), 0.002, M.celik, { name: 'Fiş ucu' }); }
  }

  // ================= IŞIK =================
  const Lp = HC.clone().addScaledVector(hY, y0 + 0.095).applyMatrix4(ROOT);
  const Lt = HC.clone().addScaledVector(hY, 1).applyMatrix4(ROOT);
  // Not: three.js SpotLight kurucusu konumu DEFAULT_UP (Z-yukarı sahnede 0,0,1) yapar; Biçim bunu sıfırlamadığı için
  // spot ışığı nesnenin 1 m gerisinden yanar. Nesneyi ışın yönünde 1 m ileri koyarak telafi ediyoruz.
  const aim = Lt.clone().sub(Lp).normalize();
  const spot = api.light('spot', { name: 'Lamba ışığı', power: 42, color: '#ffc27a', p: Lp.clone().toArray(), /* 1 m telafi kaldırıldı (hata düzeltildi) */ target: Lp.clone().addScaledVector(aim, 2).toArray(), angle: 70, blend: 0.5, shadow: true, radius: 0.02 });
  const sl = spot.userData.light; sl.shadow.camera.near = 0.02; sl.shadow.camera.far = 3; sl.shadow.bias = -0.0002; sl.shadow.normalBias = 0.004; sl.shadow.radius = 7; sl.shadow.mapSize.set(2048, 2048);
  api.light('point', { name: 'Kap içi ışıma', power: 0.6, color: '#ffc27a', p: HC.clone().addScaledVector(hY, y0 + 0.13).applyMatrix4(ROOT).toArray(), shadow: false });
}
