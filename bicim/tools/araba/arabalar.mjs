// tools/araba/arabalar.mjs: filmdeki otomobillerin tanımları. Her biri dönemin tipik biçimini temsil eden özgün
// modellerdir (marka, logo ya da birebir kopya yok); oranlar ve ayrıntılar dönem fotoğraflarından genel bilgiyle.
import { loft, archCut, rbox, capsule, cyl, torus, ellipsoid, fenderArc, mirror, union, panel, ellipsePanel, wheel, merge, Builder, smin, smax, clamp, mix } from './kit.mjs';

/* ---------- ortak malzemeler ---------- */
const MAT = {
  glass: { color: '#0b1016', metal: 0.0, rough: 0.04, clearcoat: 1, clearcoatRough: 0.02, specular: 1 },
  frit: { color: '#0a0a0b', rough: 0.25, clearcoat: 0.6, specular: 0.6 },
  dark: { color: '#141516', rough: 0.6, specular: 0.4 },
  chrome: { color: '#e8ebef', metal: 1, rough: 0.07 },
  lightW: { color: '#e9edf2', rough: 0.05, emissive: '#fff4dc', emissiveStrength: 0.12, clearcoat: 1 },
  lightR: { color: '#8a0d12', rough: 0.08, emissive: '#ff1a1a', emissiveStrength: 0.15, clearcoat: 1 },
  lightA: { color: '#d36a10', rough: 0.1, emissive: '#ff8a1a', emissiveStrength: 0.2, clearcoat: 1 },
  tyre: { color: '#1a1a1b', rough: 0.85, specular: 0.3 },
  whitewall: { color: '#e9e6df', rough: 0.7 },
  rim: { color: '#c9ccd0', metal: 1, rough: 0.2 },
  hub: { color: '#e4e7ea', metal: 1, rough: 0.08 },
  wood: { color: '#7a4a24', rough: 0.55, clearcoat: 0.4, clearcoatRough: 0.3 },
  brass: { color: '#c9993f', metal: 1, rough: 0.22 },
  leather: { color: '#3b1f14', rough: 0.5, sheen: 0.3, sheenColor: '#7a4a30' },
  iron: { color: '#2a2b2d', metal: 0.7, rough: 0.45 },
  copper: { color: '#b06a3a', metal: 1, rough: 0.3 },
  glow: { color: '#7fe7ff', emissive: '#58dcff', emissiveStrength: 2.2, rough: 0.2 },
};
const paint = (color, o = {}) => ({ color, metal: 0.35, rough: 0.32, clearcoat: 1, clearcoatRough: 0.04, ...o });

/** yz paneli ayna (y → −y) */
const mirYZ = (f, o) => {
  const a = panel(f, o);
  const b = panel(f, { ...o, lo: o.lo.map(([y, z]) => [-y, z]).reverse(), hi: o.hi.map(([y, z]) => [-y, z]).reverse() });
  return merge(a, b);
};

/**
 * Modern gövde (1970 sonrası): alt gövde + kabin loftu, tekerlek yuvaları, astar, camlar, farlar.
 * p: { WB aks aralığı, R tekerlek, track iz yarısı, lower: istasyonlar, cabin: istasyonlar, kCab, win: {lo, hi, split},
 *      ws: {lo, hi}, rw: {lo, hi}, head: {...}, tail: {...}, grille, extra: [solids], extraPanels }
 */
function modern(p) {
  const xf = p.WB / 2, xr = -p.WB / 2, R = p.R, zw = R;
  const lower = loft(p.lower, { kEnd: p.kEnd ?? 0.06 });
  const cabin = loft(p.cabin, { kEnd: 0.05 });
  let body = (x, y, z) => smin(lower(x, y, z), cabin(x, y, z), p.kCab ?? 0.05);
  if (p.bodyAdd) { const b1 = body; body = p.bodyAdd(b1); }
  const uncut = body;
  const ar = p.arch ?? R + 0.045, yIn = p.yIn ?? p.track - 0.2;
  const arR = p.archRear?.R ?? ar, zR = zw + (p.archRear?.dz ?? 0);
  body = archCut(body, xf, zw, ar, yIn, 0.025);
  body = archCut(body, xr, zR, arR, yIn, 0.025);
  // dudak: yuva kenarına hafif kabartı (çamurluk kenarı)
  if (p.lip) {
    const b0 = body;
    body = (x, y, z) => {
      let d = b0(x, y, z);
      for (const xw of [xf, xr]) {
        const e = Math.abs(Math.hypot(x - xw, z - zw) - ar - 0.01) - 0.012;
        const s = Math.max(e, Math.abs(Math.abs(y) - (p.lipY ?? p.track + 0.06)) - 0.05, zw - 0.02 - z);
        d = smin(d, s, 0.02);
      }
      return d;
    };
  }
  if (p.bodyMod) body = p.bodyMod(body);
  const BB = [[p.lower[0][0] - 0.1, -1.2, 0.05], [p.lower[p.lower.length - 1][0] + 0.1, 1.2, 2.0]];
  const solids = [{ name: 'gövde', mat: 'paint', f: body, bb: BB, h: p.h ?? 0.012, split: p.split }];
  // tekerlek yuvası astarı (koyu): silindir kabuk + iç disk
  const well = (x, y, z) => {
    let d = 1e9;
    for (const [xw, zc, rr] of [[xf, zw, ar], [xr, zR, arR]]) {
      const rho = Math.hypot(x - xw, z - zc);
      const shell = Math.max(Math.abs(rho - rr + 0.004) - 0.006, Math.abs(Math.abs(y) - (yIn + 0.18)) - 0.2, zw - 0.06 - z);
      const disk = Math.max(rho - rr, Math.abs(Math.abs(y) - yIn - 0.01) - 0.01, zw - 0.1 - z);
      d = Math.min(d, shell, disk);
    }
    return Math.max(d, uncut(x, y, z) + 0.004);   // yalnız gövdenin içinde (dışa taşmasın)
  };
  solids.push({ name: 'astar', mat: 'dark', f: well, bb: [[xr - ar - 0.05, -1.2, zw - 0.15], [xf + ar + 0.05, 1.2, zw + ar + 0.05]], h: 0.012, smooth: 1, sizeRange: [0.02, 0.06] });
  for (const e of p.extra || []) solids.push(e);
  const panels = [];
  const body2 = body;
  // camlar: önce siyah çerçeve (frit) biraz büyük, sonra cam
  for (const w of p.windows || []) {
    panels.push({ mat: 'frit', mesh: panel(body2, { plane: 'xz', lo: w.lo, hi: w.hi, mirror: true, offset: 0.0025, ns: 50, nt: 16, round: w.round ?? 0.06 }) });
    const sh = (pts, dz) => pts.map(([x, z]) => [x, z + dz]);
    const shx = (pts, a, b) => pts.map(([x, z], i) => [i === 0 ? x + a : i === pts.length - 1 ? x - b : x, z]);
    panels.push({ mat: 'glass', mesh: panel(body2, { plane: 'xz', lo: shx(sh(w.lo, 0.018), 0.02, 0.02), hi: shx(sh(w.hi, -0.018), 0.02, 0.02), mirror: true, offset: 0.004, ns: 50, nt: 16, round: w.round ?? 0.08 }) });
  }
  if (p.ws) {
    panels.push({ mat: 'frit', mesh: panel(body2, { plane: 'yz', side: 1, lo: p.ws.lo, hi: p.ws.hi, offset: 0.0025, ns: 40, nt: 16, round: 0.04 }) });
    const ins = pts => pts.map(([y, z]) => [y * 0.95, z]);
    panels.push({ mat: 'glass', mesh: panel(body2, { plane: 'yz', side: 1, lo: ins(p.ws.lo).map(([y, z]) => [y, z + 0.02]), hi: ins(p.ws.hi).map(([y, z]) => [y, z - 0.02]), offset: 0.004, ns: 40, nt: 16, round: 0.06 }) });
  }
  if (p.rw) {
    panels.push({ mat: 'frit', mesh: panel(body2, { plane: 'yz', side: -1, lo: p.rw.lo, hi: p.rw.hi, offset: 0.0025, ns: 40, nt: 14, round: 0.06 }) });
    const ins = pts => pts.map(([y, z]) => [y * 0.94, z]);
    panels.push({ mat: 'glass', mesh: panel(body2, { plane: 'yz', side: -1, lo: ins(p.rw.lo).map(([y, z]) => [y, z + 0.02]), hi: ins(p.rw.hi).map(([y, z]) => [y, z - 0.02]), offset: 0.004, ns: 40, nt: 14, round: 0.08 }) });
  }
  for (const l of p.lamps || []) {
    if (l.ellipse) panels.push({ mat: l.mat, mesh: ellipsePanel(body2, { plane: l.plane || 'yz', side: l.side ?? 1, c: l.c, r: l.r, mirror: true, offset: l.offset ?? 0.004, rIn: l.rIn ?? 0 }) });
    else if ((l.plane || 'yz') === 'yz') panels.push({ mat: l.mat, mesh: mirYZ(body2, { plane: 'yz', side: l.side ?? 1, lo: l.lo, hi: l.hi, offset: l.offset ?? 0.004, ns: 24, nt: 8, round: l.round ?? 0.15 }) });
    else panels.push({ mat: l.mat, mesh: panel(body2, { plane: l.plane, side: l.side ?? 1, lo: l.lo, hi: l.hi, mirror: l.mirror ?? true, offset: l.offset ?? 0.004, ns: 30, nt: 6, round: l.round ?? 0.15 }) });
  }
  for (const e of p.extraPanels || []) panels.push({ mat: e.mat, mesh: e.mesh(body2) });
  const wheels = [];
  for (const [x, t] of [[xf, 'front'], [xr, 'rear']]) for (const s of [1, -1]) wheels.push({ type: t, x, y: s * p.track, z: zw, flip: s < 0 });
  return { solids, panels, wheels, body: body2 };
}

