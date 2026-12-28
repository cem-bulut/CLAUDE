// Pist verisi, pist geometrisi, araç fiziği ve sürücü yapay zekâsı.
// Bu dosya grafikten bağımsızdır; Node ile de çalışır (bkz. sinama.js).
const PISTLER = [
  { id: 'kapadokya', ad: 'Kapadokya', alt: 'Gün doğumu, peribacaları', w: 8.5, tur: 3, k: [
    [0,0,2],[120,-10,2],[230,10,5],[290,80,12],[250,150,16],[160,150,12],[120,210,8],[180,280,12],[140,360,20],[30,350,24],
    [-40,270,18],[-30,180,10],[-110,130,8],[-190,150,12],[-250,80,10],[-200,-10,5],[-100,-10,2]] },
  { id: 'yayla', ad: 'Karadeniz yaylası', alt: 'Sisli öğle, dere geçişi', w: 8, tur: 3, dere: .52, k: [
    [0,0,10],[110,0,10],[200,-40,16],[290,-10,24],[310,90,30],[240,150,26],[280,230,32],[230,310,40],[130,290,38],[100,200,28],
    [20,170,22],[-50,230,28],[-60,320,36],[-160,350,40],[-240,280,32],[-210,180,22],[-250,90,16],[-200,10,12],[-100,0,10]] },
  { id: 'istanbul', ad: 'İstanbul gecesi', alt: 'Işıklı sahil, yüksek hız', w: 9.5, tur: 3, k: [
    [0,0,4],[150,0,4],[280,10,4],[340,80,6],[300,160,9],[190,170,10],[150,240,8],[210,310,6],[170,390,5],[50,400,8],
    [-60,360,12],[-90,260,14],[-180,220,11],[-270,250,8],[-340,180,6],[-310,70,4],[-220,10,4],[-110,0,4]] },
];

const kis = (v, a, b) => v < a ? a : v > b ? b : v;
const sar = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const mod = (a, n) => ((a % n) + n) % n;

