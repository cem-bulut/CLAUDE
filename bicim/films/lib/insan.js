// İnsan karakter kütüphanesi: gerçekçi oranlı, iskeletli ve deri bağlamalı (skinning) bir insan.
//
//   import { createHuman } from './lib/insan.js';
//   const h = createHuman(api, { name: 'Deniz', fps: 60 });
//   h.arm('L', 120, { raise: 20, forward: 40, elbow: 60 });   // anahtar kare
//   h.lookAt(60, 300, [2, 0, 1.6]);                            // göz + baş bakışı
//   h.finish(1, END);                                          // nefes, göz kırpma, sakkadlar
//
// Yapı (metre; karakter +X'e bakar, Z yukarı, ayaklar z = 0):
//   - Baş: elipsoit ve kapsüllerin yumuşak birleşiminden (smooth min) oluşan bir SDF heykel (kafatası,
//     alın, kaş kemeri, elmacık ve kemeri, çiğneme kası, çene, burun sırtı/ucu/kanatları, dudaklar,
//     göz çukurları). Ağ bu yüzeye ışın yürütmeyle oturtulur (yüz bandında ≈1,25 mm); ağız çizgisi,
//     filtrum, burun delikleri, nazolabiyal kıvrım gibi ince ayrıntılar ötelemeyle eklenir.
//     Dudaklar kendi malzemesiyle ayrı ağdır.
//   - Gözler: göz akı, lif dokulu iris, göz bebeği, kırıcı kornea, iç köşe (karünkül);
//     göz yarığı başta gerçek bir delik, kapak kenarı göz küresine sarılır.
//   - Göz kapakları: göze sarılan kabuk, kapak gölgesi ve kapak kenarından çıkan kirpikler;
//     kırpma ve bakışla birlikte iner.
//   - Kulaklar: sarmal kıvrım, antiheliks, konka çukuru, kulak memesi.
//   - Saç: saç çizgisi boyunca kırpılmış saç dibi katmanı + ≈22 bin deriye yatık şerit tel.
//     Kaşlar ve kirpikler de tel tel. İnce şeritlerde yansıma (specular) kısılır.
//   - Eller: avuç (tenar/hipotenar yastıkları, eklem sırtı); her parmak boğumlarında bükülen TEK
//     sürekli tüp (eklem kemiklerine deri bağlı), tırnaklar.
//   - Giysi: örgü kazak (yaka, manşet, etek kıvrımları, yuvarlak omuz başı), pantolon, deri bot.
//   - İskelet: pelvis → bel → göğüs → boyun → baş; omuz → dirsek → bilek; kalça → diz → ayak.
//     Kazak, kollar, pantolon, boyun ve parmaklar her karede doğrusal karışımlı deri bağlamayla (LBS)
//     kemiklere göre yeniden biçimlenir; baş ve botlar kemiklerine katı bağlıdır.
//   - Kol hedefleme: h.reach(L, f, nokta) omuz/dirsek açılarını sayısal olarak çözer.
import { rng, noise2 } from './doga.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const G = u => Math.exp(-u * u);
const DEG = Math.PI / 180;

/** Düğüm noktalarından düzgün eğri (Catmull-Rom, düzensiz aralık) */
function curve(pts) {
  const n = pts.length;
  return x => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (x - x0) / h;
    const m0 = i > 0 ? (y1 - pts[i - 1][1]) / (x1 - pts[i - 1][0]) * h : (y1 - y0);
    const m1 = i < n - 2 ? (pts[i + 2][1] - y0) / (pts[i + 2][0] - x0) * h : (y1 - y0);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  };
}

/* ============================================================
 *  Ağ yardımcıları
 * ============================================================ */
function newPM(api) { return new api.PM.PolyMesh([], []); }
function flipFaces(pm) { pm.faces = pm.faces.map(f => f.slice().reverse()); return pm; }
function mirrorY(pm) { for (const v of pm.verts) v.y = -v.y; return flipFaces(pm); }
function transformPM(pm, m) { for (const v of pm.verts) v.applyMatrix4(m); return pm; }
function appendPM(dst, src) { const b = dst.verts.length; dst.verts.push(...src.verts); for (const f of src.faces) dst.faces.push(f.map(i => i + b)); return b; }
/** Ağın yüzlerini dışa baktır: ortalama (yüz merkezi - ref) · normal > 0 olmalı */
function orientOutward(THREE, pm, ref) {
  let s = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  for (const f of pm.faces) {
    if (f.length < 3) continue;
    a.subVectors(pm.verts[f[1]], pm.verts[f[0]]); b.subVectors(pm.verts[f[2]], pm.verts[f[0]]); n.crossVectors(a, b);
    c.set(0, 0, 0); for (const i of f) c.add(pm.verts[i]); c.multiplyScalar(1 / f.length);
    s += n.dot(c.sub(typeof ref === 'function' ? ref(c) : ref));
  }
  if (s < 0) flipFaces(pm);
  return pm;
}

/**
 * Halka dizisinden boru/gövde örer. Her halka: { c (merkez), ex, ey (kesit eksenleri),
 * xf, xb (ön/arka yarı genişlik, ex boyunca), yh (yarı genişlik, ey boyunca), n (süper elips üssü) }.
 * capStart/capEnd: kutup köşesiyle kapat (merkezden eksen yönünde 'bulge' kadar dışarı).
 */
function loft(api, rings, { seg = 32, capStart = false, capEnd = false, bulge = 0, disp = null } = {}) {
  const { THREE } = api, pm = newPM(api);
  for (const R of rings) {
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = R.n || 2;
      const px = (c >= 0 ? R.xf : R.xb) * Math.sign(c) * Math.abs(c) ** (2 / n);
      const py = R.yh * Math.sign(s) * Math.abs(s) ** (2 / n);
      const v = R.c.clone().addScaledVector(R.ex, px).addScaledVector(R.ey, py);
      if (disp) disp(v, a, R);
      pm.verts.push(v);
    }
  }
  const nr = rings.length;
  for (let r = 0; r < nr - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * seg + i, b = r * seg + (i + 1) % seg;
    pm.faces.push([a, b, b + seg, a + seg]);
  }
  const axis = (i0, i1) => rings[i1].c.clone().sub(rings[i0].c).normalize();
  if (capStart) {
    const p = rings[0].c.clone().addScaledVector(axis(1, 0), bulge); const k = pm.verts.push(p) - 1;
    for (let i = 0; i < seg; i++) pm.faces.push([(i + 1) % seg, i, k]);
  }
  if (capEnd) {
    const p = rings[nr - 1].c.clone().addScaledVector(axis(nr - 2, nr - 1), bulge); const k = pm.verts.push(p) - 1, b = (nr - 1) * seg;
    for (let i = 0; i < seg; i++) pm.faces.push([b + i, b + (i + 1) % seg, k]);
  }
  // Yönelim: eksene göre dışa
  const centers = rings.map(r => r.c);
  orientOutward(THREE, pm, c => { let best = centers[0], d = 1e9; for (const q of centers) { const dd = q.distanceToSquared(c); if (dd < d) { d = dd; best = q; } } return best; });
  return pm;
}

/** Şerit (saç teli, kirpik): noktalar boyunca, genişliği uca doğru azalan dörtgen şerit */
function ribbon(THREE, pm, pts, w0, w1, side) {
  const b = pm.verts.length, n = pts.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = (w0 + (w1 - w0) * t) / 2;
    const tan = (i < n - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
    const s = side.clone().sub(tan.clone().multiplyScalar(side.dot(tan))).normalize().multiplyScalar(w);
    pm.verts.push(pts[i].clone().add(s), pts[i].clone().sub(s));
  }
  for (let i = 0; i < n - 1; i++) pm.faces.push([b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2]);
}

/** Ağdaki sınır kenar döngüleri (bir yüze ait kenarlar) */
function boundaryLoops(pm) {
  const cnt = new Map(), dir = new Map();
  for (const f of pm.faces) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a;
    cnt.set(k, (cnt.get(k) || 0) + 1); dir.set(k, [a, b]);
  }
  const next = new Map();
  for (const [k, c] of cnt) if (c === 1) { const [a, b] = dir.get(k); next.set(a, b); }
  const loops = [], seen = new Set();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = []; let v = s;
    while (v != null && !seen.has(v)) { seen.add(v); loop.push(v); v = next.get(v); }
    loops.push(loop);
  }
  return loops;   // her döngü, yüzlerdeki kenar yönünü izler (a → b)
}

/* ============================================================
 *  Baş: işaretli uzaklık alanıyla (SDF) heykel. Baş yerel koordinatları: x ön, y sol, z yukarı (metre).
 *  Kafatası, alın, elmacık, üst çene, çene hattı, çene ucu, burun, dudaklar, kaş kemeri ve boyun
 *  yumuşak birleşimle (smooth min) kaynaşır; göz çukurları oyulur, göz kapakları göz küresini sarar.
 *  Ağ, bu yüzeye ışın yürütmeyle (sphere tracing) oturtulur; ince ayrıntılar (ağız çizgisi, filtrum,
 *  burun delikleri, kapak kıvrımı) yüzey üzerinde ötelemeyle eklenir.
 * ============================================================ */
const sdEll = (x, y, z, c, r) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
  const k0 = Math.sqrt(px * px + py * py + pz * pz), k1 = Math.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2);
  return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
};
const sdCap = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);

