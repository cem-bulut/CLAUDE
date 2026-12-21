// tools/insan/ag.mjs: SDF'den ağ üretimi.
//   1) Seyrek "surface nets" (Gibson 1998): blok blok, yalnız yüzeye yakın bloklarda köşe değerleri; hücre başına
//      bir köşe, işaret değiştiren her ızgara kenarı için bir dörtgen.
//   2) İzotropik yeniden ağlama (Botsch & Kobbelt 2004): uzun kenarı böl, kısa kenarı çök, kenar çevir (değerlik 6),
//      teğet yumuşatma, SDF yüzeyine izdüşüm. Hedef kenar boyu bölgeye göre değişir (boyut alanı).
//   3) Üçgen → dörtgen (her üçgen 3 dörtgen: kenar ortaları + ağırlık merkezi) — Catmull–Clark'a hazır.

import { grad } from './sdf.mjs';

const now = () => Number(process.hrtime.bigint() / 1000000n);

// ---------------------------------------------------------------------------------------------
export function surfaceNets(f, mn, mx, h, opt = {}) {
  const t0 = now();
  const B = opt.block || 8;
  const nx = Math.ceil((mx[0] - mn[0]) / h), ny = Math.ceil((mx[1] - mn[1]) / h), nz = Math.ceil((mx[2] - mn[2]) / h);
  const bx = Math.ceil(nx / B), by = Math.ceil(ny / B), bz = Math.ceil(nz / B);
  const bkey = (i, j, k) => i + bx * (j + by * k);
  const lip = opt.lipschitz ?? 1.6;              // yaklaşık SDF'ler için güvenlik çarpanı
  const half = 0.5 * Math.sqrt(3) * B * h;
  // kaba eleme: 4×4×4 blokluk süper bloklar
  const S = 4, sx = Math.ceil(bx / S), sy = Math.ceil(by / S), sz = Math.ceil(bz / S);
  const blocks = new Map();
  let evals = 0;
  for (let K = 0; K < sz; K++) for (let J = 0; J < sy; J++) for (let I = 0; I < sx; I++) {
    const cx = mn[0] + (I * S + S / 2) * B * h, cy = mn[1] + (J * S + S / 2) * B * h, cz = mn[2] + (K * S + S / 2) * B * h;
    const d = f(cx, cy, cz); evals++;
    if (Math.abs(d) > lip * half * S + 2 * h) continue;
    for (let k = K * S; k < Math.min(bz, K * S + S); k++) for (let j = J * S; j < Math.min(by, J * S + S); j++) for (let i = I * S; i < Math.min(bx, I * S + S); i++) {
      const ccx = mn[0] + (i + 0.5) * B * h, ccy = mn[1] + (j + 0.5) * B * h, ccz = mn[2] + (k + 0.5) * B * h;
      const dd = f(ccx, ccy, ccz); evals++;
      if (Math.abs(dd) > lip * half + 2 * h) continue;
      blocks.set(bkey(i, j, k), { i, j, k, v: null, vid: null });
    }
  }
  // köşe değerleri (blok başına (B+1)³); eleme hatasıyla eksik kalan komşu bloklar (yüzeyi blok sınırından
  // dışarı taşan) bulunup eklenir, kararlı olana dek tekrarlanır (delik kalmaz)
  const B1 = B + 1;
  const evalBlock = b => {
    const v = new Float32Array(B1 * B1 * B1);
    // yerel alan: bloğa değmeyen parçalar atlanır (opt.local)
    const fl = opt.local ? opt.local([mn[0] + b.i * B * h, mn[1] + b.j * B * h, mn[2] + b.k * B * h], [mn[0] + (b.i + 1) * B * h, mn[1] + (b.j + 1) * B * h, mn[2] + (b.k + 1) * B * h]) : f;
    for (let k = 0; k < B1; k++) for (let j = 0; j < B1; j++) for (let i = 0; i < B1; i++)
      v[i + B1 * (j + B1 * k)] = fl(mn[0] + (b.i * B + i) * h, mn[1] + (b.j * B + j) * h, mn[2] + (b.k * B + k) * h);
    evals += B1 * B1 * B1;
    b.v = v;
  };
  let todo = [...blocks.values()], added = 0;
  while (todo.length) {
    for (const b of todo) evalBlock(b);
    const next = [];
    for (const b of todo) {
      // sınır katmanında işaret değişimi olan yönlerdeki komşular gerekli
      for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj && !dk) continue;
        const ni = b.i + di, nj = b.j + dj, nk = b.k + dk;
        if (ni < 0 || nj < 0 || nk < 0 || ni >= bx || nj >= by || nk >= bz || blocks.has(bkey(ni, nj, nk))) continue;
        // bu yöndeki sınır bölgesinde (1 hücre) işaret değişimi var mı?
        const r = d => d < 0 ? [0, 1] : d > 0 ? [B - 1, B] : [0, B];
        const [i0, i1] = r(di), [j0, j1] = r(dj), [k0, k1] = r(dk);
        let neg = false, pos = false;
        for (let k = k0; k <= k1 && !(neg && pos); k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (b.v[i + B1 * (j + B1 * k)] < 0) neg = true; else pos = true; }
        if (neg && pos) { const nb = { i: ni, j: nj, k: nk, v: null, vid: null }; blocks.set(bkey(ni, nj, nk), nb); next.push(nb); added++; }
      }
    }
    todo = next;
  }
  if (opt.log && added) console.log(`  eleme düzeltmesi: ${added} blok eklendi`);
  // hücre köşeleri
  const P = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const co = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const g = new Float32Array(8);
  for (const b of blocks.values()) {
    const vid = new Int32Array(B * B * B).fill(-1);
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { g[c] = b.v[(i + co[c][0]) + B1 * ((j + co[c][1]) + B1 * (k + co[c][2]))]; if (g[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx_ = 0, sy_ = 0, sz_ = 0, n = 0;
      for (const [a, c] of E) {
        if ((g[a] < 0) === (g[c] < 0)) continue;
        const t = g[a] / (g[a] - g[c]);
        sx_ += co[a][0] + t * (co[c][0] - co[a][0]); sy_ += co[a][1] + t * (co[c][1] - co[a][1]); sz_ += co[a][2] + t * (co[c][2] - co[a][2]); n++;
      }
      vid[i + B * (j + B * k)] = P.length / 3;
      P.push(mn[0] + (b.i * B + i + sx_ / n) * h, mn[1] + (b.j * B + j + sy_ / n) * h, mn[2] + (b.k * B + k + sz_ / n) * h);
    }
    b.vid = vid;
  }
  const cellV = (ci, cj, ck) => {
    if (ci < 0 || cj < 0 || ck < 0) return -1;
    const b = blocks.get(bkey(Math.floor(ci / B), Math.floor(cj / B), Math.floor(ck / B)));
    if (!b) return -1;
    return b.vid[(ci % B) + B * ((cj % B) + B * (ck % B))];
  };
  // dörtgenler: blok içindeki köşelerden çıkan +x, +y, +z kenarları
  const Q = [];
  let holes = 0;
  for (const b of blocks.values()) {
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const v0 = b.v[i + B1 * (j + B1 * k)];
      const gi = b.i * B + i, gj = b.j * B + j, gk = b.k * B + k;
      for (let ax = 0; ax < 3; ax++) {
        const v1 = ax === 0 ? b.v[(i + 1) + B1 * (j + B1 * k)] : ax === 1 ? b.v[i + B1 * ((j + 1) + B1 * k)] : b.v[i + B1 * (j + B1 * (k + 1))];
        if ((v0 < 0) === (v1 < 0)) continue;
        let c;
        if (ax === 0) c = [cellV(gi, gj - 1, gk - 1), cellV(gi, gj, gk - 1), cellV(gi, gj, gk), cellV(gi, gj - 1, gk)];
        else if (ax === 1) c = [cellV(gi - 1, gj, gk - 1), cellV(gi - 1, gj, gk), cellV(gi, gj, gk), cellV(gi, gj, gk - 1)];
        else c = [cellV(gi - 1, gj - 1, gk), cellV(gi, gj - 1, gk), cellV(gi, gj, gk), cellV(gi - 1, gj, gk)];
        if (c.some(x => x < 0)) { holes++; continue; }
        if (v0 < 0) Q.push(c[0], c[1], c[2], c[3]); else Q.push(c[3], c[2], c[1], c[0]);
      }
    }
  }
  if (opt.log) console.log(`  surface nets: ${blocks.size} blok, ${P.length / 3} köşe, ${Q.length / 4} dörtgen, ${evals} değerlendirme, ${holes} delik, ${now() - t0} ms`);
  return { P: Float64Array.from(P), Q: Int32Array.from(Q), holes };
}

