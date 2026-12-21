// tools/insan/uret.mjs: Biçim'in kendi insan tabanını üretir (bicim-insan-1 biçiminde JSON).
//   node tools/insan/uret.mjs [--h 0.0012] [--out films/varlik/bicim_erkek.json] [--cache dizin] [--preview dosya.png]
// Aşamalar: SDF heykel → surface nets → izotropik yeniden ağlama (bölgesel kenar boyu) → dörtgen → UV → ağırlıklar →
// ifade şekilleri → yardımcı ağlar → dosya. Hiçbir dış varlık kullanılmaz.
import fs from 'node:fs';
import path from 'node:path';
import { buildAnatomy } from './anatomi.mjs';
import { surfaceNets, quadsToTris, remesh, repair, trisToQuads, HMesh } from './ag.mjs';
import { sm, grad } from './sdf.mjs';
import { segment, atlas } from './uv.mjs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const H = +arg('h', 0.0012);
const CACHE = arg('cache', null);
const log = (...a) => console.log(...a);

// Bölgesel hedef kenar boyu (üçgen). Üçgenler sonra 3 dörtgene bölünür (kenar yarıya iner) ve kütüphane
// Catmull–Clark ile böler. Kafes MakeHuman'dan sık olduğu için varlık meta.subdivOffset = −1 taşır: kütüphane bir
// düzey az böler (≈14 bin üçgen → ≈42 bin dörtgen → 1 düzeyde ≈170 bin; MakeHuman 13 bin → 2 düzeyde 214 bin).
export function sizeField(x, y, z) {
  const ay = Math.abs(y);
  let s = 0.032;                                                       // gövde
  const head = sm(1.44, 1.50, z);
  s = s * (1 - head) + 0.012 * head;                                   // baş ve boyun
  const face = sm(0.045, 0.075, x) * sm(1.49, 1.515, z) * sm(1.715, 1.69, z) * sm(0.085, 0.065, ay);
  s = s * (1 - face) + 0.0042 * face;                                  // yüz ön bölgesi
  const eye = Math.exp(-(((x - 0.135) / 0.014) ** 2) - (((ay - 0.031) / 0.024) ** 2) - (((z - 1.628) / 0.016) ** 2));
  const lip = Math.exp(-(((x - 0.150) / 0.016) ** 2) - ((ay / 0.036) ** 2) - (((z - 1.554) / 0.014) ** 2));
  const nose = Math.exp(-(((x - 0.160) / 0.018) ** 2) - ((ay / 0.022) ** 2) - (((z - 1.585) / 0.012) ** 2));
  const fine = Math.max(eye, lip, nose * 0.7);
  s = s * (1 - fine) + 0.0017 * fine;                                  // göz kapağı, dudak, burun kanadı
  const ear = Math.exp(-(((x - 0.012) / 0.028) ** 2) - (((ay - 0.075) / 0.018) ** 2) - (((z - 1.62) / 0.035) ** 2));
  s = s * (1 - ear) + 0.0019 * ear;                                    // kulak
  const joint = Math.max(Math.exp(-(((ay - 0.353) / 0.05) ** 2) - (((z - 1.196) / 0.05) ** 2)), Math.exp(-(((ay - 0.151) / 0.06) ** 2) - (((z - 0.502) / 0.06) ** 2)));
  s = s * (1 - joint) + 0.022 * joint;                                 // dirsek, diz
  const hand = sm(0.44, 0.50, ay) * sm(1.15, 1.10, z);
  s = s * (1 - hand) + 0.0085 * hand;                                  // el
  const foot = sm(0.12, 0.08, z);
  s = s * (1 - foot) + 0.014 * foot;
  const toes = sm(0.11, 0.15, x) * sm(0.05, 0.035, z);
  s = s * (1 - toes) + 0.0065 * toes;
  return s;
}

