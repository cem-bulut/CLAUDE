// Yarışma 11 — "HALE": bilim kurgu masa lambası. Parlak beyaz kompozit gövde, ışıyan halka başlık,
// gizli (kapaklı) eklemler, ince derz çizgileri, kol içinde gizli amortisör, örgülü beyaz kablo.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri
export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const D2R = Math.PI / 180;

  // ---------- malzemeler ----------
  const WHITE = { color: '#c9c7c0', rough: 0.28, clearcoat: 0.65, clearcoatRough: 0.12, specular: 0.6 };
  const WHITE2 = { color: '#dcdcd6', rough: 0.45, metal: 0.05, clearcoat: 0.3, clearcoatRough: 0.3 };   // kapak inlayı
  const SEAM = { color: '#16181c', rough: 0.6, specular: 0.2 };
  const SATIN = { color: '#b9bdc2', metal: 0.55, rough: 0.28, clearcoat: 0.4 };
  const RUBBER = { color: '#1c1d20', rough: 0.85, specular: 0.2 };
  const GLOW = { color: '#fff4e2', emissive: '#ffcf96', emissiveStrength: 3.2, rough: 0.6, specular: 0.1 };
  const GLOW_SOFT = { color: '#fff4e2', emissive: '#ffcf96', emissiveStrength: 1.1, rough: 0.6, specular: 0.1 };
  const GLOW_RING = { color: '#fff4e2', emissive: '#ffcf96', emissiveStrength: 1.8, rough: 0.6, specular: 0.1 };
  const GLOW_LINE = { color: '#fff4e2', emissive: '#ffcf96', emissiveStrength: 0.55, rough: 0.6, specular: 0.1 };
  const ICE = { color: '#e8f6ff', emissive: '#9fd8ff', emissiveStrength: 1.4, rough: 0.5, specular: 0.1 };

  let nid = 0;
  const add = (geo, mat, name, o = {}) => api.raw(geo, { name: name || `Hale ${nid++}`, castShadow: true, ...mat, ...o });

  // geo yerel (X, Y, Z) tabanında kurulur → dünya tabanı (X, Y, Z) + konum
  const place = (geo, org, X, Y, Z) => {
    const m = new THREE.Matrix4().makeBasis(X.clone().normalize(), Y.clone().normalize(), Z.clone().normalize());
    m.setPosition(org);
    geo.applyMatrix4(m);
    return geo;
  };
  // Y eksenini verilen yöne çeviren dik taban (X ipucu ile)
  const frameY = (Y, Xhint) => {
    Y = Y.clone().normalize();
    let X = Xhint.clone().sub(Y.clone().multiplyScalar(Xhint.dot(Y))).normalize();
    const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
    return [X, Y, Z];
  };
  const arc = (pts, cx, cy, r, a0, a1, n = 8) => {
    for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D2R; pts.push(new THREE.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  };
  // yuvarlatılmış silindir profili (Y ekseni boyunca ortalı)
  const roundCyl = (r, h, e, seg = 72) => {
    const p = [], y0 = -h / 2, y1 = h / 2;
    p.push(new THREE.Vector2(0, y0));
    arc(p, r - e, y0 + e, e, -90, 0);
    arc(p, r - e, y1 - e, e, 0, 90);
    p.push(new THREE.Vector2(0, y1));
    return new THREE.LatheGeometry(p, seg);
  };
  // yuvarlatılmış dikdörtgen kesitli halka (Y ekseni etrafında)
  const roundRing = (r0, r1, y0, y1, e, seg = 128) => {
    const p = [];
    arc(p, r1 - e, y0 + e, e, -90, 0);
    arc(p, r1 - e, y1 - e, e, 0, 90);
    arc(p, r0 + e, y1 - e, e, 90, 180);
    arc(p, r0 + e, y0 + e, e, 180, 270);
    p.push(p[0].clone());
    return new THREE.LatheGeometry(p, seg);
  };
  // incelen kapsül kol (Y: 0..L), uçlar yarım küre
  const capsule = (L, ra, rb, seg = 48) => {
    const p = [], n = 12;
    for (let i = 0; i <= n; i++) { const a = -90 + 90 * i / n; p.push(new THREE.Vector2(ra * Math.cos(a * D2R), ra + ra * Math.sin(a * D2R))); }
    for (let i = 1; i < 10; i++) { const t = i / 10, r = ra + (rb - ra) * t; p.push(new THREE.Vector2(r * (1 + 0.04 * Math.sin(Math.PI * t)), ra + (L - ra - rb) * t)); }
    for (let i = 0; i <= n; i++) { const a = 90 * i / n; p.push(new THREE.Vector2(rb * Math.cos(a * D2R), L - rb + rb * Math.sin(a * D2R))); }
    p[0].x = 0; p[p.length - 1].x = 0;
    return new THREE.LatheGeometry(p, seg);
  };
  // gizli eklem: iki yarım göbek + aradaki koyu derz + kapak inlayları; eksen ax
  const hub = (c, ax, r, w, name, glow = false) => {
    const [X, Y, Z] = frameY(ax, Math.abs(ax.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1));
    const gap = 0.0012, hw = (w - gap) / 2;
    for (const s of [-1, 1]) {
      const g = roundCyl(r, hw, Math.min(0.004, hw * 0.45));
      g.translate(0, s * (gap / 2 + hw / 2), 0);
      add(place(g, c, X, Y, Z), WHITE, `${name} göbek ${s > 0 ? 'R' : 'L'}`);
      // kapak: hafif gömük, saten ince disk + derz halkası
      const cap = new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.0008, 48);
      cap.translate(0, s * (w / 2 - 0.0001), 0);
      add(place(cap, c, X, Y, Z), WHITE2, `${name} kapak`);
      const ring = new THREE.TorusGeometry(r * 0.6, glow ? 0.0009 : 0.0006, 8, 64); ring.rotateX(Math.PI / 2);
      ring.translate(0, s * (w / 2 + 0.0001), 0);
      add(place(ring, c, X, Y, Z), glow ? GLOW_RING : SEAM, `${name} kapak ${glow ? 'ışık halkası' : 'derz'}`, { castShadow: false });
    }
    const core = new THREE.CylinderGeometry(r * 0.93, r * 0.93, gap * 1.6, 48);
    add(place(core, c, X, Y, Z), SEAM, `${name} derz`);
  };

  // ---------- yerleşim ----------
  const az = -115 * D2R;                       // kolun uzandığı yön (çoğunlukla −y, biraz +x)
  const d = V(Math.cos(az), Math.sin(az), 0); // ileri
  const n = V(-d.y, d.x, 0);                  // menteşe ekseni (yatay, kola dik)
  const up = V(0, 0, 1);
  const P0 = d.clone().multiplyScalar(-0.035);          // döner kule merkezi (taban üstü)

  // taban: yuvarlatılmış disk + alt kauçuk + alttan sızan ışık halkası
  const baseR = 0.125, baseH = 0.028, baseZ = 0.004;
  { // kubbeli taban profili: kenar ince (≈17 mm), orta ≈28 mm; alt kenar içe çekik (yüzüyormuş gibi)
    const p = [], e = 0.007, hE = 0.017;
    p.push(new THREE.Vector2(0, 0));
    p.push(new THREE.Vector2(baseR - 0.014, 0));
    arc(p, baseR - e, e + 0.002, e, -110, 0, 10);
    arc(p, baseR - e, hE - e, e, 0, 70, 8);
    for (let i = 1; i <= 24; i++) { const r = (baseR - e * 1.3) * (1 - i / 24); const u = r / baseR; p.push(new THREE.Vector2(r, hE + (baseH - hE) * Math.pow(1 - u * u, 1.6) + 0.0005 * (1 - u))); }
    add(place(new THREE.LatheGeometry(p, 128), V(0, 0, baseZ), V(1, 0, 0), up, V(0, -1, 0)), WHITE, 'Taban'); }
  const baseTop = r => { const u = Math.min(1, r / (baseR - 0.0091)); return baseZ + 0.017 + (baseH - 0.017) * Math.pow(1 - u * u, 1.6); };
  { const g = new THREE.CylinderGeometry(baseR - 0.012, baseR - 0.012, baseZ + 0.001, 96); add(place(g, V(0, 0, (baseZ + 0.001) / 2), V(1, 0, 0), up, V(0, -1, 0)), RUBBER, 'Taban kauçuk'); }
  { const g = new THREE.TorusGeometry(baseR - 0.011, 0.0016, 8, 128); add(place(g, V(0, 0, baseZ * 0.6), V(1, 0, 0), V(0, 1, 0), up), GLOW_SOFT, 'Taban ışık halkası', { castShadow: false }); }
  // taban yan yüzünde derz bandı (üst kapak / alt gövde birleşimi)
  { const g = new THREE.TorusGeometry(baseR + 0.0001, 0.0011, 8, 160); add(place(g, V(0, 0, baseZ + 0.0085), V(1, 0, 0), V(0, 1, 0), up), SEAM, 'Taban yan derz', { castShadow: false }); }
  // taban üst yüzünde ince derz çemberi (kapak birleşimi)
  { const g = new THREE.TorusGeometry(baseR - 0.024, 0.0006, 6, 128); add(place(g, V(0, 0, baseTop(baseR - 0.024) + 0.0003), V(1, 0, 0), V(0, 1, 0), up), SEAM, 'Taban derz'); }
  // dokunmatik anahtar: buz mavisi halka
  { const c = d.clone().multiplyScalar(0.062); c.setZ(baseTop(0.062) + 0.0006);
    const g = new THREE.TorusGeometry(0.0075, 0.0011, 8, 48); add(place(g, c, V(1, 0, 0), V(0, 1, 0), up), ICE, 'Dokunmatik', { castShadow: false });
    const g2 = new THREE.CylinderGeometry(0.0062, 0.0062, 0.0006, 40); add(place(g2, c, V(1, 0, 0), up, V(0, -1, 0)), WHITE2, 'Dokunmatik yüz'); }

  // döner kule + boyun
  const towerZ0 = baseTop(0) - 0.001;
  { const g = roundCyl(0.034, 0.018, 0.006); add(place(g, P0.clone().setZ(towerZ0 + 0.009), V(1, 0, 0), up, V(0, -1, 0)), WHITE, 'Kule'); }
  { const g = new THREE.CylinderGeometry(0.0315, 0.0315, 0.012, 64); add(place(g, P0.clone().setZ(towerZ0 - 0.005), V(1, 0, 0), up, V(0, -1, 0)), SEAM, 'Kule derz'); }
  const S = P0.clone().setZ(towerZ0 + 0.052);           // omuz ekseni
  { const g = capsule(S.z - towerZ0 - 0.012, 0.014, 0.012); add(place(g, P0.clone().setZ(towerZ0 + 0.012), V(1, 0, 0), up, V(0, -1, 0)), WHITE, 'Boyun'); }
  hub(S, n, 0.021, 0.040, 'Omuz', true);

  // alt kol
  const a1 = 78 * D2R, L1 = 0.45;
  const dir1 = d.clone().multiplyScalar(-Math.cos(a1)).add(up.clone().multiplyScalar(Math.sin(a1)));
  const E = S.clone().add(dir1.clone().multiplyScalar(L1));
  const arm = (A, B, ra, rb, name, wide = 1.45) => {
    const L = A.distanceTo(B), Y = B.clone().sub(A).normalize();
    const g = capsule(L, ra, rb); g.scale(wide, 1, 1);
    const [X, , Z] = frameY(Y, n);
    add(place(g, A, X, Y, Z), WHITE, name);
    // iki yanda boyuna derz (kabuk yarılarının birleşimi)
    for (const sd of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const t = 0.04 + 0.92 * i / 24, r = (ra + (rb - ra) * t) * (1 + 0.04 * Math.sin(Math.PI * t));
        pts.push(V(sd * wide * r * 0.985, ra + (L - ra - rb) * t, 0));
      }
      const sg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.0007, 6, false);
      add(place(sg, A, X, Y, Z), SEAM, name + ' derz', { castShadow: false });
    }
    return { Y, X, Z, L };
  };
  const A1 = arm(S, E, 0.0125, 0.0105, 'Alt kol');
  hub(E, n, 0.019, 0.036, 'Dirsek', true);

  // gizli amortisör: alt kolun arkasında saten çubuk + beyaz kovan
  { const perp = new THREE.Vector3().crossVectors(n, dir1).normalize();      // kol düzleminde, kola dik
    const back = perp.dot(d) < 0 ? perp : perp.clone().negate();
    const p0 = S.clone().add(back.clone().multiplyScalar(0.03)).add(up.clone().multiplyScalar(-0.018));
    const p1 = S.clone().add(dir1.clone().multiplyScalar(L1 * 0.58)).add(back.clone().multiplyScalar(0.0135));
    const Yd = p1.clone().sub(p0), L = Yd.length(); Yd.normalize();
    const [X, Y, Z] = frameY(Yd, n);
    const rod = new THREE.CylinderGeometry(0.0026, 0.0026, L, 24); rod.translate(0, L / 2, 0);
    add(place(rod, p0, X, Y, Z), SATIN, 'Amortisör çubuk');
    const sl = capsule(L * 0.5, 0.0048, 0.0048, 32); add(place(sl, p0, X, Y, Z), WHITE, 'Amortisör kovan');
    for (const [p, nm] of [[p0, 'alt'], [p1, 'üst']]) {
      const pin = new THREE.CylinderGeometry(0.0042, 0.0042, 0.011, 24);
      add(place(pin, p, ...frameY(n, up)), SATIN, `Amortisör pim ${nm}`);
    }
    // alt pim kuleye bağlı küçük kulak
    const lug = capsule(p0.distanceTo(S) + 0.004, 0.006, 0.006, 32);
    add(place(lug, p0, ...(() => { const y = S.clone().sub(p0).normalize(); const f = frameY(y, n); return f; })()), WHITE, 'Amortisör kulak');
  }

  // üst kol
  const a2 = -12 * D2R, L2 = 0.28;
  const dir2 = d.clone().multiplyScalar(Math.cos(a2)).add(up.clone().multiplyScalar(Math.sin(a2)));
  const H = E.clone().add(dir2.clone().multiplyScalar(L2));
  const A2 = arm(E, H, 0.0108, 0.0088, 'Üst kol', 1.5);
  // üst kolun sırtında ışık çizgisi (gömülü)
  { const top = A2.Z.dot(up) > 0 ? A2.Z : A2.Z.clone().negate();
    const p0 = E.clone().add(dir2.clone().multiplyScalar(0.045)).add(top.clone().multiplyScalar(0.0098));
    const g = capsule(L2 - 0.085, 0.0013, 0.0013, 16);
    add(place(g, p0, ...frameY(dir2, n)), GLOW_LINE, 'Kol ışık çizgisi', { castShadow: false }); }
  hub(H, n, 0.0145, 0.03, 'Bilek');

  // ---------- başlık: ışıyan halka ----------
  const tilt = 6 * D2R;
  const axis = up.clone().multiplyScalar(Math.cos(tilt)).add(d.clone().multiplyScalar(-Math.sin(tilt))).normalize(); // halka normali (yukarı)
  const rIn = 0.068, rOut = 0.098;
  const C = H.clone().add(d.clone().multiplyScalar(rOut + 0.022)).add(up.clone().multiplyScalar(-0.006));
  const [RX, RY, RZ] = frameY(axis, d);
  { const g = roundRing(rIn, rOut, -0.0095, 0.0095, 0.0065); add(place(g, C, RX, RY, RZ), WHITE, 'Halka kabuk'); }
  // ışıyan iç yüz + alt yüz (yayıcı)
  { const g = roundRing(rIn - 0.0012, rIn + 0.012, -0.0108, 0.0035, 0.004); add(place(g, C, RX, RY, RZ), GLOW, 'Halka yayıcı', { castShadow: false }); }
  // dış kenarda ince derz (iki kabuk birleşimi)
  { const g = new THREE.TorusGeometry(rOut + 0.00005, 0.0006, 6, 160); g.rotateX(Math.PI / 2); add(place(g, C, RX, RY, RZ), SEAM, 'Halka derz'); }
  // bilekten halkaya sap
  { const edge = C.clone().add(RX.clone().multiplyScalar(-(rOut - 0.004)));  // RX ≈ d yönü → −RX bileğe bakan kenar
    const Y = edge.clone().sub(H); const L = Y.length();
    const g = capsule(L, 0.0085, 0.0095, 40); g.scale(1.45, 1, 1);
    add(place(g, H, ...frameY(Y, n)), WHITE, 'Başlık sapı'); }

  // ---------- kablo: kule arkasından çıkıp masaya iner ----------
  { const back = d.clone().negate();
    const o = P0.clone().add(back.clone().multiplyScalar(0.034)).setZ(towerZ0 + 0.006);
    const pts = [o,
      o.clone().add(back.clone().multiplyScalar(0.02)).setZ(towerZ0 + 0.004),
      o.clone().add(back.clone().multiplyScalar(0.07)).setZ(0.012),
      V(0, 0, 0).add(back.clone().multiplyScalar(0.17)).add(n.clone().multiplyScalar(-0.03)).setZ(0.0028),
      V(0, 0, 0).add(back.clone().multiplyScalar(0.3)).add(n.clone().multiplyScalar(-0.1)).setZ(0.0028),
      V(0, 0, 0).add(back.clone().multiplyScalar(0.5)).add(n.clone().multiplyScalar(-0.22)).setZ(0.0028)];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    add(new THREE.TubeGeometry(curve, 200, 0.0026, 12, false), { color: '#e9e8e3', rough: 0.75, specular: 0.3, surf: { type: 'fabric', scale: 1 } }, 'Kablo');
    // kablo gerilim kovanı
    const sY = pts[1].clone().sub(pts[0]).normalize();
    const g = capsule(0.022, 0.0048, 0.0034, 32);
    add(place(g, o.clone().add(sY.clone().multiplyScalar(-0.004)), ...frameY(sY, up)), WHITE2, 'Kablo kovanı'); }

  // ---------- ışık ----------
  const target = C.clone().add(axis.clone().multiplyScalar(-0.4)).setZ(0);
  api.light('spot', { name: 'Hale ışığı', power: 320, color: '#ffd7a6', p: C.clone().add(axis.clone().multiplyScalar(-0.016)).toArray(), target: target.toArray(), angle: 44, blend: 0.35, shadow: false });
  api.light('point', { name: 'Hale iç dolgu', power: 0.6, color: '#ffd2a0', p: C.clone().add(axis.clone().multiplyScalar(-0.03)).toArray() });
}
