// tools/insan/govde.mjs: gövde, omuz kuşağı, kollar, bacaklar ve ayaklar (kemik etiketli SDF parçaları).
// Gövde: dikey eksen çevresinde kesit tablosundan (süperelips önde/arkada ayrı derinlik) örülen bir yüzey; kaslar
// (göğüs, karın, sırt oluğu, kürek kemikleri, kalça) bu yüzeye radyal kabartma olarak eklenir.
// Uzuvlar: eklemler arası eliptik kesitli "kas karnı" gövdeleri + ayrı kas tümsekleri (pazı, üç başlı, baldır, dörtlü kas).
// Ölçüler 1,75 m yetişkin erkek antropometrisi (göğüs genişliği ≈ 33 cm, bel çevresi ≈ 84 cm, kalça genişliği ≈ 35 cm,
// uyluk çevresi ≈ 56 cm, baldır ≈ 37 cm, ayak boyu ≈ 26 cm) için seçildi.
import { smin, smax, ssub, sm, mix, clamp, ellipsoid, ellipsoidR, frame, roundCone, belly, capsule, cr1, limb, ellR, ga } from './sdf.mjs';
import { J } from './iskelet.mjs';
import { buildHand } from './el.mjs';

const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]), sc = (a, s) => a.map(x => x * s);
const lerp3 = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const bbOf = (pts, pad) => [[0, 1, 2].map(k => Math.min(...pts.map(p => p[k])) - pad), [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])) + pad)];
const g = (v, s) => Math.exp(-(v / s) * (v / s));

// ---------------- Gövde kesit tablosu: z, merkez x, yarı genişlik W, ön derinlik Df, arka derinlik Db, üs n ----------------
const TOR = [
  [0.800, 0.000, 0.120, 0.070, 0.090, 2.1],
  [0.840, 0.002, 0.150, 0.085, 0.112, 2.2],
  [0.900, 0.006, 0.152, 0.093, 0.122, 2.4],
  [0.960, 0.008, 0.153, 0.098, 0.118, 2.4],
  [1.020, 0.010, 0.150, 0.098, 0.103, 2.3],
  [1.080, 0.010, 0.147, 0.097, 0.097, 2.3],
  [1.140, 0.010, 0.151, 0.102, 0.099, 2.4],
  [1.200, 0.012, 0.156, 0.108, 0.103, 2.5],
  [1.260, 0.012, 0.162, 0.111, 0.108, 2.6],
  [1.320, 0.010, 0.163, 0.106, 0.110, 2.7],
  [1.370, 0.006, 0.152, 0.094, 0.106, 2.6],
  [1.420, 0.004, 0.118, 0.074, 0.094, 2.2],
  [1.470, 0.012, 0.072, 0.060, 0.070, 2.0],
  [1.500, 0.016, 0.060, 0.056, 0.060, 2.0],
];
const col = k => cr1(TOR.map(r => [r[0], r[k]]));
const tCX = col(1), tW = col(2), tDf = col(3), tDb = col(4), tN = col(5);

