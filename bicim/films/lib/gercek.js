// lib/gercek.js: anatomik taban ağdan "ayırt edilemeyecek kadar gerçekçi" insan.
//
// Taban: MakeHuman hm08 ağı, hedefler, iskelet ve ağırlıklar (CC0). Biçim varlığına tools/mh2bicim.mjs ile
// dönüştürülür (films/varlik/*.json). Bu kütüphane üstüne şunları kurar:
//   - İki düzey Catmull–Clark alt bölme (13 bin dörtgen → 214 bin), UV'ler yüz-köşe bazında bölünür.
//   - Doğrusal deri bağlama (LBS) + seyrek şekil anahtarları (MakeHuman ifade birimleri: kırpma, kaş, ağız…).
//     Sıra: şekiller → kemikler → alt bölme → normaller. Hepsi kaba ağda, sonra seyrek matrisle ince ağa.
//   - GPU'da UV uzayına pişirilen yordamsal deri dokuları (renk, normal, pürüzlülük): gözenek, ince çizgi,
//     bölgesel kızarıklık, sakal gölgesi, ben/çil. Konum fonksiyonları dinlenme (rest) konumundan hesaplanır,
//     böylece UV yerleşimine bağlı değildir.
//   - Gözler (göz akı, iris, kornea, gölge kabuğu), kirpik, kaş, saç telleri, giysi.
//
// Kullanım (films/gercek_test.js):
//   const h = await createRealHuman(api, { name: 'Arda', p: [0, 0, 0], rot: 0 });
//   h.shape('mouth-corner-puller', 60, 0.4); h.look(1, 200, [2, 0, 1.6]); h.finish(END);

const DEC = (s, T) => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new T(b.buffer, 0, b.byteLength / T.BYTES_PER_ELEMENT); };

// ---------------------------------------------------------------------------------------------
// Catmull–Clark: tek adım. Girdi dörtgenleri (Uint32Array, 4n), köşe sayısı. Çıktı: yeni dörtgenler ve
// her yeni köşenin eski köşelerin ağırlıklı toplamı olarak satırları (CSR). Açık kenarlarda sınır kuralı.
// ---------------------------------------------------------------------------------------------
export function ccStep(nv, Q, linear = false) {
  const nf = Q.length / 4;
  const ekey = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
  const emap = new Map(); const ev = []; const efaces = [];
  const fe = new Uint32Array(nf * 4);
  for (let f = 0; f < nf; f++) for (let c = 0; c < 4; c++) {
    const a = Q[f * 4 + c], b = Q[f * 4 + (c + 1) % 4], k = ekey(a, b);
    let e = emap.get(k);
    if (e === undefined) { e = ev.length / 2; emap.set(k, e); ev.push(a, b); efaces.push([f]); } else efaces[e].push(f);
    fe[f * 4 + c] = e;
  }
  const ne = ev.length / 2;
  const nv2 = nv + nf + ne;
  const rows = new Array(nv2);
  const add = (m, i, w) => m.set(i, (m.get(i) || 0) + w);
  // yüz noktaları
  for (let f = 0; f < nf; f++) { const m = new Map(); for (let c = 0; c < 4; c++) add(m, Q[f * 4 + c], 0.25); rows[nv + f] = m; }
  // kenar noktaları
  const vEdges = Array.from({ length: nv }, () => []), vFaces = Array.from({ length: nv }, () => []);
  for (let f = 0; f < nf; f++) for (let c = 0; c < 4; c++) vFaces[Q[f * 4 + c]].push(f);
  for (let e = 0; e < ne; e++) {
    const a = ev[e * 2], b = ev[e * 2 + 1]; vEdges[a].push(e); vEdges[b].push(e);
    const m = new Map();
    if (linear || efaces[e].length !== 2) { add(m, a, 0.5); add(m, b, 0.5); }
    else { add(m, a, 0.25); add(m, b, 0.25); for (const f of efaces[e]) for (let c = 0; c < 4; c++) add(m, Q[f * 4 + c], 1 / 16); }
    rows[nv + nf + e] = m;
  }
  // köşe noktaları
  for (let v = 0; v < nv; v++) {
    const m = new Map(), E = vEdges[v], Fs = vFaces[v];
    if (!E.length) { add(m, v, 1); rows[v] = m; continue; }
    const bnd = E.filter(e => efaces[e].length !== 2);
    if (linear) add(m, v, 1);
    else if (bnd.length) {
      if (bnd.length === 2) { add(m, v, 0.75); for (const e of bnd) add(m, ev[e * 2] === v ? ev[e * 2 + 1] : ev[e * 2], 0.125); }
      else add(m, v, 1);
    } else {
      const n = E.length;
      // (Q + 2R + (n-3)S)/n
      for (const f of Fs) for (let c = 0; c < 4; c++) add(m, Q[f * 4 + c], 0.25 / Fs.length / n);
      for (const e of E) { add(m, ev[e * 2], 1 / E.length / n); add(m, ev[e * 2 + 1], 1 / E.length / n); }
      add(m, v, (n - 3) / n);
    }
    rows[v] = m;
  }
  const Q2 = new Uint32Array(nf * 16);
  for (let f = 0; f < nf; f++) for (let c = 0; c < 4; c++) {
    const o = (f * 4 + c) * 4;
    Q2[o] = Q[f * 4 + c]; Q2[o + 1] = nv + nf + fe[f * 4 + c]; Q2[o + 2] = nv + f; Q2[o + 3] = nv + nf + fe[f * 4 + (c + 3) % 4];
  }
  let nnz = 0; for (const m of rows) nnz += m.size;
  const start = new Uint32Array(nv2 + 1), idx = new Uint32Array(nnz), w = new Float32Array(nnz);
  let k = 0;
  for (let i = 0; i < nv2; i++) { start[i] = k; for (const [j, x] of rows[i]) { idx[k] = j; w[k] = x; k++; } }
  start[nv2] = k;
  return { nv: nv2, Q: Q2, start, idx, w };
}
function applyRows(S, src, dst, dim = 3) {
  const { start, idx, w } = S, n = start.length - 1;
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0;
    for (let k = start[i], e = start[i + 1]; k < e; k++) { const j = idx[k] * dim, ww = w[k]; x += ww * src[j]; y += ww * src[j + 1]; if (dim === 3) z += ww * src[j + 2]; }
    dst[i * dim] = x; dst[i * dim + 1] = y; if (dim === 3) dst[i * dim + 2] = z;
  }
}

/** Bir grup (dörtgenler) için alt bölünmüş, UV'li ham ağ kurar. Dönüş: {geo, update(coarsePos)} */
function buildSubdiv(THREE, A, groupName, levels, opt = {}) {
  const G = opt.faces ? null : A.groups[groupName];
  const Fv = opt.faces ? opt.faces.f : DEC(G.f, Uint32Array), Ft = opt.faces ? opt.faces.t : DEC(G.t, Uint32Array);
  // Yerel köşe numaraları
  const vmap = new Map(), vlist = [];
  const Qp = new Uint32Array(Fv.length);
  for (let i = 0; i < Fv.length; i++) { let l = vmap.get(Fv[i]); if (l === undefined) { l = vlist.length; vmap.set(Fv[i], l); vlist.push(Fv[i]); } Qp[i] = l; }
  const tmap = new Map(), tlist = [];
  const Qt = new Uint32Array(Ft.length);
  for (let i = 0; i < Ft.length; i++) { let l = tmap.get(Ft[i]); if (l === undefined) { l = tlist.length; tmap.set(Ft[i], l); tlist.push(Ft[i]); } Qt[i] = l; }
  if (opt.flip) for (let f = 0; f < Qp.length / 4; f++) { for (const Q of [Qp, Qt]) { const t = Q[f * 4 + 1]; Q[f * 4 + 1] = Q[f * 4 + 3]; Q[f * 4 + 3] = t; } }
  const steps = [], tsteps = [];
  let qp = Qp, qt = Qt, np = vlist.length, nt = tlist.length;
  for (let l = 0; l < levels; l++) {
    const s = ccStep(np, qp), t = ccStep(nt, qt, true);
    steps.push(s); tsteps.push(t); qp = s.Q; qt = t.Q; np = s.nv; nt = t.nv;
  }
  // UV'ler
  const uvAll = A._uv;
  let uv = new Float32Array(tlist.length * 2);
  tlist.forEach((t, i) => { uv[i * 2] = uvAll[t * 2]; uv[i * 2 + 1] = uvAll[t * 2 + 1]; });
  for (const t of tsteps) { const u2 = new Float32Array(t.nv * 2); applyRows(t, uv, u2, 2); uv = u2; }
  // Çizim köşeleri: (konum, uv) çiftleri
  const pairs = new Map(); const r2p = [], ruv = [];
  const index = new Uint32Array(qp.length / 4 * 6);
  const corner = new Uint32Array(qp.length);
  for (let i = 0; i < qp.length; i++) {
    const key = qp[i] * 16777216 + qt[i];
    let r = pairs.get(key);
    if (r === undefined) { r = r2p.length; pairs.set(key, r); r2p.push(qp[i]); ruv.push(uv[qt[i] * 2], uv[qt[i] * 2 + 1]); }
    corner[i] = r;
  }
  for (let f = 0; f < qp.length / 4; f++) {
    const c = corner.subarray(f * 4, f * 4 + 4), o = f * 6;
    index[o] = c[0]; index[o + 1] = c[1]; index[o + 2] = c[2]; index[o + 3] = c[0]; index[o + 4] = c[2]; index[o + 5] = c[3];
  }
  const R2P = Uint32Array.from(r2p);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(R2P.length * 3), 3);
  const nrmAttr = new THREE.BufferAttribute(new Float32Array(R2P.length * 3), 3);
  posAttr.setUsage(THREE.DynamicDrawUsage); nrmAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr); geo.setAttribute('normal', nrmAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(ruv), 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const bufs = steps.map(s => new Float32Array(s.nv * 3));
  const local = new Float32Array(vlist.length * 3);
  const fineN = new Float32Array(np * 3);
  const fineQ = qp;
  const out = { geo, vlist, Q0: Qp, R2P, fineQ, nFine: np, steps, fine: bufs[bufs.length - 1] || local, fineN };
  out.update = (coarse) => {
    for (let i = 0; i < vlist.length; i++) { const j = vlist[i] * 3; local[i * 3] = coarse[j]; local[i * 3 + 1] = coarse[j + 1]; local[i * 3 + 2] = coarse[j + 2]; }
    let src = local;
    steps.forEach((s, l) => { applyRows(s, src, bufs[l]); src = bufs[l]; });
    // normaller: dörtgen köşegenlerinin çapraz çarpımı
    const P = src, N = fineN; N.fill(0);
    for (let f = 0; f < fineQ.length; f += 4) {
      const a = fineQ[f] * 3, b = fineQ[f + 1] * 3, c = fineQ[f + 2] * 3, d = fineQ[f + 3] * 3;
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2];
      const vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c, d]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    const pa = posAttr.array, na = nrmAttr.array;
    for (let r = 0; r < R2P.length; r++) {
      const q = R2P[r] * 3;
      pa[r * 3] = P[q]; pa[r * 3 + 1] = P[q + 1]; pa[r * 3 + 2] = P[q + 2];
      const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1;
      na[r * 3] = N[q] / l; na[r * 3 + 1] = N[q + 1] / l; na[r * 3 + 2] = N[q + 2] / l;
    }
    // isteğe bağlı ince ölçek kabartı (kumaş kıvrımı): normal boyunca öteleme, sonra normaller yeniden
    if (out.disp) {
      const Dd = out.disp;
      // Öteleme yönü: yumuşatılmış normal. Ham ince normaller ağdaki küçük dalgaları içerir; 1–2 cm'lik bollukta bunlar
      // büyüyüp "kapitone" kabarcıklara dönüşür (ofset yüzey büyütmesi). Kenar komşuluğunda birkaç Jacobi adımı yeterli.
      if (!out._adj) { const nb = Array.from({ length: np }, () => new Set()); for (let f = 0; f < fineQ.length; f += 4) for (let c = 0; c < 4; c++) { const a = fineQ[f + c], b = fineQ[f + (c + 1) % 4]; nb[a].add(b); nb[b].add(a); }
        const off = new Uint32Array(np + 1); for (let q = 0; q < np; q++) off[q + 1] = off[q] + nb[q].size; const ix = new Uint32Array(off[np]); for (let q = 0; q < np; q++) ix.set([...nb[q]], off[q]); out._adj = { off, ix }; out._tmpN = new Float32Array(np * 3); }
      { const { off, ix } = out._adj, Tn = out._tmpN; for (let q = 0; q < np; q++) { const l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1; N[q * 3] /= l; N[q * 3 + 1] /= l; N[q * 3 + 2] /= l; }
        for (let it = 0; it < (out.dispSmooth ?? 6); it++) { for (let q = 0; q < np; q++) { let x = N[q * 3], y = N[q * 3 + 1], z = N[q * 3 + 2]; for (let e = off[q]; e < off[q + 1]; e++) { const r = ix[e] * 3; x += N[r]; y += N[r + 1]; z += N[r + 2]; } Tn[q * 3] = x; Tn[q * 3 + 1] = y; Tn[q * 3 + 2] = z; }
          for (let q = 0; q < np * 3; q += 3) { const l = Math.hypot(Tn[q], Tn[q + 1], Tn[q + 2]) || 1; N[q] = Tn[q] / l; N[q + 1] = Tn[q + 1] / l; N[q + 2] = Tn[q + 2] / l; } } }
      for (let q = 0; q < np; q++) { const d = Dd[q]; if (!d) continue; const l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1; P[q * 3] += d * N[q * 3] / l; P[q * 3 + 1] += d * N[q * 3 + 1] / l; P[q * 3 + 2] += d * N[q * 3 + 2] / l; }
      N.fill(0);
      for (let f = 0; f < fineQ.length; f += 4) {
        const a = fineQ[f] * 3, b = fineQ[f + 1] * 3, c = fineQ[f + 2] * 3, d = fineQ[f + 3] * 3;
        const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const q of [a, b, c, d]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
      }
      for (let r = 0; r < R2P.length; r++) {
        const q = R2P[r] * 3;
        pa[r * 3] = P[q]; pa[r * 3 + 1] = P[q + 1]; pa[r * 3 + 2] = P[q + 2];
        const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1;
        na[r * 3] = N[q] / l; na[r * 3 + 1] = N[q + 1] / l; na[r * 3 + 2] = N[q + 2] / l;
      }
    }
    out.fine = P;
    posAttr.needsUpdate = true; nrmAttr.needsUpdate = true;
  };
  /** Kaba köşe başına 3 değeri (konum dışı veri) aynı alt bölümle ince çizim köşelerine taşır. */
  out.interp = (coarse, fine = false) => {
    let src = new Float32Array(vlist.length * 3);
    for (let i = 0; i < vlist.length; i++) for (let k = 0; k < 3; k++) src[i * 3 + k] = coarse[vlist[i] * 3 + k];
    steps.forEach(s => { const d = new Float32Array(s.nv * 3); applyRows(s, src, d); src = d; });
    if (fine) return src;                 // ince ağ sırası (sd.fine/disp ile aynı)
    const r = new Float32Array(R2P.length * 3);
    for (let i = 0; i < R2P.length; i++) for (let k = 0; k < 3; k++) r[i * 3 + k] = src[R2P[i] * 3 + k];
    return r;
  };
  return out;
}

// ---------------------------------------------------------------------------------------------
export async function loadAsset(url) {
  const A = await (await fetch(url)).json();
  A._pos = DEC(A.pos, Float32Array); A._uv = DEC(A.uv, Float32Array);
  A._wIdx = DEC(A.wIdx, Uint8Array); A._wVal = DEC(A.wVal, Uint8Array);
  A._shapes = {};
  for (const [k, s] of Object.entries(A.shapes)) A._shapes[k] = { idx: DEC(s.idx, Uint32Array), d: DEC(s.d, Float32Array) };
  // Tek taraflı sürümler (ad@L, ad@R): iki yanlı şekiller yüz orta çizgisinde 1,6 cm'lik yumuşak geçişle
  // ikiye bölünür. Gerçek ifadeler asimetriktir (yarım gülüş, tek kaş, küçümseme).
  const P0 = DEC(A.pos, Float32Array);
  for (const k of Object.keys(A._shapes)) {
    if (/left|right/.test(k)) continue;
    const S = A._shapes[k];
    for (const [suf, sg] of [['L', 1], ['R', -1]]) {
      const d = new Float32Array(S.d.length);
      for (let i = 0; i < S.idx.length; i++) { const y = P0[S.idx[i] * 3 + 1] * sg, t = Math.max(0, Math.min(1, (y + 0.008) / 0.016)), w = t * t * (3 - 2 * t); d[i * 3] = S.d[i * 3] * w; d[i * 3 + 1] = S.d[i * 3 + 1] * w; d[i * 3 + 2] = S.d[i * 3 + 2] * w; }
      A._shapes[`${k}@${suf}`] = { idx: S.idx, d };
    }
  }
  return A;
}

