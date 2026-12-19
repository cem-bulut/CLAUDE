// Biçim doğa kütüphanesi: arazi, rüzgârda salınan çimen, çiçekler, dallı ağaçlar, kayalar,
// yaprak döküntüsü ve havada süzülen polen. Film betiklerinden içe aktarılır:
//
//   import * as D from './lib/doga.js';
//   const H = D.hills({ seed: 3, amp: 1.2 });
//   D.terrain(api, { size: 80, height: H });
//   D.grass(api, { count: 9000, height: H, area: D.ring(0, 0, 1, 20), wind: { strength: 0.06 } });
//
// İlkeler (çevre sanatçılarının kullandığı): katmanlı yoğunluk (ön planda ayrıntı, arkada kütle),
// tekrarı kırmak için renk/boy/eğim çeşitliliği, kümeler halinde dağıtım, rüzgârla canlılık,
// ölçek ipuçları (çakıl, çiçek, yaprak) ve hava perspektifi (sis) ile derinlik.

/* ---------------- Rastgelelik ve gürültü ---------------- */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y, oct = 4, seed = 0) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f, seed + i * 17); f *= 2.03; a *= 0.5; }
  return s;
}

/** Yumuşak tepeler: amp yükseklik, scale yatay ölçek, flat = düz tutulacak merkez {x,y,r} */
export function hills({ seed = 1, amp = 1, scale = 0.06, flat = null, detail = 0.06 } = {}) {
  return (x, y) => {
    let h = amp * fbm(x * scale, y * scale, 4, seed) + detail * fbm(x * 0.9, y * 0.9, 2, seed + 50);
    if (flat) { const k = smooth(Math.hypot(x - flat.x, y - flat.y), flat.r, flat.r * 2.5); h = (flat.z ?? 0) + (h - (flat.z ?? 0)) * k; }
    return h;
  };
}
export const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------------- Dağıtım ---------------- */
/** Halka biçimli alan: merkez (cx, cy), iç ve dış yarıçap. Yoğunluk merkezde daha fazla olsun diye kök alınır. */
export const ring = (cx, cy, r0, r1) => rand => { const a = rand() * Math.PI * 2, r = r0 + Math.sqrt(rand()) * (r1 - r0); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
export const rect = (x0, y0, x1, y1) => rand => [x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0)];
/** Kümeli dağıtım: merkezler etrafında toplanır (doğada bitkiler kümeler halinde büyür) */
export const clusters = (area, n, spread, seed = 5) => {
  const r = rng(seed), centers = Array.from({ length: n }, () => area(r));
  return rand => { const c = centers[Math.floor(rand() * n)], a = rand() * Math.PI * 2, d = Math.abs(gauss(rand)) * spread; return [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]; };
};
const gauss = rand => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());
const excluded = (x, y, ex) => ex?.some(([ex0, ey0, er]) => Math.hypot(x - ex0, y - ey0) < er);

/* ---------------- Yardımcılar ---------------- */
function pmNew(api) { return new api.PM.PolyMesh([], []); }
/** Bir ilkel şekli dönüşümle hedef mesh'e ekle. dir: şeklin +Z ekseninin bakacağı yön */
export function addPrim(api, target, type, params, pos, scale, { dir = null, rotZ = 0, jitter = 0, seed = 0 } = {}) {
  const { THREE, PM } = api;
  const pm = PM.makePrimitive(type, params);
  const q = new THREE.Quaternion();
  if (dir) q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotZ));
  const m = new THREE.Matrix4().compose(pos, q, scale);
  const base = target.verts.length;
  for (const v of pm.verts) {
    const w = v.clone();
    if (jitter) w.multiplyScalar(1 + jitter * noise2(v.x * 2.3 + seed, v.y * 2.3 + v.z * 1.7, seed));
    target.verts.push(w.applyMatrix4(m));
  }
  for (const f of pm.faces) target.faces.push(f.map(i => i + base));
  return base;
}