/* =========================== 1990: aerodinamik sedan =========================== */
function sedan90() {
  const WB = 2.70, R = 0.32, track = 0.75;
  const m = modern({
    WB, R, track, lip: false, h: 0.012,
    lower: [
      // x,     W,    zb,   zt,   rTop, rBot, tumble
      [-2.34, 0.70, 0.36, 0.80, 0.14, 0.12, 0.08],
      [-2.20, 0.83, 0.27, 0.93, 0.15, 0.16, 0.09],
      [-1.60, 0.87, 0.23, 0.96, 0.15, 0.18, 0.10],
      [-0.60, 0.88, 0.22, 0.93, 0.15, 0.18, 0.10],
      [0.40, 0.88, 0.22, 0.90, 0.15, 0.18, 0.10],
      [1.30, 0.87, 0.23, 0.84, 0.15, 0.17, 0.09],
      [1.95, 0.84, 0.25, 0.76, 0.15, 0.15, 0.08],
      [2.25, 0.75, 0.29, 0.65, 0.13, 0.12, 0.05],
      [2.33, 0.62, 0.35, 0.56, 0.08, 0.08, 0.02],
    ],
    cabin: [
      [-1.90, 0.66, 0.80, 0.91, 0.10, 0.04, 0.10],
      [-1.40, 0.70, 0.80, 1.22, 0.16, 0.04, 0.18],
      [-0.85, 0.72, 0.80, 1.38, 0.19, 0.04, 0.20],
      [0.00, 0.73, 0.80, 1.41, 0.19, 0.04, 0.20],
      [0.40, 0.73, 0.80, 1.37, 0.19, 0.04, 0.20],
      [1.00, 0.70, 0.80, 1.01, 0.14, 0.04, 0.15],
      [1.30, 0.66, 0.80, 0.88, 0.10, 0.04, 0.10],
    ],
    kCab: 0.05,
    windows: [
      { lo: [[-1.42, 0.97], [-0.12, 0.97]], hi: [[-1.22, 1.22], [-0.85, 1.33], [-0.12, 1.36]] },
      { lo: [[-0.04, 0.97], [0.92, 0.97]], hi: [[-0.04, 1.36], [0.30, 1.35], [0.55, 1.26], [0.92, 1.02]] },
    ],
    ws: { lo: [[-0.62, 0.95], [0.62, 0.95]], hi: [[-0.56, 1.33], [0.56, 1.33]] },
    rw: { lo: [[-0.58, 0.95], [0.58, 0.95]], hi: [[-0.52, 1.27], [0.52, 1.27]] },
    lamps: [
      { mat: 'lightW', lo: [[0.40, 0.58], [0.80, 0.56]], hi: [[0.42, 0.66], [0.76, 0.66]], round: 0.12 },
      { mat: 'lightA', lo: [[0.81, 0.565], [0.86, 0.56]], hi: [[0.79, 0.66], [0.84, 0.645]], round: 0.2 },
      { mat: 'dark', lo: [[-0.32, 0.55], [0.32, 0.55]], hi: [[-0.30, 0.63], [0.30, 0.63]], round: 0.15, offset: 0.003 },  // ızgara
      { mat: 'lightR', side: -1, lo: [[0.50, 0.72], [0.82, 0.72]], hi: [[0.50, 0.86], [0.80, 0.86]], round: 0.08 },
      { mat: 'dark', side: -1, lo: [[-0.45, 0.72], [0.45, 0.72]], hi: [[-0.45, 0.86], [0.45, 0.86]], round: 0.05, offset: 0.003 },
      { mat: 'dark', side: 1, lo: [[-0.70, 0.30], [0.70, 0.30]], hi: [[-0.66, 0.40], [0.66, 0.40]], round: 0.1, offset: 0.003 }, // ön alt hava girişi
      { mat: 'dark', plane: 'xz', lo: [[-1.0, 0.46], [0.95, 0.46]], hi: [[-1.0, 0.52], [0.95, 0.52]], round: 0.03, offset: 0.003 }, // yan şerit
    ],
    extra: [
      { name: 'ayna', mat: 'paint', f: mirror((x, y, z) => smin(rbox([0.80, 0.95, 1.03], [0.05, 0.065, 0.045], 0.03)(x, y, z), capsule([0.80, 0.84, 0.97], [0.80, 0.92, 1.01], 0.015)(x, y, z), 0.02)), bb: [[0.7, -1.05, 0.9], [0.95, 1.05, 1.12]], h: 0.007 },
    ],
  });
  return {
    title: '1990 aerodinamik sedan',
    materials: { ...MAT, paint: paint('#8f1d22') },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.2, style: 'alasim' }), rear: wheel({ R, W: 0.2, style: 'alasim' }) },
    meta: { length: 4.67, wheelR: R },
  };
}