export async function createRealHuman(api, opt = {}) {
  const { THREE } = api;
  const DEG = Math.PI / 180;
  const name = opt.name || 'İnsan';
  const A = opt.asset || await loadAsset(new URL(opt.url || '../varlik/mh_erkek.json', import.meta.url).href);
  const NV = A.nv, REST = A._pos;
  const B = A.bones, NB = B.length;
  const bi = n => B.findIndex(b => b.name === n);

  // Kök ve kemik boşlukları (dinlenmede dünya eksenlerine hizalı; dönüşler bu eksenlerde)
  const root = api.empty({ name: `${name} Kök`, p: opt.p || [0, 0, 0], rot: [0, 0, opt.rot || 0] });
  const bones = [];
  for (let i = 0; i < NB; i++) {
    const b = B[i], par = b.parent >= 0 ? bones[b.parent] : root, ph = b.parent >= 0 ? B[b.parent].head : [0, 0, 0];
    bones.push(api.empty({ name: `${name} ${b.name}`, parent: par, p: b.head.map((x, k) => x - ph[k]) }));
  }
  const byName = Object.fromEntries(B.map((b, i) => [b.name, bones[i]]));

  // Kaba ağ çalışma tamponu
  const coarse = new Float32Array(NV * 3);
  const shaped = new Float32Array(NV * 3);
  const mats = new Float32Array(NB * 16);
  const rootInv = new THREE.Matrix4(), tmp = new THREE.Matrix4();

  // Şekil anahtarları
  const shapeKeys = {};   // ad → [{f, v, ease}]
  const shapeVal = (n, f) => {
    const K = shapeKeys[n]; if (!K || !K.length) return 0;
    if (f <= K[0].f) return K[0].v; if (f >= K[K.length - 1].f) return K[K.length - 1].v;
    for (let i = 0; i < K.length - 1; i++) if (f < K[i + 1].f) { let u = (f - K[i].f) / (K[i + 1].f - K[i].f); u = u * u * (3 - 2 * u); return K[i].v + (K[i + 1].v - K[i].v) * u; }
    return 0;
  };
  const procShapes = [];   // f → {ad: ağırlık} (kırpma, bakış takibi gibi yordamsal katkılar)

  const parts = [];        // her karede güncellenen alt bölünmüş ağlar
  const meshes = {};
  const mk = (group, levels, matOpt, extra = {}) => {
    // Biçim tabanı MakeHuman'dan sık bir kafes taşır: meta.subdivOffset (−1) ile bir düzey az bölünür
    const sd = buildSubdiv(THREE, A, group, Math.max(0, levels + (A.meta?.subdivOffset ?? 0)), extra);
    sd.update(REST);
    const m = api.raw(sd.geo, { name: `${name} ${matOpt.label || group}`, parent: root, ...matOpt });
    api.touch(m);
    parts.push({ sd, m });
    return { sd, m };
  };

  const h = {
    name, opt, A, root, bones: byName, boneList: bones, meshes, parts,
    REST, coarse,
    /** Şekil anahtarı: ad (MakeHuman ifade birimi), kare, değer (0–1). */
    shape(n, f, v) { if (!A._shapes[n]) throw new Error('Şekil yok: ' + n); (shapeKeys[n] ||= []).push({ f, v }); shapeKeys[n].sort((a, b) => a.f - b.f); return h; },
    shapeNames: Object.keys(A._shapes),
    addProc(fn) { procShapes.push(fn); return h; },
    /** Dinlenme konumunda bir kemiğin başı (kök yerelinde) */
    boneHead: n => B[bi(n)].head,
    mk,
    update(f) {
      // 1) şekiller
      shaped.set(REST);
      const W = {};
      for (const n in shapeKeys) W[n] = shapeVal(n, f);
      for (const fn of procShapes) { const o = fn(f); for (const n in o) W[n] = (W[n] || 0) + o[n]; }
      for (const n in W) {
        const w = Math.max(-1, Math.min(1.2, W[n])); if (Math.abs(w) < 1e-4) continue;
        const S = A._shapes[n]; if (!S) continue;
        for (let k = 0; k < S.idx.length; k++) { const j = S.idx[k] * 3; shaped[j] += w * S.d[k * 3]; shaped[j + 1] += w * S.d[k * 3 + 1]; shaped[j + 2] += w * S.d[k * 3 + 2]; }
      }
      h.shapeW = W;
      // 2) kemik matrisleri (kök yerelinde): M = kökInv · kemikDünya · T(-baş)
      root.updateWorldMatrix(true, true);
      rootInv.copy(root.matrixWorld).invert();
      for (let i = 0; i < NB; i++) {
        tmp.multiplyMatrices(rootInv, bones[i].matrixWorld);
        const hd = B[i].head, e = tmp.elements;
        e[12] -= e[0] * hd[0] + e[4] * hd[1] + e[8] * hd[2];
        e[13] -= e[1] * hd[0] + e[5] * hd[1] + e[9] * hd[2];
        e[14] -= e[2] * hd[0] + e[6] * hd[1] + e[10] * hd[2];
        mats.set(e, i * 16);
      }
      // 3) LBS
      const WI = A._wIdx, WV = A._wVal;
      for (let v = 0; v < NV; v++) {
        const x = shaped[v * 3], y = shaped[v * 3 + 1], z = shaped[v * 3 + 2];
        let ox = 0, oy = 0, oz = 0;
        for (let k = 0; k < 4; k++) {
          const w = WV[v * 4 + k]; if (!w) continue;
          const m = WI[v * 4 + k] * 16, ww = w / 255;
          ox += ww * (mats[m] * x + mats[m + 4] * y + mats[m + 8] * z + mats[m + 12]);
          oy += ww * (mats[m + 1] * x + mats[m + 5] * y + mats[m + 9] * z + mats[m + 13]);
          oz += ww * (mats[m + 2] * x + mats[m + 6] * y + mats[m + 10] * z + mats[m + 14]);
        }
        coarse[v * 3] = ox; coarse[v * 3 + 1] = oy; coarse[v * 3 + 2] = oz;
      }
      // 4) alt bölme
      for (const p of parts) { p.sd.update(coarse); api.touch(p.m); }
      for (const fn of h._after) fn(f);
    },
    _after: [],
    /** Köşe v için kemik karışım matrisi (iliştirilmiş teller için): out = Σ w M */
    blendMat(v, out) {
      out.fill(0);
      for (let k = 0; k < 4; k++) { const w = A._wVal[v * 4 + k]; if (!w) continue; const m = A._wIdx[v * 4 + k] * 16; for (let j = 0; j < 16; j++) out[j] += w / 255 * mats[m + j]; }
      return out;
    },
    shaped,
    finish() { api.onFrame(f => h.update(f)); h.update(1); return h; },
  };
  return h;
}

// ---------------------------------------------------------------------------------------------
// Hata ayıklama: dinlenme koordinat ızgarası dokusu (yer işaretlerini ölçmek için)
export async function debugGrid(api, h, part) {
  const { createBaker } = await import('./deri.js');
  const bk = createBaker(api, part.sd.geo, { size: 2048 });
  const t = bk.bake('alb', `vec4 shade(vec3 p, vec3 n, vec3 tu, vec3 tv, vec2 uv){
    vec3 c = vec3(0.75);
    float y1 = abs(fract(p.y / 0.01 + 0.5) - 0.5) * 0.01, z1 = abs(fract(p.z / 0.01 + 0.5) - 0.5) * 0.01, x1 = abs(fract(p.x / 0.01 + 0.5) - 0.5) * 0.01;
    float y5 = abs(fract(p.y / 0.05 + 0.5) - 0.5) * 0.05, z5 = abs(fract(p.z / 0.05 + 0.5) - 0.5) * 0.05;
    if (y1 < 0.0003) c = vec3(0.9, 0.2, 0.2);
    if (z1 < 0.0003) c = vec3(0.2, 0.3, 0.9);
    if (x1 < 0.0002) c = vec3(0.1, 0.6, 0.1);
    if (y5 < 0.0006) c = vec3(0.6, 0.0, 0.0);
    if (z5 < 0.0006) c = vec3(0.0, 0.0, 0.5);
    return vec4(c, 1.0); }`);
  api.setMaps(part.m, { map: t });
  return t;
}

/** Kaba dinlenme ağından yer işaretleri */
export function landmarks(h) {
  const A = h.A, P = h.REST;
  const verts = g => [...new Set(DEC(A.groups[g].f, Uint32Array))];
  const mean = vs => [0, 1, 2].map(k => vs.reduce((s, v) => s + P[v * 3 + k], 0) / vs.length);
  const eyeL = mean(verts('helper-l-eye')), eyeR = mean(verts('helper-r-eye'));
  let nose = null, earL = null;
  const NB = A.meta?.nBody ?? 13380;   // gövde köşe sayısı (yardımcı ağlar sonra gelir)
  for (let v = 0; v < NB; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    if (Math.abs(y) < 0.004 && z > eyeL[2] - 0.07 && z < eyeL[2] && (!nose || x > nose[0])) nose = [x, 0, z];
    if (y > 0 && z > eyeL[2] - 0.05 && z < eyeL[2] + 0.05 && x > eyeL[0] - 0.2 && x < eyeL[0] - 0.03 && (!earL || y > earL[1])) earL = [x, y, z];
  }
  // Ağız: y≈0 profilinde burun ucunun altındaki en derin nokta (dudak arası çizgi)
  const prof = [];
  for (let z = nose[2] - 0.05; z < nose[2] - 0.01; z += 0.0005) {
    let bx = -1; for (let v = 0; v < NB; v++) if (Math.abs(P[v * 3 + 1]) < 0.003 && Math.abs(P[v * 3 + 2] - z) < 0.0012) bx = Math.max(bx, P[v * 3]);
    prof.push([z, bx]);
  }
  const M = A.meta || {};
  return { eyeL, eyeR, eyeRad: M.eyeRad ?? 0.0122, nose, earL, mouthZ: h.opt?.mouthZ ?? M.mouthZ ?? 1.5545, lipUp: M.lipUp ?? 1.5640, lipLo: M.lipLo ?? 1.5430, mouthIn: M.mouthIn ?? 1, mouthIsland: M.mouthIsland ?? 1, eyeRim: M.eyeRim ?? 0.016, prof };   // mouthIn: ağız içi pencere ölçeği; mouthIsland: MakeHuman ağız içi yaması
}

/** Yanak kaldırma (FACS AU6, orbicularis oculi dış halkası) yordamsal şekli: 'cheek-raise', '@L', '@R'.
 *  MakeHuman'da yok. Gerçek (Duchenne) gülüşte gözü daraltan şey kapağın kapanması değil, yanağın
 *  yükselip alt kapağı yukarı itmesidir. Yanak elması yukarı-öne kabarır, alt kapak 1–1,5 mm yükselir. */
export function addCheekShapes(h, opt = {}) {
  const A = h.A, P = h.REST;
  if (A._shapes['cheek-raise']) return;
  const L = h.L || landmarks(h), E = L.eyeL;
  const amp = opt.amp ?? 1.15;
  const build = sg => {
    const idx = [], d = [];
    const ey = sg * Math.abs(E[1]);
    for (let v = 0; v < (A.meta?.nBody ?? 13380); v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (y * sg <= 0 || x < E[0] - 0.035) continue;
      // yanak elması: gözün ≈3 cm altı, biraz dışı; yukarı doğru dar düşüş (kapağa taşmasın)
      const cx = E[0] - 0.002, cy = ey + sg * 0.006, cz = E[2] - 0.030;
      const dzc = z - cz, rz = dzc > 0 ? 0.017 : 0.026;
      const w = Math.exp(-(((x - cx) / 0.024) ** 2) - (((y - cy) / 0.024) ** 2) - ((dzc / rz) ** 2));
      // alt kapak: göz merkezinin 4–16 mm altı, göz genişliğinde
      const lz = z - E[2], ly = (y - ey) / 0.017;
      const wl = (x > E[0] + 0.004) ? Math.exp(-ly * ly) * Math.exp(-(((lz + 0.010) / 0.006) ** 2)) : 0;
      // dış göz köşesi (kaz ayağı bölgesi) hafif içe-yukarı toplanır
      const wc = Math.exp(-(((x - (E[0] - 0.006)) / 0.012) ** 2) - (((y - (ey + sg * 0.020)) / 0.010) ** 2) - (((z - (E[2] - 0.004)) / 0.012) ** 2));
      const dx = (0.0026 * w + 0.0006 * wl) * amp, dy = (sg * 0.0008 * w - sg * 0.0006 * wc) * amp, dz = (0.0045 * w + 0.0013 * wl + 0.0008 * wc) * amp;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 2e-6) continue;
      idx.push(v); d.push(dx, dy, dz);
    }
    return { idx: Uint32Array.from(idx), d: Float32Array.from(d) };
  };
  const Ls = build(1), Rs = build(-1);
  A._shapes['cheek-raise@L'] = Ls; A._shapes['cheek-raise@R'] = Rs;
  A._shapes['cheek-raise'] = { idx: Uint32Array.from([...Ls.idx, ...Rs.idx]), d: Float32Array.from([...Ls.d, ...Rs.d]) };
  h.shapeNames.push('cheek-raise', 'cheek-raise@L', 'cheek-raise@R');
}

/** Deri malzemesi: pişirilmiş dokular + deri gölgelendirici. part = h.mk('body', …) */
export async function applySkin(api, h, part, opt = {}) {
  const { bakeSkin, skinHook } = await import('./deri.js');
  const L = landmarks(h); Object.assign(L, opt.landmarks || {}); L.brow = browP();
  h.L = L;
  const t = bakeSkin(api, part.sd.geo, L, opt);
  // çizim anı mikro kabartı: dinlenme konumu özniteliği + gölgelendirici kancası
  part.sd.geo.setAttribute('rest', part.sd.geo.attributes.position.clone().setUsage(api.THREE.StaticDrawUsage));
  // İfade kırışıklıkları: şekil ağırlıklarından her karede gölgelendirici değişkenlerine
  const V4 = api.THREE.Vector4, wrinkles = { a: { value: new V4() }, b: { value: new V4() } };
  h.wrinkles = wrinkles;
  h._after.push(() => {
    const W = h.shapeW || {}, c = x => Math.min(1.2, Math.max(0, x));
    // g(ad, yan): iki yanlı ağırlık + o yanın tek taraflı sürümü (yan yoksa iki yanın ortalaması)
    const g = (n, sd) => Math.max(0, (W[n] || 0) + (sd ? (W[n + '@' + sd] || 0) : 0.5 * ((W[n + '@L'] || 0) + (W[n + '@R'] || 0))));
    const browUp = Math.max(g('eyebrows-left-up'), g('eyebrows-right-up'), 0.8 * g('eyebrows-left-inner-up'), 0.8 * g('eyebrows-right-inner-up'), 0.5 * g('eyebrows-left-extern-up'), 0.5 * g('eyebrows-right-extern-up'));
    const frown = Math.max(g('eyebrows-left-down'), g('eyebrows-right-down')) + 0.5 * Math.min(g('eyebrows-left-inner-up'), g('eyebrows-right-inner-up'));
    const lr = { L: 'left', R: 'right' };
    const smile = sd => c(0.9 * g(`eye-${lr[sd]}-slit`) + 0.8 * g('cheek-raise', sd) + 0.7 * g('mouth-corner-puller', sd) + 0.5 * g('mouth-upward-retraction', sd));
    const naso = sd => c(1.1 * g('mouth-corner-puller', sd) + 0.5 * g('cheek-raise', sd) + 0.9 * g('mouth-upward-retraction', sd) + 0.6 * g(`nose-${lr[sd]}-elevation`));
    wrinkles.a.value.set(c(browUp * 1.2), c(frown * 1.1 + 0.4 * g('nose-compression')), smile('L'), smile('R'));
    wrinkles.b.value.set(naso('L') + 0.12, naso('R') + 0.12, c(g('nose-compression') + 0.6 * g('nose-left-elevation') + 0.6 * g('nose-right-elevation')), c(g('mouth-compression') * 0.8 + g('mouth-elevation')));
  });
  if (opt.micro !== 0) { part.m.userData.shaderHook = skinHook(t.defs, { ...opt, THREE: api.THREE, wrinkles }); part.m.userData.shaderKey = 'gercek-mikro-' + (opt.micro ?? 1); }
  api.setMaps(part.m, { map: opt.debug === 2 ? t.normalMap : t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, clearcoatNormalMap: t.normalMap, normalScale: opt.normalScale ?? 1, clearcoatNormalScale: opt.normalScale ?? 1 },
    { color: '#ffffff', rough: 1, ior: 1.4, specular: 1, clearcoat: opt.clearcoat ?? 0.08, clearcoatRough: opt.clearcoatRough ?? 0.28,
      // sarma: tek katmanlı geniş kırmızı saçılma mumsu görünür; dar ve az doygun tutulur
      skin: { wrap: opt.wrap ?? 0.32, wrapRGB: opt.wrapRGB || [1, 0.5, 0.36] },
      // ayva tüyü (vellus): sıyırma açılarında yumuşak, ılık parıltı
      sheen: opt.sheen ?? 0.18, sheenColor: opt.sheenColor || '#e8c8b4', sheenRough: opt.sheenRough ?? 0.4 });
  return t;
}

