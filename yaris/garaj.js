// Garaj: araç listesi, fizik katsayıları ve araç geometrileri. Gövde, z boyunca değişen kesitlerin arasına
// gerilen yüzeydir; normaller yüzey denkleminden alındığı için iki ayrıntı düzeyi de aynı ışığı alır.
const Garaj = (() => {
/* ---------- Matematik ---------- */
const PI = Math.PI, kis = (v, a, b) => v < a ? a : v > b ? b : v, ara = (a, b, t) => a + (b - a) * t, yum = t => { t = kis(t, 0, 1); return t * t * (3 - 2 * t); };
const birim = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Aşmasız kübik eğri: [[z, değer], ...] z artan
function egri(k) {
  if (typeof k === 'number') return () => k;
  const n = k.length, e = [], m = [];
  for (let i = 0; i < n - 1; i++) e.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? e[0] : i === n - 1 ? e[n - 2] : e[i - 1] * e[i] <= 0 ? 0 : 2 * e[i - 1] * e[i] / (e[i - 1] + e[i]));
  return z => {
    if (z <= k[0][0]) return k[0][1]; if (z >= k[n - 1][0]) return k[n - 1][1];
    let i = 0; while (z > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], t = (z - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return k[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + k[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  };
}
// Köşeleri yuvarlatılmış çizgi: u çift aralıkta doğru parçası, tek aralıkta köşe eğrisi (0..2n-3)
function koseli(P, r, u) {
  const son = P.length - 1; u = kis(u, 0, 2 * son - 1);
  let k = Math.min(Math.floor(u), 2 * son - 2); const t = u - k;
  const uc = (i, yon) => { // i köşesinden yon komşusuna doğru yarıçap kadar ilerlemiş nokta
    const a = P[i], b = P[i + yon]; if (i === 0 || i === son) return a;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, f = Math.min(r[i], l * .49) / l; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  if (k % 2 === 0) { const i = k / 2, a = uc(i, 1), b = uc(i + 1, -1); return [ara(a[0], b[0], t), ara(a[1], b[1], t)]; }
  const i = (k + 1) / 2, a = uc(i, -1), c = uc(i, 1), b = P[i], s = 1 - t;
  return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]];
}

/* ---------- Örgü ---------- */
// Yalnız x >= 0 yarısı üretilir; bitir() aynalar. Üçgen yönü köşe normallerinden bulunur.
class Orgu {
  constructor() { this.p = []; this.n = []; this.c = []; }
  uc(a, b, c, renk) { // köşe: { p, n }
    const f = capraz([b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]]);
    if (Math.hypot(f[0], f[1], f[2]) < 2e-7) return;
    if (f[0] * (a.n[0] + b.n[0] + c.n[0]) + f[1] * (a.n[1] + b.n[1] + c.n[1]) + f[2] * (a.n[2] + b.n[2] + c.n[2]) < 0) { const t = b; b = c; c = t; }
    for (const v of [a, b, c]) { this.p.push(v.p[0], v.p[1], v.p[2]); this.n.push(v.n[0], v.n[1], v.n[2]); this.c.push(renk); }
  }
  dort(a, b, c, d, renk) { this.uc(a, b, c, renk); this.uc(a, c, d, renk); }
  // Düz yüzlü çokgen (dışbükey), normal verilen yöne bakar
  duz(l, yon, renk) {
    const f = birim(capraz([l[1][0] - l[0][0], l[1][1] - l[0][1], l[1][2] - l[0][2]], [l[2][0] - l[0][0], l[2][1] - l[0][1], l[2][2] - l[0][2]]));
    const s = f[0] * yon[0] + f[1] * yon[1] + f[2] * yon[2] < 0 ? -1 : 1, n = [f[0] * s, f[1] * s, f[2] * s], v = l.map(p => ({ p, n }));
    for (let i = 1; i < v.length - 1; i++) this.uc(v[0], v[i], v[i + 1], renk);
  }
  bitir(ayna = true) {
    const s = this.c.length, k = ayna ? 2 : 1, P = new Float32Array(s * 3 * k), N = new Float32Array(s * 3 * k), C = new Float32Array(s * 3 * k), r = new THREE.Color(), on = new Map();
    for (let i = 0; i < s; i++) {
      let c = on.get(this.c[i]); if (!c) { r.set(this.c[i]); on.set(this.c[i], c = [r.r, r.g, r.b]); }
      for (let q = 0; q < k; q++) {
        const j = q ? s + i - i % 3 + (3 - i % 3) % 3 : i, x = q ? -1 : 1; // aynada sarım yönü ters çevrilir
        P.set([this.p[i * 3] * x, this.p[i * 3 + 1], this.p[i * 3 + 2]], j * 3); N.set([this.n[i * 3] * x, this.n[i * 3 + 1], this.n[i * 3 + 2]], j * 3); C.set(c, j * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    return g;
  }
}
const BEYAZ = 0xffffff, KOYU = 0x141519, DIP = 0x08080a, GRI = 0x3a3c42, METAL = 0xa9adb3;

/* ---------- Gövde yüzeyi ---------- */
function govdeKur(S, ay, M) {
  const { zf, zr, on, arka, yari } = S, R = yari + (S.bosluk || .07), en = egri(S.en), ust = egri(S.ust), omuz = egri(S.omuz), alt = egri(S.alt);
  const K = { dip: .06, bel: .45, yat: .05, tac: .02, ex: .62, rB: .2, rS: .09, rE: .2, ...S.kesit }, B = S.burun, Q = S.kic, yat = egri(K.yat), tac = egri(K.tac), ex = egri(K.ex);
  const kabOn = S.kab[0], kabArka = S.kab[1], kabG = S.kab[2], sert = S.kab[3] || 0;
  // z kesitinin yarısı; uçlarda pah kadar içeri çekilir
  const nokta = z => {
    let d = 0; const a = (z - (zf - B.pah)) / B.pah, b = ((zr + Q.pah) - z) / Q.pah;
    if (a > 0) d = B.pah * (1 - Math.sqrt(Math.max(0, 1 - a * a))); else if (b > 0) d = Q.pah * (1 - Math.sqrt(Math.max(0, 1 - b * b)));
    const W = en(z), yb = alt(z), ys = omuz(z), yt = ust(z), X = W - yat(z);
    return [[W - K.dip - d, yb + d * .7], [W - d, yb + (ys - yb) * K.bel], [X - d, ys - d], [X * ex(z) - d * .6, yt - tac(z) - d], [0, yt - d]];
  };
  const rs = [0, K.rB, K.rS, K.rE, 0];
  const kesit = (z, u, N) => {
    const p = koseli(N || nokta(z), rs, u), w = yum((p[0] / en(z) - .5) / .4);
    if (w > 0) for (const [m, k] of [[on, kabOn], [arka, kabArka]]) if (k) {
      const r = Math.hypot(z - m, p[1] < yari ? 0 : p[1] - yari), t = 1 - (r - R) / kabG; if (t > 0) p[0] += k * w * (sert ? yum(t / sert) : yum(t));
    }
    return p;
  };
  const z1 = on + R + .01, z2 = arka - R - .01;
  const bukum = (x, y, z) => { // burun ve kuyruk yüzünün eğimi, üstten görünen kavisi
    if (z > z1) { const w = yum((z - z1) / (zf - z1)); return [x, y, z + w * (B.egim * (y - .5) - B.kavis * x * x)]; }
    if (z < z2) { const w = yum((z2 - z) / (z2 - zr)); return [x, y, z - w * (Q.egim * (y - .5) - Q.kavis * x * x)]; }
    return [x, y, z];
  };
  const yer = (z, u, N) => { const p = kesit(z, u, N); return bukum(p[0], p[1], z); };
  const kose = (z, u, N) => {
    const e = .004, a = yer(z, Math.min(7, u + e * 4), N), b = yer(z, Math.max(0, u - e * 4), N), c = yer(kis(z + e, zr, zf), u), d = yer(kis(z - e, zr, zf), u);
    let n = birim(capraz([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]])); // u yukarı, z ileri: dışa bakar
    const p = yer(z, u, N); if (p[0] < 1e-6) n = birim([0, n[1], n[2]]); return { p, n };
  };
  // Sütunlar
  let sut = []; const ekS = (z, ya) => sut.push({ z, ya });
  for (const a of ay ? [90, 60, 30, 0] : [90, 40, 0]) { ekS(zr + Q.pah * (1 - Math.sin(a * PI / 180))); ekS(zf - B.pah * (1 - Math.sin(a * PI / 180))); }
  const kn = ay ? 10 : 4;
  for (const m of [on, arka]) {
    for (let i = 0; i <= kn; i++) { const a = PI * i / kn; sut.push({ z: m - R * Math.cos(a), ya: yari + R * Math.sin(a), sira: i }); }
    ekS(m - R); ekS(m + R); if (ay) { ekS(m - R - .07); ekS(m + R + .07); if (sert) { ekS(m - R - kabG * 1); ekS(m + R + kabG * 1); } }
  }
  if (ay && S.oyuk) { ekS(S.oyuk.z0); ekS(S.oyuk.z1); }
  if (ay) for (const z of S.sut || []) ekS(z);
  sut = sut.filter(s => s.z >= zr - 1e-6 && s.z <= zf + 1e-6);
  const ic = (s, m) => Math.abs(s.z - m) < 1e-6 ? 0 : s.z - m;
  const sirala = (a, b) => { // aynı z: kemer dışındaki sütun dışta kalır
    if (Math.abs(a.z - b.z) > 1e-6) return a.z - b.z; const m = Math.abs(a.z - on) < Math.abs(a.z - arka) ? on : arka, k = a.z < m ? 1 : -1; return ((a.ya ? 1 : 0) - (b.ya ? 1 : 0)) * k; };
  sut.sort(sirala); sut = sut.filter((s, i) => !i || Math.abs(s.z - sut[i - 1].z) > .012 || s.ya !== undefined || sut[i - 1].ya !== undefined);
  const dolu = [], gen = ay ? .36 : 1;
  sut.forEach((s, i) => { if (i) { const o = sut[i - 1], f = s.z - o.z; if (!(s.ya && o.ya) && f > gen) { const k = Math.ceil(f / gen); for (let j = 1; j < k; j++) dolu.push({ z: ara(o.z, s.z, j / k) }); } } dolu.push(s); });
  sut = dolu;
  const sat = ay ? [0, .3, 1, 1.5, 2, 3, 3.5, 4, 5, 6, 7] : [0, .3, 3, 4, 7]; // ikinci satır teker merkezinin yüksekliğindedir: kemer ayağında komşu sütunlar aynı noktaları paylaşır, yarık kalmaz
  for (const s of sut) {
    const N = nokta(s.z), Y = u => kesit(s.z, u, N)[1], y0 = Y(0), y3 = Y(3), m = Math.max(yari, y0 + .004), A = s.ya ? Math.min(Math.max(s.ya, m), y3 - .015) : m;
    s.v = sat.map((u, j) => {
      if (u < 3 && (j || s.ya)) { const h = j < 2 ? A : A + Math.max(0, Y(u) - m) / (y3 - m) * (y3 - A); let a = 0, b = 3; for (let i = 0; i < 20; i++) { const c = (a + b) / 2; if (Y(c) < h) a = c; else b = c; } u = (a + b) / 2; }
      return kose(s.z, u, N);
    });
  }
  const O = ay ? S.oyuk : null, oy = O ? sat.findIndex(u => u >= 5) : 99, icte = s => O && s.z > O.z0 - 1e-4 && s.z < O.z1 + 1e-4;
  const C = S.kabin, gz = C && !C.acik ? sat.findIndex(u => u >= 4) : 99, gizli = s => s.z < C.on0 - (C.sf || .12) - .1 && s.z > C.ar0 + (C.rr || .22) + .12;
  for (let i = 1; i < sut.length; i++) { const a = sut[i - 1], b = sut[i]; if (b.z - a.z < 1e-5) continue;
    for (let j = 0; j < sat.length - 1; j++) if (!(j >= oy && icte(a) && icte(b)) && !(j >= gz && gizli(a) && gizli(b))) M.govde.dort(a.v[j], a.v[j + 1], b.v[j + 1], b.v[j], BEYAZ); }
  // Burun ve kuyruk yüzü
  for (const [s, yon] of [[sut[0], -1], [sut[sut.length - 1], 1]]) {
    const nx = ay ? 3 : 1, g = s.v.map(v => { const l = []; for (let k = 0; k <= nx; k++) { const x = v.p[0] * (1 - k / nx), f = (x, y) => bukum(x, y, s.z), p = f(x, v.p[1]), c = f(x + .01, p[1]), d = f(x, p[1] + .01);
      l.push({ p, n: birim([-(c[2] - p[2]) / .01 * yon, -(d[2] - p[2]) / .01 * yon, yon]) }); if (x === 0) l[k].n = birim([0, l[k].n[1], l[k].n[2]]); } return l; });
    if (ay) for (let k = 0; k < nx; k++) { const a = g[0][k].p, b = g[0][k + 1].p, e = S.etek === undefined ? .06 : S.etek; M.ek.duz([a, b, [b[0], b[1] - e, b[2] - yon * .03], [a[0], a[1] - e, a[2] - yon * .03]], [0, -.2, yon], KOYU); }
    for (let j = 0; j < g.length - 1; j++) for (let k = 0; k < nx; k++) M.govde.dort(g[j][k], g[j][k + 1], g[j + 1][k + 1], g[j + 1][k], BEYAZ);
  }
  M.yuz = M.govde.p.slice(); M.yuzN = M.govde.n.slice(); // parçaların oturacağı yüzey
  // Etek, taban, çamurluk içi
  const E = M.ek, xi = ay ? .52 : 0, et = S.etek === undefined ? .06 : S.etek;
  const kenar = sut.map(s => s.v[0]);
  for (let i = 1; i < sut.length; i++) { const a = sut[i - 1], b = sut[i], p = kenar[i - 1].p, q = kenar[i].p;
    if (a.ya && b.ya) { // kemer
      const m = Math.abs(a.z - on) < 1 ? on : arka, n = v => birim([0, (yari - v[1]) || -.01, m - v[2]]), P = [{ p, n: n(p) }, { p: q, n: n(q) }, { p: [xi, q[1], q[2]], n: n(q) }, { p: [xi, p[1], p[2]], n: n(p) }];
      E.dort(P[0], P[1], P[2], P[3], DIP);
      if (ay) E.duz([[xi, p[1], p[2]], [xi, q[1], q[2]], [xi, .17, q[2]], [xi, .17, p[2]]], [1, 0, 0], DIP);
      if (O && icte(a) && icte(b) && Math.max(p[1], q[1]) > O.y) { const t = v => [ara(v[0], xi, .1), v[1] + .006, v[2]], c = t(p), e = t(q), f = [ay ? xi : .5, c[1], c[2]], g = [ay ? xi : .5, e[1], e[2]]; E.duz([c, e, g, f], [0, 1, 0], O.zemin); if (ay) E.duz([f, g, [xi, O.y, g[2]], [xi, O.y, f[2]]], [-1, 0, 0], O.zemin); }
    } else if (b.z - a.z > 1e-5) {
      const k = .035, A = [p[0] - k, p[1] - et, p[2]], C = [q[0] - k, q[1] - et, q[2]]; E.duz([p, q, C, A], [1, -.2, 0], KOYU);
      if (ay) E.duz([A, C, [0, C[1], C[2]], [0, A[1], A[2]]], [0, -1, 0], DIP);
    } else { // kemerin düşey ayağı
      const [u, l] = p[1] > q[1] ? [p, q] : [q, p], d = Math.abs(l[2] - on) < 1 ? on - l[2] : arka - l[2]; E.duz([u, l, [xi, l[1] - et, l[2]], [xi, u[1], u[2]]], [0, 0, d], DIP); }
  }
  if (O) { // kasa ya da sürücü yeri
    const l = sut.filter(icte), r = O.renk || KOYU, dy = v => [v.p[0] - .01, O.y, v.p[2]];
    for (let i = 1; i < l.length; i++) { const a = l[i - 1].v[oy], b = l[i].v[oy]; if (b.p[2] - a.p[2] < 1e-5) continue; E.duz([a.p, b.p, dy(b), dy(a)], [-1, 0, 0], r); E.duz([dy(a), dy(b), [0, O.y, b.p[2]], [0, O.y, a.p[2]]], [0, 1, 0], O.zemin || r); }
    for (const [s, y] of [[l[0], 1], [l[l.length - 1], -1]]) for (let j = oy; j < sat.length - 1; j++) E.duz([s.v[j].p, s.v[j + 1].p, [s.v[j + 1].p[0], O.y, s.v[j + 1].p[2]], [s.v[j].p[0], O.y, s.v[j].p[2]]], [0, 0, y], r);
  }
  M.kemer = [on, arka].map(m => { const s = sut.filter(q => q.ya && Math.abs(q.z - m) < R * .5); return Math.min(...s.map(q => q.v[0].p[0])); });
}

/* ---------- Kabin ---------- */
function kabinKur(C, ay, M) {
  const zm0 = (C.on1 + C.ar1) / 2, hl = (C.on1 - C.ar1) / 2, c = C.c || .14, rs = [0, C.rf || .2, C.rr || .22, 0];
  const catiY = (x, z) => C.yr - (C.kav || .03) * ((z - zm0) / hl) ** 2 * (Math.abs(z - zm0) > hl ? 1 : 1) - (C.tac || .03) * (x / C.wt) ** 2;
  const duvar = (v, u) => {
    const k = 4 * v * (1 - v), w = ara(C.wb, C.wt, v) + (C.bw || .02) * k, f = ara(C.on0, C.on1, v) + (C.bf || .03) * k, r = ara(C.ar0, C.ar1, v) - (C.br || .03) * k;
    const p = koseli([[0, f], [w, f], [w * (C.tr || 1), r], [0, r]], rs, u), t = kis((p[1] - r) / (f - r), 0, 1), e = (p[0] / w) ** 2;
    return [p[0], 0, p[1] + (-(C.sf || .12) * t + (C.sr || .06) * (1 - t)) * e];
  };
  const duvarY = (v, u) => { const p = duvar(v, u), t = duvar(1, u); p[1] = ara(C.yb, catiY(t[0], t[2]), v); return p; };
  const cati = (r, u) => { const p = duvar(1, u), z = zm0 + (p[2] - zm0) * (1 - (1 - r) * .35); return [p[0] * r, catiY(p[0] * r, z), z]; };
  const yer = (q, u) => {
    if (q <= 1) return duvarY(q * (1 - c), u); if (q >= 2) return cati((3 - q) * (1 - c), u);
    const t = q - 1, s = 1 - t, a = duvarY(1 - c, u), b = duvarY(1, u), d = cati(1 - c, u); return [0, 1, 2].map(i => s * s * a[i] + 2 * s * t * b[i] + t * t * d[i]);
  };
  const kose = (q, u) => {
    const p = yer(q, u); let n;
    if (q >= 2) { const e = .01; n = birim([-(catiY(p[0] + e, p[2]) - catiY(p[0] - e, p[2])) / (2 * e), 1, -(catiY(p[0], p[2] + e) - catiY(p[0], p[2] - e)) / (2 * e)]); }
    else { const e = .01, a = yer(Math.min(2, q + e), u), b = yer(Math.max(0, q - e), u), d = yer(q, Math.min(5, u + e)), f = yer(q, Math.max(0, u - e));
      n = birim(capraz([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [d[0] - f[0], d[1] - f[1], d[2] - f[2]])); if (n[0] * (p[0] + .001) + n[1] * .5 + n[2] * (p[2] - zm0) < 0) n = [-n[0], -n[1], -n[2]]; }
    if (p[0] < 1e-6) n = birim([0, n[1], n[2]]); return { p, n };
  };
  const v0 = C.v0 || .14, v1 = C.v1 || .93, dk = C.direk || [], cs = C.cs === undefined ? .86 : C.cs, as = C.as || 0;
  let us = ay ? [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5] : [0, 1, 2, 3, 4, 5]; us.push(2 + cs); if (as) us.push(2 + as); for (const d of dk) us.push(2 + d[0], 2 + d[1]);
  us = [...new Set(us)].sort((a, b) => a - b);
  let qs = ay ? [0, v0, (v0 + v1) / 2, v1, 1, 1.5, 2, 3] : [0, v0, v1, 2, 3];
  if (C.acik) { us = us.filter(u => u <= 2.0001); qs = qs.filter(q => q <= 1); if (!ay) qs.push(1); }
  const D = C.koyu ? M.ek : M.govde, dr = C.koyu ? KOYU : BEYAZ, G = qs.map(q => us.map(u => kose(q, u)));
  const bas = M.govde.c.length, basE = M.ek.c.length;
  for (let i = 0; i < qs.length - 1; i++) for (let j = 0; j < us.length - 1; j++) {
    const q = (qs[i] + qs[i + 1]) / 2, u = (us[j] + us[j + 1]) / 2, t = u - 2, yan = u > 2 && u < 3;
    const onc = u < 1 && q < v1, arkc = u > 4 && q < v1 && q > (C.ac0 || 0) && !C.arkaKapali, ync = yan && q > v0 && q < v1 && t > as && t < cs && !dk.some(d => t > d[0] && t < d[1]);
    const cam = C.acik ? q < v1 : onc || arkc || ync, H = cam ? M.cam : q > v1 && !C.koyuTavan ? M.govde : D, r = cam ? 0x0d131b : H === M.ek ? KOYU : BEYAZ;
    const V = [G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]]; H.dort(V[0], V[1], V[2], V[3], r);
    if (C.acik) H.dort(...V.map(v => ({ p: [v.p[0], v.p[1], v.p[2] - .012], n: v.n.map(x => -x) })), r);
  }
  M.yuz2 = M.govde.p.slice(bas * 3).concat(M.ek.p.slice(basE * 3), M.cam.p); M.yuzN2 = M.govde.n.slice(bas * 3).concat(M.ek.n.slice(basE * 3), M.cam.n);
  M.kabinYer = yer;
}

/* ---------- Parçalar ---------- */
// Yüzeye bir eksen boyunca ışın atılır: 'on' (x,y), 'arka' (x,y), 'yan' (z,y), 'ust' (x,z), 'cati' (x,z; kabin)
const EKSEN = { on: [0, 1, 2, 1], arka: [0, 1, 2, -1], yan: [2, 1, 0, 1], ust: [0, 2, 1, 1], cati: [0, 2, 1, 1] };
function parcaci(S, ay, M) {
  const isin = (yon, a, b) => {
    const [ia, ib, id, s] = EKSEN[yon], P = yon === 'cati' ? M.yuz2 : M.yuz, N = yon === 'cati' ? M.yuzN2 : M.yuzN; let en = -1e9, bul = null;
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i + ia], ay = P[i + ib]; { const p = P[i + 3 + ia], q = P[i + 6 + ia]; if ((ax < a - .001 && p < a - .001 && q < a - .001) || (ax > a + .001 && p > a + .001 && q > a + .001)) continue; }
      const bx = P[i + 3 + ia] - ax, by = P[i + 3 + ib] - ay, cx = P[i + 6 + ia] - ax, cy = P[i + 6 + ib] - ay, D = bx * cy - by * cx; if (Math.abs(D) < 1e-9) continue;
      const u = ((a - ax) * cy - (b - ay) * cx) / D, v = (bx * (b - ay) - by * (a - ax)) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const w = 1 - u - v, d = (P[i + id] * w + P[i + 3 + id] * u + P[i + 6 + id] * v) * s; if (d <= en) continue;
      en = d; const p = []; p[ia] = a; p[ib] = b; p[id] = d * s; bul = { p, n: birim([0, 1, 2].map(k => N[i + k] * w + N[i + 3 + k] * u + N[i + 6 + k] * v)) };
    }
    return bul;
  };
  const vur = (yon, a, b) => { let v = isin(yon, a, b); for (let i = 1; !v && i < 12; i++) v = isin(yon, a * (yon === 'yan' ? 1 : 1 - i * .02), ara(b, yon === 'ust' || yon === 'cati' ? 0 : .55, i * .04)); return v || { p: [0, .5, 0], n: [0, 1, 0] }; };
  const kaydir = (v, d) => ({ p: v.p.map((x, i) => x + v.n[i] * d), n: v.n });
  const H = ad => M[ad];
  const A = { ay, vur, vurKesin: isin, M, S, kalk: ['', 0], en: z => { const K = S.kesit; return (egri(S.en)(z) - egri(K.yat || .05)(z)) * egri(K.ex || .62)(z); } };
  // Yüzeye yapışık levha: a0..a1 arasında alt/ust sınırları [baş, son] ya da işlev; p: uç yuvarlaklığı
  A.pano = (h, renk, yon, a0, a1, alt, ust, o = {}) => {
    const nx = ay ? o.nx || 3 : o.nx0 || 1, ny = ay ? o.ny || 1 : 1, off = (o.off || .01) * (ay ? 1 : 1.3), f = (k, t) => typeof k === 'function' ? k(t) : Array.isArray(k) ? ara(k[0], k[1], t) : k, G = [], uc = o.off > .045 ? -9 : yon === 'on' ? S.alt[S.alt.length - 1][1] + S.burun.pah * .7 + .01 : yon === 'arka' ? S.alt[0][1] + S.kic.pah * .7 + .01 : -9;
    const nk = (t, q) => { let y0 = Math.max(uc, f(alt, t)), y1 = f(ust, t); if (o.p && ay) { const e = (1 - (a0 ? Math.abs(2 * t - 1) : t) ** o.p) ** (1 / o.p), m = (y0 + y1) / 2; y0 = m + (y0 - m) * ara(.35, 1, e); y1 = m + (y1 - m) * ara(.35, 1, e); } return [ara(a0, a1, t), ara(y0, y1, q)]; };
    for (let i = 0; i <= nx; i++) { const l = []; for (let j = 0; j <= ny; j++) l.push(vur(yon, ...nk(i / nx, j / ny))); G.push(l); }
    // Yüzey, levhanın düz parçalarının üstüne taşıyorsa levha o kadar kaldırılır
    const [ia, ib, id, s] = EKSEN[yon]; let kalk = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const [t, q] of ay ? [[.5, .5], [.5, 0], [.5, 1], [0, .5], [1, .5]] : [[.5, .5], [.25, .5], [.75, .5], [.5, 0], [.5, 1], [.25, 0], [.75, 1]]) {
      const c = [0, 1, 2].map(k => ara(ara(G[i][j].p[k], G[i + 1][j].p[k], t), ara(G[i][j + 1].p[k], G[i + 1][j + 1].p[k], t), q)), v = isin(yon, c[ia], c[ib]); if (v) { const fz = (v.p[id] - c[id]) * s * Math.abs(v.n[id]); if (fz < .04) kalk = Math.max(kalk, fz); } }
    if (off > .012 * (ay ? 1 : 1.3) && A.kalk[0] === yon) kalk = Math.max(kalk, A.kalk[1]); else A.kalk = [yon, kalk];
    const top = off + kalk; for (const l of G) for (let j = 0; j <= ny; j++) l[j] = kaydir(l[j], top);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) H(h).dort(G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], renk);
    if (ay && o.kenar !== 0 && top > .0105) { // et kalınlığı
      const c = [...G.map(l => l[0]), ...G[nx].slice(1), ...G.slice(0, nx).reverse().map(l => l[ny]), ...G[0].slice(1, ny).reverse()], m = [0, 1, 2].map(k => c.reduce((t, v) => t + v.p[k], 0) / c.length);
      for (let i = 0; i < c.length; i++) { const u = c[i], v = c[(i + 1) % c.length]; if (u.p[0] < 1e-4 && v.p[0] < 1e-4) continue; const d = v => v.p.map((x, k) => x - v.n[k] * (top + .012)); H(h).duz([u.p, v.p, d(v), d(u)], [0, 1, 2].map(k => (u.p[k] + v.p[k]) / 2 - m[k]), renk); }
    }
  };
  // Yüzeyde yuvarlak: far camı, benzin kapağı
  A.yuvar = (h, renk, yon, a, b, r, o = {}) => {
    const n = ay ? o.n || 12 : 6, off = (o.off || .012) * (ay ? 1 : 1.5), m = vur(yon, a, b), k = o.kubbe || 0, l = [], [ia, ib, id, s] = EKSEN[yon];
    for (let i = 0; i < n; i++) { const w = i / n * 2 * PI + (ay ? 0 : PI / 6), q = kaydir(vur(yon, a + Math.cos(w) * r, b + Math.sin(w) * r * (o.bas || 1)), off); if (o.duz) { q.p[ia] = a + Math.cos(w) * r; q.p[ib] = b + Math.sin(w) * r * (o.bas || 1); } const d = [0, 0, 0]; d[ia] = Math.cos(w); d[ib] = Math.sin(w); l.push({ p: q.p, n: k ? birim([0, 1, 2].map(j => m.n[j] + d[j] * .7)) : q.n, d }); }
    let dr = o.derin || .03; if (o.duz) { const z = l.map(v => v.p[id] * s), en = Math.max(...z); dr += en - Math.min(...z); for (const v of l) v.p[id] = en * s; m.p[id] = en * s - off * s; m.n = birim([0, 1, 2].map(j => j === id ? s : 0)); } // düz cam, en çıkık kenar noktasının hizasında
    const c = kaydir(m, off + k);
    for (let i = 0; i < n; i++) { const u = l[i], v = l[(i + 1) % n]; H(h).uc(c, u, v, renk); if (ay) { const t = v => { const p = v.p.slice(); p[id] -= s * (off + dr); return p; }; H(o.kenar ? 'ek' : h).duz([u.p, v.p, t(v), t(u)], u.d, o.kenar || renk); } }
  };
  A.kutu = (h, renk, x0, x1, y0, y1, z0, z1, o = {}) => { // x0 = 0 ise orta düzlemdeki yüz atlanır; daral: üst yüzün içeri çekilmesi
    const d = o.daral || 0, dz = o.kay || 0, P = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0 ? x0 + d : 0, y1, z0 + d + dz], [x1 - d, y1, z0 + d + dz], [x1 - d, y1, z1 - d + dz], [x0 ? x0 + d : 0, y1, z1 - d + dz]], f = (l, n) => H(h).duz(l.map(i => P[i]), n, renk);
    f([4, 5, 6, 7], [0, 1, 0]); if (!o.altsiz) f([0, 1, 2, 3], [0, -1, 0]); f([1, 2, 6, 5], [1, 0, 0]); if (x0 && !o.icsiz) f([0, 3, 7, 4], [-1, 0, 0]); f([2, 3, 7, 6], [0, 0, 1]); f([0, 1, 5, 4], [0, 0, -1]);
  };
  // (z, y) çokgeninin x boyunca uzatılmışı. kay(x): her uçta [dz, dy]
  A.prizma = (h, renk, L, x0, x1, o = {}) => {
    const mz = L.reduce((t, p) => t + p[0], 0) / L.length, my = L.reduce((t, p) => t + p[1], 0) / L.length, k = o.kay || [0, 0], n = L.length, yn = L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n]; let v = birim([0, -(b[0] - a[0]), b[1] - a[1]]); if (v[1] * (p[1] - my) + v[2] * (p[0] - mz) < 0) v = v.map(x => -x); return v; });
    const P = (i, u) => [u ? x1 : x0, L[i][1] + (u ? k[1] : 0), L[i][0] + (u ? k[0] : 0)];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (o.yum) H(h).dort({ p: P(i, 0), n: yn[i] }, { p: P(j, 0), n: yn[j] }, { p: P(j, 1), n: yn[j] }, { p: P(i, 1), n: yn[i] }, renk); else H(h).duz([P(i, 0), P(j, 0), P(j, 1), P(i, 1)], [0, (L[i][1] + L[j][1]) / 2 - my, (L[i][0] + L[j][0]) / 2 - mz], renk); }
    H(h).duz(L.map((_, i) => P(i, 1)), [1, 0, 0], o.uc || renk); if (x0 > 0) H(h).duz(L.map((_, i) => P(i, 0)), [-1, 0, 0], o.uc || renk);
  };
  // Yumuşak köşeli kütle (üstel elipsoit)
  A.yumru = (h, renk, x, y, z, a, b, c, o = {}) => {
    if (!ay) { const q = .82; A.kutu(h, renk, x - a * q, x + a * q, y - b * q, y + b * q, z - c * q, z + c * q, { altsiz: true, icsiz: true }); return; }
    const n = o.n || 10, m = o.m || 5, us = o.us || .55, g = v => Math.sign(v) * Math.abs(v) ** us, gn = v => Math.sign(v) * Math.abs(v) ** (2 - us), G = [];
    for (let j = 0; j <= m; j++) { const f = -PI / 2 + PI * j / m, l = []; for (let i = 0; i <= n; i++) { const w = i / n * 2 * PI, C = Math.cos(f), s = Math.sin(f), cw = Math.cos(w), sw = Math.sin(w), py = g(s), kz = 1 + (o.sivri || 0) * 0;
      l.push({ p: [x + a * g(C) * g(cw), y + b * py, z + c * g(C) * g(sw) * kz], n: birim([gn(C) * gn(cw) / a, gn(s) / b, gn(C) * gn(sw) / c]) }); } G.push(l); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) H(h).dort(G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i], renk);
  };
  // z eksenli boru ağzı
  A.boru = (x, y, z, r, o = {}) => {
    if (!ay) return;
    const n = 8, u = o.uz || .16, d = z - .05, P = (w, q, zz) => [x + Math.cos(w) * q, y + Math.sin(w) * q, zz], N = w => [Math.cos(w), Math.sin(w), 0];
    for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, k = (w, q, zz, s = 1) => ({ p: P(w, q, zz), n: N(w).map(v => v * s) });
      M.ek.dort(k(a, r, z + u), k(b, r, z + u), k(b, r, d), k(a, r, d), o.renk || METAL); if (ay) M.ek.duz([P(a, r, d), P(b, r, d), P(b, r * .78, d), P(a, r * .78, d)], [0, 0, -1], METAL); }
    M.ek.duz(Array.from({ length: n }, (_, i) => P(i / n * 2 * PI, r * (ay ? .8 : 1.01), d + (ay ? .012 : -.001))), [0, 0, -1], DIP);
  };
  // Kemer çıtası
  A.cita = (renk, w, o = {}) => {
    const R = S.yari + (S.bosluk || .07), n = ay ? 10 : 4, off = o.off || .018; if (!ay) return;
    for (const m of [S.on, S.arka]) { let e; for (let i = 0; i <= n; i++) { const a = PI * (.0 + 1 * i / n), ks = k => kaydir(vur('yan', m + Math.cos(a) * k, S.yari + Math.sin(a) * k), off), ic = ks(R + .004), dis = ks(R + w), yan = { p: dis.p.map((x, k) => x - dis.n[k] * (off + .01)), n: birim([0, Math.sin(a), Math.cos(a)]) }; const dn = { p: dis.p, n: yan.n };
      if (e) { M.ek.dort(e.ic, ic, dis, e.dis, renk); if (ay) M.ek.dort(e.dn, dn, yan, e.yan, renk); } e = { ic, dis, dn, yan }; } }
  };
  // Burun/kuyruk boyunca ince dudak: yüzeyden tas kadar taşar
  A.dudak = (renk, yon, w, y, kal, tas, o = {}) => {
    const n = ay ? 5 : 2, s = yon === 'on' ? 1 : -1, l = []; for (let i = 0; i <= n; i++) { const x = w * i / n, v = vur(yon, Math.min(x, w - .03), o.yk || S.alt[0][1] + .08); l.push([x, v.p[2] + s * tas]); }
    for (let i = 0; i < n; i++) { const [a, c] = l[i], [b, d] = l[i + 1], g = o.geri || .25, F = (x, yy, z) => [x, yy, z];
      M.ek.duz([F(a, y + kal, c), F(b, y + kal, d), F(b, y + kal, d - s * g), F(a, y + kal, c - s * g)], [0, 1, 0], renk); M.ek.duz([F(a, y, c), F(b, y, d), F(b, y + kal, d), F(a, y + kal, c)], [0, 0, s], renk); if (ay) M.ek.duz([F(a, y, c), F(b, y, d), F(b, y, d - s * g), F(a, y, c - s * g)], [0, -1, 0], renk);
      if (i === n - 1) M.ek.duz([F(b, y, d), F(b, y + kal, d), F(b, y + kal, d - s * g), F(b, y, d - s * g)], [1, 0, 0], renk); }
  };
  // Kanat: profil kesitli, uç levhalı
  A.kanat = (h, renk, w, y, z, k, o = {}) => {
    const a = o.aci === undefined ? .16 : o.aci, t = o.kal || .035, pr = (ay ? [[.5, .1], [.38, .75], [.05, 1], [-.5, .25], [-.5, -.05], [.1, -.4], [.4, -.35]] : [[.5, .1], [.1, 1], [-.5, .1], [.1, -.5]]).map(([u, v]) => { const zz = u * k, yy = v * t; return [z + zz * Math.cos(a) + yy * Math.sin(a), y - zz * Math.sin(a) + yy * Math.cos(a)]; });
    A.prizma(h, renk, pr, 0, w, { yum: ay });
    const L = o.levha; if (L) A.prizma(o.lh || 'ek', o.lr || KOYU, [[z + k * .6, y + L * .25], [z + k * .45, y - L * .75], [z - k * .6, y - L * .75], [z - k * .66, y + L * .45]], w, w + .022);
    if (o.ayak) { const [ax, ay0, az] = o.ayak; A.prizma('ek', o.ar || KOYU, [[z + k * .25, y], [az + k * .3, ay0], [az - k * .1, ay0], [z - k * .2, y]], ax, ax + .025); }
  };
  A.ayna = (x, y, z, o = {}) => { const [a, b, c] = o.b || [.1, .065, .06];
    A.yumru(o.koyu ? 'ek' : 'govde', o.koyu ? KOYU : BEYAZ, x + a, y, z, a, b, c, { n: 8, m: 4 }); if (ay) { M.ek.duz([[x + .02, y - b * .72, z - c - .002], [x + a * 1.8, y - b * .72, z - c - .002], [x + a * 1.8, y + b * .72, z - c - .002], [x + .02, y + b * .72, z - c - .002]], [0, 0, -1], 0x8796a5); A.kutu('ek', KOYU, x - (o.kol || .16), x + .04, y - b - .02, y - b + .02, z - .02, z + .03); } };
  A.tup = (renk, l, r, o = {}) => { // kalın çizgi: roll bar, port bagaj
    const n = ay ? o.n || 6 : 3; for (let q = 1; q < l.length; q++) { const a = l[q - 1], b = l[q], d = birim(b.map((v, i) => v - a[i])), u = birim(capraz(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = capraz(d, u);
      for (let i = 0; i < n; i++) { const f = (p, w) => { const m = u.map((x, k) => x * Math.cos(w) + v[k] * Math.sin(w)); return { p: p.map((x, k) => x + m[k] * r), n: m }; }, w0 = i / n * 2 * PI, w1 = (i + 1) / n * 2 * PI; M.ek.dort(f(a, w0), f(b, w0), f(b, w1), f(a, w1), renk); } } };
  return A;
}

/* ---------- Teker ---------- */
function tekerKur(S, ay) {
  const O = new Orgu(), J = S.jant, R = S.yari, w = S.tg / 2, n = ay ? 16 : 9, rj = R * (J.cap || .7), don = (x, r, a) => [x, Math.cos(a) * r, Math.sin(a) * r];
  const halka = (x0, r0, x1, r1, renk, n0, n1) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, k = (x, r, w, m) => ({ p: don(x, r, w), n: birim([m[0], Math.cos(w) * m[1], Math.sin(w) * m[1]]) }); O.dort(k(x0, r0, a, n0), k(x1, r1, a, n1), k(x1, r1, b, n1), k(x0, r0, b, n0), renk); } };
  const LAS = 0x17181b, jr = J.renk, ko = J.koyu || 0x1c1d21;
  if (ay) { halka(-w * .8, R, w * .8, R, LAS, [0, 1], [0, 1]); } else halka(-w * .95, R, w * .95, R, LAS, [0, 1], [0, 1]);
  for (const s of [1, -1]) {
    if (ay) { halka(s * w * .8, R, s * w, R * .93, LAS, [s * .35, 1], [s, .5]); halka(s * w, R * .93, s * w * .97, rj, 0x1d1e22, [s, .3], [s, -.1]); } else halka(s * w * .95, R, s * w * .97, rj, 0x1d1e22, [s, .3], [s, 0]);
    const xd = ay ? w * (J.derin === undefined ? .45 : J.derin) : w * .9, tam = J.tip === 'disk';
    if (ay) halka(s * w * .97, rj, s * xd, rj * .9, jr, [s, -.6], [s * .3, -1]);
    const M = { p: [s * xd, 0, 0], n: [s, 0, 0] }, rk = ay ? rj * .9 : rj;
    if (!ay) { // uzak düzeyde kollar renk dilimleriyle anlatılır
      for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI; O.uc(M, { p: don(s * xd, rk, a), n: M.n }, { p: don(s * xd, rk, b), n: M.n }, tam || i % 3 ? jr : ko); } continue; }
    for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI; O.uc(M, { p: don(s * xd, rk, a), n: M.n }, { p: don(s * xd, rk, b), n: M.n }, tam ? jr : ko); }
    const xk = s * w * .9, xo = s * w * (J.gobek === undefined ? .78 : J.gobek), kol = (a, g0, g1, bur, r0, r1, renk = jr) => { // kol: göbekten janta, yüzü ve iki yanı
      const p = (r, d, x, k) => { const c = Math.cos(a + k), q = Math.sin(a + k); return [x, c * r - q * d, q * r + c * d]; }, A = p(r0, -g0, xo, 0), B = p(r0, g0, xo, 0), C = p(r1, g1, xk, bur), D = p(r1, -g1, xk, bur), t = v => [s * xd * .98, v[1], v[2]];
      O.duz([A, B, C, D], [s, 0, 0], renk); const yan = [0, -Math.sin(a), Math.cos(a)]; O.duz([B, C, t(C), t(B)], yan, renk); O.duz([A, D, t(D), t(A)], yan.map(v => -v), renk); };
    const N = J.kol || 5;
    for (let i = 0; i < N; i++) { const a = i / N * 2 * PI;
      if (J.tip === 'duz') kol(a, J.g0 || .03, J.g1 || .025, J.burgu ? J.burgu : 0, .03, rj * .94);
      else if (J.tip === 'catal') { kol(a - .06, .02, .013, -PI / N * .5, .035, rj * .94); kol(a + .06, .02, .013, PI / N * .5, .035, rj * .94); }
      else if (tam) { const k = J.delik || .6, q = p => p; O.duz([[-.5, k - .1], [.5, k - .1], [.62, k + .12], [-.62, k + .12]].map(([d, r]) => { const e = a + d * PI / N * .9; return q(don(s * (xd + .004), rj * r, e)); }), [s, 0, 0], ko); }
    }
    const h = 6, rg = J.rg || .05; for (let i = 0; i < h; i++) { const a = i / h * 2 * PI, b = (i + 1) / h * 2 * PI, x = xo + s * .008; O.duz([[x, 0, 0], don(x, rg, a), don(x, rg, b)], [s, 0, 0], J.gr || jr); O.duz([don(x, rg, a), don(x, rg, b), don(s * xd, rg, b), don(s * xd, rg, a)], [0, Math.cos(a), Math.sin(a)], J.gr || jr); }
  }
  return O.bitir(false);
}

