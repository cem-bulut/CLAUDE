// Çokgen mesh veri yapısı: köşeler (Vector3) + yüzler (köşe indeks listeleri).
// Z ekseni yukarı (Blender düzeni). İlkel şekiller, düzenleyiciler (modifier) ve düzenleme işlemleri burada.
import * as THREE from 'three';

export class PolyMesh {
  constructor(verts = [], faces = []) {
    this.verts = verts;
    this.faces = faces;
  }
  clone() {
    return new PolyMesh(this.verts.map(v => v.clone()), this.faces.map(f => f.slice()));
  }
  toJSON() {
    const v = [];
    for (const p of this.verts) v.push(+p.x.toFixed(6), +p.y.toFixed(6), +p.z.toFixed(6));
    return { v, f: this.faces };
  }
  static fromJSON(o) {
    const verts = [];
    for (let i = 0; i < o.v.length; i += 3) verts.push(new THREE.Vector3(o.v[i], o.v[i + 1], o.v[i + 2]));
    return new PolyMesh(verts, o.f.map(f => f.slice()));
  }
  applyMatrix4(m) {
    for (const v of this.verts) v.applyMatrix4(m);
    if (m.determinant() < 0) for (const f of this.faces) f.reverse();
    return this;
  }
  faceNormal(f, target = new THREE.Vector3()) {
    // Newell yöntemi: çokgenler için kararlı normal
    target.set(0, 0, 0);
    for (let i = 0; i < f.length; i++) {
      const a = this.verts[f[i]], b = this.verts[f[(i + 1) % f.length]];
      target.x += (a.y - b.y) * (a.z + b.z);
      target.y += (a.z - b.z) * (a.x + b.x);
      target.z += (a.x - b.x) * (a.y + b.y);
    }
    return target;
  }
  faceCenter(f, target = new THREE.Vector3()) {
    target.set(0, 0, 0);
    for (const i of f) target.add(this.verts[i]);
    return target.divideScalar(f.length);
  }
  edges() {
    // Benzersiz kenarlar: [a, b] (a < b)
    const seen = new Set(), out = [];
    for (const f of this.faces) {
      for (let i = 0; i < f.length; i++) {
        let a = f[i], b = f[(i + 1) % f.length];
        if (a > b) [a, b] = [b, a];
        const k = a * 1048576 + b;
        if (!seen.has(k)) { seen.add(k); out.push([a, b]); }
      }
    }
    return out;
  }
  orientOutward(center = null) {
    // Dışbükey şekiller için yüzleri merkezden dışa çevir
    const c = center || this.verts.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(Math.max(1, this.verts.length));
    const n = new THREE.Vector3(), fc = new THREE.Vector3();
    for (const f of this.faces) {
      this.faceNormal(f, n);
      this.faceCenter(f, fc).sub(c);
      if (n.dot(fc) < 0) f.reverse();
    }
    return this;
  }
  removeUnusedVerts() {
    const used = new Int32Array(this.verts.length).fill(-1);
    const verts = [];
    for (const f of this.faces) for (const i of f) if (used[i] < 0) { used[i] = verts.length; verts.push(this.verts[i]); }
    this.faces = this.faces.map(f => f.map(i => used[i]));
    this.verts = verts;
    return used;
  }
}

