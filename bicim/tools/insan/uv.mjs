// tools/insan/uv.mjs: UV atlası.
//   1) Parçalama: her üçgen, merkezine en yakın SDF parçasına ve bölgeye göre bir haritaya (chart) atanır
//      (yüz, kafa arkası, ağız içi, kulaklar, gövde ön/arka, kollar ön/arka, el avuç/sırt, bacak ön/arka, ayak üst/taban).
//   2) Her harita LSCM (Lévy vd. 2002, en küçük kareler konform eşleme) ile düzleştirilir; iki uç köşe sabitlenir,
//      doğrusal sistem eşlenik gradyanla (CGLS) çözülür.
//   3) Haritalar 3B alanlarıyla (bölgesel yoğunluk çarpanıyla) ölçeklenir, en küçük kutuya döndürülür, raf yöntemiyle
//      birim kareye yerleştirilir.
// Dönüş: köşe başına değil, üçgen köşesi başına UV (dikişlerde aynı köşenin birden çok UV'si olur).

const now = () => Date.now();

export function segment(P, T, parts, extra) {
  const nt = T.length / 3, label = new Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    const x = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, y = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
    let best = null, bd = 1e9;
    for (const p of parts) {
      const bb = p.bb; if (x < bb[0][0] - 0.01 || x > bb[1][0] + 0.01 || y < bb[0][1] - 0.01 || y > bb[1][1] + 0.01 || z < bb[0][2] - 0.01 || z > bb[1][2] + 0.01) continue;
      const d = p.f(x, y, z); if (d < bd) { bd = d; best = p.name; }
    }
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n) || 1;
    label[t] = extra(best || 'gövde', x, y, z, [n[0] / nl, n[1] / nl, n[2] / nl]);
  }
  return label;
}

/** Bağlı bileşenler (aynı etiketli, kenar paylaşan üçgenler); küçük bileşenler komşu büyük bileşene katılır. */
export function charts(T, label, minTri = 30) {
  const nt = T.length / 3, ek = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
  const e2t = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const key = ek(T[t * 3 + k], T[t * 3 + (k + 1) % 3]); (e2t.get(key) || e2t.set(key, []).get(key)).push(t); }
  const nb = Array.from({ length: nt }, () => []);
  for (const ts of e2t.values()) if (ts.length === 2) { nb[ts[0]].push(ts[1]); nb[ts[1]].push(ts[0]); }
  let comp = new Int32Array(nt).fill(-1), sizes = [];
  const flood = () => {
    comp.fill(-1); sizes = [];
    for (let s = 0; s < nt; s++) {
      if (comp[s] >= 0) continue;
      const id = sizes.length, st = [s]; comp[s] = id; let n = 0;
      while (st.length) { const t = st.pop(); n++; for (const u of nb[t]) if (comp[u] < 0 && label[u] === label[t]) { comp[u] = id; st.push(u); } }
      sizes.push(n);
    }
  };
  for (let it = 0; it < 30; it++) {
    flood();
    // her küçük bileşen bütünüyle en büyük komşu bileşenin etiketini alır
    const best = new Map();
    for (let t = 0; t < nt; t++) {
      const c = comp[t]; if (sizes[c] >= minTri) continue;
      for (const u of nb[t]) { const cu = comp[u]; if (cu === c) continue; const b = best.get(c); if (!b || sizes[cu] > b[0]) best.set(c, [sizes[cu], label[u]]); }
    }
    if (!best.size) break;
    for (let t = 0; t < nt; t++) { const b = best.get(comp[t]); if (b) label[t] = b[1]; }
  }
  flood();
  return { comp, n: sizes.length, sizes };
}