/** İncelen boru (gövde/dal): p0 → p1, yarıçap r0 → r1 */
export function tube(api, target, p0, p1, r0, r1, sides = 8, jitter = 0, seed = 0) {
  const { THREE } = api, d = p1.clone().sub(p0), len = d.length(); d.normalize();
  const t = Math.abs(d.z) < 0.9 ? new THREE.Vector3(0, 0, 1).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize(), b = d.clone().cross(t);
  const base = target.verts.length;
  for (const [c, r] of [[p0, r0], [p1, r1]]) for (let k = 0; k < sides; k++) {
    const a = k / sides * Math.PI * 2, j = 1 + jitter * noise2(c.x * 3 + k, c.y * 3 + c.z * 2, seed);
    target.verts.push(c.clone().addScaledVector(t, Math.cos(a) * r * j).addScaledVector(b, Math.sin(a) * r * j));
  }
  for (let k = 0; k < sides; k++) target.faces.push([base + k, base + (k + 1) % sides, base + sides + (k + 1) % sides, base + sides + k]);
  void len; return base;
}

/** Rüzgâr: mesh'in köşelerini ağırlıklarına göre salındırır. weights[i] 0 = sabit kök, 1 = uç. */
export function wind(api, mesh, weights, { strength = 0.05, freq = 1.3, dir = [1, 0.35], gust = 0.6, fps = null } = {}) {
  const o = mesh, F = fps || api.S.fps;
  const dl = Math.hypot(dir[0], dir[1]), dx = dir[0] / dl, dy = dir[1] / dl;
  api.onFrame(f => {
    const t = f / F;
    api.deform(o, (rest, out) => {
      for (let i = 0; i < rest.length; i++) {
        const w = weights[i], r = rest[i], v = out[i];
        if (!w) { v.copy(r); continue; }
        // Esinti cephesi araziyi dalga gibi geçer (çimen denizi etkisi) + yaprak başına titreşim
        const front = Math.sin(t * freq * 0.9 - (r.x * dx + r.y * dy) * 0.35) * 0.5 + 0.5;
        const g = 1 + gust * (front * front - 0.25);
        const flutter = Math.sin(t * freq * 6.3 + r.x * 3.1 + r.y * 2.7) * 0.25;
        const s = strength * w * (g + flutter) * (0.6 + 0.4 * Math.sin(t * freq * 2 + r.x * 0.7 + r.y * 0.5));
        v.set(r.x + dx * s, r.y + dy * s, r.z - Math.abs(s) * 0.35 * w);
      }
    });
  });
}

/* ---------------- Arazi ---------------- */
export function terrain(api, { size = 80, div = 120, height, name = 'Zemin', color = '#3b5a2c', rough = 1, sheen = 0.25, sheenColor = '#9bc27a', p = [0, 0, 0] } = {}) {
  const g = api.mesh('grid', { name, params: { size, xDiv: div, yDiv: div }, p, color, rough, sheen, sheenColor, smooth: true, castShadow: false });
  api.edit(g, pm => pm.verts.forEach(v => { v.z = height(v.x + p[0], v.y + p[1]); }));
  return g;
}

/* ---------------- Çimen ---------------- */
/**
 * Kıvrık, uca doğru incelen çimen yaprakları. Birkaç renk tonuna bölünür (tekrarı kırar).
 * area(rand) → [x,y]; height(x,y) arazi yüksekliği; exclude: [[x,y,r], …]
 */