/* ---------- Tasarımlar ---------- */
// Uzunluklar metre. en: yarı genişlik, ust: orta çizgi, omuz: yan-üst köşe, alt: etek; hepsi z boyunca eğri.
// kab: [ön, arka, yayılım, sertlik] çamurluk kabarması. burun/kic: { pah, egim (+ üst öne), kavis (üstten yay) }
const ON = 1.32, ARKA = -1.28, KROM = 0xc9ccd1, PLAKA = 0xe9e9e4, AMBER = 0xd9720c;
const lamba = (A, yon, x0, x1, alt, ust, o = {}) => { // koyu yuva ve içindeki ışık
  const c = yon === 'on' ? 'far' : 'stop', g = o.g || .02, yn = Math.sign(x1 - x0);
  if (A.ay) A.pano('ek', o.yuva || 0x0b0c10, yon, x0, x1, alt, ust, { nx: 4, off: .008 });
  const a = x0 + g * yn, b = x1 - g * yn, y = (k, x) => Array.isArray(k) ? ara(k[0], k[1], (x - x0) / (x1 - x0)) : k, l = A.ay && !o.tek ? [[a, ara(a, b, .4)], [ara(a, b, .47), b]] : [[a, b]];
  for (const [u, v] of l) A.pano(c, BEYAZ, yon, u, v, [y(alt, u) + g * .8, y(alt, v) + g * .8], [y(ust, u) - g * .8, y(ust, v) - g * .8], { nx: 2, off: .016 });
};
const plaka = (A, yon, y, w = .24) => { if (A.ay) { A.pano('ek', KOYU, yon, 0, w + .015, y - .065, y + .065, { nx: 1, off: .008 }); A.pano('ek', PLAKA, yon, 0, w, y - .052, y + .052, { nx: 1, off: .016, kenar: 0 }); } };
const izgara = (A, yon, x0, x1, alt, ust, n, renk = GRI, o = {}) => { // koyu ağız, içinde yatay çubuklar
  A.pano('ek', DIP, yon, x0, x1, alt, ust, { nx: 4, p: o.p, off: .009 }); if (!A.ay) return;
  const a = Array.isArray(alt) ? alt : [alt, alt], b = Array.isArray(ust) ? ust : [ust, ust];
  for (let i = 1; i <= n; i++) { const t = i / (n + 1), y = [ara(a[0], b[0], t), ara(a[1], b[1], t)]; A.pano('ek', renk, yon, x0, ara(x0, x1, .95), y.map(v => v - .008), y.map(v => v + .008), { nx: 4, off: .017, kenar: 0 }); }
};
const kol = (A, z, y) => { if (A.ay) A.pano('ek', KOYU, 'yan', z, z + .17, y, y + .028, { nx: 1, off: .016 }); };
const paspas = (A, x0, x1, z) => { for (const s of [1, -1]) A.M.ek.duz([[x0, .1, z], [x1, .1, z], [x1, .33, z], [x0, .33, z]], [0, 0, s], 0xb3261e); }; // tekerlek arkası çamurluk lastiği
const koltuk = (A, x, y, z, renk = 0x26272d) => { if (A.ay) A.kutu('ek', renk, x - .2, x + .2, y, y + .14, z - .1, z + .36, { daral: .02, altsiz: true }); A.kutu('ek', renk, x - .2, x + .2, y + .1, y + .62, z - .24, z - .08, { daral: .03, kay: -.08, altsiz: true }); };
const yayici = (A, w, y0, y1, n) => { // arka alt yayıcı kanatçıkları
  A.pano('ek', DIP, 'arka', 0, w, y0, y1, { nx: 4, off: .01 }); if (A.ay) for (let i = 0; i < n; i++) { const x = w * (i + .5) / n, v = A.vur('arka', x, y1); A.prizma('ek', KOYU, [[v.p[2] + .05, y1 - .01], [v.p[2] - .07, y0 + .02], [v.p[2] - .06, y0 - .06], [v.p[2] + .25, y0 - .06]], x, x + .014); }
};
const serit = (A, h, renk, yon, x0, x1, z0, z1, n) => { // boyuna şerit: x0..x1 arası, z boyunca n parça
  const o = A.ay ? .006 : .014, G = []; if (!A.ay) n = Math.ceil(n / 3); for (let i = 0; i <= n; i++) G.push([x0, x1].map(x => { const v = A.vur(yon, x, ara(z0, z1, i / n)); return { p: v.p.map((k, j) => k + v.n[j] * o), n: v.n }; }));
  for (let i = 0; i < n; i++) A.M[h].dort(G[i][0], G[i + 1][0], G[i + 1][1], G[i][1], renk);
};
function disk(A, h, x, y, z, r) { const n = A.ay ? 12 : 6; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, k = w => ({ p: [x + Math.cos(w) * r, y + Math.sin(w) * r, z], n: birim([Math.cos(w) * .5, Math.sin(w) * .5, 1]) }); A.M[h].uc({ p: [x, y, z + r * .25], n: [0, 0, 1] }, k(a), k(b), BEYAZ); } }