/* ---------- İlkel şekiller ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const PRIMITIVES = {
  cube: { label: 'Küp', params: { size: 2 } },
  plane: { label: 'Düzlem', params: { size: 2 } },
  grid: { label: 'Izgara', params: { size: 2, xDiv: 10, yDiv: 10 } },
  circle: { label: 'Daire', params: { radius: 1, vertices: 32 } },
  uvsphere: { label: 'UV Küre', params: { radius: 1, segments: 32, rings: 16 } },
  icosphere: { label: 'İkoküre', params: { radius: 1, subdivisions: 2 } },
  cylinder: { label: 'Silindir', params: { radius: 1, depth: 2, vertices: 32 } },
  cone: { label: 'Koni', params: { radius: 1, depth: 2, vertices: 32 } },
  torus: { label: 'Simit', params: { major: 1, minor: 0.25, majorSeg: 48, minorSeg: 12 } },
};

export const PARAM_LABELS = {
  size: 'Boyut', xDiv: 'X bölüm', yDiv: 'Y bölüm', radius: 'Yarıçap', vertices: 'Köşe sayısı',
  segments: 'Dilim', rings: 'Halka', subdivisions: 'Bölümleme', depth: 'Derinlik',
  major: 'Ana yarıçap', minor: 'Kesit yarıçapı', majorSeg: 'Ana dilim', minorSeg: 'Kesit dilimi',
};

export function makePrimitive(type, p = {}) {
  p = { ...PRIMITIVES[type].params, ...p };
  const int = (x, min) => Math.max(min, Math.round(x));
  switch (type) {
    case 'cube': {
      const s = p.size / 2;
      const verts = [V(-s, -s, -s), V(s, -s, -s), V(s, s, -s), V(-s, s, -s), V(-s, -s, s), V(s, -s, s), V(s, s, s), V(-s, s, s)];
      return new PolyMesh(verts, [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
    }
    case 'plane': {
      const s = p.size / 2;
      return new PolyMesh([V(-s, -s, 0), V(s, -s, 0), V(s, s, 0), V(-s, s, 0)], [[0, 1, 2, 3]]);
    }
    case 'grid': {
      const nx = int(p.xDiv, 1), ny = int(p.yDiv, 1), s = p.size / 2, verts = [], faces = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) verts.push(V(-s + (2 * s * i) / nx, -s + (2 * s * j) / ny, 0));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        faces.push([a, a + 1, a + nx + 2, a + nx + 1]);
      }
      return new PolyMesh(verts, faces);
    }
    case 'circle': {
      const n = int(p.vertices, 3), verts = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; verts.push(V(Math.cos(a) * p.radius, Math.sin(a) * p.radius, 0)); }
      return new PolyMesh(verts, [verts.map((_, i) => i)]);
    }
    case 'uvsphere': {
      const seg = int(p.segments, 3), rings = int(p.rings, 2), r = p.radius;
      const verts = [V(0, 0, r)], faces = [];
      for (let i = 1; i < rings; i++) {
        const th = (i * Math.PI) / rings;
        for (let j = 0; j < seg; j++) {
          const ph = (j / seg) * Math.PI * 2;
          verts.push(V(r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th)));
        }
      }
      const bottom = verts.length; verts.push(V(0, 0, -r));
      const idx = (i, j) => 1 + (i - 1) * seg + (j % seg);
      for (let j = 0; j < seg; j++) faces.push([0, idx(1, j), idx(1, j + 1)]);
      for (let i = 1; i < rings - 1; i++) for (let j = 0; j < seg; j++) faces.push([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)]);
      for (let j = 0; j < seg; j++) faces.push([idx(rings - 1, j), bottom, idx(rings - 1, j + 1)]);
      return new PolyMesh(verts, faces).orientOutward(V(0, 0, 0));
    }
    case 'icosphere': {
      const t = (1 + Math.sqrt(5)) / 2;
      let verts = [V(-1, t, 0), V(1, t, 0), V(-1, -t, 0), V(1, -t, 0), V(0, -1, t), V(0, 1, t), V(0, -1, -t), V(0, 1, -t), V(t, 0, -1), V(t, 0, 1), V(-t, 0, -1), V(-t, 0, 1)].map(v => v.normalize());
      let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      for (let s = 0; s < int(p.subdivisions, 0) && s < 6; s++) {
        const cache = new Map(), nf = [];
        const mid = (a, b) => {
          const k = a < b ? a + '_' + b : b + '_' + a;
          if (!cache.has(k)) { cache.set(k, verts.length); verts.push(verts[a].clone().add(verts[b]).normalize()); }
          return cache.get(k);
        };
        for (const [a, b, c] of faces) {
          const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
          nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
        }
        faces = nf;
      }
      verts = verts.map(v => v.multiplyScalar(p.radius));
      return new PolyMesh(verts, faces).orientOutward(V(0, 0, 0));
    }
    case 'cylinder':
    case 'cone': {
      const n = int(p.vertices, 3), h = p.depth / 2, verts = [], faces = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; verts.push(V(Math.cos(a) * p.radius, Math.sin(a) * p.radius, -h)); }
      if (type === 'cylinder') {
        for (let i = 0; i < n; i++) verts.push(V(verts[i].x, verts[i].y, h));
        for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
        faces.push(verts.slice(n).map((_, i) => n + i));
      } else {
        verts.push(V(0, 0, h));
        for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n]);
      }
      faces.push([...Array(n).keys()]);
      return new PolyMesh(verts, faces).orientOutward(V(0, 0, 0));
    }
    case 'torus': {
      const M = int(p.majorSeg, 3), m = int(p.minorSeg, 3), verts = [], faces = [];
      for (let i = 0; i < M; i++) {
        const u = (i / M) * Math.PI * 2;
        for (let j = 0; j < m; j++) {
          const v = (j / m) * Math.PI * 2, rr = p.major + p.minor * Math.cos(v);
          verts.push(V(rr * Math.cos(u), rr * Math.sin(u), p.minor * Math.sin(v)));
        }
      }
      const id = (i, j) => (i % M) * m + (j % m);
      for (let i = 0; i < M; i++) for (let j = 0; j < m; j++) faces.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
      const pm = new PolyMesh(verts, faces);
      // Her yüzü kendi tüp merkezinden dışa çevir
      const n = new THREE.Vector3(), c = new THREE.Vector3();
      for (const f of pm.faces) {
        pm.faceNormal(f, n); pm.faceCenter(f, c);
        const ring = V(c.x, c.y, 0).setLength(p.major);
        if (n.dot(c.sub(ring)) < 0) f.reverse();
      }
      return pm;
    }
  }
  throw new Error('Bilinmeyen ilkel: ' + type);
}

/* ---------- Düzenleyiciler (modifier) ---------- */
export const MODIFIERS = {
  subsurf: { label: 'Yüzey Bölümleme', defaults: { levels: 1 } },
  mirror: { label: 'Ayna', defaults: { axis: 'x', merge: true } },
  array: { label: 'Dizi', defaults: { count: 3, ox: 1.1, oy: 0, oz: 0 } },
  solidify: { label: 'Kalınlaştır', defaults: { thickness: 0.1 } },
};