function pistKur(def) {
  const K = def.k, m = K.length, yogun = [];
  for (let i = 0; i < m; i++) {
    const a = K[mod(i - 1, m)], b = K[i], c = K[(i + 1) % m], d = K[(i + 2) % m];
    for (let j = 0; j < 40; j++) {
      const t = j / 40, t2 = t * t, t3 = t2 * t;
      yogun.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  const esit = p => { // eşit aralıklı yeniden örnekleme
    const u = [0];
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; u.push(u[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }
    const L = u[p.length], n = Math.round(L / 3), o = [];
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * L / n; while (u[j + 1] < s) j++;
      const f = (s - u[j]) / (u[j + 1] - u[j]), a = p[j], b = p[(j + 1) % p.length];
      o.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
    return [o, L];
  };
  let [p] = esit(yogun);
  for (let g = 0; g < 14; g++) p = p.map((b, i) => { const a = p[mod(i - 1, p.length)], c = p[(i + 1) % p.length]; return b.map((v, q) => (a[q] + 2 * v + c[q]) / 4); });
  let L; [p, L] = esit(p);
  const n = p.length, T = { def, w: def.w, n, L, ds: L / n, x: [], z: [], y: [], tx: [], tz: [], k: [], egim: [], pedler: [] };
  p.forEach(q => { T.x.push(q[0]); T.z.push(q[1]); T.y.push(q[2]); });
  const aci = [];
  for (let i = 0; i < n; i++) {
    const a = mod(i - 1, n), b = (i + 1) % n, dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a], h = Math.hypot(dx, dz);
    T.tx.push(dx / h); T.tz.push(dz / h); T.egim.push((T.y[b] - T.y[a]) / h); aci.push(Math.atan2(dx, dz));
  }
  for (let i = 0; i < n; i++) T.k.push(-sar(aci[(i + 2) % n] - aci[mod(i - 2, n)]) / (4 * T.ds)); // + sağa viraj
  if (def.dere) { // dere geçişi: verilen oran çevresindeki en alçak nokta
    let e = Math.round(n * def.dere); for (let j = -40; j <= 40; j++) { const i = mod(Math.round(n * def.dere) + j, n); if (T.y[i] < T.y[e]) e = i; }
    let a = 0; const y = T.y[e] + .22; while (T.y[mod(e + a + 1, n)] < y && T.y[mod(e - a - 1, n)] < y) a++; T.su = { i: e, y, s: e * T.ds, yari: (a + 1) * T.ds };
  }
  // Hız şeritleri: düzlüklerde, birbirinden uzakta
  let son = -999;
  for (let i = 25; i < n - 20; i++) {
    let duz = true; for (let j = -4; j < 14; j++) if (Math.abs(T.k[mod(i + j, n)]) > .009) duz = false;
    if (duz && i - son > 85) { T.pedler.push({ s: i * T.ds, i, d: (T.pedler.length % 2 ? -1 : 1) * T.w * .45 }); son = i; }
  }
  return T;
}

// Aracı pist koordinatına oturtur: i (parça), f (parça içi oran), d (yanal; + sağ), s (yol)
function yerBul(T, c) {
  let i = c.i;
  for (let a = 0; a < 40; a++) {
    const b = (i + 1) % T.n, ex = T.x[b] - T.x[i], ez = T.z[b] - T.z[i], f = ((c.x - T.x[i]) * ex + (c.z - T.z[i]) * ez) / (ex * ex + ez * ez);
    c.f = f;
    if (f < 0 && a < 39) i = mod(i - 1, T.n); else if (f > 1 && a < 39) i = b; else break;
  }
  c.f = kis(c.f, 0, 1); c.i = i;
  const b = (i + 1) % T.n, f = c.f;
  let tx = T.tx[i] + (T.tx[b] - T.tx[i]) * f, tz = T.tz[i] + (T.tz[b] - T.tz[i]) * f; const h = Math.hypot(tx, tz); tx /= h; tz /= h;
  c.tx = tx; c.tz = tz;
  const px = T.x[i] + (T.x[b] - T.x[i]) * f, pz = T.z[i] + (T.z[b] - T.z[i]) * f;
  c.d = (c.x - px) * -tz + (c.z - pz) * tx;
  c.y = T.y[i] + (T.y[b] - T.y[i]) * f;
  c.egim = T.egim[i] + (T.egim[b] - T.egim[i]) * f;
  const s = (i + f) * T.ds; let ds = s - c.s;
  if (ds > T.L / 2) ds -= T.L; else if (ds < -T.L / 2) ds += T.L;
  c.s = s; c.toplam += ds;
}

function aracYap(T, geri, d, ek) {
  const s = mod(-geri, T.L), i = Math.floor(s / T.ds) % T.n;
  const c = { x: T.x[i] - T.tz[i] * d, z: T.z[i] + T.tx[i] * d, h: Math.atan2(T.tx[i], T.tz[i]), sp: 0, i, f: 0, d, s: 0, toplam: 0,
    don: 0, drift: 0, nitro: .35, nos: false, itis: 0, cekis: 0, vmax: 62, ivme: 1, tutus: 1, nitroK: 1, yardim: 0, carp: 0, kayma: 0, serit: 0, bitis: 0, ...ek };
  c.yon = c.h; yerBul(T, c); c.toplam = c.s > T.L / 2 ? c.s - T.L : c.s;
  return c;
}

// g: {gaz, fren, don(-1..1), drift, nitro}
function aracAdim(c, g, dt, T) {
  const v = Math.abs(c.sp), disari = Math.abs(c.d) > T.w + .4;
  c.disari = disari; c.fren = !!g.fren;
  c.don += (g.don - c.don) * Math.min(1, dt * 9);
  if (g.drift && !c.drift && v > 18 && Math.abs(c.don) > .22) c.drift = Math.sign(c.don);
  if (c.drift && (!g.drift || v < 13)) c.drift = 0;
  c.nos = !!g.nitro && c.nitro > .01 && v > 3;
  if (c.nos) c.nitro -= dt * .3 / c.nitroK;
  c.itis = Math.max(0, c.itis - dt);
  const hizli = c.nos || c.itis > 0;
  const vm = c.vmax * (hizli ? 1.27 : 1) * (1 + c.cekis * .07) * (disari ? .5 : 1);
  let a;
  if (g.fren) a = c.sp > .5 ? -44 : c.sp > -13 ? -14 : 0;
  else if (c.sp > vm) a = -(c.sp - vm) * (disari ? 2.2 : 1.3);
  else if (g.gaz) a = (hizli ? 46 : 27) * c.ivme * (1 - Math.max(0, c.sp / vm) ** 2) + (c.sp < 0 ? 25 : 0);
  else a = -c.sp * .45;
  if (v > 4) a -= c.egim * 7 * Math.sign((Math.sin(c.h) * c.tx + Math.cos(c.h) * c.tz));
  c.sp += a * dt;
  const tut = c.tutus * (T.tutus || 1);
  let r = 2 * Math.min(1, v / 11) * (1 - .4 * Math.min(1, v / 70)) * Math.sqrt(tut), y = c.don;
  if (c.drift) { y = c.drift * .72 + c.don * .55; r *= 1.16; }
  c.h -= y * r * dt * (c.sp < 0 ? -1 : 1);
  const kay = sar(c.h - c.yon);
  c.yon += kay * (1 - Math.exp(-(c.drift ? 2.7 : disari ? 5 : 9) * tut * dt));
  if (c.yardim && !c.drift && v > 6) { // sürüş yardımı: direksiyon boşken aracı yol yönüne yumuşakça çevirir
    const er = sar(Math.atan2(c.tx, c.tz) - c.h); if (Math.abs(er) < 1) c.h += er * c.yardim * (1 - Math.min(1, Math.abs(g.don) * 1.4)) * 1.5 * dt; }
  c.kayma = sar(c.h - c.yon);
  c.sp -= c.sp * Math.sin(c.kayma) ** 2 * .24 * dt;
  if (c.drift) c.nitro = Math.min(1, c.nitro + Math.abs(c.kayma) * .32 * dt);
  c.nitro = kis(c.nitro + c.cekis * .06 * dt, 0, 1);
  c.x += Math.sin(c.yon) * c.sp * dt; c.z += Math.cos(c.yon) * c.sp * dt;
  const eski = c.s; yerBul(T, c);
  for (const p of T.pedler) if (Math.abs(c.d - p.d) < 2.6 && eski <= p.s + 3 && c.s >= p.s - 3 && c.s - eski < 20) { if (c.itis < .7) c.pedSes = 1; c.itis = 1.1; }
  const sinir = T.w + 3.5;
  if (Math.abs(c.d) > sinir) { // bariyer
    const yn = Math.sign(c.d), fz = Math.abs(c.d) - sinir, rx = -c.tz * yn, rz = c.tx * yn;
    c.x -= rx * fz; c.z -= rz * fz;
    let vx = Math.sin(c.yon) * c.sp, vz = Math.cos(c.yon) * c.sp; const vn = vx * rx + vz * rz;
    if (vn > 0) {
      const kay2 = (1 - Math.min(.3, vn * .012));
      vx = (vx - rx * vn * 1.25) * kay2; vz = (vz - rz * vn * 1.25) * kay2; hizYaz(c, vx, vz);
      if (vn > 2) c.carp = Math.max(c.carp, vn);
      const ta = Math.atan2(c.tx, c.tz), fark = sar(ta - c.h); if (Math.abs(fark) < 1.4) c.h += fark * Math.min(.5, dt * 4 + vn * .008);
      c.drift = 0;
    }
    yerBul(T, c);
  }
}
function hizYaz(c, vx, vz) {
  const h = Math.hypot(vx, vz); if (h < .05) { c.sp = 0; c.yon = c.h; return; }
  const ileri = vx * Math.sin(c.h) + vz * Math.cos(c.h) >= 0;
  c.sp = ileri ? h : -h; c.yon = ileri ? Math.atan2(vx, vz) : Math.atan2(-vx, -vz);
}

function carpismalar(A, dt) {
  for (const c of A) c.cekHedef = 0;
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j], dx = b.x - a.x, dz = b.z - a.z, u = Math.hypot(dx, dz);
    if (u > 30) continue;
    // rüzgâr çekişi: öndekinin arkasında kal
    for (const [o, e, q] of [[a, b, 1], [b, a, -1]]) {
      const ile = q * (dx * Math.sin(o.h) + dz * Math.cos(o.h)), yan = Math.abs(dx * Math.cos(o.h) - dz * Math.sin(o.h));
      if (ile > 3 && ile < 26 && yan < 2.2 && o.sp > 30 && e.sp > 25) o.cekHedef = 1;
    }
    if (u < 3.1 && u > .001) {
      const nx = dx / u, nz = dz / u, fz = (3.1 - u) / 2;
      a.x -= nx * fz; a.z -= nz * fz; b.x += nx * fz; b.z += nz * fz;
      const av = [Math.sin(a.yon) * a.sp, Math.cos(a.yon) * a.sp], bv = [Math.sin(b.yon) * b.sp, Math.cos(b.yon) * b.sp];
      const vr = (av[0] - bv[0]) * nx + (av[1] - bv[1]) * nz;
      if (vr > 0) {
        const J = vr * .7; hizYaz(a, av[0] - nx * J, av[1] - nz * J); hizYaz(b, bv[0] + nx * J, bv[1] + nz * J);
        if (vr > 1.5) { a.carp = Math.max(a.carp, vr); b.carp = Math.max(b.carp, vr); }
      }
    }
  }
  for (const c of A) c.cekis += (c.cekHedef - c.cekis) * Math.min(1, dt * 2.5);
}

