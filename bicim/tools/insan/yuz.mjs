// tools/insan/yuz.mjs: yüz ve başın yanları, silindirik yükseklik alanı olarak: dikey bir eksenden yarıçap ρ = F(θ, z).
// Her z düzeyinde yatay kesit: önde süperelips (orta çizgi profili P(z), yarı genişlik W, derinlik D, üs n),
// arkada elips. Kesit eğrisine normal boyunca özellikler eklenir: göz çukurları, kaş kemeri, elmacık, şakak,
// burun ve kanatları, dudaklar, filtrum. Sonra her açı için eksenden ışınla kesişim → ızgara. SDF ≈
// (ρ − F) / √(1 + (F_θ/ρ)² + F_z²). Düzlemsel yükseklik alanının aksine yanlar dikleşmez.
import { cr1, clamp, sm, mix } from './sdf.mjs';

// orta çizgi (burun ve dudak kırmızısı hariç) — z: x
const PROF = [[1.470, 0.070], [1.485, 0.098], [1.502, 0.128], [1.509, 0.143], [1.517, 0.1530], [1.522, 0.1530], [1.533, 0.1490], [1.542, 0.1505],
  [1.555, 0.1515], [1.565, 0.1550], [1.575, 0.1540], [1.590, 0.1500], [1.605, 0.1495], [1.625, 0.1500], [1.640, 0.1510], [1.652, 0.1560],
  [1.665, 0.1525], [1.680, 0.1470], [1.695, 0.1390], [1.710, 0.1250], [1.725, 0.1020], [1.740, 0.070]];
// yatay kesit: yarı genişlik W, önden en geniş noktaya derinlik D, süperelips üssü n (büyük → düz ön)
const SEC = [[1.470, 0.046, 0.060, 1.9], [1.495, 0.042, 0.088, 1.8], [1.512, 0.043, 0.098, 2.0], [1.530, 0.048, 0.103, 2.0], [1.555, 0.056, 0.107, 1.95],
  [1.580, 0.069, 0.104, 2.0], [1.600, 0.075, 0.100, 2.15], [1.627, 0.073, 0.100, 2.3], [1.650, 0.069, 0.105, 2.3], [1.670, 0.066, 0.110, 2.2],
  [1.700, 0.066, 0.110, 2.1], [1.745, 0.060, 0.100, 2.1]];
// ayna toplamlı Gauss: y = 0'da türev sıfır (orta çizgide dikiş olmaz)
const g2 = (y, c, r) => Math.exp(-(((y - c) / r) ** 2)) + Math.exp(-(((y + c) / r) ** 2));
const g1 = (u) => Math.exp(-u * u);
// burun: profil yüksekliği (tabanın üstünde) ve yarı genişlik
const NOSE = [[1.643, 0.0000, 0.0100], [1.636, 0.0012, 0.0105], [1.625, 0.0035, 0.0095], [1.612, 0.0070, 0.0085], [1.600, 0.0117, 0.0085],
  [1.594, 0.0152, 0.0090], [1.590, 0.0187, 0.0098], [1.5865, 0.0204, 0.0102], [1.583, 0.0195, 0.0098], [1.579, 0.0160, 0.0082],
  [1.576, 0.0109, 0.0058], [1.5735, 0.0047, 0.0046], [1.571, 0.0000, 0.0040]].reverse();