export function catmullClark(pm) {
  const V0 = pm.verts, F = pm.faces;
  const facePts = F.map(f => pm.faceCenter(f));
  const edgeMap = new Map();
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);
  F.forEach((f, fi) => {
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], k = key(a, b);
      let e = edgeMap.get(k);
      if (!e) { e = { a, b, faces: [] }; edgeMap.set(k, e); }
      e.faces.push(fi);
    }
  });
  const verts = [];
  // Yeni köşe konumları
  const vFaces = V0.map(() => []), vEdges = V0.map(() => []);
  F.forEach((f, fi) => f.forEach(i => vFaces[i].push(fi)));
  for (const e of edgeMap.values()) { vEdges[e.a].push(e); vEdges[e.b].push(e); }
  for (let i = 0; i < V0.length; i++) {
    const P = V0[i], bnd = vEdges[i].filter(e => e.faces.length === 1);
    if (bnd.length >= 2) {
      const s = P.clone().multiplyScalar(6);
      for (const e of bnd.slice(0, 2)) s.add(V0[e.a === i ? e.b : e.a]);
      verts.push(s.divideScalar(8));
    } else if (vFaces[i].length === 0 || bnd.length === 1) {
      verts.push(P.clone());
    } else {
      const n = vFaces[i].length;
      const Fa = new THREE.Vector3(); vFaces[i].forEach(fi => Fa.add(facePts[fi])); Fa.divideScalar(n);
      const R = new THREE.Vector3(); vEdges[i].forEach(e => R.add(V0[e.a]).add(V0[e.b])); R.divideScalar(vEdges[i].length * 2);
      verts.push(Fa.add(R.multiplyScalar(2)).add(P.clone().multiplyScalar(n - 3)).divideScalar(n));
    }
  }
  const fBase = verts.length;
  facePts.forEach(p => verts.push(p.clone()));
  for (const e of edgeMap.values()) {
    e.idx = verts.length;
    const p = V0[e.a].clone().add(V0[e.b]);
    if (e.faces.length === 2) verts.push(p.add(facePts[e.faces[0]]).add(facePts[e.faces[1]]).divideScalar(4));
    else verts.push(p.divideScalar(2));
  }
  const faces = [];
  F.forEach((f, fi) => {
    const n = f.length;
    for (let i = 0; i < n; i++) {
      const prev = f[(i + n - 1) % n], cur = f[i], next = f[(i + 1) % n];
      faces.push([cur, edgeMap.get(key(cur, next)).idx, fBase + fi, edgeMap.get(key(prev, cur)).idx]);
    }
  });
  return new PolyMesh(verts, faces);
}

