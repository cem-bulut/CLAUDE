#!/usr/bin/env node
// MakeHuman (CC0) taban ağını Biçim varlığına dönüştürür.
//
// Kaynak: https://github.com/makehumancommunity/makehuman, makehuman/data altı. Taban ağ (base.obj, hm08),
// hedefler (targets), iskelet (rigs/default.mhskel) ve ağırlıklar (default_weights.mhw) Eylül 2020'den
// beri CC0 lisanslıdır (LICENSE.ASSETS.md). Çıktı: films/varlik/<ad>.json
//
//   node tools/mh2bicim.mjs --data <makehuman/data> --obj <base.obj> --recipe erkek -o films/varlik/mh_erkek.json
//
// Koordinatlar: MakeHuman Y yukarı, desimetre, yüz +Z. Biçim Z yukarı, metre, yüz +X, sol taraf +Y:
//   (x, y, z)_biçim = 0.1 * (z, x, y)_mh, sonra ayak tabanı z = 0.
import fs from 'node:fs';
import path from 'node:path';

const args = { _: [] };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1]?.startsWith('-') || process.argv[i + 1] == null ? true : process.argv[++i];
  else if (a === '-o') args.out = process.argv[++i];
  else args._.push(a);
}
const DATA = args.data, OBJ = args.obj || path.join(DATA, '3dobjs/base.obj');
if (!DATA) { console.error('Kullanım: node tools/mh2bicim.mjs --data <makehuman/data> [--obj base.obj] [--recipe erkek] -o çıktı.json'); process.exit(1); }

// ---------- Tarifler: makro ve yüz hedefleri (ağırlık) ----------
function macro({ gender = 1, age = 'young', eth = { caucasian: 1 }, muscle = 0.5, weight = 0.5 }) {
  const out = {};
  const gs = [['male', gender], ['female', 1 - gender]].filter(g => g[1] > 0);
  for (const [e, ew] of Object.entries(eth)) for (const [g, gw] of gs) out[`macrodetails/${e}-${g}-${age}`] = ew * gw;
  // Kas/kilo: 0,5 = ortalama. 0,5→1 arası "max", 0→0,5 arası "min" hedefine karışır.
  const lv = (v, lo, hi) => v >= 0.5 ? [['average', 2 - 2 * v], [hi, 2 * v - 1]] : [['average', 2 * v], [lo, 1 - 2 * v]];
  for (const [g, gw] of gs) for (const [m, mw] of lv(muscle, 'min', 'max')) for (const [w, ww] of lv(weight, 'min', 'max')) {
    const k = gw * mw * ww; if (k > 1e-4) out[`macrodetails/universal-${g}-${age}-${m}muscle-${w}weight`] = k;
  }
  return out;
}
const RECIPES = {
  // Genç erkek, Akdenizli yüz hatları: hafif kemerli burun, belirgin elmacık, güçlü çene.
  erkek: {
    ...macro({ gender: 1, age: 'young', eth: { caucasian: 0.78, african: 0.07, asian: 0.15 }, muscle: 0.62, weight: 0.44 }),
    'nose/nose-hump-incr': 0.35, 'nose/nose-point-width-decr': 0.25, 'nose/nose-scale-depth-incr': 0.12,
    'nose/nose-flaring-decr': 0.2, 'nose/nose-width2-decr': 0.15,
    'chin/chin-prominent-incr': 0.25, 'chin/chin-width-incr': 0.15,
    'cheek/l-cheek-bones-incr': 0.3, 'cheek/r-cheek-bones-incr': 0.28, 'cheek/l-cheek-inner-decr': 0.2, 'cheek/r-cheek-inner-decr': 0.2,
    'mouth/mouth-lowerlip-height-incr': 0.15, 'mouth/mouth-scale-horiz-incr': 0.08,
    'eyebrows/eyebrows-trans-down': 0.2, 'eyebrows/eyebrows-angle-down': 0.15,
    'head/head-square': 0.18,
    'neck/neck-scale-horiz-incr': 0.15,
  },
};
const recipe = RECIPES[args.recipe || 'erkek'];
if (!recipe) { console.error('Bilinmeyen tarif'); process.exit(1); }

// ---------- OBJ ----------
const V = [], VT = [], groups = {};
let g = 'default';
for (const line of fs.readFileSync(OBJ, 'utf8').split('\n')) {
  if (line.startsWith('v ')) { const p = line.split(/\s+/); V.push([+p[1], +p[2], +p[3]]); }
  else if (line.startsWith('vt ')) { const p = line.split(/\s+/); VT.push([+p[1], +p[2]]); }
  else if (line.startsWith('g ')) g = line.slice(2).trim();
  else if (line.startsWith('f ')) {
    const c = line.trim().split(/\s+/).slice(1).map(t => t.split('/').map(n => +n - 1));
    (groups[g] ||= []).push(c);
  }
}
console.log(`OBJ: ${V.length} köşe, ${VT.length} uv, ${Object.keys(groups).length} grup`);

function readTarget(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length >= 4) out.push([+p[0], +p[1], +p[2], +p[3]]);
  }
  return out;
}
let applied = 0;
for (const [name, w] of Object.entries(recipe)) {
  const f = path.join(DATA, 'targets', name + '.target');
  if (!fs.existsSync(f)) { console.warn('  hedef yok, atlandı: ' + name); continue; }
  for (const [i, dx, dy, dz] of readTarget(f)) { V[i][0] += w * dx; V[i][1] += w * dy; V[i][2] += w * dz; }
  applied++;
}
console.log(`${applied} hedef uygulandı`);

