// tools/insan/sdf.mjs: işaretli mesafe alanı (SDF) ilkelleri ve işlemleri.
// Hepsi (x, y, z) → mesafe (m) biçiminde, ayırma yapmayan (allocation-free) kapanışlardır. İçeride negatif.
// Kaynak: Inigo Quilez, "distance functions" (iquilezles.org/articles/distfunctions) yöntemleri; burada
// anatomik heykel için yeniden yazıldı.

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Yumuşak birleşim (polinom). k: harman yarıçapı (m). */
export function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export const smax = (a, b, k) => -smin(-a, -b, k);
/** Yumuşak çıkarma: a − b */
export const ssub = (a, b, k) => smax(a, -b, k);

/** Küre */
export const sphere = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;

/** Eksen hizalı elipsoit (yaklaşık, IQ: k0 (k0 − 1) / k1) */
export const ellipsoid = (c, r) => (x, y, z) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
  const k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return k1 > 1e-12 ? k0 * (k0 - 1) / k1 : -Math.min(r[0], r[1], r[2]);
};

/** Yerel çerçeve: ex (ana eksen), ey, ez birim ve dik. */
export function frame(ex, up = [0, 0, 1]) {
  const n = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const X = n(ex);
  let U = up; if (Math.abs(X[0] * U[0] + X[1] * U[1] + X[2] * U[2]) > 0.98) U = Math.abs(X[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const Y = n([U[1] * X[2] - U[2] * X[1], U[2] * X[0] - U[0] * X[2], U[0] * X[1] - U[1] * X[0]]);
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  return [X, Y, Z];
}

/** Döndürülmüş elipsoit: merkez c, eksenler F=[X,Y,Z] (frame), yarıçaplar r */
export const ellipsoidR = (c, F, r) => {
  const [X, Y, Z] = F;
  return (x, y, z) => {
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    const px = (dx * X[0] + dy * X[1] + dz * X[2]) / r[0], py = (dx * Y[0] + dy * Y[1] + dz * Y[2]) / r[1], pz = (dx * Z[0] + dy * Z[1] + dz * Z[2]) / r[2];
    const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    return k1 > 1e-12 ? k0 * (k0 - 1) / k1 : -Math.min(r[0], r[1], r[2]);
  };
};

/** Kapsül: a–b doğru parçası, yarıçap r */
export const capsule = (a, b, r) => {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], bb = bax * bax + bay * bay + baz * baz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bax + py * bay + pz * baz) / bb, 0, 1);
    return Math.hypot(px - bax * h, py - bay * h, pz - baz * h) - r;
  };
};

/** Yuvarlak koni (iki uçta farklı yarıçap, kesin). IQ "round cone". */
export const roundCone = (a, b, r1, r2) => {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const yv = pax * bax + pay * bay + paz * baz, zv = yv - l2;
    const qx = pax * l2 - bax * yv, qy = pay * l2 - bay * yv, qz = paz * l2 - baz * yv;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yv * yv * l2, z2 = zv * zv * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zv) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yv) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yv * rr) * il2 - r1;
  };
};

/**
 * Kas/uzuv karnı: a→b ekseni boyunca, kesiti elips olan, yarıçapı profile göre değişen gövde.
 * prof(t) → [ry, rz] (t ∈ [0,1]); uçlarda yuvarlatılır. up: kesitin z ekseni yönü.
 * Yaklaşık mesafe (kesit elipsine göre ölçekli), yeniden ağlamada yeterli.
 */
export const belly = (a, b, prof, up = [0, 0, 1]) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  const [X, Y, Z] = frame(d, up);
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const s = px * X[0] + py * X[1] + pz * X[2];
    const u = px * Y[0] + py * Y[1] + pz * Y[2], v = px * Z[0] + py * Z[1] + pz * Z[2];
    const t = clamp(s / L, 0, 1);
    const r = prof(t), ry = r[0], rz = r[1];
    const q = Math.hypot(u / ry, v / rz), rm = Math.min(ry, rz);
    const radial = (q - 1) * (q > 1e-9 ? (Math.hypot(u, v) / q) : rm);  // kesit elipsine yaklaşık mesafe
    // uç kapakları: eksen dışına taşma
    const over = s < 0 ? -s : s > L ? s - L : 0;
    if (over > 0) { const rr = Math.max(radial, 0); return Math.hypot(rr, over) + Math.min(radial, 0) * 0; }
    return radial;
  };
};

