// tools/araba/arabalar.mjs: filmdeki otomobillerin tanımları. Her biri dönemin tipik biçimini temsil eden özgün
// modellerdir (marka, logo ya da birebir kopya yok); oranlar ve ayrıntılar dönem fotoğraflarından genel bilgiyle.
import { capsuleMesh, domePanel, loft, archCut, rbox, capsule, cyl, torus, torusA, ellipsoid, fenderArc, mirror, union, panel, ellipsePanel, panelOutline, sdPoly, stroke, plate, rayHit, gradAt, wheel, merge, Builder, smin, smax, clamp, mix } from './kit.mjs';

/* ---------- ortak malzemeler ---------- */
const MAT = {
  glass: { color: '#0b1016', metal: 0.0, rough: 0.04, clearcoat: 1, clearcoatRough: 0.02, specular: 1 },
  frit: { color: '#0a0a0b', rough: 0.25, clearcoat: 0.6, specular: 0.6 },
  dark: { color: '#141516', rough: 0.6, specular: 0.4 },
  chrome: { color: '#e8ebef', metal: 1, rough: 0.07, surf: { type: 'chrome' } },
  lightW: { color: '#e9edf2', rough: 0.05, emissive: '#fff4dc', emissiveStrength: 0.12, clearcoat: 1 },
  lightR: { color: '#8a0d12', rough: 0.08, emissive: '#ff1a1a', emissiveStrength: 0.15, clearcoat: 1 },
  lightA: { color: '#d36a10', rough: 0.1, emissive: '#ff8a1a', emissiveStrength: 0.2, clearcoat: 1 },
  tyre: { color: '#1a1a1b', rough: 0.85, specular: 0.3, surf: { type: 'rubber', dust: 0.5 } },
  whitewall: { color: '#e9e6df', rough: 0.7, surf: { type: 'rubber', dust: 0.35 } },
  rim: { color: '#c9ccd0', metal: 1, rough: 0.2, surf: { type: 'chrome' } },
  hub: { color: '#e4e7ea', metal: 1, rough: 0.08, surf: { type: 'chrome' } },
  wood: { color: '#7a4a24', rough: 0.55, clearcoat: 0.4, clearcoatRough: 0.3, surf: { type: 'wood' } },
  brass: { color: '#c9993f', metal: 1, rough: 0.22, surf: { type: 'metal' } },
  leather: { color: '#3b1f14', rough: 0.5, sheen: 0.3, sheenColor: '#7a4a30', surf: { type: 'leather' } },
  iron: { color: '#2a2b2d', metal: 0.7, rough: 0.45, surf: { type: 'iron' } },
  copper: { color: '#b06a3a', metal: 1, rough: 0.3, surf: { type: 'metal' } },
  glow: { color: '#7fe7ff', emissive: '#58dcff', emissiveStrength: 2.2, rough: 0.2 },
  trim: { color: '#1e1f21', rough: 0.8, specular: 0.3 },
  seat: { color: '#2a2b2e', rough: 0.9, sheen: 0.5, sheenColor: '#55575c', surf: { type: 'fabric' } },
  gap: { color: '#050505', rough: 0.9, specular: 0.1 },
  plate: { color: '#eceef0', rough: 0.35, clearcoat: 0.5 },
  plateText: { color: '#111214', rough: 0.5 },
  plateBand: { color: '#1f3fa8', rough: 0.4 },
  disc: { color: '#7a7c80', metal: 1, rough: 0.38 },
  handle: { color: '#e8ebef', metal: 1, rough: 0.1, surf: { type: 'chrome' } },
  wiper: { color: '#0e0e0f', rough: 0.55 },
};
// yarı saydam koyu cam: iç mekân görünür
MAT.glass = { ...MAT.glass, opacity: 0.55 };
const paint = (color, o = {}) => ({ color, metal: 0.35, rough: 0.32, clearcoat: 1, clearcoatRough: 0.04, surf: { type: 'paint', dust: 0.3 }, ...o });