export function grass(api, { count = 6000, area, height, exclude = [], blade = [0.12, 0.34], width = 0.018, colors = ['#4f7f36', '#5f8f3c', '#3f6b2e', '#7a9a45'], seed = 3, segments = 3, wind: W = { strength: 0.05 }, name = 'Çimen', rough = 0.7, sheen = 0.5, subsurface = 0.35, density = null } = {}) {
  const { THREE } = api, rand = rng(seed);
  const parts = colors.map(() => ({ pm: pmNew(api), w: [] }));
  for (let i = 0; i < count; i++) {
    const [x, y] = area(rand);
    if (excluded(x, y, exclude)) continue;
    if (density && rand() > density(x, y)) continue;
    const part = parts[Math.floor(rand() * parts.length)];
    const h = blade[0] + rand() * rand() * (blade[1] - blade[0]) * 1.4;
    const yaw = rand() * Math.PI * 2, lean = 0.15 + rand() * 0.55, ldir = rand() * Math.PI * 2;
    const ux = Math.cos(yaw), uy = Math.sin(yaw), lx = Math.cos(ldir), ly = Math.sin(ldir);
    const z0 = height(x, y) - 0.015, wd = width * (0.7 + rand() * 0.6);
    const pm = part.pm, b = pm.verts.length;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments, bend = lean * h * t * t, ww = wd * (1 - t * 0.85);
      const cx = x + lx * bend, cy = y + ly * bend, cz = z0 + h * t * (1 - 0.25 * lean * t);
      if (s < segments) { pm.verts.push(new THREE.Vector3(cx - ux * ww, cy - uy * ww, cz), new THREE.Vector3(cx + ux * ww, cy + uy * ww, cz)); part.w.push(t ** 1.6, t ** 1.6); }
      else { pm.verts.push(new THREE.Vector3(cx, cy, cz)); part.w.push(1); }
    }
    for (let s = 0; s < segments - 1; s++) { const k = b + s * 2; pm.faces.push([k, k + 1, k + 3, k + 2]); }
    const k = b + (segments - 1) * 2; pm.faces.push([k, k + 1, b + segments * 2]);
  }
  return parts.map((p, i) => {
    const m = api.meshFrom(p.pm, { name: `${name} ${i + 1}`, color: colors[i], rough, sheen, sheenColor: '#d8f0a0', subsurface, subsurfaceColor: '#a8e060', castShadow: false, smooth: false });
    if (W) wind(api, m, Float32Array.from(p.w), { ...W, freq: (W.freq ?? 1.3) * (0.9 + i * 0.07) });
    return m;
  });
}