const TASARIM = {
  // Küçük şehir aracı: kısa burun, dik arka
  saka: { zf: 2.04, zr: -1.98, on: ON, arka: ARKA, yari: .34, tg: .22, egzoz: [.5, .27, -2.06],
    en: [[-1.98, .80], [-1.28, .87], [0, .87], [1.32, .86], [2.04, .76]], ust: [[-1.98, .93], [.7, .97], [1.05, .95], [1.6, .87], [2.04, .73]],
    omuz: [[-1.98, .91], [-.6, .91], [.8, .88], [1.5, .82], [2.04, .68]], alt: [[-1.98, .27], [-1.6, .22], [0, .2], [1.6, .2], [2.04, .22]],
    kab: [.045, .05, .26], burun: { pah: .13, egim: -.16, kavis: .24 }, kic: { pah: .09, egim: -.12, kavis: .1 }, kesit: { rB: .1, bel: .55 },
    jant: { tip: 'duz', kol: 7, renk: 0xc3c7cc, g0: .026, g1: .034, cap: .7 },
    kabin: { yb: .86, yr: 1.49, on0: 1.18, on1: .3, ar0: -1.93, ar1: -1.52, wb: .79, wt: .58, rf: .2, rr: .16, sf: .16, sr: .07, bf: .05, br: .05, v0: .13, v1: .84, kav: .05, cs: .84, direk: [[.44, .48]], ac0: .16 },
    parca(A) {
      lamba(A, 'on', .42, .77, [.6, .6], [.70, .76], { p: 5 }); A.pano('ek', DIP, 'on', 0, .4, .625, .665, { nx: 3 });
      izgara(A, 'on', 0, .5, [.3, .33], [.47, .43], 3); if (A.ay) A.yuvar('ek', 0xdfe6ea, 'on', .64, .38, .05, { n: 10, off: .012 });
      plaka(A, 'on', .54); plaka(A, 'arka', .66);
      lamba(A, 'arka', .56, .75, [.66, .64], [.87, .84], { tek: true }); A.pano('ek', KOYU, 'arka', 0, .66, .3, .42, { nx: 4 });
      A.dudak(KOYU, 'on', .74, .17, .05, .015); A.kanat('govde', BEYAZ, .55, 1.43, -1.6, .26, { aci: -.12, kal: .03 });
      A.ayna(.8, 1.0, .72); kol(A, -.42, .8); A.boru(.5, .25, -2.0, .035);
      if (A.ay) { A.pano('ek', KOYU, 'yan', -.75, .8, .3, .34, { nx: 5, off: .012 }); A.pano('ek', AMBER, 'yan', 1.86, 1.93, .52, .56, { nx: 1 }); }
    } },
  // Eski usul kutu sedan: keskin omuz, dört yuvarlak far, krom tampon
  ilgaz: { zf: 2.1, zr: -2.14, on: ON, arka: ARKA, yari: .34, tg: .23, egzoz: [.52, .27, -2.2],
    en: [[-2.14, .83], [-1.28, .86], [0, .865], [1.32, .86], [2.1, .83]], ust: [[-2.14, .92], [-1.2, .95], [.8, .93], [1.4, .905], [2.1, .85]],
    omuz: [[-2.14, .90], [-1.2, .92], [.8, .905], [2.1, .83]], alt: [[-2.14, .3], [-1.6, .24], [0, .2], [1.6, .22], [2.1, .28]],
    kab: [.055, .055, .15, .8], burun: { pah: .04, egim: .1, kavis: .06 }, kic: { pah: .04, egim: .04, kavis: .05 }, kesit: { rB: .03, bel: .68, rS: .045, yat: .035, dip: .07, tac: .012, ex: .8, rE: .1 },
    jant: { tip: 'disk', kol: 8, renk: 0xe8e6df, delik: .72, cap: .66, gr: KROM, rg: .06, koyu: 0x26272b },
    kabin: { yb: .88, yr: 1.42, on0: .84, on1: .34, ar0: -1.42, ar1: -.98, wb: .78, wt: .63, rf: .07, rr: .08, sf: .07, sr: .05, bf: .015, br: .02, bw: .01, c: .1, v0: .1, v1: .86, kav: .02, tac: .025, cs: .9, direk: [[.47, .515]] },
    parca(A) {
      izgara(A, 'on', 0, .74, .56, .76, 4, 0x55585f);
      for (const x of A.ay ? [.62, .43] : [.55]) A.yuvar('far', BEYAZ, 'on', x, .66, A.ay ? .082 : .12, { off: .03, kubbe: .02, kenar: KROM, duz: true, bas: A.ay ? 1 : .7 });
      for (const [y, s] of [['on', 1], ['arka', -1]]) { const z = A.vur(y, .3, .45).p[2], q = s > 0 ? [z - .06, z + .1] : [z - .1, z + .06]; A.kutu('ek', KROM, 0, .82, .4, .5, q[0], q[1], { daral: .015 }); if (A.ay) { A.kutu('ek', KOYU, .3, .36, .37, .53, s > 0 ? z : z - .125, s > 0 ? z + .125 : z); const zy = s > 0 ? [z - .3, z + .085] : [z - .085, z + .3]; A.kutu('ek', KROM, .815, .86, .405, .495, zy[0], zy[1], { daral: .012 }); } }
      lamba(A, 'arka', .46, .78, .6, .77, { g: .018 }); if (A.ay) { A.pano('ek', AMBER, 'arka', .69, .765, .615, .755, { nx: 1, off: .02 }); A.pano('ek', KROM, 'arka', 0, .8, .8, .815, { nx: 3 }); A.pano('ek', AMBER, 'on', .7, .79, .53, .56, { nx: 1 }); }
      plaka(A, 'arka', .66); A.kanat('govde', BEYAZ, .74, .935, -2.04, .24, { aci: -.35, kal: .04 });
      A.ayna(.78, 1.0, .62, { b: [.075, .055, .05] }); kol(A, -.62, .85); A.boru(.52, .27, -2.17, .04, { uz: .3 });
      serit(A, 'ek', KOYU, 'ust', 0, .5, .95, 2.0, 5); if (A.ay) A.pano('ek', KROM, 'yan', -.78, .8, .29, .305, { nx: 4, off: .012, kenar: 0 });
      const z = 1.98; for (const x of A.ay ? [.15, .42] : [.29]) { if (A.ay) { A.yumru('ek', KOYU, x, .95, z - .03, .1, .1, .07, { n: 8, m: 4, us: .8 }); disk(A, 'far', x, .95, z + .032, .082); } else disk(A, 'far', x, .95, z + .04, .12); }
      for (const m of [ON, ARKA]) if (A.ay) paspas(A, .7, .9, m - .465);
    } },
  // Pikap: yüksek omuz, açık kasa, takla demiri
  kackar: { zf: 2.18, zr: -2.28, on: ON, arka: ARKA, yari: .4, tg: .27, egzoz: [.6, .36, -2.33],
    en: [[-2.28, .87], [-1.28, .885], [0, .89], [1.32, .885], [2.18, .84]], ust: [[-2.28, 1.03], [-.4, 1.03], [.9, 1.06], [1.5, 1.03], [2.0, .97], [2.18, .93]],
    omuz: [[-2.28, 1.03], [-.4, 1.03], [.9, 1.0], [2.18, .9]], alt: [[-2.28, .42], [-1.7, .36], [0, .32], [1.7, .34], [2.18, .4]], bosluk: .08,
    kab: [.055, .055, .2, .8], burun: { pah: .08, egim: .02, kavis: .12 }, kic: { pah: .03, egim: 0, kavis: .03 }, kesit: { rB: .06, bel: .62, rS: .07, yat: .04, ex: [[-.5, .9], [.9, .7]], rE: .03, tac: 0 }, etek: .1,
    oyuk: { z0: -2.18, z1: -.62, y: .82, renk: 0x1d1e22, zemin: 0x2a2b30 }, no: [.05, .68],
    jant: { tip: 'duz', kol: 6, renk: 0x2b2d32, g0: .05, g1: .04, cap: .62, derin: .3, gr: 0x8b8f96 },
    kabin: { yb: .98, yr: 1.66, on0: 1.12, on1: .45, ar0: -.55, ar1: -.47, wb: .8, wt: .65, rf: .1, rr: .08, sf: .1, sr: .02, bf: .03, br: .01, bw: .015, c: .12, v0: .1, v1: .86, kav: .03, cs: .93, direk: [[.5, .56]], ac0: .2 },
    parca(A) {
      izgara(A, 'on', 0, .52, .64, .86, 2, 0x6a6e76); A.pano('ek', KOYU, 'on', 0, .78, .4, .57, { nx: 5, off: .03 }); lamba(A, 'on', .56, .82, [.72, .72], [.87, .87], { p: 8 });
      if (A.ay) { A.pano('ek', METAL, 'on', 0, .42, .475, .535, { nx: 3, off: .045 }); A.yuvar('ek', 0xdfe6ea, 'on', .62, .515, .04, { off: .045, n: 10 }); }
      lamba(A, 'arka', .69, .82, .62, .93, { g: .015, tek: true }); A.pano('ek', KOYU, 'arka', 0, .8, .42, .55, { nx: 3, off: .05 }); plaka(A, 'arka', .68); if (A.ay) A.pano('ek', KOYU, 'arka', .0, .12, .86, .9, { nx: 1 });
      A.cita(0x1a1b1f, .075); A.ayna(.82, 1.17, .72, { koyu: true, b: [.1, .09, .06] }); kol(A, -.42, .92);
      A.tup(KOYU, [[.7, .98, -.78], [.6, 1.62, -.72], [0, 1.64, -.72]], .035); if (A.ay) A.tup(KOYU, [[.62, 1.5, -.74], [.72, 1.02, -1.45]], .03);
      if (A.ay) A.kutu('ek', KOYU, 0, .5, 1.665, 1.74, .16, .24); if (A.ay) for (const x of [.09, .25, .41]) A.kutu('far', BEYAZ, x - .06, x + .06, 1.68, 1.727, .235, .248); else A.kutu('far', BEYAZ, 0, .45, 1.68, 1.73, .235, .25);
      A.boru(.6, .36, -2.26, .042); if (A.ay) { A.prizma('ek', KOYU, [[-.78, .3], [.8, .3], [.76, .24], [-.74, .24]], .8, .94); A.pano('ek', 0x33353b, 'ust', .3, .5, 1.4, 1.75, { nx: 1, ny: 2 }); }
    } },
  // Arazi aracı: dik cam, düz yüzeyler, yedek teker
  erciyes: { zf: 2.0, zr: -2.0, on: ON, arka: ARKA, yari: .41, tg: .28, egzoz: [.55, .4, -2.08],
    en: [[-2.0, .87], [-1.28, .885], [1.32, .885], [2.0, .83]], ust: [[-2.0, 1.08], [.6, 1.1], [1.0, 1.1], [1.7, 1.07], [2.0, 1.02]],
    omuz: [[-2.0, 1.06], [.7, 1.06], [2.0, 1.0]], alt: [[-2.0, .46], [-1.7, .4], [0, .36], [1.7, .4], [2.0, .46]], bosluk: .09,
    kab: [.05, .05, .18, .8], burun: { pah: .05, egim: 0, kavis: .06 }, kic: { pah: .06, egim: 0, kavis: .03 }, kesit: { rB: .04, bel: .72, rS: .05, yat: .03, ex: .8, rE: .1, dip: .05 }, etek: .1, no: [.06, .7],
    jant: { tip: 'duz', kol: 5, renk: 0xb9bcc2, g0: .045, g1: .06, cap: .6, derin: .3, gr: KOYU },
    kabin: { yb: 1.03, yr: 1.77, on0: .78, on1: .5, ar0: -1.93, ar1: -1.86, wb: .81, wt: .71, rf: .07, rr: .1, sf: .05, sr: .03, bf: .012, br: .01, bw: .01, c: .09, v0: .1, v1: .84, kav: .02, tac: .025, cs: .95, direk: [[.36, .41], [.68, .75]], ac0: .15 },
    parca(A) {
      izgara(A, 'on', 0, .78, .74, .95, 0); if (A.ay) for (let i = 0; i < 5; i++) A.pano('ek', 0xd5d8dc, 'on', .04 + i * .085, .075 + i * .085, .76, .93, { nx: 1, off: .02 });
      A.yuvar('far', BEYAZ, 'on', .62, .845, .095, { off: .025, kubbe: .025, kenar: KROM, duz: true }); if (A.ay) A.pano('ek', AMBER, 'on', .56, .7, .69, .715, { nx: 1 });
      for (const [y, s] of [['on', 1], ['arka', -1]]) { const z = A.vur(y, .2, .6).p[2]; A.kutu('ek', KOYU, 0, .86, .46, .63, s > 0 ? z - .08 : z - .14, s > 0 ? z + .14 : z + .08, { daral: .02 }); if (A.ay && s > 0) { A.tup(0x2a2c31, [[.38, .6, z + .1], [.33, .9, z + .13], [0, .9, z + .14]], .026); A.kutu('ek', 0xb3261e, .5, .55, .5, .56, z + .12, z + .19); } }
      lamba(A, 'arka', .71, .83, .7, .95, { g: .014, tek: true }); A.cita(0x1a1b1f, .1, { off: .025 }); A.ayna(.8, 1.24, .62, { koyu: true, b: [.09, .1, .05] }); kol(A, -.2, .955); if (A.ay) kol(A, -1.0, .955);
      { const n = A.ay ? 16 : 8, z = A.vur('arka', 0, .95).p[2], l = Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * PI), Math.sin(i / n * 2 * PI)]), y = 1.06, r = .36; // yedek teker
        for (let i = 0; i < n; i++) { const a = l[i], b = l[(i + 1) % n]; if (a[0] < -.01 || b[0] < -.01) continue; const P = (v, q, zz) => [Math.max(0, v[0] * q), y + v[1] * q, zz]; A.M.ek.duz([P(a, r, z + .06), P(b, r, z + .06), P(b, r, z - .17), P(a, r, z - .17)], [a[0] + b[0], a[1] + b[1], 0], 0x17181b); A.M.ek.duz([P(a, r, z - .17), P(b, r, z - .17), P(b, .24, z - .2), P(a, .24, z - .2)], [0, 0, -1], 0x1d1e22); A.M.govde.duz([[0, y, z - .215], P(a, .24, z - .2), P(b, .24, z - .2)], [0, 0, -1], BEYAZ); } }
      if (A.ay) A.kutu('ek', KOYU, .56, .6, 1.79, 1.82, -1.7, .3); if (A.ay) for (const z of [-1.5, -.9, -.3, .25]) A.kutu('ek', KOYU, 0, .58, 1.785, 1.81, z - .02, z + .02);
      if (A.ay) A.prizma('ek', KOYU, [[-.76, .33], [.8, .33], [.78, .27], [-.74, .27]], .8, .95); A.boru(.55, .4, -2.02, .04);
      if (A.ay) A.kutu('ek', KOYU, .28, .42, 1.09, 1.13, 1.2, 1.55, { daral: .02 });
    } },
  // Klasik roadster: dalgalı çamurluk, uzun burun, açık sürücü yeri
  meltem: { zf: 2.12, zr: -1.98, on: ON, arka: ARKA, yari: .34, tg: .21, egzoz: [.42, .24, -2.02],
    en: [[-1.98, .63], [-1.6, .8], [-1.28, .86], [-.4, .83], [.4, .82], [1.32, .86], [1.7, .81], [2.12, .57]], ust: [[-1.98, .66], [-1.5, .8], [-.8, .87], [.2, .9], [.6, .9], [1.4, .84], [1.85, .74], [2.12, .62]],
    omuz: [[-1.98, .62], [-1.6, .79], [-1.2, .88], [-.5, .8], [.2, .77], [1.0, .86], [1.4, .87], [1.8, .79], [2.12, .56]], alt: [[-1.98, .3], [-1.6, .22], [0, .18], [1.6, .2], [2.12, .28]],
    kab: [.075, .08, .3], burun: { pah: .2, egim: -.06, kavis: .22 }, kic: { pah: .2, egim: -.05, kavis: .12 }, kesit: { rB: .16, bel: .5, rS: .17, yat: .1, dip: .1, ex: [[-.8, .72], [.3, .72], [1.2, .5]], rE: .12, tac: .01 }, no: [-.12, .48],
    oyuk: { z0: -.78, z1: .22, y: .4, renk: 0x3a2116, zemin: 0x1d1512 },
    jant: { tip: 'catal', kol: 6, renk: 0xd7dade, cap: .74, gobek: .85, rg: .045, gr: KROM },
    kabin: { acik: true, yb: .84, yr: 1.2, on0: .52, on1: .2, ar0: -.6, ar1: -.6, wb: .62, wt: .56, rf: .16, sf: .1, v0: .5, v1: .94, kav: .0, tac: .01, c: .02, bf: .01 },
    parca(A) {
      A.yuvar('far', BEYAZ, 'on', .585, .68, .1, { off: .004, kubbe: .03, kenar: KROM, derin: .06, duz: true }); izgara(A, 'on', 0, .33, .42, .585, 3, KROM, { p: 2.6 }); if (A.ay) { A.yuvar('ek', AMBER, 'on', .6, .5, .03, { n: 8 }); A.dudak(KROM, 'on', .58, .35, .05, .05, { yk: .5, geri: .1 }); A.dudak(KROM, 'arka', .58, .36, .05, .05, { yk: .5, geri: .1 }); }
      if (A.ay) A.yuvar('stop', BEYAZ, 'arka', .5, .57, .05, { off: .02, kubbe: .025, n: 10, kenar: KROM, derin: .05 }); else A.yuvar('stop', BEYAZ, 'arka', .5, .57, .08); if (A.ay) A.yuvar('ek', AMBER, 'arka', .5, .465, .028, { n: 8 });
      koltuk(A, .33, .42, -.48, 0x8a4a26); if (A.ay) { A.kutu('ek', 0x2b1a12, 0, .6, .72, .86, .1, .22); A.kutu('ek', 0x2b1a12, 0, .05, .4, .56, -.7, .15); }
      A.yumru('govde', BEYAZ, .33, .88, -1.02, .19, .13, .34, { us: .85, n: 8 }); if (A.ay) A.tup(KROM, [[.17, .85, -.76], [.19, 1.08, -.78], [.33, 1.14, -.78], [.47, 1.08, -.78], [.49, .85, -.76]], .018, { n: 4 });
      serit(A, 'ek', 0xf1ece0, 'ust', .06, .2, .56, 1.8, 7); serit(A, 'ek', 0xf1ece0, 'ust', .06, .2, -1.68, -.86, 5);
      A.ayna(.72, .97, .42, { koyu: false, b: [.06, .045, .05] }); if (A.ay) { A.kutu('ek', KROM, .7, .8, .87, .93, .4, .43); A.pano('ek', DIP, 'yan', .62, .84, [.5, .5], [.62, .6], { nx: 1 }); for (const z of [.67, .73, .79]) A.pano('ek', KROM, 'yan', z, z + .015, .5, .61, { nx: 1, off: .018, kenar: 0 }); A.pano('ek', KROM, 'yan', -.72, .78, .25, .268, { nx: 5, off: .012, kenar: 0 }); }
      plaka(A, 'arka', .52, .2); A.boru(.42, .23, -1.98, .032, { uz: .3 }); if (A.ay) A.boru(.33, .23, -1.98, .032, { uz: .3 });
    } },
  // Coupe: alçak burun, tek çizgide akan tavan
  lodos: { zf: 2.16, zr: -2.12, on: ON, arka: ARKA, yari: .35, tg: .25, egzoz: [.55, .29, -2.2],
    en: [[-2.12, .79], [-1.28, .885], [-.2, .865], [.5, .87], [1.32, .88], [2.16, .74]], ust: [[-2.12, .95], [-1.5, .95], [-.6, .9], [.6, .9], [1.1, .86], [1.7, .77], [2.16, .62]],
    omuz: [[-2.12, .92], [-1.3, .93], [-.4, .86], [.6, .84], [1.3, .845], [1.8, .74], [2.16, .57]], alt: [[-2.12, .3], [-1.6, .22], [0, .17], [1.6, .18], [2.16, .19]],
    kab: [.05, .07, .3], burun: { pah: .12, egim: -.12, kavis: .28 }, kic: { pah: .07, egim: .12, kavis: .14 }, kesit: { rB: .06, bel: .56, rS: .1, yat: .08, rE: .2, ex: .6, dip: .08 }, no: [.1, .5],
    jant: { tip: 'duz', kol: 10, renk: 0x8f949b, g0: .014, g1: .02, cap: .76, burgu: .16 },
    kabin: { yb: .83, yr: 1.29, on0: .86, on1: .02, ar0: -1.92, ar1: -.72, wb: .76, wt: .52, rf: .22, rr: .3, sf: .16, sr: .1, bf: .05, br: .07, bw: .02, c: .16, v0: .15, v1: .84, kav: .025, cs: .74, direk: [[.47, .5]], tr: .9 },
    parca(A) {
      lamba(A, 'on', .36, .76, [.5, .56], [.575, .68], { p: 8, g: .014 }); izgara(A, 'on', 0, .5, [.25, .28], [.46, .42], 3, 0x2c2e33, { p: 7 }); if (A.ay) A.pano('ek', DIP, 'on', .57, .72, [.27, .3], [.4, .42], { nx: 2 });
      A.pano('ek', 0x0b0c10, 'arka', 0, .76, .7, .81, { nx: 5, off: .008 }); A.pano('stop', BEYAZ, 'arka', .3, .75, [.735, .72], [.775, .795], { nx: 4, off: .017 }); if (A.ay) A.pano('stop', BEYAZ, 'arka', 0, .3, .748, .762, { nx: 3, off: .017 });
      yayici(A, .56, .3, .42, 3); plaka(A, 'arka', .58); A.dudak(KOYU, 'on', .76, .14, .035, .04); A.kanat('govde', BEYAZ, .7, .95, -2.05, .2, { aci: -.3, kal: .035 });
      A.ayna(.79, .95, .52, { b: [.095, .055, .055] }); kol(A, -.5, .74); A.boru(.6, .3, -2.12, .042); if (A.ay) A.boru(.49, .3, -2.12, .042);
      if (A.ay) { A.pano('ek', DIP, 'yan', .74, .86, [.48, .46], [.64, .66], { nx: 1 }); A.prizma('ek', KOYU, [[-.8, .15], [.82, .15], [.84, .115], [-.84, .115]], .74, .87); A.pano('ek', DIP, 'ust', .22, .42, 1.12, 1.24, { nx: 2 }); }
    } },
  // Ralli aracı: kutu çamurluk, iki katlı kanat, tavan havalığı
  karayel: { zf: 2.1, zr: -1.96, on: ON, arka: ARKA, yari: .355, tg: .27, egzoz: [.08, .3, -2.12],
    en: [[-1.96, .83], [-1.28, .87], [0, .85], [1.32, .87], [2.1, .8]], ust: [[-1.96, .97], [-1, .96], [.6, .97], [1.0, .945], [1.6, .87], [2.1, .74]],
    omuz: [[-1.96, .95], [-.6, .93], [.8, .9], [1.5, .845], [2.1, .7]], alt: [[-1.96, .32], [-1.6, .24], [0, .2], [1.6, .2], [2.1, .21]], bosluk: .075,
    kab: [.12, .125, .24, .75], burun: { pah: .08, egim: -.1, kavis: .22 }, kic: { pah: .07, egim: -.05, kavis: .08 }, kesit: { rB: .05, bel: .58, rS: .08, yat: .05, ex: .64 }, no: [.04, .56],
    jant: { tip: 'catal', kol: 5, renk: 0xd8a634, cap: .72, gr: KOYU },
    kabin: { yb: .89, yr: 1.45, on0: 1.02, on1: .22, ar0: -1.88, ar1: -1.42, wb: .77, wt: .58, rf: .17, rr: .16, sf: .14, sr: .06, bf: .04, br: .04, bw: .015, v0: .14, v1: .84, kav: .04, cs: .78, direk: [[.5, .55]], ac0: .16 },
    parca(A) {
      lamba(A, 'on', .42, .8, [.58, .6], [.69, .74], { p: 9, g: .015 }); izgara(A, 'on', 0, .56, [.27, .3], [.53, .49], 2, 0x2c2e33, { p: 9 }); if (A.ay) { A.pano('ek', DIP, 'on', .62, .77, .3, .46, { nx: 2 }); A.pano('ek', DIP, 'on', 0, .36, .61, .655, { nx: 3 }); }
      if (A.ay) for (const x of [.13, .38]) { A.yumru('ek', KOYU, x, .85, 1.98, .115, .1, .08, { n: 7, m: 3, us: .8 }); disk(A, 'far', x, .85, 2.068, .092); } else disk(A, 'far', .27, .84, 2.05, .13);
      lamba(A, 'arka', .56, .8, [.66, .66], [.86, .84], { p: 8 }); yayici(A, .62, .3, .46, 3); plaka(A, 'arka', .6);
      A.dudak(KOYU, 'on', .88, .13, .035, .1);
      A.kanat('ek', KOYU, .72, 1.6, -1.84, .32, { aci: -.15, levha: .16, ayak: [.4, 1.34, -1.62] }); if (A.ay) A.kanat('govde', BEYAZ, .58, 1.385, -1.56, .26, { aci: -.12, kal: .03 });
      A.prizma('govde', BEYAZ, [[.16, 1.43], [.14, 1.55], [-.05, 1.545], [-.42, 1.45], [-.42, 1.42]], 0, .17); if (A.ay) A.kutu('ek', DIP, 0, .145, 1.455, 1.535, .15, .163);
      A.ayna(.77, 1.03, .62, { b: [.1, .06, .055] }); kol(A, -.55, .82); A.boru(.08, .3, -2.03, .055);
      if (A.ay) { A.pano('ek', DIP, 'ust', .2, .46, 1.28, 1.42, { nx: 1 }); A.prizma('ek', KOYU, [[-.8, .17], [.84, .17], [.86, .13], [-.84, .13]], .72, .93);}
      for (const m of [ON, ARKA]) if (A.ay) paspas(A, .72, .97, m - .49);
    } },
  // Elektrikli prototip: damla gövde, boydan ışık şeridi, kapalı jant
  ebabil: { zf: 2.18, zr: -2.2, on: ON, arka: ARKA, yari: .355, tg: .24, egzoz: [.3, .34, -2.26],
    en: [[-2.2, .7], [-1.28, .885], [0, .88], [1.32, .885], [2.18, .74]], ust: [[-2.2, .9], [-1.4, .92], [.6, .9], [1.3, .85], [1.8, .74], [2.18, .58]],
    omuz: [[-2.2, .86], [-1.3, .9], [0, .85], [1.3, .85], [1.8, .74], [2.18, .53]], alt: [[-2.2, .34], [-1.6, .22], [0, .17], [1.6, .17], [2.18, .2]],
    kab: [.045, .055, .3], burun: { pah: .2, egim: -.08, kavis: .3 }, kic: { pah: .09, egim: .1, kavis: .26 }, kesit: { rB: .24, bel: .42, rS: .16, yat: .1, rE: .24, dip: .1 }, no: [.0, .5],
    jant: { tip: 'disk', kol: 5, renk: 0xb4bac2, koyu: 0x15161a, delik: .62, cap: .8, derin: .8, gr: 0x2a2c31, rg: .07 },
    kabin: { yb: .82, yr: 1.33, on0: 1.45, on1: .2, ar0: -2.05, ar1: -.62, wb: .735, wt: .52, rf: .3, rr: .34, sf: .22, sr: .14, bf: .1, br: .1, bw: .03, c: .2, v0: .17, v1: .8, kav: .04, cs: .82, direk: [], tr: .82, koyu: true },
    parca(A) {
      A.pano('ek', 0x0b0c10, 'on', 0, .77, [.485, .54], [.535, .63], { nx: 6, off: .008 }); A.pano('far', BEYAZ, 'on', .0, .75, [.507, .575], [.523, .6], { nx: 6, nx0: 2, off: .018, kenar: 0 }); if (A.ay) A.pano('far', BEYAZ, 'on', .52, .73, [.545, .555], [.56, .575], { nx: 2, off: .018, kenar: 0 }); else A.pano('far', BEYAZ, 'on', .5, .74, .53, .62);
      A.pano('ek', DIP, 'on', 0, .6, .35, [.41, .39], { nx: 4 }); if (A.ay) A.pano('ek', 0x18d0c0, 'on', 0, .59, [.413, .393], [.422, .402], { nx: 4, off: .014, kenar: 0 });
      A.pano('ek', 0x0b0c10, 'arka', 0, .74, .69, .78, { nx: 6, off: .008 }); A.pano('stop', BEYAZ, 'arka', 0, .73, .715, .755, { nx: 6, nx0: 2, off: .018 }); yayici(A, .58, .33, .48, 4); A.dudak(KOYU, 'on', .78, .13, .03, .03);
      A.kanat('govde', BEYAZ, .66, .955, -2.14, .26, { aci: -.22, kal: .03 });
      if (A.ay) { A.kutu('ek', KOYU, .78, .93, .945, .965, .74, .79); A.yumru('ek', KOYU, .95, .965, .75, .045, .035, .075, { n: 8, m: 4 }); } else A.kutu('ek', KOYU, .8, .97, .94, .985, .72, .8);
      if (A.ay) { A.pano('ek', 0x18d0c0, 'yan', -.72, .76, .235, .247, { nx: 5, off: .012, kenar: 0 }); A.prizma('ek', KOYU, [[-.82, .15], [.84, .15], [.84, .11], [-.86, .11]], .7, .87); A.pano('ek', 0x0e0f13, 'yan', -.5, -.32, .77, .785, { nx: 1 }); }
    } },
  // Hafif pist aracı: açık sürücü yeri, ayrık çamurluk tepeleri, büyük kanat
  kirlangic: { zf: 2.1, zr: -1.98, on: ON, arka: ARKA, yari: .335, tg: .27, egzoz: [.2, .5, -2.08],
    en: [[-1.98, .8], [-1.28, .87], [-.5, .78], [.3, .76], [1.32, .87], [2.1, .76]], ust: [[-1.98, .78], [-1.3, .84], [-.7, .88], [.2, .74], [.6, .7], [1.4, .56], [2.1, .38]],
    omuz: [[-1.98, .82], [-1.28, .87], [-.5, .72], [.3, .68], [.9, .76], [1.32, .815], [1.7, .73], [2.1, .43]], alt: [[-1.98, .3], [-1.6, .2], [0, .13], [1.6, .14], [2.1, .16]],
    kab: [.07, .08, .24], burun: { pah: .08, egim: -.1, kavis: .2 }, kic: { pah: .05, egim: .1, kavis: .06 }, kesit: { rB: .06, bel: .5, rS: .12, yat: .07, ex: [[-.6, .78], [.3, .8], [1.0, .55]], rE: .12, tac: 0, dip: .06 }, etek: .04, no: [.0, .39],
    oyuk: { z0: -.62, z1: .3, y: .26, renk: 0x1a1b1f, zemin: 0x101114 },
    jant: { tip: 'duz', kol: 5, renk: 0xe0541a, g0: .022, g1: .034, cap: .74, burgu: .1, gr: KOYU },
    kabin: { acik: true, yb: .68, yr: .93, on0: .66, on1: .26, ar0: -.6, ar1: -.6, wb: .56, wt: .5, rf: .2, sf: .2, v0: .5, v1: .95, kav: 0, tac: .02, c: .02, bf: .04 },
    parca(A) {
      lamba(A, 'on', .5, .74, [.5, .52], [.58, .64], { p: 8, g: .012 }); A.pano('ek', DIP, 'on', 0, .42, .2, .31, { nx: 4 }); A.dudak(KOYU, 'on', .86, .09, .03, .12);
      lamba(A, 'arka', .52, .78, [.66, .68], [.73, .77], { g: .012 }); A.pano('ek', DIP, 'arka', 0, .48, .56, .74, { nx: 3 }); if (A.ay) for (const y of [.61, .65, .69]) A.pano('ek', GRI, 'arka', 0, .47, y - .006, y + .006, { nx: 3, off: .018, kenar: 0 }); yayici(A, .66, .28, .44, 5);
      A.kanat('ek', KOYU, .86, 1.26, -1.92, .36, { aci: -.2, levha: .2, lh: 'govde', lr: BEYAZ, ayak: [.42, .8, -1.72] });
      koltuk(A, .3, .28, -.36, 0x30323a); A.tup(0x2a2c31, [[.52, .8, -.68], [.44, 1.14, -.72], [0, 1.16, -.72]], .032); if (A.ay) A.tup(0x2a2c31, [[.4, 1.12, -.72], [.46, .84, -1.3]], .026);
      A.prizma('govde', BEYAZ, [[-.72, .84], [-.76, 1.02], [-1.1, .98], [-1.75, .82], [-1.7, .78]], 0, .2); A.kutu('ek', DIP, 0, .16, .88, .99, -.745, -.728);
      A.ayna(.7, .88, .5, { b: [.075, .045, .045] }); if (A.ay) { A.kutu('ek', KOYU, .66, .74, .7, .86, .49, .51); for (const m of [1.2, 1.3, 1.4]) A.pano('ek', DIP, 'ust', .6, .7, m - .025, m + .025, { nx: 1, off: .007, kenar: 0 }); A.kutu('ek', KOYU, .1, .5, .56, .7, .2, .28); A.pano('ek', DIP, 'yan', -.62, -.42, [.42, .34], [.62, .6], { nx: 2 }); }
      serit(A, 'ek', 0xf4f1ea, 'ust', 0, .13, .72, 2.0, 6); A.boru(.2, .5, -2.02, .05); if (A.ay) A.prizma('ek', KOYU, [[-.78, .12], [.82, .12], [.84, .085], [-.82, .085]], .66, .86);
    } },
  // Süper GT: uzun kaput, geniş arka omuz, sabit kanat
  poyraz: { zf: 2.24, zr: -2.16, on: 1.34, arka: -1.3, yari: .36, tg: .3, egzoz: [.56, .4, -2.24],
    en: [[-2.16, .85], [-1.3, .91], [-.4, .85], [.5, .86], [1.34, .9], [2.24, .74]], ust: [[-2.16, .9], [-1.5, .9], [-.6, .84], [.4, .84], [1.0, .79], [1.7, .68], [2.24, .5]],
    omuz: [[-2.16, .89], [-1.3, .945], [-.5, .81], [.4, .775], [1.34, .845], [1.8, .74], [2.24, .47]], alt: [[-2.16, .34], [-1.7, .22], [0, .14], [1.6, .14], [2.24, .16]],
    kab: [.06, .075, .3], burun: { pah: .1, egim: -.16, kavis: .34 }, kic: { pah: .05, egim: .2, kavis: .16 }, kesit: { rB: .05, bel: .5, rS: .12, yat: .09, rE: .18, ex: .6, dip: .07 },
    jant: { tip: 'catal', kol: 5, renk: 0x3b3d43, cap: .8, gr: 0xb3261e, rg: .04 }, no: [.16, .44],
    kabin: { yb: .79, yr: 1.2, on0: .7, on1: -.12, ar0: -1.98, ar1: -.85, wb: .695, wt: .48, rf: .22, rr: .3, sf: .2, sr: .1, bf: .06, br: .06, bw: .02, c: .18, v0: .16, v1: .84, kav: .02, cs: .7, direk: [], tr: .88 },
    parca(A) {
      lamba(A, 'on', .42, .76, [.5, .57], [.545, .69], { p: 9, g: .012 }); izgara(A, 'on', 0, .46, [.2, .24], [.42, .36], 4, 0x2c2e33, { p: 7 }); A.pano('ek', DIP, 'on', .53, .74, [.22, .27], [.38, .43], { nx: 3 });
      A.pano('ek', 0x0b0c10, 'arka', 0, .82, .68, .79, { nx: 5, off: .008 }); A.pano('stop', BEYAZ, 'arka', .34, .81, [.745, .725], [.765, .775], { nx: 4, off: .017 }); if (A.ay) A.pano('stop', BEYAZ, 'arka', .4, .78, .698, .71, { nx: 4, off: .017, kenar: 0 });
      yayici(A, .7, .3, .5, 5); A.dudak(KOYU, 'on', .84, .1, .03, .07); A.kanat('ek', KOYU, .84, 1.22, -2.06, .32, { aci: -.16, levha: .13, ayak: [.44, .86, -1.86] });
      A.ayna(.8, .92, .42, { b: [.1, .05, .06], koyu: true }); for (const x of A.ay ? [.62, .5] : [.56]) A.boru(x, .4, -2.16, .05); if (!A.ay) return;
      A.pano('ek', DIP, 'yan', .76, .9, [.4, .36], [.62, .68], { nx: 1 }); A.pano('ek', DIP, 'yan', -.78, -.5, [.6, .48], [.78, .56], { nx: 3 }); A.prizma('ek', KOYU, [[-.8, .13], [.84, .13], [.88, .09], [-.86, .09]], .7, .93);
      A.pano('ek', DIP, 'ust', .2, .44, 1.2, 1.38, { nx: 3 }); for (const z of [1.25, 1.32]) A.pano('ek', KOYU, 'ust', .2, .44, z - .01, z + .01, { nx: 3, off: .02, kenar: 0 }); for (const z of [1.26, 1.34, 1.42]) A.pano('ek', DIP, 'ust', .66, .78, z - .022, z + .022, { nx: 1 });
      A.pano('ek', KOYU, 'yan', -.52, -.36, .69, .705, { nx: 1 }); plaka(A, 'arka', .59);
    } },
};