/** yz paneli ayna (y → −y) */
/** Kapalı 2B çokgeni d kadar dışa ötele (köşe normali: komşu kenarların ortalaması) */
const offsetPoly = (ol, d) => {
  const n = ol.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = ol[(i - 1 + n) % n], b = ol[(i + 1) % n];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (sdPoly(ol, ol[i][0] + nx * 0.004, ol[i][1] + ny * 0.004) < 0) { nx = -nx; ny = -ny; }
    out.push([ol[i][0] + nx * d, ol[i][1] + ny * d]);
  }
  return out;
};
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
  const bodyP = body;   // dış yüzey: camlar, farlar, çizgiler buna izdüşürülür (oyulmamış)
  const BB = [[p.lower[0][0] - 0.1, -1.2, 0.05], [p.lower[p.lower.length - 1][0] + 0.1, 1.2, 2.0]];

  /* ---- cam bölgeleri (2B) ---- */
  const sh = (pts, dz) => pts.map(([x, z]) => [x, z + dz]);
  const shx = (pts, a, b) => pts.map(([x, z], i) => [i === 0 ? x + a : i === pts.length - 1 ? x - b : x, z]);
  const gWin = (p.windows || []).map(w => ({ lo: shx(sh(w.lo, 0.018), 0.02, 0.02), hi: shx(sh(w.hi, -0.018), 0.02, 0.02), round: w.round ?? 0.08 }));
  const gWs = p.ws && { lo: p.ws.lo.map(([y, z]) => [y * 0.95, z + 0.02]), hi: p.ws.hi.map(([y, z]) => [y * 0.95, z - 0.02]), round: 0.06 };
  const gRw = p.rw && { lo: p.rw.lo.map(([y, z]) => [y * 0.94, z + 0.02]), hi: p.rw.hi.map(([y, z]) => [y * 0.94, z - 0.02]), round: 0.08 };
  const allX = (p.windows || []).flatMap(w => [...w.lo, ...w.hi].map(q => q[0]));
  const xWs = allX.length ? Math.max(...allX) : 0.8, xBack = allX.length ? Math.min(...allX) : -1;
  const zBelt = p.windows?.length ? Math.min(...p.windows.flatMap(w => w.lo.map(q => q[1]))) : 0.95;
  const zFloor = Math.min(...p.lower.map(q => q[2])) + 0.13;
  const hitX = (side, z, y = 0) => rayHit(bodyP, [side * 4, y, z], [-side, 0, 0], 8)?.[0];
  const xWsFoot = p.ws ? hitX(1, p.ws.lo[0][1] + 0.02) ?? xWs + 0.3 : xWs + 0.3;
  const xRwFoot = p.rw ? hitX(-1, p.rw.lo[0][1] + 0.02) ?? xBack - 0.3 : xBack - 0.3;

  /* ---- iç mekân: kabin kabuğa çevrilir, cam açıklıkları oyulur ---- */
  const T = p.shell ?? 0.035;
  const interior = p.interior !== false && (p.windows?.length || p.canopy);
  const xC0 = p.cabinRear ?? Math.min(xBack - 0.12, xRwFoot + 0.04), xC1 = p.cabinFront ?? xWsFoot - 0.03;
  // İç boşluk: parçaların ayrı ayrı içe kaydırılmış hâllerinin birleşimi. (Birleşik SDF'nin içi, iki loftun buluştuğu
  // yerde derinliği küçük gösterir ve boşlukta ince yatay zar bırakır.) Kabin aşağı uzatılır ki ikisi örtüşsün;
  // tekerlek yuvalarından T kadar uzak durulur.
  const cabinLow = loft(p.cabin.map(st => [st[0], st[1], st[2] - 0.3, ...st.slice(3)]), { kEnd: 0.05 });
  const archKeep = (x, y, z) => {
    let k = -1e9;
    for (const [xw, zc, rr] of [[xf, zw, ar], [xr, zR, arR]]) k = Math.max(k, -Math.max(Math.hypot(x - xw, z - zc) - rr - T, (yIn - T) - Math.abs(y)));
    return k;
  };
  // Köprü (aşağı uzatılmış kabin), alt gövdenin kuşak altındaki yanal sınırıyla kısılır: belden daralan gövdede
  // (Streamline) dışarı taşıp yarık açmasın.
  // Kısma yüksekliği: alt gövdenin orta çizgideki üst yüzeyinin 4 cm altı (x boyunca tablo).
  const topTab = [];
  for (let i = 0; i <= 300; i++) {
    const x = -3 + i * 0.02; let z = 2;
    while (z > 0 && lower(x, 0, z) > 0) z -= 0.005;
    topTab.push(z - 0.04);
  }
  const zTopAt = x => { const u = Math.min(300, Math.max(0, (x + 3) / 0.02)), i = Math.min(299, Math.floor(u)), f = u - i; return topTab[i] * (1 - f) + topTab[i + 1] * f; };
  const inside = (x, y, z) => Math.max(Math.min(lower(x, y, z), cabin(x, y, z),
    Math.max(cabinLow(x, y, z), lower(x, y, Math.min(z, zTopAt(x))))) + T, archKeep(x, y, z));
  const cav = (x, y, z) => {
    const box = Math.max(xC0 - x, x - xC1, zFloor - z);
    return box > 0.03 ? box : Math.max(inside(x, y, z), box);   // kutunun dışında pahalı gövde çağrısı gerekmez
  };
  // çokgen prizması: önce sınır kutusu (alt sınır), yakındaysa tam çokgen uzaklığı
  const polyD = ol => {
    const u0 = Math.min(...ol.map(q => q[0])), u1 = Math.max(...ol.map(q => q[0])), v0 = Math.min(...ol.map(q => q[1])), v1 = Math.max(...ol.map(q => q[1]));
    return (u, v) => { const bx = Math.max(u0 - u, u - u1, v0 - v, v - v1); return bx > 0.04 ? bx : sdPoly(ol, u, v); };
  };
  const holes = [], sideHoles = [];
  if (interior) {
    for (const g of gWin) { const D = polyD(panelOutline(g.lo, g.hi, g.round, 20)); const h = (x, y, z) => Math.max(D(x, z) + 0.010, 0.25 - Math.abs(y)); holes.push(h); sideHoles.push(h); }
    if (gWs) { const D = polyD(panelOutline(gWs.lo, gWs.hi, gWs.round, 20)); holes.push((x, y, z) => Math.max(D(y, z) + 0.010, xWs - 0.5 - x)); }
    if (gRw) { const D = polyD(panelOutline(gRw.lo, gRw.hi, gRw.round, 20)); holes.push((x, y, z) => Math.max(D(y, z) + 0.010, x - (xBack + 0.5))); }
    if (p.canopy) holes.push((x, y, z) => Math.max(p.canopy - z, xC0 - x + 0.05, x - xC1 - 0.05));
    const b0 = body;
    body = (x, y, z) => {
      const d0 = b0(x, y, z);
      if (d0 > 0.05) return d0;                     // dışarıda uzak: oyma etkisiz
      const box = Math.max(xC0 - x, x - xC1, zFloor - z);
      let d = smax(d0, -Math.max(inside(x, y, z), box), 0.012);
      for (const h of holes) d = smax(d, -h(x, y, z), 0.004);
      return d;
    };
  }
  // iç yüzeyler (dış yüzeyden 2,5 mm içeride kalanlar: açıklık duvarları dahil) koyu döşeme
  // + yan cam açıklığının çevresi (çizginin 6 mm dışına dek) de döşeme: boya/döşeme sınırı ağ çözünürlüğüne takılan yuvarlatılmış delik kenarından
  //   değil, çizgisinden temiz bir eğriyle kesilir (delik kenarı koyu bölgede kalır, tırtığı görünmez)
  const trimSplit = { mat: 'trim', g: (x, y, z) => {
    let g = -(bodyP(x, y, z) + 0.0025);
    for (const h of sideHoles) g = Math.max(g, 0.016 - h(x, y, z));   // yan cam çizgisinin 6 mm dışına dek
    if (p.canopy) g = Math.max(g, Math.min(z - (p.canopy - 0.015), x - (xC0 + 0.03), xC1 - 0.03 - x));   // kubbe altı eşik
    return g;
  } };
  // tekerlek yuvası astarı: yuva duvarı (yarıçap < ar + 4 mm) koyu; dış yüzeyden 2 cm'den sığ kısım (dudak) boyalı kalır.
  // Ayrı ince kabuk katısı ağda parçalanıp şerit/diş yapıyordu; bölme sınırı düzgündür.
  const wellSplit = { mat: 'dark', g: (x, y, z) => {
    let g = -1;
    for (const [xw, zc, rr] of [[xf, zw, ar], [xr, zR, arR]]) g = Math.max(g, rr + 0.004 - Math.hypot(x - xw, z - zc));
    return g < -0.05 ? g : Math.min(g, -(uncut(x, y, z) + 0.02));
  } };
  const solids = [{ name: 'gövde', mat: 'paint', f: body, bb: BB, h: p.h ?? 0.012, split: [wellSplit, ...(interior ? [trimSplit] : []), ...[].concat(p.split || [])] }];

  if (interior) {
    const clip = f => (x, y, z) => Math.max(f(x, y, z), inside(x, y, z) + 0.004);
    const IB = [[xC0 - 0.05, -1.1, zFloor - 0.05], [xC1 + 0.05, 1.1, 1.8]];
    // gösterge paneli
    const dash = clip(rbox([(xWs - 0.28 + xWsFoot) / 2, 0, zBelt - 0.09], [Math.max(0.12, (xWsFoot - xWs + 0.28) / 2), 0.9, 0.13], 0.05));
    // koltuklar: oturak + eğik sırtlık (+ önde baş desteği)
    const xS = p.seatX ?? xWs - 0.95, zc = zFloor + 0.17;
    const seat = (xs, ys, wy, head) => {
      const cush = rbox([xs, ys, zc], [0.25, wy, 0.06], 0.05);
      const back = (x, y, z) => rbox([xs - 0.27, ys, zc + 0.34], [0.06, wy, 0.32], 0.05)(x + (z - zc) * 0.28, y, z);
      const hr = (x, y, z) => rbox([xs - 0.27, ys, zc + 0.78], [0.045, wy * 0.55, 0.075], 0.04)(x + (z - zc) * 0.28, y, z);
      return (x, y, z) => { let d = smin(cush(x, y, z), back(x, y, z), 0.04); if (head) d = Math.min(d, hr(x, y, z)); return d; };
    };
    const flipX = (f, x0) => (x, y, z) => f(2 * x0 - x, y, z);
    const seats = p.lounge ? [seat(p.lounge[0], 0, 0.62, true), flipX(seat(p.lounge[1], 0, 0.62, true), p.lounge[1])]
      : [mirror(seat(xS, 0.36, 0.24, true))];
    if (!p.lounge && xS - 0.85 - 0.3 > xC0) seats.push(seat(xS - 0.86, 0, 0.62, false));
    const seatF = clip((x, y, z) => Math.min(...seats.map(f => f(x, y, z))));
    // direksiyon (sol: sürücü +y)
    const ca = Math.cos(25 * Math.PI / 180), sa = Math.sin(25 * Math.PI / 180), ax = [ca, 0, sa];
    const wc = [xWs - 0.42, 0.36, zBelt + 0.0];
    const steer = (x, y, z) => Math.min(
      torusA(wc, ax, 0.18, 0.015)(x, y, z),
      capsule(wc, [wc[0] + ca * 0.38, wc[1], wc[2] + sa * 0.38], 0.03)(x, y, z),
      capsule([wc[0], wc[1] - 0.17, wc[2]], [wc[0], wc[1] + 0.17, wc[2]], 0.012)(x, y, z),
      capsule(wc, [wc[0] + sa * 0.17, wc[1], wc[2] - ca * 0.17], 0.012)(x, y, z));
    if (p.dash !== false) solids.push({ name: 'gösterge', mat: 'trim', f: dash, bb: IB, h: 0.014, sizeRange: [0.015, 0.05] });
    solids.push({ name: 'koltuk', mat: 'seat', f: seatF, bb: IB, h: 0.013, sizeRange: [0.012, 0.045] });
    if (p.steering !== false) solids.push({ name: 'direksiyon', mat: 'trim', f: steer, bb: [[wc[0] - 0.25, wc[1] - 0.25, wc[2] - 0.25], [wc[0] + 0.45, wc[1] + 0.25, wc[2] + 0.3]], h: 0.006, sizeRange: [0.006, 0.02] });
  }

  for (const e of p.extra || []) solids.push(e);

  const panels = [];
  // camlar (çerçeve yerine açıklığın koyu iç kenarı görünür)
  for (const g of gWin) panels.push({ mat: 'glass', mesh: panel(bodyP, { plane: 'xz', lo: g.lo, hi: g.hi, mirror: true, offset: 0.004, ns: 50, nt: 16, round: g.round }) });
  if (gWs) panels.push({ mat: 'glass', mesh: panel(bodyP, { plane: 'yz', side: 1, lo: gWs.lo, hi: gWs.hi, offset: 0.004, ns: 40, nt: 16, round: gWs.round }) });
  if (gRw) panels.push({ mat: 'glass', mesh: panel(bodyP, { plane: 'yz', side: -1, lo: gRw.lo, hi: gRw.hi, offset: 0.004, ns: 40, nt: 14, round: gRw.round }) });
  // cam çevresi conta/çıta: dış çizginin hemen dışında ince koyu şerit
  if (p.seal !== false) for (const g of gWin) {
    const ol = offsetPoly(panelOutline(g.lo, g.hi, g.round, 60), 0.006);   // döşeme sınırının (6 mm) üstünde
    panels.push({ mat: p.sealMat || 'gap', mesh: stroke(bodyP, { plane: 'xz', pts: [...ol, ol[0]], w: 0.012, mirror: true, offset: 0.0028, seg: 0.015 }) });
  }
  for (const l of p.lamps || []) {
    if (l.ellipse) panels.push({ mat: l.mat, mesh: ellipsePanel(bodyP, { plane: l.plane || 'yz', side: l.side ?? 1, c: l.c, r: l.r, mirror: true, offset: l.offset ?? 0.004, rIn: l.rIn ?? 0 }) });
    else if ((l.plane || 'yz') === 'yz') panels.push({ mat: l.mat, mesh: mirYZ(bodyP, { plane: 'yz', side: l.side ?? 1, lo: l.lo, hi: l.hi, offset: l.offset ?? 0.004, ns: 24, nt: 8, round: l.round ?? 0.15 }) });
    else panels.push({ mat: l.mat, mesh: panel(bodyP, { plane: l.plane, side: l.side ?? 1, lo: l.lo, hi: l.hi, mirror: l.mirror ?? true, offset: l.offset ?? 0.004, ns: 30, nt: 6, round: l.round ?? 0.15 }) });
  }
  // cam kubbe: tek katmanlı, ışınla izdüşürülmüş yüzey (açıklığı biraz taşar)
  if (p.canopy) panels.push({ mat: 'glass', mesh: domePanel(bodyP, { x0: xC0 + 0.02, x1: xC1 - 0.02, zc: p.canopy - 0.012, th: 90, nx: 160, nt: 72, offset: 0.003 }) });
  // cam kubbenin gövdeyle birleştiği kesik kenarı örten koyu conta şeridi
  if (p.canopy) panels.push({ mat: 'gap', mesh: stroke(bodyP, { plane: 'xz', pts: [[xC0 + 0.05, p.canopy + 0.012], [xC1 - 0.05, p.canopy + 0.012]], w: 0.03, mirror: true, offset: 0.004, seg: 0.02 }) });
  for (const e of p.extraPanels || []) panels.push({ mat: e.mat, mesh: e.mesh(bodyP) });

  /* ---- kaporta aralıkları, kollar, silecek, plaka ---- */
  const ZB = x => p.lower.reduce((a, s) => Math.abs(s[0] - x) < Math.abs(a[0] - x) ? s : a)[2];
  if (p.gaps !== false && p.windows?.length) {
    const G = [], zRock = x => ZB(x) + 0.075;
    const xA = xWs + 0.03, xAb = Math.min(xA - 0.04, xf - ar - 0.07);
    const nd = p.doors ?? (p.windows.length >= 2 ? 4 : 2);
    const xB = p.windows.length >= 2 ? (p.windows[p.windows.length - 1].lo[0][0] + p.windows[p.windows.length - 2].lo.at(-1)[0]) / 2 : xBack;
    const xRear = nd === 4 ? Math.max(p.windows[0].lo[0][0] + 0.06, xr + arR + 0.07) : xB;
    const zTop = zBelt - 0.005;
    G.push([[xA, zTop], [xAb, zRock(xAb) + 0.08], [xAb - 0.03, zRock(xAb)]]);            // ön kapı ön kenarı
    G.push([[xB, zTop], [xB, zRock(xB)]]);                                                // B direği
    if (nd === 4) G.push([[xRear, zTop], [xRear, zRock(xRear) + 0.1], [xRear + 0.04, zRock(xRear)]]);
    G.push([[nd === 4 ? xRear + 0.04 : xB, zRock(xB)], [xAb - 0.03, zRock(xAb)]]);       // eşik
    for (const pts of G) panels.push({ mat: 'gap', mesh: stroke(bodyP, { plane: 'xz', pts, w: 0.0045, mirror: true }) });
    // kapı kolları
    const hb = new Builder();
    const doorsRear = nd === 4 ? [xB - 0.02, xRear + 0.02] : [xB - 0.02];
    for (const xe of doorsRear) for (const sg of [1, -1]) {
      const x = xe - 0.16, z = zBelt - 0.075, h = rayHit(bodyP, [x, sg * 3, z], [0, -sg, 0], 6);
      if (h) hb.bar([x - 0.065, h[1] + sg * 0.010, z], [x + 0.065, h[1] + sg * 0.010, z], 0.022, 0.016, [0, 0, 1]);
    }
    panels.push({ mat: 'handle', mesh: hb.out() });
    // kaput: ön cam dibinden öne U biçimli çizgi
    const zTopAt = x => rayHit(bodyP, [x, 0, 3], [0, 0, -1], 6)?.[2];
    if (p.hood !== false) {
      const xh = xWsFoot + 0.07, xn = p.lower[p.lower.length - 1][0] - (p.hoodFront ?? 0.12), yh = p.hoodY ?? 0.66;
      panels.push({ mat: 'gap', mesh: stroke(bodyP, { plane: 'xy', pts: [[xn, yh * 0.92], [xh, yh], [xh, -yh], [xn, -yh * 0.92]], w: 0.0045 }) });
    }
    if (p.trunk) {
      const xt = xRwFoot - 0.05, xe = p.lower[0][0] + 0.12, yt = p.trunkY ?? 0.66;
      panels.push({ mat: 'gap', mesh: stroke(bodyP, { plane: 'xy', pts: [[xe, yt * 0.94], [xt, yt], [xt, -yt], [xe, -yt * 0.94]], w: 0.0045 }) });
    }
    void zTopAt;
  }
  // silecekler: ön cam dibinde iki kol + süpürge
  if (p.ws && p.wipers !== false) {
    const wb = new Builder(), z0 = p.ws.lo[0][1] + 0.035;
    for (const [y0, y1] of [[-0.02, 0.52], [-0.58, -0.06]]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const y = mix(y0, y1, i / 12), z = z0 + 0.025 * (y1 > 0 ? i / 12 : 1 - i / 12);
        const h = rayHit(bodyP, [4, y, z], [-1, 0, 0], 8); if (!h) continue;
        const g = gradAt(bodyP, ...h); pts.push([h[0] + g[0] * 0.014, h[1] + g[1] * 0.014, h[2] + g[2] * 0.014]);
      }
      for (let i = 1; i < pts.length; i++) wb.rod(pts[i - 1], pts[i], 0.006, 6);
    }
    panels.push({ mat: 'wiper', mesh: wb.out() });
  }
  if (p.plate) {
    if (p.plate.f != null) for (const pl of plate(bodyP, { side: 1, zc: p.plate.f, text: p.plate.text, band: p.plate.band !== false })) panels.push(pl);
    if (p.plate.r != null) for (const pl of plate(bodyP, { side: -1, zc: p.plate.r, text: p.plate.text, band: p.plate.band !== false })) panels.push(pl);
  }
  const wheels = [];
  for (const [x, t] of [[xf, 'front'], [xr, 'rear']]) for (const s of [1, -1]) wheels.push({ type: t, x, y: s * p.track, z: zw, flip: s < 0 });
  return { solids, panels, wheels, body: bodyP };
}