/* ---------- yardımcılar ---------- */
const S = (name, mat, f, bb, h = 0.01, o = {}) => ({ name, mat, f, bb, h, ...o });
/** Düz dörtgen cam/levha (Builder): dört köşe, dışa bakan yüz */
const quadMesh = (a, b, c, d) => { const B = new Builder(); B.quad(B.v(...a), B.v(...b), B.v(...c), B.v(...d)); B.quad(B.v(...d), B.v(...c), B.v(...b), B.v(...a)); return B.out(); };
const U = (...fs) => (x, y, z) => { let d = 1e9; for (const f of fs) d = Math.min(d, f(x, y, z)); return d; };
const Uk = (k, ...fs) => (x, y, z) => { let d = 1e9; for (const f of fs) d = smin(d, f(x, y, z), k); return d; };
const sub = (a, b, k = 0) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);

/* =========================== 1769: Cugnot buharlı arabası =========================== */
function cugnot() {
  const xf = 1.55, xr = -1.55, Rf = 0.62, Rr = 0.72, tr = 0.92;
  const wood = U(
    mirror(rbox([-0.45, 0.58, 1.02], [1.95, 0.07, 0.09], 0.02)),                 // ana kirişler
    rbox([-1.95, 0, 1.02], [0.08, 0.66, 0.08], 0.02), rbox([0.6, 0, 1.02], [0.08, 0.66, 0.08], 0.02),
    rbox([-1.25, 0, 1.13], [0.95, 0.74, 0.025], 0.01),                           // yük platformu
    mirror(rbox([-1.25, 0.74, 1.25], [0.95, 0.025, 0.12], 0.01)), rbox([-2.18, 0, 1.25], [0.025, 0.74, 0.12], 0.01),
    rbox([0.85, 0, 1.38], [0.22, 0.42, 0.04], 0.02), rbox([0.66, 0, 1.58], [0.04, 0.42, 0.2], 0.02),   // sürücü sırası
    mirror(capsule([0.95, 0.36, 1.06], [0.95, 0.36, 1.34], 0.035)), mirror(capsule([0.66, 0.36, 1.06], [0.66, 0.36, 1.34], 0.035)),
  );
  const iron = U(
    mirror(rbox([1.55, 0.24, 1.02], [0.42, 0.025, 0.34], 0.01)),                 // ön çatal levhaları
    rbox([1.55, 0, 1.38], [0.42, 0.26, 0.03], 0.01),
    capsule([xr, -tr, Rr], [xr, tr, Rr], 0.04),                                  // arka aks
    capsule([xf, -0.26, Rf], [xf, 0.26, Rf], 0.04),
    cyl('z', [2.45, 0, 0.42], 0.42, 0.2, 0.03),                                  // ocak
    cyl('z', [2.45, 0, 2.02], 0.055, 0.28, 0.01),                                // baca
    mirror(capsule([1.78, 0.32, 0.98], [1.58, 0.21, Rf], 0.022)),               // piston kolları
    capsule([1.05, 0, 1.55], [1.40, 0, 1.70], 0.025), capsule([1.05, -0.2, 1.55], [1.05, 0.2, 1.55], 0.02),  // dümen kolu
  );
  const copper = Uk(0.06, ellipsoid([2.45, 0, 1.18], [0.56, 0.56, 0.62]), cyl('z', [2.45, 0, 0.72], 0.5, 0.12, 0.04));
  const brass = U(mirror(cyl('z', [1.82, 0.32, 1.22], 0.15, 0.3, 0.02)), mirror(cyl('z', [1.82, 0.32, 1.55], 0.17, 0.03, 0.01)),
    torus('z', [2.45, 0, 1.18], 0.56, 0.018), torus('z', [2.45, 0, 1.45], 0.47, 0.014));
  return {
    title: '1769 Cugnot buharlı arabası',
    materials: { ...MAT, tyre: MAT.iron, rim: MAT.wood, paint: MAT.wood },
    spokeMat: 'wood',
    solids: [
      S('ahşap', 'wood', wood, [[-2.5, -1, 0.85], [1.2, 1, 1.85]], 0.012),
      S('demir', 'iron', iron, [[-1.7, -1.1, 0.15], [2.95, 1.1, 2.35]], 0.01),
      S('bakır kazan', 'copper', copper, [[1.8, -0.7, 0.5], [3.1, 0.7, 1.85]], 0.012),
      S('pirinç', 'brass', brass, [[1.6, -0.6, 0.85], [3.1, 0.6, 1.65]], 0.008),
    ],
    wheelTypes: { front: wheel({ R: Rf, W: 0.16, style: 'ahsap', spokes: 12, solid: true }), rear: wheel({ R: Rr, W: 0.13, style: 'ahsap', spokes: 14, solid: true }) },
    wheels: [{ type: 'front', x: xf, y: 0, z: Rf }, { type: 'rear', x: xr, y: tr, z: Rr }, { type: 'rear', x: xr, y: -tr, z: Rr, flip: true }],
    meta: { length: 5.6 },
  };
}