/** Yuvarlatılmış kutu (yerel çerçevede) */
export const roundBox = (c, F, h, r) => {
  const [X, Y, Z] = F;
  return (x, y, z) => {
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    const qx = Math.abs(dx * X[0] + dy * X[1] + dz * X[2]) - h[0] + r, qy = Math.abs(dx * Y[0] + dy * Y[1] + dz * Y[2]) - h[1] + r, qz = Math.abs(dx * Z[0] + dy * Z[1] + dz * Z[2]) - h[2] + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
};

/** Kübik Catmull–Rom eğri (nokta dizisi), t ∈ [0,1] */
export function spline(pts) {
  const n = pts.length - 1;
  return t => {
    const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    const out = [];
    for (let k = 0; k < p1.length; k++) {
      const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
      out.push(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u));
    }
    return out;
  };
}
/** 1B tablo ara değeri (doğrusal, düzgün) — [[x, y], …] sıralı */
export function curve1(tab) {
  return x => {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 0; i < tab.length - 1; i++) if (x < tab[i + 1][0]) { const t = (x - tab[i][0]) / (tab[i + 1][0] - tab[i][0]); const s = t * t * (3 - 2 * t); return tab[i][1] + (tab[i + 1][1] - tab[i][1]) * s; }
    return tab[tab.length - 1][1];
  };
}
/** Catmull–Rom 1B (yumuşak türevli) — [[x, y], …] */
export function cr1(tab) {
  const xs = tab.map(t => t[0]), ys = tab.map(t => t[1]), n = tab.length;
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x >= xs[i + 1]) i++;
    const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
    const m = j => j <= 0 ? (ys[1] - ys[0]) / (xs[1] - xs[0]) : j >= n - 1 ? (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) : (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1]);
    const h = xs[i + 1] - xs[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m(i + 1);
  };
}

/**
 * Tüp (süpürme): nokta dizisi pts (Catmull–Rom ile örneklenir), yarıçap r(t) ([[t,r],…] ya da sayı).
 * sq: kesit basıklığı — [ax, s]: dünya ekseni ax boyunca bileşen s ile bölünür (s<1 basık).
 */
export function tube(pts, rad, opt = {}) {
  const sp = spline(pts), n = opt.samples ?? Math.max(8, pts.length * 8);
  const S = []; for (let i = 0; i <= n; i++) S.push(sp(i / n));
  const R = typeof rad === 'number' ? (() => rad) : cr1(rad);
  const sq = opt.sq || null;
  const bb = [[9, 9, 9], [-9, -9, -9]];
  let rmax = typeof rad === 'number' ? rad : Math.max(...rad.map(r => r[1]));
  for (const p of S) for (let k = 0; k < 3; k++) { bb[0][k] = Math.min(bb[0][k], p[k] - rmax); bb[1][k] = Math.max(bb[1][k], p[k] + rmax); }
  const f = (x, y, z) => {
    let best = 1e9;
    for (let i = 0; i < n; i++) {
      const a = S[i], b = S[i + 1];
      const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const h = clamp((px * bax + py * bay + pz * baz) / (bax * bax + bay * bay + baz * baz + 1e-20), 0, 1);
      let dx = px - bax * h, dy = py - bay * h, dz = pz - baz * h;
      if (sq) { const [ax, s] = sq; if (ax === 0) dx /= s; else if (ax === 1) dy /= s; else dz /= s; }
      const d = Math.hypot(dx, dy, dz) * (sq ? Math.min(1, sq[1]) : 1) - R((i + h) / n);
      if (d < best) best = d;
    }
    return best;
  };
  f.bb = bb;
  return f;
}

/** Tutarlı değer gürültüsü (−1..1) */
export function vnoise3(x, y, z) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}

/** Sayısal gradyan (merkezi fark) */
export function grad(f, x, y, z, e = 1e-4) {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  return [gx / (2 * e), gy / (2 * e), gz / (2 * e)];
}

/**
 * Uzuv: a→b ekseni çevresinde, yarıçapı R(t, φ) olan yüzey (t ∈ [0,1] eksen boyunca, φ: 0 = up yönü (ön),
 * +π/2 = yan (sgn ile aynalanır)). Kaslar R'ye Gauss tümsekleri olarak eklenir; uçlar yuvarlatılmış düz kapak.
 * Mesafe: (ρ − R) / √(1 + (R_φ/ρ)² + (R_s)²), merkezî farkla.
 */
export const limb = (a, b, up, R, opt = {}) => {
  const dv = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...dv);
  const [X, Y, Z] = frame(dv, up), sgn = opt.sgn ?? 1, capK = opt.capK ?? 0.02;
  const t0 = opt.t0 ?? 0, t1 = opt.t1 ?? 1;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const s = px * X[0] + py * X[1] + pz * X[2];
    const u = px * Z[0] + py * Z[1] + pz * Z[2], v = sgn * (px * Y[0] + py * Y[1] + pz * Y[2]);
    const rho = Math.hypot(u, v), phi = Math.atan2(v, u);
    const t = clamp(s / L, t0, t1), e = 0.01, et = 0.01;
    const r = R(t, phi), rP = (R(t, phi + e) - R(t, phi - e)) / (2 * e), rT = (R(Math.min(t1, t + et), phi) - R(Math.max(t0, t - et), phi)) / (2 * et * L);
    let d = (rho - r) / Math.sqrt(1 + (rP / Math.max(rho, 0.01)) ** 2 + rT * rT);
    d = smax(d, Math.max(t0 * L - s, s - t1 * L), capK);
    return d;
  };
};
/** Elips kesit yarıçapı: yarı eksenler ru (φ = 0 yönü), rv (φ = π/2 yönü) */
export const ellR = (ru, rv, phi) => ru * rv / Math.hypot(rv * Math.cos(phi), ru * Math.sin(phi));
/** Açısal Gauss (φ farkı en kısa yoldan) */
export const ga = (phi, c, s) => { let d = phi - c; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); return Math.exp(-(d / s) * (d / s)); };