function mirrorMesh(pm, axis, merge) {
  const ax = { x: 'x', y: 'y', z: 'z' }[axis] || 'x';
  const n = pm.verts.length, verts = pm.verts.map(v => v.clone()), map = [];
  for (let i = 0; i < n; i++) {
    if (merge && Math.abs(pm.verts[i][ax]) < 1e-4) { map.push(i); continue; }
    const v = pm.verts[i].clone(); v[ax] = -v[ax];
    map.push(verts.length); verts.push(v);
  }
  const faces = pm.faces.map(f => f.slice());
  for (const f of pm.faces) faces.push(f.map(i => map[i]).reverse());
  return new PolyMesh(verts, faces);
}

function arrayMesh(pm, count, off) {
  const box = new THREE.Box3().setFromPoints(pm.verts), size = box.getSize(new THREE.Vector3());
  const step = new THREE.Vector3(off.x * size.x, off.y * size.y, off.z * size.z);
  const verts = [], faces = [];
  for (let c = 0; c < Math.max(1, Math.round(count)); c++) {
    const base = verts.length, d = step.clone().multiplyScalar(c);
    pm.verts.forEach(v => verts.push(v.clone().add(d)));
    pm.faces.forEach(f => faces.push(f.map(i => i + base)));
  }
  return new PolyMesh(verts, faces);
}

function solidifyMesh(pm, t) {
  const vn = vertexNormals(pm), n = pm.verts.length;
  const verts = pm.verts.map(v => v.clone());
  pm.verts.forEach((v, i) => verts.push(v.clone().addScaledVector(vn[i], -t)));
  const faces = pm.faces.map(f => f.slice());
  pm.faces.forEach(f => faces.push(f.map(i => i + n).reverse()));
  // Açık kenarlara yan duvar
  const cnt = new Map();
  for (const f of pm.faces) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length];
    cnt.set(a + '_' + b, true);
  }
  for (const f of pm.faces) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length];
    if (!cnt.has(b + '_' + a)) faces.push([b, a, a + n, b + n]);
  }
  return new PolyMesh(verts, faces);
}

export function applyModifiers(pm, mods) {
  let out = pm;
  for (const m of mods || []) {
    if (m.enabled === false) continue;
    if (m.type === 'subsurf') for (let i = 0; i < Math.min(4, Math.max(0, Math.round(m.levels))); i++) out = catmullClark(out);
    else if (m.type === 'mirror') out = mirrorMesh(out, m.axis, m.merge);
    else if (m.type === 'array') out = arrayMesh(out, m.count, { x: m.ox, y: m.oy, z: m.oz });
    else if (m.type === 'solidify') out = solidifyMesh(out, m.thickness);
  }
  return out;
}

/* ---------- Geometri dönüştürme ---------- */
export function vertexNormals(pm) {
  const vn = pm.verts.map(() => new THREE.Vector3()), n = new THREE.Vector3();
  for (const f of pm.faces) { pm.faceNormal(f, n); for (const i of f) vn[i].add(n); }
  return vn.map(v => (v.lengthSq() > 0 ? v.normalize() : v.set(0, 0, 1)));
}

