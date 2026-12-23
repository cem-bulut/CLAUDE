// tools/araba/kit.mjs: otomobil modelleme takımı (Node, çevrimdışı).
// Gövde: SDF heykel (yumuşak birleşimli loft, tekerlek yuvası, çamurluk yayı, yuvarlak kutu) → seyrek surface nets →
// köşeler Newton adımlarıyla yüzeye oturtulur, normaller SDF gradyanından (pürüzsüz gölgeleme).
// Paneller (cam, far, stop, ızgara): 2B çerçeve yüzeye ışınla izdüşürülür, normal boyunca birkaç mm dışarı alınır;
// böylece cam kenarları ağ çözünürlüğünden bağımsız, keskin çıkar.
// Tekerlek: dönel profil (lastik, jant), tel/ahşap/alaşım jant kolları.
// Çıktı: films/varlik/araba_<ad>.json (bicim-araba-1), lib/araba.js okur.
//
// Koordinatlar: x ileri, y sol, z yukarı, metre; zemin z = 0; orijin iki aks ortası.

import { surfaceNets, quadsToTris, remesh } from '../insan/ag.mjs';
import { smin, smax, clamp, mix, sm, cr1 } from '../insan/sdf.mjs';
export { smin, smax, clamp, mix, sm, cr1 };

/* ============================== SDF ilkelleri ============================== */

/** 2B yuvarlak kutu (merkez 0), yarı boyut (a, b), köşe r */
export const rbox2 = (u, v, a, b, r) => {
  r = Math.min(r, a, b);
  const qx = Math.abs(u) - a + r, qy = Math.abs(v) - b + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

/** 3B yuvarlak kutu (eksen hizalı) */
export const rbox = (c, h, r) => (x, y, z) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

/** Kapsül a → b, yarıçap r */
export const capsule = (a, b, r) => (x, y, z) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r;
};

/** Silindir: eksen 'x'|'y'|'z', merkez c, yarıçap r, yarı uzunluk h, kenar yuvarlama e */
export const cyl = (axis, c, r, h, e = 0) => (x, y, z) => {
  const p = [x - c[0], y - c[1], z - c[2]];
  const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const a = p[i], q = Math.hypot(p[(i + 1) % 3], p[(i + 2) % 3]);
  return rbox2(q, a, r, h, e);   // q ≥ 0 olduğundan rbox2 doğru çalışır (|q| = q)
};

/** Halka (torus): eksen, merkez, büyük R, küçük r */
export const torus = (axis, c, R, r) => (x, y, z) => {
  const p = [x - c[0], y - c[1], z - c[2]];
  const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const q = Math.hypot(p[(i + 1) % 3], p[(i + 2) % 3]) - R;
  return Math.hypot(q, p[i]) - r;
};

/** Eksenli simit: merkez c, birim eksen a, büyük R, küçük r (eğik direksiyon simidi) */
export const torusA = (c, a, R, r) => (x, y, z) => {
  const qx = x - c[0], qy = y - c[1], qz = z - c[2], h = qx * a[0] + qy * a[1] + qz * a[2];
  const rho = Math.hypot(qx - a[0] * h, qy - a[1] * h, qz - a[2] * h);
  return Math.hypot(rho - R, h) - r;
};

/** 2B çokgen işaretli uzaklığı (içi negatif). pts: [[u, v], …] kapalı kabul edilir */
export function sdPoly(pts, u, v) {
  let d = (u - pts[0][0]) ** 2 + (v - pts[0][1]) ** 2, s = 1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i++) {
    const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1], wx = u - pts[i][0], wy = v - pts[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12), 0, 1);
    const bx = wx - ex * t, by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = v >= pts[i][1], c2 = v < pts[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

/** Elipsoit (yaklaşık mesafe) */
export const ellipsoid = (c, r) => (x, y, z) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
  const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
};

/**
 * Loft: boy boyunca (x) değişen yuvarlak kutu kesitleri. İstasyonlar [[x, W, zb, zt, rTop, rBot, tumble], …]
 * (Catmull–Rom). W yarı genişlik, zb/zt alt/üst, rTop/rBot üst/alt köşe yarıçapı, tumble: üstte içe çekilme (m).
 * Uçlarda x0/x1 düzlemleriyle (kEnd) kapanır. Kesit boy boyunca değiştiği için mesafe yaklaşıktır.
 */
export function loft(st, opt = {}) {
  const col = j => cr1(st.map(s => [s[0], s[j] ?? 0]));
  const W = col(1), ZB = col(2), ZT = col(3), RT = col(4), RB = col(5), TU = col(6);
  const x0 = st[0][0], x1 = st[st.length - 1][0], kEnd = opt.kEnd ?? 0.05;
  const f = (x, y, z) => {
    const xc = clamp(x, x0, x1);
    const w = W(xc), zb = ZB(xc), zt = ZT(xc);
    const zc = (zb + zt) / 2, H = Math.max(0.005, (zt - zb) / 2);
    const t = clamp((z - zc) / H, 0, 1);
    const ww = Math.max(0.005, w - TU(xc) * t * t);
    const r = z > zc ? RT(xc) : RB(xc);
    let d = rbox2(y, z - zc, ww, H, r);
    d = smax(d, Math.max(x0 - x, x - x1), kEnd);
    return d;
  };
  f.W = W; f.ZB = ZB; f.ZT = ZT; f.x0 = x0; f.x1 = x1;
  return f;
}

