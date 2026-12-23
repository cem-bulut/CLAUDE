// tools/araba/uret.mjs: araba tanımlarını (arabalar.mjs) ağa döker ve films/varlik/araba_<ad>.json yazar.
//   node tools/araba/uret.mjs            (hepsi)
//   node tools/araba/uret.mjs sedan90    (biri)
//   node tools/araba/uret.mjs --teker    (yalnız tekerlekleri yenile; gövde var olan JSON'dan alınır, saniyeler sürer)
import fs from 'node:fs';
import { CARS } from './arabalar.mjs';
import { meshSDF, merge, pack } from './kit.mjs';

/** g = 0 eğrisinde üçgenleri bölerek ayır: A (g ≤ 0), B (g > 0); kenarlar düzgün kalır */
function clipSplit(m, g) {
  const P = Array.from(m.P), N = Array.from(m.N), G = [];
  for (let i = 0; i < P.length; i += 3) G.push(g(P[i], P[i + 1], P[i + 2]));
  const cache = new Map();
  const cut = (a, b) => {
    const k = a < b ? a * 1e7 + b : b * 1e7 + a;
    if (cache.has(k)) return cache.get(k);
    const t = G[a] / (G[a] - G[b]), id = G.length;
    const n = [0, 1, 2].map(j => N[a * 3 + j] + (N[b * 3 + j] - N[a * 3 + j]) * t), l = Math.hypot(...n) || 1;
    for (let j = 0; j < 3; j++) P.push(P[a * 3 + j] + (P[b * 3 + j] - P[a * 3 + j]) * t);
    N.push(...n.map(v => v / l)); G.push(0); cache.set(k, id); return id;
  };
  const A = [], B = [], side = v => G[v] > 0;
  for (let i = 0; i < m.T.length; i += 3) {
    const t = [m.T[i], m.T[i + 1], m.T[i + 2]], sd = t.map(side);
    if (sd[0] === sd[1] && sd[1] === sd[2]) { (sd[0] ? B : A).push(...t); continue; }
    const lone = sd[0] !== sd[1] && sd[0] !== sd[2] ? 0 : sd[1] !== sd[0] && sd[1] !== sd[2] ? 1 : 2;
    const v0 = t[lone], v1 = t[(lone + 1) % 3], v2 = t[(lone + 2) % 3];
    const e1 = cut(v0, v1), e2 = cut(v0, v2);
    const L = sd[lone] ? B : A, O = sd[lone] ? A : B;
    L.push(v0, e1, e2); O.push(e1, v1, v2, e1, v2, e2);
  }
  const PP = Float32Array.from(P), NN = Float32Array.from(N);
  return { A: { P: PP, N: NN, T: Uint32Array.from(A) }, B: { P: PP, N: NN, T: Uint32Array.from(B) } };
}
function centroidSplit(m, pred) {
  const A = [], B = [];
  for (let i = 0; i < m.T.length; i += 3) {
    const c = [0, 1, 2].map(k => (m.P[m.T[i] * 3 + k] + m.P[m.T[i + 1] * 3 + k] + m.P[m.T[i + 2] * 3 + k]) / 3);
    (pred(...c) ? B : A).push(m.T[i], m.T[i + 1], m.T[i + 2]);
  }
  return { A: { ...m, T: Uint32Array.from(A) }, B: { ...m, T: Uint32Array.from(B) } };
}

const args = process.argv.slice(2), onlyWheels = args.includes('--teker'), want = args.filter(a => !a.startsWith('--'));
for (const [name, build] of Object.entries(CARS)) {
  if (want.length && !want.includes(name)) continue;
  const t0 = Date.now();
  if (onlyWheels) {
    const file = `films/varlik/araba_${name}.json`, out = JSON.parse(fs.readFileSync(file, 'utf8'));
    const def = build({ wheelsOnly: true });
    out.wheelTypes = {};
    for (const [k, w] of Object.entries(def.wheelTypes || {})) out.wheelTypes[k] = Object.entries(w).map(([mat, m]) => ({ mat: mat === 'spokes' ? (def.spokeMat || 'rim') : mat, ...pack(m) }));
    out.materials = def.materials;
    fs.writeFileSync(file, JSON.stringify(out));
    console.log(`${file}: tekerlekler yenilendi (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
    continue;
  }
  const def = build();
  const byMat = {};
  const compact = m => {
    const map = new Int32Array(m.P.length / 3).fill(-1); let n = 0;
    for (const v of m.T) if (map[v] < 0) map[v] = n++;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let k = 0; k < 3; k++) { P[map[v] * 3 + k] = m.P[v * 3 + k]; N[map[v] * 3 + k] = m.N[v * 3 + k]; }
    return { P, N, T: Uint32Array.from(m.T, v => map[v]) };
  };
  const add = (mat, m) => { if (!m || !m.T.length) return; (byMat[mat] ||= []).push(compact(m)); };
  for (const s of def.solids || []) {
    const m = meshSDF(s.f, s.bb, s.h ?? 0.012, { smooth: s.smooth ?? 3, sizeRange: s.sizeRange, adapt: s.adapt });
    console.log(`  ${name}/${s.name || s.mat}: ${m.P.length / 3} köşe, ${m.T.length / 3} üçgen (${((Date.now() - t0) / 1000).toFixed(0)} sn)`);
    // bölmeler sırayla: her biri g > 0 bölgesini kendi malzemesine alır, kalan bir sonrakine geçer
    let rest = m;
    for (const sp of [].concat(s.split || [])) {
      const r = sp.g ? clipSplit(rest, sp.g) : centroidSplit(rest, sp.pred);
      if (sp.mat) add(sp.mat, r.B); rest = r.A;   // mat: null → o bölge atılır
    }
    add(s.mat, rest);
  }
  for (const p of def.panels || []) add(p.mat, p.mesh);
  const parts = Object.entries(byMat).map(([mat, ms]) => ({ mat, ...pack(merge(...ms)) }));
  const wheelTypes = {};
  for (const [k, w] of Object.entries(def.wheelTypes || {})) wheelTypes[k] = Object.entries(w).map(([mat, m]) => ({ mat: mat === 'spokes' ? (def.spokeMat || 'rim') : mat === 'tyre' ? 'tyre' : mat === 'disc' ? 'disc' : mat, ...pack(m) }));
  const out = { format: 'bicim-araba-1', name, title: def.title, materials: def.materials, parts, wheelTypes, wheels: def.wheels, meta: def.meta || {} };
  const file = `films/varlik/araba_${name}.json`;
  fs.writeFileSync(file, JSON.stringify(out));
  const tris = parts.reduce((a, p) => a + p.nt, 0);
  console.log(`${file}: ${(fs.statSync(file).size / 1e6).toFixed(2)} MB, gövde ${tris} üçgen, ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
}
