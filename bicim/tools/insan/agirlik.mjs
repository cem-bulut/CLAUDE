// tools/insan/agirlik.mjs: iskelet (kemik listesi) ve deri ağırlıkları.
// Her köşe önce SDF parçalarına yumuşak üyelikle (en yakın parça + harman bandı) bağlanır, sonra her parça kendi
// kemik zincirine kemik parçasına uzaklıkla (ters kuvvet) dağıtır. Sonuç ağ üzerinde Laplace ile yumuşatılır,
// en büyük dört ağırlık tutulur (bicim-insan-1: köşe başına 4 kemik, /255).
import { BONES0, sideBones } from './iskelet.mjs';
import { sm } from './sdf.mjs';

/** Kemik listesi: [{name, parent (indeks), head, tail}] — el kemikleri el modelinden */
export function boneList(hands) {
  const raw = [...BONES0, ...sideBones()];
  for (const s of ['L', 'R']) {
    const H = hands[s];
    const order = ['wrist', 'finger1-1', 'finger1-2', 'finger1-3', 'metacarpal1', 'finger2-1', 'finger2-2', 'finger2-3', 'metacarpal2', 'finger3-1', 'finger3-2', 'finger3-3', 'metacarpal3', 'finger4-1', 'finger4-2', 'finger4-3', 'metacarpal4', 'finger5-1', 'finger5-2', 'finger5-3'];
    for (const n of order) raw.push([n + '.' + s, H.parents[n] + '.' + s, H.bones[n][0], H.bones[n][1]]);
  }
  // ebeveyn önce gelsin
  const out = [], idx = new Map();
  const pending = [...raw];
  while (pending.length) {
    let moved = false;
    for (let i = 0; i < pending.length; i++) {
      const [n, par] = pending[i];
      if (par === null || idx.has(par)) { idx.set(n, out.length); out.push({ name: n, parent: par === null ? -1 : idx.get(par), head: pending[i][2].map(x => +x.toFixed(5)), tail: pending[i][3].map(x => +x.toFixed(5)) }); pending.splice(i, 1); i--; moved = true; }
    }
    if (!moved) throw new Error('Kemik ebeveyni bulunamadı: ' + pending.map(p => p[0] + '←' + p[1]).join(', '));
  }
  return out;
}

const segDist = (p, a, b) => {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] + 1e-12)));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
};

/**
 * P: köşe konumları, adj: komşuluk (dizi dizisi), parts: SDF parçaları, bones: boneList, hands.
 * Dönüş: { wIdx: Uint8Array(4n), wVal: Uint8Array(4n) }
 */
