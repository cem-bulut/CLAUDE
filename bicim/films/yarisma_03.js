// Yarışma 03 — "Lys": İskandinav eklemli masa lambası.
// Açık dişbudak ahşap kollar ve taban, beyaz mat (toz boya) metal kubbe ve eklemler, keten örgü kumaş kablo.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const D = Math.PI / 180;

  // ---- Yerel çerçeve: x = uzanma yönü, y = yan, z = yukarı. Dünya: z ekseni etrafında AZ dönüş ----
  const AZ = -72 * D;
  const qAZ = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), AZ);
  const W = (x, y, z) => V(x, y, z).applyQuaternion(qAZ);
  const Wv = v => v.clone().applyQuaternion(qAZ);

  // ---- Malzemeler ----
  const ASH = (sc = 2.5) => ({ color: '#cfb48b', rough: 0.62, clearcoat: 0.06, clearcoatRough: 0.6, surf: { type: 'wood', scale: sc } });
  // (ölçek: halka aralığı ≈ 1/(26·sc) m)
  const WHITE = { color: '#d6d2ca', metal: 0.05, rough: 0.5, clearcoat: 0.22, clearcoatRough: 0.5 };
  const WHITE_IN = { color: '#f4f1ea', metal: 0, rough: 0.6 };
  const STEEL = { color: '#c3c6ca', metal: 0.9, rough: 0.3 };
  const FABRIC = { color: '#8f8a80', rough: 0.88, sheen: 0.7, sheenColor: '#d9d2c4', sheenRough: 0.5, surf: { type: 'fabric' } };
  const FELT = { color: '#5e5b57', rough: 0.95, surf: { type: 'fabric' } };
  const CERAMIC = { color: '#f2efe8', rough: 0.3, clearcoat: 0.5 };

  let nid = 0;
  /** ham ağ ekle: geo parça uzayında; konum yerel çerçevede, q yerel çerçevede dönüş */
  const add = (geo, mat, { p = [0, 0, 0], q = null, name, cast = true } = {}) => {
    const o = api.raw(geo, { name: name || `Lys ${nid++}`, castShadow: cast, ...mat });
    o.position.copy(W(...(Array.isArray(p) ? p : p.toArray())));
    o.quaternion.copy(qAZ.clone().multiply(q || new THREE.Quaternion()));
    return o;
  };
  const qFromZ = dir => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  const qFromX = dir => new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), dir.clone().normalize());

  // ---- Profil yardımcıları ----
  /** köşe listesi [[r, z, yuvarlama]] → yumuşatılmış profil (ikinci derece Bezier köşeler) */
  const fillet = (pts, seg = 8) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [r, z, f] = pts[i];
      if (!f || i === 0 || i === pts.length - 1) { out.push(new THREE.Vector2(r, z)); continue; }
      const c = new THREE.Vector2(r, z), a = new THREE.Vector2(pts[i - 1][0], pts[i - 1][1]), b = new THREE.Vector2(pts[i + 1][0], pts[i + 1][1]);
      const da = a.clone().sub(c), db = b.clone().sub(c);
      const fa = Math.min(f, da.length() * 0.49), fb = Math.min(f, db.length() * 0.49);
      const p0 = c.clone().add(da.normalize().multiplyScalar(fa)), p2 = c.clone().add(db.normalize().multiplyScalar(fb));
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, u = 1 - t;
        out.push(new THREE.Vector2(u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, u * u * p0.y + 2 * u * t * c.y + t * t * p2.y));
      }
    }
    return out;
  };
  /** döndürme (lathe) gövdesi, eksen +z */
  const lathe = (prof, seg = 64) => new THREE.LatheGeometry(prof, seg).rotateX(Math.PI / 2);
  /** eksen +x olan döndürme gövdesi (ahşap damar x boyunca) */
  const latheX = (prof, seg = 48) => new THREE.LatheGeometry(prof, seg).rotateZ(-Math.PI / 2);
  /** yuvarlak uçlu çubuk, uzunluk boyunca +x (0..L) */
  const dowelGeo = (L, r, f = r * 0.45) => latheX(fillet([[0, 0], [r, 0, f], [r, L, f], [0, L]]), 32);
  /** yuvarlatılmış silindir (disk), eksen z, ortalanmış */
  const diskGeo = (r, h, ft = h * 0.35, fb = ft, seg = 64) => lathe(fillet([[0, -h / 2], [r, -h / 2, fb], [r, h / 2, ft], [0, h / 2]]), seg);

  // ---- Geometri planı (yerel çerçeve) ----
  const BX = -0.115;                   // taban merkezi (yerel x)
  const P0 = V(BX + 0.012, 0, 0.068);  // alt eklem (omuz)
  const L1 = 0.30, A1 = 101 * D;
  const P1 = P0.clone().add(V(Math.cos(A1) * L1, 0, Math.sin(A1) * L1)); // dirsek
  const L2 = 0.30, A2 = -16 * D;
  const P2 = P1.clone().add(V(Math.cos(A2) * L2, 0, Math.sin(A2) * L2)); // bilek
  const SH = -70 * D;                  // kubbe ekseni açısı (aşağı-ileri)
  const sAx = V(Math.cos(SH), 0, Math.sin(SH));

  // ---- TABAN ----
  const BR = 0.09, BH = 0.03;
  add(lathe(fillet([[0, 0.003], [BR - 0.003, 0.003, 0.003], [BR, 0.010, 0.004], [BR - 0.002, BH, 0.007], [0, BH]]), 96).translate(0, 0, 0.35), ASH(3.5), { p: [BX, 0, -0.35], name: 'Taban ahşap' }); // halka merkezi uzakta → düz damar
  add(lathe(fillet([[0, 0], [BR - 0.006, 0, 0.001], [BR - 0.006, 0.003, 0.001], [0, 0.003]]), 64), FELT, { p: [BX, 0, 0], name: 'Keçe' });
  // beyaz metal göbek (taban üstünde)
  add(lathe(fillet([[0, 0], [0.030, 0, 0.002], [0.029, 0.006, 0.003], [0.022, 0.009, 0.002], [0, 0.009]]), 64), WHITE, { p: [P0.x, 0, BH - 0.0005], name: 'Göbek' });
  // çatal plakaları
  const forkGeo = () => {
    const s = new THREE.Shape();
    const w = 0.011, h = P0.z - BH - 0.006;
    s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.8, h); s.absarc(0, h, w * 0.8, 0, Math.PI, false); s.lineTo(-w, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 20 }).rotateX(Math.PI / 2).translate(0, 0.0015, 0);
  };
  for (const sy of [-1, 1]) add(forkGeo(), WHITE, { p: [P0.x, sy * 0.0235, BH + 0.006], name: 'Çatal' });
  // vida başları (göbek üstünde)
  const screwGeo = (r = 0.0028) => lathe(fillet([[0, 0], [r, 0, 0.0004], [r * 0.85, r * 0.45, r * 0.4], [0, r * 0.6]]), 24);
  for (const sx of [-1, 1]) add(screwGeo(0.0024), STEEL, { p: [P0.x + sx * 0.019, 0, BH + 0.0085], name: 'Vida' });

  // ---- EKLEM yardımcısı: aks (y ekseni), diskler, düğme ----
  const qY = qFromZ(V(0, 1, 0));
  const joint = (P, half, { knob = true, r = 0.0125 } = {}) => {
    add(lathe(fillet([[0, -half], [0.0032, -half, 0.0005], [0.0032, half, 0.0005], [0, half]]), 24), STEEL, { p: P, q: qY, name: 'Aks' });
    if (knob) {
      // dişbudak sıkma düğmesi (+y yanında)
      add(lathe(fillet([[0, 0], [0.0105, 0, 0.002], [0.0115, 0.010, 0.004], [0, 0.011]]), 48), ASH(6), { p: [P.x, half, P.z], q: qY, name: 'Düğme' });
      // karşı tarafta beyaz kapak somun
      add(lathe(fillet([[0, 0], [0.0065, 0, 0.001], [0.0065, 0.004, 0.002], [0, 0.0052]]), 32), WHITE, { p: [P.x, -half, P.z], q: qFromZ(V(0, -1, 0)), name: 'Kapak' });
    }
  };

  // ---- KOLLAR ----
  // kol: iki paralel dişbudak çubuk; uçlarda beyaz metal yaka + eklem plakası
  const plateGeo = (len, r) => { // eklem plakası: iki ucu yuvarlak düz lama (x boyunca), y kalınlığında
    const s = new THREE.Shape();
    s.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false); s.lineTo(len, -r * 0.8); s.absarc(len, 0, r * 0.8, -Math.PI / 2, Math.PI / 2, false); s.lineTo(0, r);
    return new THREE.ExtrudeGeometry(s, { depth: 0.0025, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 24 }).rotateX(Math.PI / 2).translate(0, 0.00125, 0);
  };
  const arm = (A, B, sy, name) => {
    const d = B.clone().sub(A), L = d.length(), dir = d.clone().normalize();
    const q = qFromX(dir);
    const rr = 0.0062, gap = 0.024;
    for (const s of [-1, 1]) {
      const y = s * sy;
      add(dowelGeo(L - 2 * gap, rr), ASH(3), { p: A.clone().add(dir.clone().multiplyScalar(gap)).add(V(0, y, 0)), q, name: name + ' çubuk' });
      // uç yakaları
      for (const e of [0, 1]) {
        const at = e ? L - gap - 0.003 : gap - 0.015;
        add(latheX(fillet([[0, 0], [0.0074, 0, 0.0012], [0.0074, 0.018, 0.0012], [0, 0.018]]), 32), WHITE, { p: A.clone().add(dir.clone().multiplyScalar(at)).add(V(0, y, 0)), q, name: name + ' yaka' });
      }
      // eklem plakaları (yaka ile eklem merkezi arası)
      const pl = add(plateGeo(gap - 0.006, 0.0105), WHITE, { p: A.clone().add(V(0, y, 0)), q, name: name + ' plaka A' });
      const pb = add(plateGeo(gap - 0.006, 0.0105), WHITE, { p: B.clone().add(V(0, y, 0)), q: qFromX(dir.clone().negate()), name: name + ' plaka B' });
    }
  };
  arm(P0, P1, 0.0165, 'Alt kol');
  arm(P1, P2, 0.0085, 'Üst kol');
  joint(P0, 0.027);
  joint(P1, 0.023);
  joint(P2, 0.014, { knob: false });

  // ---- YAY (alt kol arkasında, ortada) ----
  const spring = (A, B, R = 0.0042, wire = 0.0007, turns = 46) => {
    const d = B.clone().sub(A), L = d.length();
    const pts = [];
    const lead = 0.010; // kanca boyları
    const coilL = L - 2 * lead;
    pts.push(V(0, 0, 0));
    pts.push(V(lead * 0.6, 0, 0));
    const N = turns * 12;
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = t * turns * Math.PI * 2;
      pts.push(V(lead + t * coilL, Math.sin(a) * R, Math.cos(a) * R));
    }
    pts.push(V(L - lead * 0.6, 0, 0));
    pts.push(V(L, 0, 0));
    const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
    const g = new THREE.TubeGeometry(c, N * 2, wire, 6, false);
    add(g, STEEL, { p: A, q: qFromX(d), name: 'Yay' });
    // kanca halkaları
    for (const [P, s] of [[A, 1], [B, -1]]) add(new THREE.TorusGeometry(0.0022, 0.00065, 8, 24).rotateX(Math.PI / 2), STEEL, { p: P, q: qFromX(d), name: 'Kanca' });
  };
  const dir1 = P1.clone().sub(P0).normalize();
  const nrm1 = V(-dir1.z, 0, dir1.x); // kol düzleminde dik (geri yön)
  const SP0 = P0.clone().add(V(-0.022, 0, -0.012));
  const SP1 = P0.clone().add(dir1.clone().multiplyScalar(0.17)).add(nrm1.clone().multiplyScalar(0.012));
  spring(SP0, SP1);
  // yay pimleri
  add(lathe(fillet([[0, -0.019], [0.0018, -0.019, 0.0004], [0.0018, 0.019, 0.0004], [0, 0.019]]), 16), STEEL, { p: SP1, q: qY, name: 'Yay pimi' });
  add(lathe(fillet([[0, -0.0225], [0.0018, -0.0225, 0.0004], [0.0018, 0.0225, 0.0004], [0, 0.0225]]), 16), STEEL, { p: SP0, q: qY, name: 'Yay pimi alt' });
  // alt pim için çatal uzantısı: küçük beyaz takoz
  add(diskGeo(0.006, 0.044, 0.002), WHITE, { p: SP0.clone().add(V(0, 0, -0.004)), q: qY, name: 'Pim yatağı' });

  // ---- KUBBE (abajur) ----
  const SL = 0.125, SR = 0.068, TH = 0.0012;
  const shadeR = t => 0.021 + (SR - 0.021) * (1 - Math.pow(1 - t, 2.3));
  const outer = [], inner = [];
  outer.push(new THREE.Vector2(0, -0.0035));
  outer.push(new THREE.Vector2(0.012, -0.0035));
  outer.push(new THREE.Vector2(0.018, -0.0025));
  outer.push(new THREE.Vector2(0.0205, 0.0005));
  for (let i = 0; i <= 40; i++) { const t = i / 40; outer.push(new THREE.Vector2(shadeR(t) + 0.0005, 0.003 + t * (SL - 0.003))); }
  // kıvrık dudak
  const lipR = 0.0019;
  for (let i = 1; i <= 12; i++) { const a = Math.PI * i / 12; outer.push(new THREE.Vector2(SR + 0.0005 - lipR + Math.cos(a - Math.PI / 2) * 0 + lipR * Math.sin(a) * 0.9 + 0.0003, SL + lipR - lipR * Math.cos(a) - 0.0003 * 0)); }
  for (let i = 40; i >= 0; i--) { const t = i / 40; inner.push(new THREE.Vector2(shadeR(t) - TH, 0.003 + TH + t * (SL - 0.003 - TH))); }
  inner.push(new THREE.Vector2(0.012, 0.0028)); inner.push(new THREE.Vector2(0, 0.0028));
  const shadeQ = qFromZ(sAx);
  const S0 = P2.clone().add(sAx.clone().multiplyScalar(-0.006)).add(V(0, 0, 0.0)); // kubbe arka merkezi
  // kubbe bileğin altında asılı: eksen bilek noktasından biraz aşağıda
  const shadeBack = P2.clone().add(V(0.004, 0, -0.026));
  add(lathe(outer.concat(inner), 128), WHITE, { p: shadeBack, q: shadeQ, name: 'Kubbe' });
  // iç yüzün sıcak yansıması (toplamalı, ince)
  const glowIn = [];
  for (let i = 40; i >= 2; i--) { const t = i / 40; glowIn.push(new THREE.Vector2(shadeR(t) - TH - 0.0004, 0.003 + TH + t * (SL - 0.003 - TH))); }
  glowIn.push(new THREE.Vector2(0, 0.006));
  add(lathe(glowIn, 96), { color: '#000000', emissive: '#ffcf96', emissiveStrength: 0.35, rough: 1, opacity: 0.999, blend: 'add', specular: 0.02 }, { p: shadeBack, q: shadeQ, name: 'Kubbe ışıması', cast: false });
  // arka dişbudak yaka (kubbenin sırtında)
  add(lathe(fillet([[0, -0.026], [0.0165, -0.026, 0.004], [0.0175, -0.004, 0.002], [0, -0.004]]), 64), ASH(4), { p: shadeBack, q: shadeQ, name: 'Kubbe yaka' });
  // dişbudak tutamak: kubbenin üst yüzünden ileri-yukarı uzanır (ayarlarken ele sıcak gelmesin diye)
  {
    const up = V(0, 0, 1), n = up.clone().sub(sAx.clone().multiplyScalar(sAx.dot(up))).normalize();
    const t = 0.5, base = shadeBack.clone().add(sAx.clone().multiplyScalar(0.003 + t * (SL - 0.003))).add(n.clone().multiplyScalar(shadeR(t) - 0.002));
    const hd = n.clone().multiplyScalar(0.92).add(sAx.clone().multiplyScalar(0.38)).normalize();
    add(latheX(fillet([[0, 0], [0.0075, 0, 0.001], [0.0075, 0.006, 0.0015], [0, 0.006]]), 32), WHITE, { p: base.clone().add(hd.clone().multiplyScalar(-0.002)), q: qFromX(hd), name: 'Tutamak yuvası' });
    add(latheX(fillet([[0, 0], [0.0052, 0, 0.001], [0.0062, 0.022, 0.006], [0.0058, 0.032, 0.0045], [0, 0.033]]), 32), ASH(6), { p: base.clone().add(hd.clone().multiplyScalar(0.003)), q: qFromX(hd), name: 'Tutamak' });
  }
  // bilekten kubbeye askı: beyaz lama çatal
  const hangerFrom = P2.clone(), hangerTo = shadeBack.clone().add(sAx.clone().multiplyScalar(-0.015));
  for (const sy of [-1, 1]) {
    const A = hangerFrom.clone().add(V(0, sy * 0.0145, 0)), B = hangerTo.clone().add(V(0, sy * 0.0145, 0));
    const d = B.clone().sub(A);
    add(plateGeo(d.length(), 0.0085), WHITE, { p: A, q: qFromX(d), name: 'Askı' });
  }
  add(diskGeo(0.0175 + 0.0005, 0.031, 0.002), WHITE, { p: hangerTo, q: qY, name: 'Yaka göbeği' });
  // bilek düğmesi
  add(lathe(fillet([[0, 0], [0.0095, 0, 0.002], [0.0105, 0.009, 0.0035], [0, 0.010]]), 48), ASH(6), { p: [P2.x, 0.0158, P2.z], q: qY, name: 'Bilek düğmesi' });

  // ---- DUY ve AMPUL ----
  const sock = shadeBack.clone().add(sAx.clone().multiplyScalar(0.004));
  add(lathe(fillet([[0, 0], [0.0145, 0, 0.002], [0.0145, 0.030, 0.003], [0.012, 0.034, 0.002], [0, 0.034]]), 48), CERAMIC, { p: sock, q: shadeQ, name: 'Duy' });
  const bulbC = shadeBack.clone().add(sAx.clone().multiplyScalar(0.066));
  // küçük glob ampul (opal)
  const bulbProf = [];
  for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + Math.PI * i / 24; bulbProf.push(new THREE.Vector2(Math.max(0.0, Math.cos(a) * 0.026), Math.sin(a) * 0.026)); }
  add(lathe([new THREE.Vector2(0, -0.040), new THREE.Vector2(0.011, -0.040), new THREE.Vector2(0.0115, -0.024), ...bulbProf.filter(v => v.y > -0.022 || v.x > 0.0125)], 48),
    { color: '#fff6e8', emissive: '#ffd49a', emissiveStrength: 5.5, rough: 0.4 }, { p: bulbC, q: shadeQ, name: 'Ampul', cast: false });

  // ---- IŞIK ----
  // DİKKAT: Biçim'de spot ışığın THREE nesnesi ebeveyninin yerel +z'sinde 1 m geride duruyor
  // (Object3D.DEFAULT_UP = z, SpotLight kurucusu position = DEFAULT_UP). Telafi: nesneyi eksen boyunca 1 m ileri koy.
  const bulbW = W(...bulbC.clone().add(sAx.clone().multiplyScalar(0.012)).toArray());
  const axW = Wv(sAx);
  const lp = bulbW.clone();   // (yarışma sonrası: Biçim'deki 1 m spot hatası düzeltildi, telafi kaldırıldı)
  const lt = bulbW.clone().add(axW.clone().multiplyScalar(2));
  api.light('spot', { name: 'Lamba', power: 24, color: '#ffc988', p: lp.toArray(), target: lt.toArray(), angle: 96, blend: 0.6, shadow: false, radius: 0.02 });
  const gp = W(...bulbC.clone().add(sAx.clone().multiplyScalar(0.11)).toArray());
  // (nokta ışık kolları da aydınlatıyordu: kaldırıldı)
  // masadan sekme ışığı (havuzun hemen üstünde, sıcak, zayıf)
  const pool = bulbW.clone().add(axW.clone().multiplyScalar(-bulbW.z / axW.z));
  api.light('point', { name: 'Sekme', power: 0.15, color: '#ffb47a', p: [pool.x, pool.y, 0.09] });

  // ---- KUMAŞ KABLO ----
  const cableR = 0.0026;
  const cpts = [
    shadeBack.clone().add(sAx.clone().multiplyScalar(-0.024)),
    shadeBack.clone().add(V(-0.035, -0.002, 0.01)),
    P2.clone().add(V(-0.09, -0.012, -0.035)),
    P1.clone().add(V(0.04, -0.02, -0.06)),
    P1.clone().add(V(-0.012, -0.03, -0.075)),
    P0.clone().lerp(P1, 0.55).add(V(-0.03, -0.032, 0)),
    P0.clone().add(V(-0.045, -0.028, 0.02)),
    V(BX - 0.07, -0.02, BH * 0.55),
    V(BX - 0.085, -0.018, BH * 0.45),
  ];
  // kablo tabanın arkasından masaya iner
  const tail = [
    V(BX - 0.088, -0.018, BH * 0.45),
    V(BX - 0.105, -0.022, 0.006),
    V(BX - 0.125, -0.03, cableR),
    V(BX - 0.17, -0.06, cableR),
    V(BX - 0.21, -0.12, cableR),
    V(BX - 0.22, -0.22, cableR),
    V(BX - 0.27, -0.32, cableR),
    V(BX - 0.38, -0.36, cableR),
  ];
  const mk = pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  add(new THREE.TubeGeometry(mk(cpts), 260, cableR, 12, false), FABRIC, { name: 'Kablo' });
  // kablo girişi: tabanda dişbudak tapa / beyaz kovan
  add(latheX(fillet([[0, 0], [0.0045, 0, 0.001], [0.0045, 0.008, 0.0015], [0, 0.008]]), 24), WHITE, { p: [BX - 0.093, -0.018, BH * 0.45], q: qFromX(V(1, 0, 0.0)), name: 'Kablo kovanı' });
  const tailC = mk(tail);
  add(new THREE.TubeGeometry(tailC, 120, cableR, 12, false), FABRIC, { name: 'Kablo kuyruk' });
  // ara anahtar (dişbudak gövde, beyaz düğme) kablo üstünde
  const tS = 0.42, sp = tailC.getPointAt(tS), st = tailC.getTangentAt(tS);
  const swq = qFromX(st);
  add(latheX(fillet([[0, 0], [0.0062, 0, 0.003], [0.0085, 0.022, 0.006], [0.0062, 0.044, 0.003], [0, 0.044]]), 40), ASH(5), { p: sp.clone().add(st.clone().multiplyScalar(-0.022)).add(V(0, 0, 0.006)), q: swq, name: 'Anahtar' });
  add(diskGeo(0.0042, 0.004, 0.0015), WHITE, { p: sp.clone().add(V(0, 0, 0.0145)), name: 'Anahtar düğmesi' });
}