/* =========================== 1886: Benz Patent-Motorwagen =========================== */
function benz() {
  const xf = 0.78, xr = -0.70, Rf = 0.38, Rr = 0.56, tr = 0.62;
  const iron = U(
    mirror(capsule([-0.95, 0.40, 0.56], [0.30, 0.40, 0.56], 0.017)),             // yan borular
    mirror(capsule([0.30, 0.40, 0.56], [0.70, 0.06, 0.66], 0.017)),
    capsule([-0.95, -0.40, 0.56], [-0.95, 0.40, 0.56], 0.017), capsule([0.25, -0.40, 0.56], [0.25, 0.40, 0.56], 0.015),
    capsule([0.72, 0, 0.62], [0.72, 0, 1.08], 0.02),                              // direksiyon başı
    mirror(capsule([0.72, 0.05, 0.66], [xf, 0.05, Rf], 0.014)),                  // ön çatal
    capsule([0.72, 0, 1.08], [0.48, 0, 1.14], 0.013), capsule([0.48, -0.11, 1.14], [0.48, 0.11, 1.14], 0.016),   // dümen kolu
    capsule([xr, -tr, Rr], [xr, tr, Rr], 0.022),                                  // arka aks
    rbox([-0.48, 0.06, 0.62], [0.17, 0.12, 0.09], 0.02),                         // karter
    cyl('x', [-0.26, 0.06, 0.66], 0.075, 0.13, 0.012),                           // silindir (yatay)
    cyl('z', [-0.62, 0.18, 0.47], 0.26, 0.018, 0.006), cyl('z', [-0.62, 0.18, 0.47], 0.05, 0.08, 0.01),   // yatay volan
    mirror(cyl('y', [-0.30, 0.48, 0.45], 0.07, 0.015, 0.004)), mirror(cyl('y', [xr, 0.52, Rr], 0.12, 0.012, 0.004)),  // dişliler
    mirror(ellipsoid([-0.70, 0.40, 0.50], [0.30, 0.025, 0.05])),                // yaprak yaylar
  );
  const wood = U(rbox([0.04, 0, 0.78], [0.27, 0.40, 0.13], 0.02), rbox([0.47, 0, 0.67], [0.21, 0.32, 0.012], 0.006));
  const leather = Uk(0.03, rbox([0.03, 0, 0.96], [0.24, 0.38, 0.06], 0.04), rbox([-0.22, 0, 1.16], [0.05, 0.38, 0.2], 0.04));
  const brass = U(cyl('z', [-0.50, -0.18, 0.88], 0.11, 0.12, 0.02), cyl('z', [-0.30, 0.06, 0.80], 0.03, 0.08, 0.006));
  return {
    title: '1886 Benz Patent-Motorwagen',
    materials: { ...MAT, rim: { color: '#2b2b2c', metal: 0.6, rough: 0.35 }, tyre: { color: '#1d1c1b', rough: 0.8 } },
    solids: [
      S('demir', 'iron', iron, [[-1.0, -0.75, 0.15], [0.85, 0.75, 1.25]], 0.006),
      S('ahşap', 'wood', wood, [[-0.3, -0.5, 0.6], [0.75, 0.5, 0.95]], 0.008),
      S('deri', 'leather', leather, [[-0.32, -0.45, 0.85], [0.32, 0.45, 1.42]], 0.01),
      S('pirinç', 'brass', brass, [[-0.65, -0.32, 0.7], [-0.2, 0.15, 1.02]], 0.006),
    ],
    wheelTypes: { front: wheel({ R: Rf, W: 0.05, style: 'tel', spokes: 20, solid: true }), rear: wheel({ R: Rr, W: 0.06, style: 'tel', spokes: 30, solid: true }) },
    wheels: [{ type: 'front', x: xf, y: 0, z: Rf }, { type: 'rear', x: xr, y: tr, z: Rr }, { type: 'rear', x: xr, y: -tr, z: Rr, flip: true }],
    meta: { length: 2.7 },
  };
}

/* =========================== 1908: Model T (touring) =========================== */
function modelT() {
  const xf = 1.27, xr = -1.27, R = 0.38, tr = 0.71;
  const hood = loft([[0.76, 0.33, 0.74, 1.15, 0.07, 0.02, 0.03], [1.50, 0.30, 0.76, 1.14, 0.07, 0.02, 0.03]], { kEnd: 0.01 });
  const cowl = loft([[0.42, 0.60, 0.70, 1.22, 0.06, 0.03, 0.06], [0.62, 0.56, 0.70, 1.22, 0.08, 0.03, 0.08], [0.80, 0.36, 0.72, 1.16, 0.07, 0.02, 0.03]], { kEnd: 0.01 });
  const tubO = rbox([-0.58, 0, 1.0], [1.08, 0.60, 0.30], 0.06), tubI = rbox([-0.58, 0, 1.24], [1.0, 0.53, 0.34], 0.04);
  const tub = sub(tubO, tubI, 0.01);
  const fenders = mirror(U(
    fenderArc(xf, R, 0.44, 0.022, tr, 0.11, 28, 178, 0.008), fenderArc(xr, R, 0.44, 0.022, tr, 0.11, 6, 160, 0.008),
  ));
  const paintF = Uk(0.02, hood, cowl, tub);
  const board = mirror(rbox([-0.02, 0.69, 0.47], [0.82, 0.14, 0.014], 0.006));
  const brass = U(
    rbox([1.56, 0, 0.98], [0.05, 0.30, 0.30], 0.035),                           // radyatör
    mirror(cyl('x', [1.66, 0.36, 1.00], 0.10, 0.08, 0.015)), mirror(capsule([1.58, 0.36, 0.86], [1.58, 0.36, 0.95], 0.012)),
    mirror(cyl('x', [0.66, 0.60, 1.17], 0.05, 0.05, 0.01)),                     // kaput yanı fenerleri
    rbox([0.84, 0, 1.50], [0.016, 0.52, 0.24], 0.01),                            // ön cam çerçevesi (içi oyulacak)
  );
  const brassF = sub(brass, rbox([0.84, 0, 1.50], [0.05, 0.48, 0.20], 0.005));
  const leather = Uk(0.02,
    rbox([0.08, 0, 0.98], [0.22, 0.52, 0.08], 0.05), rbox([-0.16, 0, 1.18], [0.05, 0.52, 0.18], 0.04),
    rbox([-1.12, 0, 0.98], [0.24, 0.52, 0.08], 0.05), rbox([-1.42, 0, 1.20], [0.05, 0.52, 0.2], 0.04));
  const top = U(rbox([-0.42, 0, 1.94], [1.18, 0.60, 0.02], 0.015), (x, y, z) => smax(rbox([-1.62, 0, 1.70], [0.03, 0.60, 0.25], 0.015)(x, y, z), 0, 0));
  const iron = U(
    mirror(rbox([0.1, 0.42, 0.52], [1.6, 0.03, 0.045], 0.01)),
    mirror(capsule([0.80, 0.57, 1.22], [0.80, 0.58, 1.93], 0.014)), mirror(capsule([-1.56, 0.57, 1.25], [-1.56, 0.58, 1.92], 0.014)),
    capsule([xf, -tr, R], [xf, tr, R], 0.025), capsule([xr, -tr, R], [xr, tr, R], 0.03),
    capsule([0.78, 0.26, 0.86], [0.38, 0.26, 1.30], 0.014),
  );
  const steer = torus('z', [0.36, 0.26, 1.32], 0.19, 0.014);
  const panels = [
    { mat: 'dark', mesh: (() => { const B = new Builder(); const x = 1.612; B.quad(B.v(x, -0.25, 0.73), B.v(x, 0.25, 0.73), B.v(x, 0.25, 1.23), B.v(x, -0.25, 1.23)); return B.out(); })() },
    { mat: 'glass', mesh: quadMesh([0.84, -0.48, 1.30], [0.84, 0.48, 1.30], [0.84, 0.48, 1.70], [0.84, -0.48, 1.70]) },
    { mat: 'lightW', mesh: (() => { const B = new Builder(); for (const y of [0.36, -0.36]) B.lathe([[0.001, 0.0], [0.085, -0.012]].map(([r, v]) => [r, v]), 32, [0, 0, 0]); const o = B.out(); return o; })() },
  ];
  // far camları: x eksenine dik disk (lathe y ekseni etrafında: konumu elle çevir)
  {
    const B = new Builder();
    for (const y of [0.36, -0.36]) { const c = B.v(1.745, y, 1.0); const n = 32, base = B.P.length / 3; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; B.v(1.742, y + Math.cos(a) * 0.088, 1.0 + Math.sin(a) * 0.088); } for (let i = 0; i < n; i++) B.tri(c, base + i, base + (i + 1) % n); }
    panels[2] = { mat: 'lightW', mesh: B.out() };
  }
  return {
    title: '1908 Model T',
    materials: { ...MAT, paint: paint('#0d0e10', { metal: 0.1, rough: 0.25 }), tyre: { color: '#c8c2b6', rough: 0.75 }, rim: MAT.wood, leather: { ...MAT.leather, color: '#141210' } },
    spokeMat: 'wood',
    solids: [
      S('gövde', 'paint', paintF, [[-1.75, -0.7, 0.6], [1.6, 0.7, 1.35]], 0.01),
      S('çamurluk', 'paint', fenders, [[-1.8, -0.86, 0.3], [1.8, 0.86, 0.92]], 0.007),
      S('basamak', 'dark', board, [[-0.9, -0.9, 0.42], [0.9, 0.9, 0.52]], 0.007),
      S('pirinç', 'brass', brassF, [[0.55, -0.7, 0.6], [1.8, 0.7, 1.8]], 0.007),
      S('deri', 'leather', leather, [[-1.5, -0.6, 0.85], [0.35, 0.6, 1.42]], 0.01),
      S('tente', 'leather', top, [[-1.7, -0.65, 1.4], [0.8, 0.65, 2.0]], 0.008),
      S('demir', 'iron', iron, [[-1.7, -0.8, 0.2], [1.7, 0.8, 1.98]], 0.007),
      S('direksiyon', 'wood', steer, [[0.1, 0.0, 1.25], [0.6, 0.5, 1.4]], 0.005),
    ],
    panels,
    wheelTypes: { front: wheel({ R, W: 0.09, style: 'ahsap', spokes: 12, rimR: R - 0.055 }), rear: wheel({ R, W: 0.09, style: 'ahsap', spokes: 12, rimR: R - 0.055 }) },
    wheels: [[xf, 'front'], [xr, 'rear']].flatMap(([x, t]) => [{ type: t, x, y: tr, z: R }, { type: t, x, y: -tr, z: R, flip: true }]),
    meta: { length: 3.45 },
  };
}