/* =========================== 1990: aerodinamik sedan =========================== */
function sedan90() {
  const WB = 2.70, R = 0.32, track = 0.75;
  const m = modern({
    WB, R, track, lip: false, h: 0.012, doors: 4, trunk: true, hoodY: 0.70, trunkY: 0.68,
    plate: { f: 0.47, r: 0.61, text: '34 BM 1990', band: false },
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
    materials: { ...MAT, paint: paint('#8f1d22'), seat: { ...MAT.seat, color: '#3a3b3f' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.2, style: 'alasim' }), rear: wheel({ R, W: 0.2, style: 'alasim' }) },
    meta: { length: 4.67, wheelR: R },
  };
}


/* ---------- yardımcılar ---------- */
const S = (name, mat, f, bb, h = 0.01, o = {}) => ({ name, mat, f, bb, h, ...o });
/** Düz dörtgen cam/levha (Builder): dört köşe, dışa bakan yüz */
const quadMesh = (a, b, c, d) => { const B = new Builder(); B.quad(B.v(...a), B.v(...b), B.v(...c), B.v(...d)); B.quad(B.v(...d), B.v(...c), B.v(...b), B.v(...a)); return B.out(); };
/** Krom tampon: analitik kapsüller [a, b, r, r2?, aynalı?] → panel (mat) */
const CAPS = (mat, list) => ({ mat, mesh: () => merge(...list.flatMap(([a, b, r, r2 = r, mir = false]) =>
  (mir ? [1, -1] : [1]).map(sg => capsuleMesh([a[0], a[1] * sg, a[2]], [b[0], b[1] * sg, b[2]], r, { r2 }))) ) });