export function toGeometry(pm, smooth) {
  const pos = [], nor = [], faceOfTri = [];
  const vn = smooth ? vertexNormals(pm) : null, n = new THREE.Vector3();
  pm.faces.forEach((f, fi) => {
    if (f.length < 3) return;
    if (!smooth) pm.faceNormal(f, n).normalize();
    for (let i = 1; i < f.length - 1; i++) {
      for (const k of [f[0], f[i], f[i + 1]]) {
        const p = pm.verts[k]; pos.push(p.x, p.y, p.z);
        const nn = smooth ? vn[k] : n; nor.push(nn.x, nn.y, nn.z);
      }
      faceOfTri.push(fi);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.userData.faceOfTri = faceOfTri;
  g.computeBoundingSphere();
  return g;
}

export function edgesGeometry(pm) {
  const pos = [];
  for (const [a, b] of pm.edges()) { const p = pm.verts[a], q = pm.verts[b]; pos.push(p.x, p.y, p.z, q.x, q.y, q.z); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

// Üçgen BufferGeometry -> PolyMesh (aynı konumdaki köşeler birleştirilir)
export function fromBufferGeometry(geo, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pa = g.attributes.position, verts = [], map = new Map(), faces = [];
  const v = new THREE.Vector3();
  const idx = () => {
    const k = v.x.toFixed(5) + ',' + v.y.toFixed(5) + ',' + v.z.toFixed(5);
    if (!map.has(k)) { map.set(k, verts.length); verts.push(v.clone()); }
    return map.get(k);
  };
  for (let i = 0; i + 2 < pa.count; i += 3) {
    const tri = [];
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pa, i + k); if (matrix) v.applyMatrix4(matrix); tri.push(idx()); }
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) faces.push(tri);
  }
  return new PolyMesh(verts, faces);
}

/* ---------- Düzenleme modu işlemleri (seçim = köşe indeksleri kümesi) ---------- */
export function selectedFaces(pm, sel) {
  const out = [];
  pm.faces.forEach((f, i) => { if (f.every(k => sel.has(k))) out.push(i); });
  return out;
}
export function selectedEdges(pm, sel) {
  return pm.edges().filter(([a, b]) => sel.has(a) && sel.has(b));
}

// Bölge ekstrüzyonu. Yeni seçimi ve önerilen hareket yönünü döndürür.
export function extrude(pm, sel) {
  const fIdx = selectedFaces(pm, sel);
  const newSel = new Set(), dir = new THREE.Vector3();
  if (fIdx.length) {
    const fset = new Set(fIdx), directed = new Set();
    for (const fi of fIdx) { const f = pm.faces[fi]; for (let i = 0; i < f.length; i++) directed.add(f[i] + '_' + f[(i + 1) % f.length]); }
    const map = new Map();
    const dup = i => { if (!map.has(i)) { map.set(i, pm.verts.length); pm.verts.push(pm.verts[i].clone()); } return map.get(i); };
    const n = new THREE.Vector3();
    const sides = [];
    for (const fi of fIdx) {
      const f = pm.faces[fi];
      dir.add(pm.faceNormal(f, n));
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        if (!directed.has(b + '_' + a)) sides.push([a, b]);
      }
    }
    for (const fi of fset) pm.faces[fi] = pm.faces[fi].map(dup);
    for (const [a, b] of sides) pm.faces.push([a, b, dup(b), dup(a)]);
    for (const v of map.values()) newSel.add(v);
  } else {
    const edges = selectedEdges(pm, sel);
    if (!edges.length) return null;
    const map = new Map();
    const dup = i => { if (!map.has(i)) { map.set(i, pm.verts.length); pm.verts.push(pm.verts[i].clone()); } return map.get(i); };
    for (const [a0, b0] of edges) {
      // Kenarın komşu yüzdeki yönünü bul, ters sırayla duvar ör
      let a = a0, b = b0;
      for (const f of pm.faces) {
        const i = f.indexOf(a0);
        if (i >= 0 && f[(i + 1) % f.length] === b0) { a = a0; b = b0; break; }
        if (i >= 0 && f[(i + f.length - 1) % f.length] === b0) { a = b0; b = a0; break; }
      }
      pm.faces.push([b, a, dup(a), dup(b)]);
    }
    for (const v of map.values()) newSel.add(v);
  }
  return { sel: newSel, dir: dir.lengthSq() > 1e-12 ? dir.normalize() : null };
}

export function deleteVerts(pm, sel) {
  pm.faces = pm.faces.filter(f => !f.some(i => sel.has(i)));
  pm.removeUnusedVerts();
}
export function deleteFacesOnly(pm, sel) {
  const fs = new Set(selectedFaces(pm, sel));
  pm.faces = pm.faces.filter((_, i) => !fs.has(i));
  pm.removeUnusedVerts();
}

export function fillFace(pm, sel) {
  const ids = [...sel];
  if (ids.length < 3) return false;
  const c = new THREE.Vector3(); ids.forEach(i => c.add(pm.verts[i])); c.divideScalar(ids.length);
  // Düzlem normali: en büyük çapraz çarpım
  const n = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < ids.length; i++) {
    const a = pm.verts[ids[i]].clone().sub(c), b = pm.verts[ids[(i + 1) % ids.length]].clone().sub(c);
    t.crossVectors(a, b); if (t.dot(n) < 0) t.negate(); n.add(t);
  }
  if (n.lengthSq() < 1e-12) return false;
  n.normalize();
  const u = Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1).cross(n).normalize() : new THREE.Vector3(1, 0, 0).cross(n).normalize();
  const w = n.clone().cross(u);
  ids.sort((i, j) => {
    const a = pm.verts[i].clone().sub(c), b = pm.verts[j].clone().sub(c);
    return Math.atan2(a.dot(w), a.dot(u)) - Math.atan2(b.dot(w), b.dot(u));
  });
  // Mesh merkezinden dışa bakacak şekilde
  const mc = new THREE.Vector3(); pm.verts.forEach(v => mc.add(v)); mc.divideScalar(pm.verts.length);
  if (n.dot(c.clone().sub(mc)) < 0) ids.reverse();
  pm.faces.push(ids);
  return true;
}