function torso() {
  // radyal kabartmalar (m): θ (0 ön, π arka) ve z; ay = |y| yüzey noktasında
  const feat = (c, ay, z, xf) => {
    const front = sm(-0.15, 0.45, c), back = sm(0.15, -0.45, c);
    let f = 0;
    // göğüs (pektoral): alt sınırı belirgin, koltuk altına doğru incelir
    f += front * 0.0105 * g(ay - 0.072, 0.050) * g(z - 1.300, 0.050) * sm(1.222, 1.258, z);
    f -= front * 0.0028 * g(ay, 0.014) * sm(1.20, 1.24, z) * sm(1.42, 1.38, z);                 // göğüs kemiği oluğu
    // meme başı ve areola
    { const dn = Math.hypot(ay - 0.094, z - 1.262); f += front * (0.0012 * g(dn, 0.011) + 0.0018 * g(dn, 0.0032)); }
    // karın (rektus): hafif dolgun, orta çizgi ve kiriş kesişimleri çok silik
    f += front * 0.0045 * g(ay - 0.032, 0.035) * sm(0.99, 1.03, z) * sm(1.235, 1.19, z);
    f -= front * 0.0016 * g(ay, 0.007) * sm(1.06, 1.10, z) * sm(1.24, 1.20, z);
    for (const zi of [1.112, 1.165]) f -= front * 0.0009 * g(z - zi, 0.006) * g(ay - 0.03, 0.03);
    // göbek: çukur + üst kıvrım
    { const q = Math.hypot(ay / 0.0075, (z - 1.046) / 0.0090); f -= front * 0.0085 * Math.exp(-q * q * 1.3); f += front * 0.0012 * g(q - 1.6, 0.5) * sm(1.040, 1.050, z); }
    // alt karın ve kasık oluğu (iliak tepeden kasığa)
    f += front * 0.0040 * g(ay - 0.02, 0.06) * g(z - 0.985, 0.035);
    { const t = clamp((z - 0.875) / 0.13, 0, 1), cy = mix(0.035, 0.125, t); f -= front * 0.0030 * g(ay - cy, 0.014) * sm(0.86, 0.89, z) * sm(1.02, 0.99, z); }
    // kasık tümseği (genital bölge: nötr, örtülü form)
    f += front * 0.0080 * g(ay, 0.030) * g(z - 0.850, 0.028);
    // yan: iliak tepe üstünde hafif "sevgi tutamağı" yok (zayıf erkek), dış eğik kas hafif
    f += 0.0030 * g(c, 0.35) * g(z - 1.06, 0.05);
    // sırt: omurga oluğu, dikleştirici kaslar, kürek kemikleri, latissimus
    f -= back * 0.0048 * g(ay, 0.017) * sm(0.97, 1.02, z) * sm(1.46, 1.40, z);
    f += back * 0.0055 * g(ay - 0.034, 0.020) * sm(0.96, 1.00, z) * sm(1.24, 1.16, z);
    { const dz = z - 1.300, dy = ay - 0.088; f += back * 0.0080 * g(dy, 0.050) * g(dz, 0.065); f -= back * 0.0028 * g(ay - 0.045, 0.010) * g(dz, 0.06); f += back * 0.0030 * g(dy - 0.015, 0.03) * g(z - 1.225, 0.012); }
    f += 0.0040 * g(c + 0.35, 0.40) * g(z - 1.230, 0.070);                                     // latissimus (yan-arka)
    // kalça (gluteus): yuvarlak, kalça yarığı
    f += back * 0.0170 * g(ay - 0.070, 0.075) * g(z - 0.915, 0.075);
    f -= back * 0.0130 * g(ay, 0.0115) * sm(0.99, 0.95, z);
    f += back * 0.0040 * g(ay - 0.065, 0.05) * g(z - 1.00, 0.03);                             // sakrum üstü çukurlar arası dolgu
    f -= back * 0.0025 * g(ay - 0.030, 0.010) * g(z - 1.000, 0.010);                            // Venüs çukurları
    return f;
  };
  const rho = (T, z) => {
    const c = Math.cos(T), s = Math.abs(Math.sin(T)), D = c >= 0 ? tDf(z) : tDb(z), W = tW(z), n = tN(z);
    const r0 = 1 / Math.pow(Math.pow(Math.abs(c) / D, n) + Math.pow(s / W, n), 1 / n);
    return r0 + feat(c, r0 * s, z);
  };
  const f = (x, y, z) => {
    if (z < 0.76 || z > 1.50) return Math.max(0.795 - z, z - 1.465);
    const dx = x - tCX(z), ay = Math.abs(y), r = Math.hypot(dx, ay);
    // uzak alan sınırı sürekli olmalı: eski `r > 0.24 → r − 0.22` gerçek ≈90 mm yerine 22 mm veriyordu; smin bu sahte
    // değeri omuzun dış yanına çekip deltoidde basamak (kol inince kıvrım) yapıyordu. En geniş kesit ≈0,17 m.
    if (r > 0.30) return r - 0.17;
    const T = Math.atan2(ay, dx), e = 0.002, ez = 0.002;
    const F = rho(T, z), gT = (rho(T + e, z) - rho(T - e, z)) / (2 * e), gZ = (rho(T, z + ez) - rho(T, z - ez)) / (2 * ez);
    let d = (r - F) / Math.sqrt(1 + (gT / Math.max(r, 0.02)) ** 2 + gZ * gZ);
    d = smax(d, 0.795 - z, 0.03);        // alt kapak (bacaklarla harmanlanır)
    d = smax(d, z - 1.465, 0.03);        // üst kapak (boyunla harmanlanır)
    return d;
  };
  return f;
}