/* ---------- Liste ---------- */
const ARACLAR = [
  { id: 'saka', ad: 'Saka', sinif: 'C', aciklama: 'Küçük, çevik ve sadık. Her yolculuk onunla başlar.', fiyat: 0, hiz: 1 / 9, ivme: .22, tutus: .4, nitro: .2, ses: 'kucuk', renkler: [0xd8452a, 0x2f86c4, 0xf2efe6, 0xe8b92e, 0x5fae7a, 0x3a3f49] },
  { id: 'ilgaz', ad: 'Ilgaz', sinif: 'C', aciklama: 'Köşeli gövde, dört yuvarlak far, eski ralli günlerinin ruhu.', fiyat: 3000, hiz: .2, ivme: .32, tutus: .34, nitro: .3, ses: 'klasik', renkler: [0xf2efe6, 0xc8281e, 0x1f5c3a, 0xd98a1e, 0x7fb2d6, 0x6b2430] },
  { id: 'kackar', ad: 'Kaçkar', sinif: 'C', aciklama: 'Yayla yolunun emektarı. Güçlü motor, sağlam kasa.', fiyat: 5500, hiz: .24, ivme: .46, tutus: .38, nitro: .42, ses: 'dizel', renkler: [0x2c5f7c, 0xb8371f, 0xd9d4c5, 0x4a5a3a, 0xd08a2a, 0x20242b] },
  { id: 'erciyes', ad: 'Erciyes', sinif: 'B', aciklama: 'Kar, çamur, taş fark etmez; tuttuğunu bırakmaz.', fiyat: 9000, hiz: .3, ivme: .48, tutus: .66, nitro: .42, ses: 'dizel', renkler: [0x5b6b45, 0xd6cdb4, 0xc4571f, 0x2b4e6b, 0xefece4, 0x26282d] },
  { id: 'meltem', ad: 'Meltem', sinif: 'B', aciklama: 'Üstü açık bir yaz klasiği. Kıyı yollarının zarif dansçısı.', fiyat: 13000, hiz: .4, ivme: .52, tutus: .52, nitro: .5, ses: 'klasik', renkler: [0x1f6a5c, 0xb01f24, 0xefe6cf, 0x8fc1d4, 0x20304f, 0xd9a520] },
  { id: 'lodos', ad: 'Lodos', sinif: 'B', aciklama: 'Alçak burun, akan tavan çizgisi. Düzlükte esmeye bayılır.', fiyat: 18000, hiz: .52, ivme: .55, tutus: .56, nitro: .58, ses: 'v8', renkler: [0xd96a12, 0x1c4fa0, 0xe9e9ea, 0xa81622, 0x2a2d33, 0x4b8f8c] },
  { id: 'karayel', ad: 'Karayel', sinif: 'A', aciklama: 'Geniş çamurluk, dev kanat. Virajları koparmak için doğdu.', fiyat: 26000, hiz: .6, ivme: .78, tutus: .82, nitro: .64, ses: 'yaris', renkler: [0x1c57b5, 0xf0eee8, 0xc9241c, 0x1f8a5b, 0xf0b51f, 0x20242b] },
  { id: 'ebabil', ad: 'Ebabil', sinif: 'A', aciklama: 'Sessiz ve anlık güç. Rüzgâra iz bırakmayan damla gövde.', fiyat: 35000, hiz: .72, ivme: .92, tutus: .66, nitro: .82, ses: 'elektrik', renkler: [0xdfe4e8, 0x2aa7a0, 0x5747a6, 0xd8406a, 0x1f2a3a, 0xc7d94a] },
  { id: 'kirlangic', ad: 'Kırlangıç', sinif: 'S', aciklama: 'Tüy kadar hafif pist aracı. Yola yapışır, virajda uçar.', fiyat: 46000, hiz: .84, ivme: .94, tutus: 1, nitro: .8, ses: 'yaris', renkler: [0xf2c318, 0x1b2a6b, 0xd9281f, 0xeeeeea, 0x2fae5d, 0x24262b] },
  { id: 'poyraz', ad: 'Poyraz', sinif: 'S', aciklama: 'Kuzeyden gelen fırtına. Garajın zirvesi, düzlüğün efendisi.', fiyat: 60000, hiz: 1, ivme: 1, tutus: .92, nitro: 1, ses: 'v8', renkler: [0x9c1220, 0x26436e, 0xc9ced4, 0xe7a01a, 0x17191d, 0x2f7a68] },
];

