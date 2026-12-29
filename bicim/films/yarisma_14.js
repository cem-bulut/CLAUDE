// Yarışma 14 — "Kemik": organik/biyomorfik eklemli masa lambası.
// Akışkan kemik/dal formları, çatallı eklemler, saten seramik yüzey, pirinç pimler, kumaş kablo.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // isteğe bağlı: çokgen ağ işlemleri

const DEBUG = false;
export default function (api) {
  sahne(api);
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const A = a => (a.isVector3 ? a : V(...a));

  // ---------- malzemeler ----------
  const SERAMIK = { color: '#cbbfaa', rough: 0.45, clearcoat: 0.35, clearcoatRough: 0.45, sheen: 0.25, sheenColor: '#fff4e4', sheenRough: 0.6 };
  const SERAMIK_IC = { color: '#f4ead8', rough: 0.5, emissive: '#ffb468', emissiveStrength: 0.9 };
  const PIRINC = { color: '#c49a55', metal: 0.75, rough: 0.28, clearcoat: 0.3 };
  const KABLO = { color: '#7a3b26', rough: 0.85, sheen: 0.6, sheenColor: '#c46a4a', sheenRough: 0.5, surf: { type: 'fabric', scale: 1 }, specular: 0.3 };
  const KAUCUK = { color: '#2a2622', rough: 0.8, specular: 0.3 };

  const YAW = -32, SC = 1.15;
  const root = api.empty({ name: 'Lamba', rot: [0, 0, YAW], s: SC });
  let nid = 0;
  const add = (geo, mat, name, o = {}) => api.raw(geo, { name: name || `Parça ${nid++}`, parent: root, castShadow: true, ...mat, ...o });

  // ---------- satır (halka) tabanlı yüzey kurucu ----------
  // rows: [{c, N, B, T, r, s}] — c merkez, N/B kesit ekseni, T eksen yönü, r yarıçap, s eksen boyunca uzaklık.
  function rowsGeo(rows, radial = 40, ex = 1) {
    const pos = [], nor = [], uv = [], idx = [];
    const nR = rows.length;
    for (let j = 0; j < nR; j++) {
      const R = rows[j], Pm = rows[Math.max(0, j - 1)], Pp = rows[Math.min(nR - 1, j + 1)];
      const ds = Pp.s - Pm.s, dr = Pp.r - Pm.r;
      for (let i = 0; i <= radial; i++) {
        const a = (i / radial) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const p = R.c.clone().addScaledVector(R.N, R.r * ca * ex).addScaledVector(R.B, R.r * sa);
        const rad = R.N.clone().multiplyScalar(ca / ex).addScaledVector(R.B, sa).normalize();
        const n = rad.multiplyScalar(ds).addScaledVector(R.T, -dr);
        if (n.lengthSq() < 1e-14) n.copy(R.T).multiplyScalar(j === 0 ? -1 : 1);
        n.normalize();
        pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(i / radial, j / (nR - 1));
      }
    }
    const W = radial + 1;
    for (let j = 0; j < nR - 1; j++) for (let i = 0; i < radial; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  // Eğri boyunca yarıçapı değişen, uçları yuvarlak kapaklı tüp (kemik/dal).
  function bone(pts, rf, o = {}) {
    const steps = o.steps || 90, capSeg = o.capSeg ?? 10, up0 = o.up ? A(o.up) : V(1, 0, 0);
    const curve = new THREE.CatmullRomCurve3(pts.map(A), false, 'centripetal');
    const L = curve.getLength();
    // paralel taşıma çerçeveleri
    const C = [], T = [], N = [], B = [];
    for (let i = 0; i <= steps; i++) { const t = i / steps; C.push(curve.getPointAt(t)); T.push(curve.getTangentAt(t).normalize()); }
    let n0 = up0.clone().sub(T[0].clone().multiplyScalar(up0.dot(T[0])));
    if (n0.lengthSq() < 1e-6) n0 = V(0, 1, 0).sub(T[0].clone().multiplyScalar(T[0].y));
    n0.normalize();
    for (let i = 0; i <= steps; i++) {
      if (i > 0) {
        const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1], T[i]);
        n0 = N[i - 1].clone().applyQuaternion(q);
        n0.sub(T[i].clone().multiplyScalar(n0.dot(T[i]))).normalize();
      }
      N.push(n0.clone()); B.push(T[i].clone().cross(n0).normalize());
    }
    const rows = [];
    const r0 = rf(0), r1 = rf(1), k0 = o.capA ?? 1, k1 = o.capB ?? 1;
    if (o.openA) {} else for (let k = capSeg; k >= 1; k--) {
      const ph = (k / capSeg) * Math.PI / 2;
      rows.push({ c: C[0].clone().addScaledVector(T[0], -r0 * k0 * Math.sin(ph)), N: N[0], B: B[0], T: T[0], r: r0 * Math.cos(ph) * (k === capSeg ? 0 : 1), s: -r0 * k0 * Math.sin(ph) });
    }
    for (let i = 0; i <= steps; i++) rows.push({ c: C[i], N: N[i], B: B[i], T: T[i], r: rf(i / steps), s: (i / steps) * L });
    if (!o.openB) for (let k = 1; k <= capSeg; k++) {
      const ph = (k / capSeg) * Math.PI / 2;
      rows.push({ c: C[steps].clone().addScaledVector(T[steps], r1 * k1 * Math.sin(ph)), N: N[steps], B: B[steps], T: T[steps], r: r1 * Math.cos(ph) * (k === capSeg ? 0 : 1), s: L + r1 * k1 * Math.sin(ph) });
    }
    return rowsGeo(rows, o.radial || 40, o.ex || 1);
  }

  // Dönel yüzey: profil [[r, z], …] (sıra yönü normal yönünü belirler), eksen yerel z.
  function lathe(prof, radial = 64) {
    const rows = [];
    let s = 0;
    for (let j = 0; j < prof.length; j++) {
      if (j > 0) s += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      rows.push({ c: V(0, 0, prof[j][1]), N: V(1, 0, 0), B: V(0, 1, 0), T: V(0, 0, 1), r: prof[j][0], s, z: prof[j][1] });
    }
    // dönel yüzeyde normal = (dz, -dr) profilin sağına; rowsGeo'daki formül (rad*ds - T*dr) z ilerlemesini s ile varsayar.
    // Burada s yerine z farkını kullanmak için satırları uyarlıyoruz:
    for (const r of rows) r.s = r.z;
    return rowsGeo(rows, radial);
  }
  // Pürüzsüz profil: Catmull-Rom ile denetim noktalarından sık profil
  function smoothProf(ctrl, n = 80) {
    const c = new THREE.CatmullRomCurve3(ctrl.map(([r, z]) => V(r, z, 0)), false, 'centripetal');
    return c.getSpacedPoints(n).map(p => [Math.max(0, p.x), p.y]);
  }
  const orientZ = (geo, dir) => geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize()));

  // ---------- TABAN: çakıl taşı ----------
  const BX = 0, BY = 0.055;
  {
    const R = 0.105, H = 0.034;
    const top = [];
    for (let i = 0; i <= 40; i++) { const r = (i / 40) * R * 0.86; top.push([r, H * Math.pow(1 - Math.pow(r / R, 2.6), 0.42)]); }
    const ctrl = [...top.filter((_, i) => i % 4 === 0), [R * 0.97, H * 0.45], [R, H * 0.22], [R * 0.97, 0.006], [R * 0.88, 0.0045], [0.0, 0.0045]];
    const prof = smoothProf(ctrl, 120);
    // profil merkezden dışa → aşağı → içe: normali dışa bakması için ters çevrilmiş sıra yerine işaret düzeltmesi
    const g = lathe(prof.slice().reverse(), 96);
    add(g, SERAMIK, 'Taban', { p: [BX, BY, 0], s: [1, 1.18, 1] });
    // kauçuk ayak halkası
    const tor = new THREE.TorusGeometry(R * 0.8, 0.0035, 12, 80);
    add(tor, KAUCUK, 'Kauçuk ayak', { p: [BX, BY, 0.0035], s: [1, 1.18, 1] });
  }

  // ---------- KOL GEOMETRİSİ ----------
  const ROOT = V(0, 0.085, 0.02);
  const FORK1 = V(0, 0.105, 0.255);         // alt kolun çatallandığı yer
  const ELB = V(0, 0.12, 0.345);            // dirsek pimi
  const TAIL = V(0, 0.175, 0.37);           // üst kolun arka kuyruğu (yay kolu)
  const FORK2 = V(0, -0.075, 0.455);        // üst kolun çatallandığı yer
  const HEAD = V(0, -0.125, 0.445);         // baş pimi
  const PX = 0.021;                          // çatal dişlerinin yanal açıklığı

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Alt kol gövdesi: kök genişçe yayılır (kök/dal), ortada incelir, çatal noktasında kalınlaşır
  add(bone([ROOT.clone().add(V(0, 0, -0.012)), ROOT, V(0, 0.092, 0.1), V(0, 0.1, 0.19), FORK1],
    t => 0.0108 + 0.022 * Math.pow(1 - smooth(0, 0.38, t), 2.2) - 0.0015 * smooth(0.75, 1, t), { ex: 1.18, capA: 0.4, capB: 0.6 }), SERAMIK, 'Alt kol');
  // Çatal dişleri: gövdenin içinden doğar, pimin iki yanında boğumlanır
  for (const sx of [-1, 1]) {
    const pts = [FORK1.clone().add(V(0, 0.002, -0.03)), FORK1.clone().add(V(sx * 0.006, 0.004, 0.012)), V(sx * PX, 0.112, 0.31), V(sx * PX, ELB.y, ELB.z)];
    add(bone(pts, t => 0.0088 - 0.0018 * smooth(0.1, 0.5, t) + 0.0045 * smooth(0.75, 1, t), { ex: 1.0, capB: 1.0 }), SERAMIK, 'Alt çatal');
  }

  // Üst kol: kuyruk → dirsek boğumu → hafif kemerle öne → baş çatalı
  add(bone([TAIL, V(0, 0.15, 0.36), ELB, V(0, 0.05, 0.395), V(0, -0.02, 0.44), FORK2],
    t => {
      const e = 0.19;  // dirseğin parametre konumu yaklaşık
      return 0.0085 + 0.0065 * Math.exp(-Math.pow((t - e) / 0.07, 2)) + 0.002 * smooth(0.85, 1, t) - 0.0015 * smooth(0, 0.12, t) * (1 - smooth(0.12, 0.2, t));
    }, { ex: 1.15, steps: 140 }), SERAMIK, 'Üst kol');
  for (const sx of [-1, 1]) {
    const pts = [FORK2.clone().add(V(0, 0.03, -0.006)), FORK2.clone().add(V(sx * 0.006, -0.008, 0.0)), V(sx * PX, -0.105, 0.452), V(sx * PX, HEAD.y, HEAD.z)];
    add(bone(pts, t => 0.0062 + 0.0038 * smooth(0.75, 1, t), {}), SERAMIK, 'Üst çatal');
  }

  // ---------- Pimler (pirinç) ----------
  const pin = (c, len, r) => {
    const g = new THREE.CylinderGeometry(r, r, len, 24).rotateZ(Math.PI / 2);
    add(g, PIRINC, 'Pim', { p: [c.x, c.y, c.z] });
    for (const sx of [-1, 1]) { // kubbe başlı pim kapakları
      const cap = new THREE.SphereGeometry(r * 1.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-sx * Math.PI / 2).scale(0.45, 1, 1);
      add(cap, PIRINC, 'Pim başı', { p: [c.x + sx * len / 2, c.y, c.z] });
    }
  };
  pin(ELB, 2 * PX + 0.022, 0.0026);
  pin(HEAD, 2 * PX + 0.02, 0.0024);

  // ---------- BAŞ: çan çiçeği / tohum kabuğu ----------
  const dir = V(0, -0.55, -1).normalize();   // başın ışık ekseni
  const SHTOP = HEAD.clone().addScaledVector(dir, 0.014).add(V(0, -0.004, 0));
  {
    // dış kabuk + dudak + iç yüzey tek kapalı profil (yerel z: 0 tepe, -L ağız)
    const L = 0.118, t = 0.0032;
    const outer = [[0, 0.004], [0.012, 0.0028], [0.023, -0.005], [0.033, -0.019], [0.040, -0.04], [0.045, -0.066], [0.052, -0.09], [0.062, -0.106], [0.07, -L + 0.0015]];
    const ctrlO = smoothProf(outer, 70);
    const inner = [[0.0682, -L + 0.0035], [0.0595, -0.1045], [0.0495, -0.088], [0.0425, -0.065], [0.0372, -0.04], [0.0298, -0.021], [0.0205, -0.0085], [0.0105, -0.0032], [0, -0.0015]];
    const ctrlI = smoothProf(inner, 70);
    // dış: tepeden ağza (r artar, z azalır) — normal dışa gelsin diye sıra ters
    const prof = [...ctrlO, [0.0712, -L + 0.0002], [0.0716, -L + 0.0012], [0.0706, -L + 0.0026], ...ctrlI];
    const g = lathe(prof.slice().reverse(), 96);
    orientZ(g, dir.clone().negate());
    const kabuk = add(g, SERAMIK, 'Başlık', { p: [SHTOP.x, SHTOP.y, SHTOP.z] });
    // İnce kabukta anahtar ışığın gölge haritası (normalBias 0,02 m) dış yüzde tırtıklı koyu şerit yapıyor:
    // uygulamada opak nesne için gölge almama seçeneği yok, özelliği kilitleyerek kapatıyoruz.
    Object.defineProperty(kabuk, 'receiveShadow', { get: () => false, set() {} });
    // iç astar: hafif sıcak ışıyan
    const liner = lathe(smoothProf([[0.0701, -L + 0.0021], [0.0689, -L + 0.0029], [0.0665, -L + 0.0042], [0.058, -0.1035], [0.0482, -0.088], [0.0413, -0.065], [0.0360, -0.04], [0.0288, -0.022], [0.0196, -0.0098], [0.010, -0.0048], [0, -0.003]], 70), 96);
    orientZ(liner, dir.clone().negate());
    add(liner, SERAMIK_IC, 'Başlık içi', { p: [SHTOP.x, SHTOP.y, SHTOP.z], castShadow: false });
    // LED / opal difüzör
    const led = new THREE.SphereGeometry(0.019, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).rotateX(Math.PI / 2);
    orientZ(led, dir.clone());
    const ledP = SHTOP.clone().addScaledVector(dir, 0.03);
    add(led, { color: '#fff3dc', emissive: '#ffd49a', emissiveStrength: 3.2, rough: 0.4 }, 'LED difüzör', { p: [ledP.x, ledP.y, ledP.z], castShadow: false });
    // ışık halkası (pirinç yuva)
    const ring = new THREE.TorusGeometry(0.0205, 0.0022, 12, 48);
    orientZ(ring, dir);
    const rp = SHTOP.clone().addScaledVector(dir, 0.029);
    add(ring, PIRINC, 'LED yuvası', { p: [rp.x, rp.y, rp.z], castShadow: false });
    // tepe boğumu: başlığı pime bağlayan sap
    add(bone([HEAD.clone().addScaledVector(dir, -0.002), SHTOP.clone().addScaledVector(dir, 0.012)], t => 0.0105 - 0.002 * t, { ex: 1.25 }), SERAMIK, 'Baş boğumu');

    // ışık: başlığın içinden masaya
    const sp = SHTOP.clone().addScaledVector(dir, 0.04);
    const tgt = sp.clone().addScaledVector(dir, sp.z / -dir.z);
    // kök dönüşünü elle uygula (ışık köke bağlanmıyorsa)
    const yaw = YAW * Math.PI / 180, rz = p => V(p.x * Math.cos(yaw) - p.y * Math.sin(yaw), p.x * Math.sin(yaw) + p.y * Math.cos(yaw), p.z).multiplyScalar(SC);
    const spW = rz(sp), tgW = rz(tgt);
    // DİKKAT: Biçim'deki THREE.SpotLight, nesnenin yerel +Z yönünde 1 m geride duruyor (Object3D.DEFAULT_UP = Z
    // olduğu için SpotLight kurucusu position'ı (0,0,1) yapıyor). Işık nesnesini bu kaymayı telafi edecek yere koyuyoruz.
    const dW = tgW.clone().sub(spW).normalize();
    const LS = api.light('spot', { name: 'Lamba ışığı', power: 45, color: '#ffc98c', p: [0, 0, 0], angle: 64, blend: 0.6, shadow: true, radius: 0.02 });
    const off = LS.userData.light.position.z;   // ≈ 1
    const oP = spW.clone().addScaledVector(dW, off);
    LS.position.copy(oP);
    LS.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(oP, oP.clone().add(dW), V(0, 0, 1)));
    LS.updateMatrixWorld(true);
    const glowP = rz(SHTOP.clone().addScaledVector(dir, 0.07));
    api.light('point', { name: 'Başlık içi dolgu', power: 1.2, color: '#ffbf7a', p: [glowP.x, glowP.y, glowP.z] });
  }

  // ---------- YAY (pirinç sarmal) ----------
  function spring(a, b, R, turns, wire) {
    a = A(a); b = A(b);
    const ax = b.clone().sub(a), len = ax.length(); ax.normalize();
    let n = V(1, 0, 0).sub(ax.clone().multiplyScalar(ax.x)).normalize();
    const bb = ax.clone().cross(n);
    const pts = [];
    const M = turns * 24;
    for (let i = 0; i <= M; i++) {
      const u = i / M, th = u * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(ax, u * len).addScaledVector(n, R * Math.cos(th)).addScaledVector(bb, R * Math.sin(th)));
    }
    const c = new THREE.CatmullRomCurve3(pts);
    add(new THREE.TubeGeometry(c, M * 2, wire, 8, false), PIRINC, 'Yay');
  }
  const SPA = V(0, 0.119, 0.145), SPB = V(0, 0.178, 0.353);
  {
    const ax = SPB.clone().sub(SPA).normalize();
    const a1 = SPA.clone().addScaledVector(ax, 0.014), b1 = SPB.clone().addScaledVector(ax, -0.014);
    spring(a1, b1, 0.0056, 30, 0.0011);
    // pirinç halka gözler (yay kancaları bunlara takılı)
    for (const e of [SPA, SPB]) {
      const tg = new THREE.TorusGeometry(0.0032, 0.001, 10, 28).rotateY(Math.PI / 2);
      add(tg, PIRINC, 'Yay gözü', { p: [e.x, e.y, e.z] });
    }
    // kuyruk ucundan göze inen seramik tırnak
    add(bone([TAIL.clone().add(V(0, 0.002, -0.004)), SPB.clone().add(V(0, 0, 0.003))], t => 0.0042 - 0.001 * t, { radial: 20 }), SERAMIK, 'Yay tırnağı üst');
    // uç kancaları (ince tel çubuk)
    for (const [p, q] of [[SPA, a1], [b1, SPB]]) add(bone([p, q], () => 0.0009, { steps: 4, capSeg: 4, radial: 10 }), PIRINC, 'Yay teli');
    // yay bağlantı tırnakları (seramik)
    add(bone([V(0, 0.096, 0.142), SPA.clone().add(V(0, -0.003, 0))], t => 0.0042 - 0.001 * t, { radial: 20 }), SERAMIK, 'Yay tırnağı');
  }

  // ---------- KABLO ----------
  {
    const pts = [
      SHTOP.clone().addScaledVector(dir, 0.01).add(V(0.008, 0.012, 0.004)),
      V(0.012, -0.07, 0.43), V(0.016, 0.0, 0.392), V(0.02, 0.07, 0.365), V(0.024, 0.115, 0.31),
      V(0.022, 0.12, 0.22), V(0.018, 0.118, 0.12), V(0.016, 0.125, 0.05), V(0.012, 0.15, 0.03), V(0.006, 0.172, 0.018),
    ];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 200, 0.0022, 12, false), KABLO, 'Kablo');
    // tabandan masaya inen kablo
    const pts2 = [V(0.0, 0.17, 0.02), V(0.0, 0.2, 0.012), V(0.01, 0.24, 0.003), V(0.05, 0.32, 0.0028), V(0.14, 0.42, 0.0028), V(0.3, 0.5, 0.0028)];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2, false, 'centripetal'), 120, 0.0024, 12, false), KABLO, 'Kablo masa');
    // kablo girişindeki kauçuk kovan
    add(bone([V(0, 0.15, 0.024), V(0, 0.185, 0.016)], t => 0.0052 - 0.0012 * t, { radial: 24 }), KAUCUK, 'Kablo kovanı');
  }

  // ---------- hata ayıklama: yakın plan kameraları ----------
  if (DEBUG) {
    const c1 = api.camera({ name: 'D1', fov: 22, p: [0.4, -0.2, 0.42], target: [0.064, 0.1, 0.33] });
    const c2 = api.camera({ name: 'D2', fov: 22, p: [0.25, -0.35, 0.55], target: [-0.06, -0.1, 0.43] });
    const c3 = api.camera({ name: 'D3', fov: 24, p: [0.3, -0.25, 0.2], target: [0.03, 0.05, 0.08] });
    [c1, c2, c3].forEach((c, i) => api.cut(i + 1, c));
  }
  // ---------- Dokunmatik kısma düğmesi ----------
  {
    const g = new THREE.SphereGeometry(0.012, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.35);
    add(g, { ...PIRINC, rough: 0.22 }, 'Kısma düğmesi', { p: [BX, BY - 0.07, 0.0255], rot: [-18, 0, 0] });
  }
}