/* ---------------- Çiçekler ---------------- */
export function flowers(api, { count = 120, area, height, exclude = [], colors = ['#f2d14a', '#f5f1ea', '#d977c4', '#6fa8ff'], seed = 9, size = 1, wind: W = { strength: 0.04 } } = {}) {
  const { THREE } = api, rand = rng(seed);
  const stems = pmNew(api), sw = [];
  const heads = colors.map(() => ({ pm: pmNew(api), w: [] })), cores = pmNew(api), cw = [];
  for (let i = 0; i < count; i++) {
    const [x, y] = area(rand);
    if (excluded(x, y, exclude)) continue;
    const z0 = height(x, y), h = (0.18 + rand() * 0.22) * size, lean = (rand() - 0.5) * 0.08, la = rand() * 6.28;
    const top = new THREE.Vector3(x + Math.cos(la) * lean, y + Math.sin(la) * lean, z0 + h);
    // Sap: ince üçgen prizma
    const b = stems.verts.length, r = 0.006 * size;
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283; stems.verts.push(new THREE.Vector3(x + Math.cos(a) * r, y + Math.sin(a) * r, z0 - 0.01)); sw.push(0); }
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283; stems.verts.push(new THREE.Vector3(top.x + Math.cos(a) * r * 0.6, top.y + Math.sin(a) * r * 0.6, top.z)); sw.push(1); }
    for (let k = 0; k < 3; k++) stems.faces.push([b + k, b + (k + 1) % 3, b + 3 + (k + 1) % 3, b + 3 + k]);
    // Taç yapraklar: 5–7 yaprak, hafif çanak biçimli
    const H = heads[Math.floor(rand() * heads.length)], n = 5 + Math.floor(rand() * 3), pr = (0.035 + rand() * 0.02) * size, rot = rand() * 6.28, tilt = 0.25 + rand() * 0.3;
    for (let k = 0; k < n; k++) {
      const a = rot + k / n * 6.283, ca = Math.cos(a), sa = Math.sin(a), q = H.pm.verts.length;
      const c = top, w = pr * 0.45;
      H.pm.verts.push(c.clone(),
        new THREE.Vector3(c.x + ca * pr * 0.5 - sa * w, c.y + sa * pr * 0.5 + ca * w, c.z + pr * tilt * 0.4),
        new THREE.Vector3(c.x + ca * pr, c.y + sa * pr, c.z + pr * tilt),
        new THREE.Vector3(c.x + ca * pr * 0.5 + sa * w, c.y + sa * pr * 0.5 - ca * w, c.z + pr * tilt * 0.4));
      H.w.push(1, 1, 1, 1);
      H.pm.faces.push([q, q + 1, q + 2, q + 3]);
    }
    const cb = addPrim(api, cores, 'uvsphere', { radius: 1, segments: 8, rings: 4 }, top.clone().add(new THREE.Vector3(0, 0, pr * 0.1)), new THREE.Vector3(pr * 0.3, pr * 0.3, pr * 0.18));
    for (let k = cb; k < cores.verts.length; k++) cw.push(1);
  }
  const out = [];
  const st = api.meshFrom(stems, { name: 'Çiçek Sapları', color: '#3f7a2c', rough: 0.7, castShadow: false });
  if (W) wind(api, st, Float32Array.from(sw), W); out.push(st);
  heads.forEach((H, i) => {
    if (!H.pm.verts.length) return;
    const m = api.meshFrom(H.pm, { name: `Çiçek ${i + 1}`, color: colors[i], rough: 0.55, sheen: 0.6, sheenColor: '#ffffff', subsurface: 0.5, subsurfaceColor: colors[i], castShadow: false });
    if (W) wind(api, m, Float32Array.from(H.w), W); out.push(m);
  });
  const co = api.meshFrom(cores, { name: 'Çiçek Göbekleri', color: '#e8a21c', rough: 0.8, smooth: true, castShadow: false });
  if (W) wind(api, co, Float32Array.from(cw), W); out.push(co);
  return out;
}

/* ---------------- Ağaçlar ---------------- */
/**
 * Dallı ağaç: incelen gövde, iki kademe dal, dal uçlarında yaprak kümeleri.
 * Gövde ve yapraklar ayrı PolyMesh'lere eklenir (bir ormanı tek seferde birleştirmek için).
 */