// ---------------- Uzuvlar ----------------
function limbs(side) {
  const s = side === 'L' ? 1 : -1, M = p => [p[0], p[1] * s, p[2]];
  const j = n => J[n + '.' + side];
  const parts = [];
  const P = (name, bone, f, bb, k) => parts.push({ name, bone, f, bb, k });
  const sh = j('upperarm01').head, el = j('lowerarm01').head, wr = j('lowerarm02').tail;
  const arm = nrm(sub(el, sh)), fore = nrm(sub(wr, el));

  // omuz kuşağı: trapez sırtı (boyundan akromiyona), köprücük kemiği kabartısı, deltoid
  const trap = roundCone(M([-0.024, 0.040, 1.443]), M([-0.004, 0.150, 1.426]), 0.035, 0.035);
  const clav = capsule(M([0.058, 0.026, 1.418]), M([0.022, 0.160, 1.428]), 0.0060);
  const delt = ellipsoidR(add(sh, add(sc(arm, 0.020), M([0.004, 0.010, -0.008]))), frame(arm, [1, 0, 0]), [0.070, 0.050, 0.052]);
  const deltF = ellipsoidR(add(sh, add(sc(arm, 0.010), M([0.034, -0.004, 0.004]))), frame(arm, [1, 0, 0]), [0.060, 0.034, 0.030]);
  const girdle = (x, y, z) => {
    let d = smin(trap(x, y, z), delt(x, y, z), 0.07);
    d = smin(d, deltF(x, y, z), 0.02);
    d = smin(d, clav(x, y, z), 0.02);
    return d;
  };
  P('omuz.' + side, ['clavicle.' + side, 'shoulder01.' + side, 'upperarm01.' + side], girdle, bbOf([M([-0.06, 0.0, 1.38]), M([0.09, 0.28, 1.50]), add(sh, sc(arm, 0.11))], 0.06), 0.042);

  // üst kol (φ = 0 ön/pazı, π arka/üç başlı, +π/2 dış yan): elips taban + kas tümsekleri
  const G1 = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
  const ru1 = cr1([[0, 0.051], [0.5, 0.048], [0.80, 0.041], [0.88, 0.038], [1, 0.032]]), rv1 = cr1([[0, 0.054], [0.5, 0.046], [0.80, 0.042], [0.88, 0.043], [1, 0.036]]);
  const Rua = (t, p) => ellR(ru1(t), rv1(t), p) + 0.0085 * ga(p, 0, 0.85) * G1(t, 0.55, 0.22) + 0.0080 * ga(p, Math.PI, 1.0) * G1(t, 0.38, 0.25)
    + 0.0060 * ga(p, 1.3, 0.8) * G1(t, 0.18, 0.16) - 0.0020 * ga(p, 1.57, 0.35) * G1(t, 0.62, 0.12);
  const upper = limb(sh, add(el, sc(arm, 0.035)), [1, 0, 0], Rua, { sgn: s, capK: 0.015 });
  P('üstkol.' + side, ['upperarm01.' + side, 'upperarm02.' + side], upper, bbOf([sh, el], 0.075), 0.02);

  // ön kol (φ = 0 avuç/fleksör yüzü, π sırt/ekstansör, +π/2 başparmak yanı): bileğe doğru basıklaşır
  const Nf = [0.024, -0.735 * s, -0.677];
  const ru2 = cr1([[0, 0.033], [0.08, 0.039], [0.25, 0.042], [0.6, 0.030], [0.92, 0.0195], [1, 0.0195]]), rv2 = cr1([[0, 0.038], [0.08, 0.046], [0.25, 0.046], [0.6, 0.035], [0.92, 0.0285], [1, 0.0290]]);
  const Rfa = (t, p) => ellR(ru2(t), rv2(t), p) + 0.0060 * ga(p, 1.3, 0.6) * G1(t, 0.22, 0.2) + 0.0040 * ga(p, -0.4, 0.7) * G1(t, 0.28, 0.2)
    + 0.0035 * ga(p, -2.3, 0.6) * G1(t, 0.25, 0.2) + 0.0060 * ga(p, Math.PI, 0.5) * G1(t, 0.07, 0.05) + 0.0025 * ga(p, -2.3, 0.35) * G1(t, 0.95, 0.04);
  const lower = limb(add(el, sc(fore, -0.035)), add(wr, sc(fore, 0.006)), Nf, Rfa, { sgn: s, capK: 0.012 });
  P('önkol.' + side, ['lowerarm01.' + side, 'lowerarm02.' + side], lower, bbOf([el, wr], 0.065), 0.022);

  // el
  const Fh = [0.738, 0.466 * s, -0.479], Nh = [0.024, -0.735 * s, -0.677];
  const Ah = [Fh[1] * Nh[2] - Fh[2] * Nh[1], Fh[2] * Nh[0] - Fh[0] * Nh[2], Fh[0] * Nh[1] - Fh[1] * Nh[0]];
  const hand = buildHand(wr, Fh, s > 0 ? Ah : sc(Ah, -1), s < 0);
  const hpts = [wr, hand.toW(0.21, 0, 0), hand.toW(0.05, -0.08, 0.03), hand.toW(0.1, 0.05, 0)];
  P('el.' + side, ['wrist.' + side], hand.f, bbOf(hpts, 0.04), 0.012);

  // uyluk (φ = 0 ön, +π/2 dış yan, −π/2 iç): dörtlü kas, iç geniş kas damlası, arka grup, adduktorlar
  const hp = j('upperleg01').head, kn = j('lowerleg01').head, an = j('foot').head;
  const shin = nrm(sub(an, kn));
  const thA = M([0.004, 0.092, 0.930]), thB = add(kn, sc(shin, 0.035));
  const ru3 = cr1([[0, 0.092], [0.2, 0.088], [0.5, 0.075], [0.8, 0.058], [0.925, 0.050], [1, 0.043]]), rv3 = cr1([[0, 0.092], [0.2, 0.082], [0.5, 0.069], [0.8, 0.055], [0.925, 0.051], [1, 0.044]]);
  const Rth = (t, p) => ellR(ru3(t), rv3(t), p) + 0.0080 * ga(p, 0.1, 0.7) * G1(t, 0.45, 0.30) + 0.0060 * ga(p, 1.2, 0.6) * G1(t, 0.55, 0.30)
    + 0.0085 * ga(p, -0.85, 0.45) * G1(t, 0.80, 0.075) + 0.0045 * ga(p, Math.PI, 1.1) * G1(t, 0.40, 0.30) + 0.0050 * ga(p, -1.7, 0.6) * G1(t, 0.15, 0.2)
    - 0.0020 * ga(p, 1.75, 0.25) * G1(t, 0.6, 0.3);
  const upperLeg = limb(thA, thB, [1, 0, 0], Rth, { sgn: s, capK: 0.03 });
  const troch = ellipsoid(M([0.000, 0.148, 0.885]), [0.036, 0.016, 0.046]);
  const uleg = (x, y, z) => smin(upperLeg(x, y, z), troch(x, y, z), 0.04);
  P('uyluk.' + side, ['upperleg01.' + side, 'upperleg02.' + side], uleg, bbOf([M([0.0, 0.0, 0.98]), M([0.0, 0.22, 0.98]), kn], 0.10), 0.03);

  // diz ve baldır (φ = 0 ön/kaval, π arka/baldır kası)
  const patella = ellipsoidR(add(kn, M([0.044, 0.000, 0.010])), frame([0.1, 0, 1], [1, 0, 0]), [0.024, 0.021, 0.010]);
  const patTend = capsule(add(kn, M([0.040, 0, -0.014])), add(kn, M([0.036, 0, -0.050])), 0.0075);
  const ru4 = cr1([[0, 0.043], [0.092, 0.050], [0.32, 0.050], [0.63, 0.036], [0.87, 0.028], [1, 0.030]]), rv4 = cr1([[0, 0.044], [0.092, 0.052], [0.32, 0.046], [0.63, 0.033], [0.87, 0.027], [1, 0.031]]);
  const Rcf = (t, p) => ellR(ru4(t), rv4(t), p) + 0.0150 * ga(p, -2.55, 0.65) * G1(t, 0.35, 0.13) + 0.0115 * ga(p, 2.55, 0.55) * G1(t, 0.31, 0.11)
    + 0.0040 * ga(p, 0.45, 0.45) * G1(t, 0.37, 0.20) - 0.0035 * ga(p, 2.15, 0.35) * G1(t, 0.89, 0.07) - 0.0035 * ga(p, -2.15, 0.35) * G1(t, 0.89, 0.07);
  const calf = limb(add(kn, sc(shin, -0.045)), add(an, sc(shin, 0.012)), [1, 0, 0], Rcf, { sgn: s, capK: 0.015 });
  const malM = ellipsoid(M([0.020, 0.172, 0.078]), [0.013, 0.010, 0.014]), malL = ellipsoid(M([0.006, 0.220, 0.066]), [0.012, 0.010, 0.014]);
  const lowerLeg = (x, y, z) => {
    let d = smin(calf(x, y, z), patella(x, y, z), 0.014); d = smin(d, patTend(x, y, z), 0.012);
    d = smin(d, malM(x, y, z), 0.012); d = smin(d, malL(x, y, z), 0.012);
    return d;
  };
  P('baldır.' + side, ['lowerleg01.' + side, 'lowerleg02.' + side], lowerLeg, bbOf([kn, an, M([-0.07, 0.195, 0.04])], 0.08), 0.03);

  // ayak: topuk, kemer (iç yan yüksek), tarak, top (metatars başları), parmaklar ve tırnaklar; taban z = 0'da düz
  const heel = ellipsoid(M([-0.022, 0.196, 0.036]), [0.042, 0.033, 0.038]);
  const mid = ellipsoidR(M([0.055, 0.200, 0.036]), frame([1, s * 0.03, -0.18], [0, 0, 1]), [0.085, 0.040, 0.030]);
  const dorsum = ellipsoidR(M([0.040, 0.196, 0.056]), frame([1, 0, -0.45], [0, 0, 1]), [0.070, 0.030, 0.022]);
  const ball = ellipsoidR(M([0.138, 0.202, 0.022]), frame([0.25, s * 1, 0], [0, 0, 1]), [0.054, 0.034, 0.021]);
  const latEdge = ellipsoidR(M([0.070, 0.228, 0.020]), frame([1, s * 0.12, 0], [0, 0, 1]), [0.080, 0.018, 0.019]);
  const TOES = [ // [taban y, uç x, yarıçap, uç z]
    [0.170, 0.222, 0.0130, 0.013], [0.190, 0.213, 0.0092, 0.011], [0.206, 0.203, 0.0088, 0.010], [0.220, 0.191, 0.0084, 0.0095], [0.234, 0.175, 0.0080, 0.009]];
  const toeF = TOES.map(([ty, tx, r, tz], i) => {
    const a = M([0.150 - i * 0.006, ty - (i === 0 ? 0.004 : 0), 0.020]), b = M([tx - r * 0.7, ty + (i === 0 ? -0.002 : 0.004 * (i - 2)), tz]);
    const mid2 = lerp3(a, b, 0.55); mid2[2] += 0.004;
    const c1 = roundCone(a, mid2, r * 1.02, r * 0.98), c2 = roundCone(mid2, b, r * 0.98, r * 0.92);
    return { f: (x, y, z) => smin(c1(x, y, z), c2(x, y, z), 0.004), tip: b, r, a };
  });
  const archCut = ellipsoidR(M([0.055, 0.168, 0.004]), frame([1, 0, 0], [0, 0, 1]), [0.055, 0.022, 0.016]);
  const footF = (x, y, z) => {
    let d = smin(heel(x, y, z), mid(x, y, z), 0.03);
    d = smin(d, dorsum(x, y, z), 0.03); d = smin(d, ball(x, y, z), 0.025); d = smin(d, latEdge(x, y, z), 0.02);
    let dt = 1e9; for (const t of toeF) dt = Math.min(dt, t.f(x, y, z));
    d = smin(d, dt, 0.006);
    d = ssub(d, archCut(x, y, z), 0.012);
    // tırnaklar: parmak ucunun üstünde hafif kabartı + kenar oluğu
    for (const t of toeF) {
      const q = Math.hypot((x - (t.tip[0] - t.r * 0.25)) / (t.r * 1.05), (y - t.tip[1]) / (t.r * 0.80));
      if (q < 1.6 && z > t.tip[2]) d -= 0.00025 * Math.exp(-(((q - 1) / 0.12) ** 2)) * sm(-0.5, 0.2, 1 - q) - 0.00018 * (1 - sm(0.85, 1.0, q)) * sm(t.tip[2], t.tip[2] + t.r * 0.6, z);
    }
    d = smax(d, -z, 0.006);                                                                      // düz taban
    return d;
  };
  P('ayak.' + side, ['foot.' + side, 'toes.' + side], footF, bbOf([M([-0.07, 0.15, 0.0]), M([0.24, 0.26, 0.11])], 0.02), 0.02);
  // ağırlık için parmak parçaları (ayak: başparmak dahil hepsi toes kemiğine)
  return { parts, hand, toeF };
}

export function buildBody() {
  const parts = [];
  parts.push({ name: 'gövde', bone: ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01'], f: torso(), bb: [[-0.16, -0.21, 0.76], [0.15, 0.21, 1.53]], k: 0.02 });
  const L = limbs('L'), R = limbs('R');
  parts.push(...L.parts, ...R.parts);
  return { parts, hands: { L: L.hand, R: R.hand } };
}
