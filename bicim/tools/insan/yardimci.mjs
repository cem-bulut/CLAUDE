// tools/insan/yardimci.mjs: yardımcı ağlar (kütüphanenin beklediği gruplar):
//   helper-l/r-eye         göz küresi (yalnız merkez ve yarıçap okunur)
//   helper-l/r-eyelashes-2 üst kirpik ızgarası (5 × n: kökten uca 5 sıra), -1 alt
//   helper-upper/lower-teeth diş kemeri kutuları (kütüphane dişleri bunların ölçüsüne göre kurar)
//   helper-tongue          dil (dörtgen ağ, kütüphanede alt bölünür)
//   helper-tights          giysi tabanı: gövdenin baş, el ve ayak dışı dörtgenleri, 1,5 mm dışarı ötelenmiş
import { HEAD, apertureD } from './bas.mjs';

const D2R = Math.PI / 180;

/** Küp-küre (dörtgen): merkez c, yarıçaplar r [x,y,z], n bölme */
export function cubeSphere(c, r, n, warp = null) {
  const P = [], Q = [], key = new Map();
  const vid = (p) => { const k = p.map(x => Math.round(x * 1e6)).join(','); let i = key.get(k); if (i === undefined) { i = P.length / 3; key.set(k, i); P.push(...p); } return i; };
  const faces = [[1, 2, 0], [2, 0, 1], [0, 1, 2]];
  for (const [a, b, cax] of faces) for (const sg of [1, -1]) {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = [];
      for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const u = -1 + 2 * (i + di) / n, v = -1 + 2 * (j + dj) / n;
        const p = [0, 0, 0]; p[a] = u; p[b] = v; p[cax] = sg;
        const l = Math.hypot(...p); const s = p.map(x => x / l);
        let w = [c[0] + s[0] * r[0], c[1] + s[1] * r[1], c[2] + s[2] * r[2]];
        if (warp) w = warp(w, s);
        q.push(vid(w));
      }
      // dışa bakan yönelim
      const A = q.map(i => P.slice(i * 3, i * 3 + 3));
      const e1 = [A[1][0] - A[0][0], A[1][1] - A[0][1], A[1][2] - A[0][2]], e2 = [A[3][0] - A[0][0], A[3][1] - A[0][1], A[3][2] - A[0][2]];
      const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const m = [A[0][0] - c[0], A[0][1] - c[1], A[0][2] - c[2]];
      if (nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2] < 0) q.reverse();
      Q.push(...q);
    }
  }
  return { P, Q };
}

/** Kirpik ızgarası: kapak kenarı boyunca nc sütun, kökten uca 5 sıra */
export function lashGrid(sg, upper, nc = 22) {
  const E = HEAD.eye, RL = 0.0152;
  const P = [], Q = [];
  const a0 = -66, a1 = 64;
  for (let c = 0; c < nc; c++) {
    const al = a0 + (a1 - a0) * c / (nc - 1);
    const ap = apertureD(al, 0);
    const be = upper ? ap.up + 1.5 : ap.lo - 1.0;
    const r = RL - 0.0004;
    const root = [r * Math.cos(be * D2R) * Math.cos(al * D2R), r * Math.cos(be * D2R) * Math.sin(al * D2R), r * Math.sin(be * D2R)];
    const rad = root.map(x => x / r);
    const L = upper ? 0.0100 : 0.0065;
    // kirpik: önce dışa (radyal), sonra yukarı/aşağı kıvrılır
    for (let k = 0; k < 5; k++) {
      const t = k / 4, curl = (upper ? 1 : -1) * (0.35 + 0.9 * t) * t;
      const dir = [rad[0], rad[1], rad[2] + curl];
      const dl = Math.hypot(...dir);
      const p = [root[0] + dir[0] / dl * L * t, root[1] + dir[1] / dl * L * t, root[2] + dir[2] / dl * L * t];
      P.push(E[0] + p[0], (E[1] + p[1]) * sg, E[2] + p[2]);
    }
  }
  for (let c = 0; c < nc - 1; c++) for (let k = 0; k < 4; k++) {
    const a = c * 5 + k, b = (c + 1) * 5 + k;
    Q.push(a, b, b + 1, a + 1);
  }
  return { P, Q, cols: nc };
}

/** Diş kemeri kutusu: x [x0,x1], y ±w, z [z0,z1]; U biçimli plaka (kütüphane yalnız ölçü ve köşe konumlarını kullanır) */
export function teethBox(x0, x1, w, z0, z1) {
  const P = [], Q = [], N = 8;
  // kemer: ön (x1) merkezde, arka uçlar x0'da, yarı genişlik w
  const arch = a => [x1 - (x1 - x0) * Math.pow(Math.abs(a), 2.6), a * w];
  for (let i = 0; i <= N; i++) {
    const a = -1 + 2 * i / N, [x, y] = arch(a);
    P.push(x, y, z0, x, y, z1);
  }
  for (let i = 0; i < N; i++) { const a = i * 2, b = (i + 1) * 2; Q.push(a, b, b + 1, a + 1); }
  return { P, Q };
}

/** Dil: basık elipsoit, uç öne (+x) incelir */
export function tongue() {
  const c = [0.101, 0, 1.5440], r = [0.026, 0.0200, 0.0080];   // uç alt kesicilerin arkasında kalır (öndeyse çene derisinden taşar)
  return cubeSphere(c, r, 4, (w, s) => {
    const t = Math.max(0, s[0]);                        // öne doğru incel
    const k = 1 - 0.35 * t * t;
    return [w[0], c[1] + (w[1] - c[1]) * k, c[2] + (w[2] - c[2]) * (s[2] > 0 ? k * (1 - 0.25 * Math.max(0, s[1] * s[1])) : 0.7 * k)];
  });
}