// Eğrilik uyarlamalı boyut: dar kas olukları (göğüs kemiği, omurga, kalça yarığı) ve harmanlama kıvrımları
// kaba ağda çapraz kesilince testere dişi görünür. Ortalama eğrilik κ ≈ ∇²f / 2 → kenar ≈ 0,45 / κ.
export function curvSize(A, base = sizeField) {
  const cache = new Map(), hq = 0.004, e = 0.003;
  // ince levhalar (kulak kepçesi, kapak kabuğu): yalnız parçanın yüzeyine yakın yerde ince kenar. Kaba kenarla
  // yeniden ağlama bunları manifold dışı yapıyor, onarım da siliyordu (kulak yumruya dönüyordu).
  const part = nm => A.parts.find(p => p.name === nm);
  const earP = part('kulak'), lidP = part('kapaklar');
  return (x, y, z) => {
    let s0 = base(x, y, z);
    if (earP && Math.abs(y) > 0.05 && x < 0.06 && x > -0.04 && z > 1.56 && z < 1.69 && Math.abs(earP.f(x, y, z)) < 0.0025) s0 = Math.min(s0, 0.0012);
    if (lidP && x > 0.11 && z > 1.60 && z < 1.66 && Math.abs(lidP.f(x, y, z)) < 0.002) s0 = Math.min(s0, 0.0013);
    if (s0 <= 0.0105) return s0;
    const key = Math.round(x / hq) * 1e8 + Math.round(y / hq) * 1e4 + Math.round(z / hq);
    let k = cache.get(key);
    if (k === undefined) {
      const qx = Math.round(x / hq) * hq, qy = Math.round(y / hq) * hq, qz = Math.round(z / hq) * hq, f = A.f;
      const lap = (f(qx + e, qy, qz) + f(qx - e, qy, qz) + f(qx, qy + e, qz) + f(qx, qy - e, qz) + f(qx, qy, qz + e) + f(qx, qy, qz - e) - 6 * f(qx, qy, qz)) / (e * e);
      k = Math.abs(lap) / 2; cache.set(key, k);
    }
    return Math.min(s0, Math.max(0.0080, 0.45 / Math.max(k, 1e-3)));
  };
}

export function buildMesh(A, h, opt = {}) {
  opt = { ...opt, size: opt.size || curvSize(A) };
  const t0 = Date.now();
  const sn = surfaceNets(A.f, [-0.20, -0.66, -0.006], [0.37, 0.66, 1.765], h, { log: 1, local: A.f.local });
  log(`surface nets ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  const T = quadsToTris(sn.P, sn.Q);
  let r = remesh(sn.P, T, A.f, opt.size || sizeField, { log: 1, iters: opt.iters ?? 7, projectFrom: 2 });
  for (let k = 0; k < 3; k++) {
    const rp = repair(r.P, r.T); const c = new HMesh(rp.P, rp.T);
    log(`onarım: ${rp.removed} yüz silindi, ${rp.filled} delik dolduruldu → manifold dışı ${c.nonManifold}, sınır ${c.boundary}`);
    r = remesh(rp.P, rp.T, A.f, opt.size || sizeField, { log: 1, iters: 3, projectFrom: 0 });
    const c2 = new HMesh(r.P, r.T); if (!c2.nonManifold && !c2.boundary) break;
  }
  log(`yeniden ağlama ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  return r;
}

// ---------------------------------------------------------------------------------------------
const nrm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
function project(f, P, list, steps = 4) {
  for (const v of list) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    for (let s = 0; s < steps; s++) {
      const d = f(x, y, z); if (Math.abs(d) < 1e-6) break;
      const g = grad(f, x, y, z, 2e-5), g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2]; if (g2 < 1e-8) break;
      let st = d / g2; const sl = Math.abs(st) * Math.sqrt(g2); if (sl > 0.004) st *= 0.004 / sl;
      x -= st * g[0]; y -= st * g[1]; z -= st * g[2];
    }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
  }
}

