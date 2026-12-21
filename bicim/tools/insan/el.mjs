// tools/insan/el.mjs: el (sol; sağ el ayna). Yerel çerçeve: u bilekten parmaklara, v işaret→serçe, w avuç yönü.
// Ölçüler (yetişkin erkek el antropometrisi): el boyu 190 mm, avuç genişliği 85 mm, orta parmak 89 mm (MCP'den uca),
// falanks oranları ≈ 0,48 / 0,29 / 0,23; parmak genişliği 17–20 mm, uca doğru incelir; kesit hafif basık.
// Avuç: tenar (başparmak kası) ve hipotenar tümsekleri, avuç çukuru, eklem (MCP) tümsekleri; parmaklarda eklem
// boğumları, parmak ucu yastığı, tırnak plakası ve tırnak oluğu.
import { smin, smax, ssub, sm, mix, clamp, ellipsoid, ellipsoidR, frame, roundCone, roundBox } from './sdf.mjs';

const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const add = (a, b) => a.map((x, i) => x + b[i]), sc = (a, s) => a.map(x => x * s), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rotAx = (v, ax, ang) => { const k = nrm(ax), c = Math.cos(ang), s = Math.sin(ang), d = dot(k, v), x = cross(k, v); return v.map((vi, i) => vi * c + x[i] * s + k[i] * d * (1 - c)); };