// ---------------------------------------------------------------------------------------------
// Gözler: göz akı + iris (tek küre, iris bölgesi düzleştirilmiş), kornea (saydam kubbe), gölge kabuğu.
// Göz kemiği (eye.L/R) döndürülünce göz bakar. Göz yerelinde ön +X.
function eyeTexture(THREE, opt = {}) {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), D = img.data;
  const thI = opt.thetaI, tp = opt.pupil ?? 0.30;
  const rnd = (i) => { let x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const vn = (a) => { const i = Math.floor(a), f = a - i, u = f * f * (3 - 2 * f); return rnd(i) * (1 - u) + rnd(i + 1) * u; };
  const fib = (phi, k, s) => { let v = 0, a = 1, n = 0; for (let o = 0; o < 4; o++) { v += a * vn(phi * k * (1 << o) / (2 * Math.PI) + s * 13.1 + o * 7.7); n += a; a *= 0.55; } return v / n; };
  const iris = opt.iris || [[0.30, [48, 32, 20]], [0.45, [86, 62, 34]], [0.62, [92, 70, 40]], [0.85, [62, 44, 28]], [1.0, [30, 24, 20]]];
  const lerpC = (t) => { for (let i = 0; i < iris.length - 1; i++) if (t <= iris[i + 1][0]) { const u = (t - iris[i][0]) / (iris[i + 1][0] - iris[i][0]); return iris[i][1].map((x, k) => x + (iris[i + 1][1][k] - x) * Math.max(0, Math.min(1, u))); } return iris[iris.length - 1][1]; };
  // damarlar: rastgele yürüyüşler, periferden limbusa
  const veins = new Float32Array(W * H);
  let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 70; k++) {
    let ph = R() * 2 * Math.PI, th = Math.PI * (0.55 + 0.25 * R()); const w = 0.4 + R();
    for (let s = 0; s < 260; s++) {
      th -= 0.006 * (0.6 + R()); ph += (R() - 0.5) * 0.035;
      if (th < thI * 1.25) break;
      const x = Math.floor((ph / (2 * Math.PI) % 1 + 1) % 1 * W), y = Math.floor(th / Math.PI * H);
      for (let d = -1; d <= 1; d++) { const yy = y + d; if (yy >= 0 && yy < H) veins[yy * W + x] += w * (d ? 0.35 : 0.8) * (th / Math.PI); }
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const th = (j + 0.5) / H * Math.PI, phi = (i + 0.5) / W * 2 * Math.PI;
    let c;
    const t = Math.sin(th) / Math.sin(thI);
    if (th < thI * 1.02) {
      // iris: radyal lifler, yaka halkası, kriptler, limbal halka
      const tt = Math.min(1, t);
      let col = lerpC(tt);
      const f1 = fib(phi, 90, 1), f2 = fib(phi, 240, 2), f3 = fib(phi + tt * 0.8, 40, 3);
      const fibers = 0.75 + 0.5 * (0.55 * f1 + 0.45 * f2);
      col = col.map(x => x * fibers);
      const coll = Math.exp(-Math.pow((tt - 0.47 - 0.04 * (f3 - 0.5)) / 0.04, 2));
      col = col.map((x, k) => x + coll * [40, 30, 12][k]);
      const crypt = Math.max(0, f3 - 0.62) * 3 * (tt > 0.5 && tt < 0.85 ? 1 : 0);
      col = col.map(x => x * (1 - 0.45 * crypt));
      const limb = Math.max(0, Math.min(1, (tt - 0.86) / 0.12));
      col = col.map(x => x * (1 - 0.6 * limb));
      const pup = 1 - Math.max(0, Math.min(1, (tt - tp) / 0.03));
      col = col.map(x => x * (1 - pup) + 4 * pup);
      c = col;
    } else {
      // göz akı: kenara doğru hafif sarı/pembe, limbusa yakın gri gölge, damarlar
      const per = Math.max(0, Math.min(1, (th - thI) / (Math.PI * 0.45)));
      c = [198 - 40 * per, 186 - 48 * per, 176 - 50 * per];
      const lim = Math.exp(-Math.pow((th - thI) / 0.06, 2));
      c = c.map((x, k) => x * (1 - 0.35 * lim) + lim * [60, 50, 45][k] * 0.35);
      const v = Math.min(1, veins[j * W + i]);
      c = [c[0] * (1 - 0.15 * v), c[1] * (1 - 0.55 * v), c[2] * (1 - 0.55 * v)];
      const mott = 0.96 + 0.08 * fib(phi, 30, 9);
      c = c.map(x => x * mott);
    }
    const o = (j * W + i) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const B_PARENT = (h, n) => h.A.bones[h.A.bones[h.A.bones.findIndex(b => b.name === n)].parent].name;
export function addEyes(api, h, opt = {}) {
  const { THREE } = api;
  const R = opt.radius ?? 0.0120, rho = opt.irisRadius ?? 0.0059, rc = 0.0078;
  const thI = Math.asin(rho / R), xI = R * Math.cos(thI);
  const tex = eyeTexture(THREE, { thetaI: thI, pupil: opt.pupil ?? 0.32, iris: opt.iris });
  const out = [];
  for (const s of ['L', 'R']) {
    const bone = h.bones['eye.' + s], c = h.B ? null : null;
    const hc = h.boneHead('eye.' + s);
    // göz yuvası yardımcı küresinin merkezi ve yarıçapı → göz merkezi
    const ecH = s === 'L' ? h.L.eyeL : h.L.eyeR;
    const off = [ecH[0] - hc[0] + (opt.forward ?? 0.0006), ecH[1] - hc[1], ecH[2] - hc[2]];
    const g = new THREE.SphereGeometry(R, 96, 64); g.rotateZ(-Math.PI / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), rp = Math.hypot(y, z);
      if (x > 0 && rp < rho) { const t = rp / rho; P.setX(i, xI + 0.00035 * (1 - t * t)); }
    }
    g.computeVertexNormals();
    const ball = api.raw(g, { name: `${h.name} Göz ${s}`, parent: bone, p: off, color: '#ffffff', rough: 0.32, clearcoat: 0.6, clearcoatRough: 0.06, specular: 0.6, maps: { map: tex } });
    const cg = new THREE.SphereGeometry(rc, 64, 24, 0, Math.PI * 2, 0, Math.asin(Math.min(1, (rho + 0.0012) / rc)));
    cg.rotateZ(-Math.PI / 2); cg.translate(xI - Math.sqrt(rc * rc - rho * rho), 0, 0);
    const cornea = api.raw(cg, { name: `${h.name} Kornea ${s}`, parent: bone, p: off, color: '#ffffff', rough: 0.0, transmission: 1, ior: 1.376, thickness: 0.0, specular: 1, castShadow: false });
    // Gölge kabuğu: kapakların göz küresine düşürdüğü yumuşak gölge (kafaya bağlı, gözle dönmez)
    const sg = new THREE.SphereGeometry(R + 0.00035, 48, 32, 0, Math.PI * 2, 0, 75 * Math.PI / 180); sg.rotateZ(-Math.PI / 2);
    const SP = sg.attributes.position, ca = new Float32Array(SP.count * 4);
    for (let i = 0; i < SP.count; i++) {
      const y = SP.getY(i) * (s === 'L' ? 1 : -1), z = SP.getZ(i);
      const up = 0.72 * sm_(-0.0015, 0.0055, z), lo = 0.35 * sm_(-0.003, -0.0085, z), cor = 0.45 * sm_(0.006, 0.0115, Math.abs(y)) * (y < 0 ? 1.2 : 1);
      ca.set([0.02, 0.008, 0.006, Math.min(0.92, Math.max(up, lo, cor))], i * 4);
    }
    sg.setAttribute('color', new THREE.BufferAttribute(ca, 4));
    const occ = api.raw(sg, { name: `${h.name} Göz gölgesi ${s}`, parent: bone.parent, p: off.map((x, k) => x + hc[k] - h.boneHead(B_PARENT(h, 'eye.' + s))[k]), color: '#ffffff', rough: 1, specular: 0.02, opacity: 0.999, castShadow: false });
    occ.material.vertexColors = true; occ.material.needsUpdate = true;
    out.push({ s, bone, ball, cornea, occ });
  }
  h.eyes = out;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Teller (saç, kaş, kirpik): şerit (ribbon) üçgenleri. Her tel bir kaba köke (köşe) bağlıdır; her karede
// kökün kemik karışım matrisi ve şekil yer değiştirmesiyle taşınır. Şeritler deriye yatık durur
// (genişlik yönü = teğet × kök normali), böylece önden de arkadan da görünür.
const sm_ = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix_ = (a, b, t) => a + (b - a) * t;
const deg_ = r => r * 180 / Math.PI;
// Kaş biçimi (erkek; deri.js BROW_DEF ile aynı). Erkek kaşı supraorbital çıkıntının ÜZERİNDE, düz ve kalın durur;
// kadın kaşı birkaç mm yukarıda, kemerli ve incelen kuyruklu. globalThis.__BROW ile denemede değiştirilebilir.
export const BROW = { y0: 0.0095, len: 0.050, z0: 0.0105, arch: 0.0030, slope: 0.0030, hwH: 0.0058, hwM: 0.0052, hwT: 0.0028 };
const browP = () => ({ ...BROW, ...(globalThis.__BROW || {}) });
export function browShape(y, EZ) {
  const B = browP();
  const t = Math.max(0, Math.min(1, (y - B.y0) / B.len));
  const zc = EZ + B.z0 + B.arch * Math.sin(Math.PI * Math.pow(t, 0.8)) - B.slope * Math.pow(t, 1.5);
  const hw = t < 0.55 ? mix_(B.hwH, B.hwM, t / 0.55) : mix_(B.hwM, B.hwT, Math.pow((t - 0.55) / 0.45, 1.2));
  return { t, zc, hw };
}
export function jsMasks(L) {
  const EZ = L.eyeL[2];
  const scalpLine = (x, y) => {
    const a = deg_(Math.atan2(Math.abs(y), x - 0.035));
    let H = EZ + 0.068 + 0.004 * sm_(10, 38, a);
    H = mix_(H, EZ + 0.042, sm_(40, 62, a));
    H = mix_(H, EZ - 0.014, sm_(58, 80, a));
    H = mix_(H, EZ + 0.030, sm_(84, 94, a));
    H = mix_(H, EZ - 0.030, sm_(100, 118, a));
    H = mix_(H, EZ - 0.080, sm_(112, 170, a));
    return H;
  };
  const ell = (p, c, r, soft) => { const q = Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]); return 1 - sm_(1 - soft, 1 + soft, q); };
  const ear = p => ell(p, [L.earL[0] - 0.016, Math.sign(p[1]) * (L.earL[1] - 0.010), L.earL[2] - 0.002], [0.020, 0.020, 0.033], 0.2);
  // kulak kepçesinin dış yüzü (|y| büyük): yumuşak elips. Dikdörtgen kutu favoride basamak bırakıyordu.
  const earBox = p => sm_(0.064, 0.071, Math.abs(p[1])) * ell([p[0], L.earL[1] * Math.sign(p[1]), p[2]], [L.earL[0] - 0.017, L.earL[1] * Math.sign(p[1]), L.earL[2] + 0.002], [0.024, 1, 0.040], 0.25);
  // saç çizgisi düzensiz ve yumuşak: ≈1 cm boyunca seyrelir (tek tek ince teller), çizgi gürültüyle dalgalanır
  // ense ve kulak arkası: kademeli kısaltma (fade) için geçiş ≈3,5 cm'e genişler
  const backA = p => sm_(105, 150, deg_(Math.atan2(Math.abs(p[1]), p[0] - 0.035)));
  const scalp = p => p[2] < EZ - 0.12 ? 0 : sm_(-0.003, mix_(0.011, 0.036, backA(p)), p[2] - scalpLine(p[0], p[1]) + 0.004 * vnoise3(p[0] * 160, p[1] * 160, p[2] * 160) + 0.002 * vnoise3(p[0] * 600, p[1] * 600, p[2] * 600)) * (1 - ear(p)) * (1 - earBox(p));
  // Kaş biçimi (erkek): baş burun kökü hizasında (|y|≈1,1 cm) geniş ve küt, tepe ≈2/3'te, kuyruk dış göz köşesinin
  // ≈1,4 cm dışında incelerek biter. Kenarlar gürültüyle düzensiz (gerçek kaşın sınırı çizgi değildir).
  const brow = p => {
    const y = Math.abs(p[1]), B = browP(); if (p[0] < 0.08 || y < 0.006 || y > B.y0 + B.len + 0.01) return 0;
    const { t, zc, hw } = browShape(y, EZ);
    const nz = 0.0012 * vnoise3(p[0] * 600, p[1] * 600, p[2] * 600) + 0.0006 * vnoise3(p[0] * 2000, p[1] * 2000, p[2] * 2000);
    const d = p[2] - zc + nz;
    // çekirdek: yoğun; üst kenar seyrek, baş (burun kökü) yumuşak geçişli, kuyruk kısa
    const core = (1 - sm_(hw * 0.5, hw * 1.25, Math.abs(d))) * mix_(0.55, 1, sm_(hw * 0.7, -hw * 0.3, d));
    const ends = sm_(-0.08, 0.20, t) * (1 - sm_(0.84, 1.0, t));
    // başıboş kıllar: sınırın 1,8 hw'ye kadar dışında seyrek tek kıllar (gerçek kaşın sınırı çizgi değildir)
    const tu = (y - B.y0) / B.len;   // kırpılmamış: kuyruğun ötesinde başıboş kıl olmaz
    const stray = 0.06 * (1 - sm_(hw, hw * 1.9, Math.abs(d))) * sm_(-0.15, 0.1, tu) * (1 - sm_(0.88, 1.0, tu));
    return Math.max(core * ends, stray);
  };
  return { scalp, scalpLine, brow, ear, EZ, backA };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// Tutarlı (konuma bağlı) yumuşak gürültü
function vnoise3(x, y, z) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}

/** İnce ağ üzerinde alan ağırlıklı kök örnekleme. accept(p, n) → olasılık (0–1). */
export function sampleRoots(h, part, count, accept, seed = 7) {
  const sd = part.sd, P = sd.fine, Q = sd.fineQ, N = sd.fineN, R = rng(seed);
  const vlist = sd.vlist, REST = h.REST;
  const areas = new Float32Array(Q.length / 4); let tot = 0;
  const cand = [];
  for (let f = 0; f < Q.length / 4; f++) {
    const a = Q[f * 4] * 3, c = Q[f * 4 + 2] * 3, b = Q[f * 4 + 1] * 3, d = Q[f * 4 + 3] * 3;
    const cx = (P[a] + P[c]) / 2, cy = (P[a + 1] + P[c + 1]) / 2, cz = (P[a + 2] + P[c + 2]) / 2;
    if (accept([cx, cy, cz], null) <= 0.001 && accept([P[a], P[a + 1], P[a + 2]], null) <= 0.001) continue;
    const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
    const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    cand.push(f); areas[cand.length - 1] = tot += ar;
  }
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 30 && cand.length) {
    const r = R() * tot; let lo = 0, hi = cand.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    const f = cand[lo], u = R(), v = R();
    const ix = [0, 1, 2, 3].map(k => Q[f * 4 + k] * 3);
    const wts = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const p = [0, 0, 0], n = [0, 0, 0];
    ix.forEach((q, k) => { for (let j = 0; j < 3; j++) { p[j] += wts[k] * P[q + j]; n[j] += wts[k] * N[q + j]; } });
    const nl = Math.hypot(...n) || 1; n[0] /= nl; n[1] /= nl; n[2] /= nl;
    if (R() > accept(p, n)) continue;
    // kök kaba köşe: ana kaba dörtgenin en yakın köşesi
    const f0 = Math.floor(f / Math.pow(4, sd.steps.length));
    let best = -1, bd = 1e9;
    for (let k = 0; k < 4; k++) { const gv = vlist[sd.Q0[f0 * 4 + k]]; const d = Math.hypot(REST[gv * 3] - p[0], REST[gv * 3 + 1] - p[1], REST[gv * 3 + 2] - p[2]); if (d < bd) { bd = d; best = gv; } }
    out.push({ p, n, root: best });
  }
  return out;
}