/* =========================== 1934: akım çizgili (streamline) sedan =========================== */
function streamline() {
  const WB = 3.0, R = 0.37, track = 0.76;
  const pods = mirror(U(ellipsoid([1.62, 0.70, 0.74], [0.88, 0.23, 0.36]), ellipsoid([-1.55, 0.74, 0.66], [0.95, 0.19, 0.34])));
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.55,
    archRear: { R: 0.30, dz: -0.17 },
    bodyAdd: b => (x, y, z) => smin(b(x, y, z), pods(x, y, z), 0.09),
    lower: [
      [-2.42, 0.50, 0.45, 0.86, 0.22, 0.14, 0.05],
      [-2.18, 0.74, 0.36, 1.04, 0.30, 0.18, 0.10],
      [-1.50, 0.80, 0.34, 1.10, 0.30, 0.18, 0.12],
      [0.00, 0.80, 0.34, 1.12, 0.30, 0.18, 0.12],
      [1.10, 0.62, 0.40, 1.10, 0.28, 0.16, 0.10],
      [1.90, 0.48, 0.46, 1.02, 0.26, 0.14, 0.10],
      [2.35, 0.36, 0.52, 0.90, 0.2, 0.1, 0.06],
      [2.50, 0.24, 0.60, 0.76, 0.07, 0.07, 0.02],
    ],
    cabin: [
      [-2.00, 0.60, 1.00, 1.10, 0.15, 0.04, 0.08],
      [-1.50, 0.70, 1.00, 1.50, 0.30, 0.04, 0.15],
      [-0.70, 0.74, 1.00, 1.66, 0.32, 0.04, 0.16],
      [0.30, 0.74, 1.00, 1.66, 0.32, 0.04, 0.16],
      [0.90, 0.72, 1.00, 1.50, 0.30, 0.04, 0.15],
      [1.35, 0.62, 1.00, 1.14, 0.20, 0.04, 0.10],
    ],
    kCab: 0.08,
    windows: [
      { lo: [[-1.45, 1.17], [-0.45, 1.17]], hi: [[-1.30, 1.46], [-0.85, 1.58], [-0.45, 1.61]], round: 0.15 },
      { lo: [[-0.32, 1.17], [0.92, 1.17]], hi: [[-0.32, 1.62], [0.45, 1.62], [0.92, 1.32]], round: 0.1 },
    ],
    ws: { lo: [[-0.58, 1.17], [0.58, 1.17]], hi: [[-0.50, 1.55], [0.50, 1.55]] },
    rw: { lo: [[-0.42, 1.22], [0.42, 1.22]], hi: [[-0.32, 1.48], [0.32, 1.48]] },
    lamps: [
      { mat: 'chrome', ellipse: true, c: [0.70, 0.84], r: [0.105, 0.105], offset: 0.004 },
      { mat: 'lightW', ellipse: true, c: [0.70, 0.84], r: [0.085, 0.085], offset: 0.007 },
      { mat: 'lightR', side: -1, ellipse: true, c: [0.72, 0.78], r: [0.05, 0.08], offset: 0.005 },
    ],
    extraPanels: [
      { mat: 'chrome', mesh: f => panel(f, { plane: 'yz', side: 1, lo: [[-0.26, 0.58], [0.26, 0.58]], hi: [[-0.14, 1.02], [0.14, 1.02]], offset: 0.004, ns: 20, nt: 20, round: 0.2 }) },
      ...[0.64, 0.70, 0.76, 0.82, 0.88, 0.94].map(z => ({ mat: 'dark', mesh: f => panel(f, { plane: 'yz', side: 1, lo: [[-0.30, z], [0.30, z]], hi: [[-0.30, z + 0.025], [0.30, z + 0.025]], offset: 0.007, ns: 20, nt: 2, round: 0 }) })),
      { mat: 'chrome', mesh: f => panel(f, { plane: 'yz', side: 1, lo: [[-0.012, 1.17], [0.012, 1.17]], hi: [[-0.012, 1.55], [0.012, 1.55]], offset: 0.006, ns: 2, nt: 16, round: 0 }) },
      { mat: 'chrome', mesh: f => panel(f, { plane: 'xz', lo: [[-2.0, 1.09], [1.3, 1.09]], hi: [[-2.0, 1.105], [1.3, 1.105]], mirror: true, offset: 0.004, ns: 60, nt: 2, round: 0 }) },
    ],
    extra: [
      S('tampon', 'chrome', U(capsule([2.62, -0.78, 0.46], [2.62, 0.78, 0.46], 0.045), capsule([-2.52, -0.76, 0.48], [-2.52, 0.76, 0.48], 0.04),
        mirror(capsule([2.45, 0.5, 0.46], [2.62, 0.5, 0.46], 0.025)), mirror(capsule([-2.35, 0.5, 0.48], [-2.52, 0.5, 0.48], 0.022))), [[-2.65, -0.9, 0.35], [2.75, 0.9, 0.58]], 0.008),
      S('basamak', 'dark', mirror(rbox([0.05, 0.83, 0.40], [0.85, 0.07, 0.03], 0.02)), [[-0.9, -1.0, 0.3], [1.0, 1.0, 0.5]], 0.01),
    ],
  });
  return {
    title: '1934 akım çizgili sedan',
    materials: { ...MAT, paint: paint('#2c4234', { metal: 0.2 }) },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.17, style: 'kapak' }), rear: wheel({ R, W: 0.17, style: 'kapak' }) },
    meta: { length: 5.1, wheelR: R },
  };
}

