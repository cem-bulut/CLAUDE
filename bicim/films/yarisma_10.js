// Yarışma 10 — "Take-no-akari" (bambu ışığı): Japon zanaatı eklemli masa lambası.
// Çift bambu kollar (boğumlu), kenevir ip bağlamaları, pirinç pimler ve yay, ışığı geçiren washi başlık
// (bambu çember kaburgalı), siyah urushi lake taban (altın maki-e çizgili). Tüm parçalar THREE geometrisi (api.raw).
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Y = V(0, 1, 0);

  // ---- malzemeler ----
  const M = {
    lacquer: { color: '#0c0a09', rough: 0.22, clearcoat: 1, clearcoatRough: 0.04, specular: 0.6 },
    shu: { color: '#5e120c', rough: 0.55, clearcoat: 0.4, clearcoatRough: 0.3 },
    bamboo: { color: '#94591f', rough: 0.38, clearcoat: 0.55, clearcoatRough: 0.18 },
    bambooNode: { color: '#6e4219', rough: 0.4, clearcoat: 0.5, clearcoatRough: 0.2 },
    bambooRib: { color: '#4a2e16', rough: 0.5, specular: 0.3 },
    hemp: { color: '#2b1f16', rough: 0.85, specular: 0.15, surf: { type: 'fabric', scale: 3 } },
    brass: { color: '#c79a4a', metal: 0.75, rough: 0.28, clearcoat: 0.3 },
    gold: { color: '#d6aa52', metal: 0.8, rough: 0.25 },
    washi: { color: '#ecd7ad', rough: 0.9, emissive: '#ff9f45', emissiveStrength: 0.36, sheen: 0.4, sheenColor: '#fff1d8', specular: 0.2 },
    washiIn: { color: '#fff3dc', rough: 0.95, emissive: '#ffc27a', emissiveStrength: 0.9, specular: 0.1 },
    cable: { color: '#1b1714', rough: 0.75, specular: 0.3, surf: { type: 'fabric', scale: 4 } },
    felt: { color: '#3b2a22', rough: 0.95, specular: 0.1 },
    bulb: { color: '#ffe3b0', emissive: '#ffd08a', emissiveStrength: 4, rough: 0.3 },
  };
  let nid = 0;
  const add = (geo, mat, name, o = {}) => {
    geo.computeVertexNormals?.();
    return api.raw(geo, { name: name || `parça ${nid++}`, castShadow: o.cast ?? true, ...mat });
  };
  // y ekseni boyunca kurulmuş geometriyi a→b doğrultusuna hizala
  const alignTo = (geo, a, b) => {
    const d = b.clone().sub(a); const L = d.length();
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()));
    geo.translate(a.x, a.y, a.z);
    return L;
  };
  const cylBetween = (a, b, r, mat, name, seg = 24, r2 = r) => {
    const L = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r2, r, L, seg, 1).translate(0, L / 2, 0);
    alignTo(g, a, b); return add(g, mat, name);
  };
  // yuvarlatılmış uçlu silindir (pim, düğme): lathe profili
  const roundCyl = (a, b, r, fillet, mat, name, seg = 32) => {
    const L = a.distanceTo(b), pts = [];
    pts.push(new THREE.Vector2(0.0001, 0));
    for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - fillet + fillet * Math.sin(t), fillet - fillet * Math.cos(t))); }
    for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - fillet + fillet * Math.cos(t), L - fillet + fillet * Math.sin(t))); }
    pts.push(new THREE.Vector2(0.0001, L));
    const g = new THREE.LatheGeometry(pts, seg); alignTo(g, a, b); return add(g, mat, name);
  };
  // boğumlu bambu çubuk: lathe profili, boğumlarda halka kabarığı ve hafif bel
  const bamboo = (a, b, r, nodes, name) => {
    const L = a.distanceTo(b), pts = [];
    const N = 160;
    pts.push(new THREE.Vector2(0.0001, 0));
    pts.push(new THREE.Vector2(r * 0.9, 0));
    for (let i = 0; i <= N; i++) {
      const s = i / N, y = s * L;
      let rr = r;
      for (const n of nodes) {
        const dy = (y - n * L) / r;
        rr += r * 0.16 * Math.exp(-dy * dy * 6) - r * 0.05 * Math.exp(-((dy + 1.6) ** 2) * 0.6) - r * 0.03 * Math.exp(-((dy - 1.4) ** 2) * 0.6);
      }
      // uçlarda hafif kenar yumuşatma
      const e = Math.min(y, L - y) / (r * 0.35);
      if (e < 1) rr *= 0.9 + 0.1 * Math.sqrt(Math.max(0, e));
      pts.push(new THREE.Vector2(rr, y));
    }
    pts.push(new THREE.Vector2(r * 0.9, L));
    pts.push(new THREE.Vector2(0.0001, L));
    const g = new THREE.LatheGeometry(pts, 20); alignTo(g, a, b);
    // boğum çizgisi (koyu ince halka)
    for (const n of nodes) { const t = new THREE.TorusGeometry(r * 1.13, r * 0.07, 6, 24).rotateX(Math.PI / 2).translate(0, n * L + r * 0.12, 0); alignTo(t, a, b); add(t, M.bambooNode, name + ' boğumu'); }
    return add(g, M.bamboo, name);
  };
  // kenevir ip sargısı: çubuğun çevresinde sık helis
  const lashing = (a, b, r, turns, name, cr = 0.0011) => {
    const d = b.clone().sub(a), L = d.length();
    d.normalize();
    const u = Math.abs(d.z) < 0.9 ? V(0, 0, 1).cross(d).normalize() : V(1, 0, 0).cross(d).normalize();
    const w = d.clone().cross(u);
    const pts = [];
    const n = turns * 16;
    for (let i = 0; i <= n; i++) {
      const t = i / n, ang = t * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(d, t * L).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, cr, 6, false);
    return add(g, M.hemp, name);
  };

  // ================= TABAN: siyah lake, yuvarlak (natsume kutusu gibi) =================
  const R0 = 0.105, H0 = 0.032;
  {
    const pts = [];
    pts.push(new THREE.Vector2(0.0001, 0.002));
    pts.push(new THREE.Vector2(R0 - 0.012, 0.002));
    // alt pah
    for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(R0 - 0.004 + 0.004 * Math.sin(t) - 0.006 * (1 - Math.sin(t)), 0.002 + 0.004 * (1 - Math.cos(t)))); }
    // yan yüz hafif şişkin, üst kenar büyük yuvarlatma
    for (let i = 0; i <= 8; i++) { const s = i / 8; pts.push(new THREE.Vector2(R0 + 0.0012 * Math.sin(s * Math.PI), 0.006 + s * (H0 - 0.016))); }
    for (let i = 1; i <= 10; i++) { const t = (i / 10) * Math.PI / 2; pts.push(new THREE.Vector2(R0 - 0.010 + 0.010 * Math.cos(t), H0 - 0.010 + 0.010 * Math.sin(t))); }
    // üst yüz hafif kubbeli
    for (let i = 1; i <= 8; i++) { const s = i / 8; const r = (R0 - 0.010) * (1 - s); pts.push(new THREE.Vector2(Math.max(r, 0.0001), H0 + 0.0015 * Math.sin(s * Math.PI / 2))); }
    add(new THREE.LatheGeometry(pts, 96).rotateX(Math.PI / 2), M.lacquer, 'Lake taban');
    // altın maki-e çizgisi (üst yüz kenarına yakın) ve kırmızı (shu) iç halka
    add(new THREE.TorusGeometry(R0 - 0.017, 0.0007, 8, 160).translate(0, 0, H0 + 0.0002), M.gold, 'Maki-e çizgisi');
    add(new THREE.TorusGeometry(R0 - 0.0205, 0.00035, 6, 160).translate(0, 0, H0 + 0.0004), M.gold, 'Maki-e ince çizgi');
    // keçe ayak
    add(new THREE.CylinderGeometry(R0 - 0.014, R0 - 0.014, 0.002, 64).rotateX(Math.PI / 2).translate(0, 0, 0.001), M.felt, 'Keçe');
  }

  // ================= GÖBEK ve YANAK PLAKALARI =================
  const P0 = V(0, 0.030, 0.072);          // alt eklem
  const E = V(0, 0.105, 0.425);           // dirsek
  const H = V(0, -0.118, 0.470);          // baş eklemi
  {
    // lake göbek (tornalanmış kısa direk)
    const pts = [new THREE.Vector2(0.0001, 0)];
    const prof = [[0.030, 0], [0.030, 0.004], [0.027, 0.006], [0.024, 0.010], [0.023, 0.016], [0.0235, 0.019], [0.022, 0.021], [0.0001, 0.021]];
    for (const [r, z] of prof) pts.push(new THREE.Vector2(r, z));
    add(new THREE.LatheGeometry(pts, 64).rotateX(Math.PI / 2).translate(0, 0.022, H0 - 0.001), M.lacquer, 'Göbek');
    add(new THREE.TorusGeometry(0.0238, 0.0009, 8, 80).translate(0, 0.022, H0 + 0.0175), M.gold, 'Göbek halkası');
    // iki yanak plakası (lake ahşap, yuvarlak tepeli, pahlı)
    const sh = new THREE.Shape();
    const w = 0.017, hgt = P0.z - (H0 + 0.019);
    sh.moveTo(-w, 0); sh.lineTo(w, 0); sh.lineTo(w * 0.85, hgt);
    sh.absarc(0, hgt, w * 0.85, 0, Math.PI, false); sh.lineTo(-w, 0);
    for (const sx of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 3, curveSegments: 24 });
      g.translate(0, 0, -0.002);
      g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); // şekil x→y, y→z, kalınlık→x
      g.translate(sx * 0.0215, 0, 0);
      g.translate(0, P0.y, H0 + 0.019);
      add(g, M.lacquer, 'Yanak plakası');
    }
  }
  // ---- kol yönleri ----
  const dirL = E.clone().sub(P0).normalize();
  const dirU = H.clone().sub(E).normalize();
  const xL = 0.0155, xU = 0.0085, rB = 0.0062;
  // alt kol: çift bambu (alt eklemin biraz altından başlar)
  for (const sx of [-1, 1]) {
    const a = P0.clone().addScaledVector(dirL, -0.012).setX(sx * xL);
    const b = E.clone().addScaledVector(dirL, 0.014).setX(sx * xL);
    bamboo(a, b, rB, [0.27, 0.56, 0.83], 'Alt kol bambu');
    lashing(a.clone().addScaledVector(dirL, 0.026), a.clone().addScaledVector(dirL, 0.040), rB + 0.0009, 9, 'Alt bağlama');
    lashing(b.clone().addScaledVector(dirL, -0.040), b.clone().addScaledVector(dirL, -0.026), rB + 0.0009, 9, 'Üst bağlama');
  }
  // üst kol: çift bambu, dirsek arkasına uzanır (karşı ağırlık)
  const back = E.clone().addScaledVector(dirU, -0.065);
  for (const sx of [-1, 1]) {
    const a = back.clone().setX(sx * xU);
    const b = H.clone().addScaledVector(dirU, 0.012).setX(sx * xU);
    bamboo(a, b, rB * 0.9, [0.18, 0.55, 0.86], 'Üst kol bambu');
    lashing(E.clone().addScaledVector(dirU, 0.022).setX(sx * xU), E.clone().addScaledVector(dirU, 0.034).setX(sx * xU), rB * 0.9 + 0.0009, 8, 'Dirsek bağlama');
    lashing(H.clone().addScaledVector(dirU, -0.034).setX(sx * xU), H.clone().addScaledVector(dirU, -0.022).setX(sx * xU), rB * 0.9 + 0.0009, 8, 'Baş bağlama');
  }
  // karşı ağırlık: lake silindir iki çubuk arasında
  {
    const c = back.clone().addScaledVector(dirU, 0.012);
    roundCyl(c.clone().setX(-0.019), c.clone().setX(0.019), 0.011, 0.003, M.lacquer, 'Karşı ağırlık');
    add(new THREE.TorusGeometry(0.0111, 0.0006, 6, 48).rotateY(Math.PI / 2).translate(0.0125, c.y, c.z), M.gold, 'Ağırlık çizgisi');
    add(new THREE.TorusGeometry(0.0111, 0.0006, 6, 48).rotateY(Math.PI / 2).translate(-0.0125, c.y, c.z), M.gold, 'Ağırlık çizgisi');
  }
  // ara takozlar (bambu dübel) çubuk çiftleri arasında
  for (const t of [0.5]) {
    const c = P0.clone().lerp(E, t);
    cylBetween(c.clone().setX(-xL), c.clone().setX(xL), 0.0032, M.bambooNode, 'Alt dübel', 16);
  }
  {
    const c = E.clone().lerp(H, 0.5);
    cylBetween(c.clone().setX(-xU), c.clone().setX(xU), 0.0030, M.bambooNode, 'Üst dübel', 16);
  }
  // ---- eklem pimleri: pirinç mil + lake kelebek düğmeler ----
  const joint = (c, half, knobR, name) => {
    roundCyl(c.clone().setX(-half), c.clone().setX(half), 0.0026, 0.0008, M.brass, name + ' pimi', 20);
    for (const sx of [-1, 1]) {
      // pirinç pul
      roundCyl(c.clone().setX(sx * (half - 0.0035)), c.clone().setX(sx * (half - 0.0015)), knobR * 0.62, 0.0006, M.brass, name + ' pulu');
      // lake düğme
      roundCyl(c.clone().setX(sx * (half - 0.0016)), c.clone().setX(sx * (half + 0.0045)), knobR, 0.0025, M.lacquer, name + ' düğmesi');
    }
  };
  joint(P0, 0.0275, 0.0095, 'Alt eklem');
  joint(E, 0.0215, 0.0105, 'Dirsek');
  // ---- yay (pirinç çekme yayı) göbek ile alt kol arasında ----
  {
    const A = V(0, 0.017, H0 + 0.024), B = P0.clone().lerp(E, 0.5).addScaledVector(V(0, 1, 0), -0.0);
    cylBetween(A.clone().setX(-0.021), A.clone().setX(0.021), 0.0018, M.brass, 'Yay mili', 12);
    const d = B.clone().sub(A); const L = d.length(); d.normalize();
    const u = V(1, 0, 0), w = d.clone().cross(u);
    const a0 = A.clone().addScaledVector(d, 0.016), a1 = B.clone().addScaledVector(d, -0.012);
    const LL = a0.distanceTo(a1), turns = 40, rs = 0.0042, pts = [];
    for (let i = 0; i <= turns * 14; i++) { const t = i / (turns * 14), ang = t * turns * Math.PI * 2; pts.push(a0.clone().addScaledVector(d, t * LL).addScaledVector(u, Math.cos(ang) * rs).addScaledVector(w, Math.sin(ang) * rs)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 28, 0.0007, 6, false), M.brass, 'Yay');
    // kancalar
    cylBetween(A, a0, 0.0008, M.brass, 'Yay kancası', 8);
    cylBetween(a1, B, 0.0008, M.brass, 'Yay kancası', 8);
  }

  // ================= BAŞ: washi başlık =================
  const dShade = V(0, -0.30, -1).normalize();      // başlık ekseni (açıklık yönü)
  const capTop = H.clone().addScaledVector(dShade, 0.008);
  // baş çatalı: pim
  joint(H, 0.0145, 0.0080, 'Baş eklemi');
  // başlık yerel çerçevesi (lathe y ekseni → -dShade yukarı)
  const shadeGeo = (g) => { g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dShade.clone().negate())); g.translate(capTop.x, capTop.y, capTop.z); return g; };
  // kasa (Japon hasır şapkası / wagasa) biçimi: sığ, hafif kubbeli koni; içten ışıyan washi, dışta ışınsal bambu kaburgalar
  const Rb = 0.090, Rt = 0.017, DEP = 0.062;
  const prof = s => Rt + (Rb - Rt) * s;
  const shadeY = s => -0.016 - DEP * (0.55 * s + 0.45 * (1 - (1 - s) ** 2)) - 0.004 * s ** 6; // kubbeli, ağızda hafif kıvrık
  {
    // lake kapak (tepe topuzu) — kasa tepesi gibi
    const cp = [[0.0001, 0.006], [0.004, 0.0062], [0.0075, 0.0045], [0.010, 0.001], [0.012, -0.004], [0.0155, -0.010], [0.0195, -0.0165], [0.0195, -0.019], [0.0001, -0.019]];
    add(shadeGeo(new THREE.LatheGeometry(cp.map(([r, y]) => new THREE.Vector2(r, y)), 48)), M.lacquer, 'Başlık kapağı');
    add(shadeGeo(new THREE.TorusGeometry(0.0158, 0.0007, 6, 60).rotateX(Math.PI / 2).translate(0, -0.0105, 0)), M.gold, 'Kapak çizgisi');
    // çatal kulakları: kapaktan pime iki bambu şerit
    for (const sx of [-1, 1]) cylBetween(H.clone().setX(sx * 0.0125), capTop.clone().addScaledVector(dShade, 0.006).setX(sx * 0.0125), 0.0022, M.bambooNode, 'Çatal', 12);
    // washi kabuk: dış ve iç yüzey ayrı (iç yüzey daha parlak ışır)
    // dış yüzey 4 kuşak: ampule yakın tepe daha parlak, ağza doğru söner (kâğıttan geçen ışığın düşüşü);
    // kuşak sınırları iplik halkalarıyla örtülür
    const bands = [0, 0.25, 0.5, 0.75, 1], glow = [0.62, 0.46, 0.36, 0.29];
    for (let k = 0; k < 4; k++) {
      const outer = [], n = 14;
      for (let i = 0; i <= n; i++) { const t = bands[k] + (bands[k + 1] - bands[k]) * i / n; outer.push(new THREE.Vector2(prof(t), shadeY(t))); }
      add(shadeGeo(new THREE.LatheGeometry(outer, 96)), { ...M.washi, emissiveStrength: glow[k] }, 'Washi başlık (dış ' + (k + 1) + ')', { cast: false });
    }
    const N = 48, inner = [];
    for (let i = N; i >= 0; i--) { const t = i / N; inner.push(new THREE.Vector2(prof(t) - 0.0006, shadeY(t) - 0.0011)); }
    add(shadeGeo(new THREE.LatheGeometry(inner, 96)), M.washiIn, 'Washi başlık (iç)', { cast: false });
    // ışınsal bambu kaburgalar (dışta, kâğıdın üstünde koyu çizgiler)
    const NR = 28;
    for (let k = 0; k < NR; k++) {
      const ang = (k / NR) * Math.PI * 2, pts = [];
      for (let i = 0; i <= 20; i++) { const t = 0.02 + 0.97 * i / 20; const r = prof(t) + 0.0007; pts.push(V(Math.cos(ang) * r, shadeY(t) + 0.0006, Math.sin(ang) * r)); }
      add(shadeGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.00075, 5, false)), M.bambooRib, 'Kaburga', { cast: false });
    }
    // eşmerkezli ince iplik halkaları (wagasa dikişi)
    for (const t of [0.25, 0.5, 0.75]) {
      add(shadeGeo(new THREE.TorusGeometry(prof(t) + 0.0005, 0.00045, 5, 120).rotateX(Math.PI / 2).translate(0, shadeY(t) + 0.0006, 0)), M.hemp, 'İplik halkası', { cast: false });
    }
    // ağız çemberi: bambu halka
    add(shadeGeo(new THREE.TorusGeometry(prof(1) - 0.0002, 0.0026, 10, 140).rotateX(Math.PI / 2).translate(0, shadeY(1) - 0.0005, 0)), M.bamboo, 'Ağız çemberi');
    // ampul (sıcak, buzlu) ve duy
    add(shadeGeo(new THREE.CylinderGeometry(0.0085, 0.0095, 0.016, 24).translate(0, -0.026, 0)), M.brass, 'Duy');
    add(shadeGeo(new THREE.SphereGeometry(0.0155, 32, 20).scale(1, 1.1, 1).translate(0, -0.046, 0)), M.bulb, 'Ampul', { cast: false });
    // çekme ipi: kenevir ip + shu (kırmızı lake) boncuk, ağız çemberinden sarkar
    const rimP = V(-Math.cos(0.9) * prof(1), shadeY(1) - 0.002, Math.sin(0.9) * prof(1)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dShade.clone().negate())).add(capTop);
    const bead = rimP.clone().add(V(0, 0, -0.07));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([rimP, rimP.clone().add(V(0.001, 0, -0.03)), bead.clone().add(V(0, 0, 0.008))]), 30, 0.0007, 5, false), M.hemp, 'Çekme ipi');
    add(new THREE.SphereGeometry(0.0065, 24, 16).scale(1, 1, 1.25).translate(bead.x, bead.y, bead.z), M.shu, 'Shu boncuk');
    add(new THREE.CylinderGeometry(0.0012, 0.0016, 0.006, 12).rotateX(Math.PI / 2).translate(bead.x, bead.y, bead.z - 0.010), M.hemp, 'Püskül');
  }
  // ışıklar: başlığın içinden masaya spot + kâğıdı aydınlatan küçük nokta
  const bulbC = capTop.clone().addScaledVector(dShade, 0.046);
  const LL = api.light('spot', { name: 'Lamba ışığı', power: 30, color: '#ffc27a', p: bulbC.toArray(), target: bulbC.clone().addScaledVector(dShade, 1).toArray(), angle: 108, blend: 0.65, shadow: true, radius: 0.02 });
  // GEÇİCİ ÇÖZÜM: three.js SpotLight kurucusu konumu Object3D.DEFAULT_UP'a (Biçim'de (0,0,1)) koyar; ışık 1 m geride kalır.
  // Ayrıca spot gölge kamerasının yakın düzlemi 0,5 m: masaya 0,4 m'den bakan lambada gölge kırpılır.
  api.onFrame(() => {
    const l = LL.userData.light; if (!l) return;
    if (l.position.lengthSq() > 0) { l.position.set(0, 0, 0); l.updateMatrixWorld(true); }
    if (l.shadow.camera.near !== 0.03) { l.shadow.camera.near = 0.03; l.shadow.camera.far = 3; l.shadow.camera.updateProjectionMatrix(); l.shadow.bias = -0.0002; l.shadow.normalBias = 0.004; }
  });
  api.light('point', { name: 'Lamba parıltısı', power: 0.35, color: '#ffbe78', p: bulbC.clone().addScaledVector(dShade, 0.03).toArray() });

  // ================= KABLO: kumaş kaplı siyah, kol boyunca, tabandan arkaya =================
  {
    const off = (p, dx, dz) => p.clone().add(V(dx, 0, dz));
    const pts = [
      capTop.clone().addScaledVector(dShade, -0.004).add(V(0, 0.004, 0.004)),
      off(H, 0, 0.018).addScaledVector(dirU, 0.012),
      off(H.clone().lerp(E, 0.4), 0, 0.006),
      off(H.clone().lerp(E, 0.8), 0, 0.008),
      off(E, 0, 0.022),
      off(E, 0, 0.005).addScaledVector(dirL, -0.03).add(V(0, 0.02, 0)),
      off(E.clone().lerp(P0, 0.45), 0, 0).add(V(0, 0.022, 0)),
      off(E.clone().lerp(P0, 0.85), 0, 0).add(V(0, 0.020, 0)),
      V(0, 0.060, H0 + 0.022),
      V(0, 0.085, H0 + 0.006),
      V(0, R0 + 0.008, 0.008),
      V(-0.02, R0 + 0.05, 0.0028),
      V(-0.10, 0.27, 0.0028),
      V(-0.22, 0.40, 0.0028),
    ];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 400, 0.0026, 10, false), M.cable, 'Kumaş kablo');
    // kablo bağları (kol üstünde ip halkaları)
    for (const t of [0.35, 0.72]) {
      const c = H.clone().lerp(E, t);
      add(new THREE.TorusGeometry(0.0045, 0.0009, 6, 24).rotateY(Math.PI / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), dirU)).translate(c.x, c.y, c.z + 0.006), M.hemp, 'Kablo bağı');
    }
    // tabandaki kablo çıkışı: lake burç
    cylBetween(V(0, R0 - 0.004, 0.009), V(0, R0 + 0.010, 0.0085), 0.0045, M.lacquer, 'Kablo burcu', 20);
  }
}