/** Tel kümesi ağı: strands = [{pts:[[x,y,z]…], w:[…], n:[kök normali], root, col?:[r,g,b]}] */
/**
 * Saç gölgelendirici: teğet tabanlı iki loblu yansıma (Kajiya-Kay; Scheuermann 2004, Marschner 2003 yaklaşımı).
 *  R  lobu: beyazımsı, köke doğru kaydırılmış, dar.   TRT lobu: saç renginde, uca doğru kaydırılmış, geniş, kıvılcımlı.
 *  TT: arkadan ışıkta saçın içinden geçen ışık (kenar parlaması). Yayınık: Kajiya sin(T,L) + hacim içi gölge.
 *  Şerit kenarı ve tel ucu MSAA ile kapsama-alfasıyla (alphaToCoverage) incelir: tel ucu sivri ve yumuşak.
 */
export function hairMaterial(mat, o = {}) {
  const f = x => (+x).toFixed(4);
  mat.alphaToCoverage = true; mat.transparent = false; mat.side = 2;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tang; attribute vec2 huv; varying vec3 vTang; varying vec2 vHairUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTang = mat3(modelViewMatrix) * tang; vHairUv = huv;');
    const fn = `
      varying vec3 vTang; varying vec2 vHairUv;
      float hairHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float strandSpec(vec3 T, vec3 H, float e){ float th = clamp(dot(T, H), -1.0, 1.0); return pow(max(1e-6, sqrt(max(0.0, 1.0 - th * th))), e) * (e + 2.0) / 6.2832; }
      void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
        vec3 T = vTang / max(length(vTang), 1e-5), L = directLight.direction, V = geometryViewDir, N = geometryNormal;
        float TL = dot(T, L), sinTL = sqrt(max(0.0, 1.0 - TL * TL));
        float ndl = dot(N, L);
        float self = mix(${f(o.selfShadow ?? 0.25)}, 1.0, smoothstep(-0.5, 0.7, ndl));
        reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI * mix(sinTL, 1.0, 0.25) * self;
        vec3 H = L + V; H /= max(length(H), 1e-5);
        vec3 T1 = T + ${f(o.shift1 ?? -0.10)} * N, T2 = T + ${f(o.shift2 ?? 0.12)} * N; T1 /= max(length(T1), 1e-5); T2 /= max(length(T2), 1e-5);
        if (dot(H, H) < 1e-8) return;
        float sp = 0.6 + 0.8 * hairHash(floor(vec2(gl_FragCoord.xy) / 3.0));   // TRT kıvılcımı
        vec3 spec = mix(vec3(1.0), sqrt(material.diffuseColor) * 1.6, 0.5) * ${f(o.spec1 ?? 0.0045)} * strandSpec(T1, H, ${f(o.exp1 ?? 90)})
                  + sqrt(material.diffuseColor) * material.diffuseColor * ${f(o.spec2 ?? 0.5)} * strandSpec(T2, H, ${f(o.exp2 ?? 24)}) * sp;
        spec = min(spec, vec3(2.0)); if (any(isnan(spec)) || any(isinf(spec))) spec = vec3(0.0);
        reflectedLight.directSpecular += directLight.color * spec * smoothstep(-0.3, 0.4, ndl) * self;
        float tt = pow(max(1e-6, clamp(dot(-V, L), 0.0, 1.0)), 6.0) * sinTL;
        reflectedLight.directDiffuse += directLight.color * material.diffuseColor * ${f(o.tt ?? 1.2)} * tt;
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Hair`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + fn)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        { float tip = 1.0 - smoothstep(${f(o.tipFade ?? 0.75)}, 1.0, vHairUv.y);
          diffuseColor.a = clamp(tip * 1.3, 0.0, 1.0); }`);
  };
  mat.customProgramCacheKey = () => 'sac' + JSON.stringify(o);
  mat.needsUpdate = true;
}

export function strandMesh(api, h, strands, matOpt) {
  const { THREE } = api;
  let nv = 0, ni = 0;
  for (const s of strands) { nv += s.pts.length * 2; ni += (s.pts.length - 1) * 6; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), tan = new Float32Array(nv * 3);
  const idx = new Uint32Array(ni);
  const sRoot = new Uint32Array(strands.length), sStart = new Uint32Array(strands.length + 1);
  let v = 0, i = 0;
  strands.forEach((s, si) => {
    sRoot[si] = s.root; sStart[si] = v;
    const m = s.pts.length, n = s.n;
    for (let k = 0; k < m; k++) {
      const a = s.pts[Math.max(0, k - 1)], b = s.pts[Math.min(m - 1, k + 1)];
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...t); t = tl > 1e-9 ? t.map(x => x / tl) : (Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
      let sd = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]; const sl = Math.hypot(...sd) || 1; sd = sd.map(x => x / sl);
      const fn = [sd[1] * t[2] - sd[2] * t[1], sd[2] * t[0] - sd[0] * t[2], sd[0] * t[1] - sd[1] * t[0]];
      const w = s.w[k] / 2, p = s.pts[k];
      for (const sg of [-1, 1]) {
        pos.set([p[0] + sg * w * sd[0], p[1] + sg * w * sd[1], p[2] + sg * w * sd[2]], v * 3);
        // normal: şerit yüzü ile kök normali karışımı (yumuşak, tel benzeri ışık)
        const nn = [fn[0] * 0.6 + n[0] * 0.4 + sg * 0.35 * sd[0], fn[1] * 0.6 + n[1] * 0.4 + sg * 0.35 * sd[1], fn[2] * 0.6 + n[2] * 0.4 + sg * 0.35 * sd[2]];
        const nl = Math.hypot(...nn) || 1; nrm.set(nn.map(x => x / nl), v * 3);
        uv.set([(sg + 1) / 2, k / (m - 1)], v * 2);
        col.set(s.occ ? (s.col || [1, 1, 1]).map(c => c * s.occ[k]) : (s.col || [1, 1, 1]), v * 3);
        tan.set(t, v * 3);
        v++;
      }
      if (k < m - 1) { const o = v - 2; idx.set([o, o + 1, o + 3, o, o + 3, o + 2], i); i += 6; }
    }
  });
  sStart[strands.length] = v;
  const geo = new THREE.BufferGeometry();
  const restPos = pos.slice(), restN = nrm.slice(), restT = tan.slice();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (matOpt.vertexColors) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (matOpt.hair) { geo.setAttribute('tang', new THREE.BufferAttribute(tan, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('huv', new THREE.BufferAttribute(uv, 2)); }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const { hair, ...mo } = matOpt;
  const m = api.raw(geo, { parent: h.root, ...mo });
  if (matOpt.vertexColors) m.material.vertexColors = true;
  if (hair) hairMaterial(m.material, hair);
  const M = new Float32Array(16);
  const upd = () => {
    const S = h.shaped, RS = h.REST;
    for (let si = 0; si < strands.length; si++) {
      const r = sRoot[si]; h.blendMat(r, M);
      const dx = S[r * 3] - RS[r * 3], dy = S[r * 3 + 1] - RS[r * 3 + 1], dz = S[r * 3 + 2] - RS[r * 3 + 2];
      for (let q = sStart[si]; q < sStart[si + 1]; q++) {
        const x = restPos[q * 3] + dx, y = restPos[q * 3 + 1] + dy, z = restPos[q * 3 + 2] + dz;
        pos[q * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[q * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[q * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
        const a = restN[q * 3], b = restN[q * 3 + 1], c = restN[q * 3 + 2];
        nrm[q * 3] = M[0] * a + M[4] * b + M[8] * c; nrm[q * 3 + 1] = M[1] * a + M[5] * b + M[9] * c; nrm[q * 3 + 2] = M[2] * a + M[6] * b + M[10] * c;
        if (hair) { const a = restT[q * 3], b = restT[q * 3 + 1], c = restT[q * 3 + 2];
          tan[q * 3] = M[0] * a + M[4] * b + M[8] * c; tan[q * 3 + 1] = M[1] * a + M[5] * b + M[9] * c; tan[q * 3 + 2] = M[2] * a + M[6] * b + M[10] * c; }
      }
    }
    if (hair) geo.attributes.tang.needsUpdate = true;
    api.touch(m);
  };
  h._after.push(upd);
  return m;
}

const srgbLin = c => c.map(x => Math.pow(x / 255, 2.2));
const nrm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const tangentOf = (d, n) => { const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return nrm3([d[0] - k * n[0], d[1] - k * n[1], d[2] - k * n[2]]); };

/** Kaşlar: maskeye göre kök örnekleme. Kıl yönü (dermatoloji ve tıraş tasvirleri): başta dik ve hafif dışa, gövdede
 *  üst kenardakiler yana-aşağı, alt kenardakiler yana-yukarı yatıp ortada birleşir (balıksırtı), kuyrukta aşağı.
 *  Baştaki kıllar deriden kalkık durur, gövdedekiler yatıktır. Rengi saçla aynı aileden, tek tek kıllar ton değiştirir. */
export function addBrows(api, h, part, opt = {}) {
  const Mk = jsMasks(h.L), R = rng(opt.seed ?? 21), EZ = h.L.eyeL[2];
  const base = srgbLin(opt.color || [30, 20, 14]);
  const roots = sampleRoots(h, part, opt.count ?? 6200, p => Mk.brow(p), 11);
  const strands = roots.map(r => {
    const s = Math.sign(r.p[1]), { t, zc, hw } = browShape(Math.abs(r.p[1]), EZ);
    const v = Math.max(-1, Math.min(1, (r.p[2] - zc) / hw));             // −1 alt kenar … +1 üst kenar
    const head = 1 - sm_(0.08, 0.24, t);
    let a = mix_(mix_(32, -8, sm_(0.2, 0.95, t)) - 16 * v, 78 - 10 * t, head);   // ° (0: yana, 90: yukarı)
    a += (R() - 0.5) * (head > 0.5 ? 18 : 14);
    const ar = a * Math.PI / 180;
    const d = tangentOf([0, s * Math.cos(ar), Math.sin(ar)], r.n);
    const L = mix_(mix_(0.0088, 0.0062, t), 0.0060, head) * (0.6 + 0.6 * R()) * (Math.abs((r.p[2] - zc) / hw) > 1.05 ? 0.7 : 1);
    const curl = (R() - 0.35) * 0.3;
    const stand = mix_(0.08, 0.30, head) * (0.6 + 0.8 * R());           // kalkıklık (L'ye oranla)
    const pts = [], w = [];
    const side = nrm3([d[1] * r.n[2] - d[2] * r.n[1], d[2] * r.n[0] - d[0] * r.n[2], d[0] * r.n[1] - d[1] * r.n[0]]);
    for (let k = 0; k <= 6; k++) {
      const u = k / 6, lift = L * stand * Math.sin(Math.PI * 0.5 * Math.min(1, u * 1.6)) * (1 - 0.55 * u * u) + 0.00005;
      pts.push([0, 1, 2].map(j => r.p[j] + d[j] * L * u + side[j] * curl * L * u * u + r.n[j] * lift));
      w.push(0.000105 * (1 - 0.7 * u));
    }
    const tone = 0.7 + 0.6 * R(), light = R() < 0.08 ? 1.9 : 1;
    return { pts, w, n: r.n, root: r.root, col: base.map(x => x * tone * light) };
  });
  return strandMesh(api, h, strands, { name: `${h.name} Kaşlar`, color: '#ffffff', vertexColors: true, rough: 1, specular: 0.02, castShadow: true, hair: { spec1: 0.0015, spec2: 0.10, tipFade: 0.5 } });
}

/** Sakal bölgesi (deri.js beardMask'ın JS eşi): yanak çizgisi favoriden ağız köşesine çapraz iner, boyun çizgisi
 *  gırtlak üstünde; dudak kırmızısı ve burun hariç. Bıyık ve çene yoğun, yanaklar seyrek (bölgeler eşit çıkmaz). */
export function beardMaskJS(L, p) {
  const EZ = L.eyeL[2], Mk = jsMasks(L);
  if (p[2] > EZ + 0.01 || p[2] < EZ - 0.20) return 0;
  const a = deg_(Math.atan2(Math.abs(p[1]), p[0] - 0.035));
  let top = mix_(EZ - 0.016, EZ - 0.058, sm_(70, 25, a)) + 0.004 * vnoise3(p[0] * 180, p[1] * 180, p[2] * 180) + 0.002 * vnoise3(p[0] * 600, p[1] * 600, p[2] * 600);
  let m = 1 - sm_(top - 0.010, top + 0.006, p[2]);
  m *= sm_(95, 80, a) * sm_(EZ - 0.165, EZ - 0.135, p[2]);
  // dudak kırmızısı (yaklaşık elips) ve burun
  const ly = Math.abs(p[1]) / 0.0245, lz = (p[2] - L.mouthZ) / (p[2] > L.mouthZ ? (L.lipUp - L.mouthZ) * 1.15 : (L.mouthZ - L.lipLo) * 1.15);
  if (p[0] > 0.11) m *= sm_(0.85, 1.15, Math.hypot(ly, lz));
  const nq = Math.hypot((p[0] - L.nose[0] + 0.012) / 0.025, p[1] / 0.016, (p[2] - L.nose[2] + 0.004) / 0.009);
  m *= 1 - 0.95 * (1 - sm_(0.7, 1.3, nq));
  const dens = mix_(0.62, 1, sm_(45, 15, a)) * mix_(0.5, 1, sm_(EZ - 0.03, EZ - 0.06, p[2]));
  return Math.max(0, Math.min(1, m * dens)) * (1 - Mk.scalp(p));
}

/** Kirli sakal: kısa (≈1–2 gün, 0,5–1,5 mm/gün) kalın, koyu teller. Yanakta aşağı, çenede aşağı-öne, bıyıkta aşağı-yana,
 *  boyunda yukarı-yana yatar; deriden ≈30–50° kalkık. opt.length (m), opt.count, opt.color. */
export function addStubble(api, h, part, opt = {}) {
  const Lm = h.L, R = rng(opt.seed ?? 33), EZ = Lm.eyeL[2];
  const base = srgbLin(opt.color || [26, 18, 13]);
  const len = opt.length ?? 0.0012;
  const roots = sampleRoots(h, part, opt.count ?? 24000, p => beardMaskJS(Lm, p), 41);
  const strands = roots.map(r => {
    const s = Math.sign(r.p[1]), p = r.p;
    const a = deg_(Math.atan2(Math.abs(p[1]), p[0] - 0.035));
    const neck = sm_(EZ - 0.105, EZ - 0.135, p[2]);                 // çene altı/boyun: kıllar yukarı-yana
    const mous = p[2] > Lm.mouthZ && p[0] > 0.11 ? 1 : 0;            // bıyık: aşağı ve yana
    let dir = [0.25 * sm_(40, 10, a), s * (0.15 + 0.35 * mous), -1];
    dir = [0, 1, 2].map(j => mix_(dir[j], [0.0, s * 0.8, 0.6][j], neck));
    const ar = (R() - 0.5) * 0.9;                                     // tek tek kıl yön sapması
    let d = tangentOf(nrm3([dir[0] + ar * 0.3, dir[1] + ar * 0.5, dir[2] + ar * 0.2]), r.n);
    const Ls = len * (0.55 + 0.75 * R());
    const lift = 0.55 + 0.35 * R();                                   // kalkıklık
    const pts = [], w = [];
    for (let k = 0; k <= 3; k++) {
      const u = k / 3;
      pts.push([0, 1, 2].map(j => p[j] + d[j] * Ls * u * (1 - 0.3 * lift) + r.n[j] * (Ls * lift * u + 0.00004)));
      w.push(0.00009 * (1 - 0.45 * u));
    }
    const tone = 0.75 + 0.5 * R();
    return { pts, w, n: r.n, root: r.root, col: base.map(x => x * tone) };
  });
  return strandMesh(api, h, strands, { name: `${h.name} Sakal`, color: '#ffffff', vertexColors: true, rough: 1, specular: 0.02, castShadow: false, hair: { spec1: 0.0015, spec2: 0.06, tipFade: 0.9 } });
}

/** Kirpikler: MakeHuman kirpik kartlarının (5 × n ızgara) eğrisini izler; kırpmayla kapakla birlikte iner. */

// ---------------------------------------------------------------------------------------------
// Ağız içi: tek tek dişler (kesici, köpek, küçük ve büyük azı), diş eti ve dil.
// MakeHuman'ın yardımcı diş ağları yalnız kutu biçimli yer tutuculardır; burada yalnız kemer konumu ve
// iskelete bağlanma için kullanılır. Her köşe en yakın yardımcı köşeye iliştirilir (kemik + ifade şekli ile
// birlikte hareket eder: 'mouth-open' alt dişleri indirir).
/** Köşe başına kök köşesine bağlı ham ağ (her karede kök karışım matrisi + şekil kayması). */
export function attachedMesh(api, h, geo, roots, matOpt, xform = null) {
  const { THREE } = api;
  const pos = geo.attributes.position.array, rest = pos.slice();
  const nrm = geo.attributes.normal.array, restN = nrm.slice();
  geo.attributes.position.setUsage(THREE.DynamicDrawUsage); geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const m = api.raw(geo, { parent: h.root, ...matOpt });
  const M = new Float32Array(16), uniq = [...new Set(roots)], mats = new Map(uniq.map(r => [r, new Float32Array(16)]));
  h._after.push(() => {
    const S = h.shaped, RS = h.REST, X = xform ? xform() : null;
    for (const r of uniq) h.blendMat(r, mats.get(r));
    for (let q = 0; q < roots.length; q++) {
      const r = roots[q], M = mats.get(r);
      let x, y, z;
      if (X) { const a = rest[q * 3] - X.c[0], b = rest[q * 3 + 1] - X.c[1], c = rest[q * 3 + 2] - X.c[2]; x = X.c[0] + X.r[0] * a + X.r[2] * c; y = X.c[1] + b; z = X.c[2] + X.r[1] * a + X.r[3] * c; }
      else { x = rest[q * 3] + S[r * 3] - RS[r * 3]; y = rest[q * 3 + 1] + S[r * 3 + 1] - RS[r * 3 + 1]; z = rest[q * 3 + 2] + S[r * 3 + 2] - RS[r * 3 + 2]; }
      pos[q * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[q * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[q * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      const a = restN[q * 3], b = restN[q * 3 + 1], c = restN[q * 3 + 2];
      let a2 = a, c2 = c; if (X) { a2 = X.r[0] * a + X.r[2] * c; c2 = X.r[1] * a + X.r[3] * c; }
      nrm[q * 3] = M[0] * a2 + M[4] * b + M[8] * c2; nrm[q * 3 + 1] = M[1] * a2 + M[5] * b + M[9] * c2; nrm[q * 3 + 2] = M[2] * a2 + M[6] * b + M[10] * c2;
    }
    api.touch(m);
  });
  return m;
}

export function addMouth(api, h, opt = {}) {
  const { THREE } = api, P = h.REST, A = h.A;
  const grpV = g => [...new Set(DEC(A.groups[g].f, Uint32Array))];
  const UP = grpV('helper-upper-teeth'), LO = grpV('helper-lower-teeth');
  const nearest = (list, p) => { let b = list[0], bd = 1e9; for (const v of list) { const d = (P[v * 3] - p[0]) ** 2 + (P[v * 3 + 1] - p[1]) ** 2 + (P[v * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; b = v; } } return b; };
  const ext = list => { const mn = [9, 9, 9], mx = [-9, -9, -9]; for (const v of list) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[v * 3 + k]); mx[k] = Math.max(mx[k], P[v * 3 + k]); } return [mn, mx]; };
  const [umn, umx] = ext(UP), [lmn, lmx] = ext(LO);
  const R = rng(opt.seed ?? 5);
  // kemer: a ∈ [-1, 1]; ön kesici yüzeyi xF, azı x ≈ xF − D, yarı genişlik W (diş merkezleri)
  const arch = (xF, D, W) => {
    const pt = a => [xF - D * Math.pow(Math.abs(a), 2.6), a * W, 0];   // gerçek kemer U biçimli: köpek dişleri kesicilerin ≈1 cm gerisinde
    const N = 400, L = [0]; let prev = pt(-1);
    for (let i = 1; i <= N; i++) { const p = pt(-1 + 2 * i / N); L.push(L[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1])); prev = p; }
    // yay uzunluğu (merkezden) → a
    const at = s => { const half = L[N] / 2, tgt = half + s; let i = 1; while (i < N && L[i] < tgt) i++; return -1 + 2 * i / N; };
    return { pt, at, half: L[N] / 2 };
  };
  // dişler: [ad, en (meziodistal), kalınlık (labiyo-lingual), kron boyu, uç biçimi]
  const upperT = [['k1', 8.6, 7.0, 10.5, 'kesici'], ['k2', 6.6, 6.0, 9.0, 'kesici'], ['kö', 7.6, 8.0, 10.0, 'köpek'], ['ka1', 7.0, 9.0, 8.2, 'azı'], ['ka2', 6.6, 9.0, 7.6, 'azı'], ['ba1', 10.0, 11.0, 7.2, 'azı'], ['ba2', 9.0, 11.0, 6.8, 'azı']];
  const lowerT = [['k1', 5.3, 6.0, 9.0, 'kesici'], ['k2', 5.9, 6.3, 9.3, 'kesici'], ['kö', 6.9, 7.6, 10.5, 'köpek'], ['ka1', 7.0, 7.7, 8.0, 'azı'], ['ka2', 7.1, 8.2, 7.6, 'azı'], ['ba1', 11.0, 10.4, 7.2, 'azı'], ['ba2', 10.5, 10.0, 6.8, 'azı']];
  const pos = [], nrm = [], col = [], idx = [], roots = [];
  const gpos = [], gnrm = [], gidx = [], groots = [];
  const NU = 14, NV = 12;
  const addTooth = (c, tan, out, up, w, d, hgt, kind, enamel, occl, list, flipW) => {
    // süperelipsoit kron: yerel (u: kemer boyunca, v: dışa, t: kesici uca doğru)
    const base = pos.length / 3;
    const rootV = nearest(list, c);
    for (let i = 0; i <= NV; i++) {
      const t = i / NV;                       // 0 diş eti, 1 kesici uç
      const ph = (t - 0.5) * Math.PI;
      for (let j = 0; j < NU; j++) {
        const th = j / NU * 2 * Math.PI;
        const sg = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
        let cu = sg(Math.cos(th), 0.40), cv = sg(Math.sin(th), kind === 'kesici' ? 0.8 : 0.5);
        // biçim: kesici uca doğru incelir (dil yönü), köpekte sivri uç, azıda tümsekler
        let ww = w * (kind === 'köpek' ? 1 - 0.45 * Math.pow(Math.max(0, t - 0.55) / 0.45, 1.5) : 1 - 0.08 * t);
        let dd = d * (kind === 'kesici' ? 1 - 0.7 * Math.pow(t, 1.6) : 1 - 0.25 * t);
        const cz = Math.pow(Math.abs(Math.cos(ph)), ph > 0 ? 0.6 : 0.35);   // kesici ucu yuvarlak köşeli, diş boynu dolgun
        const along = hgt * (0.5 + 0.5 * sg(Math.sin(ph), 0.4));
        let tipBump = kind === 'azı' ? 0.6 * Math.cos(cu * 3.1) * Math.cos(cv * 3.1) * Math.max(0, t - 0.8) / 0.2 : 0;
        const lu = 0.56 * ww * cu * cz * 1e-3, lv = 0.5 * dd * (cv * cz - (kind === 'kesici' ? 0.25 * t * t : 0)) * 1e-3, lt = (along + tipBump) * 1e-3;
        // labiyal yüz hafif dışbükey, uçta hafif dalga (gerçek kesici kenarı düz değil)
        const wav = kind === 'kesici' ? 0.00015 * Math.sin(cu * 9 + R() * 0.3) * Math.max(0, t - 0.85) / 0.15 : 0;
        const p = [0, 1, 2].map(k => c[k] + tan[k] * lu + out[k] * lv + up[k] * (lt + wav));
        pos.push(...p); roots.push(rootV);
        const nn = [0, 1, 2].map(k => tan[k] * cu + out[k] * cv + up[k] * Math.sin(ph) * 0.8);
        const l = Math.hypot(...nn) || 1; nrm.push(...nn.map(x => x / l));
        // renk: kökte sarımsı-koyu, uçta yarı saydam mavimsi-gri, arkaya doğru gölge
        const tipT = Math.max(0, (t - 0.82) / 0.18);
        const e = enamel.map((x, k) => x * (1 - 0.18 * (1 - t)) * (1 - tipT * 0.35) + tipT * [0.06, 0.07, 0.09][k]);
        col.push(...e.map(x => x * occl));
      }
    }
    // sargı yönünü analitik normale göre seç (aynalı yarılarda çerçeve el yönü değişir)
    let vote = 0;
    for (let i = 2; i < NV - 1; i += 3) for (let j = 0; j < NU; j += 3) {
      const a = base + i * NU + j, b = base + i * NU + (j + 1) % NU, c2 = a + NU;
      const A_ = pos.slice(a * 3, a * 3 + 3), B_ = pos.slice(b * 3, b * 3 + 3), C_ = pos.slice(c2 * 3, c2 * 3 + 3);
      const u = [C_[0] - A_[0], C_[1] - A_[1], C_[2] - A_[2]], w2 = [B_[0] - A_[0], B_[1] - A_[1], B_[2] - A_[2]];
      const n = [u[1] * w2[2] - u[2] * w2[1], u[2] * w2[0] - u[0] * w2[2], u[0] * w2[1] - u[1] * w2[0]];
      vote += n[0] * nrm[a * 3] + n[1] * nrm[a * 3 + 1] + n[2] * nrm[a * 3 + 2];
    }
    const flip = vote < 0;
    for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
      const a = base + i * NU + j, b = base + i * NU + (j + 1) % NU, c2 = a + NU, d2 = b + NU;
      flip ? idx.push(a, b, c2, b, d2, c2) : idx.push(a, c2, b, b, c2, d2);
    }
  };
  const Zo = opt.occlusal ?? Math.min(umn[2] + 0.0005, (umn[2] + lmx[2]) / 2) - 0.0025;     // kapanış düzlemi (kesici uçları)
  const build = (teeth, list, mn, mx, upper, P_, N_, I_, R_) => {
    const xF = mx[0] - (upper ? 0.0030 : 0.0045), D = (mx[0] - mn[0]) * 0.85, W = mx[1] * (opt.archW ?? 0.80);
    const ar = arch(xF, D, W);
    const crowns = [];
    for (const sgn of [-1, 1]) {
      let sAcc = 0;
      teeth.forEach(([nm, w, d, hgt, kind], i) => {
        const wv = w * (1 + (R() - 0.5) * 0.04);
        const sMid0 = 0;
        const sMid = (sAcc + wv / 2) * 1e-3 - 0.00035; sAcc += wv;
        const a = ar.at(sgn * sMid), p = ar.pt(a);
        const p2 = ar.pt(Math.min(1, a + 0.01)), p1 = ar.pt(Math.max(-1, a - 0.01));
        let tan = nrm3([p2[0] - p1[0], p2[1] - p1[1], 0]);
        let out = nrm3([tan[1], -tan[0], 0]); if (out[0] * (p[0] - (xF - D)) + out[1] * p[1] < 0) out = out.map(x => -x);
        // gerçek dişler hiçbir zaman kusursuz dizilmez: her dişe küçük bir dönme (±3°) ve kemerden sapma (±0,25 mm)
        { const tw = (R() - 0.5) * 0.10, ct = Math.cos(tw), st = Math.sin(tw); const t0 = tan, o0 = out;
          tan = nrm3([t0[0] * ct + o0[0] * st, t0[1] * ct + o0[1] * st, 0]); out = nrm3([o0[0] * ct - t0[0] * st, o0[1] * ct - t0[1] * st, 0]);
          const dv = (R() - 0.5) * 0.0005; p[0] += out[0] * dv; p[1] += out[1] * dv; }
        const lean = kind === 'kesici' ? (upper ? 0.20 : 0.12) : 0.04;
        const tdir = upper ? -1 : 1;
        const up = nrm3([out[0] * lean, out[1] * lean, tdir]);
        const hgtV = hgt * (1 + (R() - 0.5) * 0.06) * (upper ? 1 : 0.95);
        // kron ucu kapanış düzleminde: üst kesiciler 1 mm aşağı sarkar (örtü), azılar hafif "Spee eğrisi"
        const spee = 0.0012 * Math.pow(Math.min(1, sMid / 0.035), 2);
        const tipZ = (upper ? Zo - (kind === 'kesici' ? 0.0010 : 0.0) + spee : Zo + 0.0003 + spee) + (upper ? -1 : 1) * (R() - 0.5) * 0.0005;
        const c = [p[0], p[1], tipZ - tdir * hgtV * 1e-3];
        const back = sm_(xF - 0.001, xF - D * 0.55, p[0]);
        const occl = 0.85 - 0.65 * back;                              // dudak ve yanak gölgesi: arkaya doğru hızla kararır
        const ena = opt.enamel || [0.76, 0.72, 0.63];
        // renk: köpek dişleri belirgin sarı (kalın dentin), azılar biraz koyu; diş başına bağımsız ton/parlaklık
        const tone = kind === 'köpek' ? [0.93, 0.88, 0.78] : kind === 'azı' ? [0.95, 0.93, 0.88] : [1, 1, 1];
        const yl = (R() - 0.5) * 0.06, br_ = 0.93 + 0.09 * R();
        const enamel = ena.map((x, k) => x * tone[k] * br_ * (1 + [yl * 0.3, 0, -yl][k]));
        addTooth(c, tan, out, up, wv, d, hgtV, kind, enamel, occl, list, opt.flipW ? upper : !upper);
        crowns.push({ a, z: c[2] });
      });
    }
    // diş eti: kemer boyunca yumuşak şerit; diş boyunlarını örter, dişler arasında hafif papilla
    const G = 120, base = gpos.length / 3, gz = a => { let z = 0, wsum = 0; for (const c of crowns) { const k = Math.exp(-Math.pow((a - c.a) / 0.12, 2)); z += k * c.z; wsum += k; } return z / Math.max(1e-6, wsum); };
    const sec = [[-3.5, 6.5], [-3.6, 3.5], [-2.6, 1.2], [-0.8, 0.2], [0.8, 0.2], [2.6, 1.2], [3.6, 3.5], [3.5, 6.5]];   // (dış mm, diş boynundan yükseklik mm)
    for (let i = 0; i <= G; i++) {
      const a = -1 + 2 * i / G, p = ar.pt(a);
      const p2 = ar.pt(Math.min(1, a + 0.01)), p1 = ar.pt(Math.max(-1, a - 0.01));
      const tan = nrm3([p2[0] - p1[0], p2[1] - p1[1], 0]); let out = nrm3([tan[1], -tan[0], 0]); if (out[0] * (p[0] - (xF - D)) + out[1] * p[1] < 0) out = out.map(x => -x);
      const neck = gz(a), rv = nearest(list, [p[0], p[1], neck]);
      let near = 1e9; for (const c of crowns) near = Math.min(near, Math.abs(a - c.a));
      const pap = 0.0012 * Math.exp(-Math.pow(near / 0.02, 2));                 // papilla: diş aralarında aşağı uzanır
      for (const [o, hg] of sec) {
        const q = [p[0] + out[0] * o * 1e-3, p[1] + out[1] * o * 1e-3, neck + (upper ? 1 : -1) * (hg * 1e-3 + 0.0015 - (hg < 1 ? 0.001 - pap * 0.0 : 0))];
        gpos.push(...q); groots.push(rv);
        gnrm.push(...nrm3([out[0] * Math.sign(o), out[1] * Math.sign(o), upper ? -0.5 : 0.5]));
      }
    }
    const S = sec.length;
    for (let i = 0; i < G; i++) for (let j = 0; j < S - 1; j++) { const a = base + i * S + j, b = a + 1, c2 = a + S, d2 = c2 + 1; upper ? gidx.push(a, b, c2, b, d2, c2) : gidx.push(a, c2, b, b, c2, d2); }
  };
  const mk = (nm, P_, N_, C_, I_, R_, matOpt, X) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P_), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N_), 3));
    if (C_) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C_), 3));
    g.setIndex(I_); g.computeVertexNormals();
    const m = attachedMesh(api, h, g, R_, { name: `${h.name} ${nm}`, ...matOpt }, X);
    if (C_) m.material.vertexColors = true;
    return m;
  };
  // çene dönüşü: 'mouth-open' alt ön yardımcı köşeleri indirir; tüm alt kemer bunu çene ekleminde (kulak önü)
  // bir dönüşe çevirir. Böylece azılar da tutarlı iner.
  const front = LO.filter(v => P[v * 3] > lmx[0] - 0.006);
  const piv = [h.L ? h.L.earL[0] + 0.010 : 0.045, 0, h.L ? h.L.earL[2] - 0.010 : 1.61];
  const jaw = () => {
    const S = h.shaped; let dz = 0, dx = 0; for (const v of front) { dz += S[v * 3 + 2] - P[v * 3 + 2]; dx += S[v * 3] - P[v * 3]; } dz /= front.length; dx /= front.length;
    const fx = lmx[0] - piv[0], fz = (lmx[2] + lmn[2]) / 2 - piv[2];
    const th = Math.atan2(fz + dz, fx + dx) - Math.atan2(fz, fx);
    return { c: piv, r: [Math.cos(th), Math.sin(th), -Math.sin(th), Math.cos(th)] };
  };
  const groups = {};
  for (const [key, teeth, list, mn, mx, upper] of [['up', upperT, UP, umn, umx, true], ['lo', lowerT, LO, lmn, lmx, false]]) {
    pos.length = nrm.length = col.length = idx.length = roots.length = 0; gpos.length = gnrm.length = gidx.length = groots.length = 0;
    build(teeth, list, mn, mx, upper);
    const X = upper ? null : jaw;
    groups[key] = {
      teeth: mk(upper ? 'Üst dişler' : 'Alt dişler', pos, nrm, col, idx.slice(), roots.slice(), { color: '#ffffff', rough: 0.34, specular: 0.45, clearcoat: 0.25, clearcoatRough: 0.28, castShadow: true }, X),
      gums: mk(upper ? 'Üst diş eti' : 'Alt diş eti', gpos, gnrm, null, gidx.slice(), groots.slice(), { color: opt.gum || '#b0645c', rough: 0.32, specular: 0.5, clearcoat: 0.7, clearcoatRough: 0.12, side: 2, castShadow: true }, X),
    };
  }
  // dil: yardımcı ağ, 2 kez bölünmüş; ıslak, pembe, arkaya doğru koyu
  for (const v of grpV('helper-tongue')) { P[v * 3] -= opt.tongueBack ?? 0.006; P[v * 3 + 2] -= opt.tongueDown ?? 0.004; }   // dil ağız tabanında dinlensin
  const tongue = h.mk('helper-tongue', 2, { label: 'Dil', color: opt.tongue || '#9c4a48', rough: 0.45, specular: 0.5, clearcoat: 0.5, clearcoatRough: 0.25 });
  // dil çeneyle birlikte döner (ifade şekli dili öne iterdi): kaba köşeler çene dönüşü + iskelet karışımıyla
  { const i = h.parts.findIndex(p => p.m === tongue.m); if (i >= 0) h.parts.splice(i, 1); }
  const TV = grpV('helper-tongue'), tb = new Float32Array(h.coarse.length), Mt = new Float32Array(16);
  h._after.push(() => {
    const X = jaw();
    for (const v of TV) {
      const a = P[v * 3] - X.c[0], c = P[v * 3 + 2] - X.c[2];
      const x = X.c[0] + X.r[0] * a + X.r[2] * c, y = P[v * 3 + 1], z = X.c[2] + X.r[1] * a + X.r[3] * c;
      h.blendMat(v, Mt);
      tb[v * 3] = Mt[0] * x + Mt[4] * y + Mt[8] * z + Mt[12]; tb[v * 3 + 1] = Mt[1] * x + Mt[5] * y + Mt[9] * z + Mt[13]; tb[v * 3 + 2] = Mt[2] * x + Mt[6] * y + Mt[10] * z + Mt[14];
    }
    tongue.sd.update(tb); api.touch(tongue.m);
  });
  return { ...groups, tongue };
}

export function addLashes(api, h, opt = {}) {
  const { THREE } = api;
  const A = h.A, P = h.REST, R = rng(opt.seed ?? 5);
  const grids = [];
  for (const [g, upper] of [['helper-l-eyelashes-2', 1], ['helper-l-eyelashes-1', 0], ['helper-r-eyelashes-2', 1], ['helper-r-eyelashes-1', 0]]) {
    const F = DEC(A.groups[g].f, Uint32Array), adj = new Map();
    for (let i = 0; i < F.length; i += 4) for (let c = 0; c < 4; c++) { const a = F[i + c], b = F[i + (c + 1) % 4]; (adj.get(a) || adj.set(a, new Set()).get(a)).add(b); (adj.get(b) || adj.set(b, new Set()).get(b)).add(a); }
    const corners = [...adj.keys()].filter(v => adj.get(v).size === 2);
    // kısa kenar (5 köşe) boyunca ilk sütun
    const walk = (a, b) => { const path = [a, b]; for (;;) { const cur = path[path.length - 1], prev = path[path.length - 2]; const nx = [...adj.get(cur)].find(x => x !== prev && adj.get(x).size <= 3 && !path.includes(x)); if (nx === undefined) break; path.push(nx); if (adj.get(nx).size === 2) break; } return path; };
    const c0 = corners[0], [n1, n2] = [...adj.get(c0)];
    let col0 = walk(c0, n1); if (col0.length !== 5) col0 = walk(c0, n2);
    const cols = [col0], used = new Set(col0);
    for (;;) {
      const prev = cols[cols.length - 1], next = prev.map(v => [...adj.get(v)].find(x => !used.has(x)));
      if (next.some(x => x === undefined)) break;
      next.forEach(x => used.add(x)); cols.push(next);
    }
    // kök: göz merkezine en yakın uç
    const ec = g.includes('-l-') ? h.L.eyeL : h.L.eyeR;
    const dist = v => Math.hypot(P[v * 3] - ec[0], P[v * 3 + 1] - ec[1], P[v * 3 + 2] - ec[2]);
    if (cols.reduce((s, c) => s + dist(c[0]), 0) > cols.reduce((s, c) => s + dist(c[4]), 0)) cols.forEach(c => c.reverse());
    grids.push({ cols, upper });
  }
  const lashes = [];
  for (const G of grids) {
    const nc = G.cols.length, cnt = G.upper ? (opt.upper ?? 190) : (opt.lower ?? 45);
    for (let j = 0; j < cnt; j++) {
      const u = Math.min(0.999, Math.max(0.001, (j + R()) / cnt));
      const mid = Math.sin(Math.PI * Math.pow(u, 0.9));
      // uzunluk: ortada uzun, uçlarda kısa (karta göre ölçek)
      const scale = (G.upper ? mix_(0.6, 1.25, mid) : mix_(0.30, 0.55, mid)) * (0.8 + 0.4 * R());
      lashes.push({ G, u: u * (nc - 1), scale, jit: (R() - 0.5) * 0.6, w: G.upper ? 0.00017 : 0.00009 });
    }
  }
  const SEG = 6, nv = lashes.length * (SEG + 1) * 2;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = [];
  for (let l = 0; l < lashes.length; l++) for (let k = 0; k < SEG; k++) { const o = (l * (SEG + 1) + k) * 2; idx.push(o, o + 1, o + 3, o, o + 3, o + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const m = api.raw(geo, { name: `${h.name} Kirpikler`, parent: h.root, color: opt.color || '#050302', rough: 0.85, specular: 0.02, castShadow: true });
  const C = h.coarse;
  const gp = (G, r, c) => { const v = G.cols[c][r]; return [C[v * 3], C[v * 3 + 1], C[v * 3 + 2]]; };
  const at = (G, rr, cc) => {   // r: kök→uç (0..4, dışına taşabilir), c: kapak boyunca
    const c0 = Math.min(G.cols.length - 2, Math.floor(cc)), fc = cc - c0;
    const row = r => { const a = gp(G, r, c0), b = gp(G, r, c0 + 1); return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * fc); };
    if (rr <= 4) { const r0 = Math.min(3, Math.floor(rr)), fr = rr - r0, a = row(r0), b = row(r0 + 1); return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * fr); }
    const a = row(3), b = row(4); return [0, 1, 2].map(k => b[k] + (b[k] - a[k]) * (rr - 4));
  };
  const upd = () => {
    let v = 0;
    for (const L of lashes) {
      const pts = [];
      for (let k = 0; k <= SEG; k++) pts.push(at(L.G, 4 * L.scale * k / SEG, Math.max(0, Math.min(L.G.cols.length - 1, L.u + L.jit * k / SEG))));
      const along = nrm3([0, 1, 2].map(j => at(L.G, 0, Math.min(L.G.cols.length - 1, L.u + 0.3))[j] - at(L.G, 0, Math.max(0, L.u - 0.3))[j]));
      for (let k = 0; k <= SEG; k++) {
        const p = pts[k], t = nrm3([0, 1, 2].map(j => pts[Math.min(SEG, k + 1)][j] - pts[Math.max(0, k - 1)][j]));
        const n = nrm3([t[1] * along[2] - t[2] * along[1], t[2] * along[0] - t[0] * along[2], t[0] * along[1] - t[1] * along[0]]);
        const w = L.w * (1 - 0.8 * k / SEG) / 2;
        for (const sg of [-1, 1]) { pos.set([p[0] + sg * w * along[0], p[1] + sg * w * along[1], p[2] + sg * w * along[2]], v * 3); nrm.set(n, v * 3); v++; }
      }
    }
    api.touch(m);
  };
  h._after.push(upd);
  return m;
}

/** Saç: kısa, dokulu kesim. Tepe girdabından dağılan akış alanı, bölgeye göre uzunluk, kafa elipsoidine
 *  göre hacim, tutarlı gürültüyle tutamlaşma. opt: count, color [r,g,b] (sRGB), top (üst uzunluk, m), side. */
export function addHair(api, h, part, opt = {}) {
  const Mk = jsMasks(h.L), R = rng(opt.seed ?? 33), EZ = Mk.EZ;
  const base = srgbLin(opt.color || [40, 27, 19]);
  const C = [0.026, 0, EZ + 0.012], RAD = [0.118, 0.080, 0.100];
  const er = p => Math.hypot((p[0] - C[0]) / RAD[0], (p[1] - C[1]) / RAD[1], (p[2] - C[2]) / RAD[2]);
  const K = [-0.050, 0.012, EZ + 0.104];  // tepe girdabı
  const topL = opt.top ?? 0.046, sideL = opt.side ?? 0.010;
  const roots = sampleRoots(h, part, opt.count ?? 70000, p => Math.pow(Mk.scalp(p), 1.6), 3);
  const strands = [];
  for (const r of roots) {
    const p0 = r.p, n = r.n;
    const zt = sm_(EZ + 0.020, EZ + 0.085, p0[2]);
    const nape = 1 - sm_(EZ - 0.09, EZ - 0.02, p0[2]);
    // yanlar (şakak, kulak üstü) kısa kesilir: uzun tel yalnız başın üst kısmında. Yoksa şakak telleri aşağı sarkıp
    // kafadan ayrık, dik kenarlı bir perde (blok) oluşturur.
    const sideZ = sm_(0.045, 0.068, Math.abs(p0[1])), zt2 = sm_(EZ + 0.055, EZ + 0.105, p0[2]);
    const ztL = mix_(zt, zt2, sideZ);
    let L = mix_(sideL, topL, ztL) * (1 - 0.4 * nape) * (0.75 + 0.5 * R());
    // akış yönü
    let d = nrm3([p0[0] - K[0], p0[1] - K[1], p0[2] - K[2]]);
    const front = sm_(-0.02, 0.07, p0[0]) * zt;
    // ön: alından yukarı kalkıp yana ve geriye taranır (alına sarkmaz)
    d = nrm3([d[0] * (1 - front) - 0.25 * front, d[1] * (1 - front) - 0.75 * front * (opt.part ?? 1), d[2] * (1 - front) + 0.65 * front]);
    // saç çizgisinde teller kısa ve ince (bebek tüyü)
    const edge = 1 - sm_(0.30, 0.75, Mk.scalp(p0)); L *= 1 - 0.55 * edge;
    // ense kademesi: saç çizgisine yaklaştıkça çok kısa ve kafaya yatık (makine izi gibi), sert perde oluşmaz
    const bk = Mk.backA(p0), fade = bk * (1 - sm_(0.15, 0.95, Mk.scalp(p0)));
    L *= 1 - 0.8 * fade;
    // yanlarda teller kulağa doğru geriye ve hafif aşağı yatar (makine/makas kesimi), dik aşağı değil
    const sideW = sideZ * (1 - ztL);
    d = nrm3([d[0] * (1 - sideW) - 0.9 * sideW, d[1] * (1 - sideW), d[2] * (1 - sideW) - 0.45 * sideW]);
    // tutarlı gürültü (tutamlar)
    const s1 = 1 / 0.018, s2 = 1 / 0.006;
    const nx = vnoise3(p0[0] * s1, p0[1] * s1, p0[2] * s1) * 0.55 + vnoise3(p0[0] * s2 + 9, p0[1] * s2, p0[2] * s2) * 0.25;
    const ny = vnoise3(p0[0] * s1 + 31, p0[1] * s1, p0[2] * s1) * 0.55 + vnoise3(p0[0] * s2 + 17, p0[1] * s2, p0[2] * s2) * 0.25;
    d = tangentOf([d[0] + nx * 0.5 + (R() - 0.5) * 0.18, d[1] + ny * 0.5 + (R() - 0.5) * 0.18, d[2] + (nx - ny) * 0.3], n);
    const r0 = er(p0), vol = L * (0.16 + 0.14 * R()) * (opt.volume ?? 1) * (0.5 + 0.5 * zt) * (0.3 + 0.7 * sm_(0.3, 0.9, Mk.scalp(p0))) * (1 - 0.85 * fade) * (1 - 0.6 * sideZ * (1 - zt2));
    const SEG = 8, pts = [], w = [];
    let p = p0.slice(), dir = d.slice();
    const step = L / SEG;
    for (let k = 0; k <= SEG; k++) {
      const u = k / SEG;
      if (k > 0) {
        p = [p[0] + dir[0] * step, p[1] + dir[1] * step, p[2] + dir[2] * step];
        // kafa yüzeyinden yükseklik: hızla yükselip doyar
        const want = r0 * (1 + (vol * (1 - Math.exp(-u * 4)) + 0.0004) / 0.1);
        const e = er(p); if (e < want) { const s = want / e; p = [C[0] + (p[0] - C[0]) * s, C[1] + (p[1] - C[1]) * s, C[2] + (p[2] - C[2]) * s]; }
        // yönü yeni yüzey teğetine çevir, hafif yerçekimi ve bükülme
        const radial = nrm3([(p[0] - C[0]) / (RAD[0] * RAD[0]), (p[1] - C[1]) / (RAD[1] * RAD[1]), (p[2] - C[2]) / (RAD[2] * RAD[2])]);
        dir = tangentOf([dir[0], dir[1], dir[2] - 0.30 * u * u], radial);
        const bend = vnoise3(p[0] * 300 + k, p[1] * 300, p[2] * 300) * 0.06;
        dir = nrm3([dir[0] + bend, dir[1] - bend, dir[2]]);
      }
      pts.push(p);
      w.push((opt.width ?? 0.00016) * (1 - 0.72 * u) * mix_(0.6, 1, sm_(0, 0.4, Mk.scalp(p0) - 0.3)));
    }
    // ilk parça deriden açıyla çıkar: kök normal yönünde kısa kalkış
    const v = 0.8 + 0.4 * R(), light = R() < 0.07 ? 1.6 : 1;
    strands.push({ pts, w, n, root: r.root, col: base.map(c => c * v * light), p0, L });
  }
  // Tutamlaşma: kök hücresindeki kılavuz tele uçlara doğru yakınsama
  const cell = opt.clump ?? 0.0055, cells = new Map();
  for (const st of strands) {
    const k = st.p0.map(x => Math.floor(x / cell)).join(',');
    const c = cells.get(k); if (!c) cells.set(k, st); else if (R() < 0.15) st.free = true;
  }
  for (const st of strands) {
    const g = cells.get(st.p0.map(x => Math.floor(x / cell)).join(','));
    if (!g || g === st || st.free) continue;
    const m = Math.min(g.pts.length, st.pts.length), amt = (opt.clumpAmt ?? 0.75) * (0.7 + 0.3 * R());
    for (let k = 1; k < m; k++) {
      const u = k / (m - 1), c = amt * Math.pow(u, 1.3);
      const tgt = [0, 1, 2].map(j => g.pts[k][j] + (st.p0[j] - g.p0[j]) * (1 - u) * 0.9);
      st.pts[k] = st.pts[k].map((x, j) => x + (tgt[j] - x) * c);
    }
  }
  // Hacim içi gölge: kafa derisine yakın tel parçaları, dış yüzeydekilerden çok daha az ışık alır
  for (const st of strands) { const r0 = er(st.p0), lo = mix_(0.8, 0.28, sm_(0.010, 0.035, st.L)); st.occ = st.pts.map(p => lo + (1 - lo) * sm_(0.0, 1.0, (er(p) - r0) / (r0 * 0.11))); }
  return strandMesh(api, h, strands, { name: `${h.name} Saç`, color: '#ffffff', vertexColors: true, rough: 1, specular: 0.02, castShadow: true, hair: opt.shader || {} });
}


// ---------------------------------------------------------------------------------------------
// Giysi: MakeHuman "tights" yardımcı ağından tişört ve pantolon. Yüzler cömert seçilir, kesim (yaka, kol ağzı,
// etek ucu) çizim anında dinlenme konumuna göre "discard" ile yapılır: kenarlar pürüzsüz eğriler olur.
// Kaba köşeler normal boyunca dışa ötelenir (bolluk), ince ağda kıvrımlar, çizimde örgü/dokuma kabartısı.
/** Dökülme zarfı: gövde kumaşı göğüs ve kürek kemiğinden (destek noktaları) aşağı neredeyse dik sarkar; belin,
 *  bel çukurunun ve göğüs altının içbükeyliğini izlemez. Yatay kesitte de çukurları köprüler (dışbükey zarf). İnce ağ
 *  köşesi zarfa kadar dışa ötelenir; kumaşın gövdeden ayrıldığı yerde (boşluk) sarkma (boru) kıvrımları büyür.
 *  o: {z0, z1 (destek üst sınırı), amt (0–1), taper (m/m, aşağı doğru daralma), folds (boru kıvrım ölçeği)} */
function drapeEnvelope(sd, disp, AFF, o) {
  const FP = sd.fine, N = sd.fineN, n = sd.nFine;
  const z0 = o.z0 ?? 0.86, z1 = o.z1 ?? 1.36, DZ = 0.01, NZ = Math.ceil((z1 - z0) / DZ) + 1, NA = 96, DA = 2 * Math.PI / NA;
  const torso = q => AFF[q * 3 + 1] < 0.2 && Math.abs(FP[q * 3 + 1]) < 0.26 && FP[q * 3 + 2] > z0 && FP[q * 3 + 2] < z1 + 0.02;
  const zb = z => Math.max(0, Math.min(NZ - 1, Math.round((z - z0) / DZ)));
  // her z diliminde gövde ekseni (önden-arkaya orta nokta)
  const mn = new Float32Array(NZ).fill(9), mx = new Float32Array(NZ).fill(-9);
  for (let q = 0; q < n; q++) if (torso(q) && Math.abs(FP[q * 3 + 1]) < 0.06) { const b = zb(FP[q * 3 + 2]); mn[b] = Math.min(mn[b], FP[q * 3]); mx[b] = Math.max(mx[b], FP[q * 3]); }
  const cx = new Float32Array(NZ); let last = 0;
  for (let b = 0; b < NZ; b++) { cx[b] = mx[b] > mn[b] ? (mn[b] + mx[b]) / 2 : last; last = cx[b]; }
  // yumuşat (eksen dalgalanmasın)
  const cxs = cx.map((_, b) => { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { const j = b + k; if (j >= 0 && j < NZ) { s += cx[j]; c++; } } return s / c; });
  const cxAt = z => { const fb = Math.max(0, Math.min(NZ - 1.001, (z - z0) / DZ)), b0 = Math.floor(fb), t = fb - b0; return cxs[b0] * (1 - t) + cxs[Math.min(NZ - 1, b0 + 1)] * t; };
  const polar = q => { const b = zb(FP[q * 3 + 2]), x = FP[q * 3] - cxAt(FP[q * 3 + 2]), y = FP[q * 3 + 1]; return { b, r: Math.hypot(x, y), a: Math.atan2(y, x), x, y }; };
  const rmax = new Float32Array(NZ * NA);
  for (let q = 0; q < n; q++) if (torso(q)) { const P = polar(q), ai = ((Math.floor((P.a + Math.PI) / DA) % NA) + NA) % NA; const r = P.r + disp[q]; if (r > rmax[P.b * NA + ai]) rmax[P.b * NA + ai] = r; }
  // boş açı kutularını komşudan doldur
  for (let b = 0; b < NZ; b++) for (let it = 0; it < 4; it++) for (let a = 0; a < NA; a++) if (!rmax[b * NA + a]) rmax[b * NA + a] = Math.max(rmax[b * NA + (a + 1) % NA], rmax[b * NA + (a + NA - 1) % NA]) * 0.999;
  // yukarıdan aşağı sarkma: zarf = max(kendi, üstteki − daralma)
  const env = new Float32Array(NZ * NA), taper = (o.taper ?? 0.06) * DZ;
  for (let b = NZ - 1; b >= 0; b--) for (let a = 0; a < NA; a++) env[b * NA + a] = Math.max(rmax[b * NA + a], b < NZ - 1 ? env[(b + 1) * NA + a] - taper : 0);
  // yatay köprüleme: komşu açıların kiriş izdüşümü (yaklaşık dışbükey zarf)
  const envH = new Float32Array(NZ * NA);
  for (let b = 0; b < NZ; b++) for (let a = 0; a < NA; a++) { let m = 0; for (let k = -(o.bridge ?? 14); k <= (o.bridge ?? 14); k++) m = Math.max(m, env[b * NA + (a + k + NA) % NA] * Math.cos(k * DA)); envH[b * NA + a] = m; }
  // dilim/açı basamaklarını yumuşat (yoksa göğüs altında yatay kontur çizgileri görünür)
  for (let it = 0; it < 3; it++) { const T = envH.slice(); for (let b = 0; b < NZ; b++) for (let a = 0; a < NA; a++) { let sum = 0, c = 0; for (let db = -1; db <= 1; db++) { const bb = b + db; if (bb < 0 || bb >= NZ) continue; for (let da = -1; da <= 1; da++) { sum += T[bb * NA + (a + da + NA) % NA]; c++; } } envH[b * NA + a] = Math.max(T[b * NA + a] * 0.6, sum / c); } }
  const envAt = (z, fa) => { const fb = Math.max(0, Math.min(NZ - 1.001, (z - z0) / DZ)), b0 = Math.floor(fb), tb = fb - b0, a0 = ((Math.floor(fa) % NA) + NA) % NA, a1 = (a0 + 1) % NA, ta = fa - Math.floor(fa);
    const e = b => envH[b * NA + a0] * (1 - ta) + envH[b * NA + a1] * ta; return e(b0) * (1 - tb) + e(Math.min(NZ - 1, b0 + 1)) * tb; };
  const amt = o.amt ?? 0.85, fk = o.folds ?? 1;
  for (let q = 0; q < n; q++) {
    if (!torso(q)) continue;
    const P = polar(q), fa = (P.a + Math.PI) / DA - 0.5;
    const E = envAt(FP[q * 3 + 2], fa);
    const gap = Math.min(o.maxGap ?? 0.016, Math.max(0, E - (P.r + disp[q])) * amt);
    // geçiş: kol tarafı ve üst sınırda yumuşak
    const wgt = (1 - sm_(0.1, 0.2, AFF[q * 3 + 1])) * sm_(z1 + 0.02, z1 - 0.04, FP[q * 3 + 2]);
    const nl = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1;
    const cosr = Math.max(0.45, (N[q * 3] * P.x + N[q * 3 + 1] * P.y) / (nl * Math.max(P.r, 1e-4)));
    let d = gap / cosr;
    // boşlukta sarkan boru kıvrımları: dikey, tepeleri yuvarlak, aralığı ≈4–7 cm; derinlik boşlukla artar
    const rg = (a, b, c) => { const v = vnoise3(a, b, c); return 1 - v * v; };
    d += fk * Math.min(0.007, 0.45 * gap + 0.0008) * (rg(P.a * 6.5, FP[q * 3 + 2] * 2.2, 3.1) - 0.72) * sm_(0.002, 0.012, gap);
    disp[q] += d * wgt;
  }
}

function garment(api, h, opt) {
  const A = h.A, P = h.REST;
  const G = A.groups['helper-tights'], F = DEC(G.f, Uint32Array), T = DEC(G.t, Uint32Array);
  const fv = [], ft = [];
  for (let i = 0; i < G.n; i++) {
    let ok = true; for (let c = 0; c < 4; c++) { const v = F[i * 4 + c]; if (!opt.keep([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])) { ok = false; break; } }
    if (ok) for (let c = 0; c < 4; c++) { fv.push(F[i * 4 + c]); ft.push(T[i * 4 + c]); }
  }
  const used = [...new Set(fv)], nrm = new Map(used.map(v => [v, [0, 0, 0]]));
  for (let i = 0; i < fv.length; i += 4) {
    const a = fv[i], b = fv[i + 1], c = fv[i + 2], d = fv[i + 3];
    const u = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], w = [P[d * 3] - P[b * 3], P[d * 3 + 1] - P[b * 3 + 1], P[d * 3 + 2] - P[b * 3 + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a, b, c, d]) { const q = nrm.get(v); q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; }
  }
  let sgn = 0; for (const v of used) { const q = nrm.get(v); sgn += q[0] * P[v * 3] + q[1] * P[v * 3 + 1]; }
  const flip = sgn < 0;
  // bolluk, paylaşılan kaba köşeleri değil ince ağı normal boyunca öteler: iki giysi üst üste binebilir
  const restCopy = new Map(used.map(v => [v, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]]));
  const faces = { f: Uint32Array.from(fv), t: Uint32Array.from(ft) };
  const part = h.mk('helper-tights', 2, { label: opt.label, color: opt.color, rough: opt.rough ?? 0.9, sheen: opt.sheen ?? 0.5, sheenColor: opt.sheenColor || '#9aa', sheenRough: 0.6, specular: opt.specular ?? 0.25 }, { faces, flip });
  // kol ölçüsü: omuzdan kol boyunca uzaklık × kol ağırlığı (gövdede ≈0). Kol ağzı bununla kesilir.
  const B = h.A.bones;
  const arm = {};
  for (const s of ['L', 'R']) { let off = 0; for (const n of ['upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02']) { const b = B.find(x => x.name === n + '.' + s); const d = [b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]]; const L = Math.hypot(...d); arm[B.indexOf(b)] = { o: off, h: b.head, d: d.map(x => x / L) }; off += L; } }
  const WI = h.A._wIdx, WV = h.A._wVal, AQ = new Float32Array(P.length);
  for (const v of used) { let s_ = 0, w_ = 0; for (let k = 0; k < 4; k++) { const a = arm[WI[v * 4 + k]]; if (!a) continue; const w = WV[v * 4 + k] / 255; const r = restCopy.get(v); s_ += w * (a.o + (r[0] - a.h[0]) * a.d[0] + (r[1] - a.h[1]) * a.d[1] + (r[2] - a.h[2]) * a.d[2]); w_ += w; } AQ[v * 3] = s_; AQ[v * 3 + 1] = w_; }
  const AF = part.sd.interp(AQ);
  part.sd.geo.setAttribute('armp', new api.THREE.BufferAttribute(AF, 3));
  // bolluk ve kıvrımlar ince ağda (kol ölçüsü de verilir: kolda kumaş daha dar, omuzda kanat yapmasın)
  const sd = part.sd, FP = sd.fine, n = sd.nFine, disp = new Float32Array(n), AFF = sd.interp(AQ, true);
  for (let q = 0; q < n; q++) { const am = [AFF[q * 3], AFF[q * 3 + 1]]; disp[q] = opt.loose([FP[q * 3], FP[q * 3 + 1], FP[q * 3 + 2]], am) + opt.disp(FP[q * 3], FP[q * 3 + 1], FP[q * 3 + 2], am); }
  if (opt.drape) drapeEnvelope(sd, disp, AFF, opt.drape);
  sd.disp = disp; sd.update(h.REST); api.touch(part.m);
  part.sd.geo.setAttribute('rest', part.sd.geo.attributes.position.clone());
  part.m.userData.shaderHook = sh_ => {
    sh_.vertexShader = sh_.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; attribute vec3 armp; varying vec3 vRest; varying vec3 vArm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vArm = armp;');
    sh_.fragmentShader = sh_.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vArm;\n' + opt.glsl)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float cutD = cutDist(vRest, vArm); if (cutD < 0.0) discard;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= clothTint(vRest, cutD);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float fw = length(fwidth(vRest)); float fade = 1.0 - smoothstep(0.00010, 0.00028, fw);   // örgü yalnız piksel ≪ ilmek iken: yoksa moiré kabarcıkları
        float hh = clothH(vRest, cutD) * fade;
        vec3 sp_ = -vViewPosition; vec3 sx = dFdx(sp_), sy = dFdy(sp_);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`);
  };
  part.m.userData.shaderKey = opt.label;
  api.setMaps(part.m, {}, { skin: { wrap: 0.3, normalMix: [0.7, 0.7, 0.7], wrapRGB: [1, 1, 1] } });
  return part;
}