export const EYE_X = 0.0712, EYE_Y = 0.0325, EYE_Z = 0.0015, EYE_R = 0.0121;
function headSDF(x, y, z) {
  // Alt yüz genişletme (alan bükmesi): yanak/çene bölgesi y'de ~6 mm dolgun; göz hizasında etkisiz
  { const a0 = Math.abs(y), w = 0.0065 * sm(a0, 0.022, 0.05) * sm(-z, 0.015, 0.05) * sm(x, -0.035, 0.015) * (1 - 0.5 * sm(-z, 0.10, 0.125)); y = Math.sign(y) * Math.max(0, a0 - w); }
  const ay = Math.abs(y);
  let d = sdEll(x, y, z, [-0.012, 0, 0.026], [0.097, 0.0752, 0.092]);                         // kafatası
  d = smin(d, sdEll(x, y, z, [0.020, 0, 0.022], [0.071, 0.0655, 0.058]), 0.02);                // alın
  d = smin(d, sdCap(x, ay, z, [0.079, 0.010, 0.0215], [0.072, 0.047, 0.0175], 0.0085, 0.0065), 0.012);   // kaş kemeri
  d = smin(d, sdEll(x, ay, z, [0.045, 0.047, -0.017], [0.025, 0.022, 0.016]), 0.018);          // elmacık
  d = smin(d, sdCap(x, ay, z, [0.042, 0.058, -0.013], [-0.006, 0.0645, -0.008], 0.0075, 0.0065), 0.016);  // elmacık kemeri (kulağa doğru)
  d = smin(d, sdEll(x, y, z, [0.036, 0, -0.040], [0.046, 0.036, 0.036]), 0.022);                // üst çene / yanak
  d = smin(d, sdCap(x, ay, z, [-0.017, 0.041, -0.020], [-0.012, 0.0375, -0.071], 0.0115, 0.012), 0.018);   // çene kolu
  d = smin(d, sdCap(x, ay, z, [-0.012, 0.0365, -0.072], [0.062, 0.0130, -0.1085], 0.0105, 0.0095), 0.03);  // çene hattı
  d = smin(d, sdEll(x, y, z, [0.0735, 0, -0.1060], [0.0170, 0.0185, 0.0170]), 0.016);            // çene ucu
  d = smin(d, sdEll(x, y, z, [0.054, 0, -0.070], [0.030, 0.026, 0.025]), 0.018);                // ağız çıkıntısı
  d = smin(d, sdCap(x, ay, z, [0.036, 0.036, -0.036], [0.016, 0.034, -0.078], 0.0165, 0.0150), 0.028);   // yanak dolgunluğu / çiğneme kası
  d = smin(d, sdCap(x, y, z, [0.060, 0, -0.106], [0.010, 0, -0.112], 0.0120, 0.0140), 0.022);            // çene altı
  d = smin(d, sdEll(x, y, z, [0.0800, 0, -0.0660], [0.0062, 0.0226, 0.0050]), 0.007);         // üst dudak
  d = smin(d, sdEll(x, y, z, [0.0790, 0, -0.0774], [0.0068, 0.0198, 0.0058]), 0.007);         // alt dudak
  d = smin(d, sdCap(x, y, z, [0.0815, 0, 0.0065], [0.0990, 0, -0.0330], 0.0060, 0.0084), 0.009);        // burun sırtı
  d = smin(d, sdEll(x, y, z, [0.0990, 0, -0.0385], [0.0094, 0.0096, 0.0086]), 0.007);          // burun ucu
  d = smin(d, sdEll(x, ay, z, [0.0880, 0.0130, -0.0442], [0.0074, 0.0060, 0.0058]), 0.009);   // burun kanatları
  d = smin(d, sdEll(x, y, z, [0.0910, 0, -0.0465], [0.0080, 0.0050, 0.0040]), 0.005);          // kolumella
  d = smin(d, sdCap(x, y * 1.04, z, [-0.020, 0, -0.060], [-0.010, 0, -0.26], 0.048, 0.053), 0.026);       // boyun
  d = smax(d, -sdEll(x, ay, z, [0.090, EYE_Y, EYE_Z + 0.001], [0.0175, 0.0172, 0.0128]), 0.009);          // göz çukuru
  d = smin(d, Math.hypot(x - EYE_X, ay - EYE_Y, z - EYE_Z) - (EYE_R + 0.0017), 0.0045);          // kapaklar göze sarılır
  return d;
}
/** İnce ayrıntılar (+x yönünde, metre) */
function detailDisp(y, z) {
  const ay = Math.abs(y);
  let d = 0;
  d -= 0.0016 * G((z - mouthLine(ay)) / 0.0010) * sm(MOUTH_HW + 0.002 - ay, 0, 0.005);         // ağız çizgisi
  d -= 0.0012 * G((ay - MOUTH_HW) / 0.0025) * G((z - MOUTH_Z) / 0.003);                        // ağız köşeleri
  d -= 0.0009 * G(y / 0.0030) * G((z + 0.0565) / 0.0045);                                       // filtrum oluğu
  d += 0.0005 * G((ay - 0.0046) / 0.0016) * G((z + 0.0565) / 0.0050);                           // filtrum sırtları
  d -= 0.0030 * G((ay - 0.0078) / 0.0028) * G((z + 0.0494) / 0.0018);                           // burun delikleri
  d -= 0.0012 * G((ay - 0.0215) / 0.0020) * G((z + 0.0430) / 0.0055);                           // kanat oluğu
  const nlY = 0.0225 + (-0.046 - z) * 0.30;
  d -= 0.0011 * G((ay - nlY) / 0.0040) * sm(-z, 0.046, 0.052) * (1 - sm(-z, 0.070, 0.079));     // nazolabiyal
  d -= 0.0010 * G((ay - (EYE_Y + 0.001)) / 0.012) * G((z - (EYE_Z + 0.0112)) / 0.0018);         // üst kapak kıvrımı
  d -= 0.0008 * G((ay - (EYE_Y - 0.003)) / 0.010) * G((z - (EYE_Z - 0.0112)) / 0.0030);         // göz altı
  d -= 0.0012 * G(y / 0.016) * G((z + 0.0885) / 0.0040);                                         // dudak altı çukuru
  return d;
}

/** Işın yürütme: a noktasından dir yönünde, 'from' uzaklığından içeri doğru ilk yüzey */
function march(ax, ay_, az, dx, dy, dz, from = 0.22) {
  let t = from;
  for (let i = 0; i < 200 && t > 0; i++) {
    const d = headSDF(ax + dx * t, ay_ + dy * t, az + dz * t);
    if (d < 2e-5) break;
    t -= Math.max(d * 0.7, 1e-5);
  }
  return Math.max(t, 0);
}
/** Ön yüzde (y, z) için yüzey x'i (ayrıntılar dahil) */
function frontX(y, z) { return march(0, y, z, 1, 0, 0, 0.2) + detailDisp(y, z); }
function sideY(x, z) { return march(x, 0, z, 0, 1, 0, 0.2); }

// Göz yarığı (badem): yarı genişlik, üst ve alt kapak eğrileri
const EYE_HW = 0.0140;
const eyeU = ay => (ay - EYE_Y) / EYE_HW;                     // -1 iç köşe … +1 dış köşe
const lidTop = ay => { const u = clamp(eyeU(ay), -1, 1); return EYE_Z + 0.0047 * Math.sqrt(1 - u * u) * (1 - 0.2 * u) + 0.0010 * u; };
const lidBot = ay => { const u = clamp(eyeU(ay), -1, 1); return EYE_Z - 0.0035 * Math.sqrt(1 - u * u) * (1 + 0.12 * u) + 0.0010 * u; };
const inEye = (ay, z) => Math.abs(eyeU(ay)) < 1 && z < lidTop(ay) && z > lidBot(ay);

// Dudaklar: üst kenar (kupid yayı), ağız çizgisi, alt kenar
const MOUTH_Z = -0.0712, MOUTH_HW = 0.0236;
const lipTopZ = ay => { const u = Math.min(1, ay / MOUTH_HW); return MOUTH_Z + 0.0098 * (1 - u * u) ** 0.65 - 0.0011 * G(ay / 0.0028) + 0.0004 * G((ay - 0.0058) / 0.004); };
const lipBotZ = ay => { const u = Math.min(1, ay / MOUTH_HW); return MOUTH_Z - 0.0118 * (1 - u * u) ** 0.6; };
const mouthLine = ay => MOUTH_Z - 0.0005 * (ay / MOUTH_HW) ** 2 + 0.0004 * G(ay / 0.004);
const inLips = (ay, z) => ay < MOUTH_HW && z < lipTopZ(ay) && z > lipBotZ(ay);

const HEAD_TOP_Z = 0.1175;
function buildHeadMesh(api) {
  const { THREE } = api, pm = newPM(api);
  // Yatay halkalar (sabit z, eksenden dışa ışın): alın → yüz bandı (yoğun) → çene altı → boyun başı
  const zs = [];
  for (let z = 0.045; z > 0.032; z -= 0.003) zs.push(z);
  for (let z = 0.032; z > -0.097; z -= 0.00125) zs.push(z);
  for (let z = -0.097; z >= -0.1601; z -= 0.0025) zs.push(z);
  const SEG = 184, ths = [];
  for (let i = 0; i < SEG; i++) { const u = -1 + 2 * i / SEG; ths.push(Math.PI * (0.40 * u + 0.60 * u * u * u)); }
  const AX = -0.008;
  const rows = [];
  for (const z of zs) {
    const row = [];
    for (const th of ths) {
      const c = Math.cos(th), s = Math.sin(th);
      const t = march(AX, 0, z, c, s, 0, 0.22);
      const v = new THREE.Vector3(AX + c * t, s * t, z);
      if (v.x > 0.03) v.x += detailDisp(v.y, v.z) * sm(c, 0.3, 0.7);
      row.push(v);
    }
    rows.push(row);
  }
  // Tepe kapağı: üst halkadan kutba doğru küresel ışınlar
  const CC = new THREE.Vector3(-0.012, 0, 0.012), capRows = 26;
  const top = rows[0];
  const capDirs = top.map(v => v.clone().sub(CC).normalize());
  const cap = [];
  for (let k = capRows - 1; k >= 1; k--) {
    const row = [];
    for (const d0 of capDirs) {
      const e0 = Math.asin(d0.z), az = Math.atan2(d0.y, d0.x), e = e0 + (Math.PI / 2 - e0) * k / capRows;
      const dx = Math.cos(e) * Math.cos(az), dy = Math.cos(e) * Math.sin(az), dz = Math.sin(e);
      const t = march(CC.x, CC.y, CC.z, dx, dy, dz, 0.22);
      row.push(new THREE.Vector3(CC.x + dx * t, CC.y + dy * t, CC.z + dz * t));
    }
    cap.push(row);
  }
  const allRows = [...cap, ...rows];
  for (const r of allRows) pm.verts.push(...r);
  const nz = allRows.length;
  for (let r = 0; r < nz - 1; r++) for (let i = 0; i < SEG; i++) {
    const a = r * SEG + i, b = r * SEG + (i + 1) % SEG;
    pm.faces.push([a, a + SEG, b + SEG, b]);
  }
  const tp = march(CC.x, CC.y, CC.z, 0, 0, 1, 0.22);
  const pole = pm.verts.push(new THREE.Vector3(CC.x, 0, CC.z + tp)) - 1;
  for (let i = 0; i < SEG; i++) pm.faces.push([pole, i, (i + 1) % SEG]);
  orientOutward(THREE, pm, new THREE.Vector3(-0.01, 0, -0.01));

  // Yüz bölgeleri: göz deliği (yüzleri sil), dudaklar (ayrı ağ)
  const faceC = f => { let y = 0, z = 0, x = 0; for (const i of f) { x += pm.verts[i].x; y += pm.verts[i].y; z += pm.verts[i].z; } return [x / f.length, y / f.length, z / f.length]; };
  const skinFaces = [], lipFaces = [];
  for (const f of pm.faces) {
    const [x, y, z] = faceC(f);
    if (x > 0.04 && inEye(Math.abs(y), z)) continue;
    if (x > 0.04 && inLips(Math.abs(y), z)) lipFaces.push(f); else skinFaces.push(f);
  }
  pm.faces = skinFaces;
  // Sınır köşelerini eğrilere oturt (merdiven basamağı görünmesin), sonra yüzeye yeniden yansıt
  const eyeBoundary = new Set(), lipBoundary = new Set();
  for (const loop of boundaryLoops(pm)) {
    const v0 = pm.verts[loop[0]];
    if (v0.x > 0.04 && Math.abs(Math.abs(v0.y) - EYE_Y) < 0.025 && Math.abs(v0.z - EYE_Z) < 0.02) loop.forEach(i => eyeBoundary.add(i));
  }
  const lipPM = newPM(api); lipPM.verts = pm.verts; lipPM.faces = lipFaces;
  for (const loop of boundaryLoops(lipPM)) loop.forEach(i => lipBoundary.add(i));
  for (const i of eyeBoundary) {
    const v = pm.verts[i], ay = Math.abs(v.y);
    const u = clamp(eyeU(ay), -0.999, 0.999);
    v.y = Math.sign(v.y) * (EYE_Y + u * EYE_HW);
    const a2 = Math.abs(v.y);
    v.z = v.z > (lidTop(a2) + lidBot(a2)) / 2 ? lidTop(a2) : lidBot(a2);
    v.x = frontX(v.y, v.z);
  }
  for (const i of lipBoundary) {
    const v = pm.verts[i], ay = Math.abs(v.y);
    if (ay >= MOUTH_HW - 0.0008) { v.y = Math.sign(v.y) * (MOUTH_HW - 0.0004); v.z = MOUTH_Z; }
    else v.z = v.z > mouthLine(ay) ? lipTopZ(ay) : lipBotZ(ay);
    v.x = frontX(v.y, v.z);
  }
  return { pm, lipFaces, eyeBoundary };
}