function surucu(c, T, A, dt) {
  const v = Math.max(0, c.sp), at = u => mod(Math.round((c.s + u) / T.ds), T.n);
  let vt = 999; const lat = 50 * (c.beceri || 1) * (T.tutus || 1);
  for (let u = 0; u < 20 + v * 1.4; u += T.ds * 2) { const k = Math.abs(T.k[at(u)]); if (k > .004) vt = Math.min(vt, Math.sqrt(lat / k + 2 * 24 * u)); }
  const la = 9 + v * .36, j = at(la); let km = 0; for (let q = -3; q <= 5; q++) km += T.k[mod(j + q * 2, T.n)] / 9;
  let hedef = c.evSerit || 0; // önünde yavaş araç varsa yana geç
  for (const o of A) if (o !== c) { const g = o.toplam - c.toplam; if (g > 0 && g < 16 && Math.abs(o.d - c.d) < 2.8 && o.sp < c.sp + 2) hedef = o.d > 0 ? o.d - 4 : o.d + 4; }
  c.serit += (hedef - c.serit) * Math.min(1, dt * 1.6);
  const d = kis(kis(km * 150, -1, 1) * (T.w - 3) * .75 + c.serit, -T.w + 2, T.w - 2);
  const hx = T.x[j] - T.tz[j] * d - c.x, hz = T.z[j] + T.tx[j] * d - c.z;
  const er = sar(Math.atan2(hx, hz) - c.h);
  c.nitro = Math.min(1, c.nitro + dt * .035);
  if (c.nitro > .8 && vt > 85) c.nosAc = true; if (c.nitro < .1 || vt < 62) c.nosAc = false;
  return { gaz: v < vt, fren: v > vt + 3, don: kis(-er * 3, -1, 1), drift: false, nitro: c.nosAc };
}
// Rakip hızları: il zorluğu (1-5), oyuncunun seçtiği zorluk (0-2) ve rakip sırası. sinama/denge.js bu sayıları benzetimle dener.
const ZOR = [.88, .925, .975];
function rakipAyar(ilZor, zorluk, i) { const z = ZOR[zorluk], v = (54 + ilZor * 2.1) * (z + .045 - i * .02); return { vmaxT: v, vmax: v, beceri: z + .03 - i * .02, tutus: .95 + ilZor * .03, ivme: .88 + ilZor * .035 + zorluk * .02, evSerit: (i - 2) * 1.5, nitro: .2 + i * .1 }; }
function rakipDenge(c, fark, zorluk) { c.vmax = c.vmaxT * (1 + kis(fark / 1100, -.075, [.02, .035, .05][zorluk])); }
const YARDIM = [.9, .55, .3]; // sürüş yardımı
if (typeof module !== 'undefined') module.exports = { rakipAyar, rakipDenge, YARDIM, PISTLER, pistKur, aracYap, aracAdim, carpismalar, surucu, kis, sar, mod };