export function addShirt(api, h, opt = {}) {
  const sh = h.boneHead('upperarm01.L');
  const f = x => x.toFixed(4);
  const part = garment(api, h, {
    label: 'Tişört', color: opt.color || '#33433b', sheenColor: opt.sheenColor || '#93a89c',
    drape: opt.drape ?? { z0: 0.86, z1: 1.40, taper: 0.10, folds: 0.5 },
    keep: p => p[2] > 0.84 && !(Math.abs(p[1]) < 0.06 && p[2] > 1.53) && !(Math.abs(p[1]) > 0.40) && !(p[2] < 0.97 && Math.abs(p[1]) < 0.03 && p[2] < 0.90),
    // gövdede göğüsten aşağı açılan bolluk; kolda dar (kol ağırlığı am[1]), kol ağzına doğru hafif açılma
    loose: (p, am) => { const aw = Math.min(1, am[1]); const body = (opt.loose ?? 0.0035) + 0.014 * sm_(1.15, 0.92, p[2]);
      const sleeve = 0.0028 + 0.0045 * sm_(0.04, 0.16, am[0] / Math.max(aw, 1e-3)); return mix_(body, sleeve, sm_(0.25, 0.75, aw)); },
    // yerçekimi dökümü: göğüs/kürek kemiğinden sarkan dikey kıvrımlar (z'de uzatılmış sırt gürültüsü), belde toplanma,
    // koltuk altında çapraz çekme kıvrımları. Düzenli halkalar YOK: göz periyodikliği hemen yakalar.
    disp: (x, y, z, am) => {
      const aw = Math.min(1, am[1]), ay = Math.abs(y);
      const ridge = (a, b, c) => { const n = vnoise3(a, b, c); return 1 - n * n; };   // yumuşak tepe (|n| sivri çizgi yapar)
      let d = 0.0010 * vnoise3(x * 12, y * 12, z * 6);
      d += 0.0045 * (ridge(x * 9, y * 14, z * 2.0) - 0.75) * sm_(1.22, 1.0, z) * (1 - aw);                 // sarkan dikey dökümler
      d += 0.0012 * (ridge(x * 9 + 5, y * 12, z * 7) - 0.75) * sm_(1.02, 0.93, z) * (1 - aw);            // etek üstü toplanma
      d += 0.0014 * (ridge((z - ay * 0.8) * 26, x * 10, 1.3) - 0.75) * sm_(0.10, 0.16, ay) * sm_(1.12, 1.24, z) * (1 - aw);  // koltuk altı çapraz
      d += 0.0012 * (ridge(am[0] * 34, x * 20 + z * 20, 7.7) - 0.75) * aw;                                  // kol kıvrımları
      return d;
    },
    glsl: `
      const vec3 SH = vec3(${f(sh[0])}, ${f(sh[1])}, ${f(sh[2])});
      float cutDist(vec3 p, vec3 am){
        float d = 1.0;
        // bisiklet yaka: boyun çevresinde kapalı eğri. Boyun ekseni etrafında eliptik silindirin İÇİNDE ve yaka
        // yüksekliğinin ÜSTÜNDE kalan kumaş atılır; yükseklik önden (alçak) arkaya (yüksek) yumuşakça değişir.
        // (Eski yöntem |y| < 0,09 şeridiyle sınırlıydı ve boynun yanlarında basamaklı "boynuzlar" bırakıyordu.)
        vec2 q = vec2((p.x - 0.010) / 0.088, p.y / 0.086);
        float rr = length(q), cth = q.x / max(rr, 1e-4);
        float ay = abs(p.y);
        float neckF = ${f(opt.neckZ ?? 1.430)} + 0.042 * pow(min(1.0, ay / 0.086), 2.2);   // önden U eğrisi
        float neck = mix(${f(opt.neckBackZ ?? 1.478)}, neckF, smoothstep(-0.7, 0.5, cth));
        // Silindir sınırında sert kesmek (max ile) trapez yamacında dikey basamak bırakıyordu: kesim yüksekliği
        // silindirin dışına doğru yumuşakça yükselir, kumaş omuzda kendiliğinden kalır.
        d = min(d, neck + 0.35 * pow(max(0.0, rr - 0.92), 1.5) - p.z);
        // kol ağzı: omuz eklemine uzaklık
        d = min(d, ${f(opt.sleeve ?? 0.17)} - am.x);
        // etek ucu
        d = min(d, p.z - ${f(opt.hemZ ?? 0.905)} - 0.004 * sin(p.y * 40.0));
        return d;
      }
      vec3 clothTint(vec3 p, float c){ return vec3(1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.012, c))); }
      float clothH(vec3 p, float c){
        float arc = atan(p.y, p.x + 0.02) * 0.16 + p.y * 0.0;
        float wale = pow(abs(sin(arc / 0.00085 * 3.14159)), 0.6);
        float course = pow(abs(sin(p.z / 0.0007 * 3.14159 + 1.5 * sign(sin(arc / 0.00085 * 3.14159)))), 2.0);
        float hem = 0.0006 * smoothstep(0.0, 0.003, c) * (1.0 - smoothstep(0.009, 0.013, c));   // dikiş katı
        return (0.5 * wale + 0.25 * course) * 0.00012 + hem;
      }`,
  });
  h.shirt = part; return part;
}