/* ============================================================
 *  Kulak (kulak yerel: u yukarı, v arkaya, w dışa)
 * ============================================================ */
function buildEar(api) {
  const { THREE } = api, pm = newPM(api);
  const NA = 56, NR = 18;
  const outline = a => {        // a: 0 = üst, artı yönde arkaya → alta → öne
    const top = 0.031, bot = 0.030, back = 0.0185, front = 0.010;
    const ca = Math.cos(a), sa = Math.sin(a);
    const u = ca > 0 ? top * ca : bot * ca * (1 - 0.25 * sa * sa);
    const v = sa > 0 ? back * sa * (1 - 0.18 * Math.max(0, -ca)) : front * sa;
    return [u + 0.002, v - 0.001];
  };
  const c0 = [-0.003, 0.002];
  for (let r = 0; r <= NR; r++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, rho = r / NR;
    const [ou, ov] = outline(a);
    const u = c0[0] + (ou - c0[0]) * rho, v = c0[1] + (ov - c0[1]) * rho;
    const frontSide = sm(-Math.sin(a), 0.2, 0.7);          // öndeki bağlantı bölgesi
    const lobe = sm(-Math.cos(a), 0.55, 0.85);               // alt (kulak memesi)
    let w = 0;
    w -= 0.0070 * (1 - sm(rho, 0.35, 0.6)) * (1 - lobe) * (1 - 0.5 * frontSide);           // konka çukuru
    w += 0.0026 * G((rho - 0.66) / 0.08) * (1 - lobe) * (1 - frontSide);                   // antiheliks
    w -= 0.0012 * G((rho - 0.82) / 0.05) * (1 - lobe) * (1 - frontSide);                   // skafa
    w += 0.0034 * G((rho - 0.94) / 0.05) * (1 - frontSide * 0.8);                           // heliks kıvrımı
    w -= 0.0015 * sm(rho, 0.97, 1.0) * (1 - frontSide);                                     // kıvrık kenar içe
    w += 0.0025 * G((Math.sin(a) + 0.95) / 0.12) * G((rho - 0.55) / 0.2) * (1 - lobe);    // tragus
    w += 0.0010 * lobe;
    pm.verts.push(new THREE.Vector3(v, w + 0.004 * rho, u));      // (x=v geri, y=w dış, z=u yukarı)
  }
  for (let r = 0; r < NR; r++) for (let i = 0; i < NA; i++) {
    const a = r * NA + i, b = r * NA + (i + 1) % NA;
    pm.faces.push([a, b, b + NA, a + NA]);
  }
  orientOutward(THREE, pm, v => v.clone().setY(v.y - 0.02));
  return pm;
}

/* ============================================================
 *  El (sol el yereli: bilek orijin, parmaklar -z, avuç -y, başparmak +x)
 * ============================================================ */
const FINGERS = [
  { name: 'İşaret', x: 0.0285, z: -0.092, splay: 7, len: [0.044, 0.026, 0.021], r: [0.0098, 0.0086, 0.0076, 0.0068] },
  { name: 'Orta', x: 0.0095, z: -0.0955, splay: 0, len: [0.048, 0.030, 0.023], r: [0.0102, 0.0090, 0.0079, 0.0070] },
  { name: 'Yüzük', x: -0.0095, z: -0.0935, splay: -6, len: [0.045, 0.028, 0.022], r: [0.0096, 0.0084, 0.0074, 0.0066] },
  { name: 'Serçe', x: -0.0265, z: -0.0870, splay: -14, len: [0.035, 0.021, 0.019], r: [0.0085, 0.0074, 0.0066, 0.0060] },
];
/* ============================================================
 *  Ana kurucu
 * ============================================================ */
export const SKIN_TONES = { açık: '#e2b59a', buğday: '#c99272', esmer: '#9a6448', koyu: '#5e3a2a' };