/** LSCM: tris (yerel köşe indeksleriyle), Pc (yerel köşe konumları). Dönüş: UV (Float64Array 2n) */
export function lscm(Pc, tris, opt = {}) {
  const n = Pc.length / 3, m = tris.length / 3;
  // ilk tahmin: en iyi düzleme izdüşüm (PCA)
  const c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += Pc[i * 3 + k] / n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) { const d = [Pc[i * 3] - c[0], Pc[i * 3 + 1] - c[1], Pc[i * 3 + 2] - c[2]]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b]; }
  const eig = M => { // güç yöntemiyle en büyük iki özvektör
    const pw = (M, skip) => { let v = [1, 0.7, 0.3]; for (let it = 0; it < 60; it++) { let w = M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); if (skip) { const d = w[0] * skip[0] + w[1] * skip[1] + w[2] * skip[2]; w = w.map((x, k) => x - d * skip[k]); } const l = Math.hypot(...w) || 1; v = w.map(x => x / l); } return v; };
    const e1 = pw(M), e2 = pw(M, e1); return [e1, e2];
  };
  const [E1, E2] = eig(C);
  const U = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) { const d = [Pc[i * 3] - c[0], Pc[i * 3 + 1] - c[1], Pc[i * 3 + 2] - c[2]]; U[i * 2] = d[0] * E1[0] + d[1] * E1[1] + d[2] * E1[2]; U[i * 2 + 1] = d[0] * E2[0] + d[1] * E2[1] + d[2] * E2[2]; }
  // sabit köşeler: ilk tahmine göre en uzak iki köşe (E1 ekseni uçları)
  let p0 = 0, p1 = 0; for (let i = 0; i < n; i++) { if (U[i * 2] < U[p0 * 2]) p0 = i; if (U[i * 2] > U[p1 * 2]) p1 = i; }
  // üçgen katsayıları (yerel 2B çerçevede)
  const rows = []; // her üçgen: [i0,i1,i2, Wr0,Wi0,Wr1,Wi1,Wr2,Wi2, s]
  for (let t = 0; t < m; t++) {
    const i0 = tris[t * 3], i1 = tris[t * 3 + 1], i2 = tris[t * 3 + 2];
    const p = i => [Pc[i * 3], Pc[i * 3 + 1], Pc[i * 3 + 2]];
    const A = p(i0), B = p(i1), Cc = p(i2);
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]];
    const l1 = Math.hypot(...e1); if (l1 < 1e-12) continue;
    const X = e1.map(x => x / l1);
    const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ar2 = Math.hypot(...nn); if (ar2 < 1e-14) continue;
    const N = nn.map(x => x / ar2), Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
    const x = [0, l1, e2[0] * X[0] + e2[1] * X[1] + e2[2] * X[2]], y = [0, 0, e2[0] * Y[0] + e2[1] * Y[1] + e2[2] * Y[2]];
    const s = 1 / Math.sqrt(ar2);
    // W_j = (x_k − x_l) + i (y_k − y_l), (j,k,l) döngüsel
    rows.push([i0, i1, i2, x[2] - x[1], y[2] - y[1], x[0] - x[2], y[0] - y[2], x[1] - x[0], y[1] - y[0], s]);
  }
  // bilinmeyenler: sabit olmayan köşelerin (u, v)
  const fixed = new Uint8Array(n); fixed[p0] = fixed[p1] = 1;
  const map = new Int32Array(n).fill(-1); let nu = 0; for (let i = 0; i < n; i++) if (!fixed[i]) map[i] = nu++;
  const NX = nu * 2;
  // A x = b (A: 2m × NX), x ← U
  const Ax = (xv, out) => { // out: 2m
    for (let r = 0; r < rows.length; r++) {
      const R = rows[r]; let re = 0, im = 0;
      for (let j = 0; j < 3; j++) {
        const i = R[j], wr = R[3 + j * 2], wi = R[4 + j * 2];
        const u = map[i] >= 0 ? xv[map[i] * 2] : 0, v = map[i] >= 0 ? xv[map[i] * 2 + 1] : 0;
        re += wr * u - wi * v; im += wi * u + wr * v;
      }
      out[r * 2] = re * R[9]; out[r * 2 + 1] = im * R[9];
    }
  };
  const ATy = (yv, out) => {
    out.fill(0);
    for (let r = 0; r < rows.length; r++) {
      const R = rows[r], yr = yv[r * 2] * R[9], yi = yv[r * 2 + 1] * R[9];
      for (let j = 0; j < 3; j++) { const i = R[j]; if (map[i] < 0) continue; const wr = R[3 + j * 2], wi = R[4 + j * 2]; out[map[i] * 2] += wr * yr + wi * yi; out[map[i] * 2 + 1] += -wi * yr + wr * yi; }
    }
  };
  // b = −A_fixed U_fixed
  const b = new Float64Array(rows.length * 2);
  for (let r = 0; r < rows.length; r++) {
    const R = rows[r]; let re = 0, im = 0;
    for (let j = 0; j < 3; j++) { const i = R[j]; if (!fixed[i]) continue; const wr = R[3 + j * 2], wi = R[4 + j * 2], u = U[i * 2], v = U[i * 2 + 1]; re += wr * u - wi * v; im += wi * u + wr * v; }
    b[r * 2] = -re * R[9]; b[r * 2 + 1] = -im * R[9];
  }
  // CGLS
  const x = new Float64Array(NX); for (let i = 0; i < n; i++) if (map[i] >= 0) { x[map[i] * 2] = U[i * 2]; x[map[i] * 2 + 1] = U[i * 2 + 1]; }
  const r = new Float64Array(rows.length * 2), q = new Float64Array(rows.length * 2), s = new Float64Array(NX), p = new Float64Array(NX);
  Ax(x, q); for (let i = 0; i < r.length; i++) r[i] = b[i] - q[i];
  ATy(r, s); p.set(s);
  let gam = 0; for (let i = 0; i < NX; i++) gam += s[i] * s[i];
  const gam0 = gam, maxIt = opt.maxIt ?? 6000;
  let it = 0;
  for (; it < maxIt && gam > gam0 * 1e-14; it++) {
    Ax(p, q); let qq = 0; for (let i = 0; i < q.length; i++) qq += q[i] * q[i];
    const al = gam / qq;
    for (let i = 0; i < NX; i++) x[i] += al * p[i];
    for (let i = 0; i < r.length; i++) r[i] -= al * q[i];
    ATy(r, s); let g2 = 0; for (let i = 0; i < NX; i++) g2 += s[i] * s[i];
    const be = g2 / gam; gam = g2;
    for (let i = 0; i < NX; i++) p[i] = s[i] + be * p[i];
  }
  for (let i = 0; i < n; i++) if (map[i] >= 0) { U[i * 2] = x[map[i] * 2]; U[i * 2 + 1] = x[map[i] * 2 + 1]; }
  // ters dönmüş üçgen sayısı
  let flips = 0, sgnSum = 0;
  for (let t = 0; t < m; t++) { const a = tris[t * 3], b2 = tris[t * 3 + 1], c2 = tris[t * 3 + 2]; const ar = (U[b2 * 2] - U[a * 2]) * (U[c2 * 2 + 1] - U[a * 2 + 1]) - (U[c2 * 2] - U[a * 2]) * (U[b2 * 2 + 1] - U[a * 2 + 1]); sgnSum += Math.sign(ar); }
  // çoğunluk yönelimi negatifse aynala (UV saat yönünün tersine olsun)
  if (sgnSum < 0) for (let i = 0; i < n; i++) U[i * 2] = -U[i * 2];
  const area = t => { const a = tris[t * 3], b2 = tris[t * 3 + 1], c2 = tris[t * 3 + 2]; return (U[b2 * 2] - U[a * 2]) * (U[c2 * 2 + 1] - U[a * 2 + 1]) - (U[c2 * 2] - U[a * 2]) * (U[b2 * 2 + 1] - U[a * 2 + 1]); };
  for (let t = 0; t < m; t++) if (area(t) <= 0) flips++;
  if (flips) flips = untangle(U, tris, n, m, area);
  return { U, flips, it };
}