export function mergeAtCenter(pm, sel) {
  const ids = [...sel];
  if (ids.length < 2) return null;
  const c = new THREE.Vector3(); ids.forEach(i => c.add(pm.verts[i])); c.divideScalar(ids.length);
  const keep = ids[0];
  pm.verts[keep].copy(c);
  const remap = i => (sel.has(i) ? keep : i);
  pm.faces = pm.faces.map(f => {
    const out = [];
    for (const i of f.map(remap)) if (out[out.length - 1] !== i) out.push(i);
    if (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
    return out;
  }).filter(f => f.length >= 3);
  const map = pm.removeUnusedVerts();
  return map[keep];
}

export function flipNormals(pm, sel) {
  const fs = sel ? new Set(selectedFaces(pm, sel)) : null;
  pm.faces.forEach((f, i) => { if (!fs || fs.has(i)) f.reverse(); });
}

export function selectLinked(pm, sel) {
  const adj = pm.verts.map(() => []);
  for (const [a, b] of pm.edges()) { adj[a].push(b); adj[b].push(a); }
  const out = new Set(sel), stack = [...sel];
  while (stack.length) { const v = stack.pop(); for (const w of adj[v]) if (!out.has(w)) { out.add(w); stack.push(w); } }
  return out;
}

// Seçili yüzleri ortadan böl (her yüz merkez + kenar ortaları ile 4'e ayrılır)
export function subdivideSelected(pm, sel) {
  const fIdx = new Set(selectedFaces(pm, sel));
  if (!fIdx.size) return sel;
  const mids = new Map(), out = new Set(sel);
  const mid = (a, b) => {
    const k = a < b ? a + '_' + b : b + '_' + a;
    if (!mids.has(k)) { mids.set(k, pm.verts.length); pm.verts.push(pm.verts[a].clone().add(pm.verts[b]).multiplyScalar(0.5)); out.add(mids.get(k)); }
    return mids.get(k);
  };
  const faces = [];
  pm.faces.forEach((f, fi) => {
    if (!fIdx.has(fi)) return;
    const n = f.length, c = pm.verts.length; pm.verts.push(pm.faceCenter(f)); out.add(c);
    for (let i = 0; i < n; i++) faces.push([f[i], mid(f[i], f[(i + 1) % n]), c, mid(f[(i + n - 1) % n], f[i])]);
  });
  // Komşu yüzlerde yeni kenar ortası köşelerini ekle (T-bağlantı oluşmasın)
  const rest = [];
  pm.faces.forEach((f, fi) => {
    if (fIdx.has(fi)) return;
    const nf = [];
    for (let i = 0; i < f.length; i++) {
      nf.push(f[i]);
      const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + '_' + b : b + '_' + a;
      if (mids.has(k)) nf.push(mids.get(k));
    }
    rest.push(nf);
  });
  pm.faces = rest.concat(faces);
  return out;
}

// Yüz içe kaydırma (inset, tekil yüzler)
export function insetFaces(pm, sel, amount = 0.2) {
  const fIdx = selectedFaces(pm, sel);
  const out = new Set();
  for (const fi of fIdx) {
    const f = pm.faces[fi], c = pm.faceCenter(f), inner = [];
    for (const i of f) { inner.push(pm.verts.length); pm.verts.push(pm.verts[i].clone().lerp(c, amount)); }
    pm.faces[fi] = inner;
    for (let i = 0; i < f.length; i++) { const j = (i + 1) % f.length; pm.faces.push([f[i], f[j], inner[j], inner[i]]); }
    inner.forEach(i => out.add(i));
  }
  return out;
}