// ---------- Koordinat dönüşümü ----------
const S = 0.1;
const conv = p => [S * p[2], S * p[0], S * p[1]];
const P = V.map(conv);
let zmin = Infinity;
for (const f of groups.body) for (const [vi] of f) zmin = Math.min(zmin, P[vi][2]);
for (const p of P) p[2] -= zmin;
const convD = d => [S * d[2], S * d[0], S * d[1]];

// ---------- İskelet ----------
const sk = JSON.parse(fs.readFileSync(path.join(DATA, 'rigs/default.mhskel'), 'utf8'));
const jointPos = {};
for (const [j, idx] of Object.entries(sk.joints)) {
  const a = [0, 0, 0]; for (const i of idx) for (let k = 0; k < 3; k++) a[k] += P[i][k];
  jointPos[j] = a.map(x => x / idx.length);
}
// Ebeveyn önce gelecek sırada
const bnames = [], seen = new Set();
const visit = n => { if (seen.has(n)) return; const pr = sk.bones[n].parent; if (pr) visit(pr); seen.add(n); bnames.push(n); };
for (const n of Object.keys(sk.bones)) visit(n);
const bones = bnames.map(n => {
  const b = sk.bones[n];
  const plane = sk.planes[b.rotation_plane];
  const pl = plane ? plane.map(j => jointPos[j]) : null;
  let normal = null;
  if (pl) {   // düzlem normali: kemiğin yuvarlanma (roll) yönü
    const u = pl[1].map((x, k) => x - pl[0][k]), v = pl[2].map((x, k) => x - pl[1][k]);
    normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...normal) || 1; normal = normal.map(x => +(x / l).toFixed(5));
  }
  return { name: n, parent: b.parent ? bnames.indexOf(b.parent) : -1, head: jointPos[b.head].map(x => +x.toFixed(5)), tail: jointPos[b.tail].map(x => +x.toFixed(5)), plane: normal };
});

// ---------- Ağırlıklar: köşe başına en çok 4 kemik ----------
const W = JSON.parse(fs.readFileSync(path.join(DATA, 'rigs/default_weights.mhw'), 'utf8')).weights;
const per = Array.from({ length: P.length }, () => []);
for (const [bn, list] of Object.entries(W)) { const bi = bnames.indexOf(bn); if (bi < 0) continue; for (const [v, w] of list) per[v].push([bi, w]); }
const wIdx = new Uint8Array(P.length * 4), wVal = new Uint8Array(P.length * 4);
let unweighted = 0;
for (let v = 0; v < P.length; v++) {
  const l = per[v].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = l.reduce((a, x) => a + x[1], 0);
  if (!s) { unweighted++; wIdx[v * 4] = bnames.indexOf('root'); wVal[v * 4] = 255; continue; }
  let acc = 0;
  l.forEach(([bi, w], k) => { const q = k === l.length - 1 ? 255 - acc : Math.round(255 * w / s); wIdx[v * 4 + k] = bi; wVal[v * 4 + k] = q; acc += q; });
}
console.log(`İskelet: ${bones.length} kemik; ağırlıksız köşe: ${unweighted}`);

// ---------- İfade hedefleri (seyrek şekil anahtarları) ----------
const b64 = ta => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
const shapes = {};
const exprDir = path.join(DATA, 'targets/expression/units/caucasian');
if (fs.existsSync(exprDir)) for (const f of fs.readdirSync(exprDir).filter(f => f.endsWith('.target')).sort()) {
  const t = readTarget(path.join(exprDir, f));
  const idx = new Uint32Array(t.length), d = new Float32Array(t.length * 3);
  t.forEach(([i, ...dd], k) => { idx[k] = i; d.set(convD(dd), k * 3); });
  shapes[f.replace('.target', '')] = { idx: b64(idx), d: b64(d) };
}
console.log(`${Object.keys(shapes).length} ifade şekli`);

// ---------- Gruplar ----------
const keep = ['body', 'helper-tongue', 'helper-upper-teeth', 'helper-lower-teeth', 'helper-l-eye', 'helper-r-eye',
  'helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2', 'helper-tights', 'helper-hair', 'helper-genital'];
const G = {};
for (const k of keep) {
  const fs_ = groups[k]; if (!fs_) continue;
  const fv = new Uint32Array(fs_.length * 4), ft = new Uint32Array(fs_.length * 4);
  fs_.forEach((f, i) => { for (let c = 0; c < 4; c++) { const cc = f[c] || f[f.length - 1]; fv[i * 4 + c] = cc[0]; ft[i * 4 + c] = cc[1] ?? 0; } });
  G[k] = { f: b64(fv), t: b64(ft), n: fs_.length };
}
const pos = new Float32Array(P.length * 3); P.forEach((p, i) => pos.set(p, i * 3));
const uv = new Float32Array(VT.length * 2); VT.forEach((t, i) => uv.set(t, i * 2));

const out = {
  format: 'bicim-insan-1',
  source: 'MakeHuman hm08 taban ağı, hedefler, iskelet ve ağırlıklar (CC0, makehumancommunity/makehuman). Tarif: ' + (args.recipe || 'erkek'),
  license: 'CC0',
  recipe,
  nv: P.length, nuv: VT.length,
  pos: b64(pos), uv: b64(uv), groups: G,
  bones, wIdx: b64(wIdx), wVal: b64(wVal), shapes,
};
const outFile = args.out || 'films/varlik/mh_erkek.json';
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(out));
const zmax = Math.max(...groups.body.flat().map(([v]) => P[v][2]));
console.log(`Yazıldı: ${outFile} (${(fs.statSync(outFile).size / 1e6).toFixed(2)} MB), boy ${zmax.toFixed(3)} m`);