// Ters dönmüş UV üçgenlerini çöz: kıvrımın çevresindeki köşeleri komşu ortalamasına çek (önce iç köşeler, gerekirse
// sınır köşeleri), bölgeyi her başarısız turda bir halka genişlet. Ters üçgen pişirmede leke/benek bırakır.
function untangle(U, tris, n, m, area) {
  const nb = Array.from({ length: n }, () => new Set()), ec = new Map();
  for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) {
    const a = tris[t * 3 + k], b = tris[t * 3 + (k + 1) % 3]; nb[a].add(b); nb[b].add(a);
    const key = a < b ? a * 1e7 + b : b * 1e7 + a; ec.set(key, (ec.get(key) || 0) + 1);
  }
  const bnd = new Uint8Array(n); for (const [key, c] of ec) if (c === 1) { bnd[Math.floor(key / 1e7)] = 1; bnd[key % 1e7] = 1; }
  const vt = Array.from({ length: n }, () => []); for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) vt[tris[t * 3 + k]].push(t);
  const count = () => { let f = 0; for (let t = 0; t < m; t++) if (area(t) <= 0) f++; return f; };
  let cur = count();
  for (const withB of [false, true]) { let ring = 1;
  while (cur && ring <= 6) {
    const bad = []; for (let t = 0; t < m; t++) if (area(t) <= 0) bad.push(t);
    let set = new Set(); for (const t of bad) for (let k = 0; k < 3; k++) set.add(tris[t * 3 + k]);
    for (let r = 1; r < ring; r++) { const s2 = new Set(set); for (const v of set) for (const w of nb[v]) s2.add(w); set = s2; }
    const vs = [...set].filter(v => withB || !bnd[v]);
    const save = Float64Array.from(U);
    for (let it = 0; it < 30; it++) for (const v of vs) {
      let x = 0, y = 0, c = 0;
      for (const w of nb[v]) if (!bnd[v] || bnd[w]) { x += U[w * 2]; y += U[w * 2 + 1]; c++; }
      if (!c) continue;
      U[v * 2] = 0.5 * U[v * 2] + 0.5 * x / c; U[v * 2 + 1] = 0.5 * U[v * 2 + 1] + 0.5 * y / c;
    }
    const nw = count();
    if (nw < cur) cur = nw; else { U.set(save); ring++; }
  } }
  let f = 0; for (let t = 0; t < m; t++) if (area(t) <= 0) f++;
  return f;
}