const U = (...fs) => (x, y, z) => { let d = 1e9; for (const f of fs) d = Math.min(d, f(x, y, z)); return d; };
const Uk = (k, ...fs) => (x, y, z) => { let d = 1e9; for (const f of fs) d = smin(d, f(x, y, z), k); return d; };
const sub = (a, b, k = 0) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);

/** İki dişli arasında zincir (xz düzleminde, y sabit): dış teğet döngü boyunca baklalar */
function chain(c1, r1, c2, r2, y, link = 0.016) {
  const pts = [];
  for (const [c, r] of [[c1, r1], [c2, r2]]) for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
  // dışbükey örtü (monoton zincir)
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const hull = lo.slice(0, -1).concat(up.slice(0, -1));
  // eşit aralıklı baklalar
  const B = new Builder(); let acc = 0, k = 0, prev = hull[0];
  const ring = hull.concat([hull[0]]);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = 0;
    while (acc + (L - t) >= link) {
      t += link - acc; acc = 0;
      const q = [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L];
      B.bar([prev[0], y, prev[1]], [q[0], y, q[1]], 0.007, k++ % 2 ? 0.014 : 0.010, [0, 1, 0]);
      prev = q;
    }
    acc += L - t;
  }
  return B.out();
}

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
    mirror(cyl('y', [xf, 0.20, Rf], 0.24, 0.018, 0.005)), mirror(cyl('y', [xf, 0.20, Rf], 0.27, 0.008, 0.003)),   // cırcır diskleri
    mirror(capsule([1.70, 0.22, Rf + 0.24], [1.58, 0.21, Rf + 0.05], 0.018)),   // cırcır kolları
    rbox([2.88, 0, 0.45], [0.025, 0.16, 0.12], 0.01), capsule([2.92, -0.08, 0.45], [2.92, 0.08, 0.45], 0.008),   // ocak kapağı + kol
    ...[-1.9, -1.2, -0.5, 0.2].map(x => mirror(rbox([x, 0.655, 1.02], [0.025, 0.012, 0.1], 0.004))),   // kiriş demir kuşakları
    ...[-1.9, -1.0, -0.1].map(x => mirror(capsule([x, 0.58, 0.93], [x, 0.58, 1.11], 0.014))),           // cıvata başları
    rbox([-1.25, 0, 1.19], [0.42, 0.06, 0.04], 0.01),                            // top kızağı
  );
  // platformdaki top (aracın amacı: top çekmek)
  const bronze = U(
    (x, y, z) => { const t = clamp((x + 1.95) / 1.5, 0, 1); return Math.max(Math.hypot(y, z - 1.42) - mix(0.15, 0.10, t), -1.95 - x, x + 0.45); },
    cyl('x', [-0.45, 0, 1.42], 0.125, 0.03, 0.01), cyl('x', [-1.6, 0, 1.42], 0.165, 0.03, 0.01), cyl('x', [-1.15, 0, 1.42], 0.15, 0.02, 0.008),
    ellipsoid([-2.0, 0, 1.42], [0.08, 0.08, 0.08]), mirror(cyl('y', [-1.30, 0.16, 1.42], 0.035, 0.04, 0.006)));
  const bore = cyl('x', [-0.40, 0, 1.42], 0.05, 0.08, 0.0);
  const cannon = sub(bronze, bore);
  const carriage = U(mirror(rbox([-1.25, 0.20, 1.30], [0.35, 0.035, 0.09], 0.015)));
  const copper = U(Uk(0.06, ellipsoid([2.45, 0, 1.18], [0.56, 0.56, 0.62]), cyl('z', [2.45, 0, 0.72], 0.5, 0.12, 0.04)),
    mirror(capsule([2.10, 0.18, 1.52], [1.86, 0.32, 1.54], 0.022)), cyl('z', [2.45, 0, 1.83], 0.06, 0.04, 0.01));   // buhar boruları, emniyet valfi
  const brass = U(mirror(cyl('z', [1.82, 0.32, 1.22], 0.15, 0.3, 0.02)), mirror(cyl('z', [1.82, 0.32, 1.55], 0.17, 0.03, 0.01)),
    torus('z', [2.45, 0, 1.18], 0.56, 0.018), torus('z', [2.45, 0, 1.45], 0.47, 0.014),
    torus('z', [2.45, 0, 0.92], 0.53, 0.014), torus('z', [2.45, 0, 0.78], 0.515, 0.012), cyl('z', [2.45, 0, 1.88], 0.025, 0.04, 0.005));
  return {
    title: '1769 Cugnot buharlı arabası',
    materials: { ...MAT, tyre: MAT.iron, rim: MAT.wood, paint: MAT.wood, bronze: { color: '#7d5a2e', metal: 1, rough: 0.42, surf: { type: 'metal' } } },
    spokeMat: 'wood',
    solids: [
      S('ahşap', 'wood', wood, [[-2.5, -1, 0.85], [1.2, 1, 1.85]], 0.012),
      S('demir', 'iron', iron, [[-2.0, -1.1, 0.15], [2.98, 1.1, 2.35]], 0.01),
      S('bakır kazan', 'copper', copper, [[1.8, -0.7, 0.5], [3.1, 0.7, 1.85]], 0.012),
      S('pirinç', 'brass', brass, [[1.6, -0.6, 0.7], [3.1, 0.6, 1.95]], 0.008),
      S('top', 'bronze', cannon, [[-2.15, -0.25, 1.22], [-0.38, 0.25, 1.62]], 0.008),
      S('top kızağı', 'wood', carriage, [[-1.65, -0.3, 1.18], [-0.85, 0.3, 1.42]], 0.01),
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
    capsule([-0.30, -0.48, 0.45], [-0.30, 0.48, 0.45], 0.016),                   // ara mil
    cyl('y', [-0.30, 0, 0.45], 0.06, 0.06, 0.01),                                // diferansiyel
    cyl('y', [-0.42, -0.24, 0.56], 0.085, 0.045, 0.006), cyl('y', [-0.62, -0.24, 0.56], 0.07, 0.045, 0.006),   // kayış kasnakları
    capsule([-0.48, 0.12, 0.54], [-0.95, 0.18, 0.40], 0.02), cyl('x', [-0.98, 0.18, 0.40], 0.045, 0.07, 0.01),  // egzoz + susturucu
    capsule([0.12, -0.44, 0.58], [0.06, -0.47, 1.06], 0.011), ellipsoid([0.06, -0.47, 1.08], [0.02, 0.02, 0.03]),   // fren kolu
    capsule([0.08, -0.45, 0.60], [-0.62, -0.62, Rr + 0.10], 0.008), rbox([-0.56, -0.62, Rr + 0.07], [0.04, 0.015, 0.02], 0.005),   // fren çubuğu + pabuç
    cyl('z', [-0.26, 0.06, 0.76], 0.045, 0.02, 0.005),                          // buharlaştırıcı ağzı
  );
  const belt = (x, y, z) => Math.max(Math.abs(Math.hypot(Math.max(Math.abs(x + 0.52) - 0.10, 0), z - 0.56) - 0.078) - 0.004, Math.abs(y + 0.24) - 0.025);
  const chains = merge(chain([-0.30, 0.45], 0.072, [xr, Rr], 0.125, 0.48), chain([-0.30, 0.45], 0.072, [xr, Rr], 0.125, -0.48));
  const wood = U(rbox([0.04, 0, 0.78], [0.27, 0.40, 0.13], 0.02), rbox([0.47, 0, 0.67], [0.21, 0.32, 0.012], 0.006));
  const leather = Uk(0.03, rbox([0.03, 0, 0.96], [0.24, 0.38, 0.06], 0.04), rbox([-0.22, 0, 1.16], [0.05, 0.38, 0.2], 0.04));
  const brass = U(cyl('z', [-0.50, -0.18, 0.88], 0.11, 0.12, 0.02), cyl('z', [-0.30, 0.06, 0.80], 0.03, 0.08, 0.006),
    torus('z', [-0.50, -0.18, 0.99], 0.105, 0.008), torus('z', [-0.50, -0.18, 0.77], 0.105, 0.008), cyl('z', [-0.50, -0.18, 1.02], 0.03, 0.02, 0.005),
    ...[0, 1, 2, 3].map(i => cyl('x', [-0.20 - i * 0.045, 0.06, 0.66], 0.088, 0.008, 0.003)));   // yakıt kabı bantları, silindir soğutma kanatları
  return {
    title: '1886 Benz Patent-Motorwagen',
    materials: { ...MAT, rim: { color: '#2b2b2c', metal: 0.6, rough: 0.35 }, tyre: { color: '#1d1c1b', rough: 0.8, surf: { type: 'rubber', dust: 0.8 } } },
    solids: [
      S('demir', 'iron', iron, [[-1.0, -0.75, 0.15], [0.85, 0.75, 1.25]], 0.006),
      S('ahşap', 'wood', wood, [[-0.3, -0.5, 0.6], [0.75, 0.5, 0.95]], 0.008),
      S('deri', 'leather', leather, [[-0.32, -0.45, 0.85], [0.32, 0.45, 1.42]], 0.01),
      S('pirinç', 'brass', brass, [[-0.65, -0.32, 0.55], [-0.1, 0.18, 1.08]], 0.006),
      S('kayış', 'leather', belt, [[-0.75, -0.3, 0.45], [-0.3, -0.18, 0.67]], 0.005),
    ],
    panels: [{ mat: 'iron', mesh: chains }],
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
    capsule([0.84, 0.40, 1.19], [1.42, 0.40, 1.19], 0.012), cyl('x', [1.47, 0.40, 1.19], 0.045, 0.05, 0.008),   // korna borusu + çanı
    cyl('z', [1.56, 0, 1.30], 0.035, 0.02, 0.006), cyl('z', [1.56, 0, 1.34], 0.012, 0.025, 0.004),             // radyatör kapağı
    cyl('x', [-1.70, 0.45, 0.95], 0.05, 0.04, 0.008),                            // stop lambası
    capsule([0.84, -0.52, 1.50], [0.84, 0.52, 1.50], 0.010),                     // ön cam ara çıtası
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
    capsule([1.60, 0, 0.66], [1.79, 0, 0.66], 0.013), capsule([1.79, 0, 0.66], [1.79, 0, 0.53], 0.011), capsule([1.79, 0, 0.53], [1.86, 0, 0.53], 0.016),   // krank kolu
    mirror(capsule([xf - 0.12, 0.42, 0.55], [xf - 0.18, 0.70, 0.80], 0.010)), mirror(capsule([xr + 0.12, 0.42, 0.55], [xr + 0.20, 0.70, 0.80], 0.010)),   // çamurluk destekleri
    ...[-0.55, 0.55].map(x => mirror(capsule([x, 0.44, 0.50], [x, 0.74, 0.47], 0.012))),   // basamak destekleri
    capsule([0.36, 0.26, 1.29], [0.30, 0.42, 1.30], 0.009), capsule([0.36, 0.26, 1.29], [0.30, 0.10, 1.30], 0.009),   // gaz/avans kolları
  );
  const darkS = U(
    rbox([0.30, 0.70, 0.565], [0.18, 0.08, 0.07], 0.012),                       // basamakta takım kutusu
    ellipsoid([0.80, 0.40, 1.19], [0.04, 0.035, 0.035]),                        // korna puarı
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
  {
    // radyatör peteği: ince dikey ve yatay çubuklar
    const B = new Builder(), x = 1.616;
    for (let i = 0; i <= 24; i++) { const y = -0.24 + i * 0.02; B.bar([x, y, 0.735], [x, y, 1.225], 0.004, 0.006, [1, 0, 0]); }
    for (let j = 0; j <= 24; j++) { const z = 0.74 + j * 0.02; B.bar([x + 0.001, -0.245, z], [x + 0.001, 0.245, z], 0.003, 0.004, [1, 0, 0]); }
    panels.push({ mat: 'core', mesh: B.out() });
  }
  const rect = (x0, x1, z0, z1) => [[x0, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  for (const r of [rect(-1.02, -0.52, 0.76, 1.25), rect(-0.06, 0.40, 0.76, 1.25)]) panels.push({ mat: 'gap', mesh: stroke(paintF, { plane: 'xz', pts: r, w: 0.005, mirror: true, offset: 0.002 }) });
  panels.push({ mat: 'gap', mesh: stroke(paintF, { plane: 'xy', pts: [[0.80, 0], [1.49, 0]], w: 0.006, offset: 0.002 }) });
  for (const z of [0.80, 1.06]) panels.push({ mat: 'gap', mesh: stroke(paintF, { plane: 'xz', pts: [[0.80, z], [1.49, z]], w: 0.004, mirror: true, offset: 0.002 }) });
  {
    const hb = new Builder();
    for (const x of [-0.58, 0.34]) for (const sg of [1, -1]) hb.bar([x - 0.05, sg * 0.615, 1.17], [x + 0.03, sg * 0.615, 1.17], 0.016, 0.012, [0, 0, 1]);
    panels.push({ mat: 'brass', mesh: hb.out() });
    const B = new Builder(), c = B.v(-1.745, 0.45, 0.95), base = B.P.length / 3;
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; B.v(-1.742, 0.45 + Math.cos(a) * 0.04, 0.95 + Math.sin(a) * 0.04); }
    for (let i = 0; i < 24; i++) B.tri(c, base + (i + 1) % 24, base + i);
    panels.push({ mat: 'lightR', mesh: B.out() });
  }
  return {
    title: '1908 Model T',
    materials: { ...MAT, core: { color: '#6a5428', metal: 0.8, rough: 0.5 }, paint: paint('#0d0e10', { metal: 0.1, rough: 0.25, surf: { type: 'paint', dust: 0.9 } }), tyre: { color: '#c8c2b6', rough: 0.75, surf: { type: 'rubber', dust: 0.6 } }, rim: MAT.wood, leather: { ...MAT.leather, color: '#141210' } },
    spokeMat: 'wood',
    solids: [
      S('gövde', 'paint', paintF, [[-1.75, -0.7, 0.6], [1.6, 0.7, 1.35]], 0.01),
      S('çamurluk', 'paint', fenders, [[-1.8, -0.86, 0.3], [1.8, 0.86, 0.92]], 0.007),
      S('basamak', 'dark', board, [[-0.9, -0.9, 0.42], [0.9, 0.9, 0.52]], 0.007),
      S('pirinç', 'brass', brassF, [[0.55, -0.7, 0.6], [1.8, 0.7, 1.8]], 0.007),
      S('deri', 'leather', leather, [[-1.5, -0.6, 0.85], [0.35, 0.6, 1.42]], 0.01),
      S('tente', 'leather', top, [[-1.7, -0.65, 1.4], [0.8, 0.65, 2.0]], 0.008),
      S('koyu', 'dark', darkS, [[0.08, 0.3, 0.45], [0.9, 0.82, 1.26]], 0.007),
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
    archRear: { R: 0.30, dz: -0.17 }, doors: 4, trunk: true, hoodY: 0.30, trunkY: 0.5, sealMat: 'chrome',
    plate: { r: 0.66, text: '06 TT 34', band: false },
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
      CAPS('chrome', [[[2.62, -0.78, 0.46], [2.62, 0.78, 0.46], 0.045], [[-2.52, -0.76, 0.48], [-2.52, 0.76, 0.48], 0.04],
        [[2.45, 0.5, 0.46], [2.62, 0.5, 0.46], 0.025, 0.025, true], [[-2.35, 0.5, 0.48], [-2.52, 0.5, 0.48], 0.022, 0.022, true]]),
    ],
    extra: [
      S('basamak', 'dark', mirror(rbox([0.05, 0.83, 0.40], [0.85, 0.07, 0.03], 0.02)), [[-0.9, -1.0, 0.3], [1.0, 1.0, 0.5]], 0.01),
    ],
  });
  return {
    title: '1934 akım çizgili sedan',
    materials: { ...MAT, paint: paint('#2c4234', { metal: 0.2 }), seat: { ...MAT.seat, color: '#7a5a3e' }, plate: { ...MAT.plate, color: '#141416' }, plateText: { ...MAT.plateText, color: '#e8e4da' } },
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
    const d = Math.max(z - zt, 0.86 - z, Math.abs(y - 0.90) - 0.045 * (1 - 0.3 * t), x + 1.15, -2.78 - x);
    return d;
  });
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.58, doors: 2, trunk: true, hoodY: 0.82, trunkY: 0.78, sealMat: 'chrome',
    plate: { r: 0.64, text: '34 AB 57', band: false },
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
      CAPS('chrome', [[[2.76, -0.87, 0.44], [2.76, 0.87, 0.44], 0.06, 0.07], [[-2.88, -0.83, 0.47], [-2.88, 0.83, 0.47], 0.06, 0.07],
        [[2.78, 0.42, 0.52], [2.90, 0.42, 0.50], 0.05, 0.05, true]]),
    ],
    extra: [
    ],
  });
  return {
    title: '1957 kuyruk kanatlı coupe',
    materials: { ...MAT, paint: paint('#3e9e98', { metal: 0.25 }), paint2: paint('#ece8de', { metal: 0.05 }), seat: { ...MAT.seat, color: '#a8322c', sheen: 0.2 }, plate: { ...MAT.plate, color: '#141416' }, plateText: { ...MAT.plateText, color: '#e8e4da' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.19, style: 'kapak', whitewall: true }), rear: wheel({ R, W: 0.19, style: 'kapak', whitewall: true }) },
    meta: { length: 5.6, wheelR: R },
  };
}

