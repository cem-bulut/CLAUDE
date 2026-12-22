// films/lib/araba.js: tools/araba/ ile üretilmiş otomobilleri (bicim-araba-1) sahneye kurar ve sürer.
//
//   import { loadCar, addCar, drive, showBetween } from './lib/araba.js';
//   const A = await loadCar('sedan90');
//   const car = addCar(api, A, { name: 'Sedan', p: [0, 0, 0], yaw: 0 });
//   drive(api, car, 1, 120, f => ({ p: [x(f), 0, 0], yaw: 0 }));     // tekerlekler yola göre döner, gövde yaylanır
//
// Yapı: kök (konum, yön) → gövde (yunuslama/yatma/yaylanma) → gövde parçaları; tekerlekler kökte (gövdeyle
// eğilmez). Tekerlek dönüşü katedilen yoldan (açı = yol / R); ivmede gövde arkaya çöker, frende öne dalar.

const DEC = (s, T) => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new T(b.buffer); };

export async function loadCar(name) {
  const url = new URL(`../varlik/araba_${name}.json`, import.meta.url).href;
  return await (await fetch(url)).json();
}

function geometry(THREE, p) {
  const Q = DEC(p.pos, Int16Array), Nq = DEC(p.nrm, Int8Array), I = p.i32 ? DEC(p.idx, Uint32Array) : DEC(p.idx, Uint16Array);
  const nv = p.nv, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) {
    P[v * 3 + k] = p.mn[k] + (Q[v * 3 + k] + 32767) * p.sc[k];
    N[v * 3 + k] = Nq[v * 3 + k] / 127;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex(new THREE.BufferAttribute(p.i32 ? I : Uint32Array.from(I), 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/**
 * Sahneye kur. opt: name, p, yaw (derece), colors: {paint: '#…'} malzeme geçersiz kılma, mats: {ad: {...}}.
 * Dönüş: { root, body, wheels: [{pivot, spin, flip, R, front}], asset }
 */
export function addCar(api, A, opt = {}) {
  const { THREE } = api;
  const name = opt.name || A.title || A.name;
  const root = api.empty({ name, p: opt.p || [0, 0, 0], rot: [0, 0, opt.yaw || 0] });
  const body = api.empty({ name: name + ' Gövde', parent: root });
  const mat = k => ({ ...(A.materials[k] || A.materials.dark || {}), ...(opt.colors?.[k] ? { color: opt.colors[k] } : {}), ...(opt.mats?.[k] || {}) });
  for (const p of A.parts) api.raw(geometry(THREE, p), { name: `${name} ${p.mat}`, parent: body, ...mat(p.mat), castShadow: p.mat !== 'glass' || true });
  const geos = {};
  for (const [k, ps] of Object.entries(A.wheelTypes)) geos[k] = ps.map(p => ({ mat: p.mat, g: geometry(THREE, p) }));
  const wheels = [];
  for (const w of A.wheels) {
    const pivot = api.empty({ name: `${name} Teker`, parent: w.onBody ? body : root, p: [w.x, w.y, w.z], rot: [0, 0, w.flip ? 180 : 0] });
    const spin = api.empty({ name: `${name} Teker Dönüş`, parent: pivot });
    for (const { mat: m, g } of geos[w.type]) api.raw(g, { name: `${name} teker ${m}`, parent: spin, ...mat(m) });
    wheels.push({ pivot, spin, flip: !!w.flip, R: A.wheelTypes[w.type] ? (w.R ?? A.meta.wheelR ?? w.z) : w.z, front: w.type === 'front', x: w.x, y: w.y, z: w.z });
  }
  return { root, body, wheels, asset: A, name };
}

/**
 * Sür: f0..f1 arası her karede pose(f) → {p: [x,y,z], yaw (derece), steer (derece, isteğe bağlı)}.
 * Tekerlekler katedilen yola göre döner; gövde hız değişimine göre yunuslar (squat/dive), hafif yol titreşimi.
 * opt: step (kare aralığı, 1), pitchGain, bob (m), fps.
 */
export function drive(api, car, f0, f1, pose, opt = {}) {
  const step = opt.step ?? 1, fps = opt.fps ?? api.S?.fps ?? 30;
  const gain = opt.pitchGain ?? 0.9, bob = opt.bob ?? 0.004, seed = opt.seed ?? 1;
  let dist = car._dist ?? 0, prev = pose(f0), vPrev = 0, pitch = car._pitch ?? 0, pv = 0;
  for (let f = f0; f <= f1; f += step) {
    const q = pose(f);
    const dx = q.p[0] - prev.p[0], dy = q.p[1] - prev.p[1];
    const yawR = (q.yaw || 0) * Math.PI / 180;
    const ds = dx * Math.cos(yawR) + dy * Math.sin(yawR);     // ileri bileşen (geri giderken negatif)
    dist += ds;
    const v = ds * fps / step, acc = (v - vPrev) * fps / step;
    vPrev = v;
    // gövde yunuslaması: ivme → burun kalkar (arka çöker), fren → burun dalar; ikinci dereceden yay
    const target = Math.max(-2.5, Math.min(2.5, -acc * gain));
    const k = 1 - Math.pow(0.82, 30 / fps * step);
    pv += (target - pitch) * k * 0.9; pv *= 0.62; pitch += pv;
    const t = f / fps, sp = Math.min(1, Math.abs(v) / 6);
    const z = bob * sp * (Math.sin(t * 13.1 + seed) * 0.6 + Math.sin(t * 7.3 + seed * 2) * 0.4);
    const roll = 0.25 * sp * Math.sin(t * 5.1 + seed);
    api.key(car.root, f, { p: q.p, rot: [0, 0, q.yaw || 0], ease: 'linear' });
    api.key(car.body, f, { p: [0, 0, z], rot: [roll, pitch, 0], ease: 'linear' });
    for (const w of car.wheels) {
      const ang = dist / w.R * 180 / Math.PI * (w.flip ? -1 : 1);
      api.key(w.spin, f, { rot: [0, ang, 0], ease: 'linear' });
      if (w.front && q.steer != null) api.key(w.pivot, f, { rot: [0, 0, (w.flip ? 180 : 0) + q.steer], ease: 'linear' });
    }
    prev = q;
  }
  car._dist = dist; car._pitch = pitch;
  return f1;
}

/** Arabayı yalnız [f0, f1] karelerinde görünür yap (diğer zamanlarda çizilmez) */
export function showBetween(api, car, f0, f1) {
  const o = car.root;
  api.onFrame(f => { o.visible = f >= f0 && f <= f1; });
}