/**
 * Atlas: P, T (üçgen), label (üçgen başına harita etiketi), density(label) → yoğunluk çarpanı.
 * Dönüş: { uv: Float64Array (üçgen köşesi başına 2: T.length*2), chartOf: Int32Array, list }
 */
export function atlas(P, T, label, density, opt = {}) {
  const t0 = now();
  const nt = T.length / 3;
  const ch = charts(T, label, opt.minTri ?? 30);
  const cuv = new Float64Array(nt * 6);
  const list = [];
  const chartOf = new Int32Array(nt);
  // İş kuyruğu: LSCM sonrası haritanın UV'si kendi üstüne biniyorsa (kapalıya yakın kese, içe kıvrılan kenar) harita
  // 3B ana ekseni boyunca ortadan ikiye bölünür ve parçalar yeniden düzleştirilir. Konuma göre pişirilen dokuda
  // çakışma, iki farklı yüzeyin aynı doku piksellerini paylaşması demektir (ağız köşesinde koyu leke).
  const queue = [];
  for (let c = 0; c < ch.n; c++) { const tl = []; for (let t = 0; t < nt; t++) if (ch.comp[t] === c) tl.push(t); queue.push({ tl, depth: 0 }); }
  let nSplit = 0;
  while (queue.length) {
    const { tl, depth } = queue.shift(); const c = list.length;
    const lmap = new Map(), verts = [];
    const tris = new Int32Array(tl.length * 3);
    tl.forEach((t, i) => { for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; let l = lmap.get(v); if (l === undefined) { l = verts.length; lmap.set(v, l); verts.push(v); } tris[i * 3 + k] = l; } });
    const Pc = new Float64Array(verts.length * 3); verts.forEach((v, i) => Pc.set([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], i * 3));
    const { U, flips, it } = lscm(Pc, tris, opt);
    if (depth < (opt.maxSplit ?? 4) && tl.length >= 80) {
      const ov = overlapFrac(U, tris, tl.length);
      if (ov > (opt.overlapTol ?? 0.002)) {
        const parts = splitChart(Pc, tris, tl);
        if (parts.length > 1) { nSplit++; if (opt.log) console.log(`  harita (${label[tl[0]]}) çakışma ${(ov * 100).toFixed(1)}% → ${parts.length} parça`); for (const q of parts) queue.push({ tl: q, depth: depth + 1 }); continue; }
      }
    }
    for (const t of tl) chartOf[t] = c;
    // ölçek: UV alanı = 3B alan × yoğunluk
    let a3 = 0, a2 = 0;
    for (let i = 0; i < tl.length; i++) {
      const a = tris[i * 3], b = tris[i * 3 + 1], cc = tris[i * 3 + 2];
      const e1 = [Pc[b * 3] - Pc[a * 3], Pc[b * 3 + 1] - Pc[a * 3 + 1], Pc[b * 3 + 2] - Pc[a * 3 + 2]], e2 = [Pc[cc * 3] - Pc[a * 3], Pc[cc * 3 + 1] - Pc[a * 3 + 1], Pc[cc * 3 + 2] - Pc[a * 3 + 2]];
      a3 += 0.5 * Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
      a2 += 0.5 * Math.abs((U[b * 2] - U[a * 2]) * (U[cc * 2 + 1] - U[a * 2 + 1]) - (U[cc * 2] - U[a * 2]) * (U[b * 2 + 1] - U[a * 2 + 1]));
    }
    const lab = label[tl[0]], k = Math.sqrt(a3 * density(lab) / Math.max(a2, 1e-20));
    for (let i = 0; i < U.length; i++) U[i] *= k;
    // en küçük sınırlayıcı kutuya döndür (1° adım)
    let best = 0, bArea = 1e9;
    for (let d = 0; d < 90; d += 1) {
      const th = d * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < verts.length; i += Math.max(1, Math.floor(verts.length / 400))) { const u = U[i * 2] * cs - U[i * 2 + 1] * sn, v = U[i * 2] * sn + U[i * 2 + 1] * cs; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      if ((x1 - x0) * (y1 - y0) < bArea) { bArea = (x1 - x0) * (y1 - y0); best = th; }
    }
    { const cs = Math.cos(best), sn = Math.sin(best); for (let i = 0; i < verts.length; i++) { const u = U[i * 2] * cs - U[i * 2 + 1] * sn, v = U[i * 2] * sn + U[i * 2 + 1] * cs; U[i * 2] = u; U[i * 2 + 1] = v; } }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < verts.length; i++) { x0 = Math.min(x0, U[i * 2]); x1 = Math.max(x1, U[i * 2]); y0 = Math.min(y0, U[i * 2 + 1]); y1 = Math.max(y1, U[i * 2 + 1]); }
    // yatay yerleşim (geniş kenar yatay)
    let rot = false; if (y1 - y0 > x1 - x0) rot = true;
    for (let i = 0; i < verts.length; i++) { let u = U[i * 2] - x0, v = U[i * 2 + 1] - y0; if (rot) { const tmp = u; u = (y1 - y0) - v; v = tmp; } U[i * 2] = u; U[i * 2 + 1] = v; }
    const w = rot ? y1 - y0 : x1 - x0, hgt = rot ? x1 - x0 : y1 - y0;
    list.push({ c, lab, tl, tris, U, w, h: hgt, flips, it, nv: verts.length });
    if (opt.log && flips && process.env.UVDBG) { const pts = []; for (let i = 0; i < tl.length; i++) { const a = tris[i * 3], b = tris[i * 3 + 1], c2 = tris[i * 3 + 2]; const ar = (U[b * 2] - U[a * 2]) * (U[c2 * 2 + 1] - U[a * 2 + 1]) - (U[c2 * 2] - U[a * 2]) * (U[b * 2 + 1] - U[a * 2 + 1]); if (ar <= 0) pts.push([0, 1, 2].map(k => ((Pc[a * 3 + k] + Pc[b * 3 + k] + Pc[c2 * 3 + k]) / 3).toFixed(3)).join(',')); } console.log('   ters @', pts.slice(0, 40).join(' | ')); }
    if (opt.log && (flips || tl.length > 2000)) console.log(`  harita ${c} (${lab}): ${tl.length} üçgen, ${verts.length} köşe, ${it} yineleme, ters ${flips}`);
  }
  // raf yerleşimi: yüksekliğe göre sırala; kare atlas için genişliği deneyerek seç
  const pad = opt.pad ?? 0.004;
  const pack = W => {
    const items = [...list].sort((a, b) => b.h - a.h);
    let x = 0, y = 0, rowH = 0, maxW = 0;
    for (const it of items) {
      if (x > 0 && x + it.w > W) { y += rowH + pad; x = 0; rowH = 0; }
      it.ox = x; it.oy = y; x += it.w + pad; rowH = Math.max(rowH, it.h); maxW = Math.max(maxW, x);
    }
    return { W: maxW, H: y + rowH };
  };
  let totalA = 0; for (const it of list) totalA += (it.w + pad) * (it.h + pad);
  let bestS = 1e9, bestW = 0;
  for (let f = 0.8; f <= 1.6; f += 0.02) { const W = Math.sqrt(totalA) * f; const r = pack(W); const S = Math.max(r.W, r.H); if (S < bestS) { bestS = S; bestW = W; } }
  pack(bestW);
  const S = bestS * (1 + pad);
  for (const it of list) {
    it.tl.forEach((t, i) => { for (let k = 0; k < 3; k++) { const l = it.tris[i * 3 + k]; cuv[t * 6 + k * 2] = (it.ox + it.U[l * 2] + pad * 0.5 * S) / S; cuv[t * 6 + k * 2 + 1] = (it.oy + it.U[l * 2 + 1] + pad * 0.5 * S) / S; } });
  }
  const flips = list.reduce((s, x) => s + x.flips, 0);
  if (opt.log) console.log(`  atlas: ${list.length} harita, ters üçgen ${flips}, doluluk ${(list.reduce((s, x) => s + x.w * x.h, 0) / (bestS * bestS) * 100).toFixed(0)}%, ${now() - t0} ms`);
  return { uv: cuv, chartOf, list, flips, nSplit };
}