/** Küçük kopuk parçaları (surface nets kırıntıları) at */
function dropSmall(M, minTri) {
  const T = M.T, nt = T.length / 3, nv = M.P.length / 3;
  const par = Int32Array.from({ length: nv }, (_, i) => i), find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let t = 0; t < nt; t++) for (let k = 1; k < 3; k++) { const a = find(T[t * 3]), b = find(T[t * 3 + k]); if (a !== b) par[a] = b; }
  const cnt = new Map(); for (let t = 0; t < nt; t++) { const r = find(T[t * 3]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const T2 = []; let dropped = 0; for (let t = 0; t < nt; t++) if (cnt.get(find(T[t * 3])) >= minTri) T2.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); else dropped++;
  const used = new Int32Array(nv).fill(-1); let n = 0; for (const v of T2) if (used[v] < 0) used[v] = n++;
  const P = new Float64Array(n * 3); for (let v = 0; v < nv; v++) if (used[v] >= 0) P.set(M.P.subarray(v * 3, v * 3 + 3), used[v] * 3);
  if (dropped) log(`kopuk parçalar atıldı: ${dropped} üçgen`);
  return { P, T: Int32Array.from(T2.map(v => used[v])) };
}

/** Bölge etiketi (UV haritası) */
export function regionLabeler(A) {
  const hands = A.body.hands;
  const J0 = { L: null, R: null };
  return (nm, x, y, z, n) => {
    const s = y >= 0 ? 'L' : 'R';
    if (nm === 'kulak' && n[1] * Math.sign(y) > 0.25) return 'kulak.' + s;
    const headPart = nm === 'kulak' || nm === 'kafatası' || nm === 'yüz' || nm === 'kapaklar' || (nm === 'boyun' && z > 1.53);
    if (headPart) {
      // ağız içi: yalnız öne bakmayan yüzeyler ya da derin boşluk. Kutu sınırı görünen deriden geçerse pişirilmiş dokuda
      // ağız köşesinin altında koyu dikiş görünür.
      if (x > 0.08 && x < 0.142 && Math.abs(y) < 0.028 && z > 1.53 && z < 1.58 && (x < 0.124 || (n[0] < 0.25 && Math.abs(z - 1.5540) < 0.007))) return 'ağız.' + (z > 1.5540 ? 'üst.' : 'alt.') + s;
      // kapak kabuğu ayrı harita: kenar kendi üstüne kıvrıldığı için yüz haritasında LSCM ters üçgen veriyordu
      // kapak kenarı içe kıvrılır (dış deri → kenar → göze bakan iç yüz): iki yüz ayrı haritada, yoksa UV'de üst üste biner
      if (x > 0.120 && Math.hypot(x - 0.1286, Math.abs(y) - 0.031, z - 1.6268) < 0.0205) {
        const d = [x - 0.1286, y - Math.sign(y) * 0.031, z - 1.6268], dl = Math.hypot(...d) || 1;
        return 'göz.' + s + ((n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / dl < -0.1 ? '.iç' : '');
      }
      if (nm === 'kulak') return 'kulak.' + s + '.arka';   // kulak arkası kıvrımı ayrı harita
      return x > 0.035 ? 'yüz' : 'kafa';
    }
    if (nm === 'boyun' || nm === 'gövde' || nm.startsWith('omuz')) return x > 0.004 ? 'gövde.ön' : 'gövde.arka';
    if (nm.startsWith('el.')) return 'el.' + s + (hands[s].toL(x, y, z)[2] > 0 ? '.avuç' : '.sırt');
    if (nm.startsWith('üstkol') || nm.startsWith('önkol')) {
      // kol ekseni: omuz → dirsek → bilek (x önde)
      const ay = Math.abs(y);
      const ax = ay < 0.353 ? 0.019 : 0.018 + (0.205 - 0.018) * Math.min(1, (ay - 0.353) / (0.486 - 0.353));
      return 'kol.' + s + (x > ax ? '.ön' : '.arka');
    }
    if (nm.startsWith('uyluk') || nm.startsWith('baldır')) {
      const ax = z > 0.5 ? -0.005 + (0.029 + 0.005) * (0.924 - z) / 0.422 : 0.029 - 0.012 * (0.5 - z) / 0.43;
      return 'bacak.' + s + (x > ax ? '.ön' : '.arka');
    }
    if (nm.startsWith('ayak')) return 'ayak.' + s + (z < 0.008 ? '.taban' : '.üst');
    return 'gövde.ön';
  };
}
export const density = lab => lab === 'yüz' || lab.startsWith('göz') ? 3.2 : lab.startsWith('kulak') ? 1.8 : lab.startsWith('ağız') ? 0.35 : lab === 'kafa' ? 1.2 : lab.startsWith('el.') ? 1.5 : lab.startsWith('ayak') ? 0.8 : 1;

async function main() {
  const A = buildAnatomy();
  let M;
  const cf = CACHE && path.join(CACHE, `ag_${H}.json`);
  if (cf && fs.existsSync(cf)) { const j = JSON.parse(fs.readFileSync(cf)); M = { P: Float64Array.from(j.P), T: Int32Array.from(j.T) }; log('önbellek:', cf); }
  else { M = buildMesh(A, H); if (cf) fs.writeFileSync(cf, JSON.stringify({ P: [...M.P], T: [...M.T] })); }
  M = dropSmall(M, 200);
  const chk = new HMesh(M.P, M.T);
  log(`ağ: ${M.P.length / 3} köşe, ${M.T.length / 3} üçgen, manifold dışı ${chk.nonManifold}, sınır ${chk.boundary}`);
  // yönelim: dışa bakan (işaretli hacim > 0)
  { let vol = 0; const P = M.P, T = M.T; for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
    if (vol < 0) { for (let t = 0; t < M.T.length; t += 3) { const x = M.T[t + 1]; M.T[t + 1] = M.T[t + 2]; M.T[t + 2] = x; } log('yönelim çevrildi'); }
    log(`hacim ${(Math.abs(vol) / 6 * 1000).toFixed(1)} L`); }

  // UV atlası (üçgenlerde)
  const label = segment(M.P, M.T, A.parts, regionLabeler(A));
  const AT = atlas(M.P, M.T, label, density, { log: 1 });

  // dörtgen kafes: her üçgen → 3 dörtgen; yeni köşeler SDF yüzeyine
  const QD = trisToQuads(M.P, M.T);
  const nOrig = QD.nOrig, nv = QD.P.length / 3, P = QD.P, Q = QD.Q;
  project(A.f, P, Array.from({ length: nv - nOrig }, (_, i) => nOrig + i));
  // sınır yüzey uydurma: 1 düzey Catmull–Clark sonrası TÜM noktalar (köşe, kenar, yüz) SDF üzerinde olsun.
  // Yalnız köşe noktalarını uydurmak dar oluklarda (omurga, kalça yarığı) kenar noktalarını sivriltiyordu.
  // Landweber (Sᵀ ağırlıklı ortalama) adımı: her ince noktanın yüzeye vektörü, onu etkileyen kafes köşelerine dağıtılır.
  let FINE = null;
  {
    const { ccStep } = await import('../../films/lib/gercek.js');
    const S = ccStep(nv, Uint32Array.from(Q)), NF = S.nv;
    const fine = new Float64Array(NF * 3), acc = new Float64Array(nv * 3), ws = new Float64Array(nv);
    for (let k = 0; k < S.idx.length; k++) ws[S.idx[k]] += S.w[k];
    const e = 1.5e-5, IT = +arg('fitIters', 30);
    for (let it = 0; it < IT; it++) {
      for (let i = 0; i < NF; i++) { let x = 0, y = 0, z = 0; for (let k = S.start[i]; k < S.start[i + 1]; k++) { const j = S.idx[k] * 3, w = S.w[k]; x += w * P[j]; y += w * P[j + 1]; z += w * P[j + 2]; } fine[i * 3] = x; fine[i * 3 + 1] = y; fine[i * 3 + 2] = z; }
      acc.fill(0);
      let err = 0, worst = 0, sum = 0;
      for (let i = 0; i < NF; i++) {
        const x = fine[i * 3], y = fine[i * 3 + 1], z = fine[i * 3 + 2];
        // dört yüzlü fark şablonu: 4 değerlendirme hem değeri hem gradyanı verir
        const a = A.f(x + e, y - e, z - e), b = A.f(x - e, y - e, z + e), c = A.f(x - e, y + e, z - e), d4 = A.f(x + e, y + e, z + e);
        const d = (a + b + c + d4) / 4, gx = a - b - c + d4, gy = -a - b + c + d4, gz = -a + b - c + d4, gl = Math.hypot(gx, gy, gz);
        if (gl < 1e-12) continue;
        const st = Math.max(-0.003, Math.min(0.003, d)), rx = -st * gx / gl, ry = -st * gy / gl, rz = -st * gz / gl;
        for (let k = S.start[i]; k < S.start[i + 1]; k++) { const j = S.idx[k], w = S.w[k]; acc[j * 3] += w * rx; acc[j * 3 + 1] += w * ry; acc[j * 3 + 2] += w * rz; }
        const ad = Math.abs(d); sum += ad; if (ad > err) { err = ad; worst = i; }
      }
      for (let j = 0; j < nv; j++) { const g = 0.9 / Math.max(ws[j], 1e-9); P[j * 3] += g * acc[j * 3]; P[j * 3 + 1] += g * acc[j * 3 + 1]; P[j * 3 + 2] += g * acc[j * 3 + 2]; }
      if (it % 6 === 0 || it === IT - 1) log(`  uydurma ${it}: en büyük sapma ${(err * 1000).toFixed(2)} mm, ortalama ${(sum / NF * 1000).toFixed(3)} mm @ ${[0, 1, 2].map(k => fine[worst * 3 + k].toFixed(3)).join(',')}`);
    }
    for (let i = 0; i < NF; i++) { let x = 0, y = 0, z = 0; for (let k = S.start[i]; k < S.start[i + 1]; k++) { const j = S.idx[k] * 3, w = S.w[k]; x += w * P[j]; y += w * P[j + 1]; z += w * P[j + 2]; } fine[i * 3] = x; fine[i * 3 + 1] = y; fine[i * 3 + 2] = z; }
    FINE = { P: fine, Q: S.Q };
  }
  const pv = arg('preview', null);
  if (pv) {
    const { render } = await import('./onizleme.mjs');
    // önizleme: alt bölünmüş (gerçekte çizilen) yüzey; --previewCage ile kafes
    const useCage = arg('previewCage', null), QQ = useCage ? Q : FINE.Q, PP = useCage ? P : FINE.P;
    const T2 = []; for (let i = 0; i < QQ.length; i += 4) T2.push(QQ[i], QQ[i + 1], QQ[i + 2], QQ[i], QQ[i + 2], QQ[i + 3]);
    const vj = arg('views', null);   // JSON: [{eye, at, fov}, …] (yakın inceleme)
    if (vj) { render(pv, PP, Int32Array.from(T2), JSON.parse(vj), 520, 520, { cols: 4 }); } else
    render(pv, PP, Int32Array.from(T2), [
      { eye: [4, 0, 1.0], at: [0, 0, 0.9], fov: 27 }, { eye: [2.8, 2.8, 1.1], at: [0, 0, 0.9], fov: 27 },
      { eye: [0, 4, 1.0], at: [0, 0, 0.9], fov: 27 }, { eye: [-4, 0.6, 1.0], at: [0, 0, 0.9], fov: 27 }], 400, 700, { cols: 4 });
  }
  globalThis.__uret = { A, M, AT, QD, label };
  if (arg('stop', null) === 'kafes') return;
  await finish(A, M, AT, QD);
}

async function finish(A, M, AT, QD) {
  const { boneList, skinWeights } = await import('./agirlik.mjs');
  const { buildShapes } = await import('./ifade.mjs');
  const Y = await import('./yardimci.mjs');
  const { HEAD } = await import('./bas.mjs');
  const P = Array.from(QD.P), Qb = QD.Q, nBody = P.length / 3, T = M.T, nt = T.length / 3;

  // ---- UV: dörtgen köşesi başına; köşenin üçgen içindeki ağırlık merkezi koordinatlarıyla ----
  const uv = [], uvKey = new Map();
  const uvId = (key, u, v) => { let i = uvKey.get(key); if (i === undefined) { i = uv.length / 2; uvKey.set(key, i); uv.push(u, v); } return i; };
  const Tb = new Uint32Array(Qb.length);
  for (let t = 0; t < nt; t++) {
    const ch = AT.chartOf[t];
    for (let c = 0; c < 12; c++) {
      const v = Qb[t * 12 + c];
      let u = 0, w = 0;
      for (const [o, wt] of QD.rows[v]) { const k = T[t * 3] === o ? 0 : T[t * 3 + 1] === o ? 1 : 2; u += wt * AT.uv[t * 6 + k * 2]; w += wt * AT.uv[t * 6 + k * 2 + 1]; }
      Tb[t * 12 + c] = uvId(ch * 1e7 + v, u, w);
    }
  }
  log(`UV: ${uv.length / 2} köşe`);

  // ---- dudakları kapat: ağ dudak arasında 2,6 mm aralıkla üretildi; dinlenmede dudaklar değer ----
  {
    const MZ = HEAD.mouthZ, MW = HEAD.mouthW;
    let n = 0;
    for (let v = 0; v < nBody; v++) {
      const x = P[v * 3], y = Math.abs(P[v * 3 + 1]), z = P[v * 3 + 2];
      if (x < 0.118 || y > MW + 0.006 || Math.abs(z - MZ) > 0.012) continue;
      const zc = MZ - 0.0008 * (1 - Math.min(1, (y / 0.026) ** 2)), dz = z - zc;
      const gap = 0.00122 * sm(MW + 0.004, MW - 0.003, y) * sm(0.118, 0.13, x);
      const sh = Math.sign(dz) * Math.min(Math.abs(dz), gap) * Math.exp(-Math.max(0, Math.abs(dz) - 0.0013) / 0.004);
      if (Math.abs(sh) > 1e-7) { P[v * 3 + 2] -= sh; n++; }
    }
    log(`dudaklar kapatıldı: ${n} köşe`);
    // Kapatma ağız köşesinde birkaç dörtgeni ters çevirebilir (koyu leke). Ters dönenlerin köşelerini ve bir halkasını
    // komşu ortalamasına çekerek açın; yalnız ağız çevresinde.
    const nq = Qb.length / 4, nb = Array.from({ length: nBody }, () => new Set());
    for (let q = 0; q < nq; q++) for (let j = 0; j < 4; j++) { const a = Qb[q * 4 + j], b = Qb[q * 4 + (j + 1) % 4]; if (a < nBody && b < nBody) { nb[a].add(b); nb[b].add(a); } }
    const near = q => { const v = Qb[q * 4]; return P[v * 3] > 0.105 && Math.abs(P[v * 3 + 1]) < MW + 0.012 && Math.abs(P[v * 3 + 2] - MZ) < 0.02; };
    const folded = () => {
      const VN = new Float64Array(nBody * 3), QN = [];
      for (let q = 0; q < nq; q++) {
        const [a, b, c, d] = [0, 1, 2, 3].map(j => Qb[q * 4 + j]);
        const e = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]), f = [0, 1, 2].map(k => P[d * 3 + k] - P[b * 3 + k]);
        const nn = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        QN.push(nn); for (const v of [a, b, c, d]) for (let k = 0; k < 3; k++) VN[v * 3 + k] += nn[k];
      }
      const bad = new Set();
      for (let q = 0; q < nq; q++) {
        if (!near(q)) continue;
        const nn = QN[q], l = Math.hypot(...nn) || 1;
        for (let j = 0; j < 4; j++) { const v = Qb[q * 4 + j], m = [VN[v * 3], VN[v * 3 + 1], VN[v * 3 + 2]];
          if ((nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2]) / l / (Math.hypot(...m) || 1) < 0.6) { for (let k = 0; k < 4; k++) bad.add(Qb[q * 4 + k]); break; } }
      }
      return bad;
    };
    let bad = folded(); const n0 = bad.size;
    for (let it = 0; it < 40 && bad.size; it++) {
      const S = new Set(bad); for (const v of bad) for (const u of nb[v]) S.add(u);
      for (let s = 0; s < 4; s++) for (const v of S) {
        const m = [0, 0, 0]; for (const u of nb[v]) for (let k = 0; k < 3; k++) m[k] += P[u * 3 + k] / nb[v].size;
        for (let k = 0; k < 3; k++) P[v * 3 + k] += 0.5 * (m[k] - P[v * 3 + k]);
      }
      bad = folded();
    }
    log(`ağız kıvrık onarımı: ${n0} → ${bad.size} köşe`);
  }

  // ---- yardımcı ağlar ----
  const groups = { body: { f: Uint32Array.from(Qb), t: Tb } };
  const hUV = uvId(-1, 0.9995, 0.9995);
  const addGroup = (name, G) => {
    const base = P.length / 3; P.push(...G.P);
    const f = Uint32Array.from(G.Q.map(i => i + base));
    groups[name] = { f, t: new Uint32Array(f.length).fill(hUV) };
    return Array.from({ length: G.P.length / 3 }, (_, i) => base + i);
  };
  const E = HEAD.eye;
  const eyeL = addGroup('helper-l-eye', Y.cubeSphere(E, [0.0122, 0.0122, 0.0122], 3));
  const eyeR = addGroup('helper-r-eye', Y.cubeSphere([E[0], -E[1], E[2]], [0.0122, 0.0122, 0.0122], 3));
  const lashes = [];
  for (const [g, sg, upper] of [['helper-l-eyelashes-2', 1, 1], ['helper-l-eyelashes-1', 1, 0], ['helper-r-eyelashes-2', -1, 1], ['helper-r-eyelashes-1', -1, 0]]) {
    const L = Y.lashGrid(sg, upper, upper ? 22 : 16);
    if (sg < 0) for (let i = 0; i < L.Q.length; i += 4) { const x = L.Q[i + 1]; L.Q[i + 1] = L.Q[i + 3]; L.Q[i + 3] = x; }
    const vs = addGroup(g, L);
    const cols = []; for (let c = 0; c < L.cols; c++) cols.push(vs.slice(c * 5, c * 5 + 5));
    lashes.push({ sg, cols });
  }
  const tUp = addGroup('helper-upper-teeth', Y.teethBox(0.096, 0.1415, 0.033, 1.5560, 1.5770));
  const tLo = addGroup('helper-lower-teeth', Y.teethBox(0.095, 0.1385, 0.030, 1.5420, 1.5625));
  const tng = addGroup('helper-tongue', Y.tongue());
  // giysi tabanı: baş, el, ayak dışı gövde dörtgenleri; köşe normali boyunca 1,5 mm dışarı
  const nrmB = new Float64Array(nBody * 3);
  for (let i = 0; i < Qb.length; i += 4) {
    const a = Qb[i], b = Qb[i + 1], c = Qb[i + 2], d = Qb[i + 3];
    const u = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], w = [P[d * 3] - P[b * 3], P[d * 3 + 1] - P[b * 3 + 1], P[d * 3 + 2] - P[b * 3 + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a, b, c, d]) { nrmB[v * 3] += n[0]; nrmB[v * 3 + 1] += n[1]; nrmB[v * 3 + 2] += n[2]; }
  }
  const tKeep = v => { const x = P[v * 3], y = Math.abs(P[v * 3 + 1]), z = P[v * 3 + 2]; return z < 1.50 && z > 0.065 && y < 0.465; };
  const tmap = new Map(), tf = [], tt = [];
  for (let i = 0; i < Qb.length; i += 4) {
    if (![0, 1, 2, 3].every(c => tKeep(Qb[i + c]))) continue;
    for (let c = 0; c < 4; c++) {
      const v = Qb[i + c]; let nv = tmap.get(v);
      if (nv === undefined) { const n = nrm3([nrmB[v * 3], nrmB[v * 3 + 1], nrmB[v * 3 + 2]]); nv = P.length / 3; P.push(P[v * 3] + n[0] * 0.0015, P[v * 3 + 1] + n[1] * 0.0015, P[v * 3 + 2] + n[2] * 0.0015); tmap.set(v, nv); }
      tf.push(nv); tt.push(Tb[i + c]);
    }
  }
  groups['helper-tights'] = { f: Uint32Array.from(tf), t: Uint32Array.from(tt) };
  const NV = P.length / 3;
  log(`yardımcılar: ${NV - nBody} köşe (giysi tabanı ${tmap.size})`);

  // ---- iskelet ve ağırlıklar ----
  const bones = boneList(A.body.hands);
  const adj = Array.from({ length: nBody }, () => new Set());
  for (let i = 0; i < Qb.length; i += 4) for (let c = 0; c < 4; c++) { const a = Qb[i + c], b = Qb[i + (c + 1) % 4]; adj[a].add(b); adj[b].add(a); }
  const t0 = Date.now();
  const W = skinWeights(Float64Array.from(P.slice(0, nBody * 3)), adj.map(s => [...s]), A.parts, bones, A.body.hands);
  log(`ağırlıklar: ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  const wIdx = new Uint8Array(NV * 4), wVal = new Uint8Array(NV * 4);
  wIdx.set(W.wIdx); wVal.set(W.wVal);
  const headI = bones.findIndex(b => b.name === 'head');
  for (let v = nBody; v < NV; v++) { wIdx[v * 4] = headI; wVal[v * 4] = 255; }
  for (const [v, nv] of tmap) for (let k = 0; k < 4; k++) { wIdx[nv * 4 + k] = wIdx[v * 4 + k]; wVal[nv * 4 + k] = wVal[v * 4 + k]; }

  // ---- ifade şekilleri ----
  const PF = Float64Array.from(P);
  const shapes = buildShapes(PF, nBody, { lashes, jawVerts: [...tLo, ...tng], jawScale: v => (tng.includes(v) ? 0.8 : 1) });
  log(`şekiller: ${Object.keys(shapes).length} (${Object.entries(shapes).map(([k, s]) => k + ':' + s.idx.length).join(', ')})`);

  // ---- yaz ----
  const b64 = ta => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
  const G = {}; for (const [k, g] of Object.entries(groups)) G[k] = { f: b64(g.f), t: b64(g.t), n: g.f.length / 4 };
  const S = {}; for (const [k, s] of Object.entries(shapes)) S[k] = { idx: b64(s.idx), d: b64(s.d) };
  const zmax = Math.max(...Array.from({ length: nBody }, (_, i) => P[i * 3 + 2]));
  const out = {
    format: 'bicim-insan-1',
    source: 'Biçim özgün insan tabanı: SDF anatomik heykel → surface nets → izotropik yeniden ağlama → dörtgen kafes; LSCM UV, ' +
      'yordamsal deri ağırlıkları ve ifade şekilleri (tools/insan/uret.mjs). Dış varlık kullanılmadı.',
    license: 'CC0',
    meta: {
      generator: 'tools/insan/uret.mjs', nBody, subdivOffset: -1, height: +zmax.toFixed(4),
      eye: HEAD.eye, eyeRad: 0.0122, mouthZ: HEAD.mouthZ, lipUp: HEAD.lipUp, lipLo: HEAD.lipLo, mouthW: HEAD.mouthW, mouthIsland: 0, eyeRim: 0.0155,
      noseTip: HEAD.noseTip, jawPivot: HEAD.jawPivot,
    },
    nv: NV, nuv: uv.length / 2,
    pos: b64(Float32Array.from(P)), uv: b64(Float32Array.from(uv)), groups: G,
    bones, wIdx: b64(wIdx), wVal: b64(wVal), shapes: S,
  };
  const outFile = arg('out', 'films/varlik/bicim_erkek.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(out));
  log(`Yazıldı: ${outFile} (${(fs.statSync(outFile).size / 1e6).toFixed(2)} MB), ${NV} köşe, gövde ${nBody} köşe / ${Qb.length / 4} dörtgen, boy ${zmax.toFixed(3)} m`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
