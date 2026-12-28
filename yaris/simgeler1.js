// Plaka 1-41 illerinin simge yapıları. Sözleşme MIMARI.md içinde; geo.js ve gurultu.js önce yüklenmiş olmalıdır.
const SIMGELER1 = (() => {
  const { PI, sin, cos, abs, min, max, floor, sqrt, pow, hypot, atan2, acos, exp, round } = Math, TUR = PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t, kis = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, yum = (a, b, v) => { v = kis((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const gur = {}, G = t => gur[t] || (gur[t] = gurultuKur(t));
  const K1 = new THREE.Color(), kar2 = (k, a, b, t) => k.set(a).lerp(K1.set(b), kis(t));

  /* ---------- Temel parçalar ----------
     Renk: 0xhex | [alt, üst] (dikey geçiş) | f(k, x, y, z, nx, ny, nz) (yerleştirildikten sonraki konumla). Yükseklikler hep parçanın TABANINDAN verilir. */
  function B(g, renk, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); if (x || y || z) g.translate(x, y, z);
    const p = g.attributes.position, m = g.attributes.normal, n = p.count, c = new Float32Array(n * 3), k = new THREE.Color(); let a = 0, b = 1;
    if (Array.isArray(renk)) { g.computeBoundingBox(); a = g.boundingBox.min.y; b = max(1e-6, g.boundingBox.max.y - a); }
    for (let i = 0; i < n; i++) {
      if (typeof renk === 'function') renk(k, p.getX(i), p.getY(i), p.getZ(i), m.getX(i), m.getY(i), m.getZ(i));
      else if (Array.isArray(renk)) kar2(k, renk[0], renk[1], (p.getY(i) - a) / b); else k.set(renk);
      k.toArray(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }
  const ucgenler = (d, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d, 3)); if (m) g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); else g.computeVertexNormals(); return g; };
  const duzle = g => { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
  // Bir öbek parçayı topluca taşır, döndürür, ölçekler
  function T(l, x = 0, y = 0, z = 0, ry = 0, s = 1, rz = 0, rx = 0) {
    const g = birlestir([l].flat(Infinity)), o = new THREE.Object3D(); o.rotation.order = 'YZX'; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix();
    g.applyMatrix4(o.matrix); return g;
  }
  // Tabanı olmayan kutu; ust: üst yüzün [x, z] ölçeği
  function blok(w, h, d, renk, x = 0, y = 0, z = 0, ry = 0, ust = 1, alt = false) {
    const [ux, uz] = Array.isArray(ust) ? ust : [ust, ust], a = w / 2, c = d / 2, v = [[-a, 0, c], [a, 0, c], [a, 0, -c], [-a, 0, -c], [-a * ux, h, c * uz], [a * ux, h, c * uz], [a * ux, h, -c * uz], [-a * ux, h, -c * uz]], o = [];
    for (const [i, j, k, m] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], ...(alt ? [[3, 2, 1, 0]] : [])]) o.push(...v[i], ...v[j], ...v[k], ...v[i], ...v[k], ...v[m]);
    return B(ucgenler(o), renk, x, y, z, ry);
  }
  // Tabanı y'de duran silindir ya da kesik koni; duz: köşeli gölgeleme, kap: üst kapak
  function boru(ra, rb, h, renk, x = 0, y = 0, z = 0, n = 10, o = {}) {
    let g = new THREE.CylinderGeometry(rb, ra, h, n, o.kat || 1, true); g = g.toNonIndexed(); if (o.duz) g.computeVertexNormals(); g.translate(0, h / 2, 0);
    const l = [B(g, renk, x, y, z, o.ry || 0)];
    if (o.kap !== false && rb > .05) l.push(B(new THREE.CircleGeometry(rb, n).rotateX(-PI / 2).rotateY(PI / 2), o.kapRenk ?? (Array.isArray(renk) ? renk[1] : renk), x, y + h, z, o.ry || 0));
    return l;
  }
  const koni = (r, h, renk, x = 0, y = 0, z = 0, n = 10, o = {}) => { let g = new THREE.ConeGeometry(r, h, n, o.kat || 1, true).toNonIndexed(); if (o.duz) g.computeVertexNormals(); g.translate(0, h / 2, 0); return B(g, renk, x, y, z, o.ry || 0); };
  const kure = (r, renk, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, n = 10, m = 7) => B(new THREE.SphereGeometry(r, n, m).scale(sx, sy, sz), renk, x, y, z);
  const kubbe = (r, renk, x = 0, y = 0, z = 0, dik = 1, n = 16, m = 6) => B(new THREE.SphereGeometry(r, n, m, 0, TUR, 0, PI / 2).scale(1, dik, 1), renk, x, y, z);
  const alem = (x, y, z, h, renk = 0xe8c060) => [boru(h * .05, h * .03, h, renk, x, y, z, 4, { kap: false }), kure(h * .13, renk, x, y + h * .4, z, 1, 1, 1, 6, 4)];
  // Yüzeye yapışık düz pano (pencere, taş izi, saat, bant); k verilirse üstü kemerli
  function pano(w, h, renk, x = 0, y = 0, z = 0, ry = 0, k = 0, rx = 0) {
    if (!k) { const a = w / 2; return B(ucgenler([-a, 0, 0, a, 0, 0, a, h, 0, -a, 0, 0, a, h, 0, -a, h, 0]), renk, x, y, z, ry, rx); }
    const p = kemer(0, 0, w, h, k, 6), o = []; for (let i = 1; i < p.length - 1; i++) o.push(...p[0], 0, ...p[i + 1], 0, ...p[i], 0); return B(ucgenler(o), renk, x, y, z, ry, rx);
  }
  // Kemer eğrisi: soldan sağa noktalar. k=.5 yarım daire, .6-1 sivri kemer
  function kemer(x, y0, w, h, k = .5, n = 8) {
    const R = k * w, e = R - w / 2, H = sqrt(R * R - e * e), oran = min(1, h * .92 / H), ys = y0 + h - H * oran, p = [[x - w / 2, y0]], a1 = acos(e / R), m = n / 2 | 0;
    for (let i = 0; i <= m; i++) { const a = a1 * i / m; p.push([x - w / 2 + R - R * cos(a), ys + R * sin(a) * oran]); }
    for (let i = m - 1; i >= 0; i--) { const a = a1 * i / m; p.push([x + w / 2 - R + R * cos(a), ys + R * sin(a) * oran]); }
    p.push([x + w / 2, y0]); return p;
  }
  // Kemer taşlarının halkası (öne yapışık bant)
  function halka(x, y0, w, h, k, en, renk, z = 0, n = 8, ry = 0, ox = 0, oy = 0, oz = 0) {
    const a = kemer(x, y0, w, h, k, n).slice(1, -1), o = [], c = a.map((p, i) => { const q = a[max(0, i - 1)], r = a[min(a.length - 1, i + 1)], dx = r[0] - q[0], dy = r[1] - q[1], L = hypot(dx, dy) || 1; return [p[0] - dy / L * en, p[1] + dx / L * en]; });
    for (let i = 0; i < a.length - 1; i++) o.push(...a[i], z, ...a[i + 1], z, ...c[i + 1], z, ...a[i], z, ...c[i + 1], z, ...c[i], z);
    return B(ucgenler(o), renk, ox, oy, oz, ry);
  }
  // Nokta dizisinden kalınlıklı levha; delik: nokta dizileri
  const levha = (p, d, renk, x = 0, y = 0, z = 0, ry = 0, delik = []) => { const s = new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1]))); for (const e of delik) s.holes.push(new THREE.Path(e.map(q => new THREE.Vector2(q[0], q[1])))); return B(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -d / 2), renk, x, y, z, ry); };
  // Kemerli duvar: kemerler [x, y0, w, h, k]; y0 <= alt olanlar tabandan açılır, ötekiler deliktir. Kemer içi koyu boyanır
  function duvar(w, h, d, renk, kemerler, o = {}) {
    const alt = o.alt ?? 0, n = o.n || 8, p = [[-w / 2, alt]], delik = [];
    for (const [x, y0, kw, kh, k] of [...kemerler].sort((a, b) => a[0] - b[0])) if (y0 <= alt) p.push(...kemer(x, alt, kw, kh + y0 - alt, k, n)); else delik.push(kemer(x, y0, kw, kh, k, n).reverse());
    p.push([w / 2, alt]); const u = o.ust || [[-w / 2, h], [w / 2, h]]; for (let i = u.length - 1; i >= 0; i--) p.push(u[i]);
    const ic = o.ic, r = ic === undefined ? renk : (k, X, Y, Z, nx, ny, nz) => { if (abs(nz) < .5 && abs(X) < w / 2 - .01 && ny < .5) k.set(ic); else if (typeof renk === 'function') renk(k, X, Y, Z, nx, ny, nz); else if (Array.isArray(renk)) kar2(k, renk[0], renk[1], (Y - alt) / (h - alt)); else k.set(renk); };
    const g = levha(p, d, r, 0, 0, 0, 0, delik); return o.x || o.y || o.z || o.ry ? T([g], o.x || 0, o.y || 0, o.z || 0, o.ry || 0) : g;
  }
  // Parametrik yüzey: f(u, v) -> [x, y, z]; dış yüz dP/du x dP/dv. duz: 0 yumuşak, 1 yüzlü gölgeleme. yuz: rengi üçgen ortasından hesapla
  function yuzey(nu, nv, f, renk, duz = 0, yuz = false) {
    const p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(f(i / nu, j / nv));
    const N = p.map(() => [0, 0, 0]), al = (a, b, c) => { const [A, D, E] = [p[a], p[b], p[c]], u = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], v = [E[0] - A[0], E[1] - A[1], E[2] - A[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = hypot(...m); if (L < 1e-7) return; ix.push([a, b, c, m.map(q => q / L)]); for (const q of [a, b, c]) for (let e = 0; e < 3; e++) N[q][e] += m[e]; };
    const kapali = [0, 1].every(e => hypot(...p[e * nv * (nu + 1)].map((q, i) => q - p[e * nv * (nu + 1) + nu][i])) < 1e-6);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (i + j & 1) { al(a, b, d); al(a, d, c); } else { al(a, b, c); al(b, d, c); } }
    if (kapali) for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; for (let e = 0; e < 3; e++) N[a][e] = N[b][e] = N[a][e] + N[b][e]; }
    const d = [], m = [], c = [], k = new THREE.Color();
    for (const [a, b, e, fn] of ix) { const t = [a, b, e], or = [0, 1, 2].map(q => (p[a][q] + p[b][q] + p[e][q]) / 3); if (yuz) renk(k, ...or, ...fn);
      for (const q of t) { const L = hypot(...N[q]) || 1, w = N[q].map((v, i) => lerp(v / L, fn[i], duz)), W = hypot(...w) || 1, s = w.map(v => v / W); d.push(...p[q]); m.push(...s); if (!yuz) typeof renk === 'function' ? renk(k, ...p[q], ...s) : k.set(renk); c.push(k.r, k.g, k.b); } }
    const g = ucgenler(d, m); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  }
  // Noktalar boyunca değişken yarıçaplı hortum: [x, y, z, ra, rb?]. ra yan, rb dik yarıçap
  function hortum(p, n, renk, kapak = true, duz = 0, ref = [0, 0, 1]) {
    const q = kapak ? [[...p[0].slice(0, 3), 1e-3, 1e-3], ...p, [...p[p.length - 1].slice(0, 3), 1e-3, 1e-3]] : p, m = q.length - 1;
    const V = q.map((s, i) => { const j = kapak ? kis(i, 1, m - 1) : i, a = q[max(kapak ? 1 : 0, j - 1)], b = q[min(kapak ? m - 1 : m, j + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); let r = new THREE.Vector3(...ref); if (abs(r.dot(d)) > .95) r = new THREE.Vector3(1, 0, 0); const t = new THREE.Vector3().crossVectors(d, r).normalize(), y = new THREE.Vector3().crossVectors(t, d); return [y, t.negate().clone(), s]; });
    return yuzey(n, m, (u, v) => { const [s, t, c] = V[round(v * m)], a = -u * TUR, r1 = c[3], r2 = c[4] ?? c[3]; return [0, 1, 2].map(i => c[i] + s.getComponent(i) * cos(a) * r1 + t.getComponent(i) * sin(a) * r2); }, renk, duz);
  }
  const cubuk = (a, b, r, renk, n = 4) => hortum([[...a, r], [...b, r]], n, renk, false, n < 6 ? 1 : 0);

  /* ---------- Kaya ve dağ ---------- */
  // Kapalı kütle: dik yan yüz ve üst kapak. yar(a, t, x01) -> yarıçap [m], ust(x, z) -> y. Ön yüz a = -PI/2; odak ön yüze sıklık verir
  function kutle({ nu = 40, nv = 8, nc = 3, rx, rz, yar, ust, alt = -2, renk, duz = .5, odak = 0, yuz = false, bicim = 1 }) {
    return yuzey(nu, nv + nc, (u, v) => {
      let s = u * 2 - 1; s = s * (1 - odak + odak * s * s); const a = -PI / 2 + PI * s, t = min(1, v * (nv + nc) / nv), ic = max(0, (v * (nv + nc) - nv) / nc), c = cos(a), d = sin(a), kv = pow(pow(abs(c), 2 / bicim) + pow(abs(d), 2 / bicim), -bicim / 2);
      const r1 = yar(a, 1, 1), X1 = rx * c * kv * r1, Z1 = -rz * d * kv * r1; if (ic > 0) { const e = 1 - ic; return [X1 * e, ust(X1 * e, Z1 * e), Z1 * e]; }
      const r = yar(a, t, 0), H = ust(X1, Z1); return [rx * c * kv * r, lerp(alt, H, t), -rz * d * kv * r];
    }, renk, duz, yuz);
  }
  // Kutupsal yükseklik alanı: dağ. f(x, z, r01, a) -> y
  const dag = ({ R, nu = 48, nv = 14, f, renk, duz = .45, us = 1.15, yuz = false }) => yuzey(nu, nv, (u, v) => { const a = u * TUR, r = R * pow(v, us), x = r * cos(a), z = r * sin(a); return [x, v === 1 ? -2 : f(x, z, r / R, a), z]; }, renk, duz, yuz);
  // Tortul katmanlı kaya boyası
  const katman = (renkler, adim, tohum = 3, egim = .1) => (k, x, y, z, nx, ny) => { const n = G(tohum).fbm(x * .09 + 7, z * .09 + y * .05, 3), b = y / adim + n * 1.6 + x * egim * .05, i = floor(b), q = i % renkler.length, a = renkler[(q + renkler.length) % renkler.length]; k.set(a).multiplyScalar(.82 + n * .36 + (ny > .6 ? .1 : 0)); };
  const kaya = (r, renk, x, y, z, sx = 1, sy = 1, sz = 1, t = 1, det = 1, g = .3) => { const q = new THREE.IcosahedronGeometry(r, det), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), m = 1 + g * G(5).perlin(a / r * 1.3 + t * 3.7, b / r * 1.3 + c / r * 1.7 + t); p.setXYZ(i, a * m * sx, b * m * sy, c * m * sz); } return B(duzle(q), renk, x, y, z, t); };
  const kopuk = (r, x, y, z, t = 1) => kaya(r, [0xcfe6ec, 0xffffff], x, y, z, 1.2, .6, 1, t, 1, .3);

  /* ---------- Yapı yardımcıları ---------- */
  // Kırma, beşik ya da piramit çatı. mahya: üstteki sırtın boyu (x yönünde); mahya = w ise beşik çatı
  function cati(w, d, h, mahya, renk, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    const a = w / 2, c = d / 2, m = mahya / 2, v = [[-a, 0, c], [a, 0, c], [a, 0, -c], [-a, 0, -c], [-m, h, 0], [m, h, 0]], u = o.uc ?? renk;
    const g = (l, r) => { const q = l.flat().flatMap(i => v[i]); return B(ucgenler(q), r); }, p = [];
    p.push(g(m > .01 ? [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5] : [0, 1, 4, 2, 3, 4], renk), g([1, 2, 5, 3, 0, 4], u));
    if (o.sacak !== 0) p.push(blok(w, o.sacak || .22, d, o.sacakRenk ?? 0x6a4a34, 0, -(o.sacak || .22), 0, 0, 1, true));
    return T(p, x, y, z, ry);
  }
  const YON = [0, PI / 2, PI, -PI / 2];
  // Yüz üstünde pencere dizisi: n adet, aralık a; cerceve verilirse arkasına çerçeve panosu
  function pencere(n, a, w, h, renk, x, y, z, ry = 0, k = 0, cerceve) {
    const l = [], c = cos(ry), s = sin(ry);
    for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * a, X = x + q * c, Z = z - q * s; if (cerceve !== undefined) l.push(pano(w * 1.35, h + w * .3, cerceve, X, y - w * .12, Z, ry, k)); l.push(pano(w, h, renk, X + s * .05, y, Z + c * .05, ry, k)); }
    return l;
  }
  // Duvar yüzüne serpilmiş taş izleri: örgü duygusu verir, taş başına iki üçgen
  function tasIzi(R, n, w, h, renkler, x, y, z, ry = 0, bw = 1.2, bh = .5) {
    const l = [], c = cos(ry), s = sin(ry); for (let i = 0; i < n; i++) { const q = (R() - .5) * (w - bw), yy = floor(R() * (h - bh) / bh) * bh; l.push(pano(bw * (.6 + R() * .5), bh * .86, renkler[R() * renkler.length | 0], x + q * c + s * .05, y + yy, z - q * s + c * .05, ry)); } return l;
  }
  const tasIziYuvar = (R, n, r0, r1, h, renkler, x, y, z, bw = 1.2, bh = .5, a0 = 0, a1 = TUR) => { const l = []; for (let i = 0; i < n; i++) { const a = a0 + R() * (a1 - a0), yy = floor(R() * (h - bh) / bh) * bh, r = lerp(r0, r1, yy / h) + .06; l.push(pano(bw * (.6 + R() * .5), bh * .86, renkler[R() * renkler.length | 0], x + sin(a) * r, y + yy, z + cos(a) * r, a)); } return l; };
  // Mazgal dişleri: a noktasından b noktasına
  function mazgal(a, b, y, renk, ara = 1.6, w = .8, h = 1, d = .5) { const L = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, round(L / ara)), ry = -atan2(b[1] - a[1], b[0] - a[0]), l = []; for (let i = 0; i < n; i++) { const t = (i + .5) / n; l.push(blok(w, h, d, renk, lerp(a[0], b[0], t), y, lerp(a[1], b[1], t), ry)); } return l; }
  // Burç: n kenarlı ya da yuvarlak kule, taçta mazgal
  function burc(r, h, renk, x, y, z, o = {}) {
    const n = o.n || 12, a = o.ry || 0, u = r * (o.uc || .94), l = [boru(r, u, h, renk, x, y, z, n, { duz: n < 9, ry: a })], m = o.m ?? n, mr = o.mRenk ?? (Array.isArray(renk) ? renk[1] : renk);
    if (o.tac !== 0) l.push(boru(u * 1.08, u * 1.08, h * .05, mr, x, y + h, z, n, { duz: n < 9, ry: a, kap: true }));
    for (let i = 0; i < m; i++) { const b = i / m * TUR + a + PI / n; l.push(blok(u * TUR / m * .55, o.mh || r * .24, r * .16, mr, x + sin(b) * u * .98, y + h * 1.05, z + cos(b) * u * .98, b)); }
    return l;
  }
  // Sur: noktalar [x, z] boyunca duvar; ust(i, t) isteğe bağlı yıkık yükseklik çarpanı
  function sur(p, h, d, renk, y = 0, o = {}) {
    const l = []; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], ya = typeof y === 'function' ? y(...a) : y, yb = typeof y === 'function' ? y(...b) : y, L = hypot(b[0] - a[0], b[1] - a[1]), ry = -atan2(b[1] - a[1], b[0] - a[0]), yy = min(ya, yb), hh = h + (typeof y === 'function' ? abs(ya - yb) : 0);
      l.push(blok(L, hh + (o.kok || 0), d, renk, (a[0] + b[0]) / 2, yy - (o.kok || 0), (a[1] + b[1]) / 2, ry)); if (o.m !== 0) l.push(mazgal(a, b, yy + hh, o.mRenk ?? (Array.isArray(renk) ? renk[1] : renk), o.m || 2.2, o.mw || 1.1, o.mh || 1, d * .5)); }
    return l;
  }
  const sutun = (r, h, renk, x, y, z, o = {}) => { const n = o.n || 8, b = r * 2.5, bh = r * .7; return [blok(b, bh, b, o.bas ?? renk, x, y, z), boru(r, r * .86, h - bh * 2.6, renk, x, y + bh, z, n, { kap: false }), blok(b * .72, bh * 1.6, b * .72, o.bas ?? renk, x, y + h - bh * 1.6, z, 0, 1.45)]; };
  function agac(tip, x, y, z, h, t = 0) {
    if (tip === 'cam') return [boru(h * .035, h * .025, h * .3, 0x5b4030, x, y - .5, z, 5, { kap: false }), ...[0, 1, 2].map(i => koni(h * (.24 - i * .055), h * .44, i ? [0x2f5a3a, 0x4a7a48] : [0x254a32, 0x3b6a42], x, y + h * (.16 + i * .21), z, 7, { ry: t + i }))];
    if (tip === 'karcam') return [boru(h * .035, h * .025, h * .3, 0x5b4030, x, y - .5, z, 5, { kap: false }), ...[0, 1, 2].map(i => koni(h * (.24 - i * .055), h * .44, [0x35564a, 0xf0f5fa], x, y + h * (.16 + i * .21), z, 7, { ry: t + i }))];
    if (tip === 'servi') return [boru(h * .03, h * .03, h * .2, 0x5b4030, x, y - .5, z, 5, { kap: false }), kure(h * .12, [0x24452c, 0x3f6b3c], x, y + h * .54, z, 1, 4, 1, 7, 6)];
    if (tip === 'palmiye') { const l = [hortum([[x, y - .5, z, h * .035], [x + h * .04, y + h * .5, z, h * .025], [x + h * .02, y + h * .86, z, h * .022]], 5, [0x7a6248, 0x9a8260].length ? 0x8c7254 : 0, false)]; for (let i = 0; i < 9; i++) { const a = i / 9 * TUR + t, c = cos(a), s = sin(a), r = h * .36, p = [x + h * .02, y + h * .86, z], w = h * .05, P = [[0, 0], [.5, .09], [1, -.14]].map(([u, v]) => [p[0] + c * r * u, p[1] + h * v, p[2] + s * r * u]), o = []; for (let j = 0; j < 2; j++) { const A = P[j], D = P[j + 1], wa = j ? w : w * .5, wb = j ? .02 : w, q = (E, e) => [E[0] - s * e, E[1] - abs(e) * .5, E[2] + c * e]; for (const y1 of [1, -1]) { const g = [A, q(A, y1 * wa), q(D, y1 * wb), A, q(D, y1 * wb), D]; o.push(...(y1 > 0 ? g : [g[0], g[2], g[1], g[3], g[5], g[4]]).flat()); } } l.push(B(ucgenler(o), i % 2 ? 0x4f7a3a : 0x3f6a34)); } return l; }
    const r = h * .3, ren = tip === 'zeytin' ? [0x5a6a4a, 0x94a27c] : [0x3d6a34, 0x7aa048]; return [boru(h * .05, h * .035, h * .5, tip === 'zeytin' ? 0x6a5c4c : 0x5b4030, x, y - .5, z, 5, { kap: false }), kaya(r, ren, x, y + h * .66, z, 1.1, .95, 1, t + 1, 1, .35), kaya(r * .7, ren, x + r * .8, y + h * .56, z + r * .3, 1, .9, 1, t + 2, 0, .3)];
  }
  // Osmanlı konağı: taş alt kat, çıkmalı ahşap üst katlar, geniş saçaklı kırma çatı
  function konak(w, d, o = {}) {
    const l = [], kh = o.kh || 3, n = o.n || max(2, round(w / 1.7)), cam = o.cam ?? 0x4a4038, dv = o.duvar ?? 0xf1eadb, ah = o.ahsap ?? 0x5f4029, cik = o.cik ?? .7, k = o.kat || 2, zh = o.zemin ?? 2.6; let y = 0;
    if (zh) { l.push(blok(w, zh + 2, d, o.tas ?? 0xb3a48c, 0, -2, 0)); y = zh; }
    for (let i = 0; i < k; i++) {
      const c = cik * (i + (zh ? 1 : 0)), dd = d + c, z = c / 2; l.push(blok(w, kh, dd, [dv, dv], 0, y, z, 0, 1, true), blok(w + .16, .24, dd + .16, ah, 0, y - .1, z, 0, 1, true));
      const f = z + dd / 2; for (const e of [-1, 1]) l.push(pano(.24, kh, ah, e * (w / 2 - .13), y, f + .05), ...pencere(max(2, round(dd / 2)), dd / max(2, round(dd / 2)), .85, 1.55, cam, e * (w / 2 + .03), y + .85, z, e * PI / 2, 0, ah));
      if (zh || i) for (let e = 0; e < n; e++) l.push(blok(.16, .5, c * .9 + .01, ah, (e - (n - 1) / 2) * (w / n), y - .5, f - c * .5 - .1, 0, [1, 1.0]));
      l.push(...pencere(n, w / n, o.pw || .85, 1.65, cam, 0, y + .8, f + .04, 0, 0, ah)); y += kh;
    }
    const c = cik * (k - (zh ? 0 : 1)); l.push(cati(w + 1.5, d + c + 1.5, o.ch || w * .24, max(0, w - d * .8), o.cati ?? 0xa8503a, 0, y + .2, c / 2)); if (o.baca !== 0) l.push(blok(.6, 1.6, .6, 0xc8b8a0, w * .28, y + .5, -.6), blok(.8, .2, .8, 0x8a4a38, w * .28, y + 2.1, -.6));
    if (zh) l.push(pano(1.1, 2, ah, 0, 0, d / 2 + .06, 0, .5), ...pencere(2, w * .6, .7, .9, cam, 0, 1, d / 2 + .05, 0, 0, 0x7d6f5c)); return l;
  }
  // Ay yıldızlı bayrak, direğiyle; en: bayrak boyu
  function bayrak(x, y, z, h, en) {
    const g = en / 1.5, y0 = y + h - g * 1.05, hl = [], yl = []; const cx = g * .5, th = .5635, t2 = .732;
    for (let i = 0; i <= 14; i++) { const a = th + (TUR - 2 * th) * i / 14; hl.push([cx + .25 * g * cos(a), g / 2 + .25 * g * sin(a)]); } for (let i = 1; i < 14; i++) { const a = TUR - t2 - (TUR - 2 * t2) * i / 14; hl.push([cx + .0625 * g + .2 * g * cos(a), g / 2 + .2 * g * sin(a)]); }
    for (let i = 0; i < 10; i++) { const r = (i % 2 ? .048 : .125) * g, a = PI + i * PI / 5; yl.push([g * .8208 + r * cos(a), g / 2 + r * sin(a)]); }
    const ay = p => B(new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q)))), 0xffffff, x, y0, z + .1), k = 0xd81e2c;
    return [boru(h * .012, h * .008, h, 0xd8d8d8, x, y, z, 5), pano(en, g, k, x + en / 2, y0, z), pano(en, g, k, x + en / 2, y0, z, PI), ay(hl), ay(yl)];
  }
  // Taş kemer köprü. kem: [x, w, h]; ust(x) tabliye yüksekliği
  function kopru({ L, D, kem, ust, k = .5, renk, ic, halkaRenk, tacRenk, mahmuz = 1.6, nn = 24, goz = [], n = 8, kork = 1.1 }) {
    const l = [], u = []; for (let i = 0; i <= nn; i++) { const x = lerp(-L / 2, L / 2, i / nn); u.push([x, ust(x)]); }
    l.push(duvar(L, 0, D, renk, [...kem.map(([x, w, h]) => [x, -2, w, h + 2, k]), ...goz.map(([x, y, w, h]) => [x, y, w, h, k])], { alt: -2, ust: u, ic, n }));
    for (const [x, w, h] of kem) l.push(halka(x, -2, w, h + 2, k, w * .09 + .12, halkaRenk, D / 2 + .06, n)); for (const [x, y, w, h] of goz) l.push(halka(x, y, w, h, k, .22, halkaRenk, D / 2 + .06, n));
    const serit = (a, b, d, r, zz = 0) => levha([...u.map(([x, y]) => [x, y + a]), ...[...u].reverse().map(([x, y]) => [x, y + b])], d, r, 0, 0, zz);
    l.push(serit(-.25, .12, D + .5, tacRenk)); for (const e of [-1, 1]) l.push(serit(.12, kork, .35, tacRenk, e * (D / 2 - .05)));
    const s = [...kem].sort((a, b) => a[0] - b[0]); for (let i = 0; i < s.length - 1; i++) { const x = ((s[i][0] + s[i][1] / 2) + (s[i + 1][0] - s[i + 1][1] / 2)) / 2, h = min(s[i][2], s[i + 1][2]) * .52, r = min(mahmuz, (s[i + 1][0] - s[i + 1][1] / 2 - s[i][0] - s[i][1] / 2) * .75); for (const e of [-1, 1]) l.push(boru(r, r, h + 2, renk, x, -2, e * (D / 2 + .1), 4, { duz: true, kap: false }), koni(r * 1.06, r * 1.1, tacRenk, x, h, e * (D / 2 + .1), 4, { duz: true })); }
    return l;
  }
  // Alanı sıfır üçgenleri atar (koni tepeleri, küre kutupları)
  function ayikla(g) {
    const p = g.attributes.position.array, iyi = []; for (let i = 0; i < p.length; i += 9) { const a = p[i + 3] - p[i], b = p[i + 4] - p[i + 1], c = p[i + 5] - p[i + 2], d = p[i + 6] - p[i], e = p[i + 7] - p[i + 1], f = p[i + 8] - p[i + 2]; if (hypot(b * f - c * e, c * d - a * f, a * e - b * d) > 1e-6) iyi.push(i); }
    for (const ad of ['position', 'normal', 'color']) { const a = g.attributes[ad].array, y = new Float32Array(iyi.length * 9); iyi.forEach((i, j) => { for (let q = 0; q < 9; q++) y[j * 9 + q] = a[i + q]; }); g.setAttribute(ad, new THREE.BufferAttribute(y, 3)); } return g;
  }
  // Son dokunuş: yere yakın kir ve üçgen başına çok hafif ton farkı; tek düze yüzeyleri kırar
  function bitir(l, o = {}) {
    const g = ayikla(birlestir([l].flat(Infinity))), p = g.attributes.position.array, c = g.attributes.color.array, R = rastgele(o.tohum || 7), kir = o.kir ?? .22, kh = o.kh || 3, ton = o.ton ?? .05;
    for (let i = 0; i < p.length; i += 18) { const t = 1 + (R() - .5) * 2 * ton; for (let j = i; j < min(i + 18, p.length); j += 3) { const m = t * (1 - kir * (1 - yum(-1, kh, p[j + 1]))); c[j] *= m; c[j + 1] *= m; c[j + 2] *= m; } }
    return g;
  }
  // 1'i aşan köşe rengi: gece pencereleri kendiliğinden parlak görünsün
  const parlak = (h, g = 1.9) => k => k.set(h).multiplyScalar(g);

  const S = {};
  const TAS = 0xcdb991, TASA = 0xdccba6, TASK = 0x9c8a68, SICAK = parlak(0xffc870), IS = 0xffd9a0;

  /* ---------- 1 Adana: Taşköprü ---------- */
  S.adana = { r: 39.3, h: 14.2, yer: 'orta', kur() {
    const R = rastgele(1), ust = x => 6.4 + 3.4 * exp(-x * x / 700), l = [], kem = [], goz = [];
    let x = 0; const g = [7.4, 5.9, 5.1, 4.6, 4.2, 3.9, 3.6]; kem.push([0, g[0], 7.6]); x = g[0] / 2; for (let i = 1; i < 7; i++) { x += 1.05; const X = x + g[i] / 2; if (X + g[i] / 2 < 39) for (const s of [-1, 1]) kem.push([s * X, g[i], g[i] * .5 + 2.9 + (i < 3 ? .5 : .1)]); if (i < 5) for (const s of [-1, 1]) goz.push([s * (x - .52), ust(x) - 2.9, .8, 1.6]); x += g[i]; }
    l.push(kopru({ L: 78, D: 6.4, kem, goz, ust, renk: [0xa8946c, TASA], ic: 0x6e5f49, halkaRenk: 0xe6d8b6, tacRenk: 0xe2d3af, mahmuz: 1.1, n: 10 }));
    for (let i = 0; i < 90; i++) { const X = (R() - .5) * 74, y = ust(X) - .6 - R() * 1.6; let ic = false; for (const [a, w, h] of kem) if (abs(X - a) < w / 2 + 1.2 && y < h + .7) ic = true; for (const [a, b] of goz) if (abs(X - a) < 1.4) ic = true; if (!ic) l.push(pano(1.1, .42, [0xb9a57c, 0xe4d6b4, 0xc2ae88][i % 3], X, y, 3.25)); }
    for (const X of [-33, -20, -7, 7, 20, 33]) l.push(boru(.09, .06, 3.2, 0x2c2c30, X, ust(X) + 1, 2.9, 5), kure(.3, parlak(0xffe2a4, 1.5), X, ust(X) + 4.3, 2.9, 1, 1.2, 1, 6, 4));
    return bitir(l);
  }, isik: [-33, -20, -7, 7, 20, 33].map(x => [x, 10.6 + 3.4 * exp(-x * x / 700), 2.9, IS]) };

  /* ---------- Hayvan ve insan başları (Nemrut, Hattuşa, Ani) ---------- */
  function aslanBas(r, a, b) { // +z bakar, merkezde
    const l = [kaya(r * 1.08, a, 0, 0, -r * .35, 1, 1.05, .7, 4, 1, .18), kure(r * .82, [a[0], b], 0, .05 * r, .1 * r, 1, 1, .95, 9, 6), blok(r * .95, r * .62, r * .8, [a[0], b], 0, -r * .62, r * .75, 0, [.7, .75], true), pano(r * .7, r * .13, 0x3e3226, 0, -r * .42, r * 1.17), pano(r * .34, r * .2, 0x4a3b2c, 0, -r * .16, r * 1.08)];
    for (const s of [-1, 1]) l.push(kure(r * .26, a[1], s * r * .72, r * .72, -.05 * r, 1, 1.1, .6, 7, 5), pano(r * .26, r * .17, 0x33281e, s * r * .36, r * .1, r * .84, s * .3), blok(r * .4, r * .12, r * .22, b, s * r * .36, r * .28, r * .72, s * .3, 1, true)); return l;
  }
  function devBas(r, a, b, { sakal, baslik, tohum = 1 }) {
    const l = [], N = G(tohum), ren = (k, x, y, z, nx, ny) => kar2(k, a, b, .35 + ny * .35 + (N.fbm(x * .8, y * .8 + z, 3) - .5) * 1.4);
    l.push(boru(r * .78, r * .62, r * .9, ren, 0, -r * .3, -r * .1, 10), kure(r, ren, 0, r * 1.5, 0, .84, 1.12, .92, 12, 8));
    l.push(levha([[0, 0], [r * .34, 0], [r * .1, r * .62], [0, r * .66]], r * .26, ren, 0, r * 1.22, r * .82, -PI / 2), blok(r * 1.15, r * .15, r * .3, ren, 0, r * 1.78, r * .72, 0, 1, true));
    for (const s of [-1, 1]) l.push(pano(r * .32, r * .15, 0x4b3f30, s * r * .34, r * 1.6, r * .83, s * .32), pano(r * .2, r * .05, b, s * r * .34, r * 1.65, r * .86, s * .32), blok(r * .16, r * .42, r * .3, ren, s * r * .82, r * 1.35, 0, 0, 1, true));
    l.push(blok(r * .5, r * .1, r * .2, ren, 0, r * 1.05, r * .78, 0, 1, true), pano(r * .46, r * .05, 0x4b3f30, 0, r * 1.04, r * .9), blok(r * .4, r * .09, r * .2, ren, 0, r * .93, r * .76, 0, 1, true));
    if (sakal) { l.push(kure(r * .74, ren, 0, r * .82, r * .16, .98, .95, .88, 10, 6)); for (let i = -2; i <= 2; i++) l.push(pano(r * .06, r * .55, 0x6f604a, i * r * .2, r * .28, r * (.84 - abs(i) * .06), i * .22)); }
    if (baslik === 'kulah') { l.push(boru(r * .9, r * .5, r * 1.15, ren, 0, r * 1.98, -r * .06, 12), kure(r * .5, ren, 0, r * 3.12, -r * .06, 1, 1.1, 1, 9, 4), boru(r * .94, r * .93, r * .2, b, 0, r * 1.94, -r * .06, 12)); for (const s of [-1, 1]) l.push(blok(r * .18, r * 1.35, r * .7, ren, s * r * .86, r * .55, -r * .2, 0, [1, .8], true)); }
    else if (baslik === 'sepet') { l.push(boru(r * .8, r * .92, r * .75, ren, 0, r * 2, -r * .05, 12)); for (let i = 0; i < 9; i++) l.push(kaya(r * .25, [a, b], sin(i * .7) * r * .62, r * 2.8, cos(i * .7) * r * .62, 1, 1, 1, i, 0, .2)); for (const s of [-1, 1]) l.push(blok(r * .26, r * 1.3, r * .5, ren, s * r * .82, r * .6, -r * .15, 0, .8, true)); }
    else if (baslik === 'sac') for (let i = 0; i < 9; i++) { const q = -PI / 2 + i / 8 * PI; l.push(kaya(r * .27, [a, b], sin(q) * r * .84, r * (1.9 + cos(q) * .5), r * .25, 1, 1, 1, i, 0, .2)); }
    return l;
  }
  /* ---------- 2 Adıyaman: Nemrut Heykelleri ---------- */
  S.adiyaman = { r: 40, h: 27, yer: 'orta', kur() {
    const l = [], N = G(2), a = 0x9c8764, b = 0xe0cda4, R = rastgele(2);
    l.push(T([dag({ R: 29, nu: 36, nv: 9, us: 1, duz: .55, f: (x, z, u) => 26.5 * pow(1 - sqrt(u * u + .004), .92) - 2 * u + (N.fbm(x * .3, z * .3, 3) - .5) * 2.2 * u, renk: (k, x, y, z, nx, ny) => kar2(k, 0x8c7f70, 0xc9bca6, N.fbm(x * .7, z * .7 + y, 3) * 1.2 - .1) })], 0, 0, -11));
    l.push(blok(58, 4.6, 7, [0x9a876a, 0xc9b58f], 0, -2, 11, 0, [.98, .9]), blok(52, 1, 5, 0xbba680, 0, 2.6, 10.6), blok(62, 2.6, 9, [0x8d7b60, 0xb7a47f], 0, -2, 18));
    l.push(tasIzi(R, 30, 56, 2.5, [0xb39f7a, 0xd6c49e, 0xa28e6b], 0, 0, 14.65, 0, 2, .8));
    // başsız oturan gövdeler
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 8.4, h = i === 2 ? 1.18 : 1; l.push(T([blok(5.4, 3, 4, [a, 0xc8b58e], 0, 0, 0), blok(4.6, 3.6, 2.6, [0xb29e78, b], 0, 3, -.6, 0, [.92, .8]), blok(3.4, .7, 2, b, 0, 6.6, -.7, 0, .7), ...[-1, 1].flatMap(s => [blok(1.7, 1.3, 3.2, [0xb5a17b, b], s * 1.15, 2.7, 1, 0, [.9, 1]), blok(1.4, 3, 1, [a, b], s * 1.15, 0, 2.4, 0, .9), blok(.9, 2.2, 2.6, 0xc6b38c, s * 2.5, 3, .2)]), pano(4.4, .16, 0x7d6c50, 0, 5.1, .85), pano(5.2, .14, 0x7d6c50, 0, 1.5, 2.02)], x, 2.9, 10.4, 0, h)); }
    // öne dizilmiş başlar
    const D = [[-16, 1.75, { sakal: 1, baslik: 'sac', tohum: 3 }, .18], [-8.3, 1.8, { baslik: 'sepet', tohum: 4 }, .1], [0, 2.1, { sakal: 1, baslik: 'kulah', tohum: 5 }, 0], [8.3, 1.85, { baslik: 'kulah', tohum: 6 }, -.1], [16, 1.75, { sakal: 1, baslik: 'kulah', tohum: 7 }, -.2]];
    for (const [x, r, o, ry] of D) l.push(T(devBas(r, a, b, o), x, .9, 19.5, ry));
    for (const s of [-1, 1]) l.push(T([boru(1.3, 1, 1.6, [a, b], 0, 0, 0, 9), kure(1.35, [a, b], 0, 2.6, 0, .9, 1.1, 1, 10, 7), hortum([[0, 3, 1, .55], [0, 2.75, 1.7, .42], [0, 2.1, 1.95, .1]], 6, 0xcdb98f, true, .5), pano(.4, .22, 0x4b3f30, .6, 2.75, 1.13, .5), pano(.4, .22, 0x4b3f30, -.6, 2.75, 1.13, -.5), blok(2, .22, 1, b, 0, 3.1, .7, 0, .8, true)], s * 24, .6, 18.4, -s * .3), T(aslanBas(1.55, [a, b], b), s * 20.4, 2.3, 18.8, -s * .2));
    return bitir(l);
  }, isik: [] };

  /* ---------- 3 Afyonkarahisar: Karahisar Kalesi ---------- */
  S.afyonkarahisar = { r: 116, h: 130, yer: 'ufuk', kur() {
    const l = [], N = G(3), ust = (x, z) => 100 + 7 * cos(x * .07 + .6) - z * .12 + (N.fbm(x * .06, z * .06, 3) - .5) * 9;
    l.push(kutle({ nu: 50, nv: 8, nc: 2, rx: 52, rz: 42, ust, odak: .25, duz: .7, yar: (a, t) => { const n = N.sirt(cos(a) * 2.6 + 9, sin(a) * 2.6 + t * .7, 3), q = N.fbm(cos(a) * 5, sin(a) * 5 + t * 3, 3) - .5; return 1.25 - .32 * pow(t, .8) - .2 * yum(.88, 1, t) + (n - .55) * .42 * (1 - t * .3) + q * .16; },
      renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .07 + z * .05, y * .02, 4); kar2(k, 0x4c423e, 0x9b8672, (n - .32) * 1.9 + ny * .3); if (ny > .72) k.lerp(K1.set(0x8f8a5a), .6); } }));
    l.push(dag({ R: 116, nu: 36, nv: 6, us: .7, duz: .4, f: (x, z, u) => 36 * pow(1 - u, 1.15) * 1.15 + (N.fbm(x * .03, z * .03, 4) - .5) * 18 * (1 - u), renk: (k, x, y, z, nx, ny) => kar2(k, 0x8c7c50, 0xb9a869, N.fbm(x * .05, z * .05, 3) * 1.4 - .2) }));
    const p = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TUR; p.push([cos(a) * 37 * (1 + .07 * sin(i * 2.3)), sin(a) * 29 * (1 + .06 * cos(i * 3.1))]); } const yy = (x, z) => ust(x, z) - 1.5;
    l.push(sur(p, 6.5, 1.8, [0x857463, 0xc4b196], yy, { m: 5, mw: 2.6, mh: 1.5, kok: 9 })); for (const i of [3, 6, 9, 13]) l.push(burc(3.3, 11.5, [0x857463, 0xcab79b], p[i][0], yy(...p[i]) - 2, p[i][1], { n: 8, m: 8 }));
    l.push(blok(12, 15, 9, [0x8a7866, 0xcbb89c], 13, ust(13, -4) - 2, -4), mazgal([7, .5], [19, .5], ust(13, -4) + 13, 0xcbb89c, 2.4, 1.3, 1.5, 1), pano(2.4, 4.4, 0x3a2f2a, 13, ust(13, -4) + 4, .6, 0, .5), blok(17, 7, 8, [0x8a7866, 0xbda98d], -12, ust(-12, -2) - 2, -2));
    l.push(bayrak(-22, ust(-22, 12) - 1, 14, 20, 10)); const R = rastgele(3);
    for (let i = 0; i < 26; i++) { const a = PI * (.06 + .88 * R()), r = 88 + R() * 18, x = cos(a) * r, z = sin(a) * r, h = 3 + R() * 2; l.push(blok(6, h + 5, 5, [0xe6d9c2, 0xf1e8d6], x, -4, z, R()), cati(6.8, 5.8, 2.2, 3, 0xb0553a, x, 1 + h, z, R(), { sacak: 0 })); }
    return bitir(l, { kir: .1 });
  }, isik: [] };

  /* ---------- 4 Ağrı: Ağrı Dağı ---------- */
  S.agri = { r: 140, h: 102, yer: 'ufuk', kur() {
    const N = G(4), buyuk = [-24, -10], kucuk = [84, 2];
    const f = (x, z, u) => { const d = hypot(x - buyuk[0], (z - buyuk[1]) * 1.05), e = hypot(x - kucuk[0], z - kucuk[1]), n = N.sirt(x * .021 + 3, z * .021 + 8, 5), a = atan2(z - buyuk[1], x - buyuk[0]);
      const A = 108 * pow(kis(1 - d / 122), 1.42) * (1 + (n - .6) * .42 * yum(0, 34, d)) - 5 * exp(-d * d / 90) + 7 * exp(-((d - 15) ** 2) / 40) * (.5 + .5 * cos(a * 2 + 1)), C = 58 * pow(kis(1 - e / 52), 1.22) * (1 + (n - .6) * .25);
      return max(A, C, (n - .3) * 9) * (1 - pow(u, 6)) - 2 * pow(u, 6); };
    return bitir([dag({ R: 139.5, nu: 78, nv: 18, us: .92, duz: .5, f, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .05, z * .05, 4), s = yum(33, 47, y + (n - .5) * 34 + (ny - .75) * 34); kar2(k, 0x6d6660, 0xa39a86, n * 1.5 - .3); if (y < 22) k.lerp(K1.set(0xa79f72), .5 * (1 - y / 22)); k.lerp(K1.set(ny > .55 ? 0xffffff : 0xcddcf0), s); } })], { kir: 0, ton: .02 });
  }, isik: [] };

  /* ---------- 5 Amasya: Yalıboyu Evleri ---------- */
  S.amasya = { r: 39.6, h: 38, yer: 'orta', kur() {
    const l = [], N = G(5), R = rastgele(5), pen = [SICAK, 0x4a4038];
    l.push(T([kutle({ nu: 36, nv: 8, nc: 2, rx: 32, rz: 10, bicim: .8, odak: .3, duz: .75, ust: (x, z) => 31 + 5 * cos(x * .09 - .5) + (N.fbm(x * .12, z * .12 + 4, 3) - .5) * 7, yar: (a, t) => 1.04 - .16 * t + (N.sirt(cos(a) * 3 + 5, sin(a) * 2 + t * 1.6, 3) - .55) * .34, renk: katman([0x8d8172, 0xa89a86, 0x7d7265, 0xb6a893], 4.2, 5, 4) })], 0, 0, -14));
    // kaya mezarları: oyulmuş nişler, alttan aydınlık
    for (const [x, y, s] of [[-15, 17, 1], [-6.5, 18.5, 1.15], [12, 17, 1.25]]) l.push(T([pano(6.4, 8, 0xc9b28c, 0, 0, 0, 0, .5), pano(4.6, 6.6, 0x4a3b30, 0, 0, .1, 0, .5), blok(3.5, 5, 1.4, [parlak(0xf0c078, 1.35), 0xc79f68], 0, 0, .3, 0, 1, true), pano(1.1, 1.7, 0x2b211c, 0, 2, 1.06), blok(4.8, .5, 1.6, 0xd8bd90, 0, -.4, .5, 0, 1, true)], x, y, -3.2, 0, s));
    // eski sur duvarı ve üstündeki evler
    l.push(blok(74, 7, 5, [0x7c6e5c, 0xb8a588], 0, -2, 7), tasIzi(R, 80, 72, 4.8, [0x9a8a70, 0xc4b294, 0x87785f], 0, .1, 9.55, 0, 1.7, .7), blok(74.6, .4, 5.6, 0xc9b796, 0, 5, 7, 0, 1, true));
    const G5 = [[-31.4, 8, 2], [-22.4, 8.2, 2], [-13.6, 7.6, 1], [-4.6, 9, 2], [5.2, 8.8, 2], [14.6, 8, 1], [23.6, 8.4, 2], [32, 7, 2]];
    G5.forEach(([x, w, kat], i) => l.push(T(konak(w, 6.2, { kat, zemin: 0, cik: .8, n: 4, kh: 3.1, cam: i % 4 === 2 ? pen[1] : SICAK, duvar: [0xf6efdf, 0xefe3cc, 0xf8f3e6, 0xe9dcc4][i % 4], cati: [0xa24a34, 0xb15a3e, 0x98452f][i % 3], baca: 0 }), x, 5.4, 6 + (i % 2) * .5)));
    for (let i = 0; i < 8; i++) for (const e of [-1, 1]) l.push(cubuk([G5[i][0] + e * 3, 2.8, 9.6], [G5[i][0] + e * 3, 5.3, 10.5], .16, 0x5f4029));
    return bitir(l, { kir: .12 });
  }, isik: [...[-32, -22.6, -4.6, 5.2, 14.6, 23.6, 32.6].flatMap(x => [[x - 1, 8, 10.8, 0xffb860], [x + 2, 8, 10.8, 0xffb860]]), [-15, 19, -1, 0xffc070], [-6.5, 20, -1, 0xffc070], [12, 19, -1, 0xffc070]] };

  /* ---------- 6 Ankara: Ankara Kalesi ---------- */
  S.ankara = { r: 104, h: 79, yer: 'ufuk', kur() {
    const l = [], N = G(6), R = rastgele(6), f0 = (x, z) => { const d = hypot(x / 98, z / 92); return 40 * pow(kis(1 - d * d), 1.05) * (1 + (N.fbm(x * .035, z * .035, 4) - .5) * .5); };
    l.push(dag({ R: 104, nu: 44, nv: 11, us: .85, duz: .55, f: (x, z, u) => f0(x, z) * (1 - u * u * u) - 2 * u, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .06, z * .06, 3); kar2(k, 0x6b6650, 0xa08f6c, n * 1.4 - .2); if (ny < .7) k.set(0x7d6c5c); } }));
    const p = []; for (let i = 0; i <= 13; i++) { const a = -.15 + i / 13 * (PI + .3); p.push([cos(a) * 52, sin(a) * 38 - 6]); } const yy = (x, z) => f0(x, z) - 1;
    l.push(sur(p, 9, 2.4, [0x8f6f58, 0xd9a983], yy, { m: 3.6, mw: 1.8, mh: 1.5, kok: 5 }));
    p.forEach((q, i) => l.push(boru(4.2, 3.9, 17, [0x8f6f58, 0xe0b48c], q[0], yy(...q) - 3, q[1], 5, { duz: true, ry: atan2(q[0], q[1] + 6) }), i % 2 ? [] : pano(1, 2, SICAK, q[0] + q[0] * .075, yy(...q) + 8, q[1] + 4.2, atan2(q[0], q[1] + 6))));
    l.push(burc(9, 21, [0x94745c, 0xe4b991], -7, f0(-7, -4) - 3, -4, { n: 8, m: 12 }), blok(26, 12, 12, [0x94745c, 0xd7aa84], 12, f0(12, -6) - 3, -6), mazgal([-1, 0], [25, 0], f0(12, -6) + 9, 0xd7aa84, 3, 1.6, 1.5, 1), bayrak(-7, f0(-7, -4) + 18, -4, 18, 11));
    for (let i = 0; i < 46; i++) { const a = PI * (-.05 + 1.1 * R()), r = 60 + R() * 38, x = cos(a) * r, z = sin(a) * r * .93, h = 3.5 + R() * 2.5, y = f0(x, z), ry = PI / 2 - a + (R() - .5) * .6, s = 5 + R() * 3; l.push(T([blok(s, h + 4, 5, [0xb8a58c, [0xefe2cb, 0xe6c9a6, 0xdcb9a0, 0xf3ecdc][i % 4]], 0, -4, 0), cati(s + 1, 6, 2.3, s * .4, 0xa84e38, 0, h, 0, 0, { sacak: 0 }), pencere(2, s * .5, 1.1, 1.6, i % 3 ? SICAK : 0x3b3540, 0, h * .4, 2.55)], x, y, z, ry)); }
    return bitir(l, { kir: .1 });
  }, isik: [[-7, 78, -4, 0xff5040], ...[0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 6 * PI; return [cos(a) * 58, 24, sin(a) * 45 - 4, 0xffa850]; }), ...[0, 1, 2, 3, 4, 5].map(i => { const a = .3 + i * .5; return [cos(a) * 82, 14, sin(a) * 78, 0xffc878]; })] };

  /* ---------- Akarsu perdesi ---------- */
  const selale = (w0, w1, yol, tohum = 1, nu = 8, isi = 1) => { const N = G(tohum), n = yol.length - 1; return yuzey(nu, n * 2, (u, v) => { const q = v * n, i = min(n - 1, floor(q)), t = q - i, p = [0, 1, 2].map(e => lerp(yol[i][e], yol[i + 1][e], t)), w = lerp(w0, w1, v), e = 1 - u * 2; return [p[0] + e * w / 2 * (1 + N.perlin(v * 3, u + 2) * .16), p[1], p[2] + (1 - e * e) * .7 + N.perlin(u * 7, v * 2.2) * .5]; }, (k, x, y, z) => kar2(k, 0x8fc8e0, 0xffffff, N.fbm(x * 1.6, y * .16, 3) * 2 - .45).multiplyScalar(isi), .2); };
  /* ---------- 7 Antalya: Düden Şelalesi ---------- */
  S.antalya = { r: 40, h: 36, yer: 'orta', kur() {
    const l = [], N = G(7), R = rastgele(7), ust = (x, z) => 25 + (N.fbm(x * .09, z * .09, 3) - .5) * 2.4;
    l.push(T([kutle({ nu: 54, nv: 11, nc: 2, rx: 30, rz: 14.5, bicim: .7, odak: .45, duz: .7, ust, yar: (a, t) => { const x = cos(a) * 3.2; return 1.02 + (N.fbm(x * 2.2 + 4, t * 2.6 + sin(a), 4) - .5) * .3 + (N.sirt(x * 1.7, t * .5 + sin(a) * 2, 3) - .55) * .16 - .1 * yum(.35, 0, t) + .05 * yum(.8, 1, t) - .11 * exp(-((cos(a) * 1.0 + .02) ** 2) * 60); },
      renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .16, y * .3 + z * .1, 4); if (ny > .6 && y > 20) kar2(k, 0x567a35, 0x8fae52, n * 1.4 - .2); else { kar2(k, 0xa08260, 0xf0d6a8, n * 1.9 - .42 + ny * .2); if (y < 3) k.lerp(K1.set(0x4b5a4c), .55); else if (N.fbm(x * .1, y * .05 + 9, 3) > .58) k.lerp(K1.set(0x4e6b3a), .55); } } })], 0, 0, -11));
    const g = 7.2; l.push(selale(9, 11, [[-1, 25.6, g - 3], [-1, 24.6, g - .6], [-1, 17, g + .9], [-1, 8, g + 1.8], [-1, .5, g + 2.4]], 7, 10, 1.7), selale(4, 5.2, [[8, 25.4, g - 3], [8, 24.2, g], [8, 14, g + 1], [8, .5, g + 1.8]], 8, 6, 1.7), selale(2.4, 3.2, [[-10, 25.2, g - 3], [-10, 23.8, g], [-10, 12, g + .9], [-10, .5, g + 1.5]], 9, 5, 1.7));
    for (let i = 0; i < 26; i++) { const x = -13 + R() * 26; l.push(kopuk(1 + R() * 1.5, x, .4 + R() * .6, g + 2 + R() * 3.4, i)); }
    l.push(yuzey(24, 3, (u, v) => { const a = -PI + u * PI; return [cos(a) * lerp(16, 34, v), lerp(.35, -2, v * v * v), 5 - sin(a) * lerp(5, 21, v)]; }, (k, x, y, z) => kar2(k, 0x1e8fa6, 0xb8eef0, kis(1 - (hypot(x, (z - 9) * 1.3) - 9) / 14) * .8 + N.fbm(x * .3, z * .3, 3) * .3), .2));
    l.push(kaya(4, [0x7d644c, 0xc9a87c], -27, 0, 9, 1, .8, .8, 3), kaya(3, [0x7d644c, 0xc9a87c], 25, 0, 10, 1.2, .8, .9, 5));
    for (const [t, x, z, h] of [['palmiye', -19, 0, 9], ['palmiye', -24, -4, 8], ['palmiye', 15, 0, 9.5], ['palmiye', 20, -4, 8], ['cam', 24, -9, 9], ['cam', -26, -10, 9], ['cam', 3, -17, 10], ['yaprak', -9, -13, 8], ['yaprak', 12, -14, 8]]) l.push(agac(t, x, ust(x, z + 11), z, h, x));
    for (let i = -5; i <= 5; i++) if (abs(i) > 1) l.push(boru(.08, .08, 1.2, 0x5a4632, i * 5.4, ust(i * 5.4, 0), 2.4, 4)); for (const s of [-1, 1]) l.push(cubuk([s * 10.8, 26, 2.4], [s * 27, 26, 2.4], .07, 0x5a4632));
    return bitir(l, { kir: 0 });
  }, isik: [[-1, 21, 11, 0x9fe8ff], [-1, 13, 11.5, 0x9fe8ff], [-1, 5, 12, 0x80d8ff], [8, 18, 10, 0xb0ecff], [8, 7, 10.5, 0x80d8ff], [-10, 15, 10, 0xb0ecff], [-20, 27.5, 3, IS], [18, 27.5, 3, IS]] };

  /* ---------- 8 Artvin: Deriner Barajı ---------- */
  S.artvin = { r: 137, h: 132, yer: 'ufuk', kur() {
    const l = [], N = G(8), H = 100, W = y => 13 + 62 * pow(kis(y / H, 0, 1.6), .92);
    const Z = (e, t) => -30 * (1 - e * e) - 4 + 9 * sin(PI * t * .9);
    l.push(yuzey(36, 13, (u, v) => { const e = u * 2 - 1, y = v * H; return [e * (W(y) + 5), y, Z(e, v)]; }, (k, x, y, z) => { const e = x / (W(y) + 5), b = (floor((e + 1) * 15) & 1) * .05 + (floor(y / 7) & 1) * .035; k.set(0xc9c8c0).multiplyScalar(.86 + b + N.fbm(x * .05, y * .03, 3) * .22); if (N.fbm(x * .2, y * .015 + 5, 3) > .57) k.multiplyScalar(.9); }, .25));
    // tepe yolu, korkuluk ve taşma kapakları
    const kret = (a, b, z0, z1, r) => yuzey(28, 1, (u, v) => { const e = u * 2 - 1; return [e * 82, lerp(a, b, v), Z(e, 1) + lerp(z0, z1, v)]; }, r, 0);
    l.push(kret(99, 103, 1.6, 1.8, 0xe0ded6), kret(103, 103, 1.8, -6, 0x8b8c8e), kret(96, 99, 0, 1.6, 0x8f8d86));
    for (let i = -3; i <= 3; i++) { const e = i * .075, z = Z(e, .52); if (i % 2) l.push(blok(6, 7.5, 5, [0x9c9a92, 0xd4d2ca], e * 75, 49, z + 1, 0, 1, true), pano(4, 5, 0x26282c, e * 75, 50.4, z + 3.6)); }
    for (const e of [-.3, .3]) l.push(blok(5, 8, 5, [0x9c9a92, 0xd4d2ca], e * 40, 14, Z(e, .15) + 1.5, 0, 1, true), pano(3.4, 5, 0x26282c, e * 40, 15.6, Z(e, .15) + 4.1));
    // kanyon yamaçları
    for (const s of [-1, 1]) l.push(yuzey(16, 20, (u, v) => { const w = s > 0 ? v : 1 - v, z = lerp(72, -70, w), q = min(1, u / .62), d = max(0, (u - .62) / .38), n = N.sirt(q * 2.2 + s * 7, w * 4.4, 4), m = N.fbm(q * 5 + s, w * 9, 3) - .5, uc = 1 - .55 * pow(abs(w * 2 - 1), 2.4), yb = q * 124 * uc, ac = yum(-10, 60, z) * 22;
      let x = W(yb * .86) + ac * (1 - q * .4) + (q < .02 ? -3 : (n - .5) * 24 * min(1, abs(z + 18) / 26 + .25) + m * 7), y = yb - 2 + q * (n - .5) * 22; const dis = sqrt(max(0, 137 * 137 - z * z)); if (d) { x = lerp(x, dis, d); y = lerp(y, -2, pow(d, 1.3)) + (d < 1 ? m * 10 : 0); } x = min(x, dis); return [s * x, y, z]; },
      (k, x, y, z, nx, ny) => { const n = N.fbm(x * .04, y * .05 + z * .04, 4); kar2(k, 0x6b5b4a, 0xb39b7a, n * 1.7 - .35); if (ny > .42 && n > .42) k.lerp(K1.set(0x5f7d45), .75); }, .75));
    l.push(yuzey(4, 8, (u, v) => [(u * 2 - 1) * lerp(34, 15, v), 1.2, lerp(70, -22, v)], (k, x, y, z) => kar2(k, 0x2f8f8a, 0x7fc8bc, N.fbm(x * .1, z * .08, 3)), 0));
    l.push(blok(15, 9, 10, [0xa8a49a, 0xe2ddd0], -8, 0, -3), blok(16, 1, 11, 0x5c7d92, -8, 9, -3), pencere(5, 2.7, 1.7, 3, 0x3c5566, -8, 3.4, 2.05));
    return bitir(l, { kir: 0, ton: .025 });
  }, isik: [] };

  /* ---------- 9 Aydın: Afrodisias Tetrapylonu ---------- */
  S.aydin = { r: 10.9, h: 13, yer: 'yakin', kur() {
    const l = [], R = rastgele(9), M = 0xe9e4d8, MA = 0xf7f3ea, MK = 0xb9b2a2, mor = 0x9fa3ac;
    l.push(blok(16.5, 2.5, 13, [0xa39c8c, 0xd9d3c4], 0, -2, 0), blok(15.4, .4, 12, 0xe0dacb, 0, .5, 0), blok(14.6, .4, 11.2, MA, 0, .9, 0));
    const X = [-5.6, -2, 2, 5.6], Zz = [4.4, 1.5, -1.5, -4.4], y = 1.3, h = 7.2;
    Zz.forEach((z, j) => X.forEach((x, i) => { if (j === 2 && i === 2) { l.push(blok(1.3, .5, 1.3, M, x, y, z), boru(.5, .46, 2.6, MK, x, y + .5, z, 9)); return; } // yivli gövde: ön sırada burmalı
      l.push(blok(1.4, .45, 1.4, M, x, y, z), boru(.62, .54, .3, MA, x, y + .45, z, 10, { kap: false }));
      const yiv = 20, g = new THREE.CylinderGeometry(.42, .5, h - 2.1, yiv, j ? 1 : 5, true), p = g.attributes.position; for (let q = 0; q < p.count; q++) { const a = atan2(p.getX(q), p.getZ(q)) + (j ? 0 : (p.getY(q)) * .42); const s = q % (yiv + 1) % 2 ? .86 : 1.08, r = hypot(p.getX(q), p.getZ(q)) * s; p.setXYZ(q, sin(a) * r, p.getY(q), cos(a) * r); }
      l.push(B(duzle(g), j === 0 ? 0xf1ede2 : [M, mor, M][j - 1], x, y + .75 + (h - 2.1) / 2, z), boru(.46, .78, .85, [MK, MA], x, y + h - 1.35, z, 8, { duz: true, kap: false }), blok(1.5, .32, 1.5, MA, x, y + h - .5, z, 0, 1, true)); }));
    const u = y + h - .18, sac = (x, z, w, d) => [blok(w, .75, d, [MK, M], x, u, z, 0, 1, true), blok(w + .3, .3, d + .3, MA, x, u + .75, z, 0, 1, true), blok(w + .8, .28, d + .8, MA, x, u + 1.05, z, 0, 1, true)];
    // ön cephe: kesik alınlık ve ortada yarım daire kemerli alınlık
    for (const s of [-1, 1]) l.push(sac(s * 3.9, 4.4, 4.9, 1.2), sac(s * 3.9, -4.4, 4.9, 1.2), sac(s * 5.6, 0, 1.2, 9.4), levha([[0, 0], [2.95, 0], [0, 2.1]].map(q => [q[0] * s, q[1]]), 1.1, [MK, MA], s * 2.7 - s * .4, u + 1.33, 4.4), cubuk([s * 5.9, u + 1.35, 4.4], [s * 2.2, u + 3.75, 4.4], .3, MA));
    l.push(halka(0, u + .8, 3.2, 1.8, .5, .75, [M, MA], 5.02, 10), halka(0, u + .8, 3.2, 1.8, .5, .75, M, -3.8, 10)); const kv = kemer(0, u + .8, 3.2, 1.8, .5, 10).slice(1, -1), kd = kemer(0, u + .3, 4.7, 3.1, .5, 10).slice(1, -1); l.push(levha([...kv, ...kd.reverse()], 1.1, [M, MA], 0, 0, 4.4), levha([[-1.6, 0], [1.6, 0], [0, 1.5]], 1, [MK, MA], 0, u + 1.33 + 1.3, 4.4));
    l.push(levha([[-7, 0], [7, 0], [0, 2.9]], .9, [MK, M], 0, u + 1.33, -4.4), cubuk([-7.2, u + 1.3, -4.4], [0, u + 4.35, -4.4], .28, MA), cubuk([7.2, u + 1.3, -4.4], [0, u + 4.35, -4.4], .28, MA));
    for (const [x, z, r] of [[-8, 6.4, .6], [7.6, 6.6, .75], [8.2, 3.5, .5]]) l.push(blok(r * 2, r * 1.3, r * 1.4, [MK, M], x, -.1, z, R() * 3), boru(r * .6, r * .6, .8, M, x + .3, r * 1.3 - .1, z, 9));
    return bitir(l, { kir: .15, ton: .06 });
  }, isik: [] };

  /* ---------- 10 Balıkesir: Cunda Yel Değirmeni ---------- */
  function yelDegirmeni(o = {}) {
    const l = [], R = rastgele(o.tohum || 10), r0 = 3.5, r1 = 2.85, h = 8.2, a = 0xb9a88c, b = 0xf0e6d0;
    l.push(boru(r0 * 1.12, r0 * 1.06, 2.9, [0x9d8c72, 0xc9b899], 0, -2, 0, 20), boru(r0, r1, h, [0xd6c8ab, b], 0, .8, 0, 20), tasIziYuvar(R, 90, r0, r1, h, [0xc7b594, 0xe4d7ba, 0xb8a683, 0xd8c39c], 0, .8, 0, .85, .4), boru(r1 * 1.08, r1 * 1.08, .35, a, 0, h + .8, 0, 20));
    l.push(koni(r1 * 1.22, 3.3, (k, x, y) => kar2(k, 0x5a4636, 0x8a6c50, (y * 1.4 % 1) * .5 + .3), 0, h + 1.1, 0, 20, { kat: 5 }), kure(.24, 0x8a6c50, 0, h + 4.5, 0));
    l.push(pano(1.5, 2.7, 0xcfc0a0, 0, .7, r0 + .12, 0, .5), pano(1.1, 2.3, 0x2f6f9c, 0, .7, r0 + .2, 0, .5), pano(.05, 2.1, 0x1f4a6c, 0, .7, r0 + .26), blok(2.2, .35, 1.4, 0xc9b899, 0, .0, r0 + .5), blok(2.8, .35, 2.2, 0xb9a88c, 0, -.3, r0 + .7));
    for (const [q, y] of [[0, 5.2], [.95, 3.6], [-.95, 5.6]]) { const R1 = lerp(r0, r1, (y - .8) / h) + .1; l.push(pano(.95, 1.25, 0xcfc0a0, sin(q) * R1, y - .1, cos(q) * R1, q), pano(.65, .95, 0x2f6f9c, sin(q) * (R1 + .07), y + .03, cos(q) * (R1 + .07), q)); }
    // çark: göbek, sekiz kol, dış gergi halkası ve üçgen yelkenler
    const zc = r1 + 1.5, yc = h + 1.5, W = 5.4, c = []; c.push(B(new THREE.CylinderGeometry(.2, .26, 3.2, 8).rotateX(PI / 2), 0x5f4a38, 0, 0, -.7), kure(.42, 0x5f4a38, 0, 0, .5, 1, 1, 1, 8, 6));
    for (let i = 0; i < 10; i++) { const q = i / 10 * TUR, e = q + TUR / 10, s = [cos(q) * W, sin(q) * W, 0], g = [cos(e) * W, sin(e) * W, 0]; c.push(cubuk([0, 0, 0], s, .075, 0x6e543e), cubuk(s, g, .03, 0xcbb894, 3)); const m = [cos(e) * W * .3, sin(e) * W * .3, .3], ic = [cos(q) * W * .2, sin(q) * W * .2, .05], u = [ic, m, s]; for (const t of [u, [u[0], u[2], u[1]]]) c.push(B(ucgenler(t.flat()), i % 2 ? 0xfffaf0 : 0xf3e8d2)); }
    l.push(T(c, 0, yc, zc, 0, 1, .16)); return l;
  }
  S.balikesir = { r: 13, h: 15.2, yer: 'yakin', kur() {
    const l = [yelDegirmeni()], R = rastgele(11);
    for (const s of [-1, 1]) l.push(blok(7, 3, .8, [0x9d8c72, 0xd2c2a2], s * 7.6, -2, 4.6, -s * .25), tasIzi(R, 14, 6.6, .95, [0xb5a382, 0xe0d2b2], s * 7.6 + s * .1, .02, 5.02, -s * .25, .8, .32));
    l.push(agac('zeytin', -8.6, 0, 1, 5, 1), agac('zeytin', 8.4, 0, -1.5, 4.4, 3), T([boru(.32, .42, .7, 0xb5623e, 0, 0, 0, 8), kaya(.6, [0x7a2c58, 0xe0509a], 0, 1.1, 0, 1, .9, 1, 2)], 2.7, 0, 4.9), T([boru(.32, .42, .7, 0xb5623e, 0, 0, 0, 8), kaya(.6, [0x7a2c58, 0xe0509a], 0, 1.1, 0, 1, .9, 1, 4)], -2.7, 0, 4.9));
    return bitir(l, { ton: .03 });
  }, isik: [[0, 3.4, 4.4, IS]] };

  /* ---------- 11 Bilecik: Mermer Ocağı ---------- */
  S.bilecik = { r: 37, h: 34, yer: 'orta', kur() {
    const l = [], N = G(11), R = rastgele(12), A = 0xcbbfa6, C = 0xf4ecda, D = 0xe6dcc4;
    l.push(T([kutle({ nu: 40, nv: 5, nc: 3, rx: 32, rz: 13, bicim: .85, duz: .7, ust: (x, z) => 25 + 5 * cos(x * .1 + 1) + (N.fbm(x * .1, z * .1, 3) - .5) * 9, yar: (a, t) => 1.05 - .28 * t + (N.sirt(cos(a) * 3, sin(a) * 3 + t, 3) - .55) * .2, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .12, z * .12 + y * .08, 3); if (ny > .55) kar2(k, 0x6f7a44, 0xa39a62, n * 1.4 - .2); else kar2(k, 0x9f8f70, 0xd8c9a8, n * 1.5 - .2); } })], 0, 0, -16));
    // basamaklar: testere izli dev bloklar
    for (let j = 0; j < 5; j++) { let x = -30 + j * 3.4; const z = 9 - j * 5, son = 30 - j * 2.6; while (x < son) { const w = min(son - x + .1, 4 + R() * 5), h = 5, ic = R() < .16 && j ? 2.6 : 0, zz = z - ic; if (w > 1.5) { l.push(blok(w - .1, h, 9, (k, X, Y, Z, nx, ny) => kar2(k, A, C, ny > .5 ? 1 : .3 + ((Y - j * 5) / 5) * .35 + ((X * 7.3) % 1) * .1), x + w / 2, j * 5 - (j ? 0 : 0), zz - 4.5));
      for (let q = 1; q < 4; q++) l.push(pano(.09, 5, [0xb3a68a, 0xd2c6ac][q % 2], x + w * q / 4, j * 5, zz + .06)); if (R() < .6) l.push(pano(w - .2, .08, 0xad9f82, x + w / 2, j * 5 + 2.5, zz + .07)); if (R() < .35) l.push(pano(w * .6, 1.4, 0xd9b98c, x + w / 2, j * 5 + 1 + R() * 2, zz + .05)); } x += w; } }
    l.push(blok(64, 2.3, 16, [A, D], 0, -2, 12));
    // stok blokları
    for (const [x, y, z, w, r] of [[-22, .3, 15.5, 4, .1], [-17.4, .3, 16, 3.8, -.05], [-20, 2.7, 15.7, 4, .2], [21, .3, 15, 4.2, -.2], [25.8, .3, 14, 3.6, .1], [22.6, 2.7, 14.6, 3.8, 0]]) l.push(blok(w, 2.4, 2.8, [0xd9cfb6, 0xfdf8ec], x, y, z, r), T([pano(.8, .7, 0xc8372c, 0, .8, 1.46)], x, y, z, r));
    // direkli vinç (derik)
    l.push(boru(.42, .3, 27, 0xd99a1e, 9, .3, 9, 6), cubuk([9, 2, 9], [-9, 22, 13], .3, 0xe8a92a, 4), cubuk([9, 27, 9], [-9, 22, 13], .06, 0x333333, 3), cubuk([9, 27, 9], [30, 14, -4], .06, 0x333333, 3), cubuk([9, 27, 9], [6, 22, -14], .06, 0x333333, 3), cubuk([9, 27, 9], [30, .3, 14], .06, 0x333333, 3), cubuk([-9, 22, 13], [-9, 10.6, 13], .06, 0x333333, 3), blok(4, 2.4, 2.8, [0xd9cfb6, 0xfdf8ec], -9, 7, 13, .3, 1, true), cubuk([-9, 10.6, 13], [-10.8, 9.4, 13.6], .06, 0x333333, 3), cubuk([-9, 10.6, 13], [-7.2, 9.4, 12.4], .06, 0x333333, 3), blok(2.6, 2.4, 2.6, 0xd99a1e, 9, .3, 9));
    for (let i = 0; i < 8; i++) l.push(cubuk([lerp(9, -9, i / 8) - .2, lerp(2, 22, i / 8) - .5, lerp(9, 13, i / 8)], [lerp(9, -9, (i + 1) / 8), lerp(2, 22, (i + 1) / 8) + .5, lerp(9, 13, (i + 1) / 8)], .1, 0xb97c14, 3));
    // lastikli yükleyici
    const Y = 0xf0b020, t = []; for (const x of [-1.6, 1.7]) for (const z of [-1.2, 1.2]) t.push(B(new THREE.CylinderGeometry(.85, .85, .7, 12).rotateX(PI / 2), 0x202024, x, .85, z), B(new THREE.CylinderGeometry(.4, .4, .74, 8).rotateX(PI / 2), Y, x, .85, z));
    t.push(blok(3, 1.3, 1.8, Y, -1.2, 1, 0, 0, [.92, .9], true), blok(1.5, .9, 1.6, Y, 1.5, .9, 0, 0, 1, true), blok(1.3, 1.5, 1.5, 0x3a4a55, -.2, 2.2, 0, 0, .9), blok(1.5, .15, 1.7, Y, -.2, 3.7, 0, 0, 1, true), cubuk([1, 1.9, .7], [3.4, 1.3, .7], .16, Y), cubuk([1, 1.9, -.7], [3.4, 1.3, -.7], .16, Y), blok(1.1, 1.2, 2.8, 0x8c8c90, 3.8, .35, 0, 0, [1.4, 1], true)); l.push(T(t, 0, .3, 16.4, .35, 1.25));
    return bitir(l, { kir: .1, ton: .035 });
  }, isik: [] };

  /* ---------- 12 Bingöl: Yüzen Ada ---------- */
  S.bingol = { r: 33.6, h: 10.5, yer: 'orta', kur() {
    const l = [], N = G(12), R = rastgele(13), kiy = a => 1 + (N.fbm(cos(a) * 1.4 + 3, sin(a) * 1.4, 3) - .5) * .5;
    // göl çanağı ve su
    l.push(yuzey(48, 5, (u, v) => { const a = u * TUR, r = lerp(20.5, 27.5, v) * kiy(a); return [r * cos(a), [.35, .95, 1.15, .75, -.6, -2][round(v * 5)] + (v > 0 && v < .9 ? (N.fbm(cos(a) * 6, sin(a) * 6 + v * 3, 3) - .5) * .5 : 0), r * sin(a)]; }, (k, x, y, z) => kar2(k, 0x6b7f3c, 0xa8b85c, N.fbm(x * .2, z * .2, 3) * 1.7 - .35), .5));
    l.push(yuzey(40, 5, (u, v) => { const a = u * TUR, r = v * 21.2 * kiy(a); return [r * cos(a), .45, r * sin(a)]; }, (k, x, y, z) => { const d = hypot(x, z) / 21; kar2(k, 0x1a5f7a, 0x55b0ac, d * d * .9 + (N.fbm(x * .12, z * .3, 3) - .5) * .5); }, 0));
    const ada = (x, z, r, t, agaclar) => { const q = a => r * (1 + (N.fbm(cos(a) * 1.2 + t * 5, sin(a) * 1.2, 3) - .5) * .6), y = (px, pz) => 1.15 + (N.fbm(px * .3 + t, pz * .3, 3) - .5) * .7, g = [];
      g.push(yuzey(26, 5, (u, v) => { const a = -u * TUR, Q = q(a); if (v < .5) { const w = v * 5 / 2; return [cos(a) * Q * (1 + .05 * sin(w * PI)), lerp(.3, y(cos(a) * Q, sin(a) * Q), min(1, w)), sin(a) * Q * (1 + .05 * sin(w * PI))]; } const e = 1 - (v * 5 - 2) / 3, c = v < .41 ? 1 : e; return [cos(a) * Q * c, y(cos(a) * Q * c, sin(a) * Q * c) + (1 - c) * .5, sin(a) * Q * c]; }, (k, X, Y, Z, nx, ny) => ny > .55 ? kar2(k, 0x5e8f35, 0xa5c455, N.fbm(X * .7 + 3, Z * .7, 3) * 1.6 - .3) : kar2(k, 0x4a3722, 0x7d6238, Y), .5));
      for (let i = 0; i < r * 9; i++) { const a = R() * TUR, e = q(a) * (.88 + R() * .1), h = .7 + R() * 1.1; g.push(koni(.13, h, [0x5f8038, 0xc6cf6c], cos(a) * e, 1, sin(a) * e, 3, { ry: a })); }
      for (const [ax, az, h, tip] of agaclar) g.push(agac(tip, ax, 1.4, az, h, ax + az)); return T(g, x, 0, z); };
    l.push(ada(-3, 1, 7.4, 1, [[-2.6, -1, 7.4, 'yaprak'], [2, -2, 9, 'yaprak'], [1, 2.4, 5.6, 'yaprak'], [-4.2, 2.4, 4.6, 'yaprak']]), ada(10.5, 5, 3.8, 2, [[0, -.4, 6, 'yaprak'], [1.5, 1, 3.4, 'yaprak']]), ada(7, -9.5, 4, 3, [[-.6, 0, 6.6, 'yaprak'], [1.4, .6, 4.4, 'yaprak']]));
    for (let i = 0; i < 60; i++) { const a = R() * TUR, r = 20.5 * kiy(a) + R() * 1.4; l.push(koni(.12, 1.6 + R() * 1.4, [0x6b7f3c, 0xd2c878], r * cos(a), .4, r * sin(a), 3, { ry: R() * 6 })); }
    for (let i = 0; i < 9; i++) { const a = R() * TUR, r = 13 + R() * 4; l.push(B(new THREE.CircleGeometry(.6 + R() * .4, 7, .4, 5.6).rotateX(-PI / 2), 0x6fa544, r * cos(a), .52, r * sin(a), R() * 6)); }
    // seyir iskelesi ve sal
    l.push(blok(2.4, .25, 8, 0x9a7650, 14, 1.2, 17.5, .75, 1, true)); for (const [x, z] of [[11.4, 14.2], [13, 16], [15, 18]]) for (const s of [-1, 1]) l.push(boru(.12, .12, 3, 0x6a4c32, x + s * .85, -.8, z - s * .85, 5));
    return bitir(l, { kir: 0 });
  }, isik: [] };

  /* ---------- 13 Bitlis: Nemrut Krateri ---------- */
  S.bitlis = { r: 140, h: 62, yer: 'ufuk', kur() {
    const N = G(13), l = [], f = (x, z, u, a) => { const on = yum(.25, 1, sin(a)), d = u, n = N.sirt(x * .024 + 5, z * .024, 5), H = lerp(55, 15, on) * (1 + (n - .55) * .38), sir = .64 + .05 * sin(a * 3 + 1);
      let y; if (d < sir) { const q = d / sir; y = lerp(10, H, pow(yum(.5, 1, q), 1.25)) + (n - .5) * 4 * yum(.45, .7, q); if (q > .52) y += 2; } else y = H * pow(1 - (d - sir) / (1 - sir), 1.35) + (n - .5) * 8 * (1 - d); return y * (1 - pow(u, 9)) - 2 * pow(u, 9); };
    l.push(dag({ R: 139.5, nu: 72, nv: 18, us: .95, duz: .5, f, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .05, z * .05, 4), s = yum(-.2, .5, (n - .5) * 2.2 + (ny - .68) * 2.4 + (y - 14) * .014); kar2(k, 0x675a52, 0x9c8a76, n * 1.6 - .3); k.lerp(K1.set(ny > .6 ? 0xfbfdff : 0xd2e0f2), s * .96); } }));
    // hilal biçimli büyük göl ve küçük sıcak göl
    const gol = (cx, cz, r1, r2, a, b) => yuzey(22, 3, (u, v) => { const q = u * TUR, e = 1 + (N.fbm(cos(q) + 2, sin(q) + cx, 3) - .5) * .5; return [cx + cos(q) * r1 * e * v, 12.6, cz + sin(q) * r2 * e * v]; }, (k, x, y, z) => kar2(k, a, b, hypot((x - cx) / r1, (z - cz) / r2) * .9 + (N.fbm(x * .1, z * .2, 3) - .5) * .4), 0);
    l.push(gol(-14, 0, 35, 34, 0x155a94, 0x4fb0d0), gol(38, 14, 11, 9, 0x2f9c8c, 0x7fd8c0)); return bitir(l, { kir: 0, ton: .02 });
  }, isik: [] };

  /* ---------- 14 Bolu: Gölcük Göl Evi ---------- */
  S.bolu = { r: 22.5, h: 18, yer: 'orta', kur() {
    const l = [], R = rastgele(14), W = 0xf4eee0, A = 0x6b4428, AK = 0x4e3220, C = 0x7d3b2a, cam = parlak(0xffd890, 1.25);
    // taş set, iskele ve su kıyısı
    l.push(blok(23, 3.2, 17, [0x7f776a, 0xb5ab9a], 0, -2, -1), tasIzi(R, 26, 22.4, 1.2, [0x958b7b, 0xc6bca9, 0x857b6d], 0, 0, 7.56, 0, 1.1, .5), blok(20, .3, 5, 0x9a7048, 0, 1.3, 9, 0, 1, true));
    for (let i = -4; i <= 4; i++) l.push(boru(.16, .16, 3.4, AK, i * 2.3, -2, 11, 5), boru(.09, .09, 1.1, A, i * 2.3, 1.6, 11.3, 4)); l.push(cubuk([-9.6, 2.7, 11.3], [9.6, 2.7, 11.3], .09, A), cubuk([-9.6, 2.2, 11.3], [9.6, 2.2, 11.3], .05, A));
    for (let i = -9; i <= 9; i++) l.push(pano(.05, 5, 0x6e4c2e, i, 1.62, 11.5, 0, 0, -PI / 2));
    const y = 1.2; l.push(blok(16, 3.4, 11, [0xd6cbb6, W], 0, y, -2), blok(16.8, .35, 11.8, A, 0, y + 3.4, -2, 0, 1, true), blok(16.4, 3.1, 11.4, W, 0, y + 3.7, -2));
    const yatay = (w, yy, z, ry = 0, x = 0) => pano(w, .2, A, x, yy, z, ry); for (const s of [-1, 1]) for (const Y of [y + 3.8, y + 5.1, y + 6.5]) l.push(yatay(11.4, Y, -2, s * PI / 2, s * 8.25)); for (const Y of [y + 3.8, y + 5.1, y + 6.5]) l.push(yatay(16.4, Y, 3.76));
    for (let i = 0; i <= 8; i++) l.push(pano(.22, 3, A, -8.1 + i * 2.025, y + 3.7, 3.75)); for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) l.push(pano(.22, 3, A, s * 8.26, y + 3.7, -7.6 + i * 2.24, s * PI / 2));
    // ana çatı (dik beşik) ve ön orta kalkan
    l.push(cati(18.6, 14, 7.2, 18.6, [0x5f2a1e, C], 0, y + 6.95, -2, 0, { sacak: .35, sacakRenk: AK, uc: W })); for (const s of [-1, 1]) { const x = s * 9.36; for (const e of [-1, 1]) l.push(cubuk([x, y + 6.9, -2 + e * 7], [x, y + 14.2, -2], .24, AK)); l.push(pano(8.4, .2, A, x, y + 9.6, -2, s * PI / 2), pano(.2, 6, A, x + s * .02, y + 7, -2, s * PI / 2), ...pencere(2, 2.4, 1, 1.4, cam, x + s * .03, y + 7.6, -2, s * PI / 2, 0, A)); }
    l.push(T([levha([[-4.4, 0], [4.4, 0], [4.4, 3.2], [0, 9.6], [-4.4, 3.2]], 7, W, 0, 0, 0), ...[-1, 1].map(s => B(ucgenler([[0, 10.2, 4], [s * 5.4, 2.2, 4], [s * 5.4, 2.2, -5], [0, 10.2, 4], [s * 5.4, 2.2, -5], [0, 10.2, -5]].reduce((q, v, i, a) => { q.push(...a[s > 0 ? [0, 1, 2, 3, 4, 5][i] : [0, 2, 1, 3, 5, 4][i]]); return q; }, [])), [0x5f2a1e, C])), ...[-1, 1].map(s => cubuk([s * 5.4, 2.2, 4], [0, 10.2, 4], .22, AK)), pano(8.8, .22, A, 0, .1, 3.56), pano(8.8, .22, A, 0, 3.2, 3.56), pano(5, .2, A, 0, 6, 3.56), pano(.22, 9, A, 0, .1, 3.55), ...[-1, 1].map(s => pano(.22, 3.1, A, s * 4.25, .1, 3.55)), ...pencere(4, 2.1, 1.1, 1.8, cam, 0, .9, 3.6, 0, 0, AK), ...pencere(2, 2, 1, 1.6, cam, 0, 3.9, 3.6, 0, 0, AK), pano(.9, 1.1, cam, 0, 6.8, 3.62, 0, .5)], 0, y + 3.7, 1.2));
    // balkon, zemin kat camları, bacalar
    l.push(blok(9.6, .25, 1.8, A, 0, y + 3.4, 5.4, 0, 1, true), cubuk([-4.7, y + 4.6, 6.2], [4.7, y + 4.6, 6.2], .08, AK)); for (let i = -6; i <= 6; i++) l.push(boru(.05, .05, 1, AK, i * .77, y + 3.6, 6.2, 4, { kap: false })); for (const s of [-1, 1]) l.push(boru(.17, .17, 3.4, AK, s * 4.5, y, 6.1, 6));
    l.push(pencere(3, 1.9, 1.2, 2, cam, -5.2, y + .8, 3.56, 0, 0, A), pencere(3, 1.9, 1.2, 2, cam, 5.2, y + .8, 3.56, 0, 0, A), pencere(2, 1.5, 1.2, 2.5, cam, 0, y + .2, 3.56, 0, 0, A), pencere(2, 2.6, 1, 1.5, cam, -6.4, y + 4.6, 3.78, 0, 0, A), pencere(2, 2.6, 1, 1.5, cam, 6.4, y + 4.6, 3.78, 0, 0, A)); for (const s of [-1, 1]) l.push(pencere(4, 2.4, 1.1, 1.8, cam, s * 8.06, y + .9, -2, s * PI / 2, 0, A), pencere(4, 2.4, 1, 1.5, cam, s * 8.28, y + 4.6, -2, s * PI / 2, 0, A));
    l.push(blok(1.3, 4, 1.1, [0x8a7f70, 0xb0a594], -5.4, y + 9.5, -4), blok(1.6, .3, 1.4, 0x6a5f52, -5.4, y + 13.5, -4, 0, 1, true), blok(1.3, 4, 1.1, [0x8a7f70, 0xb0a594], 5.4, y + 9.5, -4), blok(1.6, .3, 1.4, 0x6a5f52, 5.4, y + 13.5, -4, 0, 1, true));
    for (const [x, z, h] of [[-15, -8, 15], [-19, -2, 12], [15.5, -7, 16], [19.5, 0, 12], [-12, -13, 16], [11, -14, 17], [0, -15, 17], [-16.5, 5, 9], [18, 7, 8]]) l.push(agac('cam', x, 0, z, h, x));
    return bitir(l, { kir: .12, ton: .03 });
  }, isik: [[-5, 3.4, 5, IS], [5, 3.4, 5, IS], [0, 7, 6, IS]] };
  return S;
})();
if (typeof module !== 'undefined') module.exports = { SIMGELER1 };