/** UV çakışma oranı: üçgenler 384² ızgaraya (kenarlardan içeri çekilerek) taranır, iki kez örtülen piksel / örtülen. */
function overlapFrac(U, tris, m) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < U.length; i += 2) { x0 = Math.min(x0, U[i]); x1 = Math.max(x1, U[i]); y0 = Math.min(y0, U[i + 1]); y1 = Math.max(y1, U[i + 1]); }
  const R = 384, sc = (R - 1) / Math.max(x1 - x0, y1 - y0, 1e-12), cnt = new Uint8Array(R * R);
  let cov = 0, dbl = 0;
  for (let t = 0; t < m; t++) {
    const p = [0, 1, 2].map(k => { const v = tris[t * 3 + k]; return [(U[v * 2] - x0) * sc, (U[v * 2 + 1] - y0) * sc]; });
    const ar = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(ar) < 1e-9) continue;
    const bx0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), bx1 = Math.min(R - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const by0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), by1 = Math.min(R - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((p[1][0] - px) * (p[2][1] - py) - (p[2][0] - px) * (p[1][1] - py)) / ar, w1 = ((p[2][0] - px) * (p[0][1] - py) - (p[0][0] - px) * (p[2][1] - py)) / ar, w2 = 1 - w0 - w1;
      if (w0 < 0.05 || w1 < 0.05 || w2 < 0.05) continue;
      const i = y * R + x; if (cnt[i] === 1) dbl++; else if (!cnt[i]) cov++; cnt[i] = Math.min(2, cnt[i] + 1);
    }
  }
  return cov ? dbl / cov : 0;
}