export function skinWeights(P, adj, parts, bones, hands, opt = {}) {
  const n = P.length / 3, NB = bones.length;
  const bi = new Map(bones.map((b, i) => [b.name, i]));
  const B = name => bi.get(name);
  // parça → kemik zinciri (ad listesi); 'head' bölgesinde çene ayrı ele alınır
  const chainOf = p => {
    const nm = p.name, s = nm.endsWith('.L') ? 'L' : nm.endsWith('.R') ? 'R' : '';
    const S = x => x + '.' + s;
    if (nm.startsWith('omuz')) return [S('clavicle'), S('shoulder01'), S('upperarm01')];
    if (nm.startsWith('üstkol')) return [S('upperarm01'), S('upperarm02'), S('lowerarm01')];
    if (nm.startsWith('önkol')) return [S('lowerarm01'), S('lowerarm02'), S('wrist')];
    if (nm.startsWith('uyluk')) return [S('upperleg01'), S('upperleg02'), S('lowerleg01')];
    if (nm.startsWith('baldır')) return [S('lowerleg01'), S('lowerleg02'), S('foot')];
    if (nm.startsWith('ayak')) return [S('lowerleg02'), S('foot'), S('toes')];
    if (nm === 'gövde') return ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'pelvis.L', 'pelvis.R', 'clavicle.L', 'clavicle.R', 'neck01'];
    if (nm === 'boyun') return ['spine01', 'neck01', 'neck02', 'neck03', 'head'];
    return ['head'];
  };
  const chains = parts.map(p => chainOf(p).map(B).filter(x => x !== undefined));
  const W = new Float32Array(n * NB);
  const p = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    p[0] = P[v * 3]; p[1] = P[v * 3 + 1]; p[2] = P[v * 3 + 2];
    // parça uzaklıkları
    const ds = [];
    let dmin = 1e9;
    for (let i = 0; i < parts.length; i++) {
      const bb = parts[i].bb;
      if (p[0] < bb[0][0] - 0.03 || p[0] > bb[1][0] + 0.03 || p[1] < bb[0][1] - 0.03 || p[1] > bb[1][1] + 0.03 || p[2] < bb[0][2] - 0.03 || p[2] > bb[1][2] + 0.03) continue;
      const d = parts[i].f(p[0], p[1], p[2]); ds.push([i, d]); dmin = Math.min(dmin, d);
    }
    let msum = 0;
    for (const [i, d] of ds) {
      const sig = Math.max(0.004, parts[i].k * 0.45);
      const m = Math.exp(-(d - dmin) / sig); if (m < 0.02) continue; msum += m;
      const nm = parts[i].name;
      if (nm.startsWith('el.')) {
        // el: falanks parçaları ve avuç
        const s = nm.slice(-1), H = hands[s];
        let best = 1e9; const fd = H.wparts.map(w => { const d2 = w.f(p[0], p[1], p[2]); best = Math.min(best, d2); return d2; });
        let fs = 0; const fw = fd.map(d2 => { const x = Math.exp(-(d2 - best) / 0.0025); fs += x; return x; });
        H.wparts.forEach((w, k) => {
          const x = fw[k] / fs * m; if (x < 1e-3) return;
          if (w.bone === 'palm') {
            // avuç: bilekten metakarpallara; v (işaret→serçe) boyunca metakarpallara dağıt
            const [u, vv] = H.toL(p[0], p[1], p[2]);
            const tw = sm(0.0, 0.045, u);
            W[v * NB + B('wrist.' + s)] += x * (1 - tw);
            const mc = [-0.027, -0.008, 0.011, 0.028]; let ms = 0; const mw = mc.map(c => { const q = Math.exp(-(((vv - c) / 0.012) ** 2)); ms += q; return q; });
            mw.forEach((q, j) => { W[v * NB + B(`metacarpal${j + 1}.` + s)] += x * tw * q / ms; });
          } else W[v * NB + B(w.bone + '.' + s)] += x;
        });
        continue;
      }
      const ch = chains[i];
      if (ch.length === 1) {
        // baş: çene bölgesi (ağız çizgisinin altı, kulak önü) çene kemiğine
        if (nm !== 'kulak' && nm !== 'kapaklar' && nm !== 'kafatası') {
          const jw = sm(1.552, 1.540, p[2]) * sm(0.03, 0.07, p[0]) * sm(1.47, 1.49, p[2]);
          W[v * NB + B('jaw')] += m * jw * 0.85;
          W[v * NB + ch[0]] += m * (1 - jw * 0.85);
        } else W[v * NB + ch[0]] += m;
        continue;
      }
      let sum = 0; const ws = ch.map(b => { const d2 = segDist(p, bones[b].head, bones[b].tail); const x = 1 / (Math.pow(d2, 4) + 1e-10); sum += x; return x; });
      ch.forEach((b, k) => { W[v * NB + b] += m * ws[k] / sum; });
    }
    if (!msum) W[v * NB + B('spine03')] = 1;
    else for (let b = 0; b < NB; b++) W[v * NB + b] /= msum;
  }
  // Laplace yumuşatma (eklem geçişleri)
  const it = opt.smooth ?? 4;
  let cur = W, nxt = new Float32Array(W.length);
  for (let k = 0; k < it; k++) {
    for (let v = 0; v < n; v++) {
      const nb = adj[v]; const o = v * NB;
      for (let b = 0; b < NB; b++) {
        let s = 0; for (const u of nb) s += cur[u * NB + b];
        nxt[o + b] = 0.5 * cur[o + b] + 0.5 * (nb.length ? s / nb.length : cur[o + b]);
      }
    }
    [cur, nxt] = [nxt, cur];
  }
  // Omuz bölgesi: omuz kuşağı ve üst kol parçaları ayrı kemik zincirlerine bağlı; parça üyeliği değişince ağırlık birkaç
  // milimetrede atlar ve kol indirildiğinde deltoidin üstünde keskin bir kıvrım çıkar. Bu köşelerde ek yumuşatma
  // (omuz kemikleri arasındaki geçiş de dahil: bölge, omuz kümesindeki kemiklerin toplamına değil yüksekliğe göre).
  {
    const sb = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02'].flatMap(b => ['L', 'R'].map(s => B(b + '.' + s))).filter(x => x !== undefined);
    const reg = [];
    for (let v = 0; v < n; v++) { let s = 0; for (const b of sb) s += cur[v * NB + b]; if (s > 0.03 && P[v * 3 + 2] > 1.25) reg.push(v); }
    // bölge + iki halka
    const inR = new Uint8Array(n); for (const v of reg) inR[v] = 1;
    for (let r = 0; r < 2; r++) { const add = []; for (let v = 0; v < n; v++) if (inR[v] === 1) for (const u of adj[v]) if (!inR[u]) add.push(u); for (const u of add) inR[u] = 1; }
    const R = []; for (let v = 0; v < n; v++) if (inR[v]) R.push(v);
    const ex = opt.shoulderSmooth ?? 24;
    for (let k = 0; k < ex; k++) {
      for (const v of R) {
        const nb = adj[v]; const o = v * NB;
        for (let b = 0; b < NB; b++) { let s = 0; for (const u of nb) s += cur[u * NB + b]; nxt[o + b] = 0.5 * cur[o + b] + 0.5 * (nb.length ? s / nb.length : cur[o + b]); }
      }
      for (const v of R) for (let b = 0; b < NB; b++) cur[v * NB + b] = nxt[v * NB + b];
    }
  }
  const wIdx = new Uint8Array(n * 4), wVal = new Uint8Array(n * 4);
  for (let v = 0; v < n; v++) {
    const arr = []; for (let b = 0; b < NB; b++) { const x = cur[v * NB + b]; if (x > 1e-4) arr.push([b, x]); }
    arr.sort((a, b) => b[1] - a[1]); const top = arr.slice(0, 4); const s = top.reduce((a, x) => a + x[1], 0) || 1;
    // 255'e yuvarla, toplamı tam 255 yap
    let q = top.map(([b, x]) => [b, Math.round(x / s * 255)]); const tot = q.reduce((a, x) => a + x[1], 0); if (q.length) q[0][1] += 255 - tot;
    q.forEach(([b, x], k) => { wIdx[v * 4 + k] = b; wVal[v * 4 + k] = x; });
  }
  return { wIdx, wVal };
}