export function buildFaceHF(opt = {}) {
  const P = cr1(PROF);
  const nH = cr1(NOSE.map(r => [r[0], r[1]])), nW = cr1(NOSE.map(r => [r[0], r[2]]));
  const sW = cr1(SEC.map(r => [r[0], r[1]])), sD = cr1(SEC.map(r => [r[0], r[2]])), sN = cr1(SEC.map(r => [r[0], r[3]]));
  const AX = opt.axis ?? 0.045, XB = -0.050;   // eksen x'i, arka sınır
  // --- kemik/yumuşak doku özellikleri (normal boyunca, m) ---
  const bone = (ay, z) => {
    let x = 0;
    const zr = z > 1.6285 ? 0.0105 : 0.0140;
    x -= 0.0195 * g2(ay, 0.0310, 0.0175) * g1((z - 1.6285) / zr);          // göz çukuru
    x += 0.0045 * g2(ay, 0.0260, 0.0220) * g1((z - 1.6515) / 0.0058);       // kaş kemeri
    x += 0.0020 * g1(ay / 0.010) * g1((z - 1.650) / 0.008);                  // glabella
    x += 0.0050 * g2(ay, 0.0560, 0.0170) * g1((z - 1.6050) / 0.0140);       // elmacık (erkek yüzü elmacıkta en geniş)
    x += 0.0035 * g2(ay, 0.0440, 0.0200) * g1((z - 1.5870) / 0.0150);       // yanak yastığı
    x -= 0.0085 * g2(ay, 0.0640, 0.0120) * g1((z - 1.6550) / 0.0200);       // şakak çukuru
    return x;
  };
  // --- burun ---
  const nose = (ay, z) => {
    let h = 0;
    if (z > 1.569 && z < 1.645) {
      const H = Math.max(0, nH(z)), W = nW(z) * 1.25, u = ay / W;
      if (u < 1) { const p = mix(1.15, 1.6, sm(1.595, 1.625, z)); h = H * Math.pow(Math.cos(Math.PI * 0.5 * u), p); }
      h += 0.0008 * g2(ay, 0.0040, 0.0030) * g1((z - 1.5875) / 0.0035);    // uç: çift kubbe
    }
    // burnun alt kütlesi (lobül + kanatlar): tek dışbükey kütle, iki yana omuz gibi genişler (çukur yok)
    const zc = 1.5805, dzc = z - zc;
    const am = 0.0065 * Math.exp(-((dzc / (dzc > 0 ? 0.0062 : 0.0040)) ** 2));
    const wm = 0.0175 - 0.0030 * sm(1.579, 1.590, z) - 0.0035 * sm(1.578, 1.570, z);
    const um = ay / wm;
    let out = h + (um < 1 ? am * Math.pow(1 - um * um, 1.3) : 0);
    // kanat–yanak oluğu: kanadın üst-arka sınırı boyunca
    const ex = Math.hypot((ay - 0.0100) / 0.0078, (z - 1.5800) / 0.0090);
    out -= 0.0006 * Math.exp(-(((ex - 1.0) / 0.20) ** 2)) * sm(0.010, 0.014, ay) * sm(1.5735, 1.5775, z);
    return out;
  };
  // --- dudaklar ---
  const MZ = 1.5545, MW = 0.0262;
  const lips = (ay, z) => {
    if (ay > MW + 0.008 || z < 1.522 || z > 1.588) return 0;
    const tC = Math.min(1, ay / MW);
    // yanal profil: köşede eğimi sıfır. (1 − t^2,2) köşede dik bitiyordu: dudak altında yanları düz, aşağı bakan raf
    const lat = Math.pow(1 - tC * tC, 1.5);
    const zs = MZ - 0.0006 * (1 - tC * tC);
    let add = 0;
    // üst dudak kırmızısı
    const zb = 1.5635 + 0.0012 * g2(ay, 0.0055, 0.0030) - 0.0004 * Math.exp(-((ay / 0.0018) ** 2)) - 0.0098 * Math.pow(tC, 2.2);
    if (z > zb + 0.0025) add += 0.0062 * lat * 0.5 * Math.exp(-(((z - zb) / 0.0045) ** 2));
    if (z >= zs && z <= zb + 0.0025) {
      const u = (z - zs) / Math.max(1e-4, zb - zs);
      const Au = 0.0062 * lat;
      if (u <= 1) add += Au * Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, Math.pow(u, 0.55) * 1.35)), 0.9) * (1 - 0.5 * Math.pow(u, 3));
      else add += Au * 0.5 * Math.exp(-(((z - zb) / 0.0045) ** 2));   // sınır üstünde deriye yumuşak geçiş (raf olmasın)
      // kırmızı sınır kabartısı (beyaz çizgi)
      add += 0.0005 * Math.exp(-(((z - zb) / 0.0010) ** 2)) * (1 - tC * tC);
      // üst dudak orta tüberkülü
      add += 0.0010 * Math.exp(-((ay / 0.0045) ** 2) - (((z - (zs + 0.0035)) / 0.0025) ** 2));
    }
    // alt dudak kırmızısı
    const zl = 1.5447 + 0.0092 * Math.pow(tC, 2.0);
    if (z <= zs && z >= zl - 0.0025) {
      const u = (zs - z) / Math.max(1e-4, zs - zl);
      const Al = 0.0066 * lat;
      if (u <= 1) add += Al * Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, Math.pow(u, 0.6) * 1.25)), 0.8) * (1 - 0.65 * Math.pow(u, 2.5));
      add += 0.0005 * Math.exp(-(((z - zl) / 0.0012) ** 2)) * (1 - tC * tC);
    }
    // alt dudak altı: çene oluğuna (mentolabiyal) yumuşak iniş; kırmızı sınırda raf bırakmaz
    if (z < zl) add += 0.0066 * lat * 0.35 * Math.exp(-(((zl - z) / (0.0045 * (1 - 0.5 * tC * tC))) ** 2));
    // filtrum sütunları ve oluğu
    if (z > 1.564 && z < 1.5745) {
      const t = (z - 1.564) / 0.0105;
      const yc = mix(0.0056, 0.0040, t);
      add += 0.0011 * g2(ay, yc, 0.0016) * sm(0, 0.2, t) * (1 - sm(0.8, 1, t));
      add -= 0.0005 * Math.exp(-((ay / 0.0022) ** 2)) * sm(0, 0.3, t) * (1 - sm(0.85, 1, t));
    }
    // modiolus: ağız köşesinin yanında yumuşak düğüm
    add += 0.0016 * g2(ay, 0.0300, 0.0045) * g1((z - 1.5550) / 0.0060);
    return add;
  };
  const feat = (ay, z) => bone(ay, z) + nose(ay, z) + lips(ay, z);

  // --- ızgara: θ ∈ [0, π] (simetrik), z ---
  const Z0 = 1.455, Z1 = 1.750, SZ = opt.step ?? 0.00025, NT = opt.nt ?? 1440;
  const nz = Math.round((Z1 - Z0) / SZ) + 1;
  const G = new Float64Array((NT + 1) * nz), G0 = new Float64Array((NT + 1) * nz);
  const NC = 2400;
  const th = new Float64Array(NC + 1), rh = new Float64Array(NC + 1);
  const curve = (z, withF, out) => {
    const W = sW(z), D = sD(z), n = sN(z), xc = P(z) - D;
    for (let i = 0; i <= NC; i++) {
      const t = i / NC;
      let x, y, nx, ny;
      if (t <= 0.5) {
        const a = t / 0.5 * Math.PI / 2, c = Math.cos(a), s_ = Math.sin(a);
        const pc = Math.pow(c, 2 / n), ps = Math.pow(s_, 2 / n);
        x = xc + D * pc; y = W * ps;
        nx = Math.pow(Math.max(pc, 1e-9), n - 1) / D; ny = Math.pow(Math.max(ps, 1e-9), n - 1) / W;
      } else {
        const a = (t - 0.5) / 0.5 * Math.PI / 2, Db = xc - XB;
        x = xc - Db * Math.sin(a); y = W * Math.cos(a);
        nx = -Math.sin(a) / Db; ny = Math.cos(a) / W;
      }
      const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
      const f = withF && t < 0.55 ? feat(y, z) * sm(0.55, 0.40, t) : 0;
      x += nx * f; y += ny * f;
      th[i] = Math.atan2(y, x - AX); rh[i] = Math.hypot(x - AX, y);
    }
    let i = 0;
    for (let j = 0; j <= NT; j++) {
      const T = j / NT * Math.PI;
      while (i < NC - 1 && th[i + 1] < T) i++;
      const u = clamp((T - th[i]) / Math.max(1e-9, th[i + 1] - th[i]), 0, 1);
      out[j] = rh[i] + (rh[i + 1] - rh[i]) * u;
    }
  };
  const row0 = new Float64Array(NT + 1), row1 = new Float64Array(NT + 1);
  for (let k = 0; k < nz; k++) {
    const z = Z0 + k * SZ;
    curve(z, false, row0); curve(z, true, row1);
    for (let j = 0; j <= NT; j++) { G0[j + (NT + 1) * k] = row0[j]; G[j + (NT + 1) * k] = row1[j] - row0[j]; }
  }
  // taban yüzeyini z (σ ≈ 5 mm) ve θ (σ ≈ 1,2°) boyunca yumuşat: tablo düğümlerinin eğrilik bantlarını siler
  const blur = (A, stride, n, count, other, sig) => {
    const R = Math.ceil(sig * 3), w = []; let ws = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-0.5 * (i / sig) ** 2); w.push(v); ws += v; }
    const tmp = new Float64Array(n);
    for (let o = 0; o < count; o++) {
      for (let i = 0; i < n; i++) { let s_ = 0; for (let k = -R; k <= R; k++) { const ii = clamp(i + k, 0, n - 1); s_ += w[k + R] * A[other(o) + ii * stride]; } tmp[i] = s_ / ws; }
      for (let i = 0; i < n; i++) A[other(o) + i * stride] = tmp[i];
    }
  };
  blur(G0, NT + 1, nz, NT + 1, o => o, (opt.blurZ ?? 0.005) / SZ);
  blur(G0, 1, NT + 1, nz, o => o * (NT + 1), (opt.blurT ?? 1.2) / (180 / NT));
  for (let q = 0; q < G.length; q++) G[q] += G0[q];
  const DT = Math.PI / NT;
  const at = (j, k) => G[clamp(j, 0, NT) + (NT + 1) * clamp(k, 0, nz - 1)];
  const sample = (T, z) => {
    const fj = T / DT, fk = (z - Z0) / SZ, j = Math.floor(fj), k = Math.floor(fk), u = fj - j, v = fk - k;
    const a = at(j, k), b = at(j + 1, k), c = at(j, k + 1), d = at(j + 1, k + 1);
    return [(a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v, ((b - a) * (1 - v) + (d - c) * v) / DT, ((c - a) * (1 - u) + (d - b) * u) / SZ];
  };
  const sdf = (x, y, z) => {
    const dx = x - AX, ay = Math.abs(y), r = Math.hypot(dx, ay);
    const T = Math.atan2(ay, dx);
    const [F, gT, gZ] = sample(T, z);
    return (r - F) / Math.sqrt(1 + (gT / Math.max(r, 0.01)) ** 2 + gZ * gZ);
  };
  return { sdf, feat, P };
}