/** Tekerlek yuvası oyması: gövde f'den, (xw, zw) merkezli R yarıçaplı silindir; yalnız dış |y| > yIn kısmı */
export const archCut = (f, xw, zw, R, yIn, k = 0.02) => (x, y, z) => {
  const d = f(x, y, z);
  const c = Math.max(Math.hypot(x - xw, z - zw) - R, yIn - Math.abs(y));
  return smax(d, -c, k);
};

/**
 * Çamurluk yayı: (xw, zw) merkezli, R yarıçaplı, t kalınlıkta, y = yc ± hw genişlikte şerit; açı a0 → a1 (derece,
 * 0 = ileri +x, 90 = yukarı). r kenar yuvarlama.
 */
export const fenderArc = (xw, zw, R, t, yc, hw, a0, a1, r = 0.01) => (x, y, z) => {
  const dx = x - xw, dz = z - zw;
  const rho = Math.hypot(dx, dz);
  let ang = Math.atan2(dz, dx) * 180 / Math.PI;
  const am = (a0 + a1) / 2, ah = (a1 - a0) / 2;
  let da = ang - am; da -= 360 * Math.round(da / 360);
  const arcOut = (Math.abs(da) - ah) * Math.PI / 180 * R;   // açısal sınırın dışına uzaklık (yay boyu)
  const radial = Math.abs(rho - R - t / 2) - t / 2;
  const lateral = Math.abs(y - yc) - hw;
  const q = [Math.max(radial + r, 0), Math.max(lateral + r, 0), Math.max(arcOut + r, 0)];
  return Math.hypot(...q) + Math.min(Math.max(radial, lateral, arcOut) + r, 0) - r;
};

/** y'ye göre ayna: f'yi |y| ile çağırır */
export const mirror = f => (x, y, z) => f(x, Math.abs(y), z);

/** Birleşim listesi (k: yumuşaklık) */
export const union = (fs, k = 0) => (x, y, z) => {
  let d = 1e9;
  for (const f of fs) d = smin(d, f(x, y, z), k);
  return d;
};

/* ============================== Ağ üretimi ============================== */

export const gradAt = (f, x, y, z, e = 4e-4) => {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l, l / (2 * e)];
};

/**
 * SDF → üçgen ağ. h ızgara adımı; bb [[x0,y0,z0],[x1,y1,z1]]. Köşeler yüzeye oturtulur (Newton), normaller gradyandan.
 * smooth: oturtmadan önce Laplace yumuşatma tur sayısı (surface nets basamaklarını giderir).
 */
export function meshSDF(f, bb, h, opt = {}) {
  const sn = surfaceNets(f, bb[0], bb[1], h, { lipschitz: opt.lip ?? 2.2 });
  let P = Float64Array.from(sn.P), T = quadsToTris(P, sn.Q);
  if (opt.adapt !== false) {
    // eğriliğe uyumlu boyut alanı: SDF Laplasyeni ≈ κ1 + κ2; kenar ≈ 0,25 / |lap| (≈ 15° / kenar)
    const e = 0.006, [s0, s1] = opt.sizeRange || [0.007, 0.045];
    const size = (x, y, z) => {
      const c = f(x, y, z) * 6;
      const lap = (f(x + e, y, z) + f(x - e, y, z) + f(x, y + e, z) + f(x, y - e, z) + f(x, y, z + e) + f(x, y, z - e) - c) / (e * e);
      return clamp(0.25 / (Math.abs(lap) + 1e-3), s0, s1);
    };
    const r = remesh(P, T, f, size, { iters: opt.iters ?? 6, projectFrom: 2 });
    P = Float64Array.from(r.P); T = Int32Array.from(r.T);
  }
  const nv = P.length / 3;
  // komşuluk
  const nb = Array.from({ length: nv }, () => new Set());
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { const a = T[i + k], b = T[i + (k + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  const N = new Float32Array(nv * 3);
  for (let it = 0; it < (opt.smooth ?? 3); it++) {
    const Q = P.slice();
    for (let v = 0; v < nv; v++) {
      let sx = 0, sy = 0, sz = 0, c = 0;
      for (const u of nb[v]) { sx += P[u * 3]; sy += P[u * 3 + 1]; sz += P[u * 3 + 2]; c++; }
      if (c) { Q[v * 3] = mix(P[v * 3], sx / c, 0.5); Q[v * 3 + 1] = mix(P[v * 3 + 1], sy / c, 0.5); Q[v * 3 + 2] = mix(P[v * 3 + 2], sz / c, 0.5); }
    }
    P.set(Q);
    // yüzeye oturt
    for (let v = 0; v < nv; v++) {
      for (let s = 0; s < 3; s++) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], d = f(x, y, z);
        if (Math.abs(d) < 1e-5) break;
        const g = gradAt(f, x, y, z);
        const st = d / Math.max(0.3, g[3]);
        P[v * 3] -= g[0] * st; P[v * 3 + 1] -= g[1] * st; P[v * 3 + 2] -= g[2] * st;
      }
    }
  }
  for (let v = 0; v < nv; v++) { const g = gradAt(f, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); N[v * 3] = g[0]; N[v * 3 + 1] = g[1]; N[v * 3 + 2] = g[2]; }
  return { P: Float32Array.from(P), N, T: Uint32Array.from(T) };
}

/** Işın yürütme: o noktasından dir yönünde f = 0 kesişimi (yoksa null) */
export function rayHit(f, o, dir, tMax = 3) {
  let t = 0, prev = f(o[0], o[1], o[2]);
  const step = 0.004;
  if (prev < 0) return null;
  while (t < tMax) {
    const d = Math.max(step, prev * 0.45);
    const tn = t + d, x = o[0] + dir[0] * tn, y = o[1] + dir[1] * tn, z = o[2] + dir[2] * tn, v = f(x, y, z);
    if (v < 0) {
      let a = t, b = tn;
      for (let i = 0; i < 30; i++) { const m = (a + b) / 2; const w = f(o[0] + dir[0] * m, o[1] + dir[1] * m, o[2] + dir[2] * m); if (w < 0) b = m; else a = m; }
      return [o[0] + dir[0] * b, o[1] + dir[1] * b, o[2] + dir[2] * b];
    }
    t = tn; prev = v;
  }
  return null;
}

/** Çoklu çizgi boyunca yay uzunluğuna göre parametrik nokta (s ∈ [0,1]) */
const polyAt = (pts, s) => {
  if (pts.length === 1) return pts[0];
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tl = s * L[L.length - 1];
  let i = 1; while (i < pts.length - 1 && L[i] < tl) i++;
  const u = (tl - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]);
  return [mix(pts[i - 1][0], pts[i][0], u), mix(pts[i - 1][1], pts[i][1], u)];
};