export function tree(api, trunkPM, leafPMs, { x, y, z, height = 6, radius = 0.25, seed = 1, leafSize = 1.2, style = 'yayvan' } = {}) {
  const { THREE } = api, V = (a, b, c) => new THREE.Vector3(a, b, c), rand = rng(seed);
  const leafPM = () => leafPMs[Math.floor(rand() * leafPMs.length)];
  const segs = 4; let pos = V(x, y, z - 0.2), dir = V((rand() - 0.5) * 0.15, (rand() - 0.5) * 0.15, 1).normalize(), r = radius;
  const segLen = height / segs;
  const tips = [];
  // Kök şişkinliği
  tube(api, trunkPM, V(x, y, z - 0.25), V(x, y, z + 0.45), radius * 1.9, radius, 10, 0.15, seed);
  for (let s = 0; s < segs; s++) {
    const r2 = r * 0.78, next = pos.clone().addScaledVector(dir, segLen);
    tube(api, trunkPM, pos.clone().addScaledVector(dir, -0.05), next, r, r2, 10, 0.06, s + seed);
    pos = next; r = r2;
    dir = dir.clone().add(V((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25, 0)).normalize();
    // Dallar (üst yarıda)
    if (s >= (style === 'yayvan' ? 1 : 0)) {
      const nb = style === 'yayvan' ? 2 + Math.floor(rand() * 2) : 3;
      for (let k = 0; k < nb; k++) {
        const az = rand() * Math.PI * 2, up = style === 'yayvan' ? 0.35 + rand() * 0.5 : 0.1;
        const bdir = V(Math.cos(az), Math.sin(az), up).normalize();
        const bl = (style === 'yayvan' ? 1.2 + rand() * 1.4 : 0.8 + rand() * 0.6) * (1 - s / (segs + 1) * 0.5) * height / 6;
        const tip = pos.clone().addScaledVector(bdir, bl);
        tube(api, trunkPM, pos.clone().addScaledVector(bdir, -r * 0.5), tip, r * 0.55, r * 0.18, 7);
        tips.push(tip);
        // İkinci kademe ince dallar
        for (let j = 0; j < 2; j++) {
          const d2 = bdir.clone().add(V((rand() - 0.5) * 1.2, (rand() - 0.5) * 1.2, rand() * 0.8)).normalize(), l2 = bl * 0.5;
          tube(api, trunkPM, tip, tip.clone().addScaledVector(d2, l2), r * 0.16, r * 0.05, 5);
          tips.push(tip.clone().addScaledVector(d2, l2));
        }
      }
    }
  }
  tips.push(pos);
  // Yaprak kümeleri: pürüzlü (gürültüyle bozulmuş) ikoküreler, dal uçlarında ve tepe çevresinde
  for (const t of tips) {
    const s = leafSize * (0.6 + rand() * 0.6) * height / 6;
    addPrim(api, leafPM(), 'icosphere', { radius: 1, subdivisions: 2 }, t.clone().add(V(0, 0, s * 0.3)), V(s, s, s * 0.8), { rotZ: rand() * 6, jitter: 0.22, seed: rand() * 100 });
  }
  return tips;
}

export function forest(api, { count = 30, area, height, exclude = [], seed = 21, heightRange = [5, 9], leafColors = ['#2f5a2a', '#3b6a2e', '#4a7832'], trunkColor = '#4a372a', style = 'yayvan', name = 'Orman', leafSize = 1.3 } = {}) {
  const rand = rng(seed), trunks = pmNew(api), leaves = leafColors.map(() => pmNew(api));
  const placed = [];
  for (let i = 0; i < count * 4 && placed.length < count; i++) {
    const [x, y] = area(rand);
    if (excluded(x, y, exclude) || placed.some(([px, py]) => Math.hypot(px - x, py - y) < 2.2)) continue;
    placed.push([x, y]);
    const h = heightRange[0] + rand() * (heightRange[1] - heightRange[0]);
    tree(api, trunks, leaves, { x, y, z: height(x, y), height: h, radius: 0.12 + h * 0.025, seed: Math.floor(rand() * 1e6), style, leafSize });
  }
  const out = [api.meshFrom(trunks, { name: `${name} Gövdeler`, color: trunkColor, rough: 0.95, smooth: true })];
  leaves.forEach((pm, i) => out.push(api.meshFrom(pm, { name: `${name} Yapraklar ${i + 1}`, color: leafColors[i], rough: 0.75, smooth: true, sheen: 0.4, sheenColor: '#b8e08a', subsurface: 0.45, subsurfaceColor: '#8fd05a' })));
  return { meshes: out, positions: placed };
}

/* ---------------- Kayalar, çakıl, yaprak döküntüsü ---------------- */
export function rocks(api, { count = 12, area, height, exclude = [], size = [0.2, 0.8], seed = 7, color = '#6b665e', moss = '#55763a', name = 'Kayalar' } = {}) {
  const { THREE } = api, rand = rng(seed), pm = pmNew(api), mossPM = pmNew(api);
  for (let i = 0; i < count; i++) {
    const [x, y] = area(rand);
    if (excluded(x, y, exclude)) continue;
    const s = size[0] + rand() ** 2 * (size[1] - size[0]);
    const pos = new THREE.Vector3(x, y, height(x, y) + s * 0.15), sc = new THREE.Vector3(s * (1 + rand() * 0.5), s, s * (0.55 + rand() * 0.3));
    addPrim(api, pm, 'icosphere', { radius: 1, subdivisions: 3 }, pos, sc, { rotZ: rand() * 6, jitter: 0.28, seed: rand() * 100 });
    // Üst yüzeyde yosun örtüsü: biraz büyütülmüş, yassı kopya
    if (rand() < 0.6) addPrim(api, mossPM, 'icosphere', { radius: 1, subdivisions: 2 }, pos.clone().add(new THREE.Vector3(0, 0, sc.z * 0.55)), new THREE.Vector3(sc.x * 0.75, sc.y * 0.75, sc.z * 0.35), { rotZ: rand() * 6, jitter: 0.3, seed: rand() * 100 });
  }
  const out = [api.meshFrom(pm, { name, color, rough: 0.92, smooth: true })];
  if (mossPM.verts.length) out.push(api.meshFrom(mossPM, { name: name + ' Yosun', color: moss, rough: 1, smooth: true, sheen: 0.8, sheenColor: '#b5d98a', castShadow: false }));
  return out;
}

export function litter(api, { count = 300, area, height, exclude = [], colors = ['#8a5a2b', '#a8742f', '#6e4a2a'], seed = 13, size = 0.05, name = 'Yaprak Döküntüsü' } = {}) {
  const { THREE } = api, rand = rng(seed), parts = colors.map(() => pmNew(api));
  for (let i = 0; i < count; i++) {
    const [x, y] = area(rand);
    if (excluded(x, y, exclude)) continue;
    const pm = parts[Math.floor(rand() * parts.length)], z = height(x, y) + 0.008, a = rand() * 6.28, s = size * (0.6 + rand() * 0.8);
    const ca = Math.cos(a), sa = Math.sin(a), b = pm.verts.length, curl = s * 0.25;
    pm.verts.push(new THREE.Vector3(x - ca * s, y - sa * s, z + curl), new THREE.Vector3(x - sa * s * 0.45, y + ca * s * 0.45, z),
      new THREE.Vector3(x + ca * s, y + sa * s, z + curl * 0.6), new THREE.Vector3(x + sa * s * 0.45, y - ca * s * 0.45, z));
    pm.faces.push([b, b + 1, b + 2, b + 3]);
  }
  return parts.map((pm, i) => api.meshFrom(pm, { name: `${name} ${i + 1}`, color: colors[i], rough: 0.8, castShadow: false }));
}

/* ---------------- Havada süzülen polen / toz ---------------- */
export function motes(api, { count = 120, center = [0, 0, 1.5], radius = 6, heightRange = 2.5, seed = 17, color = '#fff3c4', glow = 2, size = 0.012, drift = 0.15, fps = null, name = 'Polen' } = {}) {
  const { THREE } = api, rand = rng(seed), pm = pmNew(api), seeds = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * 6.28, r = Math.sqrt(rand()) * radius, p = new THREE.Vector3(center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, center[2] + (rand() - 0.5) * heightRange);
    const s = size * (0.5 + rand());
    const b = addPrim(api, pm, 'icosphere', { radius: 1, subdivisions: 1 }, p, new THREE.Vector3(s, s, s));
    seeds.push({ b, n: pm.verts.length - b, ph: rand() * 100 });
  }
  const m = api.meshFrom(pm, { name, color: '#000000', emissive: color, emissiveStrength: glow, castShadow: false });
  const F = fps || api.S.fps;
  api.onFrame(f => {
    const t = f / F;
    api.deform(m, (rest, out) => {
      for (const s of seeds) {
        const dx = Math.sin(t * 0.31 + s.ph) * drift + t * drift * 0.25, dy = Math.cos(t * 0.27 + s.ph * 1.3) * drift, dz = Math.sin(t * 0.5 + s.ph * 0.7) * drift * 0.6;
        for (let k = s.b; k < s.b + s.n; k++) out[k].set(rest[k].x + dx, rest[k].y + dy, rest[k].z + dz);
      }
    });
  });
  return m;
}