export function createHuman(api, opt = {}) {
  const { THREE } = api;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const name = opt.name || 'İnsan', fps = opt.fps || 60;
  const rand = rng(opt.seed || 7);
  const skinCol = opt.skin || SKIN_TONES.buğday;
  const C = {
    skin: skinCol, lips: opt.lips || '#b3655c', hair: opt.hair || '#2a1b12', hair2: opt.hair2 || '#3a2618', brows: opt.brows || '#1a100a',
    iris: opt.iris || '#5b3a1f', iris2: opt.iris2 || '#8a6236', limbal: '#24170e', sclera: '#cbbdb0',
    sweater: opt.sweater || '#3f4c5e', sweaterSheen: opt.sweaterSheen || '#a9b8cc', trousers: opt.trousers || '#2a2e36', boots: opt.boots || '#4a2e1c', sole: '#1d1712',
  };
  const skinMat = { color: C.skin, rough: 0.6, specular: 0.55, sheen: 0.1, sheenColor: '#ffe6da', sheenRough: 0.5, subsurface: 0.6, subsurfaceColor: '#e8503a' };

  /* ---------- İskelet (dinlenme duruşu: hafif A, kollar 10° açık) ---------- */
  const root = api.empty({ name });
  const bones = {}, restW = {};
  const bone = (key, parentKey, wp) => {
    const par = parentKey ? bones[parentKey] : root, pw = parentKey ? restW[parentKey] : V(0, 0, 0);
    const o = api.empty({ name: `${name} ${key}`, parent: par, p: wp.clone().sub(pw).toArray() });
    bones[key] = o; restW[key] = wp.clone(); return o;
  };
  const ARM_D = side => V(0, side * Math.sin(10 * DEG), -Math.cos(10 * DEG));
  const SH = side => V(-0.005, side * 0.162, 1.395), UA = 0.29, FA = 0.255;
  bone('pelvis', null, V(0, 0, 0.98));
  bone('spine', 'pelvis', V(0, 0, 1.12));
  bone('chest', 'spine', V(0, 0, 1.30));
  bone('neck', 'chest', V(-0.01, 0, 1.49));
  bone('head', 'neck', V(-0.005, 0, 1.585));
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const sh = SH(s), el = sh.clone().addScaledVector(ARM_D(s), UA), wr = el.clone().addScaledVector(ARM_D(s), FA);
    bone('upperArm.' + L, 'chest', sh); bone('forearm.' + L, 'upperArm.' + L, el); bone('hand.' + L, 'forearm.' + L, wr);
    bone('thigh.' + L, 'pelvis', V(0, s * 0.095, 0.93)); bone('shin.' + L, 'thigh.' + L, V(0.005, s * 0.098, 0.50)); bone('foot.' + L, 'shin.' + L, V(-0.005, s * 0.1, 0.085));
  }
  root.updateWorldMatrix(true, true);
  const boneList = Object.keys(bones), boneIdx = Object.fromEntries(boneList.map((k, i) => [k, i]));
  const restInv = boneList.map(k => bones[k].matrixWorld.clone().invert());
  const skinObjs = boneList.map(k => bones[k]);
  /** Yalnız deri bağlama için ek kemik (parmak eklemleri gibi): dinlenme matrisi şu anki dünya matrisidir */
  const addSkinBone = (key, obj) => { root.updateWorldMatrix(true, true); boneIdx[key] = skinObjs.length; skinObjs.push(obj); restInv.push(obj.matrixWorld.clone().invert()); };

  /* ---------- Deri bağlama ---------- */
  const skinned = [];
  const addSkinned = (pm, weightFn, matOpt) => {
    const binds = pm.verts.map(v => { const w = weightFn(v); let t = 0; for (const [, x] of w) t += x; return w.filter(([, x]) => x > 1e-4).map(([b, x]) => [boneIdx[b], x / t]); });
    const m = api.meshFrom(pm, matOpt);
    skinned.push({ m, binds });
    return m;
  };
  const skinnedRaw = (pm, wlist, matOpt) => {
    const binds = wlist.map(w => { let t = 0; for (const [, x] of w) t += x; return w.filter(([, x]) => x > 1e-4).map(([b, x]) => [boneIdx[b], x / t]); });
    const m = api.meshFrom(pm, matOpt); skinned.push({ m, binds }); return m;
  };
  const mix = (a, b, t) => t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]];
  const merge = (...lists) => { const m = new Map(); for (const [l, k] of lists) for (const [b, w] of l) m.set(b, (m.get(b) || 0) + w * k); return [...m]; };
  const rigid = (pm, boneKey, matOpt, offset = null) => {
    const bw = restW[boneKey];
    for (const v of pm.verts) v.sub(bw);
    const o = api.meshFrom(pm, { ...matOpt, parent: offset || bones[boneKey] });
    return o;
  };

  /* ---------- Baş ---------- */
  const HC = V(0.004, 0, 1.632);                    // baş merkezi (dünya, dinlenme)
  const headLocal = api.empty({ name: name + ' Baş Yereli', parent: bones.head, p: HC.clone().sub(restW.head).toArray() });
  const local = (pm, parent, matOpt) => api.meshFrom(pm, { ...matOpt, parent });
  const { pm: headPM, lipFaces, eyeBoundary } = buildHeadMesh(api);

  // Göz merkezleri ve kapak kenarlarının göze sarılması (kapak kalınlığı)
  const eyeC = s => V(EYE_X, s * EYE_Y, EYE_Z);
  const insetMap = new Map();
  {
    const loops = boundaryLoops(headPM).filter(l => eyeBoundary.has(l[0]));
    const add = [];
    for (const loop of loops) {
      const s = Math.sign(headPM.verts[loop[0]].y), ec = eyeC(s);
      const ins = loop.map(i => {
        const v = headPM.verts[i], d = ec.clone().sub(v).normalize();
        const p = v.clone().addScaledVector(d, 0.0028);
        return headPM.verts.push(ec.clone().add(p.sub(ec).normalize().multiplyScalar(EYE_R + 0.0006))) - 1;
      });
      for (let k = 0; k < loop.length; k++) {
        const a = loop[k], b = loop[(k + 1) % loop.length], a2 = ins[k], b2 = ins[(k + 1) % loop.length];
        add.push([b, a, a2, b2]);
        insetMap.set(a, a2);
      }
    }
    headPM.faces.push(...add);
  }
  local(headPM, headLocal, { name: name + ' Baş', ...skinMat, smooth: true });
  const lipPM = newPM(api); lipPM.verts = headPM.verts.map(v => v.clone());
  lipPM.faces = lipFaces;
  // Kullanılmayan köşeleri at
  { const used = new Map(), vs = []; lipPM.faces = lipPM.faces.map(f => f.map(i => { if (!used.has(i)) { used.set(i, vs.length); vs.push(lipPM.verts[i]); } return used.get(i); })); lipPM.verts = vs; }
  local(lipPM, headLocal, { name: name + ' Dudaklar', ...skinMat, color: C.lips, rough: 0.45, clearcoat: 0.06, clearcoatRough: 0.3, subsurface: 0.75 });

  // Gözler
  const eyes = [], lids = [];
  for (const s of [1, -1]) {
    const ec = eyeC(s);
    const eye = api.empty({ name: name + ' Göz', parent: headLocal, p: ec.toArray() });
    {
      // Göz akı: önünde iris açıklığı olan küre (kutup +x), kenara doğru hafif kızarıklık için iki ton
      const sc = newPM(api), NA = 40, NB = 28, a0 = Math.asin(0.0058 / EYE_R) - 0.5 * DEG;
      for (let j = 0; j <= NB; j++) for (let i = 0; i < NA; i++) {
        const al = a0 + (Math.PI - a0) * j / NB, be = i / NA * Math.PI * 2;
        sc.verts.push(V(Math.cos(al) * EYE_R, Math.sin(al) * Math.cos(be) * EYE_R, Math.sin(al) * Math.sin(be) * EYE_R));
      }
      for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) { const q = j * NA + i, r2 = j * NA + (i + 1) % NA; sc.faces.push([q, r2, r2 + NA, q + NA]); }
      orientOutward(THREE, sc, V(0, 0, 0));
      local(sc, eye, { name: name + ' Göz Akı', color: C.sclera, rough: 0.28, subsurface: 0.55, subsurfaceColor: '#ff8a7a', smooth: true });
    }
    // İris: lifli disk (radyal sırtlar), dış halka koyu, göz bebeği
    const ir = 0.0058, ix = Math.sqrt(EYE_R * EYE_R - ir * ir);
    const capX = rr => ix - 0.0002 + 0.0006 * (rr / ir) ** 2;   // iris: göz akı açıklığının hemen arkasında, merkezi hafif çukur
    const iris = newPM(api), NI = 72, NRI = 8;
    for (let r = 0; r <= NRI; r++) for (let i = 0; i < NI; i++) {
      const a = i / NI * Math.PI * 2, rr = 0.0019 + (ir - 0.0019) * r / NRI;
      const fib = 0.00012 * Math.sin(i * 7.3 + r) * Math.sin(r / NRI * Math.PI) + 0.00008 * noise2(i * 0.7, r * 1.3, 3);
      iris.verts.push(V(capX(rr) + fib, Math.cos(a) * rr, Math.sin(a) * rr));
    }
    for (let r = 0; r < NRI; r++) for (let i = 0; i < NI; i++) { const a = r * NI + i, b = r * NI + (i + 1) % NI; iris.faces.push([a, b, b + NI, a + NI]); }
    orientOutward(THREE, iris, V(-0.01, 0, 0));
    local(iris, eye, { name: name + ' İris', color: C.iris, rough: 0.55, sheen: 0.4, sheenColor: C.iris2, smooth: true });
    api.mesh('torus', { name: name + ' Limbus', parent: eye, params: { major: ir - 0.0002, minor: 0.00045, majorSeg: 48, minorSeg: 6 }, p: [ix + 0.0001, 0, 0], rot: [0, 90, 0], color: C.limbal, rough: 0.6 });
    api.mesh('cylinder', { name: name + ' Göz Bebeği', parent: eye, params: { radius: 0.0021, depth: 0.0003, vertices: 24 }, p: [capX(0.0021) + 0.00012, 0, 0], rot: [0, 90, 0], color: '#020202', rough: 1, specular: 0 });
    api.mesh('uvsphere', { name: name + ' Kornea', parent: eye, params: { radius: 0.0079, segments: 32, rings: 16 }, p: [EYE_R - 0.0058, 0, 0], color: '#000000', rough: 0.02, clearcoat: 1, clearcoatRough: 0.02, opacity: 0.08, castShadow: false });
    // Karünkül (iç köşe), göz yaşı çizgisi
    const inner = V(frontX(EYE_Y - EYE_HW + 0.0012, EYE_Z) - 0.0025, s * (EYE_Y - EYE_HW + 0.0014), EYE_Z - 0.0004);
    api.mesh('uvsphere', { name: name + ' Karünkül', parent: headLocal, params: { radius: 1, segments: 12, rings: 8 }, p: inner.toArray(), s: [0.0018, 0.0016, 0.0022], color: '#d98a86', rough: 0.25, clearcoat: 0.6, subsurface: 0.8, subsurfaceColor: '#ff6a5a', smooth: true });
    eyes.push({ s, eye, center: ec });
  }

  // Üst göz kapağı kabuğu (kırpma) ve kirpikler — kapak kenarı açıklığın üst sınırında saklanır
  const upperElev = ay => Math.atan2(lidTop(ay) - EYE_Z, 0.0101);
  const lashPM = newPM(api);
  for (const e of eyes) {
    const pivot = api.empty({ name: name + ' Göz Kapağı', parent: headLocal, p: e.center.toArray() });
    const lid = newPM(api), NA = 28, NE = 10, R = EYE_R + 0.00035;
    const e0 = upperElev(EYE_Y) + 0.5 * DEG;
    for (let j = 0; j <= NE; j++) for (let i = 0; i <= NA; i++) {
      const az = (-62 + 124 * i / NA) * DEG, el = e0 + j / NE * 80 * DEG;
      const rr = R + (j === 0 ? 0.0004 : 0);
      lid.verts.push(V(Math.cos(el) * Math.cos(az) * rr, Math.cos(el) * Math.sin(az) * rr, Math.sin(el) * rr));
    }
    for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; lid.faces.push([a, a + 1, a + NA + 2, a + NA + 1]); }
    orientOutward(THREE, lid, V(0, 0, 0));
    const lidMesh = local(lid, pivot, { name: name + ' Üst Kapak', ...skinMat, smooth: true });
    // Kirpikler: kapak kenarı eğrisinden (lidTop) öne ve yukarı kıvrılan teller; ortada ve dışta uzun, 2–3 sıra
    const lp = newPM(api), lr = rng(e.s > 0 ? 41 : 43);
    for (let i = 0; i < 150; i++) {
      const u = -0.92 + 1.84 * lr(), ay = EYE_Y + u * EYE_HW;
      const z = lidTop(ay) + 0.0002 + 0.0003 * lr(), x = frontX(ay, z) - 0.0007;
      const base = V(x, e.s * ay, z).sub(e.center);
      const out = V(1, e.s * 0.35 * u, 0).normalize(), up = V(0, 0, 1);
      const L = (0.0055 + 0.0035 * Math.sin((u + 1) / 2 * Math.PI) + 0.0012 * u) * (0.75 + 0.45 * lr());
      const pts = [];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        pts.push(base.clone().addScaledVector(out, L * (0.9 * t - 0.15 * t * t)).addScaledVector(up, L * (0.05 * t + 0.5 * t * t)).add(V(0, (lr() - 0.5) * 0.0008 * t, 0)));
      }
      ribbon(THREE, lp, pts, 0.00024, 0.00004, V(0, 0, 1));
    }
    // Kapak gölgesi: göz küresinin üstüne düşen yumuşak gölge (kapakla birlikte iner)
    for (const [d0, d1, op] of [[7, 0, 0.30], [16, 7, 0.14]]) {
      const sh = newPM(api), NA2 = 24;
      for (const el of [e0 - d0 * DEG, e0 - d1 * DEG]) for (let i = 0; i <= NA2; i++) {
        const az = (-60 + 120 * i / NA2) * DEG, rr = EYE_R + 0.00012;
        sh.verts.push(V(Math.cos(el) * Math.cos(az) * rr, Math.cos(el) * Math.sin(az) * rr, Math.sin(el) * rr));
      }
      for (let i = 0; i < NA2; i++) sh.faces.push([i, i + 1, i + NA2 + 2, i + NA2 + 1]);
      orientOutward(THREE, sh, V(0, 0, 0));
      local(sh, pivot, { name: name + ' Kapak Gölgesi', color: '#2a1410', rough: 1, specular: 0, opacity: op, castShadow: false });
    }
    local(lp, pivot, { name: name + ' Üst Kirpikler', color: '#050302', rough: 0.6, specular: 0.1, castShadow: false });
    lids.push({ s: e.s, pivot, lidMesh });
    // Alt kirpikler (sabit, kısa)
    const lr2 = rng(e.s > 0 ? 51 : 53);
    for (let i = 0; i < 30; i++) {
      const u = i / 29, ay = EYE_Y - EYE_HW * 0.8 + EYE_HW * 1.75 * u;
      const z = lidBot(ay) - 0.0003, x = frontX(ay, z) - 0.0006;
      const base = V(x, e.s * ay, z), L = 0.0022 * (0.5 + 0.7 * Math.sin(u * Math.PI)) * (0.8 + 0.4 * lr2());
      const pts = [0, 1, 2, 3].map(k => base.clone().add(V(L * k / 3 * 0.9, e.s * L * 0.3 * (u - 0.4) * k / 3, -L * 0.45 * (k / 3) ** 1.4)));
      ribbon(THREE, lashPM, pts, 0.00016, 0.00003, V(0, 0, 1));
    }
  }
  local(lashPM, headLocal, { name: name + ' Alt Kirpikler', color: '#1c130c', rough: 0.6, specular: 0.1, castShadow: false });

  // Kaşlar: kaş kemeri üzerinde kıl kıl, iç uçta dikey, dışa doğru yatık
  {
    const bp = newPM(api), br = rng(61);
    for (const s of [1, -1]) for (let i = 0; i < 1600; i++) {
      const u = br(), ay = 0.0135 + 0.040 * u;
      const zc = 0.0172 + 0.0060 * Math.sin(Math.min(1, u / 0.72) * Math.PI * 0.62) - 0.004 * sm(u, 0.72, 1) ;
      const th = (0.0072 * (1 - u) + 0.0028 * u);
      const z = zc + (br() - 0.5) * th;
      if (br() > 0.35 + 0.65 * (1 - Math.abs((z - zc) / th) * 1.6)) continue;
      const p0 = V(frontX(ay, z) + 0.00025, s * ay, z);
      const nrm = V(frontX(ay, z) - frontX(ay + 0.001, z), 0, 0).normalize();
      void nrm;
      const ang = (78 - 70 * sm(u, 0.05, 0.45)) * DEG + (br() - 0.5) * 0.35;      // dikey → yatay
      const dir = V(0, s * Math.cos(ang), Math.sin(ang)), L = 0.0055 + 0.0035 * br();
      const pts = [];
      for (let k = 0; k <= 3; k++) {
        const t = k / 3, q = p0.clone().addScaledVector(dir, L * t);
        q.x = frontX(Math.abs(q.y), q.z) + 0.00025 + 0.0004 * t * t;
        pts.push(q);
      }
      ribbon(THREE, bp, pts, 0.00030, 0.00007, V(1, 0, 0).cross(dir).normalize().add(V(0.35, 0, 0)));   // deriye yatık şerit
    }
    local(bp, headLocal, { name: name + ' Kaşlar', color: C.brows, rough: 0.75, specular: 0.05, sheen: 0.2, sheenColor: '#3a2618', castShadow: false });
  }

  // Kulaklar
  for (const s of [1, -1]) {
    const ear = buildEar(api);
    const m = new THREE.Matrix4().compose(V(-0.012, s * (sideY(-0.012, -0.013) + 0.0025), -0.013), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * -14 * DEG, 0, s * 5 * DEG)), V(1, 1, 1));
    if (s < 0) mirrorY(ear);
    transformPM(ear, m);
    local(ear, headLocal, { name: name + ' Kulak', ...skinMat, smooth: true, mods: [{ type: 'solidify', thickness: 0.0028 }] });
  }

  // Saç: kafa derisi kabuğu + şerit teller
  {
    // Saç bölgesi yumuşak sınırla: m > 0 içeride; kabuk kalınlığı sınırda sıfıra iner (basamak olmaz)
    const hairM = (x, y, z) => {
      const ay = Math.abs(y);
      const frontLine = 0.060 - 0.010 * sm(ay, 0.02, 0.055) + 0.005 * G((ay - 0.047) / 0.01);
      const sideLine = 0.024 - 0.058 * sm(-x, 0.0, 0.07) - 0.04 * sm(-x, 0.06, 0.095);
      let m = x > 0.03 ? z - frontLine : z - sideLine;
      if (x > 0.0 && x <= 0.03) m = z - (sideLine + (frontLine - sideLine) * sm(x, 0.0, 0.03));
      if (ay > 0.04) { const e = Math.hypot((x + 0.013) / 0.026, (z + 0.008) / 0.030); m = Math.min(m, (e - 1) * 0.02); }   // kulak çevresi açık
      return m;
    };
    const hairRegion = (x, y, z) => hairM(x, y, z) > 0.016;
    // Yarıçap tablosu (merkezden yön → yüzey uzaklığı), telleri yüzeye yapıştırmak için
    const ctr = V(-0.004, 0, -0.005);
    const NAZ = 180, NEL = 90, tab = new Float32Array(NAZ * NEL), cnt = new Uint16Array(NAZ * NEL);
    const dirIdx = d => { const az = Math.atan2(d.y, d.x), el = Math.asin(clamp(d.z, -1, 1)); return [clamp(Math.floor((az + Math.PI) / (2 * Math.PI) * NAZ), 0, NAZ - 1), clamp(Math.floor((el + Math.PI / 2) / Math.PI * NEL), 0, NEL - 1)]; };
    for (const v of headPM.verts) { if (v.z < -0.045) continue; const d = v.clone().sub(ctr), r = d.length(); d.normalize(); const [i, j] = dirIdx(d); tab[j * NAZ + i] = Math.max(tab[j * NAZ + i], r); cnt[j * NAZ + i]++; }
    for (let pass = 0; pass < 6; pass++) for (let j = 0; j < NEL; j++) for (let i = 0; i < NAZ; i++) {
      const k = j * NAZ + i; if (cnt[k]) continue;
      let s = 0, n = 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = (i + di + NAZ) % NAZ, jj = clamp(j + dj, 0, NEL - 1), kk = jj * NAZ + ii; if (cnt[kk]) { s += tab[kk]; n++; } }
      if (n) { tab[k] = s / n; cnt[k] = 1; }
    }
    const surfR = d => { const [i, j] = dirIdx(d); return tab[j * NAZ + i]; };
    const thick = (x, y, z) => (0.0035 + 0.0075 * sm(z, 0.03, 0.09) * sm(x, -0.08, -0.02) + 0.0045 * sm(z, 0.06, 0.1)) * sm(hairM(x, y, z), -0.002, 0.012);
    const project = (p, off) => { const d = p.clone().sub(ctr).normalize(); return ctr.clone().addScaledVector(d, surfR(d) + off); };
    // Saç dibi gölgesi: saç bölgesindeki deriyi koyulaştıran ince katman (kabuğun basamaklı kenarını gizler)
    {
      // Yüzler saç çizgisi (m = TH) boyunca kırpılır: kenar basamaksız, eğriyi izler
      const TH = 0.002, tint = newPM(api), tmap = new Map();
      const mv = headPM.verts.map(v => hairM(v.x, v.y, v.z) - TH);
      const vid = i => { if (!tmap.has(i)) tmap.set(i, tint.verts.push(project(headPM.verts[i], 0.00035)) - 1); return tmap.get(i); };
      const emap = new Map();
      const eid = (i, j) => {
        const k = i < j ? i + ',' + j : j + ',' + i;
        if (!emap.has(k)) { const t = mv[i] / (mv[i] - mv[j]); emap.set(k, tint.verts.push(project(headPM.verts[i].clone().lerp(headPM.verts[j], t), 0.00035)) - 1); }
        return emap.get(k);
      };
      for (const f of headPM.faces) {
        const inside = f.map(i => mv[i] >= 0);
        if (!inside.some(Boolean)) continue;
        if (inside.every(Boolean)) { tint.faces.push(f.map(vid)); continue; }
        const poly = [];
        for (let q = 0; q < f.length; q++) {
          const i = f[q], j = f[(q + 1) % f.length];
          if (mv[i] >= 0) poly.push(vid(i));
          if ((mv[i] >= 0) !== (mv[j] >= 0)) poly.push(eid(i, j));
        }
        for (let q = 1; q + 1 < poly.length; q++) tint.faces.push([poly[0], poly[q], poly[q + 1]]);
      }
      local(tint, headLocal, { name: name + ' Saç Dibi', color: '#5a3e2c', rough: 0.8, smooth: true, castShadow: false });
    }
    // Kabuk: saç bölgesindeki baş yüzlerinin dışa ötelenmiş kopyası
    const shell = newPM(api), map = new Map();
    for (const f of headPM.faces) {
      const c = f.reduce((a, i) => a.add(headPM.verts[i]), V(0, 0, 0)).multiplyScalar(1 / f.length);
      if (!hairRegion(c.x, c.y, c.z)) continue;
      shell.faces.push(f.map(i => {
        if (!map.has(i)) { const v = headPM.verts[i]; map.set(i, shell.verts.push(project(v, thick(v.x, v.y, v.z) * 0.75)) - 1); }
        return map.get(i);
      }));
    }
    void shell;
    // Teller: tepeden öne-yana taranmış, yanlar kısa ve aşağı-arkaya; uçlar incelir; renk tonları
    const hr = rng(71), strands = [newPM(api), newPM(api), newPM(api)];
    const crown = V(-0.055, 0.012, 0.105);
    let made = 0, bad = 0;
    for (let tries = 0; made < 22000 && tries < 600000; tries++) {
      // kafa derisinden rastgele kök: saç çizgisine doğru seyrelen yoğunluk
      const v = headPM.verts[Math.floor(hr() * headPM.verts.length)];
      const mm = hairM(v.x, v.y, v.z);
      if (mm < -0.001 || hr() > sm(mm, -0.001, 0.008)) continue;
      const root = v.clone().add(V((hr() - 0.5) * 0.004, (hr() - 0.5) * 0.004, (hr() - 0.5) * 0.004));
      const rp = project(root, thick(root.x, root.y, root.z) * 0.55);
      const top = sm(rp.z, 0.05, 0.09) * sm(rp.x, -0.06, 0.0) + 0.6 * sm(rp.z, 0.085, 0.11);
      const L = 0.007 + 0.033 * top + 0.003 * hr();
      const pts = [rp];
      let p = rp.clone();
      const nSeg = 5;
      for (let k = 1; k <= nSeg; k++) {
        const d = p.clone().sub(ctr).normalize();
        let flow = p.clone().sub(crown); flow.z *= 0.6;
        flow.add(V(0.6 * top, -0.35 * top, -0.5 * (1 - top)));                                // üst: öne ve sağa; yanlar: aşağı
        flow.add(V(noise2(p.x * 90, p.y * 90, 5), noise2(p.y * 90, p.z * 90, 6), noise2(p.z * 90, p.x * 90, 7)).multiplyScalar(0.25 + 0.3 * top));
        flow.sub(d.clone().multiplyScalar(flow.dot(d)));
        if (flow.lengthSq() < 1e-6) flow.set(0.3, 0, -1).sub(d.clone().multiplyScalar(d.z * -1 + d.x * 0.3));
        flow.normalize();
        p = p.clone().addScaledVector(flow, L / nSeg);
        const lift = thick(p.x, p.y, p.z) * (0.55 + 0.5 * k / nSeg) + 0.0012 * top * Math.sin(k / nSeg * Math.PI);
        p = project(p, lift);
        pts.push(p);
      }
      const nrm = pts[1].clone().sub(ctr).normalize(), tng = pts[1].clone().sub(pts[0]);
      const side = nrm.clone().cross(tng).normalize().multiplyScalar(0.85).addScaledVector(nrm, 0.35 + 0.4 * hr());   // deriye yatık, biraz dikilmiş
      if (pts.some((q, k) => !Number.isFinite(q.x + q.y + q.z) || (k && q.distanceToSquared(pts[k - 1]) < 1e-9))) { bad++; continue; }
      ribbon(THREE, strands[Math.floor(hr() * 3)], pts, 0.0009 + 0.0006 * top, 0.0002, side);
      made++;
    }
    if (bad) console.log('saç: bozuk tel', bad);
    const tones = [C.hair, C.hair2, '#4a3220'];
    strands.forEach((pm, i) => local(pm, headLocal, { name: name + ' Saç Telleri', color: tones[i], rough: 0.8, specular: 0.0, sheen: 0.3, sheenColor: '#7a5a3e', sheenRough: 0.5, castShadow: i === 0 }));
  }

  /* ---------- Boyun (deri bağlı: göğüs → boyun → baş) ---------- */
  {
    const ex = V(1, 0, 0), ey = V(0, 1, 0), rings = [];
    for (const [z, xf, xb, yh] of [[1.385, 0.050, 0.056, 0.064], [1.43, 0.047, 0.054, 0.060], [1.47, 0.044, 0.050, 0.049], [1.50, 0.040, 0.046, 0.044], [1.53, 0.035, 0.041, 0.039], [1.56, 0.029, 0.036, 0.033], [1.60, 0.020, 0.028, 0.025]]) rings.push({ c: V(-0.006, 0, z), ex, ey, xf, xb, yh, n: 2.2 });
    const pm = loft(api, rings, { seg: 36, disp: (v, a) => { v.x += 0.0035 * G((v.z - 1.49) / 0.012) * G(Math.sin(a) / 0.18) * (Math.cos(a) > 0 ? 1 : 0); } });  // gırtlak
    addSkinned(pm, v => v.z < 1.53 ? mix('chest', 'neck', sm(v.z, 1.44, 1.50)) : mix('neck', 'head', sm(v.z, 1.53, 1.59)), { name: name + ' Boyun', ...skinMat, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
  }

  /* ---------- Kazak ---------- */
  const wrinkle = (v, a, R) => { v.addScaledVector(V(Math.cos(a), Math.sin(a), 0), 0.0025 * noise2(a * 3, v.z * 14, 2) + 0.0018 * Math.sin(a * 9 + v.z * 40) * sm(-v.z, -1.12, -0.95)); };
  {
    const ex = V(1, 0, 0), ey = V(0, 1, 0), rings = [];
    const T = [
      [0.875, 0.108, 0.110, 0.166], [0.885, 0.118, 0.118, 0.178], [0.90, 0.120, 0.120, 0.180], [0.95, 0.117, 0.117, 0.176], [1.02, 0.112, 0.112, 0.168],
      [1.10, 0.115, 0.113, 0.172], [1.18, 0.124, 0.117, 0.180], [1.26, 0.133, 0.122, 0.188], [1.33, 0.130, 0.122, 0.186], [1.385, 0.118, 0.118, 0.184],
      [1.425, 0.098, 0.106, 0.166], [1.452, 0.080, 0.088, 0.134], [1.468, 0.068, 0.074, 0.100], [1.482, 0.062, 0.066, 0.076], [1.494, 0.060, 0.064, 0.073], [1.487, 0.054, 0.058, 0.066],
    ];
    for (const [z, xf, xb, yh] of T) rings.push({ c: V(z > 1.4 ? -0.006 : 0, 0, z), ex, ey, xf, xb, yh, n: 2.3 });
    const pm = loft(api, rings, { seg: 48, disp: wrinkle });
    addSkinned(pm, v => {
      const z = v.z, ay = Math.abs(v.y), side = v.y > 0 ? 'L' : 'R';
      let w = z < 1.03 ? mix('pelvis', 'spine', sm(z, 0.98, 1.06)) : mix('spine', 'chest', sm(z, 1.16, 1.26));
      const sh = sm(ay, 0.125, 0.19) * sm(z, 1.30, 1.40) * 0.55;
      if (sh > 0) w = merge([w, 1 - sh], [[['upperArm.' + side, 1]], sh]);
      const nk = sm(z, 1.46, 1.49) * 0.5;
      if (nk > 0) w = merge([w, 1 - nk], [[['neck', 1]], nk]);
      return w;
    }, { name: name + ' Kazak', color: C.sweater, rough: 0.95, sheen: 0.55, sheenColor: C.sweaterSheen, sheenRough: 0.7, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    // Kollar (kol yenleri): omuzdan bileğe, manşet kıvrımı
    for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
      const sh = restW['upperArm.' + L], d = ARM_D(s), ex2 = V(1, 0, 0), ey2 = d.clone().cross(ex2).normalize().multiplyScalar(-s);
      const prof = [[-0.036, 0.026, 0.028], [-0.022, 0.043, 0.046], [0.0, 0.053, 0.057], [0.03, 0.057, 0.061], [0.07, 0.055, 0.058], [0.12, 0.051, 0.052], [0.2, 0.048, 0.047], [0.27, 0.046, 0.045], [0.30, 0.045, 0.044], [0.36, 0.044, 0.043], [0.44, 0.041, 0.040], [0.505, 0.038, 0.036], [0.515, 0.036, 0.034], [0.545, 0.035, 0.033], [0.552, 0.033, 0.031], [0.545, 0.029, 0.028]];
      const rings2 = prof.map(([t, rx, ry]) => ({ c: sh.clone().addScaledVector(d, t), ex: ex2, ey: ey2, xf: rx, xb: rx, yh: ry, n: 2.1 }));
      const pm2 = loft(api, rings2, { seg: 28, capStart: true, bulge: 0.012, disp: (v, a) => { v.addScaledVector(V(Math.cos(a), Math.sin(a), 0), 0.0016 * Math.sin(a * 5 + v.z * 60) * G((v.distanceTo(sh) - 0.29) / 0.05)); } });
      addSkinned(pm2, v => {
        const t = v.clone().sub(sh).dot(d);
        if (t < 0.25) return mix('chest', 'upperArm.' + L, sm(t, -0.01, 0.07));
        if (t < 0.45) return mix('upperArm.' + L, 'forearm.' + L, sm(t, 0.255, 0.325));
        return mix('forearm.' + L, 'hand.' + L, sm(t, 0.53, 0.556));
      }, { name: name + ' Kol', color: C.sweater, rough: 0.95, sheen: 0.55, sheenColor: C.sweaterSheen, sheenRough: 0.6, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    }
  }

  /* ---------- Pantolon ---------- */
  {
    const ex = V(1, 0, 0), ey = V(0, 1, 0);
    const hip = [[1.0, 0.104, 0.11, 0.158], [0.95, 0.11, 0.122, 0.168], [0.90, 0.108, 0.125, 0.170], [0.85, 0.10, 0.118, 0.164], [0.80, 0.088, 0.10, 0.15], [0.775, 0.06, 0.07, 0.11]];
    const pm = loft(api, hip.map(([z, xf, xb, yh]) => ({ c: V(0, 0, z), ex, ey, xf, xb, yh, n: 2.3 })), { seg: 40, capEnd: true, bulge: 0.01 });
    addSkinned(pm, v => {
      const side = v.y > 0 ? 'L' : 'R', k = sm(0.93 - v.z, 0, 0.12) * sm(Math.abs(v.y), 0.02, 0.08);
      return mix('pelvis', 'thigh.' + side, k * 0.7);
    }, { name: name + ' Pantolon Kalça', color: C.trousers, rough: 0.9, sheen: 0.35, sheenColor: '#6a7080', smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
      const prof = [[0.93, 0.082, 0.088, 0.083], [0.86, 0.083, 0.088, 0.083], [0.76, 0.078, 0.083, 0.076], [0.66, 0.071, 0.074, 0.068], [0.56, 0.064, 0.066, 0.062], [0.50, 0.062, 0.064, 0.060], [0.42, 0.062, 0.066, 0.060], [0.32, 0.061, 0.066, 0.059], [0.22, 0.059, 0.062, 0.058], [0.14, 0.058, 0.060, 0.058], [0.115, 0.058, 0.060, 0.058], [0.108, 0.056, 0.058, 0.056], [0.115, 0.052, 0.054, 0.052]];
      const rings = prof.map(([z, xf, xb, yh]) => ({ c: V(0.004 * (z < 0.5 ? 1 : 0), s * (0.095 + 0.006 * (0.93 - z)), z), ex, ey, xf, xb, yh, n: 2.15 }));
      const pmL = loft(api, rings, { seg: 28, disp: (v, a) => { v.addScaledVector(V(Math.cos(a), Math.sin(a), 0), 0.002 * Math.sin(a * 4 + v.z * 35) * (G((v.z - 0.5) / 0.05) + 0.8 * G((v.z - 0.16) / 0.05)) + 0.0012 * noise2(a * 2, v.z * 10, 9)); } });
      addSkinned(pmL, v => {
        const z = v.z;
        if (z > 0.7) return mix('pelvis', 'thigh.' + L, sm(0.97 - z, 0, 0.1));
        if (z > 0.2) return mix('thigh.' + L, 'shin.' + L, sm(0.53 - z, 0, 0.07));
        return mix('shin.' + L, 'foot.' + L, sm(0.10 - z, 0, 0.03) * 0.3);
      }, { name: name + ' Pantolon Paçası', color: C.trousers, rough: 0.9, sheen: 0.35, sheenColor: '#6a7080', smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    }
  }

  /* ---------- Botlar (katı, ayak kemiğine) ---------- */
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const fw = restW['foot.' + L], ex = V(0, 1, 0), ey = V(0, 0, 1);
    const prof = [[-0.062, 0.030, 0.012, 0.035], [-0.05, 0.039, 0.010, 0.060], [-0.02, 0.043, 0.0, 0.075], [0.03, 0.046, 0.0, 0.070], [0.08, 0.049, 0.0, 0.055], [0.13, 0.051, 0.0, 0.045], [0.175, 0.048, 0.0, 0.040], [0.205, 0.040, 0.0, 0.035], [0.222, 0.028, 0.004, 0.027]];
    const rings = prof.map(([x, w, z0, z1]) => ({ c: V(fw.x + x, fw.y, (z0 + z1) / 2 + 0.012), ex: ex.clone(), ey: ey.clone(), xf: w, xb: w, yh: (z1 - z0) / 2, n: 3.0 }));
    const boot = loft(api, rings, { seg: 28, capStart: true, capEnd: true, bulge: 0.008 });
    const shaft = loft(api, [[0.03, 0.046], [0.09, 0.046], [0.15, 0.045], [0.16, 0.043]].map(([z, r]) => ({ c: V(fw.x - 0.012, fw.y, z), ex: V(1, 0, 0), ey: V(0, 1, 0), xf: r, xb: r * 1.05, yh: r * 0.92, n: 2.2 })), { seg: 24 });
    appendPM(boot, shaft);
    rigid(boot, 'foot.' + L, { name: name + ' Bot', color: C.boots, rough: 0.5, clearcoat: 0.2, clearcoatRough: 0.3, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    const sole = loft(api, prof.map(([x, w]) => ({ c: V(fw.x + x, fw.y, 0.0075), ex: V(0, 1, 0), ey: V(0, 0, 1), xf: w + 0.003, xb: w + 0.003, yh: 0.0075, n: 4 })), { seg: 24, capStart: true, capEnd: true, bulge: 0.004 });
    rigid(sole, 'foot.' + L, { name: name + ' Bot Tabanı', color: C.sole, rough: 0.8, smooth: true });
    void s;
  }

  /* ---------- Eller (avuç + deri bağlı sürekli parmak tüpleri) ---------- */
  const hands = {};
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const off = api.empty({ name: name + ' El Yönü', parent: bones['hand.' + L], rot: [s * 10, 0, 0] });
    const mir = pm => (s < 0 ? mirrorY(pm) : pm);
    const ex = V(1, 0, 0), ey = V(0, 1, 0);
    const palmRings = [[0.012, 0.030, 0.028, 0.019], [0.0, 0.031, 0.030, 0.019], [-0.02, 0.036, 0.034, 0.0175], [-0.045, 0.041, 0.038, 0.016], [-0.07, 0.043, 0.040, 0.0145], [-0.088, 0.042, 0.039, 0.0135]];
    const palm = loft(api, palmRings.map(([z, xf, xb, yh]) => ({ c: V(0.002, -0.001, z), ex, ey, xf, xb, yh, n: 2.45 })), { seg: 32, capEnd: true, bulge: 0.008, disp: (v) => {
      v.y += 0.0030 * G((v.z + 0.088) / 0.008) * (v.y > 0 ? 1 : 0) * sm(0.04 - Math.abs(v.x - 0.002), 0, 0.01);   // eklem sırtı (yumruk boğumları)
      v.y -= 0.0035 * G((v.x + 0.030) / 0.012) * G((v.z + 0.050) / 0.03) * (v.y < 0 ? 1 : 0);                     // hipotenar (serçe parmak altı) yastığı
      // Tenar (başparmak kökü) şişkinliği avuç tarafında, el sırtında tendonlar
      v.y -= 0.0055 * G((v.x - 0.024) / 0.013) * G((v.z + 0.035) / 0.02) * (v.y < 0 ? 1 : 0);
      if (v.y > 0) for (const F of FINGERS) v.y += 0.0011 * G((v.x - F.x) / 0.0035) * sm(-v.z, 0.02, 0.07);
    } });
    local(mir(palm), off, { name: name + ' Avuç', ...skinMat, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    const fingers = [];
    const nailMat = { color: '#d9a08e', rough: 0.3, clearcoat: 0.5, clearcoatRough: 0.2, subsurface: 0.5, subsurfaceColor: '#ff8a7a', smooth: true };
    const nail = (j, r, len) => api.mesh('uvsphere', { name: name + ' Tırnak', parent: j, params: { radius: 1, segments: 16, rings: 8 }, p: [0, s * r * 0.74, -len * 0.64], rot: [s * 6, 0, 0], s: [r * 0.74, r * 0.14, len * 0.40], ...nailMat });
    // Parmak: kökten uca TEK sürekli tüp; eklem çevresinde iki kemik arasında yumuşak ağırlık (boğum kıvrımı, dikiş yok)
    const fingerTube = (tag, objs, lens, radii) => {
      objs.forEach((o, i) => { if (i) addSkinBone(`${tag}.${L}.${i}`, o); });
      if (!(('off.' + L) in boneIdx)) addSkinBone('off.' + L, off);
      const keyOf = i => (i === 0 ? 'off.' + L : `${tag}.${L}.${i}`);
      root.updateWorldMatrix(true, true);
      const rings = [], wts = [];
      const nseg = lens.length - 1;            // objs[0] = el (avuç içindeki kök), objs[1..] = eklemler
      for (let k = 0; k <= nseg; k++) {
        const o = objs[k], M = o.matrixWorld, len = k === 0 ? lens[0] : lens[k];
        const ts = k === 0 ? [0.0, 0.5] : k === nseg ? [0.0, 0.18, 0.4, 0.62, 0.8, 0.92] : [0.0, 0.18, 0.5, 0.82];
        for (const t of ts) {
          if (k === 0 && t === 0) continue;
          const r0 = radii[Math.max(0, k - 1)], r1 = radii[k];
          const rk = (k === 0 ? radii[0] * 0.96 : (r0 + (r1 - r0) * t) * (1.03 - 0.07 * Math.sin(t * Math.PI))) * 0.92;   // boğumda kalın, ortada ince
          // yerel nokta: k=0 için avuç içinde kökten geriye, diğerlerinde eklemden ileri
          const lp = k === 0 ? V(0, 0, lens[0] * (1 - t)) : V(0, 0, -len * t);
          const c = (k === 0 ? objs[1] : o).matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(lp.x, lp.y, lp.z));
          const cw = V(0, 0, 0).applyMatrix4(c);
          const ex = V(1, 0, 0).transformDirection(c), dir = V(0, 0, -1).transformDirection(c), ey = dir.clone().cross(ex).normalize();
          const D = V(0, s, 0).transformDirection(c);          // sırt (tırnak) yönü
          const atJoint = k > 0 && t === 0, mid = k > 0 && t > 0.3 && t < 0.7;
          rings.push({ c: cw, ex, ey, xf: rk, xb: rk, yh: rk * 0.88, n: 2.25, D, rk,
            knuckle: atJoint ? (k === 1 ? 0.20 : 0.14) : 0, palm: atJoint ? 0.22 : mid ? -0.12 : 0 });
          // ağırlık: eklem k'da (t=0) önceki kemikle yarı yarıya
          const kk = k === 0 ? 1 : k, d = k === 0 ? -lens[0] * (1 - t) : len * t;
          const wb = sm(d, -0.006, 0.006);
          wts.push(mix(keyOf(kk - 1), keyOf(kk), wb));
          void M;
        }
      }
      // uç: tırnak bölgesine doğru yassılaşan kubbe
      const SEG = 16, pm = loft(api, rings, { seg: SEG, capEnd: true, bulge: radii[radii.length - 1] * 0.75, disp: (v, a, R) => {
        // boğum: sırtta kemik çıkıntısı, avuç tarafında kıvrım çizgisi; boğum arası avuç tarafında yastık
        const dd = v.clone().sub(R.c).dot(R.D) / R.rk;
        if (dd > 0) v.addScaledVector(R.D, R.knuckle * R.rk * dd * dd);
        else v.addScaledVector(R.D, R.palm * R.rk * dd * dd);
      } });
      const binds = [];
      for (let r = 0; r < rings.length; r++) for (let i = 0; i < SEG; i++) binds.push(wts[r]);
      binds.push(wts[wts.length - 1]);
      skinnedRaw(pm, binds, { name: `${name} ${tag} Parmak`, ...skinMat, smooth: true, mods: [{ type: 'subsurf', levels: 1 }] });
    };
    const chain = (basePos, splay, lens, radii, curl, tag) => {
      let par = off, pos = basePos.clone();
      const joints = [];
      for (let k = 0; k < lens.length; k++) {
        const rot = k === 0 ? [s * curl[k] * -1, splay, 0] : [s * curl[k] * -1, 0, 0];
        const j = api.empty({ name: `${name} ${tag} ${k + 1}`, parent: par, p: [pos.x * (k === 0 ? 1 : 1), pos.y * s, pos.z], rot: [rot[0], rot[1], s * rot[2]] });
        if (k === lens.length - 1) nail(j, radii[k + 1], lens[k]);
        joints.push(j); par = j; pos = V(0, 0, -lens[k]);
      }
      fingerTube(tag, [off, ...joints], [0.014, ...lens], radii);
      return joints;
    };
    for (const F of FINGERS) fingers.push(chain(V(F.x, -0.0005, F.z + 0.004), F.splay, F.len, F.r, [14, 22, 14], F.name));
    // Başparmak: avucun ön-iç yanından, avuca doğru dönük
    const thumbBase = api.empty({ name: name + ' Başparmak Kökü', parent: off, p: [0.026, s * -0.010, -0.018], rot: [s * 28, -38, s * 35] });
    const thumbJ = api.empty({ name: name + ' Başparmak', parent: thumbBase, p: [0, 0, -0.042], rot: [s * -10, 0, 0] });
    const thumbTip = api.empty({ name: name + ' Başparmak Ucu', parent: thumbJ, p: [0, 0, -0.031], rot: [s * -18, 0, 0] });
    const thumb = [thumbJ, thumbTip];
    {
      // Başparmak tırnağı: elin yan-sırt yönüne bakar (diğer tırnaklardan ≈80° dönük)
      root.updateWorldMatrix(true, true);
      const nW = V(0.35, s * 0.94, 0).normalize().transformDirection(off.matrixWorld);
      const inv = new THREE.Matrix4().copy(thumbTip.matrixWorld).invert();
      const nL = nW.transformDirection(inv); nL.z = 0; nL.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), nL), eu = new THREE.Euler().setFromQuaternion(q);
      const r = 0.0090, len = 0.026;
      api.mesh('uvsphere', { name: name + ' Tırnak', parent: thumbTip, params: { radius: 1, segments: 16, rings: 8 }, p: [nL.x * r * 0.74, nL.y * r * 0.74, -len * 0.64], rot: [eu.x / DEG, eu.y / DEG, eu.z / DEG], s: [r * 0.78, r * 0.14, len * 0.40], ...nailMat });
    }
    fingerTube('Başparmak', [off, thumbBase, thumbJ, thumbTip], [0.012, 0.042, 0.031, 0.026], [0.0138, 0.0118, 0.0104, 0.0090]);
    hands[L] = { off, fingers, thumb, thumbBase };
  }

  /* ---------- Animasyon arayüzü ---------- */
  const keyed = new Set();
  const krot = (o, f, r, ease = 'auto') => { api.key(o, f, { rot: r, ease }); keyed.add(o); };
  const sideSign = L => (L === 'L' ? 1 : -1);
  const looks = [], blinks = [], fingerPoses = [];
  const h = {
    root, bones, hands, eyes, lids, restW, fps,
    /** Kök konumu/yönü (derece) */
    place(f, p, yaw = 0, ease = 'auto') { api.key(root, f, { p: [p[0], p[1], p[2] || 0], rot: [0, 0, yaw], ease }); return h; },
    /** Gövde: { bend (öne eğilme), side (yana), twist } — bel ve göğse paylaştırılır */
    torso(f, { bend = 0, side = 0, twist = 0 } = {}, ease) { krot(bones.spine, f, [side * 0.45, bend * 0.45, twist * 0.4], ease); krot(bones.chest, f, [side * 0.55, bend * 0.55, twist * 0.6], ease); return h; },
    pelvis(f, { tilt = 0, side = 0, twist = 0 } = {}, ease) { krot(bones.pelvis, f, [side, tilt, twist], ease); return h; },
    /** Baş: { nod (aşağı +), turn (sola +), tilt (yana) } — boyun %35, baş %65 */
    head(f, { nod = 0, turn = 0, tilt = 0 } = {}, ease) { krot(bones.neck, f, [tilt * 0.35, nod * 0.35, turn * 0.35], ease); krot(bones.head, f, [tilt * 0.65, nod * 0.65, turn * 0.65], ease); return h; },
    /** Kol: { raise (yana açma), forward (öne kaldırma), twist, elbow (bükme), wrist, wristSide } */
    arm(L, f, { raise = 0, forward = 0, twist = 0, elbow = 0, wrist = 0, wristSide = 0, foreTwist = 0 } = {}, ease) {
      const s = sideSign(L);
      krot(bones['upperArm.' + L], f, [s * raise, -forward, s * twist], ease);
      krot(bones['forearm.' + L], f, [0, -elbow, s * foreTwist], ease);
      krot(bones['hand.' + L], f, [s * wristSide, -wrist, 0], ease);
      return h;
    },
    /**
     * Kolu bir hedefe ulaştır (sayısal çözüm): avuç ortası, karakterin YEREL uzayındaki 'target' noktasına
     * gelecek omuz/dirsek açılarını bulur ve arm() ile anahtarlar. Gövde dinlenme duruşunda varsayılır.
     * opt: { wrist, wristSide, foreTwist, twistBias (dirseği dışa açar), palm (bilekten avuç ortasına uzaklık) }
     */
    reach(L, f, target, { wrist = 0, wristSide = 0, foreTwist = 0, twistBias = 0, palm = 0.075 } = {}, ease) {
      const sol = h.solveArm(L, target, { twistBias, palm });
      return h.arm(L, f, { ...sol, wrist, wristSide, foreTwist }, ease);
    },
    solveArm(L, target, { twistBias = 0, palm = 0.075 } = {}) {
      const s = sideSign(L), ua = bones['upperArm.' + L], fa = bones['forearm.' + L], hd = bones['hand.' + L];
      const saved = [root, ...Object.values(bones)].map(o => [o, o.position.clone(), o.quaternion.clone()]);
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
      for (const o of Object.values(bones)) o.rotation.set(0, 0, 0);
      const T = new THREE.Vector3(...target), pw = new THREE.Vector3(), pf = new THREE.Vector3();
      const cost = p => {
        ua.rotation.set(s * p[0] * DEG, -p[1] * DEG, s * p[2] * DEG); fa.rotation.set(0, -p[3] * DEG, 0);
        root.updateWorldMatrix(true, true);
        hd.getWorldPosition(pw); fa.getWorldPosition(pf);
        const c = pw.clone().addScaledVector(pw.clone().sub(pf).normalize(), palm);
        return c.distanceTo(T) + 0.00004 * (p[2] - twistBias) ** 2 + (p[3] < 0 || p[3] > 150 ? 1 : 0);
      };
      let p = [20, 50, twistBias, 80], best = cost(p);
      for (let step = 24; step > 0.3; step *= 0.6) {
        let improved = true;
        while (improved) {
          improved = false;
          for (let i = 0; i < 4; i++) for (const d of [step, -step]) {
            const q = p.slice(); q[i] += d; const c = cost(q);
            if (c < best - 1e-7) { best = c; p = q; improved = true; }
          }
        }
      }
      for (const [o, pos, q] of saved) { o.position.copy(pos); o.quaternion.copy(q); }
      root.updateWorldMatrix(true, true);
      return { raise: p[0], forward: p[1], twist: p[2], elbow: p[3], err: best };
    },
    /** Bacak: { forward (kalça), out (yana), knee, ankle } */
    leg(L, f, { forward = 0, out = 0, knee = 0, ankle = 0, twist = 0 } = {}, ease) {
      const s = sideSign(L);
      krot(bones['thigh.' + L], f, [s * out, -forward, s * twist], ease);
      krot(bones['shin.' + L], f, [0, knee, 0], ease);
      krot(bones['foot.' + L], f, [0, -ankle, 0], ease);
      return h;
    },
    /** Parmaklar: curl 0 = gevşek, 1 = yumruk; spread; thumb */
    fingers(L, f, { curl = 0, spread = 0, thumb = 0 } = {}, ease = 'auto') {
      const s = sideSign(L), H = hands[L];
      H.fingers.forEach((ch, i) => ch.forEach((j, k) => {
        const base = [14, 22, 14][k], full = [80, 95, 60][k];
        const sp = k === 0 ? FINGERS[i].splay * (1 + spread) : 0;
        krot(j, f, [s * -(base + (full - base) * curl), sp, 0], ease);
      }));
      krot(H.thumbBase, f, [s * (28 - 18 * thumb), -38 + 10 * thumb, s * (35 + 25 * thumb)], ease);
      return h;
    },
    /** Bakış hedefi (dünya noktası ya da f → nokta işlevi); headAmount: başın ne kadar döneceği (0–1) */
    lookAt(f0, f1, target, { headAmount = 0.6 } = {}) { looks.push({ f0, f1, target, headAmount }); return h; },
    blink(f, dur = 0.16) { blinks.push({ f, dur }); return h; },
    /**
     * Bitir: her kemiğe başlangıç anahtarı, prosedürel katmanlar (nefes, ağırlık salınımı, göz
     * sakkadları, düzensiz göz kırpma, kapakların bakışı izlemesi, baş bakışı) ve deri bağlama kancası.
     */
    finish(f0, f1, { breath = 1, idle = 1 } = {}) {
      for (const k of boneList) if (!keyed.has(bones[k])) krot(bones[k], f0, [0, 0, 0]);
      for (const L of ['L', 'R']) { hands[L].fingers.forEach(ch => ch.forEach(j => { if (!keyed.has(j)) { api.key(j, f0, { rot: [j.rotation.x / DEG, j.rotation.y / DEG, j.rotation.z / DEG] }); keyed.add(j); } })); if (!keyed.has(hands[L].thumbBase)) h.fingers(L, f0, {}); }
      // Kendiliğinden göz kırpma: 2–5 sn aralıklarla
      const br = rng(97);
      for (let t = f0 + fps * (0.8 + br() * 1.5); t < f1; t += fps * (2 + br() * 3)) if (!blinks.some(b => Math.abs(b.f - t) < fps * 0.8)) blinks.push({ f: Math.round(t), dur: 0.13 + br() * 0.06 });
      const blinkAmt = f => { let a = 0; for (const b of blinks) { const d = (f - b.f) / (b.dur * fps); if (d > -0.45 && d < 1) a = Math.max(a, d < 0 ? sm(d, -0.45, 0) : 1 - sm(d, 0.15, 1)); } return a; };
      const sac = f => { const k = Math.floor(f / (fps * 0.7)), r1 = rng(k * 7 + 3), a = r1(), b = r1(), t = (f / (fps * 0.7)) - k; const e = sm(t, 0, 0.08); const r0 = rng((k - 1) * 7 + 3), a0 = r0(), b0 = r0(); return [((a0 - 0.5) + ((a - 0.5) - (a0 - 0.5)) * e) * 2.2, ((b0 - 0.5) + ((b - 0.5) - (b0 - 0.5)) * e) * 1.4]; };
      const lookW = f => {
        let tgt = null, w = 0, ha = 0;
        for (const L of looks) { const ww = sm(f, L.f0 - fps * 0.25, L.f0 + fps * 0.15) * (1 - sm(f, L.f1 - fps * 0.15, L.f1 + fps * 0.25)); if (ww > w) { w = ww; tgt = typeof L.target === 'function' ? L.target(f) : L.target; ha = L.headAmount; } }
        return { tgt, w, ha };
      };
      const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), vW = new THREE.Vector3(), eW = new THREE.Vector3();
      const mats = skinObjs.map(() => new THREE.Matrix4());
      const headLookPrev = { yaw: 0, pitch: 0 };
      api.onFrame(f => {
        const t = f / fps;
        // Nefes ve duruş salınımı (anahtarların üzerine eklenir)
        const b = Math.sin(t * 2 * Math.PI / 4.2);
        bones.chest.rotation.y += breath * -0.6 * b * DEG; bones.chest.rotation.x += 0;
        bones.chest.scale.set(1 + 0.006 * breath * b, 1 + 0.004 * breath * b, 1);
        bones.spine.rotation.y += breath * 0.3 * b * DEG;
        bones.pelvis.rotation.x += idle * 0.8 * Math.sin(t * 0.37) * DEG;
        bones.pelvis.rotation.z += idle * 0.6 * Math.sin(t * 0.23 + 1) * DEG;
        bones.neck.rotation.y += idle * 0.5 * Math.sin(t * 0.51 + 2) * DEG;
        bones.head.rotation.z += idle * 0.8 * Math.sin(t * 0.31 + 0.5) * DEG;
        // Baş bakışı: hedefe doğru (boyun ve baş), dünya → göğüs yereli
        const L = lookW(f);
        root.updateWorldMatrix(true, true);
        if (L.tgt && L.w > 0) {
          bones.head.getWorldPosition(vW);
          const d = new THREE.Vector3(...(Array.isArray(L.tgt) ? L.tgt : L.tgt.toArray())).sub(vW);
          bones.chest.getWorldQuaternion(tmpQ); d.applyQuaternion(tmpQ.invert());
          const yaw = clamp(Math.atan2(d.y, d.x), -70 * DEG, 70 * DEG), pitch = clamp(Math.atan2(d.z, Math.hypot(d.x, d.y)), -35 * DEG, 30 * DEG);
          const k = L.w * L.ha;
          bones.neck.rotation.z += yaw * 0.4 * k; bones.head.rotation.z += yaw * 0.6 * k;
          bones.neck.rotation.y += -pitch * 0.35 * k; bones.head.rotation.y += -pitch * 0.65 * k;
          headLookPrev.yaw = yaw; headLookPrev.pitch = pitch;
          root.updateWorldMatrix(true, true);
        }
        // Deri bağlama
        for (let i = 0; i < skinObjs.length; i++) mats[i].multiplyMatrices(skinObjs[i].matrixWorld, restInv[i]);
        for (const S of skinned) {
          api.deform(S.m, (rest, out) => {
            for (let v = 0; v < rest.length; v++) {
              const bd = S.binds[v], r = rest[v], o = out[v];
              if (bd.length === 1) { o.copy(r).applyMatrix4(mats[bd[0][0]]); continue; }
              let x = 0, y = 0, z = 0;
              for (const [bi, w] of bd) { const e = mats[bi].elements; x += w * (e[0] * r.x + e[4] * r.y + e[8] * r.z + e[12]); y += w * (e[1] * r.x + e[5] * r.y + e[9] * r.z + e[13]); z += w * (e[2] * r.x + e[6] * r.y + e[10] * r.z + e[14]); }
              o.set(x, y, z);
            }
          });
        }
        // Gözler: hedefe yakınsama + sakkadlar; kapaklar bakışı izler ve kırpar
        const [sx, sy] = sac(f);
        const bl = blinkAmt(f);
        for (const e of eyes) {
          let yaw = sx * DEG, pitch = sy * DEG;
          if (L.tgt && L.w > 0) {
            e.eye.getWorldPosition(eW);
            const d = new THREE.Vector3(...(Array.isArray(L.tgt) ? L.tgt : L.tgt.toArray())).sub(eW);
            headLocal.getWorldQuaternion(tmpQ); d.applyQuaternion(tmpQ.invert());
            yaw = yaw * (1 - L.w) + L.w * (clamp(Math.atan2(d.y, d.x), -32 * DEG, 32 * DEG) + sx * 0.35 * DEG);
            pitch = pitch * (1 - L.w) + L.w * (clamp(Math.atan2(d.z, Math.hypot(d.x, d.y)), -25 * DEG, 22 * DEG) + sy * 0.35 * DEG);
          }
          e.eye.rotation.set(0, -pitch, yaw);
          e.pitch = pitch;
        }
        for (const l of lids) {
          const e = eyes.find(q => q.s === l.s);
          const follow = clamp(-e.pitch * 0.55, -6 * DEG, 14 * DEG);
          const closed = upperElev(EYE_Y) - Math.atan2(lidBot(EYE_Y) - EYE_Z, 0.0101) + 4 * DEG;
          l.pivot.rotation.set(0, follow + bl * (closed - follow), 0);
        }
        void tmpM;
      });
      return h;
    },
  };
  return h;
}
/** Hata ayıklama ve Node testleri için iç işlevler */
export const _test = { buildHeadMesh: (...a) => buildHeadMesh(...a), boundaryLoops: (...a) => boundaryLoops(...a), headSDF: (...a) => headSDF(...a) };