/**
 * İzdüşüm paneli. Bölge, iki 2B çoklu çizgi (alt kenar `lo`, üst kenar `hi`; ikisi de aynı yönde) arasında kalan alandır.
 * plane: 'xz' (yan cam; ışın ∓y), 'yz' (ön/arka; ışın ∓x), 'xy' (üst; ışın −z). side: ışının geldiği taraf (+1/−1).
 * offset: normal boyunca dışarı alma (m). inset: kenardan içeri çekme (m). round: köşe yumuşatma payı (0..0,5).
 * Ayna: mirror true ise y < 0 tarafı da üretilir (yalnız 'xz').
 */
export function panel(f, { plane = 'xz', lo, hi, side = 1, offset = 0.003, ns = 40, nt = 14, mirror = false, round = 0.12, depth = 3 } = {}) {
  const P = [], N = [], T = [];
  const sides = plane === 'xz' && mirror ? [side, -side] : [side];
  for (const sg of sides) {
    const grid = [];
    for (let i = 0; i <= ns; i++) {
      const s = i / ns, a = polyAt(lo, s), b = polyAt(hi, s);
      const row = [];
      for (let j = 0; j <= nt; j++) {
        const t = j / nt;
        // köşe yuvarlama: uç sütunlarda üst/alt kenarı içeri çek (yuvarlatılmış dikdörtgen hissi)
        const e = round > 0 ? Math.max(0, 1 - Math.min(s, 1 - s) / round) : 0;
        const tt = 0.5 + (t - 0.5) * Math.sqrt(Math.max(0, 1 - e * e)) ;
        const u = mix(a[0], b[0], tt), v = mix(a[1], b[1], tt);
        let o, dir;
        if (plane === 'xz') { o = [u, sg * depth, v]; dir = [0, -sg, 0]; }
        else if (plane === 'yz') { o = [sg * depth, u, v]; dir = [-sg, 0, 0]; }
        else { o = [u, v, depth]; dir = [0, 0, -1]; }
        const hit = rayHit(f, o, dir, depth * 2);
        if (!hit) { row.push(-1); continue; }
        const g = gradAt(f, ...hit);
        P.push(hit[0] + g[0] * offset, hit[1] + g[1] * offset, hit[2] + g[2] * offset);
        N.push(g[0], g[1], g[2]);
        row.push(P.length / 3 - 1);
      }
      grid.push(row);
    }
    for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      // dışa bakan yön: normal ile üçgen normalini karşılaştır
      const tri = [a, b, c, a, c, d];
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * N[a * 3] + cy * N[a * 3 + 1] + cz * N[a * 3 + 2] < 0) T.push(a, c, b, a, d, c); else T.push(...tri);
    }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), T: Uint32Array.from(T) };
}

/**
 * Kubbe paneli: x0..x1 boyunca her kesitte (x, 0, zc) merkezinden yz düzleminde −th..+th açılarıyla dışarıdan içeri ışın
 * atılır (0 = yukarı, ±90° = yan). Tek katmanlı, temiz bir cam yüzey verir (ince SDF kabuğu ağa dökülünce katmanlar karışır).
 */