export function addPants(api, h, opt = {}) {
  const f = x => x.toFixed(4);
  const part = garment(api, h, {
    label: 'Pantolon', color: opt.color || '#1f2a3a', sheen: 0.3, sheenColor: '#55637a', rough: 0.85,
    keep: p => p[2] < 1.02 && p[2] > 0.05,
    // düz paça: kumaş uyluğun en geniş yerinden aşağı tüp gibi iner, baldırı ve bileği izlemez (bolluk aşağı doğru artar)
    loose: p => (opt.loose ?? 0.005) + 0.009 * sm_(0.78, 0.52, p[2]) + 0.014 * sm_(0.46, 0.14, p[2]),
    disp: (x, y, z) => { const r = (a, b, c) => { const n = vnoise3(a, b, c); return 1 - n * n; };
      return sm_(0.99, 0.90, z) * (0.0018 * vnoise3(x * 15, y * 15, z * 6) + 0.0020 * (r(x * 10, y * 18, z * 2.5) - 0.75))
        + 0.0018 * (r(x * 18 + 2, y * 18, z * 18) - 0.75) * (sm_(0.60, 0.50, z) * sm_(0.38, 0.45, z) + sm_(0.22, 0.10, z)); },
    glsl: `
      float cutDist(vec3 p, vec3 am){ return min(${f(opt.waistZ ?? 1.0)} - p.z, p.z - ${f(opt.cuffZ ?? 0.075)}); }
      vec3 clothTint(vec3 p, float c){ return vec3(1.0 - 0.15 * (1.0 - smoothstep(0.0, 0.01, c))); }
      float clothH(vec3 p, float c){ return pow(abs(sin((p.z + p.x + abs(p.y)) / 0.0011 * 3.14159)), 0.8) * 0.00010; }`,
  });
  h.pants = part; return part;
}