/* ---------- Dışa verilen ---------- */
const onbellek = {};
function geometri(id, ayrinti) {
  const ay = ayrinti ? 1 : 0, an = id + ay; if (onbellek[an]) return onbellek[an];
  const S = TASARIM[id] || TASARIM[ARACLAR[0].id], M = { govde: new Orgu(), ek: new Orgu(), far: new Orgu(), stop: new Orgu(), cam: new Orgu() };
  govdeKur(S, ay, M); if (S.kabin) kabinKur(S.kabin, ay, M);
  const A = parcaci(S, ay, M); S.parca(A);
  if (!ay && S.oyuk) { const O = S.oyuk, w = A.en((O.z0 + O.z1) / 2); A.pano('ek', KOYU, 'ust', 0, w, [O.z0, O.z0], [O.z1, O.z1], { off: .02 }); } // uzak düzeyde çukur yerine koyu yüzey
  // Numara levhası düzdür: altındaki yüzeyin en dış noktasının 1 cm dışında durur, yüzey çok eğriyse yoktur
  let no = null; const [nz, ny] = S.no || [0, .62], L = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const v = A.vurKesin('yan', nz + i * .0725, ny + j * .05); L.push(v ? v.p[0] : -9); }
  if (Math.max(...L) - Math.min(...L) < .1) no = [Math.max(...L) + .01, ny, nz];
  const o = { on: S.on, arka: S.arka, iz: Math.min(...M.kemer) - S.tg / 2 - .012, yari: S.yari, egzoz: S.egzoz, teker: tekerKur(S, ay), no, kemer: M.kemer };
  for (const k of ['govde', 'ek', 'far', 'stop', 'cam']) o[k] = M[k].bitir();
  return onbellek[an] = o;
}
const bul = id => ARACLAR.find(a => a.id === id) || ARACLAR[0];
function fizik(id, s) {
  const a = bul(id), k = ad => kis(+(s && s[ad]) || 0, 0, 5), m = k('motor');
  return { vmax: 57 + 9 * a.hiz + .8 * m, ivme: .87 + .3 * a.ivme + .026 * m, tutus: .92 + .2 * a.tutus + .016 * k('lastik'), nitro: .82 + .36 * a.nitro + .044 * k('nitro') };
}
return { ARACLAR, geometri, fizik, bul };
})();
if (typeof module !== 'undefined') module.exports = Garaj;