/* =========================== 1957: kuyruk kanatlı coupe =========================== */
function fins() {
  const WB = 3.0, R = 0.36, track = 0.78;
  const fin = mirror((x, y, z) => {
    const t = clamp((-1.15 - x) / 1.6, 0, 1), zt = 0.93 + 0.30 * Math.pow(t, 1.4);
    const d = Math.max(z - zt, 0.86 - z, Math.abs(y - 0.90) - 0.04 * (1 - 0.5 * t), x + 1.15, -2.78 - x);
    return d;
  });
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.58,
    bodyAdd: b => (x, y, z) => smin(b(x, y, z), fin(x, y, z), 0.05),
    split: { mat: 'paint2', g: (x, y, z) => Math.min(z - 0.975, x + 1.85, 0.86 - Math.abs(y)) },
    lower: [
      [-2.78, 0.82, 0.42, 0.86, 0.05, 0.08, 0.00],
      [-2.58, 0.93, 0.33, 0.93, 0.06, 0.10, 0.02],
      [-1.50, 0.98, 0.31, 0.95, 0.07, 0.12, 0.03],
      [0.00, 0.99, 0.31, 0.94, 0.07, 0.12, 0.03],
      [1.50, 0.97, 0.31, 0.92, 0.07, 0.12, 0.03],
      [2.40, 0.94, 0.33, 0.89, 0.06, 0.10, 0.02],
      [2.66, 0.86, 0.37, 0.83, 0.05, 0.08, 0.01],
    ],
    cabin: [
      [-1.78, 0.80, 0.90, 0.98, 0.05, 0.04, 0.06],
      [-1.30, 0.80, 0.90, 1.36, 0.12, 0.04, 0.14],
      [-0.60, 0.80, 0.90, 1.42, 0.14, 0.04, 0.15],
      [0.25, 0.80, 0.90, 1.42, 0.14, 0.04, 0.15],
      [0.75, 0.80, 0.90, 1.30, 0.14, 0.04, 0.15],
      [1.08, 0.78, 0.90, 1.00, 0.10, 0.04, 0.10],
    ],
    kCab: 0.03,
    windows: [
      { lo: [[-1.38, 0.99], [-0.10, 0.99]], hi: [[-1.22, 1.32], [-0.6, 1.39], [-0.10, 1.40]], round: 0.05 },
      { lo: [[-0.04, 0.99], [1.00, 0.99]], hi: [[-0.04, 1.40], [0.55, 1.39], [0.80, 1.28], [1.00, 1.02]], round: 0.04 },
    ],
    ws: { lo: [[-0.74, 0.98], [0.74, 0.98]], hi: [[-0.70, 1.36], [0.70, 1.36]] },
    rw: { lo: [[-0.74, 0.98], [0.74, 0.98]], hi: [[-0.68, 1.30], [0.68, 1.30]] },
    lamps: [
      ...[0.80, 0.60].flatMap(y => [{ mat: 'chrome', ellipse: true, c: [y, 0.76], r: [0.085, 0.085], offset: 0.004 }, { mat: 'lightW', ellipse: true, c: [y, 0.76], r: [0.068, 0.068], offset: 0.007 }]),
      { mat: 'dark', lo: [[-0.46, 0.50], [0.46, 0.50]], hi: [[-0.46, 0.70], [0.46, 0.70]], round: 0.05, offset: 0.004 },
      { mat: 'lightR', side: -1, ellipse: true, c: [0.90, 1.02], r: [0.035, 0.11], offset: 0.006 },
    ],
    extraPanels: [
      ...[0.54, 0.60, 0.66].map(z => ({ mat: 'chrome', mesh: f => panel(f, { plane: 'yz', side: 1, lo: [[-0.46, z], [0.46, z]], hi: [[-0.46, z + 0.012], [0.46, z + 0.012]], offset: 0.007, ns: 20, nt: 1, round: 0 }) })),
      { mat: 'chrome', mesh: f => panel(f, { plane: 'xz', lo: [[-2.45, 0.66], [-0.6, 0.66], [1.9, 0.74]], hi: [[-2.45, 0.69], [-0.6, 0.69], [1.9, 0.765]], mirror: true, offset: 0.004, ns: 80, nt: 2, round: 0 }) },
      { mat: 'chrome', mesh: f => panel(f, { plane: 'xz', lo: [[-1.85, 0.955], [1.15, 0.955]], hi: [[-1.85, 0.972], [1.15, 0.972]], mirror: true, offset: 0.004, ns: 80, nt: 2, round: 0 }) },
    ],
    extra: [
      S('tampon', 'chrome', U(
        rbox([2.72, 0, 0.44], [0.06, 0.92, 0.07], 0.05), mirror(capsule([2.74, 0.42, 0.52], [2.86, 0.42, 0.50], 0.05)),
        rbox([-2.84, 0, 0.47], [0.06, 0.88, 0.07], 0.05)), [[-2.95, -1.0, 0.3], [2.95, 1.0, 0.62]], 0.008),
    ],
  });
  return {
    title: '1957 kuyruk kanatlı coupe',
    materials: { ...MAT, paint: paint('#3e9e98', { metal: 0.25 }), paint2: paint('#ece8de', { metal: 0.05 }) },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.19, style: 'kapak', whitewall: true }), rear: wheel({ R, W: 0.19, style: 'kapak', whitewall: true }) },
    meta: { length: 5.6, wheelR: R },
  };
}