/** Dörtgenleri kısa köşegenden üçgenle */
export function quadsToTris(P, Q) {
  const T = new Int32Array(Q.length / 4 * 6);
  const d2 = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  for (let q = 0, o = 0; q < Q.length; q += 4, o += 6) {
    const a = Q[q], b = Q[q + 1], c = Q[q + 2], d = Q[q + 3];
    if (d2(a, c) <= d2(b, d)) T.set([a, b, c, a, c, d], o); else T.set([a, b, d, b, c, d], o);
  }
  return T;
}

// ---------------------------------------------------------------------------------------------
// Yarı kenar ağı. Yüz f'nin yarı kenarları 3f, 3f+1, 3f+2; h: F[h] → F[nx(h)].
export class HMesh {
  constructor(P, T, capV, capF) {
    const nv = P.length / 3, nf = T.length / 3;
    capV = Math.max(capV || 0, nv * 2 + 1024); capF = Math.max(capF || 0, nf * 2 + 2048);
    this.P = new Float64Array(capV * 3); this.P.set(P); this.nv = nv;
    this.F = new Int32Array(capF * 3); this.F.set(T); this.nf = nf;
    this.tw = new Int32Array(capF * 3).fill(-1);
    this.dead = new Uint8Array(capF);
    this.vHe = new Int32Array(capV).fill(-1);
    this.vDead = new Uint8Array(capV);
    this.capV = capV; this.capF = capF;
    this.vData = null;   // isteğe bağlı köşe verisi (ör. bölge etiketi)
    this.rebuildTwins();
  }
  static nx(h) { return h - h % 3 + (h % 3 + 1) % 3; }
  static pv(h) { return h - h % 3 + (h % 3 + 2) % 3; }
  rebuildTwins() {
    const map = new Map(), F = this.F;
    this.tw.fill(-1); this.vHe.fill(-1);
    let nonman = 0;
    for (let f = 0; f < this.nf; f++) {
      if (this.dead[f]) continue;
      for (let k = 0; k < 3; k++) {
        const h = 3 * f + k, a = F[h], b = F[HMesh.nx(h)];
        this.vHe[a] = h;
        const key = a * 4194304 + b;   // a < 2^22
        if (map.has(key)) nonman++;
        map.set(key, h);
      }
    }
    for (const [key, h] of map) {
      const a = Math.floor(key / 4194304), b = key - a * 4194304;
      const t = map.get(b * 4194304 + a);
      if (t !== undefined) this.tw[h] = t;
    }
    let bnd = 0; for (let f = 0; f < this.nf; f++) if (!this.dead[f]) for (let k = 0; k < 3; k++) if (this.tw[3 * f + k] < 0) bnd++;
    this.nonManifold = nonman; this.boundary = bnd;
    return { nonman, bnd };
  }
  grow() {
    const g = (a, n, fill) => { const b = new a.constructor(n); b.set(a); if (fill !== undefined) b.fill(fill, a.length); return b; };
    if (this.nv + 8 > this.capV) { const c = this.capV * 2; this.P = g(this.P, c * 3); this.vHe = g(this.vHe, c, -1); this.vDead = g(this.vDead, c); if (this.vData) this.vData = g(this.vData, c); this.capV = c; }
    if (this.nf + 8 > this.capF) { const c = this.capF * 2; this.F = g(this.F, c * 3); this.tw = g(this.tw, c * 3, -1); this.dead = g(this.dead, c); this.capF = c; }
  }
  /** v'nin bir halkası: komşu köşeler ve yüzler (kapalı ağ varsayımı; sınırda iki yöne yürür) */
  ring(v, outV, outF) {
    outV.length = 0; if (outF) outF.length = 0;
    const h0 = this.vHe[v]; if (h0 < 0) return false;
    let h = h0, guard = 0;
    do {
      outV.push(this.F[HMesh.nx(h)]); if (outF) outF.push((h / 3) | 0);
      const t = this.tw[HMesh.pv(h)]; if (t < 0) { // sınır: ters yöne
        let g = h; for (;;) { const tt = this.tw[g]; if (tt < 0) break; g = HMesh.nx(tt); if (g === h0) break; outV.push(this.F[HMesh.nx(g)]); if (outF) outF.push((g / 3) | 0); if (++guard > 200) return false; }
        return false;
      }
      h = t; if (++guard > 200) return false;
    } while (h !== h0);
    return true;
  }
  fnormal(f, out) {
    const F = this.F, P = this.P, a = F[3 * f] * 3, b = F[3 * f + 1] * 3, c = F[3 * f + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx; return out;
  }
  /** Etkilenen yüz kümesinde ikizleri yeniden bağla. ext: dış yarı kenarlar (anahtar a,b → h) */
  _collectExt(faces) {
    const set = new Set(faces), ext = new Map();
    for (const f of faces) for (let k = 0; k < 3; k++) { const h = 3 * f + k, t = this.tw[h]; if (t >= 0 && !set.has((t / 3) | 0)) ext.set(this.F[t] * 4194304 + this.F[HMesh.nx(t)], t); }
    return ext;
  }
  _relink(faces, ext) {
    const loc = new Map(), F = this.F;
    for (const f of faces) { if (this.dead[f]) continue; for (let k = 0; k < 3; k++) { const h = 3 * f + k; loc.set(F[h] * 4194304 + F[HMesh.nx(h)], h); } }
    for (const f of faces) {
      if (this.dead[f]) continue;
      for (let k = 0; k < 3; k++) {
        const h = 3 * f + k, a = F[h], b = F[HMesh.nx(h)], key = b * 4194304 + a;
        let t = loc.get(key); if (t === undefined) t = ext.get(key);
        if (t === undefined) { this.tw[h] = -1; continue; }
        this.tw[h] = t; this.tw[t] = h;
        this.vHe[a] = h;
      }
    }
  }
  edgeLen(h) { const P = this.P, a = this.F[h] * 3, b = this.F[HMesh.nx(h)] * 3; return Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }

  split(h) {
    this.grow();
    const t = this.tw[h]; if (t < 0) return -1;
    const F = this.F, f0 = (h / 3) | 0, f1 = (t / 3) | 0;
    const a = F[h], b = F[HMesh.nx(h)], c = F[HMesh.pv(h)], d = F[HMesh.pv(t)];
    const faces = [f0, f1], ext = this._collectExt(faces);
    const m = this.nv++, P = this.P;
    for (let k = 0; k < 3; k++) P[m * 3 + k] = 0.5 * (P[a * 3 + k] + P[b * 3 + k]);
    if (this.vData) this.vData[m] = this.vData[a];
    const f2 = this.nf++, f3 = this.nf++;
    this.dead[f2] = this.dead[f3] = 0;
    F.set([a, m, c], 3 * f0); F.set([m, b, c], 3 * f2);
    F.set([b, m, d], 3 * f1); F.set([m, a, d], 3 * f3);
    for (const f of [f0, f1, f2, f3]) for (let k = 0; k < 3; k++) this.tw[3 * f + k] = -1;
    this._relink([f0, f1, f2, f3], ext);
    this.vHe[m] = 3 * f2;
    return m;
  }

  /** a→b kenarını a'ya çök; a yeni konuma (np). Başarı: true */
  collapse(h, np, maxLen2, R1, R2, F1, F2) {
    const t = this.tw[h]; if (t < 0) return false;
    const F = this.F, P = this.P;
    const a = F[h], b = F[HMesh.nx(h)], c = F[HMesh.pv(h)], d = F[HMesh.pv(t)];
    if (c === d) return false;
    if (!this.ring(a, R1, F1) || !this.ring(b, R2, F2)) return false;
    // bağ koşulu
    let common = 0; for (const x of R1) if (R2.includes(x)) { if (x !== c && x !== d) return false; common++; }
    if (common !== 2) return false;
    if (R1.length + R2.length - 4 < 3) return false;
    // c ve d değerliği 3'ün altına inmesin
    const val = v => { const r = []; this.ring(v, r); return r.length; };
    if (val(c) <= 3 || val(d) <= 3) return false;
    const f0 = (h / 3) | 0, f1 = (t / 3) | 0;
    // ters dönme ve uzun kenar denetimi
    const n0 = [0, 0, 0];
    const chk = (faces, mv) => {
      for (const f of faces) {
        if (f === f0 || f === f1) continue;
        this.fnormal(f, n0);
        const i = F[3 * f] === mv ? 0 : F[3 * f + 1] === mv ? 1 : 2;
        const q = [F[3 * f], F[3 * f + 1], F[3 * f + 2]];
        const pp = k => q[k] === mv ? np : [P[q[k] * 3], P[q[k] * 3 + 1], P[q[k] * 3 + 2]];
        const A = pp(0), Bq = pp(1), C = pp(2);
        const ux = Bq[0] - A[0], uy = Bq[1] - A[1], uz = Bq[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
        const n1 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const l0 = Math.hypot(...n0), l1 = Math.hypot(...n1);
        if (l1 < 1e-14 || (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) / (l0 * l1 + 1e-30) < 0.3) return false;
        for (const k of [(i + 1) % 3, (i + 2) % 3]) { const o = pp(k); if ((o[0] - np[0]) ** 2 + (o[1] - np[1]) ** 2 + (o[2] - np[2]) ** 2 > maxLen2) return false; }
      }
      return true;
    };
    if (!chk(F1, a) || !chk(F2, b)) return false;
    const faces = [...new Set([...F1, ...F2])];
    const ext = this._collectExt(faces);
    // ext: silinen yüzlere ait kenarları çıkar (bunlar artık içeride eşleşecek)
    this.dead[f0] = 1; this.dead[f1] = 1;
    for (const f of F2) { if (this.dead[f]) continue; for (let k = 0; k < 3; k++) if (F[3 * f + k] === b) F[3 * f + k] = a; }
    // dış anahtarlarda b → a
    const ext2 = new Map();
    for (const [key, he] of ext) { const u = Math.floor(key / 4194304), v = key - u * 4194304; ext2.set((u === b ? a : u) * 4194304 + (v === b ? a : v), he); }
    for (const f of faces) for (let k = 0; k < 3; k++) if (!this.dead[f]) this.tw[3 * f + k] = -1;
    this._relink(faces, ext2);
    P[a * 3] = np[0]; P[a * 3 + 1] = np[1]; P[a * 3 + 2] = np[2];
    this.vDead[b] = 1; this.vHe[b] = -1;
    // c, d, a'nın çıkış yarı kenarları canlı yüzde olsun
    for (const v of [a, c, d]) { const hh = this.vHe[v]; if (hh < 0 || this.dead[(hh / 3) | 0] || F[hh] !== v) { for (const f of faces) { if (this.dead[f]) continue; for (let k = 0; k < 3; k++) if (F[3 * f + k] === v) this.vHe[v] = 3 * f + k; } } }
    return true;
  }

  flip(h) {
    const t = this.tw[h]; if (t < 0) return false;
    const F = this.F;
    const a = F[h], b = F[HMesh.nx(h)], c = F[HMesh.pv(h)], d = F[HMesh.pv(t)];
    if (c === d) return false;
    const r = []; this.ring(c, r); if (r.includes(d)) return false;
    const f0 = (h / 3) | 0, f1 = (t / 3) | 0;
    // yeni üçgenler katlanmasın
    const P = this.P, nrm = (x, y, z) => { const ux = P[y * 3] - P[x * 3], uy = P[y * 3 + 1] - P[x * 3 + 1], uz = P[y * 3 + 2] - P[x * 3 + 2], vx = P[z * 3] - P[x * 3], vy = P[z * 3 + 1] - P[x * 3 + 1], vz = P[z * 3 + 2] - P[x * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    const o0 = nrm(a, b, c), o1 = nrm(b, a, d), n0 = nrm(a, d, c), n1 = nrm(b, c, d);
    const on = [o0[0] + o1[0], o0[1] + o1[1], o0[2] + o1[2]];
    const ok = n => { const l = Math.hypot(...n), lo = Math.hypot(...on); return l > 1e-14 && (n[0] * on[0] + n[1] * on[1] + n[2] * on[2]) / (l * lo + 1e-30) > 0.5; };
    if (!ok(n0) || !ok(n1)) return false;
    // dihedral: düz bölgede çevir (keskin kıvrımı bozma)
    const l0 = Math.hypot(...o0), l1 = Math.hypot(...o1);
    if ((o0[0] * o1[0] + o0[1] * o1[1] + o0[2] * o1[2]) / (l0 * l1 + 1e-30) < 0.85) return false;
    const faces = [f0, f1], ext = this._collectExt(faces);
    F.set([a, d, c], 3 * f0); F.set([b, c, d], 3 * f1);
    for (const f of faces) for (let k = 0; k < 3; k++) this.tw[3 * f + k] = -1;
    this._relink(faces, ext);
    for (const v of [a, b]) { const hh = this.vHe[v]; if (F[hh] !== v) { for (const f of faces) for (let k = 0; k < 3; k++) if (F[3 * f + k] === v) this.vHe[v] = 3 * f + k; } }
    return true;
  }

  /** Canlı köşe/yüzleri sıkıştır. Dönüş: {P, T, map} */
  compact() {
    const map = new Int32Array(this.nv).fill(-1); let n = 0;
    for (let f = 0; f < this.nf; f++) if (!this.dead[f]) for (let k = 0; k < 3; k++) { const v = this.F[3 * f + k]; if (map[v] < 0) map[v] = n++; }
    const P = new Float64Array(n * 3), D = this.vData ? new this.vData.constructor(n) : null;
    for (let v = 0; v < this.nv; v++) if (map[v] >= 0) { P.set(this.P.subarray(v * 3, v * 3 + 3), map[v] * 3); if (D) D[map[v]] = this.vData[v]; }
    const T = []; for (let f = 0; f < this.nf; f++) if (!this.dead[f]) T.push(map[this.F[3 * f]], map[this.F[3 * f + 1]], map[this.F[3 * f + 2]]);
    return { P, T: Int32Array.from(T), D };
  }
}

/**
 * İzotropik yeniden ağlama. size(x,y,z) → hedef kenar boyu. f: SDF (izdüşüm). iters: geçiş sayısı.
 * opt.projectFrom: izdüşümün başlayacağı geçiş (yoğun ağda pahalı).
 */
export function remesh(P0, T0, f, size, opt = {}) {
  const t0 = now();
  let M = new HMesh(P0, T0);
  if (opt.log) console.log(`  yarı kenar: ${M.nv} köşe, ${M.nf} yüz, manifold dışı ${M.nonManifold}, sınır ${M.boundary}`);
  const iters = opt.iters ?? 8;
  const R1 = [], R2 = [], F1 = [], F2 = [];
  for (let it = 0; it < iters; it++) {
    const P = M.P, F = M.F;
    const L = (a, b) => size(0.5 * (P[a * 3] + P[b * 3]), 0.5 * (P[a * 3 + 1] + P[b * 3 + 1]), 0.5 * (P[a * 3 + 2] + P[b * 3 + 2]));
    // 1) böl
    let ns = 0;
    const nf0 = M.nf;
    for (let fa = 0; fa < nf0; fa++) {
      if (M.dead[fa]) continue;
      for (let k = 0; k < 3; k++) {
        const h = 3 * fa + k, a = M.F[h], b = M.F[HMesh.nx(h)];
        if (a > b && M.tw[h] >= 0) continue;
        if (M.edgeLen(h) > 1.333 * L(a, b)) { if (M.split(h) >= 0) { ns++; break; } }
      }
    }
    // 2) çök (birkaç tur)
    let nc = 0;
    for (let rep = 0; rep < (opt.collapseRounds ?? 3); rep++) {
      let c0 = 0;
      for (let fa = 0; fa < M.nf; fa++) {
        if (M.dead[fa]) continue;
        let best = -1, bl = 1e9;
        for (let k = 0; k < 3; k++) { const h = 3 * fa + k, l = M.edgeLen(h) / L(M.F[h], M.F[HMesh.nx(h)]); if (l < bl) { bl = l; best = h; } }
        if (bl >= 0.8) continue;
        const a = M.F[best], b = M.F[HMesh.nx(best)];
        const np = [0.5 * (M.P[a * 3] + M.P[b * 3]), 0.5 * (M.P[a * 3 + 1] + M.P[b * 3 + 1]), 0.5 * (M.P[a * 3 + 2] + M.P[b * 3 + 2])];
        const lm = size(...np) * 1.333;
        if (M.collapse(best, np, lm * lm, R1, R2, F1, F2)) c0++;
      }
      nc += c0; if (!c0) break;
    }
    // 3) çevir (değerlik)
    let nfl = 0;
    {
      const val = new Int32Array(M.nv);
      for (let fa = 0; fa < M.nf; fa++) if (!M.dead[fa]) for (let k = 0; k < 3; k++) val[M.F[3 * fa + k]]++;
      for (let fa = 0; fa < M.nf; fa++) {
        if (M.dead[fa]) continue;
        for (let k = 0; k < 3; k++) {
          const h = 3 * fa + k, t = M.tw[h]; if (t < 0) continue;
          const a = M.F[h], b = M.F[HMesh.nx(h)]; if (a > b) continue;
          const c = M.F[HMesh.pv(h)], d = M.F[HMesh.pv(t)];
          const dev = (va, vb, vc, vd) => Math.abs(va - 6) + Math.abs(vb - 6) + Math.abs(vc - 6) + Math.abs(vd - 6);
          const before = dev(val[a], val[b], val[c], val[d]), after = dev(val[a] - 1, val[b] - 1, val[c] + 1, val[d] + 1);
          if (after < before && M.flip(h)) { val[a]--; val[b]--; val[c]++; val[d]++; nfl++; break; }
        }
      }
    }
    // 4) teğet yumuşatma + izdüşüm
    const proj = it >= (opt.projectFrom ?? 0);
    const n = M.nv, Pn = new Float64Array(n * 3), cnt = new Float64Array(n), N = new Float64Array(n * 3);
    const fn = [0, 0, 0];
    for (let fa = 0; fa < M.nf; fa++) {
      if (M.dead[fa]) continue;
      M.fnormal(fa, fn);
      const A = Math.hypot(...fn) * 0.5;
      const a = M.F[3 * fa], b = M.F[3 * fa + 1], c = M.F[3 * fa + 2];
      const cx = (M.P[a * 3] + M.P[b * 3] + M.P[c * 3]) / 3, cy = (M.P[a * 3 + 1] + M.P[b * 3 + 1] + M.P[c * 3 + 1]) / 3, cz = (M.P[a * 3 + 2] + M.P[b * 3 + 2] + M.P[c * 3 + 2]) / 3;
      for (const v of [a, b, c]) { Pn[v * 3] += A * cx; Pn[v * 3 + 1] += A * cy; Pn[v * 3 + 2] += A * cz; cnt[v] += A; N[v * 3] += fn[0]; N[v * 3 + 1] += fn[1]; N[v * 3 + 2] += fn[2]; }
    }
    const lam = opt.smooth ?? 0.5;
    for (let v = 0; v < n; v++) {
      if (!cnt[v] || M.vDead[v]) continue;
      const px = M.P[v * 3], py = M.P[v * 3 + 1], pz = M.P[v * 3 + 2];
      let dx = Pn[v * 3] / cnt[v] - px, dy = Pn[v * 3 + 1] / cnt[v] - py, dz = Pn[v * 3 + 2] / cnt[v] - pz;
      const nl = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1, nx = N[v * 3] / nl, ny = N[v * 3 + 1] / nl, nz = N[v * 3 + 2] / nl;
      const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
      let x = px + lam * dx, y = py + lam * dy, z = pz + lam * dz;
      if (proj) for (let s = 0; s < 3; s++) {
        const d = f(x, y, z); if (Math.abs(d) < 2e-6) break;
        const g = grad(f, x, y, z, 2e-5), g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
        if (g2 < 1e-8) break;
        let st = d / g2; const lim = 0.5 * size(x, y, z); const sl = Math.abs(st) * Math.sqrt(g2); if (sl > lim) st *= lim / sl;
        x -= st * g[0]; y -= st * g[1]; z -= st * g[2];
      }
      M.P[v * 3] = x; M.P[v * 3 + 1] = y; M.P[v * 3 + 2] = z;
    }
    let alive = 0; for (let fa = 0; fa < M.nf; fa++) if (!M.dead[fa]) alive++;
    if (opt.log) console.log(`  geçiş ${it + 1}: böl ${ns}, çök ${nc}, çevir ${nfl}, yüz ${alive}${proj ? ' (izdüşüm)' : ''}, ${now() - t0} ms`);
    // yoğunluk çok azaldığında diziler büyük kalmasın
    if (M.nf > alive * 3 && alive > 0) { const c = M.compact(); const D = M.vData; M = new HMesh(c.P, c.T); }
  }
  const c = M.compact();
  const chk = new HMesh(c.P, c.T);
  if (opt.log) console.log(`  son: ${c.P.length / 3} köşe, ${c.T.length / 3} üçgen, manifold dışı ${chk.nonManifold}, sınır ${chk.boundary}`);
  return c;
}

/** Üçgen ağı dörtgenlere böl: her üçgen → 3 dörtgen. Yeni köşeler: önce eski köşeler, sonra kenar ortaları, sonra yüz merkezleri.
 *  Dönüş: {P, Q, rows: yeni köşe → [[eski, ağırlık],…]} (ağırlıklar öznitelik ara değerlemesi için). */
export function trisToQuads(P, T) {
  const nv = P.length / 3, nt = T.length / 3;
  const emap = new Map(), rows = [];
  for (let v = 0; v < nv; v++) rows.push([[v, 1]]);
  const edge = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let e = emap.get(k); if (e === undefined) { e = rows.length; emap.set(k, e); rows.push([[a, 0.5], [b, 0.5]]); } return e; };
  const Q = new Int32Array(nt * 12);
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    const ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
    const m = rows.length; rows.push([[a, 1 / 3], [b, 1 / 3], [c, 1 / 3]]);
    Q.set([a, ab, m, ca, b, bc, m, ab, c, ca, m, bc], t * 12);
  }
  const NP = new Float64Array(rows.length * 3);
  rows.forEach((r, i) => { for (const [v, w] of r) for (let k = 0; k < 3; k++) NP[i * 3 + k] += w * P[v * 3 + k]; });
  return { P: NP, Q, rows, nOrig: nv };
}

/** Köşe normalleri (üçgen ağı) */
export function vertexNormals(P, T) {
  const N = new Float64Array(P.length);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

/**
 * Onarım: manifold dışı kenar/köşelerin çevresindeki yüzleri siler, oluşan delikleri ağırlık merkezli yelpazeyle
 * doldurur. Surface nets ince bölgelerde (dudak, parmak, kulak) iki yüzeyi tek hücrede birleştirebilir.
 * Dönüş: {P, T, removed, filled}
 */
export function repair(P0, T0, opt = {}) {
  let P = Array.from(P0), T = Array.from(T0);
  let removed = 0, filled = 0;
  for (let round = 0; round < 6; round++) {
    const nv = P.length / 3, nt = T.length / 3;
    const ek = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
    const ecount = new Map(), dcount = new Map();
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
      const a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3];
      ecount.set(ek(a, b), (ecount.get(ek(a, b)) || 0) + 1);
      const dk = a * 4194304 + b; dcount.set(dk, (dcount.get(dk) || 0) + 1);
    }
    const bad = new Uint8Array(nv);
    for (const [k, c] of ecount) if (c > 2) { const a = Math.floor(k / 4194304), b = k - a * 4194304; bad[a] = bad[b] = 1; }
    for (const [k, c] of dcount) if (c > 1) { const a = Math.floor(k / 4194304), b = k - a * 4194304; bad[a] = bad[b] = 1; }
    // manifold dışı köşe (papyon): köşe çevresindeki yüz yelpazesi birden çok bileşen
    const vf = Array.from({ length: nv }, () => []);
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vf[T[t * 3 + k]].push(t);
    for (let v = 0; v < nv; v++) {
      const fs = vf[v]; if (fs.length < 2 || bad[v]) continue;
      // yüzleri paylaşılan kenarla birleştir
      const par = fs.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
      const other = fs.map(t => { const o = []; for (let k = 0; k < 3; k++) if (T[t * 3 + k] !== v) o.push(T[t * 3 + k]); return o; });
      for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) if (other[i].some(x => other[j].includes(x))) par[find(i)] = find(j);
      const roots = new Set(fs.map((_, i) => find(i)));
      if (roots.size > 1) bad[v] = 1;
    }
    let nb = 0; for (let v = 0; v < nv; v++) nb += bad[v];
    if (!nb && round > 0) break;
    // kötü köşelere değen yüzleri sil (1 halka)
    const kill = new Uint8Array(nt);
    for (let v = 0; v < nv; v++) if (bad[v]) for (const t of vf[v]) kill[t] = 1;
    const T2 = []; for (let t = 0; t < nt; t++) if (!kill[t]) T2.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); else removed++;
    T = T2;
    // sınır döngüleri: yönlü kenar a→b'nin ikizi yoksa sınır; döngüyü b'den devam ettir
    const dir = new Map(); for (let t = 0; t < T.length / 3; t++) for (let k = 0; k < 3; k++) dir.set(T[t * 3 + k] * 4194304 + T[t * 3 + (k + 1) % 3], 1);
    const nextB = new Map(), multi = new Set();
    for (let t = 0; t < T.length / 3; t++) for (let k = 0; k < 3; k++) {
      const a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3];
      if (!dir.has(b * 4194304 + a)) { if (nextB.has(b)) multi.add(b); nextB.set(b, a); }   // delik yönü: b→a
    }
    const seen = new Set();
    for (const s of nextB.keys()) {
      if (seen.has(s)) continue;
      const loop = []; let v = s, guard = 0;
      while (!seen.has(v) && guard++ < 100000) { seen.add(v); loop.push(v); v = nextB.get(v); if (v === undefined) break; }
      if (v !== s || loop.length < 3 || loop.length > (opt.maxLoop ?? 400)) continue;
      if (loop.some(x => multi.has(x))) continue;
      // ağırlık merkezli yelpaze
      const c = [0, 0, 0]; for (const x of loop) for (let k = 0; k < 3; k++) c[k] += P[x * 3 + k] / loop.length;
      const ci = P.length / 3; P.push(...c);
      for (let i = 0; i < loop.length; i++) T.push(loop[i], loop[(i + 1) % loop.length], ci);
      filled++;
    }
  }
  // kullanılmayan köşeleri at
  const used = new Int32Array(P.length / 3).fill(-1); let n = 0;
  for (const v of T) if (used[v] < 0) used[v] = n++;
  const NP = new Float64Array(n * 3); for (let v = 0; v < used.length; v++) if (used[v] >= 0) NP.set(P.slice(v * 3, v * 3 + 3), used[v] * 3);
  return { P: NP, T: Int32Array.from(T.map(v => used[v])), removed, filled };
}