/* =========================== 1974: kompakt hatchback =========================== */
function compact() {
  const WB = 2.40, R = 0.285, track = 0.69;
  const m = modern({
    WB, R, track, h: 0.011, yIn: 0.5, doors: 2, hoodY: 0.66, sealMat: 'chrome',
    plate: { f: 0.515, r: 0.565, text: '35 EK 74', band: false },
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
    extraPanels: [
      CAPS('chrome', [[[2.12, -0.75, 0.42], [2.12, 0.75, 0.42], 0.035, 0.04], [[-1.75, -0.74, 0.44], [-1.75, 0.74, 0.44], 0.035, 0.04]]),
    ],
    extra: [
      S('ayna', 'dark', mirror(Uk(0.015, rbox([0.86, 0.86, 1.0], [0.04, 0.05, 0.035], 0.02), capsule([0.86, 0.76, 0.95], [0.86, 0.84, 0.99], 0.012))), [[0.75, -0.95, 0.88], [0.95, 0.95, 1.06]], 0.006),
    ],
  });
  return {
    title: '1974 kompakt hatchback',
    materials: { ...MAT, paint: paint('#d4951c', { metal: 0.05, rough: 0.35 }), seat: { ...MAT.seat, color: '#5a3a22' }, plate: { ...MAT.plate, color: '#141416' }, plateText: { ...MAT.plateText, color: '#e8e4da' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.16, style: 'kapak', rimR: R * 0.6 }), rear: wheel({ R, W: 0.16, style: 'kapak', rimR: R * 0.6 }) },
    meta: { length: 3.8, wheelR: R },
  };
}

