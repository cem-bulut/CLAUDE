// Mimari yapı kiti: duvar, doğrama, döşeme, mobilya ve bitki (films/ev.js).
//
// Tüm dikdörtgen parçalar malzemeye göre tek bir ağda birleştirilir (yüzlerce kutu = birkaç nesne). Ağ dünya
// başlangıcında durduğu için yordamsal kaplamalar (taş, sıva, karo, parke) dünya konumuyla çalışır: parçalı
// duvarda taş deseni ve sıva lekeleri ek yerinde kesilmez.
//
// Konum: metre, Z yukarı. Kutular sınırlarla verilir: bx(x0, x1, y0, y1, z0, z1, 'malzeme', {round, seg}).
import { rng } from './doga.js';

export function kit(api) {
  const { THREE, PM } = api, V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------------- malzemeler ----------------
  const M = {
    stone: { color: '#b39a78', rough: 0.85, surf: { type: 'stone', scale: 3.9, vein: '#a59d8d' } },
    plaster: { color: '#eeebe4', rough: 0.9, surf: { type: 'plaster', dust: 0.35, dustTop: 0.5 } },
    plasterIn: { color: '#f2f0eb', rough: 0.92, surf: { type: 'plaster' } },
    frame: { color: '#2c2f32', rough: 0.4, metal: 0.25, clearcoat: 0.2, clearcoatRough: 0.3 },
    glass: { color: '#eef6f3', transmission: 1, ior: 1.5, rough: 0, castShadow: false },
    sill: { color: '#dcd3c3', rough: 0.45, surf: { type: 'marble', scale: 2, vein: '#c2b59d' } },
    trav: { color: '#dccfb7', rough: 0.6, surf: { type: 'tile', axis: 'z', scale: 1.6667, vein: '#cbbea6' } },
    coping: { color: '#e2d8c4', rough: 0.5, surf: { type: 'marble', scale: 1.3, vein: '#cdbea2' } },
    mosaicZ: { color: '#3a97ad', rough: 0.12, surf: { type: 'tile', axis: 'z', scale: 40, vein: '#dfe6e4' } },
    mosaicX: { color: '#3a97ad', rough: 0.12, surf: { type: 'tile', axis: 'x', scale: 40, vein: '#dfe6e4' } },
    mosaicY: { color: '#3a97ad', rough: 0.12, surf: { type: 'tile', axis: 'y', scale: 40, vein: '#dfe6e4' } },
    water: { color: '#d2efec', transmission: 1, ior: 1.333, rough: 0.012, castShadow: false },
    teakX: { color: '#8e6542', rough: 0.55, surf: { type: 'wood', axis: 'x', scale: 1.1 } },
    teakY: { color: '#8e6542', rough: 0.55, surf: { type: 'wood', axis: 'y', scale: 1.1 } },
    teakZ: { color: '#8e6542', rough: 0.55, surf: { type: 'wood', axis: 'z', scale: 1.1 } },
    soffit: { color: '#9b6d46', rough: 0.5, surf: { type: 'wood', axis: 'x', scale: 1.2, offset: [0.31, 0.13, 0.37] } },
    soffit2: { color: '#8c6040', rough: 0.52, surf: { type: 'wood', axis: 'x', scale: 1.3, offset: [0.7, 0.42, 0.11] } },
    soffit3: { color: '#a57650', rough: 0.48, surf: { type: 'wood', axis: 'x', scale: 1.1, offset: [0.12, 0.57, 0.29] } },
    oakFloor: { color: '#b48c62', rough: 0.36, clearcoat: 0.25, clearcoatRough: 0.28, surf: { type: 'parquet', axis: 'z', scale: 5 } },
    oak: { color: '#b98f63', rough: 0.45, clearcoat: 0.2, surf: { type: 'wood', axis: 'x', scale: 1.4, offset: [0.27, 0.19, 0.4] } },
    oakY: { color: '#b98f63', rough: 0.45, clearcoat: 0.2, surf: { type: 'wood', axis: 'y', scale: 1.4, offset: [0.21, 0.33, 0.4] } },
    walnut: { color: '#5a3d29', rough: 0.4, clearcoat: 0.3, surf: { type: 'wood', axis: 'x', scale: 1.3, offset: [0.3, 0.16, 0.42] } },
    concrete: { color: '#aaa59d', rough: 0.85, surf: { type: 'concrete', scale: 1 } },
    gravel: { color: '#bdb2a0', rough: 1, surf: { type: 'stone', scale: 55, vein: '#6d665c' } },
    steel: { color: '#2a2c2e', rough: 0.38, metal: 0.55, clearcoat: 0.2 },
    alu: { color: '#a3a6a8', rough: 0.3, metal: 0.9, surf: { type: 'brushed', axis: 'x' } },
    brass: { color: '#c8a062', rough: 0.25, metal: 1 },
    marble: { color: '#ebe8e3', rough: 0.14, surf: { type: 'marble', scale: 1.8, vein: '#a9a7a3' } },
    sage: { color: '#6c7766', rough: 0.55, clearcoat: 0.1 },
    linen: { color: '#d8d0c2', rough: 0.85, sheen: 0.5, sheenColor: '#ffffff', sheenRough: 0.6, surf: { type: 'fabric' } },
    linenDark: { color: '#6b6359', rough: 0.85, sheen: 0.4, sheenColor: '#d8d0c2', surf: { type: 'fabric' } },
    terra: { color: '#b0603f', rough: 0.8, sheen: 0.3, sheenColor: '#e8b08a', surf: { type: 'fabric' } },
    olive: { color: '#7d7b52', rough: 0.85, sheen: 0.4, sheenColor: '#d8d6a8', surf: { type: 'fabric' } },
    rug: { color: '#cfc4b0', rough: 0.95, sheen: 0.6, sheenColor: '#ffffff', sheenRough: 0.7, surf: { type: 'fabric' } },
    leather: { color: '#7a4a2c', rough: 0.5, surf: { type: 'leather' } },
    white: { color: '#f3f2ee', rough: 0.5 },
    black: { color: '#1d1e1f', rough: 0.5 },
    ceramic: { color: '#e9e4da', rough: 0.25, clearcoat: 0.6 },
    terracotta: { color: '#a8603e', rough: 0.85 },
    soil: { color: '#3d3127', rough: 1 },
    cushion: { color: '#f0ece3', rough: 0.9, sheen: 0.5, sheenColor: '#ffffff', surf: { type: 'fabric' } },
    bark: { color: '#756a5c', rough: 0.95, surf: { type: 'concrete', scale: 6 } },
    book1: { color: '#7d3b2a', rough: 0.7 }, book2: { color: '#2e4b5c', rough: 0.7 }, book3: { color: '#c9b991', rough: 0.7 },
    book4: { color: '#41553b', rough: 0.7 }, book5: { color: '#e4ddcd', rough: 0.7 },
    art1: { color: '#c46f4a', rough: 0.9 }, art2: { color: '#2d4f6b', rough: 0.9 }, art3: { color: '#e8dfcc', rough: 0.9 },
  };
  const def = (k, m) => (M[k] = m);

  // ---------------- birleşik ağlar ----------------
  const batches = new Map();
  function batch(key) {
    if (!batches.has(key)) batches.set(key, { verts: [], faces: [] });
    return batches.get(key);
  }
  function addPM(key, pm, dx = 0, dy = 0, dz = 0) {
    const b = batch(key), o = b.verts.length;
    for (const v of pm.verts) b.verts.push(V(v.x + dx, v.y + dy, v.z + dz));
    for (const f of pm.faces) b.faces.push(f.map(i => i + o));
  }
  /** sınırlarla kutu */
  function bx(x0, x1, y0, y1, z0, z1, key, o = {}) {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    if (sx < 1e-4 || sy < 1e-4 || sz < 1e-4) return;
    const r = Math.min(o.round ?? 0.003, sx / 2.2, sy / 2.2, sz / 2.2);
    addPM(key, PM.roundedBox([sx, sy, sz], r, r > 0 ? (o.seg ?? 1) : 1), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }
  /** dönüşlü kutu: merkez c, boyut s, z çevresinde yaw (derece) */
  function rbx(c, s, yaw, key, o = {}) {
    const r = Math.min(o.round ?? 0.003, s[0] / 2.2, s[1] / 2.2, s[2] / 2.2);
    const pm = PM.roundedBox(s, r, r > 0 ? (o.seg ?? 1) : 1), a = yaw * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    for (const v of pm.verts) { const x = v.x, y = v.y; v.x = x * ca - y * sa; v.y = x * sa + y * ca; }
    addPM(key, pm, c[0], c[1], c[2]);
  }
  /** Yerel çerçeve: (ox, oy) başlangıç, rot 0/90/180/270. Yerel dikdörtgen → dünya dikdörtgeni. */
  function frame(ox, oy, rot = 0, oz = 0) {
    const r = ((rot % 360) + 360) % 360;
    const map = (x, y) => r === 0 ? [ox + x, oy + y] : r === 90 ? [ox - y, oy + x] : r === 180 ? [ox - x, oy - y] : [ox + y, oy - x];
    const L = (x0, x1, y0, y1, z0, z1, key, o) => {
      const [ax, ay] = map(x0, y0), [bx_, by] = map(x1, y1);
      bx(Math.min(ax, bx_), Math.max(ax, bx_), Math.min(ay, by), Math.max(ay, by), z0 + oz, z1 + oz, key, o);
    };
    L.pt = (x, y, z) => { const [a, b] = map(x, y); return [a, b, z + oz]; };
    L.rot = r;
    return L;
  }
  function flush() {
    const out = {};
    for (const [key, b] of batches) {
      if (!b.verts.length) continue;
      const mat = M[key] || {};
      out[key] = api.meshFrom(new PM.PolyMesh(b.verts, b.faces), { name: key, smooth: 35, ...mat });
    }
    batches.clear();
    return out;
  }

  // ---------------- duvar ----------------
  /** Eksene hizalı duvar. dir 'x': x boyunca uzanır (a = x, n = y); 'y': y boyunca (a = y, n = x).
   *  holes: [{a0, a1, z0, z1}] — boşluklar (pencere/kapı). */
  function wall(dir, a0, a1, n0, n1, z0, z1, holes, key) {
    const put = (A0, A1, Z0, Z1) => dir === 'x' ? bx(A0, A1, n0, n1, Z0, Z1, key, { round: 0 }) : bx(n0, n1, A0, A1, Z0, Z1, key, { round: 0 });
    const hs = [...(holes || [])].sort((p, q) => p.a0 - q.a0);
    let a = a0;
    for (const h of hs) { put(a, h.a0, z0, z1); put(h.a0, h.a1, z0, h.z0); put(h.a0, h.a1, h.z1, z1); a = h.a1; }
    put(a, a1, z0, z1);
  }

  // ---------------- doğrama ----------------
  /** Pencere/sürme kapı. dir: cephe doğrultusu ('x' ya da 'y'); c: kasanın normal eksendeki ortası; a0..a1, z0..z1
   *  boşluk; o: {panels, slide, door, out (dış yön ±1), face (dış duvar yüzü, denizlik için), inFace (iç yüz), handle} */
  function glazing(dir, c, a0, a1, z0, z1, o = {}) {
    const n = o.panels || 1, fw = o.frame ?? 0.055, dp = o.depth ?? 0.11, out = o.out ?? -1;
    const P = (A0, A1, N0, N1, Z0, Z1, key, oo) => dir === 'x' ? bx(A0, A1, Math.min(N0, N1), Math.max(N0, N1), Z0, Z1, key, oo) : bx(Math.min(N0, N1), Math.max(N0, N1), A0, A1, Z0, Z1, key, oo);
    const F = 'frame', r = { round: 0.002 };
    // kasa
    P(a0, a1, c - dp / 2, c + dp / 2, z1 - fw, z1, F, r);
    P(a0, a1, c - dp / 2, c + dp / 2, z0, z0 + (o.door ? 0.025 : fw), F, r);
    P(a0, a0 + fw, c - dp / 2, c + dp / 2, z0, z1, F, r);
    P(a1 - fw, a1, c - dp / 2, c + dp / 2, z0, z1, F, r);
    // kanatlar
    const W = (a1 - a0 - 2 * fw) / n, sw = o.sash ?? 0.05, zb = z0 + (o.door ? 0.025 : fw), zt = z1 - fw;
    for (let i = 0; i < n; i++) {
      const lap = o.slide && n > 1 ? 0.025 : 0;
      const s0 = a0 + fw + i * W - (i > 0 ? lap : 0), s1 = a0 + fw + (i + 1) * W + (i < n - 1 ? lap : 0);
      const off = o.slide ? (i % 2 ? 1 : -1) * 0.024 * -out : 0, cc = c + off, d2 = o.slide ? 0.022 : 0.03;
      P(s0, s1, cc - d2, cc + d2, zb, zb + sw, F, r); P(s0, s1, cc - d2, cc + d2, zt - sw, zt, F, r);
      P(s0, s0 + sw, cc - d2, cc + d2, zb, zt, F, r); P(s1 - sw, s1, cc - d2, cc + d2, zb, zt, F, r);
      P(s0 + sw - 0.004, s1 - sw + 0.004, cc - 0.006, cc + 0.006, zb + sw - 0.004, zt - sw + 0.004, 'glass', { round: 0.001 });
      // kulp (içte): sürme kapıda dikey çubuk, pencerede küçük kol
      if (o.handle !== false && (o.slide ? i % 2 === 0 : i === n - 1)) {
        const hn = cc - out * (d2 + 0.012), ha = o.slide ? s1 - sw / 2 : s1 - sw / 2, hz = o.door ? 1.05 : (zb + zt) / 2;
        P(ha - 0.008, ha + 0.008, hn - 0.01, hn + 0.01, hz - (o.slide ? 0.22 : 0.06), hz + (o.slide ? 0.22 : 0.02), 'alu', { round: 0.004, seg: 2 });
      }
    }
    // denizlik (dışta, eğimli yerine damlalıklı ince taş) ve iç denizlik
    if (o.face != null && !o.door) {
      P(a0 - 0.03, a1 + 0.03, c + out * dp / 2, o.face + out * 0.045, z0 - 0.035, z0, 'sill', { round: 0.004, seg: 2 });
    }
    if (o.face != null && o.door) P(a0, a1, c + out * dp / 2, o.face + out * 0.01, z0 - 0.03, z0 + 0.005, 'frame', r);
    if (o.inFace != null && !o.door) P(a0 - 0.02, a1 + 0.02, c - out * dp / 2, o.inFace - out * 0.025, z0 - 0.025, z0, 'sill', { round: 0.004, seg: 2 });
  }

  // ---------------- mobilya ----------------
  /** Kanepe: yerel çerçevede (0,0) sol arka köşe, x boyunca genişlik, +y öne. */
  function sofa(F, w = 2.6, d = 0.98, o = {}) {
    const fab = o.fabric || 'linen', base = o.base || 'oak';
    F(0.04, w - 0.04, 0.06, d - 0.06, 0.0, 0.06, base, { round: 0.006, seg: 2 });               // kaide
    F(0, w, 0, d, 0.06, 0.4, fab, { round: 0.05, seg: 3 });                                       // gövde
    F(0, w, 0, 0.24, 0.4, 0.78, fab, { round: 0.08, seg: 3 });                                    // sırt
    F(0, 0.22, 0.2, d, 0.4, 0.62, fab, { round: 0.07, seg: 3 }); F(w - 0.22, w, 0.2, d, 0.4, 0.62, fab, { round: 0.07, seg: 3 });
    const n = Math.max(2, Math.round((w - 0.44) / 0.85)), cw = (w - 0.44) / n;
    for (let i = 0; i < n; i++) {
      F(0.22 + i * cw + 0.006, 0.22 + (i + 1) * cw - 0.006, 0.24, d - 0.02, 0.4, 0.55, fab, { round: 0.06, seg: 3 });   // oturma minderi
      F(0.22 + i * cw + 0.02, 0.22 + (i + 1) * cw - 0.02, 0.2, 0.42, 0.52, 0.94, fab, { round: 0.09, seg: 3 });   // sırt minderi
    }
    if (o.pillows) for (const [px, k] of o.pillows) F(px, px + 0.46, 0.4, 0.56, 0.54, 0.98, k, { round: 0.1, seg: 3 });
  }
  function armchair(F, o = {}) {
    const fab = o.fabric || 'terra';
    for (const [x, y] of [[0.06, 0.06], [0.74, 0.06], [0.06, 0.7], [0.74, 0.7]]) F(x - 0.02, x + 0.02, y - 0.02, y + 0.02, 0, 0.2, 'oak', { round: 0.008, seg: 2 });
    F(0, 0.8, 0, 0.78, 0.2, 0.42, fab, { round: 0.05, seg: 3 });
    F(0, 0.8, 0, 0.2, 0.42, 0.82, fab, { round: 0.07, seg: 3 });
    F(0, 0.14, 0.16, 0.78, 0.42, 0.6, fab, { round: 0.06, seg: 3 }); F(0.66, 0.8, 0.16, 0.78, 0.42, 0.6, fab, { round: 0.06, seg: 3 });
    F(0.14, 0.66, 0.2, 0.76, 0.42, 0.5, fab, { round: 0.05, seg: 3 });
  }
  /** Masa: tabla w×d, yükseklik h, ayak türü */
  function table(F, w, d, h = 0.75, top = 'oak', leg = 'oak', o = {}) {
    const t = o.top ?? 0.04, li = o.inset ?? 0.08, lw = o.leg ?? 0.06;
    F(0, w, 0, d, h - t, h, top, { round: 0.006, seg: 2 });
    for (const [x, y] of [[li, li], [w - li - lw, li], [li, d - li - lw], [w - li - lw, d - li - lw]]) F(x, x + lw, y, y + lw, 0, h - t, leg, { round: 0.006, seg: 2 });
    if (o.apron !== false) { F(li, w - li, li + 0.01, li + 0.03, h - t - 0.08, h - t, leg, { round: 0.003 }); F(li, w - li, d - li - 0.03, d - li - 0.01, h - t - 0.08, h - t, leg, { round: 0.003 }); }
  }
  /** Sandalye (yerel: oturan +y'ye bakar, arka y = 0) */
  function chair(F, o = {}) {
    const wd = o.wood || 'oak', fab = o.fabric || 'linenDark', s = 0.46;
    for (const [x, y] of [[0.03, 0.03], [s - 0.06, 0.03], [0.03, s - 0.06], [s - 0.06, s - 0.06]]) F(x, x + 0.03, y, y + 0.03, 0, 0.44, wd, { round: 0.006, seg: 2 });
    F(0, s, 0, s, 0.42, 0.47, fab, { round: 0.02, seg: 3 });
    F(0.03, 0.06, 0.0, 0.03, 0.44, 0.84, wd, { round: 0.006, seg: 2 }); F(s - 0.06, s - 0.03, 0.0, 0.03, 0.44, 0.84, wd, { round: 0.006, seg: 2 });
    F(0.02, s - 0.02, 0.0, 0.025, 0.64, 0.82, wd, { round: 0.008, seg: 2 });
  }
  function stool(F, o = {}) {
    for (const [x, y] of [[0.02, 0.02], [0.32, 0.02], [0.02, 0.32], [0.32, 0.32]]) F(x, x + 0.03, y, y + 0.03, 0, 0.74, o.leg || 'steel', { round: 0.005, seg: 2 });
    F(0.01, 0.36, 0.05, 0.08, 0.28, 0.3, 'steel', { round: 0.004 }); F(0.01, 0.36, 0.29, 0.32, 0.28, 0.3, 'steel', { round: 0.004 });
    F(0, 0.37, 0, 0.37, 0.74, 0.79, o.seat || 'leather', { round: 0.02, seg: 3 });
  }
  function bed(F, w = 1.8, l = 2.1, o = {}) {
    F(0, w, 0, l, 0, 0.3, o.base || 'oak', { round: 0.01, seg: 2 });
    F(-0.04, w + 0.04, -0.06, 0.02, 0, 1.1, o.head || 'linenDark', { round: 0.03, seg: 3 });
    F(0.02, w - 0.02, 0.04, l - 0.02, 0.3, 0.52, 'cushion', { round: 0.06, seg: 3 });
    F(0.0, w, 0.85, l + 0.02, 0.46, 0.56, o.cover || 'linen', { round: 0.04, seg: 3 });        // örtü
    F(0.1, w / 2 - 0.05, 0.1, 0.5, 0.52, 0.68, 'cushion', { round: 0.07, seg: 3 }); F(w / 2 + 0.05, w - 0.1, 0.1, 0.5, 0.52, 0.68, 'cushion', { round: 0.07, seg: 3 });
    F(0.05, w - 0.05, l - 0.55, l + 0.03, 0.55, 0.6, o.throw || 'terra', { round: 0.02, seg: 2 });
  }
  function lounger(F, o = {}) {
    F(0, 0.72, 0, 2.0, 0.0, 0.05, 'teakY', { round: 0.006 });
    for (const [x, y] of [[0.02, 0.05], [0.64, 0.05], [0.02, 1.85], [0.64, 1.85]]) F(x, x + 0.06, y, y + 0.08, 0.05, 0.3, 'teakZ', { round: 0.006 });
    F(0, 0.72, 0, 2.0, 0.3, 0.34, 'teakY', { round: 0.006 });
    F(0.03, 0.69, 0.55, 1.98, 0.34, 0.42, 'cushion', { round: 0.035, seg: 3 });
    F(0.03, 0.69, 0.04, 0.55, 0.34, 0.47, 'cushion', { round: 0.05, seg: 3 });   // baş yastığı (kalın minder)
  }
  /** Kitaplık: yerel (0,0) sol arka, w genişlik, h yükseklik, d derinlik; raflarda rastgele kitaplar */
  function shelf(F, w, h, d, seed = 4) {
    const R = rng(seed), books = ['book1', 'book2', 'book3', 'book4', 'book5'];
    F(0, 0.03, 0, d, 0, h, 'walnut', { round: 0.003 }); F(w - 0.03, w, 0, d, 0, h, 'walnut', { round: 0.003 });
    const nS = Math.round(h / 0.38);
    for (let s = 0; s <= nS; s++) {
      const z = s * (h - 0.03) / nS;
      F(0.03, w - 0.03, 0, d, z, z + 0.03, 'walnut', { round: 0.003 });
      if (s === nS) break;
      let x = 0.05 + R() * 0.1;
      while (x < w - 0.15) {
        if (R() < 0.12) { x += 0.12 + R() * 0.2; continue; }
        const bw = 0.022 + R() * 0.03, bh = 0.2 + R() * 0.1, bd = d * (0.7 + R() * 0.25);
        F(x, x + bw, 0.01, 0.01 + bd, z + 0.03, z + 0.03 + bh, books[Math.floor(R() * books.length)], { round: 0.002 });
        x += bw + 0.002;
      }
    }
  }
  /** Çerçeveli soyut tablo (duvara dik eksen 'y' ise yüz −y'ye bakar) */
  function artwork(x0, x1, y, z0, z1, face = -1, kind = 0) {
    bx(x0, x1, Math.min(y, y + face * 0.03), Math.max(y, y + face * 0.03), z0, z1, 'black', { round: 0.002 });
    const yy = y + face * 0.031, w = x1 - x0, h = z1 - z0, a = Math.min(yy, yy - face * 0.002), b = Math.max(yy, yy - face * 0.002);
    bx(x0 + 0.04, x1 - 0.04, a - 0.001, b, z0 + 0.04, z1 - 0.04, 'art3', { round: 0 });
    const f = Math.min(yy + face * 0.002, yy), g = Math.max(yy + face * 0.002, yy);
    if (kind === 0) {
      bx(x0 + 0.12, x0 + w * 0.55, f, g, z0 + h * 0.3, z1 - 0.12, 'art1', { round: 0 });
      bx(x0 + w * 0.45, x1 - 0.14, f - face * 0.0005, g - face * 0.0005, z0 + 0.14, z0 + h * 0.52, 'art2', { round: 0 });
    } else {
      bx(x0 + 0.14, x1 - 0.14, f, g, z0 + h * 0.42, z0 + h * 0.5, 'art2', { round: 0 });
      bx(x0 + w * 0.3, x0 + w * 0.6, f - face * 0.0005, g - face * 0.0005, z0 + h * 0.55, z1 - 0.16, 'art1', { round: 0 });
    }
  }
  /** Sarkıt lamba: tavandan kablo + pirinç/opal kubbe; ışıyan iç yüzey */
  function pendant(x, y, zc, zb, o = {}) {
    const R = o.r ?? 0.2;
    api.mesh('cylinder', { name: 'Kablo', params: { radius: 0.003, depth: zc - zb }, p: [x, y, (zc + zb) / 2], color: '#111111', rough: 0.5 });
    api.lathe([[0.035, 0], [0.035, 0.02], [0.03, 0.05]], { name: 'Tavan göbeği', p: [x, y, zc - 0.05], segments: 32, color: '#c8a062', rough: 0.3, metal: 1 });
    const prof = [[0.012, 0.12]];
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; prof.push([0.012 + Math.sin(a) * R, 0.12 - (1 - Math.cos(a)) * R * 0.85]); }
    api.lathe(prof, { name: 'Lamba kubbesi', p: [x, y, zb - 0.12 + R * 0.85 - 0.02], segments: 48, side: 'double', color: o.color || '#c8a062', rough: 0.28, metal: o.metal ?? 1 });
    api.mesh('uvsphere', { name: 'Ampul', params: { radius: 0.035 }, p: [x, y, zb - 0.06], color: '#ffffff', emissive: '#ffd59a', emissiveStrength: o.glow ?? 0, rough: 0.3 });
  }
  /** Ayaklı lamba: tripod + keten abajur */
  function floorLamp(x, y, o = {}) {
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.4;
      api.tube([[x + Math.cos(a) * 0.25, y + Math.sin(a) * 0.25, 0], [x, y, 1.3]], 0.012, { name: 'Lamba ayağı', color: '#2a2c2e', rough: 0.4, metal: 0.6, segments: 8 });
    }
    api.lathe([[0.2, 0], [0.23, 0.32]], { name: 'Abajur', p: [x, y, 1.28], segments: 48, side: 'double', caps: false, color: '#ece4d4', rough: 0.9, sheen: 0.4, emissive: '#ffcf8a', emissiveStrength: o.glow ?? 0 });
  }
  /** Saksı (konik), toprak ve basit yapraklı bitki */
  function pot(x, y, z, r, h, key = 'concrete', plant = null) {
    api.lathe([[r * 0.78, 0], [r, h], [r * 0.93, h]], { name: 'Saksı', p: [x, y, z], segments: 40, caps: true, ...M[key] });
    bx(x - r * 0.65, x + r * 0.65, y - r * 0.65, y + r * 0.65, z + h - 0.05, z + h - 0.02, 'soil', { round: 0.01 });
    if (plant) plant(x, y, z + h - 0.03);
  }

  // ---------------- bitkiler ----------------
  // Yaprak: elmas biçimli dörtgen (2 üçgen). Birleşik ağlara eklenir.
  function leaf(key, p, dir, side, len, wid) {
    const b = batch(key), o = b.verts.length;
    const t = p.clone().addScaledVector(dir, len), m = p.clone().addScaledVector(dir, len * 0.42);
    b.verts.push(p.clone(), m.clone().addScaledVector(side, wid), t, m.clone().addScaledVector(side, -wid));
    b.faces.push([o, o + 1, o + 2, o + 3]);
  }
  /** Zeytin ağacı: burgulu çok gövdeli kütük, çatallanan dallar, uç dallarda gümüşi yaprak kümeleri. */
  function olive(x, y, z, o = {}) {
    const R = rng(o.seed ?? 1), h = o.h ?? 4.2, spread = o.spread ?? 2.2, nLeaf = o.leaves ?? 20000;
    const twigs = [];
    const branch = (p0, dir, len, r0, depth) => {
      const pts = [p0.toArray()], seg = 6; let p = p0.clone(), d = dir.clone();
      for (let i = 1; i <= seg; i++) {
        d.add(V((R() - 0.5) * 0.5, (R() - 0.5) * 0.5, (R() - 0.35) * 0.3)).normalize();
        p = p.clone().addScaledVector(d, len / seg); pts.push(p.toArray());
      }
      const r1 = r0 * (depth === 0 ? 0.55 : 0.45);
      api.tube(pts, t => r0 + (r1 - r0) * t, { name: 'Zeytin dalı', segments: depth === 0 ? 12 : 7, caps: true, ...M.bark });
      if (depth >= 3 || r1 < 0.012) { twigs.push([V(...pts[2]), p, d]); return; }
      const nb = depth === 0 ? 3 : 2 + (R() < 0.5 ? 1 : 0);
      for (let k = 0; k < nb; k++) {
        const az = R() * Math.PI * 2, up = depth === 0 ? 0.55 + R() * 0.4 : 0.15 + R() * 0.5;
        const nd = d.clone().multiplyScalar(0.6).add(V(Math.cos(az), Math.sin(az), up)).normalize();
        const start = V(...pts[Math.max(2, seg - 1 - k)]);
        branch(start, nd, len * (0.62 + R() * 0.2) * (depth === 0 ? spread / 2.2 : 1), r1 * (0.85 + R() * 0.2), depth + 1);
      }
    };
    // 2–3 burgulu ana gövde (zeytinin yarık kütüğü)
    const nT = o.trunks ?? 2;
    for (let k = 0; k < nT; k++) {
      const a = k / nT * Math.PI * 2 + R();
      const base = V(x + Math.cos(a) * 0.08, y + Math.sin(a) * 0.08, z - 0.1);
      const pts = [base.toArray()]; let p = base.clone();
      for (let i = 1; i <= 8; i++) {
        p = p.clone().add(V(Math.cos(a + i * 0.5) * 0.06 + Math.cos(a) * 0.05, Math.sin(a + i * 0.5) * 0.06 + Math.sin(a) * 0.05, h * 0.24 / 8));
        pts.push(p.toArray());
      }
      const r0 = (o.trunkR ?? 0.17) * (0.8 + R() * 0.3);
      api.tube(pts, t => r0 * (1.3 - 0.5 * t + 0.1 * Math.sin(t * 19 + k)), { name: 'Zeytin gövdesi', segments: 14, caps: true, ...M.bark });
      for (let b = 0; b < 3; b++) {
        const az = a + (b - 1) * 1.3 + (R() - 0.5) * 0.6;
        branch(p, V(Math.cos(az), Math.sin(az), 0.9 + R() * 0.7).normalize(), h * 0.42, r0 * 0.62, 0);
      }
    }
    // yapraklar: uç dallar çevresinde kümeler; üst yüz koyu zeytin yeşili, alt yüz gümüşi
    const per = Math.ceil(nLeaf / Math.max(1, twigs.length));
    for (const [a, b, d] of twigs) {
      for (let i = 0; i < per; i++) {
        const t = Math.sqrt(R()), c = a.clone().lerp(b, t).add(V((R() - 0.5) * 0.7, (R() - 0.5) * 0.7, (R() - 0.35) * 0.5));
        const ld = d.clone().multiplyScalar(0.5).add(V(R() - 0.5, R() - 0.5, (R() - 0.3) * 0.9)).normalize();
        const sd = V(-ld.y, ld.x, 0).normalize().applyAxisAngle(ld, (R() - 0.5) * 1.2);
        leaf(R() < 0.6 ? 'oliveLeafA' : 'oliveLeafB', c, ld, sd, 0.09 + R() * 0.04, 0.012 + R() * 0.005);
      }
    }
  }
  def('oliveLeafA', { color: '#5b6644', rough: 0.55, side: 'double', sheen: 0.3, sheenColor: '#c8d0b0', subsurface: 0.2, subsurfaceColor: '#a8b060', castShadow: true });
  def('oliveLeafB', { color: '#8e9a82', rough: 0.6, side: 'double', sheen: 0.6, sheenColor: '#e4eadc', castShadow: true });

  /** Selvi: dar iğ biçimli, gürültüyle kabartılmış yoğun yaprak kütlesi */
  function cypress(x, y, z, h = 9, r = 0.75, seed = 1) {
    const ico = api.mesh('icosphere', { name: 'Selvi', params: { radius: 1, subdivisions: 5 }, p: [x, y, z + h * 0.5], color: '#2f3f26', rough: 0.95, sheen: 0.4, sheenColor: '#6f8a4a', smooth: true, surf: { type: 'foliage', scale: 11, vein: '#4a5c3a' } });
    const R = rng(seed), ph = R() * 10;
    api.edit(ico, pm => pm.verts.forEach(v => {
      const t = (v.z + 1) / 2, prof = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.02)), 0.75) * (1 - 0.35 * t);
      const n = 1 + 0.22 * Math.sin(v.x * 9 + v.z * 23 + ph) * Math.sin(v.y * 11 - v.z * 17) + 0.12 * Math.sin(v.z * 61 + v.x * 13);
      v.set(v.x * r * prof * n, v.y * r * prof * n, v.z * h * 0.5);
    }));
    api.mesh('cylinder', { name: 'Selvi gövdesi', params: { radius: 0.09, depth: 0.8 }, p: [x, y, z + 0.3], color: '#4c4036', rough: 1 });
  }
  /** Uzak plan zeytini (ucuz): burgulu kısa gövde + gürültüyle kabartılmış 3–5 taç öbeği, gümüşi yeşil */
  function farOlive(x, y, z, sc = 1, seed = 1) {
    const R = rng(seed), h = (2.6 + R() * 1.2) * sc;
    api.tube([[x, y, z - 0.1], [x + (R() - 0.5) * 0.3 * sc, y + (R() - 0.5) * 0.3 * sc, z + h * 0.35], [x + (R() - 0.5) * 0.5 * sc, y + (R() - 0.5) * 0.5 * sc, z + h * 0.6]],
      t => 0.12 * sc * (1.2 - 0.6 * t), { name: 'Zeytin (uzak) gövde', segments: 7, caps: true, ...M.bark });
    // taç: 7–11 küçük yaprak öbeği (tek büyük küre lolipop gibi okunur)
    const nb = 7 + Math.floor(R() * 5), cz = z + h * 0.72;
    for (let k = 0; k < nb; k++) {
      const a = R() * 6.283, rr = (0.25 + R() * 0.95) * sc, r = (0.38 + R() * 0.3) * sc;
      blob(x + Math.cos(a) * rr, y + Math.sin(a) * rr, cz + (R() - 0.35) * 0.9 * sc - rr * 0.25, [r, r * (0.8 + R() * 0.4), r * 0.7], R() < 0.55 ? 'farOliveA' : 'farOliveB', R() * 100,
        2, { key: 'oliveSprigA', key2: 'oliveSprigB', n: Math.round(70 * r * r / 0.25), len: 0.26, wid: 0.06 });
    }
  }
  /** Maki çalısı (sakız, katran ardıcı): koyu yeşil, yere basık kabarık öbek */
  function maquis(x, y, z, r = 0.8, seed = 1) {
    const R = rng(seed), n = 1 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.283, rr = r * 0.5 * R(), q = r * (0.6 + R() * 0.5);
      blob(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + q * 0.35, [q, q * (0.8 + R() * 0.4), q * 0.7], ['maquisA', 'maquisB', 'maquisC'][Math.floor(R() * 3)], R() * 100,
        2, { key: 'maquisSprigA', key2: 'maquisSprigB', n: Math.round(55 * q * q / 0.36), len: 0.22, wid: 0.05 });
    }
  }
  /** Gürültülü elipsoit öbek (yaprak kütlesi). Toplu ağa eklenir. sprig: {key, n, len, wid} verilirse yüzeyden taşan
   *  dal kartları eklenir (silüeti parçalar; düz küre kenarı "lolipop/kaya" gibi okunur). */
  function blob(x, y, z, sc, key, ph, sub = 2, sprig = null) {
    const nz = (vx, vy, vz) => 1 + 0.22 * Math.sin(vx * 5 + ph) * Math.sin(vy * 6 - ph * 0.7) * Math.sin(vz * 5 + ph * 1.3)
      + 0.16 * Math.sin(vx * 13 + vy * 11 + ph * 2.1) * Math.sin(vz * 12 - vy * 7 + ph)
      + 0.1 * Math.sin(vx * 29 + vy * 23 + vz * 31 + ph * 3.3);
    const ico = PM.makePrimitive('icosphere', { radius: 1, subdivisions: sub });
    for (const v of ico.verts) {
      const n = nz(v.x, v.y, v.z);   // çok oktavlı kabartı: yaprak kümelerinin topaklı silueti
      v.set(x + v.x * sc[0] * n, y + v.y * sc[1] * n, z + v.z * sc[2] * n * (v.z < 0 ? 0.6 : 1));
    }
    addPM(key, ico);
    if (sprig && !globalThis.__noSprig) {
      const R = rng(Math.floor(ph * 1000) + 7);
      for (let i = 0; i < sprig.n; i++) {
        const cz = 2 * R() - 1, a = R() * 6.283, sq = Math.sqrt(1 - cz * cz);
        const u = V(sq * Math.cos(a), sq * Math.sin(a), cz * 0.85 + 0.15);
        u.normalize();
        const n = nz(u.x, u.y, u.z) * (0.9 + R() * 0.22);
        const p = V(x + u.x * sc[0] * n, y + u.y * sc[1] * n, z + u.z * sc[2] * n * (u.z < 0 ? 0.6 : 1));
        const d = u.clone().multiplyScalar(0.9).add(V(R() - 0.5, R() - 0.5, R() - 0.4)).normalize();
        const L = sprig.len * (0.6 + R() * 0.7);
        p.addScaledVector(d, -L * 0.45);
        const sd = V(-d.y, d.x, 0).normalize().applyAxisAngle(d, (R() - 0.5) * 2.4);
        leaf(R() < 0.6 ? sprig.key : (sprig.key2 || sprig.key), p, d, sd, L, sprig.wid * (0.7 + R() * 0.6));
      }
    }
  }
  /** Begonvil: pergola üstüne yayılan ve dikmeden sarkan kütle. pts: [x, y, z, yarıçap] küme merkezleri. Macenta braktler + koyu yaprak */
  function bougainvillea(pts, n = 16000, seed = 9) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const c = pts[Math.floor(R() * pts.length)], r = c[3];
      const u = R() * 6.283, v = Math.acos(2 * R() - 1), q = Math.cbrt(R()) * r;
      const p = V(c[0] + Math.sin(v) * Math.cos(u) * q, c[1] + Math.sin(v) * Math.sin(u) * q * (c[4] ?? 1), c[2] + Math.cos(v) * q * (c[5] ?? 0.6));
      const d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), sd = V(-d.y, d.x, 0.3).normalize();
      const fl = R() < 0.62;
      leaf(fl ? (R() < 0.7 ? 'bougB1' : 'bougB2') : 'bougL', p, d, sd, fl ? 0.04 + R() * 0.015 : 0.05 + R() * 0.02, fl ? 0.02 : 0.017);
    }
  }
  def('bougB1', { color: '#c42a7e', rough: 0.6, side: 'double', sheen: 0.5, sheenColor: '#ff9ad0', subsurface: 0.35, subsurfaceColor: '#ff5aa8' });
  def('bougB2', { color: '#a81f6a', rough: 0.6, side: 'double', sheen: 0.4, sheenColor: '#f08ac0', subsurface: 0.3, subsurfaceColor: '#ff4a98' });
  def('bougL', { color: '#3c5a2c', rough: 0.5, side: 'double', sheen: 0.3, sheenColor: '#b8d090', subsurface: 0.2, subsurfaceColor: '#90c050' });

  /** Kuru ot tutamı: saman rengi uzun teller (eskiden yassı öbekti: uzaktan çakıl taşı gibi okunuyordu) */
  function tuft(x, y, z, r, seed) {
    const R = rng(seed), keys = ['tuftA', 'tuftB', 'tuftC'], k0 = Math.floor(R() * 3), n = 10 + Math.floor(r * 22);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, tilt = 0.2 + R() * 0.9, d = V(Math.cos(a) * tilt, Math.sin(a) * tilt, 1).normalize();
      const p0 = V(x + (R() - 0.5) * r * 0.5, y + (R() - 0.5) * r * 0.5, z - 0.02);
      leaf(keys[(k0 + (R() < 0.7 ? 0 : 1)) % 3], p0, d, V(-Math.sin(a), Math.cos(a), 0), r * (0.5 + R() * 0.6), 0.012 + R() * 0.008);
    }
  }
  def('tuftA', { color: '#b8a46c', rough: 0.85, side: 'double', sheen: 0.6, sheenColor: '#fff0c0', subsurface: 0.3, subsurfaceColor: '#e0c070', castShadow: false });
  def('tuftB', { color: '#9a8656', rough: 0.85, side: 'double', sheen: 0.5, sheenColor: '#f0e0b0', castShadow: false });
  def('tuftC', { color: '#76744a', rough: 0.85, side: 'double', sheen: 0.4, sheenColor: '#d8d8a8', castShadow: false });
  // yaprak kütleleri: 'foliage' kaplaması (küme hücreleri, aralarda koyu boşluk) + taşan dal kartları
  def('farOliveA', { smooth: true, color: '#5d6646', rough: 0.85, sheen: 0.5, sheenColor: '#c9d0b4', surf: { type: 'foliage', scale: 7, vein: '#aab49c' } });
  def('farOliveB', { smooth: true, color: '#75806a', rough: 0.85, sheen: 0.6, sheenColor: '#dfe4d4', surf: { type: 'foliage', scale: 7.5, vein: '#b8c0aa' } });
  def('maquisA', { smooth: true, color: '#34452a', rough: 0.9, sheen: 0.4, sheenColor: '#8aa070', surf: { type: 'foliage', scale: 9, vein: '#56663e' } });
  def('maquisB', { smooth: true, color: '#44532f', rough: 0.9, sheen: 0.4, sheenColor: '#a0b080', surf: { type: 'foliage', scale: 9.5, vein: '#66724a' } });
  def('maquisC', { smooth: true, color: '#555a36', rough: 0.9, sheen: 0.5, sheenColor: '#c0b890', surf: { type: 'foliage', scale: 8.5, vein: '#7a7c52' } });
  def('oliveSprigA', { color: '#56603f', rough: 0.7, side: 'double', sheen: 0.4, sheenColor: '#c8d0b0', subsurface: 0.15, subsurfaceColor: '#a8b060' });
  def('oliveSprigB', { color: '#8a967e', rough: 0.7, side: 'double', sheen: 0.6, sheenColor: '#e4eadc' });
  def('maquisSprigA', { color: '#33442a', rough: 0.75, side: 'double', sheen: 0.4, sheenColor: '#8aa070', subsurface: 0.15, subsurfaceColor: '#80a050' });
  def('maquisSprigB', { color: '#4a5833', rough: 0.75, side: 'double', sheen: 0.4, sheenColor: '#a0b080' });

  /** Lavanta öbekleri: ince gri-yeşil saplar, uçta mor başak */
  function lavender(cx, cy, z, n = 1, seed = 3, rad = 0.32) {
    const R = rng(seed);
    for (let k = 0; k < n; k++) {
      const px = cx + (n > 1 ? (R() - 0.5) * 0 : 0), py = cy;
      for (let i = 0; i < 70; i++) {
        const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * rad * 0.35, bx_ = px + Math.cos(a) * rr, by = py + Math.sin(a) * rr;
        const tilt = 0.25 + R() * 0.45, len = 0.38 + R() * 0.2;
        const d = V(Math.cos(a) * tilt, Math.sin(a) * tilt, 1).normalize(), side = V(-Math.sin(a), Math.cos(a), 0);
        const p0 = V(bx_, by, z), tip = p0.clone().addScaledVector(d, len);
        leaf('lavStem', p0, d, side, len, 0.004);
        // başak: iki çapraz dörtgen
        const s2 = side.clone().applyAxisAngle(d, Math.PI / 2);
        leaf('lavFlower', tip, d, side, 0.09 + R() * 0.03, 0.009); leaf('lavFlower', tip, d, s2, 0.09, 0.009);
      }
      // yaprak tabanı
      for (let i = 0; i < 40; i++) {
        const a = R() * Math.PI * 2, d = V(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.6 + R() * 0.4).normalize();
        leaf('lavStem', V(px + (R() - 0.5) * 0.1, py + (R() - 0.5) * 0.1, z), d, V(-Math.sin(a), Math.cos(a), 0), 0.12 + R() * 0.08, 0.008);
      }
    }
  }
  def('lavStem', { color: '#7f8c6c', rough: 0.8, side: 'double', sheen: 0.4, sheenColor: '#d0d8c0' });
  def('lavFlower', { color: '#6a5a9c', rough: 0.8, side: 'double', sheen: 0.4, sheenColor: '#c8b8f0' });
  /** Süs otu öbeği (ince kıvrık yapraklar, uçları saman rengi) */
  function grassClump(cx, cy, z, seed = 5, h = 0.7) {
    const R = rng(seed);
    for (let i = 0; i < 90; i++) {
      const a = R() * Math.PI * 2, tilt = 0.15 + R() * 0.8, L = h * (0.6 + R() * 0.5);
      const d = V(Math.cos(a) * tilt, Math.sin(a) * tilt, 1).normalize(), side = V(-Math.sin(a), Math.cos(a), 0);
      const p0 = V(cx + (R() - 0.5) * 0.12, cy + (R() - 0.5) * 0.12, z);
      leaf(R() < 0.5 ? 'grassA' : 'grassB', p0, d, side, L, 0.006);
    }
  }
  def('grassA', { color: '#a59a6a', rough: 0.8, side: 'double', sheen: 0.5, sheenColor: '#f0e6c0' });
  def('grassB', { color: '#7e8457', rough: 0.8, side: 'double', sheen: 0.4, sheenColor: '#e0e0b8' });
  /** Saksı bitkisi: geniş yapraklı (kauçuk/keman yapraklı incir benzeri) */
  function broadPlant(x, y, z, h = 1.4, seed = 7) {
    const R = rng(seed);
    api.tube([[x, y, z], [x + 0.03, y - 0.02, z + h * 0.6], [x - 0.02, y + 0.03, z + h]], 0.014, { name: 'Bitki gövdesi', color: '#6a5a44', rough: 0.9, segments: 6 });
    for (let i = 0; i < 46; i++) {
      const t = 0.3 + 0.7 * R(), a = R() * Math.PI * 2, c = V(x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, z + h * t);
      const d = V(Math.cos(a), Math.sin(a), 0.4 + R() * 0.6).normalize(), sd = V(-Math.sin(a), Math.cos(a), 0).applyAxisAngle(d, (R() - 0.5) * 0.8);
      leaf('broadLeaf', c, d, sd, 0.24 + R() * 0.1, 0.08 + R() * 0.03);
    }
  }
  def('broadLeaf', { color: '#2f5a2c', rough: 0.4, side: 'double', clearcoat: 0.3, subsurface: 0.25, subsurfaceColor: '#88c050' });

  /** Dikdörtgen ızgara arazi: height(x, y). Kenarlar tam x0..x1, y0..y1 (gizli birleşimler için). */
  function ground(x0, x1, y0, y1, nx, ny, height, mat) {
    const verts = [], faces = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny;
      verts.push(V(x, y, height(x, y)));
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i; faces.push([k, k + 1, k + nx + 2, k + nx + 1]);
    }
    return api.meshFrom(new PM.PolyMesh(verts, faces), { name: mat.name || 'Arazi', smooth: true, castShadow: false, ...mat });
  }

  return { M, def, bx, rbx, frame, flush, wall, glazing, sofa, armchair, table, chair, stool, bed, lounger, shelf, artwork,
    pendant, floorLamp, pot, olive, farOlive, maquis, blob, tuft, bougainvillea, cypress, lavender, grassClump, broadPlant, ground, leaf, batch, addPM };
}