/** Haritayı üçgen merkezlerinin en geniş 3B ekseninde ortanca düzlemle böl; her yarının bağlı bileşenleri ayrı parça. */
function splitChart(Pc, tris, tl) {
  const m = tl.length, C = new Float64Array(m * 3);
  for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = (Pc[tris[i * 3] * 3 + k] + Pc[tris[i * 3 + 1] * 3 + k] + Pc[tris[i * 3 + 2] * 3 + k]) / 3;
  // kovaryans → en büyük özvektör (kuvvet yinelemesi)
  const mu = [0, 0, 0]; for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) mu[k] += C[i * 3 + k] / m;
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < m; i++) { const d = [0, 1, 2].map(k => C[i * 3 + k] - mu[k]); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a * 3 + b] += d[a] * d[b]; }
  let v = [1, 0.7, 0.3];
  for (let it = 0; it < 50; it++) { const w = [0, 1, 2].map(a => S[a * 3] * v[0] + S[a * 3 + 1] * v[1] + S[a * 3 + 2] * v[2]); const l = Math.hypot(...w) || 1; v = w.map(x => x / l); }
  const pr = Array.from({ length: m }, (_, i) => (C[i * 3] - mu[0]) * v[0] + (C[i * 3 + 1] - mu[1]) * v[1] + (C[i * 3 + 2] - mu[2]) * v[2]);
  const med = [...pr].sort((a, b) => a - b)[m >> 1];
  const side = pr.map(x => x >= med ? 1 : 0);
  // bağlı bileşenler (kenar komşuluğu, aynı yarı)
  const ek = (a, b) => a < b ? a * 1048576 + b : b * 1048576 + a, e2t = new Map();
  for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const key = ek(tris[i * 3 + k], tris[i * 3 + (k + 1) % 3]); (e2t.get(key) || e2t.set(key, []).get(key)).push(i); }
  const nb = Array.from({ length: m }, () => []);
  for (const ts of e2t.values()) if (ts.length === 2) { nb[ts[0]].push(ts[1]); nb[ts[1]].push(ts[0]); }
  const comp = new Int32Array(m).fill(-1), parts = [];
  for (let s = 0; s < m; s++) {
    if (comp[s] >= 0) continue;
    const id = parts.length, st = [s], P = []; comp[s] = id;
    while (st.length) { const t = st.pop(); P.push(t); for (const u of nb[t]) if (comp[u] < 0 && side[u] === side[t]) { comp[u] = id; st.push(u); } }
    parts.push(P);
  }
  // çok küçük parçaları en büyük komşu parçaya kat
  for (let it = 0; it < 4; it++) for (let p = 0; p < parts.length; p++) {
    if (!parts[p].length || parts[p].length >= 30) continue;
    let best = -1; for (const t of parts[p]) for (const u of nb[t]) if (comp[u] !== p && (best < 0 || parts[comp[u]].length > parts[best].length)) best = comp[u];
    if (best < 0) continue; for (const t of parts[p]) { comp[t] = best; parts[best].push(t); } parts[p] = [];
  }
  return parts.filter(q => q.length).map(q => q.map(i => tl[i]));
}