/* =========================== 1974: kompakt hatchback =========================== */
function compact() {
  const WB = 2.40, R = 0.285, track = 0.69;
  const m = modern({
    WB, R, track, h: 0.011, yIn: 0.5,
    lower: [
      [-1.70, 0.74, 0.30, 0.88, 0.05, 0.06, 0.01],
      [-1.62, 0.79, 0.24, 0.92, 0.06, 0.08, 0.02],
      [-1.00, 0.80, 0.22, 0.92, 0.07, 0.09, 0.03],
      [0.50, 0.80, 0.22, 0.88, 0.07, 0.09, 0.03],
      [1.60, 0.79, 0.23, 0.82, 0.06, 0.08, 0.02],
      [2.00, 0.77, 0.26, 0.78, 0.05, 0.06, 0.01],
      [2.07, 0.72, 0.30, 0.74, 0.03, 0.04, 0.00],
    ],
    cabin: [
      [-1.64, 0.64, 0.84, 1.00, 0.05, 0.03, 0.08],
      [-1.40, 0.68, 0.84, 1.26, 0.08, 0.03, 0.12],
      [-0.90, 0.69, 0.84, 1.38, 0.08, 0.03, 0.12],
      [-0.60, 0.69, 0.84, 1.40, 0.08, 0.03, 0.12],
      [0.50, 0.69, 0.84, 1.40, 0.08, 0.03, 0.12],
      [1.02, 0.67, 0.84, 0.98, 0.06, 0.03, 0.10],
      [1.18, 0.63, 0.84, 0.88, 0.04, 0.03, 0.06],
    ],
    kCab: 0.03,
    windows: [
      { lo: [[-1.30, 0.93], [-0.18, 0.93]], hi: [[-1.30, 1.18], [-0.95, 1.33], [-0.18, 1.35]], round: 0.04 },
      { lo: [[-0.08, 0.93], [0.98, 0.93]], hi: [[-0.08, 1.35], [0.50, 1.35], [0.98, 0.97]], round: 0.04 },
    ],
    ws: { lo: [[-0.60, 0.92], [0.60, 0.92]], hi: [[-0.58, 1.33], [0.58, 1.33]] },
    rw: { lo: [[-0.56, 0.95], [0.56, 0.95]], hi: [[-0.50, 1.22], [0.50, 1.22]] },
    lamps: [
      { mat: 'chrome', ellipse: true, c: [0.56, 0.64], r: [0.09, 0.09], offset: 0.004 },
      { mat: 'lightW', ellipse: true, c: [0.56, 0.64], r: [0.075, 0.075], offset: 0.007 },
      { mat: 'dark', lo: [[-0.42, 0.57], [0.42, 0.57]], hi: [[-0.42, 0.72], [0.42, 0.72]], round: 0.04, offset: 0.004 },
      { mat: 'lightA', lo: [[0.56, 0.46], [0.70, 0.46]], hi: [[0.56, 0.51], [0.70, 0.51]], round: 0.2 },
      { mat: 'lightR', side: -1, lo: [[0.50, 0.64], [0.74, 0.64]], hi: [[0.50, 0.82], [0.74, 0.82]], round: 0.06 },
    ],
    extra: [
      S('tampon', 'chrome', U(rbox([2.12, 0, 0.42], [0.035, 0.79, 0.04], 0.03), rbox([-1.75, 0, 0.44], [0.035, 0.78, 0.04], 0.03)), [[-1.85, -0.9, 0.33], [2.2, 0.9, 0.5]], 0.007),
      S('ayna', 'dark', mirror(Uk(0.015, rbox([0.86, 0.86, 1.0], [0.04, 0.05, 0.035], 0.02), capsule([0.86, 0.76, 0.95], [0.86, 0.84, 0.99], 0.012))), [[0.75, -0.95, 0.88], [0.95, 0.95, 1.06]], 0.006),
    ],
  });
  return {
    title: '1974 kompakt hatchback',
    materials: { ...MAT, paint: paint('#d4951c', { metal: 0.05, rough: 0.35 }) },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.16, style: 'kapak', rimR: R * 0.6 }), rear: wheel({ R, W: 0.16, style: 'kapak', rimR: R * 0.6 }) },
    meta: { length: 3.8, wheelR: R },
  };
}

/* =========================== 1997: hibrit (kesik arka) =========================== */
function hybrid() {
  const WB = 2.70, R = 0.31, track = 0.75;
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.55,
    lower: [
      [-2.10, 0.74, 0.36, 0.92, 0.10, 0.12, 0.05],
      [-1.95, 0.84, 0.27, 0.98, 0.12, 0.16, 0.08],
      [-1.00, 0.87, 0.23, 0.98, 0.14, 0.18, 0.10],
      [0.40, 0.87, 0.22, 0.93, 0.14, 0.18, 0.10],
      [1.30, 0.86, 0.23, 0.86, 0.15, 0.17, 0.09],
      [1.95, 0.83, 0.26, 0.76, 0.16, 0.15, 0.08],
      [2.25, 0.72, 0.31, 0.64, 0.12, 0.10, 0.04],
      [2.32, 0.58, 0.36, 0.56, 0.06, 0.06, 0.02],
    ],
    cabin: [
      [-2.06, 0.66, 0.85, 1.02, 0.06, 0.03, 0.08],
      [-1.80, 0.70, 0.85, 1.22, 0.12, 0.03, 0.15],
      [-0.90, 0.72, 0.85, 1.42, 0.20, 0.03, 0.20],
      [-0.20, 0.72, 0.85, 1.49, 0.20, 0.03, 0.20],
      [0.40, 0.71, 0.85, 1.37, 0.20, 0.03, 0.20],
      [1.25, 0.66, 0.85, 0.93, 0.12, 0.03, 0.12],
      [1.45, 0.60, 0.85, 0.86, 0.08, 0.03, 0.08],
    ],
    kCab: 0.05,
    windows: [
      { lo: [[-1.80, 0.99], [-0.40, 0.99]], hi: [[-1.70, 1.17], [-0.9, 1.37], [-0.40, 1.43]], round: 0.06 },
      { lo: [[-0.30, 0.99], [1.15, 0.97]], hi: [[-0.30, 1.45], [0.30, 1.39], [1.15, 0.99]], round: 0.05 },
    ],
    ws: { lo: [[-0.62, 0.96], [0.62, 0.96]], hi: [[-0.52, 1.42], [0.52, 1.42]] },
    rw: { lo: [[-0.56, 1.06], [0.56, 1.06]], hi: [[-0.48, 1.30], [0.48, 1.30]] },
    lamps: [
      { mat: 'lightW', lo: [[0.36, 0.63], [0.78, 0.66]], hi: [[0.40, 0.71], [0.74, 0.76]], round: 0.15 },
      { mat: 'dark', lo: [[-0.34, 0.40], [0.34, 0.40]], hi: [[-0.30, 0.52], [0.30, 0.52]], round: 0.2, offset: 0.003 },
      { mat: 'lightR', side: -1, lo: [[0.42, 0.90], [0.80, 0.90]], hi: [[0.42, 1.00], [0.78, 1.00]], round: 0.1 },
      { mat: 'glass', side: -1, lo: [[-0.40, 0.92], [0.40, 0.92]], hi: [[-0.40, 1.00], [0.40, 1.00]], round: 0.1 },
      { mat: 'dark', plane: 'xz', lo: [[-1.6, 0.30], [1.6, 0.30]], hi: [[-1.6, 0.36], [1.6, 0.36]], round: 0.03, offset: 0.003 },
    ],
    extra: [
      S('ayna', 'paint', mirror(Uk(0.015, rbox([0.95, 0.94, 1.02], [0.05, 0.06, 0.04], 0.03), capsule([0.95, 0.84, 0.98], [0.95, 0.92, 1.01], 0.014))), [[0.85, -1.05, 0.9], [1.05, 1.05, 1.1]], 0.007),
    ],
  });
  return {
    title: '1997 hibrit',
    materials: { ...MAT, paint: paint('#a7b6c4', { metal: 0.6, rough: 0.28 }) },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.19, style: 'aero' }), rear: wheel({ R, W: 0.19, style: 'aero' }) },
    meta: { length: 4.45, wheelR: R },
  };
}