export function domePanel(f, { x0, x1, zc, th = 92, nx = 120, nt = 64, offset = 0.003, R = 3 } = {}) {
  const P = [], N = [], T = [], grid = [];
  for (let i = 0; i <= nx; i++) {
    const x = mix(x0, x1, i / nx), row = [];
    for (let j = 0; j <= nt; j++) {
      const a = (-th + 2 * th * j / nt) * Math.PI / 180, dy = Math.sin(a), dz = Math.cos(a);
      const hit = rayHit(f, [x, dy * R, zc + dz * R], [0, -dy, -dz], R * 1.2);
      if (!hit || hit[2] < zc - 0.03) { row.push(-1); continue; }
      const g = gradAt(f, ...hit);
      P.push(hit[0] + g[0] * offset, hit[1] + g[1] * offset, hit[2] + g[2] * offset); N.push(g[0], g[1], g[2]);
      row.push(P.length / 3 - 1);
    }
    grid.push(row);
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) {
    const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * N[a * 3] + cy * N[a * 3 + 1] + cz * N[a * 3 + 2] < 0) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d);
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), T: Uint32Array.from(T) };
}

/** panel() ile aynı yuvarlatılmış bölgenin 2B dış çizgisi (cam açıklığını oymak için) */
export function panelOutline(lo, hi, round = 0.12, n = 80) {
  const at = (s, t) => {
    const e = round > 0 ? Math.max(0, 1 - Math.min(s, 1 - s) / round) : 0;
    const tt = 0.5 + (t - 0.5) * Math.sqrt(Math.max(0, 1 - e * e));
    const a = polyAt(lo, s), b = polyAt(hi, s);
    return [mix(a[0], b[0], tt), mix(a[1], b[1], tt)];
  };
  const out = [];
  for (let i = 0; i <= n; i++) out.push(at(i / n, 0));
  for (let i = n; i >= 0; i--) out.push(at(i / n, 1));
  return out;
}

/** Yüzeye izdüşürülmüş ince şerit (kapı aralığı, yazı çizgisi): 2B çoklu çizgi pts, genişlik w */
export function stroke(f, { plane = 'xz', pts, w = 0.004, side = 1, mirror = false, offset = 0.0025, seg = 0.015, depth = 3 } = {}) {
  const lo = [], hi = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    lo.push([pts[i][0] + ty * w / 2, pts[i][1] - tx * w / 2]); hi.push([pts[i][0] - ty * w / 2, pts[i][1] + tx * w / 2]);
  }
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return panel(f, { plane, lo, hi, side, mirror, offset, ns: Math.max(1, Math.ceil(L / seg)), nt: 1, round: 0, depth });
}

