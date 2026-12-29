// Yarışma 13 — "Kalıp" : brütalist eklemli masa lambası.
// Ham beton taban (kalıp bağlantı delikleri, pah), kalın kare kesitli siyah çelik kollar (bindirme eklem),
// açık altıgen cıvata başları ve somunlar, dengeleme yayı, kare kesitli çelik başlık, kumaş kablo.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';

export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const D = Math.PI / 180;

  // ---------- malzemeler ----------
  const BETON = { color: '#57554f', rough: 0.95, specular: 0.25, surf: { type: 'iron', scale: 7 } };
  const BETON_KOYU = { color: '#55524d', rough: 0.95, specular: 0.2 };
  const CELIK = { color: '#45474a', metal: 0.8, rough: 0.48, surf: { type: 'iron', scale: 5 } };
  const CINKO = { color: '#c3c5c6', metal: 1, rough: 0.28 };
  const YAY = { color: '#9a9ea3', metal: 1, rough: 0.32 };
  const IC = { color: '#e9e2d6', rough: 0.55, emissive: '#ffcf96', emissiveStrength: 0.08, castShadow: false };
  const BAKALIT = { color: '#17140f', rough: 0.35, clearcoat: 0.4 };
  const BAKALIT_G = { ...BAKALIT, castShadow: false };
  const KABLO = { color: '#1c1b1a', rough: 0.75, specular: 0.25, surf: { type: 'fabric' } };

  // ---------- yardımcılar ----------
  // Açı eşikli (otomatik) yumuşatma: alan ağırlıklı, keskin kenarlar korunur
  function sertGeo(pm, esik = 40) {
    const tris = [];
    const fn = [], fa = [];
    pm.faces.forEach((f, fi) => {
      const n = new THREE.Vector3(); let area = 0;
      for (let i = 1; i < f.length - 1; i++) {
        const a = pm.verts[f[0]], b = pm.verts[f[i]], c = pm.verts[f[i + 1]];
        const cr = b.clone().sub(a).cross(c.clone().sub(a));
        n.add(cr); area += cr.length() / 2;
        tris.push([f[0], f[i], f[i + 1], fi]);
      }
      fn[fi] = n.normalize(); fa[fi] = area;
    });
    const vf = pm.verts.map(() => []);
    pm.faces.forEach((f, fi) => f.forEach(v => vf[v].push(fi)));
    const ce = Math.cos(esik * D);
    const pos = [], nor = [];
    for (const [a, b, c, fi] of tris) for (const v of [a, b, c]) {
      const p = pm.verts[v]; pos.push(p.x, p.y, p.z);
      const n = new THREE.Vector3();
      for (const g of vf[v]) if (fn[g].dot(fn[fi]) > ce) n.addScaledVector(fn[g], fa[g]);
      if (n.lengthSq() < 1e-20) n.copy(fn[fi]);
      n.normalize(); nor.push(n.x, n.y, n.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }
  let sayac = 0;
  // tüm lamba yerel çerçevede (kol düzlemi xz, başlık +x yönünde) kurulur, sonra döndürülüp ortalanır
  const PHI = -100, OX = -0.07;
  const G = new THREE.Matrix4().makeRotationZ(PHI * D).multiply(new THREE.Matrix4().makeTranslation(OX, 0, 0));
  const ekle = (geo, mat, m, ad) => {
    if (m) geo.applyMatrix4(m);
    geo.applyMatrix4(G);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    return api.raw(geo, { name: ad || `Parça ${++sayac}`, castShadow: true, ...mat });
  };
  // dönüş + öteleme matrisi (dereceler, XYZ)
  const M = (p = [0, 0, 0], r = [0, 0, 0]) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)), V(1, 1, 1));
  const MM = (...ms) => ms.reduce((a, b) => a.multiply(b), new THREE.Matrix4());

  // pahlı kutu (merkezli)
  function kutuPM(w, d, h, bev, seg = 3) {
    const pm = PM.makePrimitive('cube', { size: 1 });
    pm.verts.forEach(v => v.set(v.x * w, v.y * d, v.z * h));
    if (bev > 0) PM.bevelEdges(pm, new Set(pm.verts.keys()), bev, seg);
    return pm;
  }
  const kutu = (w, d, h, bev, mat, m, ad, seg) => ekle(sertGeo(kutuPM(w, d, h, bev, seg)), mat, m, ad);
  // yuvarlak profil döndürme (z ekseni çevresinde); profil [[r, z], ...]
  function doner(prof, mat, m, ad, seg = 40) {
    const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), seg);
    g.rotateX(Math.PI / 2); // lathe y ekseni → z
    const s = sertGeo(PM.fromBufferGeometry(g), 50);
    return ekle(s, mat, m, ad);
  }
  // pahlı silindir profili
  const pahliSil = (r, h, b) => [[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]];
  // altıgen (somun / cıvata başı): z = 0..h
  function altigen(af, h, mat, m, ad) {
    const pm = PM.makePrimitive('cylinder', { radius: af / Math.sqrt(3), depth: h, vertices: 6 });
    pm.verts.forEach(v => { v.z += h / 2; });
    PM.bevelEdges(pm, new Set(pm.verts.keys()), 0.0007, 2);
    return ekle(sertGeo(pm, 35), mat, m, ad);
  }
  // cıvata takımı: eksen = yerel z; baş tarafı z0'da (dışa doğru -z), somun z1'de (+z)
  // m: civatanın eksenini dünyaya yerleştiren matris
  function civata(m, z0, z1, ad) {
    const af = 0.017, hh = 0.0065;
    doner(pahliSil(0.0105, 0.0022, 0.0004), CINKO, MM(m.clone(), M([0, 0, z0 - 0.0022])), ad + ' pul');
    altigen(af, hh, CINKO, MM(m.clone(), M([0, 0, z0 - 0.0022 - hh])), ad + ' başı');
    // baş üstü işareti (çapraz değil, düz alın çemberi)
    doner(pahliSil(0.0105, 0.0022, 0.0004), CINKO, MM(m.clone(), M([0, 0, z1])), ad + ' pul 2');
    altigen(af, 0.008, CINKO, MM(m.clone(), M([0, 0, z1 + 0.0022], [0, 0, 17])), ad + ' somun');
    // taşan diş
    const dis = [];
    const L = 0.007, z = z1 + 0.0022 + 0.008;
    dis.push([0, z]);
    for (let i = 0; i <= 10; i++) dis.push([0.0049 - (i % 2) * 0.0006, z + (L - 0.001) * i / 10]);
    dis.push([0.0038, z + L]); dis.push([0, z + L]);
    doner(dis, CINKO, m.clone(), ad + ' diş', 24);
  }

  // ---------- ölçüler ----------
  const s = 0.030;                // kol kesiti (kare)
  const bx = -0.025;              // taban merkezi x
  const BW = 0.25, BD = 0.19, BH = 0.07;
  const PL = 0.010;               // taban plakası
  const P0 = V(-0.088, 0, BH + PL + 0.040);
  const a1 = 68, L1 = 0.30;
  const P1 = P0.clone().add(V(Math.cos(a1 * D) * L1, 0, Math.sin(a1 * D) * L1));
  const a2 = -14, L2 = 0.21;
  const yU = s + 0.001;           // üst kolun y kaçıklığı (bindirme)
  const P2 = V(P1.x + Math.cos(a2 * D) * L2, yU, P1.z + Math.sin(a2 * D) * L2);
  const beta = 40;                // başlık eğimi (dikeyden öne)
  const dA = V(Math.sin(beta * D), 0, -Math.cos(beta * D));

  // ---------- beton taban ----------
  kutu(BW, BD, BH, 0.007, BETON, M([bx, 0, BH / 2]), 'Beton taban', 2);
  // kalıp bağlantı delikleri (ön ve arka yüzde ikişer koni çukur)
  for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
    const m = MM(M([bx + sx * 0.075, sy * BD / 2, BH * 0.5], [sy * -90, 0, 0]));
    doner([[0, -0.004], [0.0045, -0.004], [0.0085, 0.0003], [0.0095, 0.0003], [0.0095, -0.0002]], BETON_KOYU, m, 'Kalıp deliği');
  }
  // kalıp derz çizgisi (ön/yan yüzde ince yatay iz)
  for (const sy of [-1, 1]) kutu(BW - 0.012, 0.0016, 0.0012, 0, BETON_KOYU, M([bx, sy * (BD / 2 + 0.0002), BH * 0.27]), 'Derz');

  // beton boşlukları (hava kabarcığı izleri): yüzeye gömülü küçük koyu çanaklar, tek ağda birleşik
  {
    let sd = 1313; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const pos = [], nor = [];
    const yuzler = [ // [merkez, normal, u, v, yarı-u, yarı-v, adet]
      [[bx, -BD / 2, BH / 2], [0, -1, 0], [1, 0, 0], [0, 0, 1], BW / 2 - 0.01, BH / 2 - 0.01, 26],
      [[bx, BD / 2, BH / 2], [0, 1, 0], [1, 0, 0], [0, 0, 1], BW / 2 - 0.01, BH / 2 - 0.01, 26],
      [[bx - BW / 2, 0, BH / 2], [-1, 0, 0], [0, 1, 0], [0, 0, 1], BD / 2 - 0.01, BH / 2 - 0.01, 20],
      [[bx + BW / 2, 0, BH / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], BD / 2 - 0.01, BH / 2 - 0.01, 20],
      [[bx, 0, BH], [0, 0, 1], [1, 0, 0], [0, 1, 0], BW / 2 - 0.01, BD / 2 - 0.01, 40],
    ];
    for (const [c, n, u, v, hu, hv, k] of yuzler) for (let i = 0; i < k; i++) {
      const a = (rnd() * 2 - 1) * hu, b = (rnd() * 2 - 1) * hv;
      const P = V(...c).addScaledVector(V(...u), a).addScaledVector(V(...v), b);
      if (n[2] === 1 && Math.abs(P.x - (P0.x + 0.004)) < 0.062 && Math.abs(P.y - 0.008) < 0.05) continue; // plaka altı
      const r = 0.0005 + Math.pow(rnd(), 2.2) * 0.0022, N = V(...n), U = V(...u), W = V(...v);
      const top = P.clone().addScaledVector(N, 0.0002), dip = P.clone().addScaledVector(N, -r * 0.7);
      const seg = 9;
      for (let j = 0; j < seg; j++) {
        const t0 = j / seg * Math.PI * 2, t1 = (j + 1) / seg * Math.PI * 2;
        const q0 = top.clone().addScaledVector(U, Math.cos(t0) * r).addScaledVector(W, Math.sin(t0) * r);
        const q1 = top.clone().addScaledVector(U, Math.cos(t1) * r).addScaledVector(W, Math.sin(t1) * r);
        for (const q of [dip, q1, q0]) { pos.push(q.x, q.y, q.z); nor.push(n[0], n[1], n[2]); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    ekle(g, { color: '#3d3b38', rough: 1, specular: 0.1, side: 2 }, null, 'Beton boşlukları');
  }

  // ---------- çelik taban plakası + dikme ----------
  const plx = P0.x + 0.004;
  kutu(0.11, 0.085, PL, 0.0018, CELIK, M([plx, 0.008, BH + PL / 2]), 'Taban plakası');
  // dört ankraj cıvatası (dikey)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const m = M([plx + sx * 0.042, 0.008 + sy * 0.030, BH + PL], [0, 0, 0]);
    doner(pahliSil(0.0095, 0.002, 0.0004), CINKO, m.clone(), 'Ankraj pulu');
    altigen(0.015, 0.0075, CINKO, MM(m.clone(), M([0, 0, 0.002], [0, 0, 11 * sx + 7 * sy])), 'Ankraj somunu');
    doner([[0, 0], [0.0042, 0], [0.0042, 0.0058], [0.0034, 0.0066], [0, 0.0066]], CINKO, MM(m.clone(), M([0, 0, 0.0095])), 'Ankraj dişi', 20);
  }
  // dikme (kalın kanat levha), kol +y yanında
  const yF = s / 2 + 0.001 + 0.006;
  const finH = P0.z - (BH + PL) + 0.026;
  kutu(0.058, 0.012, finH, 0.002, CELIK, M([P0.x - 0.004, yF, BH + PL + finH / 2]), 'Dikme');
  // kaynak dikişi (dikmenin dibinde)
  for (const sy of [-1, 1]) kutu(0.056, 0.004, 0.004, 0.0015, CELIK, M([P0.x - 0.004, yF + sy * 0.0065, BH + PL + 0.0015], [sy * 45, 0, 0]), 'Kaynak');

  // ---------- kollar ----------
  function kol(P, a, L, y, ad) {
    const ext = 0.022;
    const pm = kutuPM(L + 2 * ext, s, s, 0.0025, 3);
    pm.verts.forEach(v => { v.x += L / 2; });
    return ekle(sertGeo(pm), CELIK, M([P.x, y, P.z], [0, -a, 0]), ad);
  }
  kol(P0, a1, L1, 0, 'Alt kol');
  kol(V(P1.x, 0, P1.z), a2, L2, yU, 'Üst kol');

  // eklem cıvataları (y ekseni boyunca, baş önde -y)
  const yEks = p => M([p.x, 0, p.z], [-90, 0, 0]); // yerel z → dünya -y ... düzelt aşağıda
  // yerel z ekseni dünya +y olsun: X ekseni çevresinde -90°
  const ekY = (p) => new THREE.Matrix4().compose(V(p.x, 0, p.z), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, 1, 0)), V(1, 1, 1));
  void yEks;
  civata(ekY(P0), -s / 2 - 0.0005, yF + 0.006, 'Omuz cıvatası');
  civata(ekY(P1), -s / 2 - 0.0005, yU + s / 2 + 0.0005, 'Dirsek cıvatası');

  // ---------- başlık bağlantısı ----------
  // başlık çatalı: üst kolun -y yanında kalın levha, P2'den başlığa iner
  const yB = yU - s / 2 - 0.001 - 0.005;
  const H0 = P2.clone().setY(0).add(dA.clone().multiplyScalar(0.030)); // başlık üst merkezi
  {
    const mid = V((P2.x + H0.x) / 2, yB, (P2.z + H0.z) / 2);
    const len = V(P2.x, 0, P2.z).distanceTo(V(H0.x, 0, H0.z)) + 0.034;
    kutu(0.034, 0.010, len, 0.002, CELIK, M([mid.x, yB, mid.z], [0, beta, 0]), 'Başlık levhası');
  }
  civata(ekY(V(P2.x, 0, P2.z)), yB - 0.005 - 0.0005, yU + s / 2 + 0.0005, 'Başlık cıvatası');

  // ---------- başlık (kare kesitli çelik kutu) ----------
  const HW = 0.092, HL = 0.108, T = 0.006;
  const mH = M([H0.x, 0, H0.z], [0, -beta, 0]); // yerel -z = ışık ekseni
  const yerel = (p, r) => MM(mH.clone(), M(p, r));
  // dört yan duvar
  for (let k = 0; k < 4; k++) {
    const ang = k * 90;
    const m = MM(mH.clone(), M([0, 0, 0], [0, 0, ang]), M([HW / 2 - T / 2, 0, -HL / 2]));
    kutu(T, HW, HL, 0.0016, CELIK, m, 'Başlık duvarı');
  }
  // yan duvarlarda açık havşa vidalar (duvarları köşe lamalarına bağlar)
  for (let k = 0; k < 4; k++) for (const sv of [-1, 1]) for (const zz of [-0.018, -HL + 0.016]) {
    const m = MM(mH.clone(), M([0, 0, 0], [0, 0, k * 90]), M([HW / 2 - 0.0004, sv * (HW / 2 - 0.013), zz], [0, 90, 0]));
    doner([[0, 0], [0.0036, 0], [0.0031, 0.0013], [0, 0.0016]], CINKO, m, 'Başlık vidası', 16);
  }
  // ağız bileziği (dışa taşan kalın lama) ve ön tutamak
  for (let k = 0; k < 4; k++) {
    const m = MM(mH.clone(), M([0, 0, 0], [0, 0, k * 90]), M([HW / 2 + 0.002, 0, -HL + 0.007]));
    kutu(0.004, HW + 0.008, 0.014, 0.0012, CELIK, m, 'Ağız bileziği');
  }
  for (const sy of [-1, 1]) {
    kutu(0.022, 0.010, 0.010, 0.0015, CELIK, yerel([HW / 2 + 0.011, sy * 0.026, -HL * 0.45]), 'Tutamak ayağı');
    doner([[0, 0], [0.0036, 0], [0.0031, 0.0013], [0, 0.0016]], CINKO, MM(yerel([HW / 2 + 0.017, sy * 0.026, -HL * 0.45 + 0.005])), 'Tutamak vidası', 16);
  }
  kutu(0.010, 0.074, 0.012, 0.002, CELIK, yerel([HW / 2 + 0.027, 0, -HL * 0.45]), 'Tutamak');
  // köşe dolguları kutu kenarlarını kapatır: tavan
  kutu(HW, HW, T, 0.0018, CELIK, yerel([0, 0, -T / 2 + 0.0005]), 'Başlık tavanı');
  // iç kaplama (sıcak beyaz boya)
  for (let k = 0; k < 4; k++) {
    const m = MM(mH.clone(), M([0, 0, 0], [0, 0, k * 90]), M([HW / 2 - T - 0.0006, 0, -HL / 2 - 0.004]));
    kutu(0.0012, HW - 2 * T, HL - 0.012, 0, IC, m, 'İç kaplama');
  }
  kutu(HW - 2 * T, HW - 2 * T, 0.0012, 0, IC, yerel([0, 0, -T - 0.0007]), 'İç tavan');
  // tavanda köşe vidaları (açık havşa başları)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    doner([[0, 0], [0.0042, 0], [0.0036, 0.0016], [0, 0.0019]], CINKO, yerel([sx * 0.032, sy * 0.032, 0.0005]), 'Tavan vidası', 20);
  }
  // havalandırma yarıkları yerine üst dış yüzde bir kablo rakoru
  // duy ve ampul
  doner(pahliSil(0.016, 0.051, 0.002), BAKALIT_G, yerel([0, 0, -T - 0.052]), 'Duy');
  const prof = [];
  const Rb = 0.027;
  prof.push([0.0125, 0]);
  for (let i = 0; i <= 16; i++) { const t = i / 16 * Math.PI * 0.82; prof.push([Math.max(0.0125, Math.sin(Math.PI - t) * Rb), -0.006 - (1 - Math.cos(t)) * Rb]); }
  prof.push([0, -0.006 - (1 - Math.cos(Math.PI * 0.82)) * Rb]);
  prof.reverse();
  // ampul: duyun altından
  const ampZ = -T - 0.052;
  {
    const pr = [[0, -0.006 - 2 * Rb]];
    for (let i = 0; i <= 20; i++) { const t = Math.PI - i / 20 * Math.PI * 0.86; pr.push([Math.sin(t) * Rb, -0.006 - Rb - Math.cos(t) * Rb]); }
    pr.push([0.0125, -0.001]); pr.push([0.0125, 0.0]); pr.push([0, 0]);
    doner(pr, { color: '#fff4e2', emissive: '#ffd49a', emissiveStrength: 2.6, rough: 0.2, castShadow: false }, yerel([0, 0, ampZ]), 'Ampul');
  }
  // başlık üstünde kablo rakoru
  const rakor = yerel([-0.028, 0.0, 0]);
  doner(pahliSil(0.0075, 0.010, 0.0012), BAKALIT, rakor.clone(), 'Kablo rakoru');

  // ---------- ışıklar ----------
  const bulb = V(0, 0, ampZ - 0.006 - 0.027).applyMatrix4(mH).applyMatrix4(G);
  const tgt = V(0, 0, ampZ - 1).applyMatrix4(mH).applyMatrix4(G);
  const TEST = 0;
  if (TEST) {
    api.light('spot', { name: 'TestA', power: 220, color: '#ff0000', p: bulb.toArray(), target: tgt.toArray(), angle: 40, blend: 0.1, shadow: false });
    api.light('spot', { name: 'TestB', power: 220, color: '#0000ff', p: bulb.toArray(), target: bulb.clone().multiplyScalar(2).sub(tgt).toArray(), angle: 40, blend: 0.1, shadow: false });
  } else
  api.light('spot', { name: 'Lamba', power: 260, color: '#ffc98a', p: bulb.toArray(), target: tgt.toArray(), angle: 58, blend: 0.3, shadow: true, radius: 0.02 });
  api.light('point', { name: 'Lamba iç', power: 0.6, color: '#ffcf96', p: V(0, 0, ampZ - 0.02).applyMatrix4(mH).applyMatrix4(G).toArray() });

  // ---------- dengeleme yayı ----------
  {
    const yS = yF + 0.006 + 0.010;
    const A = V(P0.x - 0.022, yS, P0.z + 0.003);             // dikme arka pimi
    const Bt = P0.clone().add(V(Math.cos(a1 * D), 0, Math.sin(a1 * D)).multiplyScalar(0.15)); // alt kol pimi
    const B = V(Bt.x, yS, Bt.z);
    // pimler
    for (const [p, y0] of [[A, yF + 0.006], [B, s / 2]]) {
      const m = new THREE.Matrix4().compose(V(p.x, y0, p.z), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, 1, 0)), V(1, 1, 1));
      doner([[0, 0], [0.0035, 0], [0.0035, 0.016], [0.0055, 0.0165], [0.0055, 0.019], [0, 0.019]], CINKO, m, 'Yay pimi', 20);
    }
    const ax = B.clone().sub(A); const Ltot = ax.length(); ax.normalize();
    const u = V(0, 1, 0), w = ax.clone().cross(u).normalize();
    const r = 0.0068, wire = 0.0011, hook = 0.012, n = 26;
    class Yay extends THREE.Curve {
      getPoint(t) {
        const L = Ltot - 2 * hook;
        if (t < 0.03) { // kanca başı
          const q = t / 0.03; const ang = q * Math.PI * 1.5;
          return A.clone().add(ax.clone().multiplyScalar(-0.0 + 0.004 * Math.sin(ang) + q * hook * 0.0)).add(w.clone().multiplyScalar(0.004 * Math.cos(ang) - 0.004)).add(ax.clone().multiplyScalar(q * hook));
        }
        if (t > 0.97) {
          const q = (1 - t) / 0.03; const ang = q * Math.PI * 1.5;
          return B.clone().add(w.clone().multiplyScalar(0.004 * Math.cos(ang) - 0.004)).add(ax.clone().multiplyScalar(-q * hook));
        }
        const q = (t - 0.03) / 0.94; const ang = q * n * Math.PI * 2;
        const env = Math.min(1, q * 12, (1 - q) * 12);
        return A.clone().add(ax.clone().multiplyScalar(hook + q * L)).add(w.clone().multiplyScalar(Math.cos(ang) * r * env)).add(u.clone().multiplyScalar(Math.sin(ang) * r * env));
      }
    }
    ekle(new THREE.TubeGeometry(new Yay(), 900, wire, 8, false), YAY, null, 'Dengeleme yayı');
  }

  // ---------- kablo ----------
  {
    const rk = V(0, 0, 0.012).applyMatrix4(rakor); // rakor ucu
    const alongL = (P, a, t, off) => P.clone().add(V(Math.cos(a * D), 0, Math.sin(a * D)).multiplyScalar(t)).add(off);
    const yC = -s / 2 - 0.004;
    const pts = [
      rk,
      rk.clone().add(V(-0.012, 0, 0.018)),
      alongL(V(P1.x, 0, P1.z), a2, L2 * 0.62, V(0, yU - s / 2 - 0.016, -0.012)),
      alongL(V(P1.x, 0, P1.z), a2, L2 * 0.2, V(0, yC, -0.02)),
      V(P1.x + 0.03, yC - 0.004, P1.z - 0.05),
      alongL(P0, a1, L1 * 0.62, V(0.016, yC, 0)),
      alongL(P0, a1, L1 * 0.25, V(0.016, yC, 0)),
      V(P0.x + 0.02, yC - 0.004, P0.z - 0.012),
      V(P0.x - 0.03, yC - 0.008, BH + PL + 0.006),
      V(bx - BW / 2 + 0.01, -0.012, BH + 0.0035),
      V(bx - BW / 2 - 0.02, -0.02, BH - 0.02),
      V(bx - BW / 2 - 0.05, -0.03, 0.004),
      V(bx - BW / 2 - 0.14, 0.04, 0.0035),
      V(-0.42, 0.25, 0.0035),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    ekle(new THREE.TubeGeometry(curve, 400, 0.0028, 10, false), KABLO, null, 'Kablo');
    // kablo kelepçeleri (kollara sarılı çelik şerit)
    for (const [P, a, t, y] of [[P0, a1, L1 * 0.45, 0], [V(P1.x, 0, P1.z), a2, L2 * 0.45, yU]]) {
      const c = alongL(P, a, t, V(0, y, 0));
      kutu(0.008, s + 0.004, s + 0.004, 0.001, CINKO, M([c.x, y, c.z], [0, -a, 0]), 'Kelepçe');
    }
  }
  // ölçü denetimi
  const box = new THREE.Box3();
  api.scene3?.traverse?.(o => { if (o.isMesh && o.name !== 'Masa') box.expandByObject(o); });
  console.error('P0', P0.toArray().map(x => x.toFixed(3)), 'P1', P1.toArray().map(x => x.toFixed(3)), 'P2', P2.toArray().map(x => x.toFixed(3)), 'H0', H0.toArray().map(x => x.toFixed(3)), 'bulb', bulb.toArray().map(x => x.toFixed(3)));
}