/** Duruş: kollar aşağı, hafif dirsek bükümü (A-pozundan). */
export function relaxPose(api, h, f = 1, opt = {}) {
  const k = (n, r) => api.key(h.bones[n], f, { rot: r });
  const a = opt.arm ?? 34, el = opt.elbow ?? 6, fw = opt.armFwd ?? 7;
  k('upperarm01.L', [-a, fw, 0]); k('upperarm01.R', [a, fw, 0]);
  k('lowerarm01.L', [0, el, 0]); k('lowerarm01.R', [0, el, 0]);
  // ön kol dönüşü (lowerarm02 kendi ekseninde): ayakta gevşek kolda avuç uyluğa bakar
  const tw = opt.twist ?? 40;
  for (const sd of ['L', 'R']) k('lowerarm02.' + sd, forearmTwist(h, sd, tw));
  k('clavicle.L', [-4, 0, 0]); k('clavicle.R', [4, 0, 0]);
  const lg = opt.leg ?? 3;
  k('upperleg01.L', [-lg, 0, 0]); k('upperleg01.R', [lg, 0, 0]);
  handPose(api, h, f, opt.hand || {});
  return h;
}

// ---------------------------------------------------------------------------------------------
// El pozu: her parmağın bükme ekseni kendi dinlenme kemiğinden hesaplanır (eksen = parmak yönü × avuç normali),
// yana açma avuç normali çevresinde. Kemiklerin dinlenme dönüşü birim olduğundan dinlenmedeki dünya ekseni
// yerel eksendir. Gevşek el (Lee & Jung; el muayenesi kaynakları): bükümün çoğu MCP'de (≈30–50°, işaretten
// serçeye artan "kaskad"), PIP orta, DIP az; parmaklar bitişik (MakeHuman dinlenmesindeki ≈27° yelpaze kapanır),
// başparmak işaret parmağının yanında hafif bükük. Değerler kısmidir: {mcp:[4], pip:[4], dip:[4], fan:[4] (°),
// thumb:[cmc, mp, ip], curl: çarpan}.
const HAND_RELAX = { mcp: [16, 20, 25, 30], pip: [14, 19, 23, 27], dip: [5, 7, 9, 11], fan: [5, 1, -2, -5], thumb: [6, 10, 12], thumbAdd: 16 };
export function handFrame(h, sd) {
  const B = h.A.bones, bn = n => B.find(b => b.name === `${n}.${sd}`);
  const sub = (a, b) => a.map((x, i) => x - b[i]), nr = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const across = nr(sub(bn('finger5-1').head, bn('finger2-1').head));
  const dir = i => nr(sub(bn(`finger${i}-3`).tail, bn(`finger${i}-1`).head));
  const mid = nr([2, 3, 4, 5].map(dir).reduce((a, b) => a.map((x, k) => x + b[k])));
  let n = nr(cr(across, mid));
  if (dt(n, sub(bn('finger1-1').tail, bn('finger2-1').head)) < 0) n = n.map(x => -x);   // avuç tarafı: başparmak yönü
  const fan = i => Math.asin(dt(dir(i), nr(cr(n, mid)))) * 180 / Math.PI;
  return { bn, across, mid, n, fan, dir, sub, nr, cr, dt };
}
export function handPose(api, h, f, o = {}) {
  const { THREE } = api, D = Math.PI / 180;
  const P = { ...HAND_RELAX, ...o }, cu0 = o.curl ?? 1;
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3();
  const key = (name, q) => { E.setFromQuaternion(q, 'XYZ'); api.key(h.bones[name], f, { rot: [E.x / D, E.y / D, E.z / D] }); };
  for (const sd of ['L', 'R']) {
    const H = handFrame(h, sd), { bn, n, nr, cr, sub } = H;
    const cu = sd === 'L' ? (o.curlL ?? cu0) : (o.curlR ?? cu0);
    for (let i = 2; i <= 5; i++) for (let j = 1; j <= 3; j++) {
      const b = bn(`finger${i}-${j}`), d = nr(sub(b.tail, b.head));
      const ang = cu * [P.mcp, P.pip, P.dip][j - 1][i - 2];
      Q.setFromAxisAngle(V.set(...nr(cr(d, n))), ang * D);
      if (j === 1) { const sp = (P.fan[i - 2] - H.fan(i)); Q2.setFromAxisAngle(V.set(...n), sp * D); Q.multiply(Q2); }
      key(`finger${i}-${j}.${sd}`, Q);
    }
    // başparmak: uç avuca (serçe yönü + avuç normali) doğru bükülür; CMC işaret parmağına doğru yaklaşır
    const bend = nr(H.across.map((x, k) => x + 0.6 * n[k]));
    for (let j = 1; j <= 3; j++) {
      const b = bn(`finger1-${j}`), d = nr(sub(b.tail, b.head));
      Q.setFromAxisAngle(V.set(...nr(cr(d, bend))), cu * P.thumb[j - 1] * D);
      if (j === 1) {   // işaret parmağına doğru yanaşma (addüksiyon)
        const to = nr(sub(bn('finger2-2').head, b.tail));
        Q2.setFromAxisAngle(V.set(...nr(cr(d, to))), P.thumbAdd * D); Q.premultiply(Q2);
      }
      key(`finger1-${j}.${sd}`, Q);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Kol IK (sayısal): omuz (upperarm01) serbest dönüş + dirsek menteşesi (üst kol × ön kol düzlemine dik eksen).
// Dinlenme kemik dönüşleri birim olduğundan dönüşler kök yerelinde (dinlenme dünyası) yazılır; omurga ve köprücük
// küçük açılar olarak yok sayılır. Hedef: el noktası (işaret–orta parmak eklemleri ortası) kök yerelinde.
// Dirsek "salınımı" belirsizliği: dirseği aşağıda ve gövdeye yakın tutan küçük bir ceza ile çözülür.
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qAx = (ax, ang) => { const s = Math.sin(ang / 2), l = Math.hypot(...ax) || 1; return [ax[0] / l * s, ax[1] / l * s, ax[2] / l * s, Math.cos(ang / 2)]; };
const qRot = (q, v) => { const u = [q[0], q[1], q[2]], w = q[3]; const c1 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const t = c1.map((x, i) => 2 * x); const c2 = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; return v.map((x, i) => x + w * t[i] + c2[i]); };
const qVec = r => { const a = Math.hypot(...r); return a < 1e-9 ? [0, 0, 0, 1] : qAx(r, a); };
/** Kuaterniyon → three.js 'XYZ' Euler (derece) */
export function quatToEulerXYZ(q) {
  const [x, y, z, w] = q;
  const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y - z * w), m13 = 2 * (x * z + y * w), m22 = 1 - 2 * (x * x + z * z), m23 = 2 * (y * z - x * w), m32 = 2 * (y * z + x * w), m33 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
  let ex, ez; if (Math.abs(m13) < 0.9999999) { ex = Math.atan2(-m23, m33); ez = Math.atan2(-m12, m11); } else { ex = Math.atan2(m32, m22); ez = 0; }
  return [ex, ey, ez].map(a => a * 180 / Math.PI);
}
export function armRig(h, sd) {
  const B = h.A.bones, bn = n => B.find(b => b.name === `${n}.${sd}`).head;
  const S = bn('upperarm01'), E0 = bn('lowerarm01'), W0 = bn('wrist');
  const K0 = bn('finger2-1').map((x, i) => (x + bn('finger3-1')[i]) / 2);
  const ua = E0.map((x, i) => x - S[i]), fa = W0.map((x, i) => x - E0[i]);
  let hinge = [ua[1] * fa[2] - ua[2] * fa[1], ua[2] * fa[0] - ua[0] * fa[2], ua[0] * fa[1] - ua[1] * fa[0]];
  // bükme ön kolu üst kola yaklaştırmalı: küçük açıyla dene, işareti seç
  const test = qRot(qAx(hinge, 0.3), fa), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (dot(test, ua) > dot(fa, ua)) hinge = hinge.map(x => -x);
  const faN = fa.map(x => x / Math.hypot(...fa));
  return { S, E0, W0, K0, hinge, faN };
}
/** Kol FK: qu (omuz), el (dirsek, rad), tw (ön kol dönüşü, rad), qw (bilek). Dönen: {E, W, K}. */
export function armFK(R, qu, el, tw = 0, qw = [0, 0, 0, 1]) {
  const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]);
  const E = add(R.S, qRot(qu, sub(R.E0, R.S)));
  const ql = qMul(qAx(R.hinge, el), qAx(R.faN, tw));
  const qul = qMul(qu, ql);
  const W = add(E, qRot(qul, sub(R.W0, R.E0)));
  const K = add(W, qRot(qMul(qul, qw), sub(R.K0, R.W0)));
  return { E, W, K, ql, qul };
}
/** Hedef el noktasına kol çözümü. opt: {tw (°), wrist: [x,y,z]° , elbowOut (m), elbowDown}. Dönen açılar derece (XYZ). */
export function solveArm(h, sd, target, opt = {}) {
  const R = armRig(h, sd), sg = sd === 'L' ? 1 : -1;
  const tw = (opt.tw ?? 0) * Math.PI / 180;
  const qw = opt.wrist ? (() => { const D = Math.PI / 180, [x, y, z] = opt.wrist; return qMul(qMul(qAx([1, 0, 0], x * D), qAx([0, 1, 0], y * D)), qAx([0, 0, 1], z * D)); })() : [0, 0, 0, 1];
  const eOut = opt.elbowOut ?? 0.06;
  const uaN = (() => { const d = R.E0.map((x, i) => x - R.S[i]), l = Math.hypot(...d); return d.map(x => x / l); })();
  // isteğe bağlı el yönelimi: avuç normali (palm) ve bilekten parmaklara yön (fingers), kök yerelinde birim vektör.
  // Verilirse ön kol dönüşü de bilinmeyen olur (x[4], rad).
  const HF = (opt.palm || opt.fingers) ? handFrame(h, sd) : null;
  const n0 = HF ? HF.n : null, m0 = HF ? HF.mid : null, solveTw = !!HF;
  const nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const pT = opt.palm ? nrm(opt.palm) : null, fT = opt.fingers ? nrm(opt.fingers) : null, wO = opt.orientW ?? 0.004;
  // not: orientW ve elbowW yol boyunca artırılabilir (P.gesture yol kipi)
  const cost = x => {
    const twx = solveTw ? tw + (x[4] || 0) : tw;
    const qu = qVec([x[0], x[1], x[2]]), { E, K, qul } = armFK(R, qu, x[3], twx, qw);
    let orientC = 0;
    if (HF) {
      const qh = qMul(qul, qw);
      if (pT) { const pn = qRot(qh, n0); orientC += wO * (1 - (pn[0] * pT[0] + pn[1] * pT[1] + pn[2] * pT[2])); }
      if (fT) { const fd = qRot(qh, m0); orientC += wO * (1 - (fd[0] * fT[0] + fd[1] * fT[1] + fd[2] * fT[2])); }
      orientC += 0.0004 * (x[4] || 0) ** 2;
    }
    let c = (K[0] - target[0]) ** 2 + (K[1] - target[1]) ** 2 + (K[2] - target[2]) ** 2;
    c += 0.02 * ((E[1] - (R.S[1] + sg * eOut)) ** 2) + 0.02 * ((E[0] - (R.S[0] + (opt.elbowFwd ?? 0.03))) ** 2) + 0.01 * Math.max(0, E[2] - (R.S[2] - 0.12)) ** 2;
    c += 1e-5 * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]);
    // isteğe bağlı dirsek hedefi, omza göre (elbowRel: [ileri, dışa, aşağı(-)] m): poz tanımlı jestlerde dirseği yerine koyar
    if (opt.elbowRel) { const r = opt.elbowRel, tE = [R.S[0] + r[0], R.S[1] + sg * r[1], R.S[2] + r[2]]; c += (opt.elbowW ?? 0.3) * ((E[0] - tE[0]) ** 2 + (E[1] - tE[1]) ** 2 + (E[2] - tE[2]) ** 2); }
    // üst kolun kendi ekseninde dönüşü (iç/dış rotasyon) pahalı: insan uzanırken dirseği büker, omzu az döndürür
    const twA = 2 * Math.atan2(qu[0] * uaN[0] + qu[1] * uaN[1] + qu[2] * uaN[2], qu[3]);
    c += (opt.twistCost ?? 0) * twA * twA;
    if (x[3] < 0) c += x[3] * x[3]; if (x[3] > 2.6) c += (x[3] - 2.6) ** 2;
    if (solveTw) { c += orientC; const tx = x[4] || 0; if (Math.abs(tx) > 1.6) c += (Math.abs(tx) - 1.6) ** 2; }
    return c;
  };
  let best = null;
  let starts = opt.x0 ? [opt.x0] : [[0, 0, 0, 1.2], [0.4 * sg, -0.6, 0, 1.8], [-0.4 * sg, -0.3, 0.3 * sg, 2.2], [0.8 * sg, 0, 0, 1.0]];
  if (solveTw && !opt.x0) starts = starts.flatMap(s0 => [-1.0, 0, 1.0].map(t0 => [...s0, t0]));
  const ND = solveTw ? 5 : 4;
  for (const s0 of starts) {
    let x = s0.slice(), c = cost(x), st = opt.x0 ? 0.04 : 0.3;
    for (let it = 0; it < 4000 && st > 1e-5; it++) {
      let imp = false;
      for (let j = 0; j < ND; j++) for (const d of [st, -st]) { const y = x.slice(); y[j] = (y[j] || 0) + d; const cy = cost(y); if (cy < c) { x = y; c = cy; imp = true; } }
      if (!imp) st *= 0.5;
    }
    if (!best || c < best.c) best = { x, c };
  }
  const twB = solveTw ? tw + (best.x[4] || 0) : tw;
  const qu = qVec(best.x.slice(0, 3)), fk = armFK(R, qu, best.x[3], twB, qw);
  return { x: best.x, qu, ql: fk.ql, qw, upper: quatToEulerXYZ(qu), lower: quatToEulerXYZ(fk.ql), wrist: quatToEulerXYZ(qw), tw: twB * 180 / Math.PI, err: Math.sqrt((fk.K[0] - target[0]) ** 2 + (fk.K[1] - target[1]) ** 2 + (fk.K[2] - target[2]) ** 2), E: fk.E, K: fk.K };
}