/* Plaka yazısı için basit çizgi yazı tipi: 4×6 ızgara */
const GLYPH = {
  '0': [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]], '1': [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
  '2': [[[0, 6], [4, 6], [4, 3], [0, 3], [0, 0], [4, 0]]], '3': [[[0, 6], [4, 6], [4, 0], [0, 0]], [[1, 3], [4, 3]]],
  '4': [[[0, 6], [0, 3], [4, 3]], [[3, 6], [3, 0]]], '5': [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  '6': [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]], '7': [[[0, 6], [4, 6], [2, 0]]],
  '8': [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[0, 3], [4, 3]]], '9': [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 3], [4, 3]]],
  A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 3], [4, 3]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]], K: [[[0, 6], [0, 0]], [[4, 6], [0, 3], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  V: [[[0, 6], [2, 0], [4, 6]]], T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
};
/**
 * Plaka: ön (side 1) ya da arka (side −1) yüzeye izdüşürülmüş levha + yazı. zc merkez yüksekliği, W×H ölçü (m).
 * Dönüş: [{mat, mesh}] (plate, plateText, plateBand). band: sol kenarda mavi şerit.
 */
export function plate(f, { side = 1, zc, yc = 0, text = '34 AB 123', W = 0.52, H = 0.11, band = true } = {}) {
  const out = [], hw = W / 2, hh = H / 2;
  const rect = (y0, y1, z0, z1) => ({ lo: [[y0, z0], [y1, z0]], hi: [[y0, z1], [y1, z1]] });
  out.push({ mat: 'plate', mesh: panel(f, { plane: 'yz', side, ...rect(yc - hw, yc + hw, zc - hh, zc + hh), offset: 0.008, ns: 12, nt: 4, round: 0.03 }) });

  const dir = side > 0 ? 1 : -1, u0 = yc - dir * hw;   // bakana göre soldan sağa: önde +y, arkada −y
  if (band) out.push({ mat: 'plateBand', mesh: panel(f, { plane: 'yz', side, ...rect(Math.min(u0, u0 + dir * 0.04), Math.max(u0, u0 + dir * 0.04), zc - hh + 0.004, zc + hh - 0.004), offset: 0.009, ns: 2, nt: 2, round: 0 }) });
  const gh = H * 0.62, gu = gh / 6;
  // yatay birim: yazı plakaya sığacak kadar daralır (karakter 4 + aralık 1,4 birim, boşluk 2,4)
  const units = [...text].reduce((a, c) => a + (c === ' ' ? 2.4 : 5.4), 0) - 1.4;
  const hu = Math.min(gu, (W - 0.05 - (band ? 0.045 : 0)) / units);
  const cw = 4 * hu, gap = hu * 1.4;
  const total = units * hu;
  const start = yc + dir * ((band ? 0.02 : 0) - total / 2);
  const ms = [];
  let cur = 0;
  for (const c of text) {
    if (GLYPH[c]) for (const pl of GLYPH[c]) {
      const pts = pl.map(([gx, gy]) => [start + dir * (cur + gx * hu), zc - gh / 2 + gy * gu]);
      ms.push(stroke(f, { plane: 'yz', side, pts, w: Math.min(gu, hu * 1.1) * 0.85, offset: 0.0095, seg: 0.01 }));
    }
    cur += c === ' ' ? hu * 2.4 : cw + gap;
  }
  if (ms.length) out.push({ mat: 'plateText', mesh: merge(...ms) });
  return out;
}

/** Elips panel (far, stop): merkez (u0, v0), yarıçap (ru, rv); halka için rIn (0..1) */
export function ellipsePanel(f, { plane = 'yz', c, r, side = 1, offset = 0.004, rIn = 0, seg = 40, rings = 6, mirror = false, depth = 3 } = {}) {
  const P = [], N = [], T = [];
  const cs = plane === 'yz' && mirror ? [c, [-c[0], c[1]]] : plane === 'xz' && mirror ? [c] : [c];
  const sides = plane === 'xz' && mirror ? [side, -side] : [side];
  for (const cc of cs) for (const sg of sides) {
    const base = P.length / 3, grid = [];
    for (let j = 0; j <= rings; j++) {
      const rr = mix(rIn, 1, j / rings), row = [];
      for (let i = 0; i < seg; i++) {
        const a = i / seg * Math.PI * 2;
        const u = cc[0] + Math.cos(a) * r[0] * rr, v = cc[1] + Math.sin(a) * r[1] * rr;
        let o, dir;
        if (plane === 'xz') { o = [u, sg * depth, v]; dir = [0, -sg, 0]; }
        else if (plane === 'yz') { o = [sg * depth, u, v]; dir = [-sg, 0, 0]; }
        else { o = [u, v, depth]; dir = [0, 0, -1]; }
        const hit = rayHit(f, o, dir, depth * 2);
        if (!hit) { row.push(-1); continue; }
        const g = gradAt(f, ...hit);
        P.push(hit[0] + g[0] * offset, hit[1] + g[1] * offset, hit[2] + g[2] * offset); N.push(g[0], g[1], g[2]);
        row.push(P.length / 3 - 1);
      }
      grid.push(row);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = grid[j][i], b = grid[j][(i + 1) % seg], cc2 = grid[j + 1][(i + 1) % seg], d = grid[j + 1][i];
      if (a < 0 || b < 0 || cc2 < 0 || d < 0 || (rIn === 0 && j === 0 && false)) continue;
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[cc2 * 3] - P[a * 3], vy = P[cc2 * 3 + 1] - P[a * 3 + 1], vz = P[cc2 * 3 + 2] - P[a * 3 + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * N[a * 3] + cy * N[a * 3 + 1] + cz * N[a * 3 + 2] < 0) T.push(a, cc2, b, a, d, cc2); else T.push(a, b, cc2, a, cc2, d);
    }
    void base;
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), T: Uint32Array.from(T) };
}

/* ============================== Doğrudan ağlar (tekerlek, çubuk) ============================== */

/** Basit ağ kurucu: köşe + üçgen; normaller sonradan alanla ağırlıklı ortalama */
export class Builder {
  constructor() { this.P = []; this.T = []; }
  v(x, y, z) { this.P.push(x, y, z); return this.P.length / 3 - 1; }
  tri(a, b, c) { this.T.push(a, b, c); }
  quad(a, b, c, d) { this.T.push(a, b, c, a, c, d); }
  /** y ekseni etrafında döndürülmüş profil [[r, y], …]; seg dilim. Profil dıştan bakıldığında saat yönünün tersine. */
  lathe(prof, seg = 64, c = [0, 0, 0]) {
    const base = this.P.length / 3;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (const [r, y] of prof) this.v(c[0] + ca * r, c[1] + y, c[2] + sa * r);
    }
    const m = prof.length;
    for (let i = 0; i < seg; i++) for (let j = 0; j < m - 1; j++) {
      const a = base + i * m + j, b = base + ((i + 1) % seg) * m + j;
      this.quad(a, a + 1, b + 1, b);
    }
    return this;
  }
  /** Kutu çubuk: p0 → p1, kesit (w, t), "up" yönü */
  bar(p0, p1, w, t, up = [0, 1, 0]) {
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(...d);
    const e = d.map(x => x / L);
    let u = [up[1] * e[2] - up[2] * e[1], up[2] * e[0] - up[0] * e[2], up[0] * e[1] - up[1] * e[0]];
    const lu = Math.hypot(...u) || 1; u = u.map(x => x / lu);
    const vv = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    const base = this.P.length / 3;
    for (const p of [p0, p1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.v(p[0] + u[0] * a * w / 2 + vv[0] * b * t / 2, p[1] + u[1] * a * w / 2 + vv[1] * b * t / 2, p[2] + u[2] * a * w / 2 + vv[2] * b * t / 2);
    }
    for (let k = 0; k < 4; k++) this.quad(base + k, base + (k + 1) % 4, base + 4 + (k + 1) % 4, base + 4 + k);
    this.quad(base + 3, base + 2, base + 1, base); this.quad(base + 4, base + 5, base + 6, base + 7);
    return this;
  }
  /** Silindir çubuk (tel jant kolu, boru): p0 → p1, yarıçap r, seg */
  rod(p0, p1, r, seg = 8, r1 = r) {
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(...d);
    const e = d.map(x => x / L);
    const ref = Math.abs(e[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = [ref[1] * e[2] - ref[2] * e[1], ref[2] * e[0] - ref[0] * e[2], ref[0] * e[1] - ref[1] * e[0]];
    const lu = Math.hypot(...u); u = u.map(x => x / lu);
    const w = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    const base = this.P.length / 3;
    for (const [p, rr] of [[p0, r], [p1, r1]]) for (let k = 0; k < seg; k++) {
      const a = k / seg * Math.PI * 2, c = Math.cos(a) * rr, s = Math.sin(a) * rr;
      this.v(p[0] + u[0] * c + w[0] * s, p[1] + u[1] * c + w[1] * s, p[2] + u[2] * c + w[2] * s);
    }
    for (let k = 0; k < seg; k++) this.quad(base + k, base + (k + 1) % seg, base + seg + (k + 1) % seg, base + seg + k);
    return this;
  }
  /** Normallerle birlikte dışa aktar (keskin açıda bölmeden: düz gölgeleme gerekmez) */
  out() {
    const P = Float32Array.from(this.P), T = Uint32Array.from(this.T), N = new Float32Array(P.length);
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i], b = T[i + 1], c = T[i + 2];
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; }
    }
    for (let v = 0; v < N.length / 3; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
    return { P, N, T };
  }
}

