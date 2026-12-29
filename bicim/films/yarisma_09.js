// Yarışma 09 — "Pıtırcık": çocuk odası için tombul, oyuncak gibi eklemli masa lambası.
// Yuvarlak çakıl taban, kalın kapsül kollar, iri düğme eklemler, yaylar, kubbe başlık; parlak plastik.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const UP = V(0, 1, 0);

  // ---- malzemeler (parlak oyuncak plastiği) ----
  const plastic = (color, o = {}) => ({ color, metal: 0, rough: 0.32, clearcoat: 0.8, clearcoatRough: 0.07, specular: 0.7, ...o });
  const M = {
    base: plastic('#1aa596'),          // nane/turkuaz
    arm: plastic('#ffa60f'),           // tereyağı sarısı
    knob: plastic('#f5583f'),          // mercan
    shade: plastic('#f5583f'),
    cream: plastic('#fff1dc', { rough: 0.35, clearcoat: 0.5 }),
    inner: { color: '#fff6e6', rough: 0.55, emissive: '#ffd9a0', emissiveStrength: 0.2 },
    spring: { color: '#f4f6f8', metal: 0.5, rough: 0.22, clearcoat: 0.6 },
    rubber: { color: '#3a3f47', rough: 0.75, specular: 0.3 },
    cable: plastic('#fff1dc', { rough: 0.4, clearcoat: 0.4 }),
    bulb: { castShadow: false, color: '#fff3d6', emissive: '#ffcf86', emissiveStrength: 1.5, rough: 0.2 },
    screw: { color: '#dfe3e8', metal: 0.55, rough: 0.25, clearcoat: 0.5 },
  };

  let nid = 0;
  const add = (geo, mat, name) => {
    geo.computeVertexNormals();
    return api.raw(geo, { name: name || `Pıtırcık ${nid++}`, castShadow: true, ...mat });
  };
  // y ekseni boyunca kurulmuş geometriyi a→b doğrultusuna çevirip a'ya taşır
  const orient = (geo, dir, at) => {
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
    geo.translate(at.x, at.y, at.z);
    return geo;
  };
  // iki nokta arası kapsül (yuvarlak uçlu kalın kol)
  const capsule = (a, b, r, mat, name) => {
    const d = b.clone().sub(a), L = d.length();
    const g = new THREE.CapsuleGeometry(r, L, 12, 40);
    g.translate(0, L / 2, 0);
    return add(orient(g, d, a), mat, name);
  };
  // yuvarlatılmış silindir (lathe): eksen dir, merkez c, yarıçap r, uzunluk L, kenar yuvarlaması e
  const roundCyl = (c, dir, r, L, e, mat, name, seg = 48) => {
    const pts = [];
    const h = L / 2, n = 8;
    pts.push(new THREE.Vector2(0, -h));
    for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(r - e + e * Math.cos(t), -h + e + e * Math.sin(t))); }
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(r - e + e * Math.cos(t), h - e + e * Math.sin(t))); }
    pts.push(new THREE.Vector2(0, h));
    const g = new THREE.LatheGeometry(pts, seg);
    return add(orient(g, dir, c), mat, name);
  };
  const tube = (points, r, mat, name, seg = 200, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
    return add(new THREE.TubeGeometry(curve, seg, r, 14, closed), mat, name);
  };

  // ---- taban: çakıl biçimli yuvarlak gövde ----
  const RB = 0.118, HB = 0.05;
  {
    const pts = [];
    pts.push(new THREE.Vector2(0, 0.004));
    // alt kenar (hafif içe çekik), şişkin yan, yumuşak omuz, hafif kubbeli üst
    const prof = (t) => { // t: 0..1 alt→üst
      const z = 0.004 + t * (HB - 0.004);
      const r = RB * Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * t)), 0.42) * (1 - 0.06 * t);
      return new THREE.Vector2(r, z);
    };
    for (let i = 0; i <= 40; i++) pts.push(prof(i / 40));
    pts.push(new THREE.Vector2(0, HB + 0.004));
    const g = new THREE.LatheGeometry(pts, 96).rotateX(Math.PI / 2);
    add(g, M.base, 'Taban');
    // kauçuk ayak halkası
    const ring = new THREE.TorusGeometry(RB * 0.78, 0.006, 12, 96);
    ring.translate(0, 0, 0.005);
    add(ring, M.rubber, 'Taban kauçuğu');
    // krem kuşak (yanda ince şerit)
    const belt = new THREE.TorusGeometry(RB * 0.995, 0.0045, 12, 120);
    belt.translate(0, 0, HB * 0.42);
    add(belt, M.cream, 'Taban kuşağı');
  }
  // açma/kapama düğmesi: iri mercan kubbe (ön tarafta)
  {
    const c = V(0.0, -0.068, HB + 0.0);
    roundCyl(c.clone().add(V(0, 0, 0.004)), V(0, 0, 1), 0.022, 0.012, 0.004, M.cream, 'Düğme yuvası');
    const g = new THREE.SphereGeometry(0.018, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, 1, 0.75).translate(c.x, c.y, c.z + 0.01);
    add(g, M.knob, 'Düğme');
  }

  // ---- döner tabla ve çatal ----
  const P0 = V(0, 0.02, 0.098);           // alt eklem
  const P1 = V(0, 0.105, 0.335);          // dirsek
  const P2 = V(0, -0.135, 0.43);          // baş eklemi
  roundCyl(V(0, 0.02, HB + 0.006), V(0, 0, 1), 0.05, 0.014, 0.006, M.knob, 'Döner tabla');
  // çatal: iki tombul yanak
  for (const sx of [-1, 1]) {
    const g = new THREE.CapsuleGeometry(0.014, 0.035, 10, 28);
    g.scale(0.75, 1, 1.25);
    orient(g, V(0, 0, 1), V(sx * 0.031, 0.02, HB + 0.012));
    add(g, M.base, 'Çatal yanağı');
  }

  // ---- kollar ----
  const RA = 0.023;
  capsule(P0, P1, RA, M.arm, 'Alt kol');
  capsule(P1, P2, RA * 0.92, M.arm, 'Üst kol');

  // eklem düğmeleri: x ekseninde iri yuvarlak topuz + vida başı
  const joint = (c, r, w, name) => {
    roundCyl(c, V(1, 0, 0), r * 0.7, w * 0.94, 0.004, M.cream, name + ' göbeği');
    for (const sx of [-1, 1]) {
      const kc = c.clone().add(V(sx * (w / 2), 0, 0));
      roundCyl(kc, V(1, 0, 0), r, 0.022, 0.009, M.knob, name + ' topuzu');
      // vida başı ve yıldız yarığı
      const sc = kc.clone().add(V(sx * 0.0115, 0, 0));
      const g = new THREE.SphereGeometry(r * 0.35, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1, 0.45, 1); // y'de basık kubbe
      orient(g, V(sx, 0, 0), sc);
      add(g, M.screw, name + ' vidası');
      for (const a of [0, 90]) {
        const s = new THREE.BoxGeometry(0.0016, r * 0.5, 0.0016);
        s.rotateX(a * Math.PI / 180);
        s.translate(sc.x + sx * r * 0.35 * 0.45, sc.y, sc.z);
        add(s, M.rubber, name + ' yarığı');
      }
    }
  };
  joint(P0, 0.026, 0.06, 'Alt eklem');
  joint(P1, 0.027, 0.05, 'Dirsek');
  joint(P2, 0.024, 0.048, 'Baş eklemi');

  // ---- yaylar: iki yanda helis (alt kol boyunca) ----
  const spring = (a, b, off, coilR, wire, turns, name) => {
    const d = b.clone().sub(a); const L = d.length(); const dir = d.clone().normalize();
    const side = V(1, 0, 0); const nrm = new THREE.Vector3().crossVectors(dir, side).normalize();
    const pts = [];
    const n = turns * 24;
    const lead = 0.12; // uçlarda düz kanca bölümü
    for (let i = 0; i <= n; i++) {
      const t = i / n, ang = t * turns * Math.PI * 2;
      const s = lead + t * (1 - 2 * lead);
      pts.push(a.clone().add(dir.clone().multiplyScalar(s * L)).add(side.clone().multiplyScalar(off + coilR * Math.cos(ang))).add(nrm.clone().multiplyScalar(coilR * Math.sin(ang))));
    }
    tube(pts, wire, M.spring, name, n * 3);
    // kancalar: uçlardan kola bağlanan kısa çubuklar
    for (const [p, s] of [[a, lead * 0.35], [b, 1 - lead * 0.35]]) {
      const q = a.clone().add(dir.clone().multiplyScalar(s * L)).add(side.clone().multiplyScalar(off));
      const r = a.clone().add(dir.clone().multiplyScalar((s < 0.5 ? lead : 1 - lead) * L)).add(side.clone().multiplyScalar(off + coilR));
      capsule(q, r, wire, M.spring, name + ' kancası');
      // kola tutturan küçük perçin
      const rv = new THREE.SphereGeometry(0.0055, 20, 12);
      rv.translate(q.x, q.y, q.z);
      add(rv, M.cream, name + ' perçini');
      capsule(q, q.clone().add(side.clone().multiplyScalar(-off + RA * 0.6)), 0.0035, M.spring, name + ' pimi');
    }
  };
  {
    const a = P0.clone().lerp(P1, 0.2), b = P0.clone().lerp(P1, 0.78);
    spring(a, b, 0.036, 0.0105, 0.0032, 8, 'Alt yay +x');
    spring(a, b, -0.036, 0.0105, 0.0032, 8, 'Alt yay -x');
    const c = P1.clone().lerp(P2, 0.22), e = P1.clone().lerp(P2, 0.72);
    spring(c, e, 0.034, 0.009, 0.0028, 7, 'Üst yay +x');
  }

  // ---- başlık: tombul kubbe ----
  const SD = V(0, -0.5, -1).normalize();          // başlığın baktığı yön
  const Rm = 0.088, depth = 0.115, wall = 0.007;
  const top = P2.clone().add(SD.clone().multiplyScalar(0.022)); // başlık tepe noktası (eklemin hemen altı)
  {
    // dış profil: yuvarlak tepe → hafif genişleyen etek; y ekseni tepe(0)→ağız(-depth)
    const outer = [], inner = [];
    const N = 36;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = Rm * Math.pow(Math.sin(t * Math.PI / 2), 0.55) * (0.92 + 0.08 * t);
      outer.push(new THREE.Vector2(Math.max(r, 1e-4), -t * depth));
    }
    // yuvarlak ağız dudağı: dıştan içe yarım daire
    const lipR = wall / 2 + 0.003;
    const lc = new THREE.Vector2(Rm - wall / 2 + 0.002, -depth);
    const lip = [];
    for (let i = 1; i < 12; i++) { const a = -(i / 12) * Math.PI; lip.push(new THREE.Vector2(lc.x + lipR * Math.cos(a), lc.y + lipR * Math.sin(a) * 0.9)); }
    for (let i = N; i >= 0; i--) {
      const t = i / N;
      const r = (Rm - wall) * Math.pow(Math.sin(t * Math.PI / 2), 0.55) * (0.92 + 0.08 * t);
      inner.push(new THREE.Vector2(Math.max(r, 1e-4), -t * (depth - wall) - wall));
    }
    const gOut = new THREE.LatheGeometry(outer.reverse(), 96);
    orient(gOut, SD.clone().negate(), top);
    add(gOut, { ...M.shade, castShadow: false }, 'Başlık');
    const gLip = new THREE.LatheGeometry(lip, 96);
    orient(gLip, SD.clone().negate(), top);
    add(gLip, { ...M.cream, castShadow: false }, 'Başlık dudağı');
    const gIn = new THREE.LatheGeometry(inner.reverse(), 96);
    orient(gIn, SD.clone().negate(), top);
    add(gIn, { ...M.inner, castShadow: false }, 'Başlık içi');
    // tepe şapkası: başlığı ekleme bağlayan krem göbek
    roundCyl(top.clone().add(SD.clone().multiplyScalar(0.004)), SD, 0.024, 0.016, 0.006, M.cream, 'Başlık göbeği');
    // havalandırma halkası (dekoratif üç küçük delik izi: koyu yuvarlak)
    const perp1 = new THREE.Vector3().crossVectors(SD, V(1, 0, 0)).normalize();
    const perp2 = new THREE.Vector3().crossVectors(SD, perp1).normalize();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const t = 0.33, rr = Rm * Math.pow(Math.sin(t * Math.PI / 2), 0.55) * (0.92 + 0.08 * t) + 0.0005;
      const p = top.clone().add(SD.clone().multiplyScalar(t * depth)).add(perp1.clone().multiplyScalar(rr * Math.cos(a))).add(perp2.clone().multiplyScalar(rr * Math.sin(a)));
      const g = new THREE.SphereGeometry(0.0055, 16, 10);
      g.scale(1, 1, 1);
      g.translate(p.x, p.y, p.z);
      add(g, { ...M.cream, castShadow: false }, 'Başlık benekleri');
    }
  }
  // ampul: başlık içinde, ağıza yakın
  const bulbC = top.clone().add(SD.clone().multiplyScalar(0.068));
  {
    roundCyl(top.clone().add(SD.clone().multiplyScalar(0.03)), SD, 0.016, 0.026, 0.004, { ...M.cream, castShadow: false }, 'Duy');
    const g = new THREE.SphereGeometry(0.03, 40, 24);
    g.scale(1, 1.12, 1);
    orient(g, SD, bulbC);
    add(g, M.bulb, 'Ampul');
  }
  // ışık: masaya düşen sıcak huzme + başlık içi parıltı
  const mouth = top.clone().add(SD.clone().multiplyScalar(depth));
  const LD = V(0, -0.18, -1).normalize();
  const lampL = api.light('spot', { name: 'Lamba ışığı', power: 110, color: '#ffc584', p: mouth.clone().add(SD.clone().multiplyScalar(0.006)).toArray(), rot: [Math.asin(LD.y) * 180 / Math.PI, 0, 0], angle: 72, blend: 0.6, shadow: true, radius: 0.03 });
  // Biçim'de THREE.SpotLight kurucusu ışığı nesnesinin 1 m arkasına (yerel +Z = DEFAULT_UP) koyuyor: sıfırla.
  lampL.userData.light.position.set(0, 0, 0);

  // ---- kablo: başlıktan kollar boyunca sarmal, tabandan arkaya ----
  {
    // kollar boyunca gevşek kıvrımlı kablo (kolun -x yanında, klipslerle)
    const off = V(-0.028, 0, 0);
    const pts = [
      top.clone().add(V(-0.02, 0.012, 0.0)),
      P2.clone().add(V(-0.03, 0.02, -0.02)),
      P2.clone().lerp(P1, 0.5).add(off).add(V(0, 0, -0.012)),
      P1.clone().add(V(-0.034, 0.025, -0.02)),
      P1.clone().lerp(P0, 0.5).add(off).add(V(0, 0.016, 0)),
      P0.clone().add(V(-0.034, 0.03, 0.0)),
      V(-0.03, 0.058, HB + 0.016),
      V(-0.028, 0.064, HB - 0.004),
    ];
    // kablonun tabana girdiği lastik halka
    roundCyl(V(-0.028, 0.064, HB + 0.0), V(0, 0, 1), 0.008, 0.008, 0.003, M.knob, 'Kablo halkası');
    tube(pts, 0.0035, M.cable, 'Kablo (kol)', 260);
    // klipsler
    for (const t of [0.5]) {
      for (const [a, b] of [[P1, P2], [P0, P1]]) {
        const c = a.clone().lerp(b, t);
        const d = b.clone().sub(a).normalize();
        const g = new THREE.TorusGeometry(0.024, 0.004, 10, 40);
        orient(g.rotateX(Math.PI / 2), d, c);
        add(g, M.base, 'Kablo klipsi');
      }
    }
    // tabandan çıkış: masada kıvrılan kablo
    const floor = 0.0045;
    const pts2 = [
      V(0.03, 0.108, 0.02),
      V(0.04, 0.128, floor + 0.002),
      V(0.08, 0.16, floor),
      V(0.16, 0.18, floor),
      V(0.24, 0.24, floor),
      V(0.27, 0.34, floor),
      V(0.22, 0.46, floor),
    ];
    tube(pts2, 0.0035, M.cable, 'Kablo (masa)', 200);
    // kablo çıkış lastiği
    roundCyl(V(0.03, 0.106, 0.021), V(0.03, 0.3, -0.25), 0.0065, 0.016, 0.003, M.knob, 'Kablo rakoru');
  }
}
