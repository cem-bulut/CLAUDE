// Mekanizma kiti: çalışan makine düzenekleri (piston-krank, dişli, zincir, akış noktaları) için yardımcılar.
// Tüm parçalar three.js geometrisiyle ham ağ (api.raw) olarak kurulur; hareket onFrame içinde doğrudan
// konum/dönüş atanarak yapılır (anahtar kare yok, kesirli karelerde de doğru).
//
//   const K = kit(api, kök);
//   const krank = K.spinner([x,y,z], 'y');          // yerel z ekseni = dönme ekseni
//   K.gear({ teeth: 24, r: 0.1, w: 0.02, parent: krank });
//   const biyel = K.rod(0.012, 'steel');  biyel.set(a, b);
//   const akış = K.flow(noktalar, { n: 40, color: '#58dcff' });  akış.update(t);

/** Ortak malzemeler (teknik çizim paleti) */
export const MATS = {
  steel: { color: '#a9b1ba', metal: 1, rough: 0.28 },
  bright: { color: '#d9dde2', metal: 1, rough: 0.16 },
  dark: { color: '#3b4048', metal: 0.7, rough: 0.42 },
  black: { color: '#1b1d21', metal: 0.3, rough: 0.55 },
  brass: { color: '#c9993f', metal: 1, rough: 0.25 },
  copper: { color: '#b8703c', metal: 1, rough: 0.3 },
  iron: { color: '#4a4b4e', metal: 0.8, rough: 0.5 },
  wood: { color: '#7a4a24', rough: 0.6 },
  red: { color: '#b3261e', metal: 0.3, rough: 0.35, clearcoat: 0.6 },
  blue: { color: '#2f6fb3', metal: 0.3, rough: 0.35, clearcoat: 0.6 },
  green: { color: '#3c8f5a', metal: 0.2, rough: 0.4 },
  rubber: { color: '#151515', rough: 0.8, specular: 0.3 },
  sleeve: { color: '#9cc3e6', metal: 0, rough: 0.12, opacity: 0.22, clearcoat: 1, specular: 1 },
  cell: { color: '#2b3340', metal: 0.4, rough: 0.35 },
  coil: { color: '#c27a3a', metal: 1, rough: 0.3 },
};
/** Işıyan (toplamalı) malzemeler: renk → {emissive, blend: add} */
export const glowMat = (color, s = 2, o = {}) => ({ color: '#000000', emissive: color, emissiveStrength: s, rough: 1, opacity: 0.999, blend: 'add', specular: 0.02, ...o });