/**
 * Analitik kapsül ağı a → b (yarım küre/elipsoit uçlu). r: birinci kesit yarıçapı, r2: ikinci (eliptik kesit için).
 * Krom tampon gibi aynalı yüzeylerde SDF ağının hafif normal dalgalanması yansımayı tırtıklar; bu ağ pürüzsüzdür.
 */
export function capsuleMesh(a, b, r, { r2 = r, seg = 40, rings = 10 } = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), e = d.map(v => v / L);
  const ref = Math.abs(e[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [e[1] * ref[2] - e[2] * ref[1], e[2] * ref[0] - e[0] * ref[2], e[0] * ref[1] - e[1] * ref[0]];
  const lu = Math.hypot(...u); u = u.map(v => v / lu);
  const w = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  const ra = Math.max(r, r2);   // uç kapak ekseni boyunca
  const prof = [];
  for (let k = 0; k <= rings; k++) { const f = -Math.PI / 2 + k / rings * Math.PI / 2; prof.push([Math.sin(f) * ra, Math.cos(f)]); }
  for (let k = 0; k <= rings; k++) { const f = k / rings * Math.PI / 2; prof.push([L + Math.sin(f) * ra, Math.cos(f)]); }
  const bld = new Builder(), m = prof.length;
  for (let i = 0; i < seg; i++) {
    const t = i / seg * Math.PI * 2, c = Math.cos(t) * r, sn = Math.sin(t) * r2;
    for (const [ax, rho] of prof) bld.v(a[0] + e[0] * ax + (u[0] * c + w[0] * sn) * rho, a[1] + e[1] * ax + (u[1] * c + w[1] * sn) * rho, a[2] + e[2] * ax + (u[2] * c + w[2] * sn) * rho);
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < m - 1; j++) {
    const p0 = i * m + j, p1 = ((i + 1) % seg) * m + j;
    bld.quad(p0, p1, p1 + 1, p0 + 1);
  }
  const out = bld.out();
  // dışa bakış denetimi: silindir bölümündeki bir üçgenin normali eksenden dışarı bakmalı
  const T = out.T, P = out.P, q = rings * 6, [i0, i1, i2] = [T[q], T[q + 1], T[q + 2]];
  const ux = P[i1 * 3] - P[i0 * 3], uy = P[i1 * 3 + 1] - P[i0 * 3 + 1], uz = P[i1 * 3 + 2] - P[i0 * 3 + 2];
  const vx = P[i2 * 3] - P[i0 * 3], vy = P[i2 * 3 + 1] - P[i0 * 3 + 1], vz = P[i2 * 3 + 2] - P[i0 * 3 + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const c = [0, 1, 2].map(k => (P[i0 * 3 + k] + P[i1 * 3 + k] + P[i2 * 3 + k]) / 3);
  const s0 = (c[0] - a[0]) * e[0] + (c[1] - a[1]) * e[1] + (c[2] - a[2]) * e[2];
  const rad = [0, 1, 2].map(k => c[k] - a[k] - e[k] * s0);
  if (nx * rad[0] + ny * rad[1] + nz * rad[2] < 0) { for (let i = 0; i < T.length; i += 3) { const tmp = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = tmp; } for (let k = 0; k < out.N.length; k++) out.N[k] = -out.N[k]; }
  return out;
}

/** Ağları birleştir */
export function merge(...ms) {
  let nv = 0, nt = 0;
  for (const m of ms) { nv += m.P.length; nt += m.T.length; }
  const P = new Float32Array(nv), N = new Float32Array(nv), T = new Uint32Array(nt);
  let o = 0, ot = 0;
  for (const m of ms) { P.set(m.P, o); N.set(m.N, o); for (let i = 0; i < m.T.length; i++) T[ot + i] = m.T[i] + o / 3; o += m.P.length; ot += m.T.length; }
  return { P, N, T };
}

/**
 * Tekerlek (sol, merkez orijin, dış yüz +y). Çeşitler:
 *  'tel'      : ince çelik teller, dar lastik (Benz)          'ahsap'   : ahşap kalın kollar (Cugnot, Model T)
 *  'kapak'    : krom göbek kapağı (1930–70)                    'alasim'  : 5 kollu alaşım (1990+)
 *  'aero'     : düz kapaklı verimlilik jantı (hibrit/elektrik) 'gelecek' : kapalı disk, ışıklı halka
 * Dönüş: {parca adı: ağ} — tyre, rim, spoke(s), hub, whitewall, glow.
 */
export function wheel({ R = 0.33, W = 0.2, style = 'kapak', rimR = null, spokes = 12, whitewall = false, solid = false } = {}) {
  const out = {};
  const rr = rimR ?? (style === 'tel' || style === 'ahsap' ? R - (solid ? 0.03 : 0.045) : R * 0.62);
  const hw = W / 2;
  // lastik: yuvarlak kesit (jant omzu → sırt → jant omzu), dış yan +y
  {
    const b = new Builder(), prof = [];
    const tread = solid ? null : (style === 'ahsap' || style === 'tel') ? 'eski' : 'modern';
    const n = tread ? 40 : 18, sw = hw, tr = R - rr;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + i / n * Math.PI;     // -90 (iç yan) → +90 (dış yan)
      const s = Math.sin(a), c = Math.cos(a);
      const y = sw * Math.sign(s) * Math.pow(Math.abs(s), 0.6);
      const r = rr + tr * (0.55 + 0.45 * Math.pow(Math.max(0, c), 0.5));
      prof.push([r, y]);
    }
    prof.unshift([rr - 0.004, -hw * 0.98]); prof.push([rr - 0.004, hw * 0.98]);
    prof.reverse();
    if (!tread) b.lathe(prof, 72);
    else {
      // diş deseni: sırt bölgesinde (|y| < 0,8 hw) yarıçapı oluklarda azalt.
      // modern: iki çevresel oluk + omuzlarda enine oluklar + orta şeritte ince yarıklar; eski: çapraz baklava
      const seg = 384, dep = Math.min(0.008, tr * 0.08), m = prof.length;
      const groove = (th, y) => {
        const u = y / hw, au = Math.abs(u);
        if (au > 0.82) return 0;
        const ph = th / (Math.PI * 2);
        if (tread === 'modern') {
          if (Math.abs(au - 0.3) < 0.07) return 1;                                   // çevresel oluk
          const f = (ph * 64 + (u > 0 ? 0.5 : 0) + au * 0.6) % 1;                      // omuz blokları (hafif açılı)
          if (au > 0.37 && f < 0.22) return 1;
          if (au < 0.23 && ((ph * 64 + u * 1.2) % 1) < 0.1) return 0.6;                  // orta şerit yarıkları
          return 0;
        }
        const f1 = (ph * 40 + u * 0.8) % 1, f2 = (ph * 40 - u * 0.8 + 10) % 1;            // baklava
        return (f1 < 0.16 || f2 < 0.16) ? 0.7 : 0;
      };
      const base = b.P.length / 3;
      for (let i = 0; i < seg; i++) {
        const th = i / seg * Math.PI * 2, ca = Math.cos(th), sa = Math.sin(th);
        for (const [r, y] of prof) { const rd = r - dep * groove(th + 1e-4, y); b.v(ca * rd, y, sa * rd); }
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < m - 1; j++) {
        const a = base + i * m + j, c2 = base + ((i + 1) % seg) * m + j;
        b.quad(a, a + 1, c2 + 1, c2);
      }
    }
    out.tyre = b.out();
    if (whitewall) {
      const w = new Builder(), r0 = rr + (R - rr) * 0.25, r1 = rr + (R - rr) * 0.72;
      w.lathe([[r1, hw * 0.93 + 0.0015], [r0, hw * 0.93 + 0.0015]], 72);
      out.whitewall = w.out();
    }
  }
  const rim = new Builder(), spoke = new Builder(), hub = new Builder();
  if (style === 'tel' || style === 'ahsap') {
    // jant çemberi
    const rt = style === 'tel' ? 0.012 : 0.03;
    rim.lathe([[rr + 0.002, -hw * 0.7], [rr + 0.002, hw * 0.7], [rr - rt, hw * 0.55], [rr - rt, -hw * 0.55]], 64);
    // göbek
    const hr = style === 'tel' ? 0.035 : 0.07;
    hub.lathe([[0.001, hw * 0.9], [hr * 0.6, hw * 0.88], [hr, hw * 0.6], [hr, -hw * 0.6], [hr * 0.6, -hw * 0.8], [0.001, -hw * 0.82]], 32);
    for (let k = 0; k < spokes; k++) {
      const a = k / spokes * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      if (style === 'tel') {
        const yo = (k % 2 ? 1 : -1) * hw * 0.45;   // tel jant: göbekte iki sıra (çapraz)
        spoke.rod([ca * hr * 0.9, yo, sa * hr * 0.9], [ca * (rr - rt), 0, sa * (rr - rt)], 0.0022, 6);
      } else {
        spoke.rod([ca * hr * 0.9, 0, sa * hr * 0.9], [ca * (rr - rt + 0.004), 0, sa * (rr - rt + 0.004)], 0.016, 8, 0.011);
      }
    }
  } else if (style === 'kapak') {
    // çelik jant + büyük krom göbek kapağı
    rim.lathe([[rr + 0.002, -hw * 0.8], [rr + 0.002, hw * 0.82], [rr * 0.93, hw * 0.78], [rr * 0.80, hw * 0.70], [rr * 0.80, -hw * 0.5]], 64);
    hub.lathe([[0.001, hw * 1.02], [rr * 0.25, hw * 1.0], [rr * 0.55, hw * 0.94], [rr * 0.74, hw * 0.84], [rr * 0.78, hw * 0.74]], 64);
  } else if (style === 'alasim') {
    rim.lathe([[rr + 0.002, -hw * 0.8], [rr + 0.002, hw * 0.86], [rr * 0.94, hw * 0.84], [rr * 0.92, hw * 0.55], [rr * 0.92, -hw * 0.6]], 72);
    hub.lathe([[0.001, hw * 0.62], [0.035, hw * 0.62], [0.06, hw * 0.55], [0.07, hw * 0.3]], 32);
    for (let k = 0; k < 5; k++) for (const off of [-0.09, 0.09]) {
      const a = (k / 5) * Math.PI * 2 + off, ca = Math.cos(a), sa = Math.sin(a);
      spoke.bar([ca * 0.055, hw * 0.55, sa * 0.055], [ca * rr * 0.93, hw * 0.78, sa * rr * 0.93], 0.032, 0.022, [-sa, 0, ca]);
    }
    // fren diski (jant kollarının arasından görünür) ve bijonlar
    const dk = new Builder(); dk.lathe([[0.08, hw * 0.12], [rr * 0.78, hw * 0.12], [rr * 0.78, -hw * 0.18], [0.08, -hw * 0.18], [0.08, hw * 0.12]], 48); out.disc = dk.out();
    for (let k = 0; k < 5; k++) { const a = (k / 5 + 0.1) * Math.PI * 2; hub.rod([Math.cos(a) * 0.045, hw * 0.6, Math.sin(a) * 0.045], [Math.cos(a) * 0.045, hw * 0.7, Math.sin(a) * 0.045], 0.009, 6); }
    // jant içi koyu
    const d = new Builder(); d.lathe([[rr * 0.92, hw * 0.3], [0.07, hw * 0.25]], 48); out.dark = d.out();
  } else if (style === 'aero' || style === 'gelecek') {
    rim.lathe([[rr + 0.002, -hw * 0.8], [rr + 0.002, hw * 0.88], [rr * 0.95, hw * 0.86]], 72);
    hub.lathe([[0.001, hw * 0.98], [rr * 0.3, hw * 0.96], [rr * 0.7, hw * 0.92], [rr * 0.95, hw * 0.86]], 72);
    // kapak üstü 5 hafif koyu dilim (aero) / ışıklı halka (gelecek)
    if (style === 'aero') {
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        spoke.bar([ca * rr * 0.28, hw * 0.965, sa * rr * 0.28], [ca * rr * 0.86, hw * 0.9, sa * rr * 0.86], 0.05, 0.004, [-sa, 0, ca]);
      }
    } else {
      const g = new Builder(); g.lathe([[rr * 0.9, hw * 0.885], [rr * 0.82, hw * 0.9]], 72); out.glow = g.out();
    }
  }
  if (rim.T.length) out.rim = rim.out();
  if (spoke.T.length) out.spokes = spoke.out();
  if (hub.T.length) out.hub = hub.out();
  return out;
}

/* ============================== Kayıt ============================== */

const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
/** Ağ → sıkıştırılmış kayıt: konum Int16 (kutuya göre), normal Int8, indis Uint32 */
export function pack(m) {
  const nv = m.P.length / 3;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.P[v * 3 + k]); mx[k] = Math.max(mx[k], m.P[v * 3 + k]); }
  const sc = mx.map((x, k) => Math.max(1e-6, x - mn[k]) / 65534);
  const Q = new Int16Array(nv * 3), Nq = new Int8Array(nv * 3);
  for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) {
    Q[v * 3 + k] = Math.round((m.P[v * 3 + k] - mn[k]) / sc[k]) - 32767;
    Nq[v * 3 + k] = Math.round(clamp(m.N[v * 3 + k], -1, 1) * 127);
  }
  const big = nv > 65535;
  return { mn, sc, pos: b64(Q), nrm: b64(Nq), idx: b64(big ? m.T : Uint16Array.from(m.T)), i32: big, nv, nt: m.T.length / 3 };
}