/* =========================== 1997: hibrit (kesik arka) =========================== */
function hybrid() {
  const WB = 2.70, R = 0.31, track = 0.75;
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.55, doors: 4, hoodY: 0.66,
    plate: { f: 0.575, r: 0.70, text: '06 HB 1997', band: false },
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
    materials: { ...MAT, paint: paint('#a7b6c4', { metal: 0.6, rough: 0.28 }), seat: { ...MAT.seat, color: '#6b6760' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.19, style: 'aero' }), rear: wheel({ R, W: 0.19, style: 'aero' }) },
    meta: { length: 4.45, wheelR: R },
  };
}

/* =========================== 2012: elektrikli fastback =========================== */
function ev() {
  const WB = 2.96, R = 0.35, track = 0.82;
  const m = modern({
    WB, R, track, h: 0.012, yIn: 0.6, doors: 4, hoodY: 0.74, trunk: true, trunkY: 0.70,
    plate: { f: 0.50, r: 0.62, text: '34 EV 2012' },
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
    materials: { ...MAT, paint: paint('#183766', { metal: 0.6, rough: 0.25 }), seat: { ...MAT.seat, color: '#1b1b1d', sheen: 0.2 } },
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
    canopy: 1.04, cabinRear: -1.72, cabinFront: 1.72, dash: false, steering: false, lounge: [-0.62, 0.62],
    plate: { f: 0.62, r: 0.62, text: '34 AV 2030' },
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
    materials: { ...MAT, paint: paint('#eceff2', { metal: 0.1, rough: 0.3 }), glass: { ...MAT.glass, color: '#0c1218', opacity: 0.6, rough: 0.14, clearcoatRough: 0.12 }, seat: { ...MAT.seat, color: '#d8dce0' }, trim: { ...MAT.trim, color: '#aeb4ba' } },
    ...m,
    wheelTypes: { front: wheel({ R, W: 0.22, style: 'gelecek' }), rear: wheel({ R, W: 0.22, style: 'gelecek' }) },
    meta: { length: 4.3, wheelR: R },
  };
}

export const CARS = { cugnot, benz, modelT, streamline, fins, compact, sedan90, hybrid, ev, future };