/** Ön kol dönüşü (lowerarm02 kendi ekseninde, derece; + avucu uyluğa çevirir). Dönen: XYZ Euler derece. */
export function forearmTwist(h, sd, deg) {
  const b = h.A.bones.find(x => x.name === 'lowerarm02.' + sd), d = b.tail.map((x, i) => x - b.head[i]);
  return quatToEulerXYZ(qAx(d, (sd === 'L' ? 1 : -1) * deg * Math.PI / 180));
}
const qLog = q => { const s = Math.hypot(q[0], q[1], q[2]); if (s < 1e-9) return [0, 0, 0]; const a = 2 * Math.atan2(s, q[3]); return [q[0] / s * a, q[1] / s * a, q[2] / s * a]; };
export const quat = { mul: qMul, ax: qAx, rot: qRot, log: qLog, vec: qVec,
  fromEulerXYZ: e => { const D = Math.PI / 180; return qMul(qMul(qAx([1, 0, 0], e[0] * D), qAx([0, 1, 0], e[1] * D)), qAx([0, 0, 1], e[2] * D)); },
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const bb = d < 0 ? b.map(x => -x) : b; d = Math.abs(d);
    if (d > 0.9995) { const r = a.map((x, i) => x + (bb[i] - x) * t), l = Math.hypot(...r); return r.map(x => x / l); }
    const th = Math.acos(d), s0 = Math.sin((1 - t) * th) / Math.sin(th), s1 = Math.sin(t * th) / Math.sin(th); return a.map((x, i) => x * s0 + bb[i] * s1); } };