export function kit(api, root) {
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Z = V(0, 0, 1);
  const AX = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) };
  const toV = a => a?.isVector3 ? a : Array.isArray(a) ? V(...a) : AX[a] || V(0, 0, 1);
  const matOf = m => typeof m === 'string' ? MATS[m] : m;
  let nid = 0;
  const hooks = [];

  /** Ham ağ ekle. geo yerel z ekseni boyunca kurulmuş olmalı; axis bu ekseni nereye çevireceğini söyler. */
  const add = (geo, mat, o = {}) => {
    if (o.axis && o.axis !== 'z') geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, toV(o.axis).clone().normalize()));
    geo.computeVertexNormals?.();
    const m = matOf(mat) || {};
    const obj = api.raw(geo, { name: o.name || `mek ${nid++}`, parent: o.parent || root, castShadow: o.cast ?? !(m.opacity < 1), ...m });
    if (o.p) obj.position.copy(toV(o.p));
    if (o.rot) obj.rotation.set(...o.rot.map(d => d * Math.PI / 180));
    if (o.s != null) typeof o.s === 'number' ? obj.scale.setScalar(o.s) : obj.scale.fromArray(o.s);
    if (o.visible === false) obj.visible = false;
    if (o.noCull) obj.frustumCulled = false;
    return obj;
  };
  const cylGeo = (r, len, seg = 32, r2 = r, open = false) => new THREE.CylinderGeometry(r2, r, len, seg, 1, open).rotateX(Math.PI / 2);

  const K = {
    THREE, V, add, root, hooks,
    /** Silindir (eksen boyunca ortalanmış) */
    cyl(r, len, mat, o = {}) { return add(cylGeo(r, len, o.seg || 32, o.r2 ?? r, o.open), mat, o); },
    box(sx, sy, sz, mat, o = {}) { return add(new THREE.BoxGeometry(sx, sy, sz), mat, { axis: 'z', ...o }); },
    sphere(r, mat, o = {}) { return add(new THREE.SphereGeometry(r, o.seg || 24, Math.max(8, (o.seg || 24) >> 1)), mat, o); },
    torus(R, r, mat, o = {}) { return add(new THREE.TorusGeometry(R, r, o.rseg || 12, o.seg || 48, o.arc || Math.PI * 2), mat, o); },
    cone(r, len, mat, o = {}) { return add(new THREE.ConeGeometry(r, len, o.seg || 24, 1, o.open).rotateX(Math.PI / 2), mat, o); },
    /** İki nokta arasında sabit çubuk */
    bar(a, b, r, mat, o = {}) {
      a = toV(a); b = toV(b); const d = b.clone().sub(a), L = d.length();
      const g = cylGeo(r, L, o.seg || 16, o.r2 ?? r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, d.normalize())).translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
      return add(g, mat, { ...o, axis: 'z' });
    },
    /** Hareketli çubuk (biyel, piston kolu): rod.set(a, b) her karede */
    rod(r, mat, o = {}) {
      const obj = add(cylGeo(r, 1, o.seg || 16), mat, o);
      const q = new THREE.Quaternion(), d = V();
      obj.set = (a, b) => {
        a = toV(a); b = toV(b); d.copy(b).sub(a); const L = Math.max(1e-6, d.length());
        obj.position.copy(a).add(b).multiplyScalar(0.5);
        obj.quaternion.copy(q.setFromUnitVectors(Z, d.multiplyScalar(1 / L)));
        obj.scale.set(1, 1, L);
      };
      return obj;
    },
    /** Dönen pivot: yerel z = eksen. pivot.spin(açı radyan) */
    spinner(p, axis = 'z', o = {}) {
      const obj = api.empty({ name: o.name || `mil ${nid++}`, parent: o.parent || root });
      obj.position.copy(toV(p));
      const base = new THREE.Quaternion().setFromUnitVectors(Z, toV(axis).clone().normalize());
      if (o.twist) base.multiply(new THREE.Quaternion().setFromAxisAngle(Z, o.twist));
      obj.quaternion.copy(base);
      const qz = new THREE.Quaternion();
      obj.spin = a => { obj.quaternion.copy(base).multiply(qz.setFromAxisAngle(Z, a)); };
      return obj;
    },
    /** Düz dişli (yerel z ekseninde, merkezde). teeth, r (bölüm yarıçapı), w (genişlik), hole */
    gearGeo({ teeth = 20, r = 0.1, w = 0.02, depth, hole = 0, internal = false, rim = 0 }) {
      const td = depth ?? Math.min(r * 0.2, (2 * Math.PI * r / teeth) * 0.55);
      const s = new THREE.Shape(), N = teeth * 8;
      const prof = (i) => {
        const a = (i / N) * Math.PI * 2, u = ((i / 8) % 1);
        // yamuk diş: 0–0.15 çıkış, 0.15–0.45 tepe, 0.45–0.6 iniş, kalan dip
        const k = u < 0.15 ? u / 0.15 : u < 0.45 ? 1 : u < 0.6 ? 1 - (u - 0.45) / 0.15 : 0;
        const rr = internal ? r + td * 0.5 - k * td : r - td * 0.5 + k * td;
        return [Math.cos(a) * rr, Math.sin(a) * rr];
      };
      if (internal) {
        const R = r + td * 0.5 + (rim || r * 0.12);
        for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; i ? s.lineTo(Math.cos(a) * R, Math.sin(a) * R) : s.moveTo(R, 0); }
        const h = new THREE.Path(); for (let i = N; i >= 0; i--) { const [x, y] = prof(i); i === N ? h.moveTo(x, y) : h.lineTo(x, y); }
        s.holes.push(h);
      } else {
        for (let i = 0; i <= N; i++) { const [x, y] = prof(i); i ? s.lineTo(x, y) : s.moveTo(x, y); }
        if (hole > 0) { const h = new THREE.Path(); for (let i = 48; i >= 0; i--) { const a = i / 48 * Math.PI * 2; i === 48 ? h.moveTo(hole, 0) : h.lineTo(Math.cos(a) * hole, Math.sin(a) * hole); } s.holes.push(h); }
      }
      return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: w * 0.08, bevelSize: td * 0.12, bevelSegments: 1, curveSegments: 4 }).translate(0, 0, -w / 2);
    },
    gear(o) { return add(K.gearGeo(o), o.mat || 'steel', o); },
    /** Konik dişli (basit): kesik koni + dişler */
    bevel({ teeth = 16, r = 0.08, w = 0.03, mat = 'steel', ...o }) {
      const g = K.gearGeo({ teeth, r, w });
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i), k = 1 - (z / w + 0.5) * 0.35; pos.setX(i, pos.getX(i) * k); pos.setY(i, pos.getY(i) * k); }
      return add(g, mat, o);
    },
    /** Boru: noktalar boyunca */
    tube(pts, r, mat, o = {}) {
      const c = new THREE.CatmullRomCurve3(pts.map(toV), !!o.closed, 'centripetal');
      return add(new THREE.TubeGeometry(c, o.seg || Math.max(16, pts.length * 12), r, o.rseg || 10, !!o.closed), mat, { ...o, axis: 'z' });
    },
    /** Zincir / kayış: kapalı yol boyunca kayan baklalar. update(s) s = katedilen yol (m) */
    chain(pts, { link = 0.025, r = 0.006, mat = 'dark', closed = true, parent } = {}) {
      const c = new THREE.CatmullRomCurve3(pts.map(toV), closed, 'centripetal');
      const L = c.getLength(), n = Math.max(4, Math.round(L / link));
      const unit = new THREE.BoxGeometry(link * 0.8, r * 2, r * 2);
      const base = unit.attributes.position.array, idx = unit.index.array, nv = base.length / 3;
      const P = new Float32Array(nv * 3 * n), I = [];
      for (let k = 0; k < n; k++) for (const j of idx) I.push(j + k * nv);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(I);
      const obj = add(geo, mat, { parent, noCull: true, axis: 'z' });
      const t = V(), p = V(), m = new THREE.Matrix4(), xa = V(), ya = V(), za = V(), up = V(0, 0, 1), b = V();
      obj.update = s => {
        for (let k = 0; k < n; k++) {
          const u = (((k / n + s / L) % 1) + 1) % 1;
          c.getPointAt(u, p); c.getTangentAt(u, xa);
          ya.crossVectors(up, xa); if (ya.lengthSq() < 1e-6) ya.set(0, 1, 0); ya.normalize(); za.crossVectors(xa, ya);
          m.makeBasis(xa, ya, za).setPosition(p);
          for (let j = 0; j < nv; j++) { b.fromArray(base, j * 3).applyMatrix4(m); b.toArray(P, (k * nv + j) * 3); }
        }
        geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
      };
      obj.update(0);
      return obj;
    },
    /** Akış noktaları: yol boyunca kayan ışıyan damlalar. update(s) s = katedilen yol; setColor, alpha */
    flow(pts, { n = 30, r = 0.012, color = '#58dcff', strength = 2.5, closed = false, parent, stretch = 1.6 } = {}) {
      const c = new THREE.CatmullRomCurve3(pts.map(toV), closed, 'centripetal');
      const L = c.getLength();
      const unit = new THREE.SphereGeometry(1, 8, 6).scale(stretch, 1, 1);
      const base = unit.attributes.position.array, idx = unit.index.array, nv = base.length / 3;
      const P = new Float32Array(nv * 3 * n), I = [];
      for (let k = 0; k < n; k++) for (const j of idx) I.push(j + k * nv);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(I);
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.length), 3));
      const obj = add(geo, glowMat(color, strength), { parent, noCull: true, cast: false, axis: 'z' });
      obj.geometry = obj.geometry || geo;
      const p = V(), xa = V(), ya = V(), za = V(), up = V(0, 0, 1), m = new THREE.Matrix4(), b = V();
      obj.L = L;
      obj.update = (s, { fill = 1, scale = 1 } = {}) => {
        for (let k = 0; k < n; k++) {
          let u = k / n + s / L; u = closed ? ((u % 1) + 1) % 1 : ((u % 1) + 1) % 1;
          const vis = (k / n) < fill ? 1 : 0;
          // açık yolda uçlarda söner
          const e = closed ? 1 : Math.min(1, u / 0.06, (1 - u) / 0.06);
          const sc = r * scale * vis * Math.max(0, e);
          c.getPointAt(u, p); c.getTangentAt(u, xa);
          ya.crossVectors(up, xa); if (ya.lengthSq() < 1e-6) ya.set(0, 1, 0); ya.normalize(); za.crossVectors(xa, ya);
          m.makeBasis(xa.multiplyScalar(sc), ya.multiplyScalar(sc), za.multiplyScalar(sc)).setPosition(p);
          for (let j = 0; j < nv; j++) { b.fromArray(base, j * 3).applyMatrix4(m); b.toArray(P, (k * nv + j) * 3); }
        }
        geo.attributes.position.needsUpdate = true;
      };
      obj.setColor = col => obj.material.emissive.set(col);
      obj.update(0);
      return obj;
    },
    /** Işıyan küre/hacim (yanma, kıvılcım). glow.set(şiddet 0–1) */
    glowBall(r, color, o = {}) {
      const obj = add(new THREE.SphereGeometry(1, 20, 12), glowMat(color, o.strength ?? 3), { cast: false, ...o });
      obj.scale.setScalar(r); const r0 = r, s0 = o.strength ?? 3;
      obj.set = (k, sx = 1) => { obj.visible = k > 0.003; obj.material.emissiveIntensity = s0 * k; if (Array.isArray(sx)) obj.scale.set(r0 * sx[0], r0 * sx[1], r0 * sx[2]); };
      obj.set(0);
      return obj;
    },
    /** Birçok küçük geometriyi tek ağda birleştir: [[geo, [x,y,z]], …] */
    merge(list, mat, o = {}) {
      const P = [], Nn = [], I = []; let base = 0;
      for (const [g0, off] of list) {
        const g = g0.index ? g0 : g0; const pos = g.attributes.position, nrm = g.attributes.normal;
        for (let k = 0; k < pos.count; k++) { P.push(pos.getX(k) + off[0], pos.getY(k) + off[1], pos.getZ(k) + off[2]); Nn.push(nrm.getX(k), nrm.getY(k), nrm.getZ(k)); }
        if (g.index) for (const j of g.index.array) I.push(j + base); else for (let k = 0; k < pos.count; k++) I.push(k + base);
        base += pos.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); geo.setIndex(I);
      const obj = add(geo, mat, { ...o, axis: 'z' }); return obj;
    },
    /** Nokta bulutu: P noktaları; update(i => ölçek 0–1) */
    dots(P, { r = 0.02, color = '#58dcff', strength = 2.5, parent } = {}) {
      const unit = new THREE.IcosahedronGeometry(1, 0), base = unit.attributes.position.array, nv = base.length / 3;
      const A = new Float32Array(nv * 3 * P.length);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(A, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(A.length), 3));
      const obj = add(geo, glowMat(color, strength), { parent, noCull: true, cast: false, axis: 'z' });
      obj.update = fn => {
        for (let k = 0; k < P.length; k++) { const sc = r * fn(k); const [x, y, z] = P[k]; for (let j = 0; j < nv; j++) { A[(k * nv + j) * 3] = x + base[j * 3] * sc; A[(k * nv + j) * 3 + 1] = y + base[j * 3 + 1] * sc; A[(k * nv + j) * 3 + 2] = z + base[j * 3 + 2] * sc; } }
        geo.attributes.position.needsUpdate = true;
      };
      obj.update(() => 0);
      return obj;
    },
    /**
     * Pistonlu motor. c: krank merkezi, ax: krank ekseni, up: 0° silindir yönü (ax'a dik).
     * cyl: [{s: eksen boyunca konum, ang: silindir açısı (derece, ax çevresinde up'tan), fire: ateşleme krank açısı (0–720)}]
     * r: krank yarıçapı, l: biyel boyu, bore: silindir yarıçapı. update(θ derece, {glow}) her kare.
     */
    engine({ c, ax = 'x', up = 'z', cyl, r = 0.045, l = 0.16, bore = 0.045, parent, sleeve = 'sleeve', head = 'dark', plug = true }) {
      const C = toV(c), Aa = toV(ax).clone().normalize(), U = toV(up).clone().normalize(), Wv = V().crossVectors(Aa, U);
      const pl = bore * 1.15, clr = r * 0.55, xh = l + r + pl * 0.5 + clr;   // silindir kapağı (krank merkezinden)
      const out = { cyl: [], parts: [] };
      const qz = new THREE.Quaternion();
      for (const cd of cyl) {
        const a = cd.ang * Math.PI / 180;
        const D = U.clone().multiplyScalar(Math.cos(a)).add(Wv.clone().multiplyScalar(Math.sin(a)));
        const O = C.clone().add(Aa.clone().multiplyScalar(cd.s));
        const lo = l - r - pl * 0.5 - 0.004, len = xh - lo;
        const sl = K.cyl(bore * 1.06, len, sleeve, { axis: D, p: O.clone().add(D.clone().multiplyScalar(lo + len / 2)), parent, seg: 28 });
        const hd = head && K.cyl(bore * 1.25, bore * 0.5, head, { axis: D, p: O.clone().add(D.clone().multiplyScalar(xh + bore * 0.25)), parent });
        const sp = plug ? K.cyl(bore * 0.18, bore * 0.6, 'bright', { axis: D, p: O.clone().add(D.clone().multiplyScalar(xh + bore * 0.75)), parent }) : null;
        const pis = K.cyl(bore * 0.98, pl, 'bright', { axis: D, parent });
        const rod = K.rod(bore * 0.16, 'steel', { parent }), web = K.rod(bore * 0.22, 'dark', { parent });
        const hot = K.glowBall(1, '#ff7a1a', { parent, strength: 2.0 }), cold = K.glowBall(1, '#3f9dff', { parent, strength: 0.55 }), spark = K.glowBall(bore * 0.35, '#ffffff', { parent, strength: 4 });
        spark.position.copy(O).add(D.clone().multiplyScalar(xh - clr * 0.4));
        qz.setFromUnitVectors(Z, D); hot.quaternion.copy(qz); cold.quaternion.copy(qz);
        out.cyl.push({ ...cd, D, O, sl, hd, pis, rod, web, hot, cold, spark, phi: cd.ang - cd.fire });
      }
      const pin = V(), pp = V(), tmp = V();
      out.update = (th, { glow = 1 } = {}) => {
        for (const k of out.cyl) {
          const al = (th + k.phi) * Math.PI / 180, rel = al - k.ang * Math.PI / 180;
          pin.copy(U).multiplyScalar(Math.cos(al)).add(tmp.copy(Wv).multiplyScalar(Math.sin(al))).multiplyScalar(r).add(k.O);
          const x = r * Math.cos(rel) + Math.sqrt(l * l - (r * Math.sin(rel)) ** 2);
          pp.copy(k.O).add(tmp.copy(k.D).multiplyScalar(x));
          k.rod.set(pin, pp); k.web.set(k.O, pin);
          k.pis.position.copy(pp).add(tmp.copy(k.D).multiplyScalar(pl * 0.5 - bore * 0.2));
          const crown = x + pl - bore * 0.2, ch = Math.max(0.004, xh - crown);
          const mid = tmp.copy(k.O).add(V().copy(k.D).multiplyScalar((crown + xh) / 2));
          k.hot.position.copy(mid); k.cold.position.copy(mid);
          const q = ((th - k.fire) % 720 + 720) % 720;
          const hot = q < 180 ? Math.exp(-q / 60) : q < 360 ? 0.12 * (1 - (q - 180) / 180) : 0;
          const cold = q >= 360 && q < 540 ? 0.35 + 0.35 * (q - 360) / 180 : q >= 540 ? 0.7 + 0.3 * (q - 540) / 180 : 0;
          k.hot.set(hot * glow, [bore * 0.92, bore * 0.92, ch / 2]); k.cold.set(cold * 0.55 * glow, [bore * 0.92, bore * 0.92, ch / 2]);
          k.spark.set((q < 14 || q > 712) ? glow : 0);
          k.q = q;
        }
      };
      out.update(0);
      return out;
    },
    /** İki çember (xz düzleminde, y sabit) çevresinde kayış/zincir yolu */
    beltPath(a, r1, b, r2, y, n = 24) {
      const dx = b[0] - a[0], dz = b[1] - a[1], Ld = Math.hypot(dx, dz), ph = Math.atan2(dz, dx), be = Math.asin((r1 - r2) / Ld);
      const P = [];
      const arc = (c, r, a0, a1) => { for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; P.push([c[0] + Math.cos(t) * r, y, c[1] + Math.sin(t) * r]); } };
      arc(a, r1, ph + Math.PI / 2 + be, ph + 3 * Math.PI / 2 - be);
      arc(b, r2, ph - Math.PI / 2 - be, ph + Math.PI / 2 + be);
      return P;
    },
    /** Her kare çağrılacak işlev (film betiği K.hooks'u onFrame'e bağlar) */
    on(fn) { hooks.push(fn); return K; },
  };
  return K;
}

/** Piston–krank kinematiği: krank açısı a (rad), krank yarıçapı r, biyel l → pistonun krank merkezinden uzaklığı */
export const pistonX = (a, r, l) => r * Math.cos(a) + Math.sqrt(Math.max(0, l * l - (r * Math.sin(a)) ** 2));

/** Planet dişli: güneş ωs, halka ωr → taşıyıcı ωc; planetin taşıyıcıya göre dönüşü */
export const planet = (ws, wr, Zs, Zr) => {
  const wc = (Zs * ws + Zr * wr) / (Zs + Zr);
  const Zp = (Zr - Zs) / 2;
  return { wc, wp: -(Zs / Zp) * (ws - wc) };
};

/** Min-sarsıntı geçiş 0→1 */
export const mj = t => { t = Math.max(0, Math.min(1, t)); return t * t * t * (10 - 15 * t + 6 * t * t); };