export function buildHand(W, F0, A0, mirrored = false) {
  const F = nrm(F0);
  let A = nrm(A0.map((x, i) => x - dot(A0, F) * F[i]));
  const N = sc(nrm(cross(A, F)), mirrored ? -1 : 1);             // avuç yönü (+w); sağ elde ayna
  const toL = (x, y, z) => { const p = [x - W[0], y - W[1], z - W[2]]; return [dot(p, F), dot(p, A), dot(p, N)]; };
  const toW = (u, v, w) => [W[0] + u * F[0] + v * A[0] + w * N[0], W[1] + u * F[1] + v * A[1] + w * N[1], W[2] + u * F[2] + v * A[2] + w * N[2]];
  const D = Math.PI / 180;
  // --- parmaklar (yerel) ---
  const FING = [
    // MCP (u, v, w), yelpaze (°), boylar, yarıçaplar (MCP, PIP, DIP, uç)
    { mcp: [0.0930, -0.0270, 0.0000], fan: -6, L: [0.042, 0.025, 0.020], r: [0.0098, 0.0088, 0.0078, 0.0070] },
    { mcp: [0.0975, -0.0080, 0.0000], fan: 0, L: [0.046, 0.028, 0.021], r: [0.0100, 0.0090, 0.0080, 0.0071] },
    { mcp: [0.0935, 0.0110, 0.0005], fan: 6, L: [0.043, 0.026, 0.020], r: [0.0094, 0.0084, 0.0075, 0.0067] },
    { mcp: [0.0850, 0.0280, 0.0015], fan: 13, L: [0.034, 0.020, 0.018], r: [0.0082, 0.0073, 0.0066, 0.0060] },
  ];
  const flex = [6, 9, 6];   // dinlenmede hafif büküm (°): MCP, PIP, DIP
  const fingers = FING.map(fg => {
    let d = [Math.cos(fg.fan * D), Math.sin(fg.fan * D), 0];
    const pts = [fg.mcp]; let p = fg.mcp;
    for (let j = 0; j < 3; j++) {
      d = nrm(rotAx(d, cross(d, [0, 0, 1]), -flex[j] * D));   // avuç yönüne (+w) bük
      p = add(p, sc(d, fg.L[j])); pts.push(p);
    }
    return { ...fg, pts };
  });
  // başparmak: CMC avucun kök-iç köşesinde; işaret parmağına göre ≈40° açık, avuç yönüne ≈30° döner
  const tCMC = [0.0180, -0.0230, 0.0090];
  const tDir = [nrm([0.70, -0.56, 0.44]), nrm([0.80, -0.36, 0.48]), nrm([0.86, -0.22, 0.46])];
  const tL = [0.044, 0.032, 0.028], tR = [0.0125, 0.0105, 0.0097, 0.0086];
  const thumb = [tCMC]; { let p = tCMC; for (let j = 0; j < 3; j++) { p = add(p, sc(tDir[j], tL[j])); thumb.push(p); } }

  // --- SDF parçaları (yerel) ---
  const segs = [];
  fingers.forEach((fg, i) => { for (let j = 0; j < 3; j++) segs.push({ f: roundCone(fg.pts[j], fg.pts[j + 1], fg.r[j], fg.r[j + 1]), finger: i + 2, j, a: fg.pts[j], b: fg.pts[j + 1], r0: fg.r[j], r1: fg.r[j + 1] }); });
  for (let j = 0; j < 3; j++) segs.push({ f: roundCone(thumb[j], thumb[j + 1], tR[j], tR[j + 1]), finger: 1, j, a: thumb[j], b: thumb[j + 1], r0: tR[j], r1: tR[j + 1] });
  const palm = roundBox([0.050, 0.0005, 0.0010], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0.046, 0.0385, 0.0098], 0.0090);
  const thenar = ellipsoidR([0.0300, -0.0215, 0.0085], frame([0.75, -0.55, 0.30], [0, 0, 1]), [0.030, 0.0160, 0.0110]);
  const hypoth = ellipsoidR([0.0470, 0.0300, 0.0070], frame([1, 0.15, 0], [0, 0, 1]), [0.034, 0.0125, 0.0095]);
  const wrist = ellipsoid([0.0000, 0.0020, 0.0000], [0.026, 0.0290, 0.0165]);
  const palmHollow = ellipsoid([0.0560, 0.0020, 0.0175], [0.030, 0.0200, 0.0080]);
  const knuck = fingers.map(fg => ellipsoid(add(fg.mcp, [0.001, 0, -0.0055]), [0.0095, fg.r[0] * 0.95, 0.0065]));
  // parmak arası perde (interdigital): MCP'lerin hemen önünde avuç tarafında ince doku
  const web = (u, v, w) => {
    let d = 1e9;
    for (let i = 0; i < 3; i++) { const a = fingers[i].pts[1], b = fingers[i + 1].pts[1]; const m = [(fingers[i].mcp[0] + fingers[i + 1].mcp[0]) / 2 + 0.010, (a[1] + b[1]) / 2, 0.004]; d = Math.min(d, Math.hypot((u - m[0]) / 0.010, (v - m[1]) / 0.008, (w - m[2]) / 0.006) - 1); }
    return d * 0.006;
  };
  const local = (u, v, w) => {
    let d = smin(palm(u, v, w), thenar(u, v, w), 0.010);
    d = smin(d, hypoth(u, v, w), 0.010);
    d = smin(d, wrist(u, v, w), 0.020);
    for (const k of knuck) d = smin(d, k(u, v, w), 0.006);
    d = smin(d, web(u, v, w), 0.004);
    d = ssub(d, palmHollow(u, v, w), 0.010);
    // parmaklar: falankslar arası küçük harman (eklem boğumu biraz belirgin kalsın)
    for (let i = 0; i < 4; i++) {
      let df = 1e9;
      for (const s of segs) if (s.finger === i + 2) df = smin(df, s.f(u, v, w), 0.0025);
      d = smin(d, df, i === 3 ? 0.006 : 0.007);
    }
    let dt = 1e9; for (const s of segs) if (s.finger === 1) dt = smin(dt, s.f(u, v, w), 0.003);
    d = smin(d, dt, 0.012);
    return d;
  };
  // tırnak, eklem çizgileri, parmak ucu yastığı (yer değiştirme)
  const detail = (u, v, w) => {
    let dd = 0;
    for (const s of segs) {
      const ab = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]], L = Math.hypot(...ab), e = ab.map(x => x / L);
      const p = [u - s.a[0], v - s.a[1], w - s.a[2]], t = dot(p, e);
      if (t < -0.006 || t > L + 0.008) continue;
      const q = p.map((x, i) => x - t * e[i]);
      // sırt yönü: parmaklarda −w (el sırtı), başparmakta parmağın kendi sırtı
      let dors = s.finger === 1 ? nrm(cross(e, [0.35, 1, 0.15])) : nrm([-e[2] * e[0], -e[2] * e[1], -(1 - e[2] * e[2])].map(x => -x));
      if (s.finger !== 1) { const dz = [0, 0, -1]; dors = nrm(dz.map((x, i) => x - dot(dz, e) * e[i])); }
      if (s.finger === 1 && dot(dors, [0, 0, -1]) < 0) dors = sc(dors, -1);
      const lat = cross(e, dors);
      const qd = dot(q, dors), ql = dot(q, lat), r = mix(s.r0, s.r1, clamp(t / L, 0, 1));
      // tırnak (uç falanks): sırt yüzünde elips
      if (s.j === 2) {
        const su = (t / L - 0.62) / 0.40, sv = ql / (0.78 * r);
        const qn = Math.hypot(su, sv);
        if (qd > 0.25 * r) {
          const wD = sm(0.25 * r, 0.6 * r, qd);
          dd += wD * (0.00028 * Math.exp(-(((qn - 1) / 0.10) ** 2)) * sm(-0.9, -0.2, su) - 0.00020 * (1 - sm(0.92, 1.0, qn)));
        }
        // parmak ucu yastığı (avuç yüzü dolgun)
        if (qd < -0.2 * r) dd -= 0.0010 * Math.exp(-(((t / L - 0.55) / 0.30) ** 2)) * sm(-0.2 * r, -0.8 * r, qd);
      }
      // avuç tarafı eklem çizgileri (falanks başında ve sonunda)
      if (qd < -0.3 * r) {
        const cr = Math.exp(-((t / 0.0012) ** 2)) + (s.j < 2 ? 0 : 0);
        dd += 0.00022 * cr * sm(-0.3 * r, -0.8 * r, qd);
      }
      // sırt eklem kırışıkları (PIP/DIP üstünde)
      if (qd > 0.3 * r && s.j > 0) dd += 0.00018 * Math.exp(-((t / 0.0035) ** 2)) * (0.6 + 0.4 * Math.sin(t * 2600));
    }
    // avuç çizgileri (yaşam, baş, kalp çizgisi): avuç yüzünde sığ oluklar
    if (w > 0.008) {
      const lines = [
        [[0.020, -0.012], [0.045, -0.010], [0.070, -0.022]],   // yaşam çizgisi (tenar çevresi)
        [[0.060, -0.034], [0.062, -0.005], [0.068, 0.022]],    // baş çizgisi
        [[0.078, -0.020], [0.076, 0.005], [0.072, 0.036]],     // kalp çizgisi
      ];
      for (const L3 of lines) for (let i = 0; i < 2; i++) {
        const a = L3[i], b = L3[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], t = clamp(((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey), 0, 1);
        const dist = Math.hypot(u - a[0] - ex * t, v - a[1] - ey * t);
        dd += 0.00035 * Math.exp(-((dist / 0.0009) ** 2)) * sm(0.008, 0.013, w);
      }
    }
    return dd;
  };
  const f = (x, y, z) => { const [u, v, w] = toL(x, y, z); if (u < -0.06 || u > 0.22 || Math.abs(v) > 0.08 || Math.abs(w) > 0.07) return 0.03; return local(u, v, w) + detail(u, v, w); };
  // kemikler (dünya)
  const bones = {};
  const Wt = toW(0.030, 0.004, 0);
  bones['wrist'] = [W, Wt];
  ['metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4'].forEach((n, i) => { const base = toW(0.030, i < 2 ? -0.004 : 0.010, 0); bones[n] = [base, toW(...fingers[i].mcp)]; });
  fingers.forEach((fg, i) => { for (let j = 0; j < 3; j++) bones[`finger${i + 2}-${j + 1}`] = [toW(...fg.pts[j]), toW(...fg.pts[j + 1])]; });
  for (let j = 0; j < 3; j++) bones[`finger1-${j + 1}`] = [toW(...thumb[j]), toW(...thumb[j + 1])];
  const parents = { wrist: 'lowerarm02', metacarpal1: 'wrist', metacarpal2: 'wrist', metacarpal3: 'wrist', metacarpal4: 'wrist', 'finger1-1': 'wrist', 'finger1-2': 'finger1-1', 'finger1-3': 'finger1-2' };
  for (let i = 2; i <= 5; i++) { parents[`finger${i}-1`] = `metacarpal${i - 1}`; parents[`finger${i}-2`] = `finger${i}-1`; parents[`finger${i}-3`] = `finger${i}-2`; }
  // ağırlık için parçalar: her falanks ayrı kemik, avuç → metakarpallar/bilek
  const wparts = [];
  for (const s of segs) wparts.push({ bone: `finger${s.finger}-${s.j + 1}`, f: (x, y, z) => { const [u, v, w] = toL(x, y, z); return s.f(u, v, w); } });
  wparts.push({ bone: 'palm', f: (x, y, z) => { const [u, v, w] = toL(x, y, z); return smin(smin(palm(u, v, w), hypoth(u, v, w), 0.01), thenar(u, v, w), 0.01); } });
  return { f, toL, toW, bones, parents, wparts, fingers, thumb, frame: { F, A, N } };
}