/* =========================== 2012: elektrikli fastback =========================== */
function ev() {
  const WB = 2.96, R = 0.35, track = 0.82;
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.6,
    lower: [
      [-2.42, 0.72, 0.38, 0.86, 0.12, 0.12, 0.06],
      [-2.25, 0.88, 0.28, 0.93, 0.15, 0.16, 0.10],
      [-1.40, 0.96, 0.24, 0.94, 0.16, 0.20, 0.12],
      [0.20, 0.97, 0.22, 0.90, 0.16, 0.20, 0.12],
      [1.40, 0.96, 0.23, 0.80, 0.18, 0.20, 0.11],
      [2.15, 0.90, 0.27, 0.70, 0.20, 0.16, 0.10],
      [2.45, 0.76, 0.33, 0.60, 0.14, 0.12, 0.05],
      [2.53, 0.60, 0.40, 0.54, 0.06, 0.06, 0.02],
    ],
    cabin: [
      [-2.35, 0.70, 0.82, 0.92, 0.06, 0.03, 0.08],
      [-1.60, 0.74, 0.82, 1.18, 0.18, 0.03, 0.18],
      [-0.60, 0.77, 0.82, 1.42, 0.24, 0.03, 0.22],
      [0.20, 0.77, 0.82, 1.44, 0.24, 0.03, 0.22],
      [0.80, 0.75, 0.82, 1.28, 0.22, 0.03, 0.20],
      [1.40, 0.70, 0.82, 0.92, 0.14, 0.03, 0.12],
      [1.60, 0.64, 0.82, 0.84, 0.08, 0.03, 0.06],
    ],
    kCab: 0.06,
    windows: [
      { lo: [[-1.65, 0.95], [-0.25, 0.95]], hi: [[-1.60, 1.08], [-1.0, 1.30], [-0.25, 1.40]], round: 0.06 },
      { lo: [[-0.15, 0.95], [1.25, 0.93]], hi: [[-0.15, 1.41], [0.55, 1.34], [1.25, 0.96]], round: 0.05 },
    ],
    ws: { lo: [[-0.66, 0.93], [0.66, 0.93]], hi: [[-0.58, 1.40], [0.58, 1.40]] },
    rw: { lo: [[-0.60, 0.94], [0.60, 0.94]], hi: [[-0.56, 1.14], [0.56, 1.14]] },
    lamps: [
      { mat: 'lightW', lo: [[0.52, 0.62], [0.86, 0.60]], hi: [[0.55, 0.68], [0.82, 0.69]], round: 0.2 },
      { mat: 'dark', lo: [[-0.50, 0.33], [0.50, 0.33]], hi: [[-0.45, 0.40], [0.45, 0.40]], round: 0.2, offset: 0.003 },
      { mat: 'lightR', side: -1, lo: [[0.45, 0.80], [0.84, 0.78]], hi: [[0.45, 0.86], [0.82, 0.86]], round: 0.2 },
    ],
    extraPanels: [
      { mat: 'glass', mesh: f => panel(f, { plane: 'xy', lo: [[-1.15, -0.50], [0.70, -0.50]], hi: [[-1.15, 0.50], [0.70, 0.50]], offset: 0.004, ns: 40, nt: 20, round: 0.05 }) },
    ],
    extra: [
      S('ayna', 'dark', mirror(Uk(0.015, rbox([1.05, 1.0, 0.99], [0.05, 0.07, 0.04], 0.03), capsule([1.05, 0.9, 0.95], [1.05, 0.97, 0.98], 0.012))), [[0.95, -1.12, 0.88], [1.15, 1.12, 1.07]], 0.007),
    ],
  });
  return {
    title: '2012 elektrikli sedan',
    materials: { ...MAT, paint: paint('#183766', { metal: 0.6, rough: 0.25 }) },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.24, style: 'alasim', rimR: R * 0.72 }), rear: wheel({ R, W: 0.24, style: 'alasim', rimR: R * 0.72 }) },
    meta: { length: 4.95, wheelR: R },
  };
}

/* =========================== 2030: otonom kapsül =========================== */
function future() {
  const WB = 3.0, R = 0.37, track = 0.82;
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.6, kEnd: 0.1,
    split: { mat: 'glass', g: (x, y, z) => z - 1.04 },
    lower: [
      [-2.10, 0.70, 0.40, 0.92, 0.20, 0.15, 0.04],
      [-1.95, 0.86, 0.28, 1.00, 0.25, 0.18, 0.06],
      [-1.00, 0.92, 0.24, 1.02, 0.28, 0.20, 0.08],
      [1.00, 0.92, 0.24, 1.02, 0.28, 0.20, 0.08],
      [1.95, 0.86, 0.28, 0.98, 0.25, 0.18, 0.06],
      [2.10, 0.70, 0.40, 0.88, 0.20, 0.15, 0.04],
    ],
    cabin: [
      [-1.95, 0.70, 0.90, 1.10, 0.10, 0.03, 0.10],
      [-1.50, 0.80, 0.90, 1.50, 0.35, 0.03, 0.20],
      [-0.50, 0.84, 0.90, 1.62, 0.40, 0.03, 0.22],
      [0.60, 0.84, 0.90, 1.62, 0.40, 0.03, 0.22],
      [1.50, 0.80, 0.90, 1.42, 0.35, 0.03, 0.20],
      [1.95, 0.70, 0.90, 1.06, 0.10, 0.03, 0.10],
    ],
    kCab: 0.08,
    lamps: [
      { mat: 'glow', lo: [[-0.78, 0.80], [0.78, 0.80]], hi: [[-0.78, 0.83], [0.78, 0.83]], round: 0.05, offset: 0.004 },
      { mat: 'lightR', side: -1, lo: [[-0.78, 0.80], [0.78, 0.80]], hi: [[-0.78, 0.84], [0.78, 0.84]], round: 0.05, offset: 0.004 },
      { mat: 'dark', plane: 'xz', lo: [[-1.5, 0.32], [1.5, 0.32]], hi: [[-1.5, 0.40], [1.5, 0.40]], round: 0.04, offset: 0.003 },
    ],
    extra: [
      S('lidar', 'glass', U(cyl('z', [0.35, 0, 1.66], 0.10, 0.05, 0.02)), [[0.2, -0.15, 1.58], [0.5, 0.15, 1.75]], 0.006),
      S('lidar halka', 'glow', torus('z', [0.35, 0, 1.70], 0.10, 0.008), [[0.2, -0.15, 1.65], [0.5, 0.15, 1.75]], 0.004),
      S('algılayıcı', 'dark', U(...[[1.98, 0.6], [1.98, -0.6], [-1.98, 0.6], [-1.98, -0.6]].map(([x, y]) => ellipsoid([x, y, 0.62], [0.05, 0.06, 0.035]))), [[-2.1, -0.75, 0.5], [2.1, 0.75, 0.72]], 0.006),
    ],
  });
  return {
    title: '2030 otonom kapsül',
    materials: { ...MAT, paint: paint('#eceff2', { metal: 0.1, rough: 0.3 }), glass: { ...MAT.glass, color: '#0c1218' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.22, style: 'gelecek' }), rear: wheel({ R, W: 0.22, style: 'gelecek' }) },
    meta: { length: 4.3, wheelR: R },
  };
}

export const CARS = { cugnot, benz, modelT, streamline, fins, compact, sedan90, hybrid, ev, future };
