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
  // Kalınlıksız, iki yüzlü levha: küçük ayrıntılarda üçgen tasarrufu
  const yaprakLevha = (p, renk) => [0, PI].map(q => B(new THREE.ShapeGeometry(new THREE.Shape((q ? p.map(e => [-e[0], e[1]]) : p).map(e => new THREE.Vector2(e[0], e[1])))), renk, 0, 0, 0, q));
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
    if (Array.isArray(renk)) { const q = p.map(e => e[1]), y0 = min(...q), y1 = max(...q), [a, c] = renk; renk = (k, x, y) => kar2(k, a, c, (y - y0) / (y1 - y0 || 1)); }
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
  // Doruğu ortada olmayan sıradağlar için: kareden daireye eşlenmiş ızgara (merkezde ışınsal iz bırakmaz)
  const siradag = ({ R, n = 38, f, renk, duz = .5, yuz = false }) => yuzey(n, n, (u, v) => { const a = u * 2 - 1, c = 1 - v * 2, x = R * a * sqrt(1 - c * c / 2), z = R * c * sqrt(1 - a * a / 2); return [x, max(abs(a), abs(c)) > .999 ? -2 : f(x, z, min(1, hypot(x, z) / R)), z]; }, renk, duz, yuz);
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
  const P2 = (h, g = 1.7) => new THREE.Color(h).multiplyScalar(g);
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
  S.adiyaman = { r: 40, h: 25.2, yer: 'orta', kur() {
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
    for (let i = 0; i < 23; i++) { const a = PI * (.06 + .88 * R()), r = 88 + R() * 18, x = cos(a) * r, z = sin(a) * r, h = 3 + R() * 2; l.push(blok(6, h + 5, 5, [0xe6d9c2, 0xf1e8d6], x, -4, z, R()), cati(6.8, 5.8, 2.2, 3, 0xb0553a, x, 1 + h, z, R(), { sacak: 0 })); }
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
  S.amasya = { r: 40, h: 38.2, yer: 'orta', kur() {
    const l = [], N = G(5), R = rastgele(5), pen = [SICAK, 0x4a4038];
    l.push(T([kutle({ nu: 36, nv: 8, nc: 2, rx: 32, rz: 10, bicim: .8, odak: .3, duz: .75, ust: (x, z) => 31 + 5 * cos(x * .09 - .5) + (N.fbm(x * .12, z * .12 + 4, 3) - .5) * 7, yar: (a, t) => 1.04 - .16 * t + (N.sirt(cos(a) * 3 + 5, sin(a) * 2 + t * 1.6, 3) - .55) * .34, renk: katman([0x8d8172, 0xa89a86, 0x7d7265, 0xb6a893], 4.2, 5, 4), yuz: true })], 0, 0, -14));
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
    l.push(sur(p, 9, 2.4, [P2(0xc08a5c, 1.8), 0xd9a983], yy, { m: 3.6, mw: 1.8, mh: 1.5, kok: 5 }));
    p.forEach((q, i) => l.push(boru(4.2, 3.9, 17, [P2(0xc08a5c, 1.9), 0xe0b48c], q[0], yy(...q) - 3, q[1], 5, { duz: true, ry: atan2(q[0], q[1] + 6) }), i % 2 ? [] : pano(1, 2, SICAK, q[0] + q[0] * .075, yy(...q) + 8, q[1] + 4.2, atan2(q[0], q[1] + 6))));
    l.push(burc(9, 21, [P2(0xc89264, 2), 0xe4b991], -7, f0(-7, -4) - 3, -4, { n: 8, m: 12 }), blok(26, 12, 12, [P2(0xc08a5c, 1.8), 0xd7aa84], 12, f0(12, -6) - 3, -6), mazgal([-1, 0], [25, 0], f0(12, -6) + 9, 0xd7aa84, 3, 1.6, 1.5, 1), bayrak(-7, f0(-7, -4) + 18, -4, 18, 11));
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
    l.push(yuzey(24, 3, (u, v) => { const a = -u * PI; return [cos(a) * lerp(16, 34, v), lerp(.35, -2, v * v * v), 5 - sin(a) * lerp(5, 21, v)]; }, (k, x, y, z) => kar2(k, 0x1e8fa6, 0xb8eef0, kis(1 - (hypot(x, (z - 9) * 1.3) - 9) / 14) * .8 + N.fbm(x * .3, z * .3, 3) * .3), .2));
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
    for (const s of [-1, 1]) l.push(yuzey(16, 20, (u, v) => { const w = s > 0 ? v : 1 - v, z = lerp(72, -70, w), q = min(1, u / .62), d = max(0, (u - .62) / .38), n = N.sirt(q * 2.2 + s * 7, w * 4.4, 4), m = N.fbm(q * 5 + s, w * 9, 3) - .5, uc = pow(max(0, 1 - pow(abs(w * 2 - 1), 3.4)), .7), yb = q * 124 * uc, ac = yum(-10, 60, z) * 22;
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
  S.bilecik = { r: 39.5, h: 34.2, yer: 'orta', kur() {
    const l = [], N = G(11), R = rastgele(12), A = 0xcbbfa6, C = 0xf4ecda, D = 0xe6dcc4;
    l.push(T([kutle({ nu: 40, nv: 5, nc: 3, rx: 30.5, rz: 13, bicim: .85, duz: .7, ust: (x, z) => 25 + 5 * cos(x * .1 + 1) + (N.fbm(x * .1, z * .1, 3) - .5) * 9, yar: (a, t) => 1.05 - .28 * t + (N.sirt(cos(a) * 3, sin(a) * 3 + t, 3) - .55) * .2, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .12, z * .12 + y * .08, 3); if (ny > .55) kar2(k, 0x6f7a44, 0xa39a62, n * 1.4 - .2); else kar2(k, 0x9f8f70, 0xd8c9a8, n * 1.5 - .2); } })], 0, 0, -16));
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
  S.bitlis = { r: 140, h: 63.5, yer: 'ufuk', kur() {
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

  // Yontu insan figürü; h boy
  const yontu = (x, y, z, h, a, b, ry = 0) => T([boru(h * .15, h * .11, h * .52, [a, b], 0, 0, 0, 7, { duz: true, kap: false }), boru(h * .11, h * .15, h * .3, [a, b], 0, h * .5, 0, 7), kure(h * .075, b, 0, h * .9, 0, 1, 1.2, 1, 7, 5), cubuk([h * .15, h * .76, 0], [h * .2, h * .45, h * .06], h * .04, b), cubuk([-h * .15, h * .76, 0], [-h * .13, h * .48, h * .12], h * .04, b)], x, y, z, ry);

  /* ---------- 15 Burdur: Sagalassos, Antoninler Çeşmesi ---------- */
  S.burdur = { r: 14, h: 12, yer: 'yakin', kur() {
    const l = [], R = rastgele(15), A = 0xb9ad96, B1 = 0xe9e0cc, C = 0xf6f0e2, renkS = [0xc98f7c, 0x8f9aa6, 0xd9c7b4, 0xd9c7b4, 0x8f9aa6, 0xc98f7c], X = [-10.4, -6.6, -2.9, 2.9, 6.6, 10.4], kuv = [];
    l.push(blok(25.4, 2.4, 8.4, [0x9a8f7a, 0xc9bda4], 0, -2, 0), blok(25, 8.1, 2, [A, 0xdacfb8], 0, .4, -3), tasIzi(R, 60, 24.4, 7.6, [0xc4b79d, 0xe2d8c2, 0xb3a68c], 0, .5, -1.98, 0, 1.5, .62));
    l.push(blok(25, 1.9, 2.4, [A, B1], 0, .4, -1.2), blok(25.4, .3, 2.8, C, 0, 2.1, -1.2, 0, 1, true), tasIzi(R, 26, 24.4, 1.5, [0xcabea6, 0xefe7d6], 0, .5, .02, 0, 1.3, .5));
    // yalak
    l.push(blok(22.4, 1.1, .45, [A, C], 0, .4, 3.7), blok(22.8, .18, .7, C, 0, 1.5, 3.7, 0, 1, true)); for (const s of [-1, 1]) l.push(blok(.45, 1.1, 3.8, [A, C], s * 11, .4, 1.9), blok(.7, .18, 4, C, s * 11, 1.5, 1.9, 0, 1, true)); for (let i = -5; i <= 5; i++) l.push(pano(1.7, .75, 0xd3c8b1, i * 2, .58, 3.94));
    l.push(yuzey(16, 3, (u, v) => [lerp(-10.8, 10.8, u), 1.3, lerp(3.5, 0, v)], (k, x, y, z) => kar2(k, 0x2f8fa0, 0xa8e4e4, exp(-x * x / 5) * .8 + ((x * 3.1 + z * 5.7) % 1 + 1) % 1 * .25)));
    // altı sütunlu bölme (aedikula)
    X.forEach((x, i) => { const w = 2.35, z = -.75, y = 2.4, r = renkS[i]; for (const s of [-1, 1]) l.push(blok(.72, .3, .72, C, x + s * .88, y, z + .45), boru(.27, .23, 3.5, [r, r], x + s * .88, y + .3, z + .45, 9, { kap: false }), boru(.24, .4, .5, [B1, C], x + s * .88, y + 3.8, z + .45, 8, { duz: true, kap: false }));
      l.push(blok(w + .3, .5, 1.9, [B1, C], x, y + 4.3, z - .1, 0, 1, true), blok(w + .65, .25, 2.2, C, x, y + 4.8, z - .1, 0, 1, true), pano(1.15, 2.9, 0x9d917b, x, y + .5, -1.94, 0, .5), yontu(x, y + .25, -1.25, 2.5, 0xd8cdb8, 0xfdf9ee, 0), blok(.8, .3, .7, B1, x, y, -1.25));
      const q = 5.05 + y, e = w / 2 + .32; if (i === 0 || i === 5) l.push(levha([[-e, 0], [e, 0], [0, 1.15]], 2, [B1, C], x, q, z - .1), pano(.5, .4, 0xb9ad96, x, q + .2, z + .95)); else if (i === 1 || i === 4) { for (const s of [-1, 1]) l.push(levha(s > 0 ? [[.45, 0], [e, 0], [.45, .9]] : [[-e, 0], [-.45, 0], [-.45, .9]], 2, [B1, C], x, q, z - .1)); l.push(kure(.3, C, x, q + .3, z + .5, 1, 1.2, 1, 7, 5)); } else l.push(levha(kemer(0, 0, e * 2, 1.25, .5, 10), 2, [B1, C], x, q, z - .1), pano(1.5, .75, 0xc4b89f, x, q + .12, z + .95, 0, .5)); });
    // orta niş ve çağlayan
    l.push(pano(3.1, 4.9, 0x8d816c, 0, 2.5, -1.95, 0, .5), halka(0, 2.5, 3.1, 4.9, .5, .4, C, -1.9, 10), selale(1.2, 1.7, [[0, 4.6, -1.8], [0, 4.5, -.7], [0, 3.4, -.25], [0, 1.3, .55]], 15, 6), blok(1.7, .3, 1.4, C, 0, 4.25, -1.4, 0, 1, true), kopuk(.5, -.4, 1.35, .7, 1), kopuk(.55, .5, 1.35, .9, 2));
    for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5]]) { const x = (X[a] + X[b]) / 2; l.push(blok(1.5, .4, 1.4, [B1, C], x, 6.7, -1.6, 0, 1, true), pano(.8, 2, 0xa3977f, x, 3, -1.93, 0, .5), blok(.5, .16, .5, C, x, 1.55, .1, 0, 1, true), hortum([[x, 1.62, .3, .05], [x, 1.55, .6, .06], [x, 1.3, .75, .08]], 4, 0xe4f8fb)); }
    l.push(blok(25.4, .35, 2.4, C, 0, 8.4, -3, 0, 1, true), levha([[-3, 0], [3, 0], [0, 1.7]], 1.6, [B1, C], 0, 8.75, -2.9), yontu(-11.4, 8.7, -3, 1.9, 0xd8cdb8, C), yontu(11.4, 8.7, -3, 1.9, 0xd8cdb8, C), yontu(0, 10.2, -2.9, 1.7, 0xd8cdb8, C)); for (const s of [-1, 1]) l.push(blok(2.1, 9.3, 5, [A, 0xdacfb8], s * 11.9, -.3, -1.2, 0, 1), blok(2.5, .35, 5.4, C, s * 11.9, 8.7, -1.2, 0, 1, true));
    return bitir(l, { kir: .14, ton: .045, kh: 2 });
  }, isik: [] };

  /* ---------- 16 Bursa: Uludağ Teleferiği ---------- */
  S.bursa = { r: 40, h: 37.5, yer: 'orta', kur() {
    const l = [], N = G(16), R = rastgele(16), yer = (x, z) => { const u = hypot(x, z) / 39; return (11 * yum(-30, 34, x) + 5 * yum(8, -26, z) * yum(-32, 5, x) + (N.fbm(x * .07, z * .07, 3) - .5) * 4 + .9) * (1 - pow(kis(u), 9)); };
    l.push(dag({ R: 39.5, nu: 44, nv: 9, us: .8, duz: .35, f: yer, renk: (k, x, y, z, nx, ny) => { kar2(k, 0xd5e2f2, 0xffffff, ny * 2 - .9); if (ny < .8 && N.fbm(x * .2, z * .2, 3) > .56) k.set(0xa9a6a4); } }));
    const D = [[-9, 2, 22], [21, -3, 23]], uc = D.map(([x, z, h]) => [x, yer(x, z) + h, z]);
    for (const [x, z, h] of D) { const y = yer(x, z), G1 = 0x7d8a94, G2 = 0xaab6be, e = 2.1; for (const a of [-1, 1]) for (const b of [-1, 1]) l.push(cubuk([x + a * e, y - 2, z + b * e], [x + a * .55, y + h, z + b * .55], .2, a > 0 ? G1 : G2)); // kafes ayaklar
      for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6, w0 = lerp(e, .55, t0), w1 = lerp(e, .55, t1), y0 = y + h * t0, y1 = y + h * t1, s = i % 2 ? 1 : -1; for (const f of [1, -1]) l.push(cubuk([x + s * w0, y0, z + f * w0], [x - s * w1, y1, z + f * w1], .09, G2, 3), cubuk([x + f * w0, y0, z + s * w0], [x + f * w1, y1, z - s * w1], .09, G2, 3), cubuk([x - w1, y1, z + f * w1], [x + w1, y1, z + f * w1], .08, G1, 3)); }
      l.push(blok(1.3, .7, 9.4, [G1, 0xd23a2c], x, y + h, z, 0, 1, true), blok(3.4, .3, 1.4, 0x5b666e, x, y + h + .7, z + 4, 0, 1, true), blok(3.4, .3, 1.4, 0x5b666e, x, y + h + .7, z - 4, 0, 1, true), blok(1.8, .16, 9.2, 0xd8b030, x, y + h - .5, z, 0, 1, true)); for (const s of [-4, 4]) for (let q = -1; q <= 1; q++) l.push(B(new THREE.CylinderGeometry(.34, .34, .3, 8).rotateX(PI / 2), 0x33383c, x + q, y + h + 1.15, z + s)); }
    // istasyon
    const sx = -31, sz = 5, sy = yer(sx, sz); l.push(blok(11, 9.5, 12, [0x9a948a, 0xe8e2d6], sx, sy - 3, sz), T([levha([[-6.6, 0], [6.6, 1.8], [6.6, 2.7], [-6.6, .9]], 13.4, [0xb8322a, 0xf4f6fa])], sx, sy + 6.5, sz), pano(9.6, 3, 0x4a6f86, sx, sy + 1.6, sz + 6.05), ...[0, 1, 2, 3].map(i => pano(.18, 3, 0xe8e2d6, sx - 3.6 + i * 2.4, sy + 1.6, sz + 6.1)), pano(9, 4.6, 0x2b3339, sx + 5.55, sy + 1.4, sz, PI / 2), blok(1.6, .8, 11.6, 0xb8322a, sx + 5.6, sy + 5.8, sz, 0, 1, true));
    // sarkan halatlar ve kabinler
    const kab = [0xd8322a, 0xf2b233, 0x2f7fc4, 0xd8322a, 0x3f9e5a, 0xf2b233], P = [[sx + 5.5, sy + 6.6, sz], [uc[0][0], uc[0][1] + 1.6, uc[0][2]], [uc[1][0], uc[1][1] + 1.6, uc[1][2]], [38.6, uc[1][1] - 1 + 4, -5]];
    const hal = (i, t, s) => { const a = P[i], b = P[i + 1], za = i ? 4 : 3.2; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - [4, 7, .8][i] * t * (1 - t), lerp(a[2], b[2], t) + s * lerp(za, 4, t)]; }; let kn = 0;
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const p = []; for (let j = 0; j <= 8; j++) p.push([...hal(i, j / 8, s), .07]); l.push(hortum(p, 3, 0x2b2f33, false)); }
      for (const [i, t] of s > 0 ? [[0, .5], [1, .22], [1, .62]] : [[0, .28], [1, .42], [1, .84]]) { const [x, y, z] = hal(i, t, s), r = kab[kn++]; l.push(T([cubuk([0, 0, 0], [0, -2.2, 0], .09, 0x444a50), cubuk([-.9, -2.2, 0], [.9, -2.2, 0], .1, 0x444a50), blok(3, .3, 2.2, r, 0, -2.6, 0, 0, .8, true), blok(3.1, 1.2, 2.3, 0x35495a, 0, -3.8, 0, 0, [.97, .96], true), blok(2.7, 1.1, 2, r, 0, -4.9, 0, 0, [1.15, 1.15], true), ...[-1.45, 0, 1.45].flatMap(e => [-1, 1].map(f => blok(.14, 1.2, .1, 0xf4f1ea, e, -3.8, f * 1.13, 0, 1, true)))], x, y, z, 0, 1.15)); } }
    for (let i = 0; i < 26; i++) { const x = -34 + R() * 68, z = -22 + R() * 46; if (abs(z) < 9 && (abs(x + 31) < 9 || abs(x + 9) < 5 || abs(x - 21) < 5) || hypot(x, z) > 36) continue; l.push(agac('karcam', x, yer(x, z), z, 5 + R() * 5, i)); }
    return bitir(l, { kir: 0, ton: .025 });
  }, isik: [] };

  /* ---------- 17 Çanakkale: Truva Atı ---------- */
  S.canakkale = { r: 9, h: 16.4, yer: 'yakin', kur() {
    const l = [], a = 0x6b4526, b = 0xb98350, c = 0x4a2e1a, R = rastgele(17), tah = (k, x, y, z) => { const n = floor(y * 2.1 + 40) * 7.13 % 1; kar2(k, 0x7d5230, 0xc48f5a, n * .8 + .1); };
    // gövde: enine kesitleri değişen fıçı, tahta kuşaklar
    const g = [[-5, 7.2, 1.2, 1.3], [-4.5, 7.4, 1.9, 2], [-3, 7.4, 2.25, 2.35], [-1, 7.2, 2.1, 2.2], [1, 7.2, 2.15, 2.25], [3, 7.5, 2.3, 2.5], [4.4, 7.8, 1.9, 2.2], [5, 8, 1.2, 1.5]]; l.push(hortum(g.map(([x, y, p, q]) => [x, y, 0, p, q]), 14, tah, true, .8));
    for (const [x, y, p, q] of [g[2], g[3], g[4], g[5]]) l.push(hortum([[x - .14, y, 0, p * 1.04, q * 1.04], [x + .14, y, 0, p * 1.04, q * 1.04]], 14, c, true, 1));
    // boyun ve baş yan silueti
    l.push(levha([[2.9, 8.6], [4.9, 7.2], [5.9, 9.4], [6.3, 11.4], [8.1, 10.7], [8.8, 11], [8.9, 11.9], [7.4, 13.4], [6.7, 14.3], [5.3, 14.6], [4.2, 13.6], [3.2, 11.6], [2.2, 9.4]], 1.7, tah), levha([[6.5, 11.6], [8.1, 11], [8.65, 11.2], [8.7, 11.8], [7.3, 13.1], [6.4, 13.6]], 2.05, [a, b]));
    for (let i = 0; i < 5; i++) l.push(T([blok(3.1, .14, 1.86, c, 0, 0, 0, 0, 1, true)], 3.9 + i * .42, 8.6 + i * 1.05, 0, 0, 1, .12));
    l.push(levha([[1.6, 9.2], [2.7, 9.5], [3.6, 11.6], [4.5, 13.4], [5.7, 14.6], [6.3, 15.2], [4.9, 15.4], [3.4, 14.2], [2.4, 12], [1.7, 10.4]], .7, [c, 0x7d5230])); for (let i = 0; i < 6; i++) l.push(T([blok(.12, 1.1, .8, 0x3a2414, 0, 0, 0, 0, 1, true)], 2.3 + i * .5, 10.2 + i * .85, 0, 0, 1, .9 - i * .06));
    for (const s of [-1, 1]) l.push(T([koni(.42, 1.6, [a, b], 0, 0, 0, 4, { duz: true })], 5.6, 14.2, s * .55, 0, 1, .15, s * .2), kure(.24, 0x1d130c, 6.7, 12.9, s * 1.02, 1, 1, .5, 7, 5), pano(.5, .3, 0x1d130c, 8.3, 11.4, s * 1.06, s > 0 ? 0 : PI), T([blok(2.6, .16, .1, 0xd8b26a, 0, 0, 0, 0, 1, true)], 7.2, 12.2, s * 1.08, 0, 1, -.55), T([blok(.16, 2, .1, 0xd8b26a, 0, 0, 0, 0, 1, true)], 7.3, 11, s * 1.09, 0, 1, .2));
    // bacaklar ve tekerlekli kızak
    for (const [x, on] of [[3.6, 1], [-3.7, 0]]) for (const s of [-1, 1]) { const z = s * 1.35, q = on ? [[x, 7, z, .95, 1], [x + .15, 4.7, z, .62, .7], [x + .1, 3.9, z, .66, .7], [x, 2, z, .42, .45], [x + .1, 1.5, z, .62, .66]] : [[x, 7.2, z, 1.05, 1.35], [x + .5, 5, z, .72, .85], [x - .5, 3.9, z, .5, .58], [x - .1, 2, z, .42, .45], [x, 1.5, z, .62, .66]]; l.push(hortum(q, 8, tah, true, 1), blok(1.5, .5, 1.3, c, x + .15, 1.15, z, 0, .9)); }
    l.push(blok(13.4, .5, 5.2, [a, b], 0, .75, 0, 0, 1, true)); for (let i = -6; i <= 6; i++) l.push(pano(.07, 5.2, c, i, 1.26, 2.6, 0, 0, -PI / 2)); for (const s of [-1, 1]) for (const x of [-4.8, 4.8]) l.push(B(new THREE.CylinderGeometry(.95, .95, .5, 14).rotateX(PI / 2), [a, b], x, .75, s * 2.9), B(new THREE.CylinderGeometry(.3, .3, .62, 8).rotateX(PI / 2), c, x, .75, s * 2.9), pano(1.7, .16, c, x, .67, s * 3.16, s > 0 ? 0 : PI), T([pano(1.7, .16, c, 0, -.08, 0)], x, .75, 3.17, 0, 1, PI / 2));
    l.push(blok(15, 2.1, 8, [0x8c7f68, 0xc4b594], 0, -2, 0));
    // sırttaki kapaklı oda, pencereleri ve iple merdiven
    l.push(blok(4.6, 1.9, 2.9, tah, -.8, 9.1, 0, 0, .95), cati(5.4, 3.7, 1.1, 5.4, [a, 0x8a5a34], -.8, 11.1, 0, 0, { sacak: .15, sacakRenk: c, uc: b }), ...[-1, 1].flatMap(s => pencere(3, 1.4, .7, .9, 0x20150d, -.8, 9.6, s * 1.46, s > 0 ? 0 : PI, 0, 0x5a3820)), ...[-1, 1].flatMap(s => pencere(3, 1.7, .7, .7, 0x20150d, -.6, 7.2, s * 2.27, s > 0 ? 0 : PI, 0, 0x5a3820)));
    for (const s of [-.35, .35]) l.push(cubuk([-.7 + s, 6.6, 2.2], [-.7 + s, 1.2, 3.3], .06, 0xd9bf8c, 3)); for (let i = 0; i < 9; i++) l.push(cubuk([-1.1, 6.3 - i * .57, 2.27 + i * .115], [-.3, 6.3 - i * .57, 2.27 + i * .115], .05, 0xd9bf8c, 3));
    l.push(hortum([[-4.9, 8.4, 0, .3], [-6, 8, 0, .5], [-6.6, 6.2, 0, .55], [-6.5, 4.2, 0, .3], [-6.2, 3.4, 0, .08]], 7, [c, 0x7d5230], true, 1));
    return T([bitir(l, { kir: .1, ton: .06 })], 0, 0, 0, -.18);
  }, isik: [] };

  /* ---------- 18 Çankırı: Tuz Mağarası ---------- */
  S.cankiri = { r: 36, h: 21.5, yer: 'orta', kur() {
    const l = [], N = G(18), R = rastgele(18), ag = 8.6, ah = 11.5, sicak = parlak(0xffc48a, 1.35);
    l.push(T([kutle({ nu: 56, nv: 9, nc: 4, rx: 29, rz: 17, odak: .5, bicim: .85, duz: .65, ust: (x, z) => max(4, 21 * exp(-x * x / 620 - (z + 2) ** 2 / 420) + (N.fbm(x * .12, z * .12, 3) - .5) * 5), yar: (a, t) => 1.1 - .2 * t + (N.sirt(cos(a) * 2.4 + 3, sin(a) * 2 + t, 3) - .55) * .22, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .07, y * .4 + z * .05, 3); kar2(k, [0xa98a6a, 0xc9ae8a, 0x9d8f7a, 0xd8c8ac][floor(y / 2.4 + n * 3) & 3], 0xe8dcc8, n * .7 - .1); if (ny > .72) k.lerp(K1.set(0x9c9458), .65); }, yuz: true })], 0, 0, -9));
    // galeri ağzı: aydınlık tuz duvarları, dipte daralan kemerler
    for (let i = 0; i < 6; i++) { const s = 1 - i * .11, w = ag * 2 * s, h = ah * s, k = kemer(0, 0, w, h, .56, 10), ic = kemer(0, 0, w * .86, h * .9, .56, 10); l.push(levha([...k, ...ic.reverse()], .9, i ? (q, x, y, z) => kar2(q, [0xe8a878, 0xf6d8b8, 0xd8c4cc][i % 3], 0xfff4e8, N.fbm(x * .5, y * .6, 3)).multiplyScalar(lerp(1, 1.7, i / 5)) : [0xb8a48c, 0xf2ebe0], 0, 0, 12.6 - i * 1.0)); }
    l.push(pano(ag * 1.0, ah * .56, parlak(0xffd8a8, 1.9), 0, 0, 7.45, 0, .56), blok(ag * 1.9, .5, 9, [0xcfc4b8, 0xefe8de], 0, -.1, 11.5));
    // tuz sütunları, sarkıtlar ve tuz yığınları
    for (const [x, z, h] of [[-5.4, 12, 7.6], [5.2, 11.6, 7.9], [-3.4, 9.6, 6.6], [3.3, 9.2, 6.4]]) l.push(hortum([[x, 0, z, 1.25], [x + .1, h * .25, z, .7], [x - .1, h * .6, z, .62], [x, h, z, 1.15]], 7, (k, X, Y, Z) => kar2(k, 0xf0b890, 0xffffff, N.fbm(X, Y * .9 + 3, 3) * 1.5 - .1).multiplyScalar(1.2), false, 1));
    for (let i = 0; i < 13; i++) { const x = -6 + i, y = ah * .86 - abs(x) * abs(x) * .11, h = .9 + R() * 1.6; l.push(T([koni(.32, h, [0xffffff, 0xf0c8a8], 0, 0, 0, 5, { duz: true })], x + R() * .4, y + .6, 12.2 - R() * 2, 0, 1, PI)); }
    for (const [x, z, r] of [[-13.4, 17, 3.4], [13.6, 16.4, 3], [-9.6, 19.6, 2], [17.8, 14, 2.2]]) l.push(koni(r * 1.25, r * 1.15, (k, X, Y) => kar2(k, 0xdfd6d6, 0xffffff, Y / r + .2), x, 0, z, 12, { duz: true, kat: 2 }));
    // raylı tuz arabası
    for (const s of [-.8, .8]) l.push(blok(.16, .16, 15, 0x5b4a40, s, .4, 17)); for (let i = 0; i < 10; i++) l.push(blok(2.6, .14, .4, 0x6e5238, 0, .34, 10.6 + i * 1.45)); const ar = z => T([blok(2.2, 1.5, 3, [0x5a4030, 0x8f5a38], 0, .7, 0, 0, 1.2, true), blok(2.5, .12, 3.5, 0x3d3430, 0, 2.15, 0, 0, 1, true), kaya(1.15, [0xe6dcdc, 0xffffff], 0, 2.1, 0, 1, .7, 1.3, 3), ...[-1, 1].flatMap(a => [-1, 1].map(b => B(new THREE.CylinderGeometry(.42, .42, .16, 9).rotateZ(PI / 2), 0x2b2724, a * .85, .45, b * .95)))], 0, .45, z); l.push(ar(15), ar(18.9));
    for (const s of [-1, 1]) l.push(boru(.22, .22, 9, 0x6e5238, s * 9.6, -.5, 14.2, 6), boru(.1, .08, 3.4, 0x3a3432, s * 8.2, 0, 19.5, 5), kure(.34, parlak(0xffe0a8, 1.7), s * 8.2, 3.5, 19.5, 1, 1.2, 1, 6, 4)); l.push(blok(21, .8, .9, 0x7a5c3e, 0, 8.4, 14.2, 0, 1, true));
    return bitir(l, { kir: .1, ton: .04 });
  }, isik: [[0, 4, 12, 0xffb070], [-8.2, 3.5, 19.5, IS], [8.2, 3.5, 19.5, IS]] };

  /* ---------- 19 Çorum: Hattuşa Aslanlı Kapı ---------- */
  S.corum = { r: 13.9, h: 7.4, yer: 'yakin', kur() {
    const l = [], R = rastgele(19), N = G(19), A = 0x8a7d68, C = 0xcabd9f, ren = (k, x, y, z, nx, ny) => { kar2(k, A, C, N.fbm(x * .8, y * .8 + z, 3) * 1.3 - .15 + ny * .2); if (N.fbm(x * .5 + 9, y * .5 + z, 3) > .62) k.lerp(K1.set(0xb59a52), .35); };
    // kiklopik örgü: iri, düzensiz taş sıraları
    const orgu = (x0, x1, z, d, sira, ucSol) => { let y = -.4; for (let j = 0; j < sira; j++) { const h = 1.05 + R() * .5 - j * .06; let x = x0 - (R() * .6); const son = x1 - (ucSol ? 0 : j * .9 * R()); while (x < son - .5) { const w = min(son - x, 1.2 + R() * 1.7), q = [0, 0, 0, 0, 0, 0, 0].map(() => (R() - .5) * .3), g = levha([[-w / 2 + .03, q[0]], [w / 2 - .03, q[1]], [w / 2 - .05 + q[2] * .4, h - .04 + q[3]], [w * q[4], h + .02], [-w / 2 + .05 + q[5] * .4, h - .04 + q[6]]], d + (R() - .5) * .35, ren, x + w / 2, y, z + (R() - .5) * .25); l.push(g); x += w; } y += h * .96; } };
    l.push(blok(27, 1.8, 7, [0x7d725e, 0x9c9078], 0, -2, -1), blok(5, .3, 9, 0xb0a488, 0, -.1, .4)); for (const s of [-1, 1]) { const a = l.length; orgu(3.9, 13, -.6, 2.6, 5, false); orgu(5.2, 12.4, -3.4, 2, 4, false); if (s < 0) for (let i = a; i < l.length; i++) l[i] = T([l[i]], 0, 0, 0, PI); if (s < 0) for (let i = a; i < l.length; i++) l[i].translate(0, 0, -2.6); }
    // kapı söveleri: içe eğilen tek parça bloklar, üstte tamamlanmamış sivri kemer
    const sove = s => { const p = [[4.4, -.4], [2.1, -.4], [2.05, 2], [1.85, 4], [1.35, 5.6], [.72, 6.9], [1.5, 7.5], [2.9, 7.1], [4, 6], [4.5, 3.6]].map(q => [q[0] * s, q[1]]); return levha(p, 2.6, ren, 0, 0, .1); }; l.push(sove(1), T([levha([[-4.4, -.4], [-2.1, -.4], [-2.05, 2], [-1.85, 4], [-1.4, 5.4], [-2.2, 6.3], [-3.6, 6], [-4.4, 4.6], [-4.6, 2.5]], 2.6, ren)], 0, 0, .1));
    for (const s of [-1, 1]) l.push(T([levha([[2.4, -.4], [4.3, -.4], [4.2, 4.2], [2.9, 5], [1.9, 3.8], [2.2, 1.5]].map(q => [q[0] * s, q[1]]), 1.8, ren)], 0, 0, -4.2));
    // aslanlar: göğüs, yele, açık ağız, öne basan pençeler
    for (const s of [-1, 1]) l.push(T([hortum([[0, .2, .6, .95, .8], [0, 1.6, .75, 1.05, .8], [0, 2.9, .7, .95, .75], [0, 3.7, .5, .7, .5]], 9, ren, true, .7), T(aslanBas(.98, [A, C], 0xd8ccb0), 0, 3.55, 1.35), pano(.62, .34, 0x2f261d, 0, 2.86, 2.49), pano(.5, .14, 0xa5563f, 0, 2.9, 2.51), ...[-1, 1].flatMap(e => [hortum([[e * .6, 2.1, 1, .36, .4], [e * .6, 1, 1.35, .3, .34], [e * .6, .2, 1.45, .3, .34]], 7, ren, true, .6), blok(.68, .42, 1.1, ren, e * .6, -.2, 1.75, 0, .85), pano(.05, .3, 0x5d5140, e * .6 - .12, -.15, 2.31), pano(.05, .3, 0x5d5140, e * .6 + .12, -.15, 2.31)]), ...[0, 1, 2].flatMap(j => [-1, 0, 1].map(e => pano(.3, .5, [0x9f927a, 0xb5a88b][j & 1], e * .42, 2.1 - j * .55, 1.56 - j * .02)))], s * 3.2, 0, .9, s * .06, 1.08));
    for (const [x, z, r] of [[-9, 4.6, .8], [-6.4, 5.6, .5], [8.6, 5, .7], [11, 3.8, .5], [6.2, 4.4, .4]]) l.push(kaya(r, ren, x, .1, z, 1.3, .8, 1, x, 1, .3));
    return T([bitir(l, { kir: .14, ton: .07, kh: 2 })], 0, 0, 0, 0, .975);
  }, isik: [] };

  /* ---------- 20 Denizli: Pamukkale Travertenleri ---------- */
  S.denizli = { r: 40, h: 27.2, yer: 'orta', kur() {
    const l = [], N = G(20), R = rastgele(20), kat = 9, dy = 2.55, yam = (x, z) => 24.5 * yum(23, -13, z + x * x * .0045) * yum(41, 26, abs(x));
    l.push(dag({ R: 39.5, nu: 32, nv: 7, us: .8, duz: .4, f: (x, z, u) => (yam(x, z) * .93 + .9 + (N.fbm(x * .1, z * .1, 3) - .5) * 1.2) * (1 - pow(u, 9)) + (z < -10 ? -7 * yum(-14, -38, z) : 0), renk: (k, x, y, z, nx, ny) => { kar2(k, 0xd9d2c0, 0xffffff, N.fbm(x * .15, y * .4, 3) * 1.4 + .1); const d = yum(27, 35, hypot(x * .92, z) + (N.fbm(x * .1, z * .1, 3) - .5) * 14); k.lerp(K1.set(0xa3a062), d); } }));
    // her havuz: dışa taşan yarım ay çanak, akıntı izli dış yüz, kalın beyaz dudak, turkuaz su
    const havuz = (x, y, z, w, d, h) => { const n = w > 4 ? 9 : 6, f = a => 1 + .06 * sin(a * 5 + x) + .05 * cos(a * 3 + z), nk = (a, r, e) => [x + cos(a) * w * r * f(a), y + e, z + sin(a) * d * r * f(a)]; const A = q => PI - q * PI;
      l.push(yuzey(n, 2, (u, v) => { const a = A(u); return nk(a, [.9, 1.02, 1.05][round(v * 2)], [-h, -h * .45, 0][round(v * 2)]); }, (k, X, Y, Z) => { const t = (Y - y + h) / h; kar2(k, 0xb7c3c6, 0xfffdf6, t * .8 + (sin(X * 5.3) * .5 + .5) * .3); if (sin(X * 2.1 + Z) > .75) k.lerp(K1.set(0xe2c79c), .4); }, .35));
      l.push(yuzey(n, 1, (u, v) => { const a = A(u); return nk(a, v ? .87 : 1.04, v ? .06 : 0); }, 0xffffff, 0)); const o = []; for (let i = 0; i < n; i++) o.push(...nk(PI / 2, 0, -.12), ...nk(PI - (i + 1) / n * PI, .9, -.12).map((q, e) => q), ...nk(PI - i / n * PI, .9, -.12)); const g = ucgenler(o); for (let i = 0; i < g.attributes.position.count; i += 3) { const p = g.attributes.position.array, q = [3, 4, 5].map(e => p[i * 3 + e]); if (g.attributes.normal.getY(i) < 0) for (let e = 0; e < 3; e++) { p[i * 3 + 3 + e] = p[i * 3 + 6 + e]; p[i * 3 + 6 + e] = q[e]; } } g.computeVertexNormals(); l.push(B(g, (k, X, Y, Z) => kar2(k, 0x3fb4d0, 0xb6ecf0, hypot((X - x) / w, (Z - z) / d) * .75))); };
    for (let j = 0; j < kat; j++) { const y = 1.4 + j * dy, yy = 33 - abs(j - 3) * 1.8 - j * .6; let x = -yy + R() * 3; while (x < yy) { const w = 2.3 + R() * R() * 5.4, X = x + w; let z = 30; while (yam(X, z) < y - .5 && z > -14) z -= .4; if (hypot(X, z) + w < 38 && abs(X) + w < 35 && z > -13 && yam(abs(X) + w * .8, z - 1.5) > y - 2.6) havuz(X, y + R() * 1.1, z - .9, w * 1.16, 2 + w * .32 + R() * 1.3, dy + 1.2); x += w * 1.86; } }
    for (const [x, z, h] of [[-31, 6, 6], [-34, -4, 7], [32, 5, 6], [34, -6, 7]]) l.push(agac('zeytin', x, .5, z, h, x)); for (const [x, h] of [[-9, 4.4], [-6, 3], [-3, 4.6], [4, 4.6]]) l.push(boru(.42, .36, h, [0xb9a98a, 0xe2d6bc], x, 22, -13, 7)); l.push(blok(4, .8, 1.1, 0xd8cbb0, -6, 26, -13, 0, 1, true)); // tepede Hierapolis sütunları
    return bitir(l, { kir: 0, ton: .02 });
  }, isik: [] };

  /* ---------- 21 Diyarbakır: Surlar ---------- */
  S.diyarbakir = { r: 40, h: 25, yer: 'orta', kur() {
    const l = [], R = rastgele(21), A = 0x2f2c2c, C = 0x5d5652, D = 0x77706a, ac = 0xb9a78a, izl = [0x4a4442, 0x6b635e, 0x383433, 0x58504c];
    l.push(burc(9.4, 18, [A, C], -14, -2, 4, { n: 22, m: 20, uc: .93, mh: 1.9, mRenk: D }), tasIziYuvar(R, 170, 9.4, 8.75, 16.4, izl, -14, -2 + .4, 4, 1.7, .62, -1.6, 1.9));
    // yazıt kuşağı, silmeler ve kabartmalar
    for (const [y, h, r] of [[11.4, 1.5, ac], [10.9, .28, D], [13, .28, D], [5.4, .3, D]]) l.push(boru(9.4 * (1 - .07 * (y + 2) / 18) + .16, 9.4 * (1 - .07 * (y + 2 + h) / 18) + .16, h, r, -14, y, 4, 22, { kap: false }));
    for (let i = 0; i < 34; i++) { const a = -1.5 + i / 33 * 3.2; l.push(pano(.12 + R() * .28, .5 + R() * .7, 0x3a332c, -14 + sin(a) * 9.13, 11.65 + R() * .2, 4 + cos(a) * 9.13, a)); }
    for (const [a, y] of [[-.55, 7.6], [.75, 7.6]]) { const r = 9.12, X = -14 + sin(a) * r, Z = 4 + cos(a) * r; l.push(T([pano(3, 2.4, 0x8d8170, 0, 0, 0), hortum([[-.9, .9, .1, .3], [0, 1, .15, .38], [.7, 1.15, .1, .4]], 6, ac), kure(.42, ac, 1, 1.6, .15, 1, 1, .6, 7, 5), ...[-.8, -.4, .4, .8].map(x => cubuk([x, .9, .12], [x, .25, .12], .11, ac)), cubuk([-1.1, 1, .1], [-1.35, 1.9, .1], .08, ac)], X, y, Z, a)); }
    for (const a of [-1, -.1, .32, 1.2]) l.push(pano(.7, 1.9, 0x141212, -14 + sin(a) * 9.35, 2.6, 4 + cos(a) * 9.35, a));
    // sur bedenleri ve dört köşe burç
    l.push(blok(36, 14, 4.2, [A, C], 14, -2, 0), blok(36.4, .5, 4.6, D, 14, 12, 0, 0, 1, true), mazgal([-5, 1.6], [32, 1.6], 12.5, D, 2.3, 1.25, 1.5, .8), tasIzi(R, 130, 32, 12.6, izl, 14.5, -.6, 2.12, 0, 1.7, .62));
    l.push(blok(16, 14, 4.2, [A, C], -30, -2, -1.4), blok(16.4, .5, 4.6, D, -30, 12, -1.4, 0, 1, true), mazgal([-37.6, .2], [-23, .2], 12.5, D, 2.3, 1.25, 1.5, .8), tasIzi(R, 44, 15, 12.6, izl, -30, -.6, .74, 0, 1.7, .62));
    l.push(blok(8.4, 17.5, 9, [A, C], 31.5, -2, 1.6, 0, .96), blok(8.8, .5, 9.4, D, 31.5, 15.5, 1.6, 0, .96, true), mazgal([27.6, 5.8], [35.4, 5.8], 16, D, 2, 1.1, 1.5, .7), mazgal([27.7, 5.8], [27.7, -2.4], 16, D, 2, 1.1, 1.5, .7), tasIzi(R, 40, 8, 15.4, izl, 31.5, -.2, 6.2, 0, 1.7, .62), pano(8.3, 1, ac, 31.5, 9.6, 6.02), pano(.7, 1.9, 0x141212, 30, 4.4, 6.12), pano(.7, 1.9, 0x141212, 33, 4.4, 6.12));
    // kapı: basık kemer ve üstünde kör nişler
    l.push(blok(10, 15.6, 2, [A, 0x665e59], 11, -2, 2.6), pano(6.4, 7.4, D, 11, -.2, 3.66, 0, .56), pano(5, 6.3, 0x121010, 11, -.2, 3.74, 0, .56), halka(11, -.2, 5, 6.3, .56, .55, ac, 3.78, 10), pano(8, .9, ac, 11, 9.1, 3.68), ...pencere(3, 2.4, 1.1, 2.1, 0x1c1918, 11, 10.4, 3.66, 0, .56, D), mazgal([6.2, 3.3], [15.8, 3.3], 13.6, D, 2, 1.1, 1.4, .7), blok(6, .3, 7, 0x7d756c, 11, -.25, 6.5));
    l.push(bayrak(-14, 16.6, 4, 8, 5.4));
    for (const [x, z, h] of [[-32, 8, 6], [-26, 11, 5], [22, 8, 5.4], [3, 9, 5]]) l.push(agac('yaprak', x, 0, z, h, x));
    return bitir(l, { kir: .1, ton: .06 });
  }, isik: [] };

  /* ---------- 22 Edirne: Meriç Köprüsü ---------- */
  S.edirne = { r: 39.6, h: 15.9, yer: 'orta', kur() {
    const l = [], R = rastgele(22), ust = x => 5.6 + 3.6 * exp(-pow(abs(x) / 25, 1.7)), kem = [], goz = [], g = [6.4, 6, 5.3, 4.7, 4.1, 3.5]; let x = .8;
    for (let i = 0; i < 6; i++) { const X = x + g[i] / 2; for (const s of [-1, 1]) kem.push([s * X, g[i], [6.4, 5.9, 5.1, 4.5, 4, 3.6][i]]); x += g[i] + 1.4; if (i < 4) for (const s of [-1, 1]) goz.push([s * (x - .7), ust(x) - 3.1, 1.05, 1.9]); }
    l.push(kopru({ L: 78, D: 6.8, kem, goz, ust, k: .62, renk: [0xb5a88e, 0xe9dfc8], ic: 0x75695a, halkaRenk: 0xf6efdf, tacRenk: 0xf4ecda, mahmuz: 1.25, n: 8, nn: 26 }));
    // orta ayaktaki mermer tarih köşkü ve karşısındaki balkon
    const kos = z => { const y = ust(0) + .1, q = [boru(2.3, 1.5, 9.4, [0xb5a88e, 0xe9dfc8], 0, -2, 0, 6, { duz: true, ry: PI / 6 }), boru(1.3, 2.5, 1.9, [0xcfc4ae, 0xf6efdf], 0, y - 1.9, 0, 6, { duz: true, ry: PI / 6 })]; if (z > 0) { for (let i = 0; i < 6; i++) { const a = i / 6 * TUR + PI / 6; q.push(boru(.17, .15, 3.1, 0xffffff, sin(a) * 1.9, y, cos(a) * 1.9, 6, { kap: false })); const b = a + PI / 6, r = 1.9 * cos(PI / 6); q.push(T([duvar(1.92, 1.25, .28, 0xf7f2e6, [[0, 0, 1.4, .95, .62]], { n: 6 })], sin(b) * r, y + 2.4, cos(b) * r, b), T([blok(1.7, .8, .14, 0xf1eadb, 0, 0, 0, 0, 1, true)], sin(b) * r, y, cos(b) * r, b)); } q.push(boru(2.55, 2.55, .3, 0xffffff, 0, y + 3.65, 0, 6, { duz: true, ry: PI / 6 }), kubbe(1.95, [0x6f7f8c, 0x9fb0ba], 0, y + 3.95, 0, .85, 12, 5), alem(0, y + 5.5, 0, 1)); } else for (let i = 0; i < 6; i++) { const b = i / 6 * TUR; q.push(T([blok(2.3, 1.1, .22, 0xf4ecda, 0, 0, 0, 0, 1, true)], sin(b) * 1.95, y, cos(b) * 1.95, b)); } return T(q, 0, 0, z); };
    l.push(kos(4.5), kos(-4.5)); for (let i = 0; i < 70; i++) { const X = (R() - .5) * 74, y = ust(X) - .7 - R() * 1.3; let ic = abs(X) < 3; for (const [a, w, h] of kem) if (abs(X - a) < w / 2 + 1 && y < h + .9) ic = true; for (const [a] of goz) if (abs(X - a) < 1.5) ic = true; if (!ic) l.push(pano(1.2, .42, [0xcabda3, 0xf3ebd8, 0xbfb196][i % 3], X, y, 3.45)); }
    return bitir(l, { kir: .2 });
  }, isik: [] };

  /* ---------- 23 Elazığ: Harput Kalesi ---------- */
  S.elazig = { r: 109.5, h: 78, yer: 'ufuk', kur() {
    const l = [], N = G(23), R = rastgele(23), A = 0x8d7a60, C = 0xd6c19a, ust = (x, z) => 37 + 9 * yum(-50, 45, x) + (N.fbm(x * .05, z * .05, 3) - .5) * 7;
    l.push(kutle({ nu: 52, nv: 7, nc: 1, rx: 66, rz: 32, bicim: .9, odak: .35, duz: .6, ust, yar: (a, t) => 1.22 - .3 * pow(t, .7) + (N.sirt(cos(a) * 3 + 2, sin(a) * 2.4 + t * 1.1, 4) - .55) * .34, renk: katman([0x9a8667, 0xb8a27c, 0x8b775a, 0xc4b08a, 0xa6906c], 9, 23, 5), yuz: true }));
    l.push(dag({ R: 109, nu: 34, nv: 5, us: .7, duz: .4, f: (x, z, u) => 24 * pow(1 - u, .9) + (N.fbm(x * .04, z * .04, 3) - .5) * 12 * (1 - u), renk: (k, x, y, z) => kar2(k, 0x85794c, 0xb9a768, N.fbm(x * .06, z * .06, 3) * 1.4 - .2) }));
    const p = [[-60, 2], [-50, 17], [-33, 23], [-12, 25], [10, 26], [32, 23], [50, 15], [60, 0], [44, -18], [0, -22], [-44, -16], [-60, 2]], yy = (x, z) => ust(x * .9, z * .9) - 2, yuk = [8, 12, 7, 13, 12, 15, 13, 9, 8, 7, 7];
    for (let i = 0; i < p.length - 1; i++) { l.push(sur([p[i], p[i + 1]], yuk[i], 3, [A, C], yy, { m: i % 3 === 2 ? 0 : 5.6, mw: 2.8, mh: 1.6, kok: 9 })); }
    for (const [i, r, h, n] of [[1, 5, 19, 4], [2, 4.4, 13, 10], [3, 5.6, 21, 4], [4, 4.6, 17, 10], [5, 6.4, 25, 4], [6, 5.4, 20, 10], [7, 4.6, 14, 4]]) l.push(burc(r, h, [A, C], p[i][0], yy(...p[i]) - 5, p[i][1], { n, m: n === 4 ? 8 : 9, ry: n === 4 ? PI / 4 : 0, uc: .95 }));
    l.push(blok(24, 15, 13, [A, 0xc9b38c], 22, ust(22, 0) - 2, -2), blok(13, 21, 12, [A, C], 38, ust(38, -2) - 2, -3), blok(15, 9, 9, [A, 0xbca680], -20, ust(-20, 0) - 2, 0), pano(4, 7.5, 0x3a2f26, 22, ust(22, 0) - 1, 4.6, 0, .6), mazgal([31.6, 2.8], [44.4, 2.8], ust(38, -2) + 19, C, 3, 1.6, 1.6, 1), ...pencere(2, 5, 1.2, 3, 0x3a2f26, 38, ust(38, -2) + 9, 3.1));
    for (let i = 0; i < 14; i++) { const x = -86 + R() * 172, z = 62 + R() * 26; if (hypot(x, z) < 101) l.push(T([blok(7, 7, 6, [0xb7a07a, 0xd9c6a2], 0, -3, 0), blok(7.8, .6, 6.8, 0x9a8462, 0, 4, 0, 0, 1, true), pencere(2, 3, 1, 1.5, 0x3f352c, 0, 1.2, 3.05)], x, 4, z, R() * 2)); }
    l.push(bayrak(38, ust(38, -2) + 18, -3, 14, 9)); return bitir(l, { kir: .08 });
  }, isik: [] };

  /* ---------- 24 Erzincan: Kemaliye Taş Yolu ---------- */
  S.erzincan = { r: 40, h: 48.2, yer: 'orta', kur() {
    const l = [], N = G(24), R = rastgele(24), yol = 13, KR = [0x9c8468, 0xb89c78, 0x86705a, 0xc9ae88, 0xa58c70], ren = katman(KR, 5.2, 24, 4);
    const sar = (rx, rz, h, alt, zz, t, nv, q) => T([kutle({ nu: 46, nv, nc: 2, rx, rz, bicim: .8, odak: .35, alt, duz: .6, ust: h, yar: (a, s) => 1.02 - .06 * s + (N.sirt(cos(a) * 3.4 + t, sin(a) * 2 + s * 1.1, 4) - .55) * q, renk: ren, yuz: true })], 0, 0, zz);
    l.push(sar(31, 16, () => yol, -2, -8, 2, 5, .1), sar(30.5, 11, (x, z) => 37 + 6 * cos(x * .11 + 1) + (N.fbm(x * .13, z * .13, 3) - .5) * 8, yol - .5, -14, 6, 8, .24));
    // yolu örten kaya sundurmalar: pencereli tüneller
    const yolZ = 4.4; l.push(blok(58, .4, 6.4, 0xb9a88c, 0, yol - .2, 2.8, 0, 1, true), pano(54, 1.8, 0x8d7f6a, 0, yol + .22, 4.1, 0, 0, -PI / 2));
    for (const [x, w, n] of [[-21, 13, 2], [-1, 17, 3], [19.5, 14, 2]]) { const h = 8.4, u = []; for (let i = 0; i <= 6; i++) u.push([lerp(-w / 2, w / 2, i / 6), h + (N.fbm(x + i * 1.7, 3, 2) - .5) * 5 - abs(i - 3) * .35]); const k = []; for (let i = 0; i < n; i++) k.push([(i - (n - 1) / 2) * (w / n), 1.3, 2.5 + R() * .7, 3.6 + R() * .7, .55]);
      l.push(duvar(w, h, 2.6, ren, k, { alt: -1.6, ust: u, ic: 0x4b3d30, n: 6, x, y: yol, z: yolZ + 1 })); // dış perde
      for (const s of [-1, 1]) l.push(T([duvar(9.4, 7.8, 1.4, ren, [[.4, 0, 4.6, 5.4, .55]], { ic: 0x2f261e, n: 8, alt: 0 }), pano(4.6, 5.3, 0x1c1611, .4, 0, -s * .1, s > 0 ? 0 : PI, .55)], x + s * (w / 2 - .5), yol + .2, 1.6, PI / 2)); l.push(yuzey(6, 4, (a, b) => [x + lerp(-w / 2, w / 2, a), yol + u[round(a * 6)][1] - .15 + b * 4.5 + (N.fbm(a * 5 + x, b * 4, 3) - .5) * 1.6 * (b > 0), yolZ + 2.3 - b * 10.5], ren, 1)); }
    for (const [a, b] of [[-13.6, -10.2], [8.4, 11.8]]) for (let x = a; x <= b; x += 1.1) l.push(blok(.6, .8, .5, 0xe6dcc8, x, yol + .2, 5.8));
    // derin yeşil Fırat ve küçük sefer kayığı
    l.push(yuzey(20, 4, (u, v) => { const x = lerp(-37, 37, u), z = lerp(min(26, sqrt(max(0, 39.5 * 39.5 - x * x))), 4, v); return [x, v === 0 ? -1.6 : .5 + (N.perlin(x * .3, z * .4)) * .12, z]; }, (k, x, y, z) => kar2(k, 0x1f6f66, 0x67b8a4, N.fbm(x * .08, z * .25, 3) * 1.3 - .15), .1));
    l.push(T([hortum([[-2.6, .5, 0, .15, .1], [-1.8, .45, 0, .7, .45], [.8, .45, 0, .8, .45], [2.6, .8, 0, .1, .1]], 7, [0xc8372c, 0xf6f0e4]), blok(2.4, .1, 1.5, 0x2f7fc4, -.4, 1.9, 0, 0, 1, true), ...[-1, 1].flatMap(a => [-1, 1].map(b => boru(.05, .05, 1.2, 0xf6f0e4, -.4 + a, .8, b * .6, 4)))], 9, .3, 17, .25, 1.3));
    for (let i = 0; i < 12; i++) { const x = -29 + R() * 58; l.push(kaya(1 + R() * 1.6, ren, x, .3, 9.5 + R() * 2, 1.3, .8, 1, i, 0, .3)); } for (const [x, h] of [[-26, 4], [-10, 5], [12, 4.4], [24, 5]]) l.push(agac('cam', x, 36 + 6 * cos(x * .11 + 1), -13, h + 1, x));
    return bitir(l, { kir: 0, ton: .05 });
  }, isik: [] };

  /* ---------- 25 Erzurum: Kayakla Atlama Kuleleri ---------- */
  S.erzurum = { r: 99.5, h: 100, yer: 'ufuk', kur() {
    const l = [], N = G(25), R = rastgele(25), yer = (x, z) => { const u = hypot(x, z) / 99; return (30 * yum(-66, 34, x) * yum(1.05, .5, u) + (N.fbm(x * .03, z * .03, 3) - .5) * 9 + 3) * (1 - pow(kis(u), 6)) - 2 * pow(kis(u), 6); };
    l.push(dag({ R: 99, nu: 44, nv: 10, us: .8, duz: .35, f: yer, renk: (k, x, y, z, nx, ny) => { kar2(k, 0xcbdaf0, 0xffffff, ny * 2.2 - 1); if (N.fbm(x * .06, z * .06, 3) > .66 && ny < .93) k.set(0xa8b0c4); } }));
    const kule = (x, z, H, s, serit) => { const y = yer(x, z), q = [], W = 0xf0f2f6, G1 = 0x9aa4b4, w = 7 * s; // gövde, asansör kovası, cam seyir katı, atlama rampası
      q.push(blok(w, H + 4, w * .82, [0xaab2c0, W], 0, -4, 0, 0, [.8, .86]), blok(w * .42, H + 11 * s, w * .5, [0x8792a4, 0xc4ccd8], w * .5, -4, 0), ...[0, 1, 2, 3, 4, 5].map(i => pano(w * .5, 1.1, i % 2 ? serit : 0x55617a, 0, H * (.14 + i * .13), w * .41 + .15)));
      q.push(blok(w * 1.5, 5 * s, w * 1.5, parlak(0x9fd0ff, 1.5), 0, H, 0, 0, 1.18, true), blok(w * 1.95, 1.1 * s, w * 1.95, W, 0, H + 5 * s, 0, 0, 1, true), blok(w * 1.62, .8 * s, w * 1.62, serit, 0, H - .8 * s, 0, 0, 1, true), ...[-1, 0, 1].flatMap(i => [pano(.4, 5 * s, W, i * w * .5, H, w * .82)]), blok(w * 1.2, 2.6 * s, w, [0xb8c0cc, W], 0, H + 6.1 * s, 0, 0, .9), boru(.3, .12, 9 * s, 0xd8322a, 0, H + 8.7 * s, 0, 5));
      const L = 62 * s, yk = t => lerp(H - 1, 10 * s + H * .1, 1 - pow(1 - t, 1.75)) , P = t => [-w * .7 - t * L, yk(t)]; const kes = (a, b, r, z0, z1) => yuzey(12, 1, (u, v) => { const [X, Y] = P(u); return [X, Y + a + (b - a) * v, lerp(z0, z1, v)]; }, r, 0);
      const e = 2.3 * s; q.push(kes(0, 0, 0xffffff, -e, e), kes(-2.4 * s, .9 * s, [0, serit][1], e, e), kes(-2.4 * s, -2.4 * s, G1, e, -e), kes(.9 * s, -2.4 * s, serit, -e, -e), kes(.9 * s, 0, W, e - .01, e - .3), kes(-1.6 * s, -.4 * s, W, e + .12, e + .12));
      for (const t of [.42, .78]) { const [X, Y] = P(t), yy = yer(x + X, z) - y - 3; for (const f of [-1, 1]) q.push(cubuk([X, yy, f * e * 1.6], [X, Y - 2.2 * s, f * e * .7], .55 * s, W)); } l.push(T(q, x, y, z)); };
    kule(48, -20, 50, 1, 0xd8322a); kule(20, 26, 36, .8, 0x2f7fc4);
    // iniş pistleri ve hakem kulesi
    const pist = (z, w, x0, x1) => yuzey(14, 1, (u, v) => { const x = lerp(x0, x1, u), Z = z + lerp(w, -w, v); return [x, max(yer(x, z), yer(x, Z)) + 1.6, Z]; }, (k, x) => k.set(floor((x + 200) / 5) % 2 ? 0xffffff : 0xbfe0ff).multiplyScalar(1.3), 0); l.push(pist(-20, 7, -58, -20), pist(26, 6, -70, -36)); for (const [z, w, a, b] of [[-20, 7, -58, -20], [26, 6, -70, -36]]) for (const s of [-1, 1]) l.push(cubuk([a, yer(a, z) + 2, z + s * w], [b, yer(b, z) + 2.4, z + s * w], .4, s > 0 ? 0xd8322a : 0x2f7fc4));
    l.push(T([blok(7, 13, 6, [0x9aa4b4, 0xe8ecf2], 0, -3, 0), blok(9, 3.4, 7.4, parlak(0xffd890, 1.6), 0, 10, 0, 0, 1, true), blok(10, .8, 8.4, 0xd8322a, 0, 13.4, 0, 0, 1, true)], -14, yer(-14, 50), 50));
    for (const [x, z] of [[-60, 8], [-20, 2], [14, 2]]) { const y = yer(x, z); l.push(boru(.5, .3, 25, 0x8892a2, x, y - 2, z, 5), blok(5, 2.6, .8, parlak(0xf4f8ff, 2), x, y + 23, z, 0, 1, true)); }
    for (let i = 0; i < 34; i++) { const a = R() * TUR, r = 58 + R() * 32, x = cos(a) * r, z = sin(a) * r; if (x < -10 && abs(z) < 36 && z > -34) continue; l.push(koni(3, 11 + R() * 5, [0x2f5248, 0xeaf2fa], x, yer(x, z) - 1, z, 6)); }
    return bitir(l, { kir: 0, ton: .02 });
  }, isik: [] };
  { const s = S.erzurum; s.isik = [[48, 98, -20, 0xff4030], [48, 88, -13, 0xa8d8ff], [41, 88, -20, 0xa8d8ff], [20, 79, 26, 0xff4030], [20, 65, 32, 0xa8d8ff], [-60, 27, 8, 0xe8f2ff], [-20, 40, 2, 0xe8f2ff], [14, 52, 2, 0xe8f2ff], [-14, 25, 54, IS]]; }

  /* ---------- 26 Eskişehir: Masal Şatosu ---------- */
  S.eskisehir = { r: 26.5, h: 47, yer: 'orta', kur() {
    const l = [], R = rastgele(26), D1 = [0xb8ab98, 0xf3ead8], D2 = [0xb0a090, 0xe8dac4], mavi = [0x2f4f86, 0x5b84c4], kirmizi = [0x8f3528, 0xc85a40], mor = [0x4a4470, 0x7d74b0], cam = parlak(0xffc868, 2);
    // kule: gövde, çıkmalı taç, mazgal, sivri külah, pencere sırası
    const kule = (x, z, r, h, kul, kh, o = {}) => { const n = o.n || 14, q = [boru(r * 1.08, r, h + 2, D1, 0, -2, 0, n, { kap: false, duz: n < 9 }), boru(r, r * 1.24, r * .5, [0xc9b9a2, 0xf6eedc], 0, h - r * .1, 0, n, { kap: false, duz: n < 9 }), boru(r * 1.24, r * 1.24, r * .7, 0xf3ead8, 0, h + r * .4, 0, n, { duz: n < 9 }), koni(r * 1.4, kh, kul, 0, h + r * 1.05, 0, n, { duz: n < 9, kat: 1 }), alem(0, h + r * 1.05 + kh - .2, 0, 1.8)];
      for (let i = 0; i < n; i += 2) { const a = (i + .5) / n * TUR; q.push(pano(r * .3, r * .34, cam, sin(a) * r * 1.26, h + r * .58, cos(a) * r * 1.26, a)); } const kk = o.k || 3; for (let j = 0; j < kk; j++) for (const a of [-.55, .35, 1.2]) { if ((j + (a > 0)) % 2) continue; q.push(pano(r * .42, r * .85, 0x8f8170, sin(a) * r * 1.08, h * (.25 + j * .62 / kk) - .15, cos(a) * r * 1.08, a, .7), pano(r * .3, r * .7, cam, sin(a) * r * 1.11, h * (.25 + j * .62 / kk), cos(a) * r * 1.11, a, .7)); }
      if (o.bant) q.push(boru(r * 1.12, r * 1.1, .5, o.bant, 0, h * .55, 0, n, { kap: false })); l.push(T(q, x, 0, z)); };
    kule(0, -4, 3.4, 27, mavi, 13, { k: 5, bant: 0xc8a050 }); kule(-7.2, -1, 2.5, 20, kirmizi, 9, { k: 4 }); kule(7.6, -2.4, 2.7, 22, mavi, 10, { n: 8, k: 4 }); kule(-14, -7, 2.2, 15.5, mavi, 8, {}); kule(14.6, -6, 2.3, 17, kirmizi, 8, {});
    kule(-19, 4, 2.9, 11, mavi, 7.4, { bant: 0xc8a050 }); kule(19, 4.6, 2.9, 11.6, mavi, 7.4, { bant: 0xc8a050 }); kule(-4.6, 9, 1.9, 9.6, kirmizi, 5.6, { k: 2 }); kule(4.6, 9, 1.9, 9.6, kirmizi, 5.6, { k: 2 }); kule(3.6, -8, 1.6, 31, mor, 8, { k: 5 }); kule(-11, 4, 1.4, 14, mor, 6, {});
    // orta saray ve kanatlar
    l.push(blok(19, 16, 11, D2, 0, -2, -3), cati(20, 12, 7, 9, mavi, 0, 14.2, -3, 0, { sacakRenk: 0xf3ead8, sacak: .5 }), blok(11, 12, 8, D2, -12, -2, -4), cati(12, 9, 5, 8, kirmizi, -12, 10.2, -4, 0, { sacakRenk: 0xf3ead8, sacak: .4 }), blok(11, 13, 8, D2, 12.4, -2, -3), cati(12, 9, 5, 8, mavi, 12.4, 11.2, -3, 0, { sacakRenk: 0xf3ead8, sacak: .4 }));
    l.push(pencere(5, 2.5, 1.1, 2.8, cam, 0, 8.6, 2.55, 0, .75, 0xc8b89e), pencere(3, 2.6, 1, 2.2, cam, -12.6, 5.6, .05, 0, .75, 0xc8b89e), pencere(3, 2.6, 1, 2.2, cam, 13, 6, 1.05, 0, .75, 0xc8b89e)); for (const x of [-5, 0, 5]) l.push(T([levha([[-1.3, 0], [1.3, 0], [1.3, 1.6], [0, 3.6], [-1.3, 1.6]], 2, 0xf3ead8), pano(.9, 1.7, cam, 0, .3, 1.06, 0, .75)], x, 14, 2));
    // ön sur, kapı ve hendek köprüsü
    for (const s of [-1, 1]) l.push(blok(12.8, 8, 2, D1, s * 11.8, -2, 7), mazgal([s * 11.8 - 6, 7.6], [s * 11.8 + 6, 7.6], 6, 0xf3ead8, 1.7, .95, 1, .7), pencere(3, 3.6, .5, 1.6, cam, s * 11.4, 2.4, 8.06, 0, .7), blok(2, 8, 11, D1, s * 19.4, -2, -2), mazgal([s * 19.8, 2], [s * 19.8, -7], 6, 0xf3ead8, 1.7, .95, 1, .7)); l.push(blok(7.6, 10.5, 2.6, D2, 0, -2, 9), mazgal([-3, 10], [3, 10], 8.5, 0xf3ead8, 1.6, .9, 1, .7), pano(4.6, 6, 0xb09c80, 0, 0, 10.36, 0, .7), pano(3.6, 5.2, 0x4a2f1e, 0, 0, 10.42, 0, .7), ...[-.9, 0, .9].map(x => pano(.1, 4.8, 0x2a1a10, x, 0, 10.48)), pano(1, 1, 0xe0b040, 0, 6.6, 10.4, 0, .5), blok(4.4, .4, 11, [0x7a5636, 0xa87c50], 0, 0, 15.8, 0, 1, true));
    for (const s of [-1, 1]) l.push(cubuk([s * 2, 5.2, 10.5], [s * 2, .5, 20], .07, 0x444444, 3), boru(.07, .05, 3.4, 0x33363c, s * 3.4, 0, 20.5, 5), kure(.32, parlak(0xffe2a0, 2), s * 3.4, 3.5, 20.5, 1, 1.2, 1, 6, 4)); for (const [x, y, z, r] of [[-19, 19.8, 4, 0xe85c3c], [19, 20.4, 4.6, 0xf5b83d], [0, 44, -4, 0xe85c3c]]) l.push(pano(1.7, .8, r, x + .85, y + 1, z), pano(1.7, .8, r, x + .85, y + 1, z, PI));
    for (const [x, z, h] of [[-22, 12, 4], [-15, 13, 3.4], [15, 13, 3.4], [22, 12, 4], [-9, 15, 2.6], [9, 15, 2.6]]) l.push(agac('servi', x, 0, z, h * 1.5, x)); return bitir(l, { kir: .16, ton: .035 });
  }, isik: [[-4.6, 5, 11, IS], [4.6, 5, 11, IS], [0, 10, 3.4, 0xffb860], [-12.6, 7, 1, 0xffb860], [13, 7, 2, 0xffb860], [0, 28.5, 0, 0xffd080], [-7.2, 21, 2, 0xffd080], [7.6, 23, 1, 0xffd080], [-19, 12.5, 7.4, IS], [19, 13, 8, IS], [-3.4, 3.5, 20.5, IS], [3.4, 3.5, 20.5, IS]] };

  /* ---------- 27 Gaziantep: Gaziantep Kalesi ---------- */
  S.gaziantep = { r: 90, h: 71.5, yer: 'ufuk', kur() {
    const l = [], N = G(27), R = rastgele(27), A = P2(0xd0a060, 1.7), C = 0xe6cfa2, H = 34, rx = 50, rz = 42;
    l.push(kutle({ nu: 40, nv: 5, nc: 1, rx: 50, rz: 42, duz: .45, ust: () => H, yar: (a, t) => 1.44 - .44 * pow(t, .85) + (N.fbm(cos(a) * 3, sin(a) * 3 + t, 3) - .5) * .12 * (1 - t), renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .07, y * .09 + z * .07, 4); kar2(k, 0x9a8658, 0xd0ba84, n * 1.5 - .2); if (n > .54) k.lerp(K1.set(0x6d7a44), .5); if (y > 21) k.lerp(K1.set(0xc9b184), .6); } }));
    // on iki burçlu çember sur
    const n = 12, p = []; for (let i = 0; i <= n * 2; i++) { const a = i / n * PI + .13; p.push([cos(a) * rx * .99, sin(a) * rz * .99]); } l.push(sur(p, 12, 3, [A, C], H - 3, { m: 6.4, mw: 3, mh: 1.7 }));
    for (let i = 0; i < n * 2; i += 2) { const [x, z] = p[i], b = i % 4 ? 0 : 1; l.push(burc(5.3, 19 + b * 2, [A, C], x * 1.02, H - 7, z * 1.02, { n: 10, m: z > -12 ? 6 : 0, mh: 1.7 })); if (z > -12) { const a = atan2(x, z); l.push(pano(1.1, 2.6, SICAK, x * 1.02 + sin(a) * 5.25, H + 4, z * 1.02 + cos(a) * 5.25, a)); } }
    l.push(blok(26, 15, 15, [A, 0xd9c196], -8, H - 1, -6), blok(13, 21, 12, [A, C], 14, H - 1, -8), mazgal([7.6, -2.4], [20.4, -2.4], H + 20, C, 3, 1.6, 1.6, 1), pencere(5, 4.6, 1.5, 3, SICAK, -8, H + 9, 1.6, 0, .5), kubbe(5, [0x8f8a80, 0xc9c2b2], -14, H + 14, -6, .8, 12, 4), bayrak(14, H + 19, -8, 17, 11));
    // kapı kulesi ve taş kemerli köprü (öndeki yamaçtan yola iner)
    const kx = 27, kz = 40; l.push(T([blok(12, 28, 10, [A, C], 0, -3, 0), mazgal([-5.4, 4.6], [5.4, 4.6], 25, C, 2.8, 1.5, 1.6, 1), pano(5, 8, 0xc4ac80, 0, 14, 5.08, 0, .6), pano(3.6, 6.6, 0x2a2018, 0, 14, 5.16, 0, .6), pencere(2, 4, 1, 2.4, SICAK, 0, 23 - 2.6, 5.06)], kx, 12, kz, .55));
    { const u = [[-18, 13], [18, 26]]; l.push(T([duvar(36, 0, 6, [P2(0xc89a5c, 1.4), 0xdcc598], [[-13, -3, 6, 10, .55], [-4.5, -3, 7, 15, .55], [4.5, -3, 7, 18, .55], [13, -3, 6, 21, .55]], { alt: -3, ust: u, ic: 0x5b4a36, n: 6 }), ...[-1, 1].map(s => levha([[-18, 13], [18, 26], [18, 27.5], [-18, 14.5]], .7, C, 0, 0, s * 2.9))], 39, 0, 59.6, PI / 2 + .55)); }
    for (let i = 0; i < 17; i++) { const a = PI * (-.06 + 1.12 * R()), x = cos(a) * 78, z = sin(a) * (70 + R() * 6); if (x > 14 && x < 56 && z > 30) continue; l.push(T([blok(6 + R() * 2, 7.5, 5, [0xb8a27a, 0xe4cfa6], 0, -2, 0), pencere(2, 2.8, 1.1, 1.8, i % 3 ? SICAK : 0x3f342a, 0, 2, 2.55)], x, 0, z, PI / 2 - a)); }
    return bitir(l, { kir: .1 });
  }, isik: [] };
  S.gaziantep.isik = [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = (i - .2) / 6.6 * PI; return [cos(a) * 58, 26, sin(a) * 50, 0xffb050]; }), [-8, 45, 3, 0xffc070], [14, 70, -8, 0xff5040]];

  /* ---------- 28 Giresun: Giresun Adası ---------- */
  S.giresun = { r: 75.4, h: 34.8, yer: 'ufuk', kur() {
    const l = [], N = G(28), R = rastgele(28), ust = (x, z) => 13 + 9 * exp(-((x + 14) ** 2) / 900 - z * z / 700) + (N.fbm(x * .05, z * .05, 3) - .5) * 7;
    l.push(kutle({ nu: 46, nv: 4, nc: 3, rx: 58, rz: 33, bicim: .95, odak: .3, duz: .65, ust, yar: (a, t) => 1.12 - .14 * t + (N.fbm(cos(a) * 1.6 + 4, sin(a) * 1.6, 3) - .5) * .36 + (N.sirt(cos(a) * 5, sin(a) * 5 + t, 3) - .55) * .12, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .09, z * .09 + y * .1, 3); if (ny > .66 && y > 7) kar2(k, 0x3f6b30, 0x7fa648, n * 1.5 - .25); else { kar2(k, 0x4d4642, 0x9c8f7e, n * 1.6 - .3); if (y < 2) k.lerp(K1.set(0x2f3a34), .6); } } }));
    l.push(yuzey(36, 1, (u, v) => { const a = u * TUR, r = 1.12 + (N.fbm(cos(a) * 1.6 + 4, sin(a) * 1.6, 3) - .5) * .36 + v * -.04 + .05 + .03 * sin(a * 13); return [cos(a) * 58 * (v ? r - .12 : r), v ? .9 : .3, sin(a) * -33 * (v ? r - .1 : r)]; }, 0xeaf6f6, 0)); // köpüklü kıyı
    // sık koru: yapraklılar ve defne kümeleri
    const ag = []; for (let i = 0; i < 260 && ag.length < 38; i++) { const x = -48 + R() * 96, z = -24 + R() * 48; if ((x / 52) ** 2 + (z / 28) ** 2 > 1 || (x > 8 && x < 38 && z > -6)) continue; if (ag.some(q => hypot(q[0] - x, q[1] - z) < 5.4)) continue; ag.push([x, z]); const r = 3.6 + R() * 2.6, y = ust(x, z), c = [[0x2f5a2c, 0x6a9a40], [0x386a34, 0x86ae4c], [0x2a5236, 0x5a8f4a]][ag.length % 3]; l.push(boru(.5, .4, r + 3, 0x5b4632, x, y - 2, z, 4, { kap: false }), kaya(r, c, x, y + r * 1.15, z, 1, .92, 1, i, ag.length % 4 ? 0 : 1, .35)); }
    // kale kalıntısı: yarım kule ve sur
    const y = ust(22, 6) - 1, A = 0x7d7264, C = 0xc9bca2; l.push(burc(5, 15, [A, C], 14, y - 2, 6, { n: 12, m: 9 }), pano(1.4, 3.2, 0x2f2823, 14.6, y + 6, 11, .1, .5), levha([[-9, -2], [9, -2], [9, 4], [6, 4.6], [5, 7.4], [1, 6.4], [-2, 8.6], [-9, 9]], 2, [A, C], 27, y, 7), levha([[-6, -2], [6, -2], [6, 3], [2, 5.5], [-6, 7]], 2, [A, C], 35, y, 1, PI / 2), pano(2.6, 4.4, 0x2f2823, 24, y, 8.08, 0, .5));
    for (const [x, z, r] of [[-64, 9, 4], [60, 14, 4.6], [52, 24, 3], [-46, 29, 3.4], [8, 38, 3]]) l.push(kaya(r, [0x3d3a38, 0x9a8f80], x, .4, z, 1.4, .8, 1, x, 1, .35));
    return bitir(l, { kir: 0, ton: .05 });
  }, isik: [] };

  /* ---------- 29 Gümüşhane: Karaca Mağarası ---------- */
  S.gumushane = { r: 26, h: 26.6, yer: 'orta', kur() {
    const l = [], N = G(29), R = rastgele(29), ust = (x, z) => 16.5 + 5 * cos(x * .1 - .3) + (N.fbm(x * .13, z * .13, 3) - .5) * 6, W = 12.6, H = 13.5;
    const oyuk = (X, Y) => { const e = kis(1 - pow(abs(X) / W, 2.6)) * kis(1 - pow(max(0, Y) / (H + (N.fbm(X * .3, 4, 2) - .5) * 5), 2.6)); return e > 0 ? pow(e, .32) * 13.5 : 0; };
    // önü açık kaya kubbesi: mağaranın kesiti
    const g = kutle({ nu: 58, nv: 11, nc: 2, rx: 23.5, rz: 14, bicim: .85, odak: .5, duz: .7, ust, yar: (a, t) => 1.02 - .1 * t + (N.sirt(cos(a) * 2.6 + 1, sin(a) * 2 + t, 3) - .55) * .2, renk: 0xffffff }), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) - oyuk(p.getX(i), p.getY(i)) * yum(0, 7, p.getZ(i)));
    const d = duzle(g); l.push(B(d, (k, x, y, z, nx, ny) => { const ic = oyuk(x, y) > 2 && z > -4 && z < 11, n = N.fbm(x * .28, y * .3 + z * .1, 3); if (ic) kar2(k, 0xa8623a, 0xf2c890, n * 1.7 - .3).multiplyScalar(1.25); else { kar2(k, 0x6f6a60, 0xb3aa98, n * 1.6 - .25); if (ny > .55) kar2(k, 0x4a7034, 0x7ea04a, n * 1.3); } }));
    // sarkıt, dikit, sütun ve perde oluşumları
    const ton = [[0xc07a48, 0xffe2b4], [0xb8866a, 0xfff2dc], [0xa85c3c, 0xf4b878], [0xc8a890, 0xffffff]], ren = i => (k, x, y, z) => kar2(k, ...ton[i % 4], N.fbm(x * 1.4, y * 1.1, 3) * 1.5 - .15 + (floor(y * 2.2) & 1) * .1).multiplyScalar(1.25);
    const tavan = x => H * pow(1 - pow(abs(x) / W, 2.6), 1 / 2.6) - .3;
    for (let i = 0; i < 30; i++) { const x = (R() - .5) * W * 1.75, z = 1 + R() * 8.6, y = tavan(x) + .5, h = (1.4 + R() * 3.8) * (1 - .3 * abs(x) / W), r = .3 + R() * .35; l.push(hortum([[x, y + .8, z, r * 1.5], [x, y - h * .25, z, r], [x + .05, y - h * .6, z, r * .55], [x, y - h, z, .04]], 6, ren(i), false, .8)); }
    for (let i = 0; i < 17; i++) { const x = (R() - .5) * W * 1.7, z = 2.4 + R() * 8, h = 1 + R() * 3, r = .45 + R() * .5; l.push(hortum([[x, -.4, z, r * 1.7], [x, h * .3, z, r], [x, h * .7, z, r * .75], [x, h, z, .12]], 7, ren(i + 1), true, .8)); }
    for (const [x, z, r] of [[-8.2, 4, 1.1], [-3.2, 2.4, 1.4], [4, 3, 1.25], [8.6, 5, 1], [.8, 1, .9]]) { const y = tavan(x) + .8, q = []; for (let j = 0; j <= 9; j++) q.push([x + sin(j * 2.1 + x) * .12, -.4 + y * j / 9, z, r * (.62 + .75 * pow(abs(j / 4.5 - 1), 2) + (j % 2) * .14)]); l.push(hortum(q, 9, ren(round(x + 9)), false, .75)); }
    // basamaklı küçük havuzlar, gezi yolu ve dip aydınlatması
    for (const [x, z, r, y] of [[-5.6, 9, 2.3, .5], [-2.4, 10.4, 1.8, .25], [5.8, 9.2, 2.2, .45]]) l.push(boru(r * .92, r, .7, [0xb87e50, 0xffe8c4], x, y - .35, z, 11, { kap: false }), B(new THREE.CircleGeometry(r * .92, 11).rotateX(-PI / 2), P2(0x3fb0b8, 1.3), x, y + .24, z));
    l.push(blok(22, 2.2, 10, [0x7a5a44, 0xb58a64], 0, -2, 7.4), blok(2.2, .25, 12, 0x9a7650, 1.2, .3, 8.6, .12, 1, true)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) l.push(boru(.06, .06, 1.2, 0x5a4432, 1.2 + s * 1 + (i - 2) * .3, .4, 4 + i * 2.4, 4)); for (const s of [-1, 1]) l.push(cubuk([1.2 + s - .62, 1.55, 3.8], [1.2 + s + .62, 1.55, 13.8], .06, 0x5a4432));
    for (const x of [-9.6, -4.4, 3, 8]) l.push(blok(.6, .3, .5, parlak(0xffb060, 2), x, .2, 8.2)); for (const [x, z, h] of [[-19, 4, 7], [19.5, 3, 8], [-13, -8, 6], [12, -7, 7]]) l.push(agac('cam', x, abs(x) > 16 ? 0 : ust(x, z) - .5, abs(x) > 16 ? z + 9 : z, h, x));
    return bitir(l, { kir: 0, ton: .05 });
  }, isik: [[-9.6, .8, 8.4, 0xffa050], [-4.4, .8, 8.4, 0xffb868], [3, .8, 8.4, 0xffa050], [8, .8, 8.4, 0xffb868]] };

  /* ---------- 30 Hakkari: Cilo Dağları ---------- */
  S.hakkari = { r: 140, h: 120, yer: 'ufuk', kur() {
    const N = G(30), D = [[-62, -14, 84, 50], [-26, -20, 112, 46], [8, -30, 98, 40], [40, -16, 118, 48], [78, -8, 82, 46], [-94, 6, 50, 38], [106, 8, 48, 32]];
    const f = (x, z, u) => { const n = N.sirt(x * .026 + 2, z * .026 + 5, 5), m = N.sirt(x * .07, z * .07 + 3, 3); let y = (n - .25) * 26; for (const [a, b, h, r] of D) { const q = abs(x - a) * .9 + abs(z - b) * .55, d = hypot((x - a), (z - b) * .72) * .6 + q * .5; y = max(y, h * pow(kis(1 - d / (r * 1.45)), 1.18) * (.72 + n * .42) + (m - .5) * 14 * kis(1 - d / r)); } return max(y, 1.2) * (1 - pow(u, 14)) - pow(u, 14); };
    return bitir([siradag({ R: 139.5, n: 38, duz: .8, f, yuz: true, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .06, z * .06 + y * .03, 4); kar2(k, 0x4a4a52, 0x8f8c8c, n * 1.7 - .35 + ny * .15); const vadi = N.sirt(x * .026 + 2, z * .026 + 5, 5), s = ny > .56 + (n - .5) * .5 - y * .0016 || y < 16 && n > .4; if (s) { k.set(ny > .7 ? 0xffffff : 0xdde8f6); if (vadi < .58 && y > 14 && y < 62) k.lerp(K1.set(0x9fd4ea), .75); } } })], { kir: 0, ton: .03 });
  }, isik: [] };

  /* ---------- 31 Hatay: Asi Su Dolabı ---------- */
  S.hatay = { r: 19.8, h: 19.6, yer: 'orta', kur() {
    const l = [], R = rastgele(31), T1 = [0xa08c6a, 0xdcc8a0], W = [0x5b3f28, 0x94683f], W2 = 0x7a5434, yc = 9, r = 8.4;
    // çark: iki yan çember, gergiler, kovalar
    const c = [], sek = 24; for (const z of [-.9, .9]) { for (const [q, e] of [[r, .24], [r * .72, .16]]) for (let i = 0; i < sek; i++) { const a = i / sek * TUR, b = (i + 1) / sek * TUR; c.push(cubuk([cos(a) * q, sin(a) * q, z], [cos(b) * q, sin(b) * q, z], e, i % 2 ? 0x8a6040 : 0x744e30)); } for (let i = 0; i < 16; i++) { const a = i / 16 * TUR, s = .5; c.push(cubuk([cos(a + s) * 1.1, sin(a + s) * 1.1, z], [cos(a) * r, sin(a) * r, z], .12, i % 2 ? 0x94683f : W2)); } }
    for (let i = 0; i < sek; i++) { const a = i / sek * TUR; c.push(T([blok(.95, .7, 1.7, W, 0, -.1, 0, 0, [1.15, 1], true)], cos(a) * (r + .25), sin(a) * (r + .25), 0, 0, 1, a + .35), cubuk([cos(a) * r * .72, sin(a) * r * .72, -.9], [cos(a) * r * .72, sin(a) * r * .72, .9], .08, W2, 3)); c.push(T([blok(.12, 1.7, 1.9, 0xa87a4c, 0, 0, 0, 0, 1, true)], cos(a) * (r + .4), sin(a) * (r + .4), 0, 0, 1, a - PI / 2)); }
    c.push(B(new THREE.CylinderGeometry(.55, .55, 4.4, 10).rotateX(PI / 2), W2, 0, 0, 0), B(new THREE.CylinderGeometry(1.25, 1.25, 2.2, 10).rotateX(PI / 2), 0x8a6040, 0, 0, 0)); l.push(T(c, 0, yc, 0));
    // üçgen taş ayaklar ve kemerli su yolu
    l.push(levha([[-5.2, -2], [5.2, -2], [3.4, 3.4], [1.2, 9.1], [-1.2, 9.1], [-3.4, 3.4]], 1.5, T1, 0, 0, -2.4), levha([[-3.6, -2], [3.6, -2], [2.2, 3.4], [.9, 8.6], [-.9, 8.6], [-2.2, 3.4]], 1, T1, 0, 0, 2.1), blok(1.8, .5, 1.2, 0xe4d4b0, 0, 8.5, 2.1, 0, 1, true)); for (let j = 0; j < 7; j++) l.push(pano(2.2 + (6 - j) * .42, .06, 0x8d7a5b, 0, .8 + j * 1.05, 2.63));
    l.push(duvar(16, 17.2, 2.2, T1, [[-4.8, -2, 4.2, 9.8, .6], [1.2, -2, 4.6, 11.4, .6], [-4.8, 10.4, 2.6, 4.2, .5], [1.2, 11.4, 2.6, 3.6, .5]], { alt: -2, ic: 0x6d5a42, x: -10.6, z: -3.3 }), blok(17, .5, 2.7, 0xe4d4b0, -10.6, 17.2, -3.3, 0, 1, true), blok(16.6, .6, .4, 0xd6c39c, -10.6, 17.7, -2.3), pano(16, 1.6, 0x4fb0c0, -10.6, 17.75, -2.4, 0, 0, -PI / 2), halka(-15.4, -2, 4.2, 9.8, .6, .5, 0xeaddbd, -2.12), halka(-9.4, -2, 4.6, 11.4, .6, .5, 0xeaddbd, -2.12)); for (let i = 0; i < 46; i++) { const x = -18 + R() * 15, y = 1 + R() * 15; if ([[-15.4, 2.6, 8.6], [-9.4, 2.8, 10.2]].some(([a, w, h]) => abs(x - a) < w + .4 && y < h) || [[-15.4, 10, 15], [-9.4, 11, 15.6]].some(([a, h0, h1]) => abs(x - a) < 2 && y > h0 && y < h1)) continue; l.push(pano(1, .45, [0xbca47c, 0xe8d8b4][i & 1], x, y, -2.13)); }
    // dökülen su ve ırmak
    l.push(selale(1.2, 1.6, [[-3, 17.3, -1.2], [-3.4, 16.6, -.9], [-3.6, 11, -.8]], 31, 3), selale(1.8, 1.2, [[-7.6, 13, .3], [-8.4, 9, .4], [-8.6, .7, .5]], 32, 3));
    l.push(yuzey(22, 3, (u, v) => { const x = lerp(-18, 18, u); return [x, v === 0 || v === 1 ? -1 : .45, lerp(min(7, sqrt(19 * 19 - x * x)), -1.4, v)]; }, (k, x, y, z) => kar2(k, 0x3d7f74, 0x9ad0bc, G(31).fbm(x * .22, z * .8, 3) * 1.4 - .2), .1)); for (let i = 0; i < 9; i++) l.push(kopuk(.35 + R() * .4, -8.6 + R() * 9, .5, .3 + R() * 2.4, i)); for (const s of [[-13, 7.6, .9], [9, 7.4, 1], [13, 6.2, .8], [-5, 8.2, .7]]) l.push(kaya(s[2], [0x7a6c56, 0xb8a888], s[0], .1, s[1], 1.4, .8, 1, s[0], 1));
    for (const [x, z, h] of [[12, -6, 8], [15, -1.5, 6.4], [8.4, -8, 7]]) l.push(agac('yaprak', x, 0, z, h, x)); return bitir(l, { kir: .18, ton: .06 });
  }, isik: [] };

  /* ---------- 32 Isparta: Isparta Gülü ---------- */
  S.isparta = { r: 7.6, h: 13, yer: 'yakin', kur() {
    const l = [], N = G(32), R = rastgele(32), y0 = 7.9;
    // taç yapraklar: içten dışa açılan, ucu dışa kıvrık parçalar
    const yaprak = (a, r, h, ac, w, t) => { const g = yuzey(4, 5, (u, v) => { const e = u * 2 - 1, q = a + e * w * (.42 + .58 * sin(PI * min(1, v * .72 + .16))), R0 = r * (.28 + .72 * pow(v, .62)) + ac * v * v * v * 1.25, y = h * (v - .34 * ac * v * v * v * v * .8) * (1 - .1 * e * e * v * v) + N.perlin(e * 2 + t, v * 2 + t) * .14; const uc = v > .9 ? .16 * ac * (1 - e * e) : 0; return [sin(q) * (R0 + uc), y, cos(q) * (R0 + uc)]; }, (k, x, y, z) => { const v = kis(y / h); kar2(k, 0xc02868, 0xff9cc0, pow(v, 1.4) * 1.1 + (N.fbm(x + t, z + y, 2) - .5) * .5); if (v > .86) k.lerp(K1.set(0xffd0e0), .55); }, .15);
      const p = g.clone(), P = p.attributes.position.array, M = p.attributes.normal.array, C = p.attributes.color.array; for (let i = 0; i < P.length; i += 9) for (let e = 0; e < 3; e++) for (const A of [P, M, C]) { const q = A[i + 3 + e]; A[i + 3 + e] = A[i + 6 + e]; A[i + 6 + e] = q; } for (let i = 0; i < M.length; i++) M[i] *= -1; for (let i = 0; i < C.length; i++) C[i] *= .78; return [g, p]; };
    const bas = []; let t = 0; for (const [n, r, h, ac, w] of [[3, .62, 3.35, 0, 1.3], [4, 1.2, 3.55, .12, 1.1], [5, 1.85, 3.5, .3, .92], [6, 2.45, 3.2, .62, .8], [6, 2.95, 2.6, 1.05, .8]]) for (let i = 0; i < n; i++) bas.push(yaprak(i / n * TUR + t * .37 + n, r, h, ac, w, t++));
    bas.push(koni(.5, 1.2, [0x8a1c4c, 0xd84a80], 0, 1.9, 0, 6), kure(1.3, [0x3f6b2c, 0x6f9c42], 0, -.1, 0, 1, .7, 1, 9, 5));
    const yesil = (x, y, z, ry, L, w, e) => { const o = f => yuzey(3, 5, (u, v) => { const q = (u * 2 - 1) * f, s = w * pow(sin(PI * pow(v, .75)), .8); return [q * s, e * sin(v * 2.4) * L * .4 - abs(q) * -s * .22, v * L]; }, (k, X, Y, Z) => kar2(k, 0x2f5f28, 0x6fa043, abs(X) / w + Z / L * .3), .3); return T([o(-1), o(1)], x, y, z, ry); };
    for (let i = 0; i < 5; i++) bas.push(yesil(0, -.4, 0, i / 5 * TUR + .3, 3.5, .5, -.3)); // çanak yapraklar
    l.push(T(bas, 0, y0, .1, 0, 1.28, -.06, .5));
    l.push(hortum([[0, .6, 0, .55], [.25, 3, .1, .42], [-.15, 5.4, .05, .36], [0, y0 - .4, 0, .46]], 9, [0x35602c, 0x5a8a3a])); for (let i = 0; i < 7; i++) { const a = i * 2.4; l.push(T([koni(.17, .6, 0x8a4a34, 0, 0, 0, 5)], sin(a) * .32, 1.8 + i * .75, cos(a) * .32, a, 1, 0, 1.2)); }
    l.push(yesil(.2, 4.2, .2, 1.35, 4.2, 1.15, .5), yesil(-.1, 5.2, .1, -1.5, 3.9, 1.05, .55), yesil(.1, 2.9, .2, .1, 3.2, .9, .4), yesil(-.2, 3.2, 0, -2.5, 3.4, .95, .5));
    // kaide ve gül tarhı
    l.push(boru(3.4, 3, 1, [0xb8ad98, 0xe8dfcc], 0, .1, 0, 8, { duz: true }), boru(7.4, 7.2, 2.4, [0xa89c86, 0xd8ccb4], 0, -2, 0, 20, { kapRenk: 0x5a4632 }), boru(7.6, 7.6, .22, 0xf0e8d6, 0, .32, 0, 20, { kap: false }));
    for (let i = 0; i < 20; i++) { const a = i / 20 * TUR, r = 5.4 + (i % 2) * .9, x = sin(a) * r, z = cos(a) * r; l.push(kaya(.95, [0x2f5a28, 0x5f9040], x, 1, z, 1, .85, 1, i, 0, .3)); for (let j = 0; j < 3; j++) { const b = R() * TUR; l.push(kure(.24 + R() * .1, [0xd84a86, 0xffa8c8], x + cos(b) * .62, 1.45 + R() * .45, z + sin(b) * .62, 1, .8, 1, 5, 3)); } }
    return bitir(l, { kir: .1, ton: .03 });
  }, isik: [] };

  /* ---------- 33 Mersin: Kızkalesi ---------- */
  S.mersin = { r: 64, h: 34.3, yer: 'ufuk', kur() {
    const l = [], N = G(33), A = 0xb09468, C = 0xf0ddb2, y = 2.2;
    l.push(kutle({ nu: 44, nv: 2, nc: 2, rx: 53, rz: 34, duz: .7, ust: (x, z) => 2.6 + (N.fbm(x * .1, z * .1, 3) - .5) * 1.6, yar: (a, t) => 1.12 - .06 * t + (N.fbm(cos(a) * 2, sin(a) * 2, 3) - .5) * .28, renk: (k, x, y, z, nx, ny) => { kar2(k, 0x8f8062, 0xd8c69c, N.fbm(x * .1, z * .1, 3) * 1.5 - .2); if (y < 1) k.lerp(K1.set(0x55604c), .6); } }));
    l.push(yuzey(40, 1, (u, v) => { const a = -u * TUR, s = .04 * sin(a * 9), r = v ? 1.02 : 1.17 + s; return [cos(a) * 53 * r, v ? .8 : .35, sin(a) * 34 * r]; }, 0xd8f2f2, 0));
    // dış sur: çokgen plan, sekiz farklı kule
    const p = [[-46, 6], [-36, 21], [-14, 26], [10, 27], [33, 21], [45, 5], [36, -18], [4, -25], [-30, -20], [-46, 6]]; l.push(sur(p, 12, 2.6, [A, C], y, { m: 3.8, mw: 2.1, mh: 1.6 }));
    for (const [i, r, h, n] of [[0, 6, 19, 12], [1, 4.6, 16, 4], [2, 5, 18, 12], [3, 5.6, 22, 4], [4, 4.8, 17, 12], [5, 6.4, 25, 12], [6, 5, 17, 4], [7, 5, 18, 12], [8, 5, 18, 4]]) { const [x, z] = p[i]; l.push(burc(r, h, [A, C], x, y - 2, z, { n, ry: n === 4 ? PI / 4 : 0, m: n === 4 ? 8 : 10, mh: 1.5, uc: .96 })); if (z > 0) { const a = atan2(x, z) * .6, R1 = n === 4 ? r * .72 : r; l.push(pano(.9, 2.6, 0x3a2f22, x + sin(n === 4 ? 0 : a) * R1, y + h * .5, z + cos(n === 4 ? 0 : a) * R1, n === 4 ? 0 : a)); } }
    for (const [x, z, ry] of [[-25, 23.6, -.22], [-2, 26.6, -.04], [21.6, 24, .26]]) for (const s of [-1, 0, 1]) l.push(pano(.7, 2.2, 0x4a3c2a, x + s * 5 * cos(ry), y + 5, z + 1.4 - s * 5 * sin(ry), ry)); l.push(pano(5.4, 8, 0xd8c294, -2, y, 28, -.04, .6), pano(3.6, 6.4, 0x2a2118, -2, y, 28.12, -.04, .6), blok(9, 1, 7, 0xc9b184, -2, 1, 31));
    // iç avlu yapıları: şapel, sarnıç, saray duvarları
    l.push(blok(20, 12, 10, [A, 0xe0cb9e], 12, y, -6), cati(21, 11, 3.4, 21, [0xb09468, 0xd6bf90], 12, y + 12, -6, 0, { sacak: 0, uc: 0xe0cb9e }), blok(15, 15, 11, [A, 0xe6d2a6], -18, y, -4), mazgal([-25, 1.2], [-11, 1.2], y + 15, C, 3, 1.6, 1.5, 1), pencere(3, 4, 1.4, 2.8, 0x3a2f22, -18, y + 10, 1.55, 0, .5), bayrak(45, y + 23, 5, 9, 6));
    for (const [x, z, h] of [[-4, 4, 11], [28, 2, 10], [-32, 4, 9]]) l.push(agac('palmiye', x, y + 1, z, h, x)); for (const [x, z, r] of [[-56, 18, 2.6], [54, 22, 3], [30, 38, 2.2], [-26, 39, 2.4]]) l.push(kaya(r, [0x6f6650, 0xc4b48c], x, .4, z, 1.5, .7, 1, x, 0, .35));
    return bitir(l, { kir: .12 });
  }, isik: [] };

  /* ---------- 34 İstanbul: Galata Kulesi ---------- */
  S.istanbul = { r: 27, h: 69, yer: 'orta', kur() {
    const l = [], R = rastgele(34), A = P2(0xb89468, 1.75), C = 0xe0cba8, n = 28, izl = [0xb39a78, 0xd8c4a2, 0x9f8a6c, 0xcdb692], cam = parlak(0xffcf80, 2), gol = 0x3a3028;
    l.push(boru(8.9, 8.5, 5, [0x8f7a5c, 0xc4aa80], 0, -2, 0, n), boru(8.6, 8.15, 34, [A, C], 0, 2.6, 0, n, { kap: false, kat: 2 }), tasIziYuvar(R, 230, 8.62, 8.17, 33, izl, 0, 3, 0, 1.3, .55));
    for (const [y, r, h] of [[3, 8.95, .5], [15.6, 8.72, .45], [27.4, 8.6, .45], [36.2, 8.75, .7]]) l.push(boru(r, r, h, 0xeadbbd, 0, y, 0, n, { kap: true }));
    // gövde pencereleri: sıra sıra küçük kemerler
    for (const [y, m, w, h] of [[9.5, 7, .75, 1.6], [19, 9, .9, 2], [23.4, 9, .7, 1.4], [31, 12, 1.15, 2.6]]) for (let i = 0; i < m; i++) { const a = i / m * TUR + .1, r = 8.6 - y * .012 + .12; l.push(pano(w * 1.6, h * 1.25, 0xeadbbd, sin(a) * r, y - .15, cos(a) * r, a, .5), pano(w, h, i % 3 ? cam : gol, sin(a) * (r + .06), y, cos(a) * (r + .06), a, .5)); }
    // iki galeri katı: büyük kemerli pencereler, balkon korkuluğu
    l.push(boru(8.2, 8.9, 1.1, [0xc9b28a, 0xeadbbd], 0, 36.9, 0, n), boru(7.75, 7.75, 7, [P2(0xd8b888, 1.4), C], 0, 38, 0, n, { kap: false })); for (let i = 0; i < 14; i++) { const a = i / 14 * TUR + .1; l.push(pano(2.5, 5.2, 0xf2e6cc, sin(a) * 7.8, 38.7, cos(a) * 7.8, a, .5), pano(1.75, 4.5, cam, sin(a) * 7.88, 38.9, cos(a) * 7.88, a, .5), pano(.12, 4.3, 0x6b5638, sin(a) * 7.95, 38.9, cos(a) * 7.95, a)); }
    l.push(boru(7.9, 9.3, .9, [0xc9b28a, 0xf2e6cc], 0, 45, 0, n), boru(9.2, 9.2, .16, 0x4a4440, 0, 47.1, 0, n, { kap: false }), boru(9.2, 9.2, .12, 0x4a4440, 0, 46.5, 0, n, { kap: false })); for (let i = 0; i < 28; i++) { const a = i / 28 * TUR; l.push(blok(.12, 1.3, .12, 0x4a4440, sin(a) * 9.2, 45.9, cos(a) * 9.2, a)); }
    l.push(boru(7, 7, 4.4, [P2(0xd8b888, 1.4), C], 0, 45.8, 0, n, { kap: false })); for (let i = 0; i < 14; i++) { const a = i / 14 * TUR + .1; l.push(pano(1.5, 2.7, 0xf2e6cc, sin(a) * 7.06, 46.5, cos(a) * 7.06, a, .5), pano(1, 2.2, cam, sin(a) * 7.14, 46.7, cos(a) * 7.14, a, .5)); }
    // kurşun külah, fener ve alem
    l.push(boru(7.2, 7.9, .5, 0xf2e6cc, 0, 50.1, 0, n), koni(7.95, 13.6, (k, x, y, z) => { kar2(k, 0x4c5a6c, 0x7d8fa4, (y - 50) / 14); if (floor((atan2(x, z) + PI) / TUR * n + .5) % 2) k.multiplyScalar(.86); }, 0, 50.5, 0, n, { kat: 2 })); for (const a of [.45, 2, 3.6, 5.2]) l.push(T([blok(1.1, 1.3, 1.6, 0x5c6c80, 0, 0, 0), pano(.7, .9, cam, 0, .2, .85), cati(1.4, 1.8, .7, 1.4, 0x4c5a6c, 0, 1.3, 0, PI / 2, { sacak: 0 })], sin(a) * 5, 54, cos(a) * 5, a)); l.push(boru(.95, .85, 1.4, 0xe8dcc0, 0, 62.7, 0, 8), koni(1.15, 1.6, 0x4c5a6c, 0, 64.1, 0, 8), alem(0, 65.6, 0, 3.2));
    l.push(pano(2.6, 4.2, 0xf2e6cc, 0, 1.6, 8.95, 0, .5), pano(1.8, 3.4, 0x4a3020, 0, 1.6, 9.02, 0, .5)); for (let i = 0; i < 4; i++) l.push(blok(5 - i * .5, 1.9 + i * .4, 1, 0xb8a888, 0, -2, 12.4 - i));
    // çevredeki Galata evleri
    const ev = [0xd8a07c, 0xe8d0a0, 0xb8c4c4, 0xd89890, 0xe8dcc4, 0xc4b088]; [[-20, -8, 11, .5], [-21.5, 2, 9, 1.35], [-17, 12, 8, 2.0 - PI / 2], [18, -9, 12, -.5], [21, 1, 10, -1.3], [17.4, 11.6, 7.4, -.45], [-9, -19, 13, .2], [6, -20, 11, -.2]].forEach(([x, z, h, ry], i) => { const w = 7.4, k = floor(h / 3); l.push(T([blok(w, h + 2, 6.4, [0x8f8070, ev[i % 6]], 0, -2, 0), blok(w * .42, h * .62, 1, ev[(i + 2) % 6], 0, h * .3, 3.5, 0, 1, true), cati(w + .9, 7.4, 2, 3, 0xa5503a, 0, h + .2, 0), ...Array.from({ length: k }, (_, j) => pencere(4, 1.8, .85, 1.6, (i + j) % 3 ? SICAK : 0x3a3a44, 0, .9 + j * 2.9, j ? 4.06 : 3.26, 0, 0).filter((_, q) => !j || q === 1 || q === 2)), ...Array.from({ length: k - 1 }, (_, j) => [-1, 1].map(s => pano(.85, 1.6, (i + j + s) % 2 ? SICAK : 0x3a3a44, s * 2.75, 3.8 + j * 2.9, 3.26))).flat()], x, 0, z, ry)); });
    return bitir(l, { kir: .12, ton: .03 });
  }, isik: [[0, 68.4, 0, 0xffd080], ...[0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 7 * TUR; return [sin(a) * 9.4, 46, cos(a) * 9.4, 0xffb860]; }), ...[0, 1, 2, 3, 4].map(i => { const a = i / 5 * TUR + .3; return [sin(a) * 10, 3, cos(a) * 10, 0xffa850]; }), ...[-.8, .8].map(a => [sin(a) * 9, 32.5, cos(a) * 9, 0xffc878])] };

  /* ---------- 35 İzmir: Saat Kulesi ---------- */
  S.izmir = { r: 9, h: 26.4, yer: 'yakin', kur() {
    const l = [], A = P2(0xe0c49a, 1.35), C = 0xf6eedc, M = 0xfdf8ec, GR = 0x8e8a80, golge = 0x4a4038, cam = parlak(0xffd898, 1.8), sek = (r0, r1, h, renk, y, o = {}) => boru(r0, r1, h, renk, 0, y, 0, 8, { duz: true, ry: PI / 8, ...o }), CEV = [0, 1, 2, 3, 4, 5, 6, 7];
    for (const [r, y, h] of [[8.6, -2, 2.3], [8.1, .3, .3], [7.6, .6, .3], [7.1, .9, .3]]) l.push(sek(r, r, h, y % .6 ? 0xd8ceb8 : [0xa09684, 0xe6dcc6], y));
    // birinci kat: haç planlı gövde, at nalı kemerler
    const y1 = 1.2; l.push(blok(4.6, 6.2, 4.6, [A, C], 0, y1, 0)); for (const a of YON) { const s = sin(a), c = cos(a); l.push(T([duvar(3.6, 6.3, .7, [A, C], [[0, 0, 2, 4.6, .56]], { ic: 0xc8b490, n: 8 }), halka(0, 0, 2, 4.6, .56, .3, M, .38, 8), pano(1.9, 4.4, 0x7d6c56, 0, 0, -.3, 0, .56), pano(1, 2.6, cam, 0, .3, -.24, 0, .56), ...[-1.45, 1.45].map(x => sutun(.17, 5.2, M, x, 0, .6, { n: 5 })), pano(2.9, .5, 0xd8c4a0, 0, 5.2, .4), ...[-1, -.5, 0, .5, 1].map(x => pano(.28, .36, 0xa89272, x, 5.27, .46, 0, .5))], s * 2.7, y1, c * 2.7, a)); }
    // dört köşede üç sütunlu, kubbeli sebiller
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, q = [boru(1.75, 1.75, .35, 0xe6dcc6, 0, 0, 0, 12), boru(.85, 1, .8, [A, M], 0, .35, 0, 10, { kapRenk: P2(0x4fb8c8, 1.2) }), boru(.18, .1, .9, M, 0, 1, 0, 6), kure(.2, M, 0, 1.95, 0, 1, 1, 1, 6, 4)]; for (let j = 0; j < 6; j++) { const b = j / 6 * TUR; q.push(boru(.15, .12, 2.6, [0xe6d6c0, M], sin(b) * 1.4, .35, cos(b) * 1.4, 6, { kap: false }), blok(.42, .3, .42, M, sin(b) * 1.4, 2.95, cos(b) * 1.4, b, 1.2, true)); const e = b + PI / 6, r = 1.4 * cos(PI / 6); q.push(T(yaprakLevha([[-.71, 0], ...kemer(0, 0, .95, .68, .56, 6), [.71, 0], [.71, 1], [-.71, 1]], C), sin(e) * r, 3.2, cos(e) * r, e)); } q.push(boru(1.66, 1.72, .22, M, 0, 4.2, 0, 12, { kap: true }), kubbe(1.35, [0x8f9aa4, 0xc4ccd2], 0, 4.42, 0, 1.05, 10, 4), alem(0, 5.8, 0, .9)); l.push(T(q, sin(a) * 5.05, y1, cos(a) * 5.05, a)); }
    // balkonlu geçiş
    let y = y1 + 6.2; l.push(blok(5, .3, 5, M, 0, y, 0, 0, 1, true), sek(2.9, 3.15, .55, [C, M], y + .3)); const kork = (r, yy, h, m, renk = M) => { const q = []; q.push(sek(r, r, .14, renk, yy + h, { kap: false }), sek(r, r, .1, renk, yy, { kap: false })); for (let i = 0; i < m * 8; i++) { const e = floor(i / m) / 8 * TUR, t = ((i % m) + .5) / m * 2 - 1, R1 = r * cos(PI / 8), g = r * sin(PI / 8) * t; q.push(blok(.09, h, .09, renk, sin(e) * R1 + cos(e) * g, yy, cos(e) * R1 - sin(e) * g, e)); } return q; }; l.push(kork(3.05, y + .85, .8, 2)); y += .85;
    // ikinci kat: sekizgen, her yüzde ince sütunlu at nalı kemer
    const kat = (r, h, k, kw, kh, renk) => { l.push(sek(r, r * .97, h, renk, y, { kap: false })); for (const i of CEV) { const e = i / 8 * TUR, R1 = r * cos(PI / 8), f = e + PI / 8; l.push(boru(.13, .11, h, M, sin(f) * (r + .04), y, cos(f) * (r + .04), 6, { kap: false }), pano(kw * 1.45, kh * 1.16, M, sin(e) * (R1 + .04), y + (h - kh) * .42, cos(e) * (R1 + .04), e, .56), pano(kw, kh, i % 2 ? golge : k, sin(e) * (R1 + .1), y + (h - kh) * .42 + .06, cos(e) * (R1 + .1), e, .56)); } y += h; };
    kat(2.25, 4.6, cam, .82, 3.1, [A, C]); l.push(sek(2.3, 2.75, .5, [C, M], y)); y += .5; l.push(kork(2.62, y, .6, 1)); kat(1.95, 2.9, cam, .62, 1.8, [C, M]); l.push(sek(1.98, 2.3, .4, [C, M], y)); y += .4;
    // saat katı: dört kadran
    l.push(blok(3.3, 3, 3.3, [C, M], 0, y, 0)); for (const s of [-1, 1]) for (const c of [-1, 1]) l.push(boru(.24, .2, 3.1, M, s * 1.62, y, c * 1.62, 7), kubbe(.27, 0xb8c0c6, s * 1.62, y + 3.4, c * 1.62, 1.6, 7, 4)); for (const a of YON) { const s = sin(a), c = cos(a), d = (r, renk, o) => B(new THREE.CircleGeometry(r, 16), renk, s * (1.66 + o), y + 1.5, c * (1.66 + o), a); l.push(d(1.22, 0xc8a050, .03), d(1.06, parlak(0xfff6e0, 1.5), .08)); const q = []; for (let i = 0; i < 12; i++) { const b = i / 12 * TUR; q.push(T([pano(.07, .2, 0x2a2420, 0, .76, 0)], 0, 0, 0, 0, 1, -b)); } q.push(T([pano(.12, .62, 0x1a1614, 0, -.08, .02)], 0, 0, 0, 0, 1, .96), T([pano(.09, .88, 0x1a1614, 0, -.1, .03)], 0, 0, 0, 0, 1, -1.05)); l.push(T(q, s * 1.78, y + 1.5, c * 1.78, a)); }
    y += 3; l.push(blok(3.8, .4, 3.8, M, 0, y, 0, 0, 1, true)); y += .4; l.push(kork(1.75, y, .5, 1)); l.push(sek(1.2, 1.15, .3, C, y)); for (const i of CEV) { const f = i / 8 * TUR; l.push(boru(.11, .09, 1.9, M, sin(f) * 1.05, y + .3, cos(f) * 1.05, 6, { kap: false })); } l.push(boru(.6, .6, 1.9, cam, 0, y + .3, 0, 8, { kap: false })); y += 2.1; l.push(sek(1.3, 1.4, .3, M, y)); y += .3;
    const kb = []; for (let i = 0; i <= 8; i++) { const t = i / 8; kb.push(new THREE.Vector2(max(.02, 1.22 * (t < .25 ? 1 + .08 * sin(t * 4 * PI) : pow(cos((t - .25) / .75 * PI / 2), .8))), t * 2.1)); } l.push(B(new THREE.LatheGeometry(kb, 16), (k, x, Y, z) => { kar2(k, 0x74869a, 0xaebcc8, (Y - y) / 2.2); if (round((atan2(x, z) + PI) / TUR * 16) % 2) k.multiplyScalar(.8); }, 0, y, 0)); l.push(alem(0, y + 2, 0, 1.6));
    return T([bitir(l, { kir: .1, ton: .02, kh: 2 })], 0, 0, 0);
  }, isik: [[0, 5, 4.2, IS], [4.2, 5, 0, IS], [-4.2, 5, 0, IS], [3.6, 5, 3.6, 0xffc070], [-3.6, 5, 3.6, 0xffc070], [0, 10.4, 2.6, IS], [0, 18.4, 2.2, 0xfff0d0], [0, 22, 0, 0xffc870]] };

  /* ---------- 36 Kars: Ani Surları ---------- */
  S.kars = { r: 40, h: 18.7, yer: 'orta', kur() {
    const l = [], R = rastgele(36), N = G(36), A = 0x9a6448, C = 0xdca882, K = 0x5f3d30, izl = [0xb87a58, 0xe4b890, 0x8a5640, 0xcf9670, 0xa86c4e], KAR = 0xf4f8ff;
    const kule = (x, z, r, h, o = {}) => { const n = 18, y = o.yik ? null : h; l.push(boru(r * 1.1, r * 1.06, 3, [K, 0x8a5a42], x, -2, z, n, { kapRenk: KAR })); // yıkık tepe: dilimlere göre değişen yükseklik
      const uc = a => y ?? h * kis(.8 + .13 * cos(a * 2 + x) + (N.fbm(cos(a) * .9 + x, sin(a) * .9, 2) - .5) * .45, .55, 1); l.push(yuzey(n, 3, (u, v) => { const a = -u * TUR + PI / 2, q = r * lerp(1, .93, v); return [x + cos(a) * q, lerp(.8, uc(a), v), z + sin(a) * q]; }, (k, X, Y, Z) => { kar2(k, A, C, Y / h * .8 + (N.fbm(X * .4, Y * .5 + Z * .3, 3) - .5) * .8); }, .1), yuzey(n, 1, (u, v) => { const a = -u * TUR + PI / 2, q = r * .93 * (1 - v * .28); return [x + cos(a) * q, uc(a) + (v ? .1 : .02) + .12, z + sin(a) * q]; }, KAR, 0), B(new THREE.CircleGeometry(r * .7, n).rotateX(-PI / 2), 0x6b4a3a, x, o.yik ? h * .5 : h + .1, z));
      l.push(tasIziYuvar(R, 52, r, r * .94, h * (o.yik ? .6 : .92), izl, x, .9, z, 1.4, .62, -1.6, 1.6)); for (const t of o.kus || [.42]) l.push(boru(r * lerp(1, .93, t) + .12, r * lerp(1, .93, t) + .1, .5, K, x, .8 + (h - .8) * t, z, n, { kap: false }));
      if (!o.yik) for (let i = 0; i < 12; i++) { const a = i / 12 * TUR; l.push(blok(r * .3, 1.4, .7, [C, 0xe8bc98], x + sin(a) * r * .88, h, z + cos(a) * r * .88, a), blok(r * .32, .22, .8, KAR, x + sin(a) * r * .88, h + 1.4, z + cos(a) * r * .88, a)); } for (const a of [-.5, .5]) l.push(pano(.5, 1.7, 0x2a1c16, x + sin(a) * (r + .02), h * .6, z + cos(a) * (r + .02), a)); };
    const beden = (x0, x1, z, h, yik, kal = 3) => { const u = [], w = x1 - x0, m = 12; for (let i = 0; i <= m; i++) u.push([lerp(-w / 2, w / 2, i / m), h + (yik ? (N.fbm(i * .5 + x0, z, 3) - .5) * yik : 0)]); const X = (x0 + x1) / 2; l.push(levha([[-w / 2, -2], [w / 2, -2], ...[...u].reverse()], kal, [A, C], X, 0, z), levha([...u, ...[...u].reverse().map(q => [q[0], q[1] + .3])], kal + .25, KAR, X, 0, z), tasIzi(R, round(w * 3), w - 1, h * .82, izl, X, .2, z + kal / 2 + .01, 0, 1.4, .62), pano(w, .5, K, X, h * .42, z + kal / 2 + .06)); };
    // Aslanlı Kapı: ikiz yuvarlak kule arasında kemerli geçit
    beden(-16, -9, 0, 12, 0); beden(4, 11, 0, 12, 0); beden(-37, -24, 0, 10.5, 5); beden(19, 38, 0, 10, 6); beden(-31, 30, -10, 13.5, 4.5, 2.4); kule(-7.6, 1.4, 4.9, 17); kule(9, 1.4, 4.9, 16.4); kule(-20, 1.2, 4.7, 15, { yik: 1 }); kule(24, 1.4, 4.4, 14, { yik: 1, kus: [.3, .55] }); kule(34.4, .4, 4, 12, { yik: 1 });
    l.push(T([duvar(9, 13, 3.6, [A, C], [[0, -2, 4.8, 9.6, .56]], { alt: -2, ic: 0x4a2f24 }), halka(0, -2, 4.8, 9.6, .56, .75, 0xecc8a4, 1.86, 10), pano(8.9, .5, K, 0, 9, 1.86), blok(9.2, .3, 3.9, KAR, 0, 13, 0)], .7, 0, 1)); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) l.push(pano(.72, .72, (i + j) % 2 ? 0x4a2c22 : 0xf0c8a0, .7 + (i - 4) * .72, 9.9 + j * .72, 2.9)); // satranç bezeme
    l.push(T([pano(2.6, 1.5, 0xc48a66, 0, 0, 0), hortum([[-.8, .75, .05, .2], [0, .8, .1, .26], [.6, .85, .08, .24]], 6, 0xf0cca8), kure(.3, 0xf0cca8, .85, 1.1, .1, 1, 1, .6, 7, 5), ...[-.65, -.3, .3, .6].map(x => cubuk([x, .7, .08], [x, .12, .08], .08, 0xf0cca8)), cubuk([-.95, .8, .06], [-1.1, 1.35, .06], .06, 0xf0cca8)], -7.6 + .3, 9.6, 6.34));
    for (let i = 0; i < 16; i++) l.push(kaya(.6 + R() * .9, (k, x, y, z, nx, ny) => k.set(ny > .5 ? KAR : 0x9a6448), -34 + R() * 68, .1, 7 + R() * 6, 1.2, .8, 1, i, 0, .3)); return bitir(l, { kir: .1, ton: .04 });
  }, isik: [] };

  /* ---------- 37 Kastamonu: Horma Kanyonu Yolu ---------- */
  S.kastamonu = { r: 40, h: 48, yer: 'orta', kur() {
    const l = [], N = G(37), R = rastgele(37), ren0 = katman([0xa8a294, 0xc8c0ae, 0x948e80, 0xd8d0be, 0xb4ac9a], 6, 37, 5), ren = (k, x, y, z, nx, ny) => { ren0(k, x, y, z, nx, ny); if (ny > .62 && y > 20) kar2(k, 0x3f6a30, 0x78a04a, N.fbm(x * .2, z * .2, 3)); else if (N.fbm(x * .12, y * .1 + z * .1, 3) > .6) k.lerp(K1.set(0x55753c), .6); };
    const H = s => (x, z) => 34 + 5 * cos(x * .14 * s + 1) + (N.fbm(x * .12 + s, z * .12, 3) - .5) * 8, yar = s => (a, t) => 1 + (s * cos(a) < 0 ? .1 * (1 - t) - .05 : -.08 * t) + (N.sirt(cos(a) * 2.2 + s * 4, sin(a) * 2.2 + t * 1.3, 4) - .55) * .26;
    l.push(T([kutle({ nu: 38, nv: 9, nc: 2, rx: 14.6, rz: 17, bicim: .75, duz: .65, yuz: true, ust: H(1), yar: yar(1), renk: ren })], -20.5, 0, -6), T([kutle({ nu: 38, nv: 9, nc: 2, rx: 14.6, rz: 15, bicim: .75, duz: .65, yuz: true, ust: (x, z) => H(-1)(x, z) - 3, yar: yar(-1), renk: ren })], 20.5, 0, -9), T([kutle({ nu: 20, nv: 5, nc: 1, rx: 14, rz: 5, duz: .85, yuz: true, ust: (x, z) => 25 + x * .2, yar: a => 1 + (N.fbm(cos(a) * 2, sin(a) * 2, 2) - .5) * .4, renk: ren })], 0, 0, -21));
    // kanyon tabanında yeşil dere ve dipte çağlayan
    l.push(selale(3.2, 4.6, [[0, 25, -17.5], [0, 24, -15.6], [.4, 13, -14.4], [0, .8, -13]], 37, 6), yuzey(6, 14, (u, v) => { const z = lerp(27, -15, v), w = lerp(8.5, 4.4, yum(0, .5, v)); return [(u * 2 - 1) * w + sin(z * .16) * 1.4, u === 0 || u === 1 ? -1 : .55, z]; }, (k, x, y, z) => kar2(k, 0x2f8f80, 0xb4e4d4, N.fbm(x * .3, z * .16, 3) * 1.4 - .25 + yum(-9, -14, z) * .6), .15));
    for (let i = 0; i < 8; i++) l.push(kopuk(.7 + R() * .8, -2.6 + R() * 5.2, .5, -12.6 + R() * 2, i)); for (let i = 0; i < 15; i++) { const s = i % 2 ? 1 : -1, z = -10 + i * 2.5; l.push(kaya(.8 + R() * 1.2, [0x7d786c, 0xc4bca8], s * (6 + R() * 2.4) + sin(z * .16) * 1.4, .4, z, 1.2, .8, 1, i, 0, .3)); }
    // kayaya asılı ahşap yürüyüş yolu: payandalı döşeme ve korkuluk; sağdan sola asma köprü
    const yolp = [[-35.5, 10.4, 11], [-29, 10.8, 13.2], [-20, 11.4, 13.4], [-11.6, 12, 12.4], [-5.6, 12.6, 8], [-4.8, 13, 1], [-5, 13.4, -7]], A = 0x9a6c42, D = 0x6b472a, yolu = (p, ic) => { for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L = hypot(dx, dz), ry = -atan2(dz, dx), nx = -dz / L * ic, nz = dx / L * ic, m = max(2, round(L / 2)); l.push(T([blok(L + .5, .24, 2.3, A, 0, 0, 0, 0, 1, true), ...[-1, 1].map(s => pano(L, .12, D, 0, .06, s * 1.17, s > 0 ? 0 : PI))], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, ry, 1, atan2(b[1] - a[1], L)));
      for (let j = 0; j < m; j++) { const t = (j + .5) / m, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); l.push(blok(.13, 1.25, .13, D, x + nx * 1.05, y + .2, z + nz * 1.05, ry), cubuk([x + nx * 1, y, z + nz * 1], [x - nx * 1.6, y - 2.4, z - nz * 1.6], .11, D)); if (j % 2) l.push(T([blok(.07, .02, 2.2, D, 0, 0, 0)], x, y + .25, z, ry)); } for (const h of [1.4, .85]) l.push(cubuk([a[0] + nx * 1.05, a[1] + h, a[2] + nz * 1.05], [b[0] + nx * 1.05, b[1] + h, b[2] + nz * 1.05], .07, D)); } };
    yolu(yolp, 1); yolu([[5.4, 16.4, -9], [5, 16.2, -2], [8, 15.8, 5.4], [15, 15.2, 7.6], [24, 14.8, 8], [34, 14.2, 5]], 1);
    { const a = [-5, 13.5, -5], b = [5.2, 16.3, -6]; for (const z of [-.9, .9]) for (const h of [0, 1.2]) { const q = []; for (let i = 0; i <= 6; i++) { const t = i / 6; q.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + h - 5 * t * (1 - t), lerp(a[2], b[2], t) + z, .07]); } l.push(hortum(q, 3, D, false)); } for (let i = 0; i < 10; i++) { const t = (i + .5) / 10; l.push(blok(.75, .12, 1.8, A, lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 5 * t * (1 - t), lerp(a[2], b[2], t), 0, 1, true)); } }
    for (const [x, z, h, s] of [[-31, -8, 9, 1], [-25, 1, 8, 1], [-17, -4, 10, 1], [-12, -12, 8, 1], [13, -10, 8, -1], [19, -3, 9, -1], [26, -11, 10, -1], [31, -6, 7, -1]]) l.push(agac('cam', x, (s > 0 ? H(1)(x + 20.5, z + 6) : H(-1)(x - 20.5, z + 9) - 3) - .6, z, h, x));
    for (const [x, z, h] of [[-32, 19, 7], [31, 18, 8], [-20, 22, 6]]) l.push(agac('cam', x, 0, z, h, x)); return bitir(l, { kir: .06, ton: .05 });
  }, isik: [] };

  /* ---------- 38 Kayseri: Erciyes Dağı ---------- */
  S.kayseri = { r: 140, h: 104, yer: 'ufuk', kur() {
    const N = G(38), l = [], yan = [[-78, 34, 26, 26], [-44, 66, 17, 20], [62, 58, 20, 22], [96, 14, 24, 24], [30, 84, 13, 17]]; // eteklerdeki yavru koniler
    const f = (x, z, u) => { const d = sqrt(x * x * .82 + z * z * 1.04 + 230) - 13, n = N.sirt(x * .023 + 6, z * .023 + 1, 5), a = atan2(z, x); let y = 78 * pow(kis(1 - d / 134), 1.75) * (1 + (n - .6) * .5 * yum(4, 40, d)); y += 27 * exp(-((x + 9) ** 2) / 230 - (z + 6) ** 2 / 300) + 25 * exp(-((x - 15) ** 2) / 150 - (z + 2) ** 2 / 260) + 9 * exp(-((x + 30) ** 2) / 200 - (z - 4) ** 2 / 240); y += (n - .55) * 15 * exp(-d * d / 1900); y -= 15 * exp(-((x - 3) ** 2) / 150 - (z - 24) ** 2 / 500); for (const [p, q, h, r] of yan) y = max(y, h * pow(kis(1 - hypot(x - p, z - q) / r), .95) + 78 * pow(kis(1 - d / 134), 1.75) * .7); return (y + (n - .5) * 6) * (1 - pow(u, 6)) - 2 * pow(u, 6); };
    l.push(dag({ R: 139.5, nu: 78, nv: 17, us: .9, duz: .55, f, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .05, z * .05, 4), s = yum(-.3, .35, (n - .5) * 2 + (ny - .74) * 3.2 + (y - 20) * .012); kar2(k, 0x5f534e, 0x9a8878, n * 1.6 - .3); k.lerp(K1.set(ny > .55 ? 0xffffff : 0xd0def2), s * .97); } }));
    // telesiyej direkleri ve kablosu
    let o = null; for (let i = 0; i <= 6; i++) { const x = lerp(2, 4, i / 6), z = 32 + i * 11.4, y = f(x, z, hypot(x, z) / 139.5), t = [x, y + 7.5, z]; l.push(boru(.55, .4, 9, 0x4a5260, x, y - 1.5, z, 4), blok(5, .6, .8, 0xd8322a, x, y + 7.3, z)); if (o) for (const s of [-2.2, 2.2]) l.push(cubuk([o[0] + s, o[1], o[2]], [t[0] + s, t[1], t[2]], .16, 0x33383f, 3)); o = t; }
    return bitir(l, { kir: 0, ton: .02 });
  }, isik: [] };

  /* ---------- 39 Kırklareli: Limanköy Feneri ---------- */
  S.kirklareli = { r: 14, h: 18.6, yer: 'yakin', kur() {
    const l = [], N = G(39), R = rastgele(39), W = [0xd8d2c4, 0xfbf8f0], T1 = [0x8f8574, 0xc4b8a0], K = 0xb24a34, yz = 2.4;
    l.push(kutle({ nu: 34, nv: 4, nc: 2, rx: 12.6, rz: 8.8, bicim: .85, duz: .75, ust: (x, z) => yz + (N.fbm(x * .3, z * .3, 2) - .5) * .35, yar: (a, t) => 1.06 - .1 * t + (N.sirt(cos(a) * 3, sin(a) * 3 + t, 3) - .55) * .2, renk: (k, x, y, z, nx, ny) => { const n = N.fbm(x * .4, y * .5 + z * .4, 3); ny > .7 && y > 1.9 ? kar2(k, 0x5f8038, 0x9ab458, n * 1.4 - .2) : kar2(k, 0x6b5f50, 0xb8a88c, n * 1.6 - .3); } }));
    // kule: hafif incelen gövde, balkon, fener odası
    const x = -4.4; l.push(boru(2.5, 2.4, .9, T1, x, yz - .1, 0, 16), boru(2.05, 1.5, 9.4, W, x, yz + .8, 0, 16), boru(1.55, 1.75, .3, 0xd8d2c4, x, yz + 9.2, 0, 16, { kap: false }), boru(1.5, 2.35, .6, [0xc8c0b0, 0xffffff], x, yz + 10, 0, 16)); let y = yz + 10.6; for (const h of [.5, 1]) l.push(boru(2.25, 2.25, .07, 0x3a3f44, x, y + h, 0, 16, { kap: false }), boru(2.22, 2.22, .07, 0x3a3f44, x, y + h, 0, 16, { kap: false })); for (let i = 0; i < 16; i++) { const a = i / 16 * TUR; l.push(blok(.07, 1.05, .07, 0x3a3f44, x + sin(a) * 2.22, y, cos(a) * 2.22, a)); }
    l.push(boru(1.25, 1.25, .7, 0xf4f0e6, x, y, 0, 12), boru(1.15, 1.15, 1.7, 0x9fc4d4, x, y + .7, 0, 12, { kap: false }), kure(.55, parlak(0xfff0b0, 2), x, y + 1.55, 0, .8, 1.2, .8, 8, 6)); for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TUR; l.push(blok(.1, 1.7, .1, 0x3a3f44, x + sin(a) * 1.17, y + .7, cos(a) * 1.17, a), pano(.9, 1.3, parlak(0xffe8a0, 1.5), x + sin(a + .52) * 1.18, y + .9, cos(a + .52) * 1.18, a + .52)); } l.push(boru(1.42, 1.42, .16, 0x3a3f44, x, y + 2.4, 0, 12), kubbe(1.34, [0x8f2f28, 0xc8483a], x, y + 2.55, 0, .72, 12, 5), boru(.09, .05, 1.6, 0x3a3f44, x, y + 3.4, 0, 5), kure(.17, 0xd8b050, x, y + 3.75, 0, 1, 1, 1, 6, 4));
    for (const [h, a] of [[2.6, .35], [5.2, .35], [7.8, .35]]) { const r = lerp(2.05, 1.5, h / 9.4) + .04; l.push(pano(.72, 1.25, 0xb8ae98, x + sin(a) * r, yz + .8 + h, cos(a) * r, a, .5), pano(.46, .95, 0x33485a, x + sin(a) * (r + .05), yz + .9 + h, cos(a) * (r + .05), a, .5)); }
    // fenerci evi
    l.push(blok(9.4, 3.7, 6, W, 2.4, yz - .3, 0), blok(9.6, .5, 6.2, T1, 2.4, yz - .3, 0), cati(10.6, 7.2, 2.1, 5, [0xa04430, 0xc8604a], 2.4, yz + 3.6, 0, 0, { sacakRenk: 0xf4f0e6, sacak: .2 }), blok(.8, 1.7, .8, 0xe8e0d0, 4.6, yz + 4.3, -.8), blok(1, .2, 1, K, 4.6, yz + 6, -.8), pencere(4, 2.1, .85, 1.5, 0x33485a, 2.9, yz + 1.1, 3.05, 0, 0, 0x2f6f8c), pencere(2, 2.6, .85, 1.5, 0x33485a, 7.12, yz + 1.1, 0, PI / 2, 0, 0x2f6f8c), pano(1.05, 2.2, 0x2f6f8c, -1.2, yz + .1, 3.08, 0, .5)); for (const s of [-1, 1]) for (const z of [-3, 3]) l.push(blok(.4, 3.4, .1, 0xc4b8a0, 2.4 + s * 4.55, yz, z + (z > 0 ? .02 : -.02)));
    // alçak taş duvar, çiçekler ve küçük kayık
    for (let i = 0; i < 9; i++) { const q = -10.6 + i * 2.5; if (i === 4) continue; l.push(blok(2.4, .8, .45, T1, q, yz - .15, 6.1 - abs(q) * .1, 0, .97)); } l.push(blok(2, .2, 5, 0xc4b8a0, -.9, yz - .05, 5)); for (const [q, z] of [[8.8, 3.8], [6, 4.6], [-7.8, 3.8]]) l.push(kaya(.7, [0x3f6a34, 0x7aa048], q, yz + .35, z, 1.2, .8, 1, q, 0)); l.push(bayrak(9.4, yz - .1, -1, 6, 2.1));
    return bitir(l, { kir: .12, ton: .025 });
  }, isik: [[-4.4, 14.6, 0, 0xfff0b0]] };

  /* ---------- 40 Kırşehir: Bağlama Anıtı ---------- */
  S.kirsehir = { r: 7, h: 17, yer: 'yakin', kur() {
    const l = [], W = 0x8a4a24, b = [], N = G(40);
    // tekne: armut kesitli, dilimli dut gövde; önde açık renk ladin kapak
    const en = v => 2.15 * pow(sin(PI * pow(v, .62) * .985 + .02), .82) * (1 - .1 * v), L = 6.6, Y = v => v * L; b.push(yuzey(12, 14, (u, v) => { const a = PI - u * PI, w = en(v); return [-cos(a) * w * -1, Y(v), -sin(a) * w * 1.05]; }, (k, x, y, z) => { const d = floor((atan2(-z, x) / PI) * 12 + .01) % 2; kar2(k, d ? 0x6b3417 : 0x9a5a2c, 0xc88848, .15 + y / L * .2); }, .3));
    b.push(yuzey(6, 14, (u, v) => { const e = u * 2 - 1, w = en(v); return [e * w, Y(v), .05 + (1 - e * e) * .12 * w]; }, (k, x, y, z) => { const w = en(y / L), e = abs(x) / (w + .01); kar2(k, 0xd8a45c, 0xf4d29a, N.fbm(x * 5, y * .35, 3)); if (e > .9) k.set(0x5a2c14); }, .1));
    // sap, perdeler, burgular
    b.push(blok(.62, 7.9, .5, [0x7a4020, 0x5a2c14], 0, L - .7, .02, 0, [.8, .8], true), blok(.56, 7.7, .04, 0x3a1c0e, 0, L - .55, .28, 0, .8, true)); for (let i = 0; i < 17; i++) { const t = pow(i / 16, .82), y = lerp(L + .25, L + 6.6, t); b.push(blok(lerp(.66, .54, t), .06, .1, 0xf0e4c4, 0, y, .28, 0, 1, true)); } b.push(blok(.5, .12, .14, 0xf4ecd8, 0, L + 6.75, .3, 0, 1, true));
    for (let i = 0; i < 4; i++) { const y = L + 7 + i * .34; b.push(cubuk([-.2, y - .1, .1], [-.95, y + .02, .1], .07, 0x2a1408, 5), blok(.12, .3, .26, 0x2a1408, -1, y - .13, .1, 0, 1, true)); if (i < 3) b.push(boru(.07, .07, .5, 0x2a1408, (i - 1) * .16, y - .1, .2, 5), blok(.1, .26, .22, 0x2a1408, 0, y - .1, .52, 0, 1, true)); }
    // eşik, teller, tel bağı ve göğüs süslemesi
    b.push(blok(1.5, .2, .24, 0x4a2412, 0, 1.75, .3, 0, 1, true), blok(.5, .3, .3, 0x4a2412, 0, -.05, .1, 0, 1, true)); for (let i = 0; i < 7; i++) { const e = (i - 3) / 3; b.push(cubuk([e * .16, .15, .3], [e * .5, 1.95, .52], .022, 0xf4f0e4, 3), cubuk([e * .5, 1.95, .52], [e * .2, L + 6.8, .42], .022, 0xf4f0e4, 3)); } b.push(B(new THREE.CircleGeometry(.34, 14), 0x3a1c0e, 0, 4.5, .33), B(new THREE.RingGeometry(.34, .5, 14), 0x7a4020, 0, 4.5, .33)); for (const s of [-1, 1]) b.push(T([pano(.5, 1.6, 0x7a4020, 0, 0, 0, 0, .8)], s * 1.35, 2.7, .22, 0, 1, s * .22));
    l.push(T(b, .55, 2.3, .4, 0, 1, .085));
    // kaide: dönen saz ozanı töresini anımsatan halkalı taş, kilim kuşağı ve oturma basamakları
    l.push(boru(6.6, 6.5, 2.3, [0xa89a80, 0xd8cab0], 0, -2, 0, 24), boru(4.6, 4.5, .45, 0xe4d8c0, 0, .3, 0, 24), boru(3, 2.7, 1.6, [0x9a4a34, 0xc46a48], 0, .75, 0, 16, { duz: true }), boru(2.95, 2.95, .25, 0xe8dcc4, 0, 2.3, 0, 16)); const kil = [0xf0b93a, 0x1f6f7a, 0xf4ecd8]; for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * TUR, r = 2.88 * .985; for (const [y, w, h, c] of [[1.12, .9, .9, kil[i % 3]], [1.32, .5, .5, kil[(i + 1) % 3]]]) l.push(B(ucgenler([-w / 2, h / 2, 0, 0, 0, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0, w / 2, h / 2, 0, 0, h, 0]), c, sin(a) * (r + (w < .8 ? .1 : .04)), y, cos(a) * (r + (w < .8 ? .1 : .04)), a)); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TUR; if (cos(a) > .8) continue; l.push(kaya(.55, [0x5f7a38, 0xa8b45a], sin(a) * 5.6, .55, cos(a) * 5.6, 1, .8, 1, i, 0)); l.push(kure(.2, i % 2 ? 0xe85c3c : 0xf5c84a, sin(a) * 5.6, 1.02, cos(a) * 5.6 + .2, 1, .8, 1, 5, 3)); } for (const s of [-1, 1]) l.push(boru(.14, .1, .7, 0x33363c, s * 3.6, .75, 2.6, 6), kure(.2, parlak(0xffe0a0, 1.6), s * 3.6, 1.5, 2.6, 1, 1, 1, 6, 4));
    return bitir(l, { kir: .1, ton: .03, kh: 2 });
  }, isik: [[-3.6, 1.5, 2.8, IS], [3.6, 1.5, 2.8, IS]] };

  /* ---------- 41 Kocaeli: Liman Vinçleri ---------- */
  S.kocaeli = { r: 36.3, h: 62, yer: 'orta', kur() {
    const l = [], R = rastgele(41), renkK = [0xc8402c, 0x2f6fb0, 0xe8a030, 0x3f8f5a, 0xd8d8d4, 0x8a3f6a, 0x2f8f98], G1 = 0x5a6068;
    const vinc = (x, z, renk, koyu, aci) => { const q = [], hy = 32, a = 7.6, b = 5.2; // a: ray açıklığı (x), b: ayak aralığı (z)
      for (const s of [-1, 1]) for (const t of [-1, 1]) q.push(cubuk([s * a, .6, t * b], [s * a, hy, t * b], .72, renk), blok(2.6, 1.4, 1.6, 0x33363c, s * a, 0, t * b)); for (const t of [-1, 1]) q.push(cubuk([-a, 12.5, t * b], [a, 12.5, t * b], .62, renk), cubuk([-a, hy, t * b], [a, hy, t * b], .7, renk), cubuk([-a, 13, t * b], [a, hy - 1, t * b], .36, renk)); for (const s of [-1, 1]) q.push(cubuk([s * a, 2.4, -b], [s * a, 2.4, b], .5, renk), cubuk([s * a, hy, -b], [s * a, hy, b], .6, renk), cubuk([s * a, 12.5, -b], [s * a, 12.5, b], .45, renk));
      // köprü kirişi, makine dairesi, A çerçevesi
      for (const t of [-1, 1]) { q.push(cubuk([-19, hy + 1.6, t * 2], [a, hy + 1.6, t * 2], .6, renk), cubuk([a, hy, t * b], [a - 1, 50, t * 1.3], .45, renk), cubuk([-a, hy, t * b], [a - 1, 50, t * 1.3], .32, renk), cubuk([-18, hy + 2, t * 2], [a - 1, 50, t * 1.3], .16, G1, 3)); } q.push(blok(8, 4.4, 5.6, [0xb8bcc0, 0xf0f0ec], -10.5, hy + 2, 0), pano(6.8, 1, renk, -10.5, hy + 4.2, 2.86), blok(1.4, .9, 3.4, renk, a - 1, 49.6, 0, 0, 1, true)); for (let i = 0; i < 5; i++) q.push(cubuk([-17 + i * 6, hy + 1.6, -2], [-17 + i * 6, hy + 1.6, 2], .3, renk));
      // su tarafı bomu: menteşeli, kafesli
      const B1 = [], LB = 28; for (const t of [-1, 1]) { B1.push(cubuk([0, 0, t * 2], [LB, 0, t * 2], .55, renk), cubuk([1, 2.6, t * 1.4], [LB - 3, 2, t * 1.4], .22, renk)); for (let i = 0; i < 9; i++) B1.push(cubuk([i * 3, i % 2 ? 2.4 : 0, t * (i % 2 ? 1.4 : 2)], [(i + 1) * 3, i % 2 ? 0 : 2.4, t * (i % 2 ? 2 : 1.4)], .16, renk, 3)); } for (let i = 0; i <= 7; i++) B1.push(cubuk([i * 4, 0, -2], [i * 4, 0, 2], .24, renk, 3)); for (let i = 0; i < 3; i++) B1.push(blok(1.3, 1.5, 4.7, i % 2 ? 0xf4f0e8 : koyu, LB - .8 - i * 1.4, -.7, 0, 0, 1, true)); q.push(T(B1, a, hy + 1.6, 0, 0, 1, aci));
      const uc = (d, h, t) => [a + cos(aci) * d - sin(aci) * h, hy + 1.6 + sin(aci) * d + cos(aci) * h, t]; for (const t of [-1.3, 1.3]) for (const d of [13, 24]) q.push(cubuk([a - 1, 50, t], uc(d, .4, t), .16, G1, 3));
      if (!aci) { q.push(blok(3.4, 1.4, 4.6, 0x3f444a, a + 13, hy + .2, 0, 0, 1, true), blok(2.2, 2.4, 2, [0x9fc4d4, 0xf0f0ec], a + 10.4, hy - 2.4, 1.4, 0, 1, true)); for (const s of [-1, 1]) for (const t of [-1, 1]) q.push(cubuk([a + 13 + s, hy, t * 1.6], [a + 13 + s, 19, t * 2.4], .07, 0x22252a, 3)); q.push(blok(2.6, .5, 6.4, 0xe8b030, a + 13, 18.6, 0, 0, 1, true), blok(2.5, 2.6, 6.2, renkK[1], a + 13, 16, 0, 0, 1, true)); }
      for (const [X, Y, Z] of [[a, hy - 1, b + .8], [-a, hy - 1, b + .8], [a, 13.4, b + .8]]) q.push(blok(1.1, .5, .4, parlak(0xfff2d0, 2.2), X, Y, Z, 0, 1, true)); for (let i = 0; i < 6; i++) q.push(cubuk([-a - .9, 1 + i * 5.2, (i % 2 ? 1 : -1) * 3.4], [-a - .9, 6.2 + i * 5.2, (i % 2 ? -1 : 1) * 3.4], .14, 0xd8dce0, 3)); l.push(T(q, x, 0, z)); };
    vinc(-10, -8, P2(0x3f8fd4, 1.4), 0x1f4f84, 0); vinc(-15, 9, P2(0xf0543a, 1.4), 0xc8322a, 1.2);
    // rıhtım, raylar, palamar babaları
    l.push(blok(46, 2.6, 34, [0x5c5e62, 0x8f9094], -9, -2, 0), blok(1.2, 1.5, 34, 0xe8b83a, 14, -.7, 0)); for (const x of [-17.6, -22.6, -2.4, -7.4]) l.push(blok(.25, .1, 34, 0x3a3c40, x, .6, 0)); for (let i = 0; i < 5; i++) l.push(boru(.5, .6, .9, 0x2a2c30, 13, .7, -14 + i * 7, 8));
    // konteyner istifleri: oluklu yan yüz çizgileri
    const kont = (x, y, z, r, ry = 0) => l.push(T([blok(6.1, 2.55, 2.5, [r, r], 0, 0, 0, 0, 1), ...[-2.2, -1.1, 0, 1.1, 2.2].map(i => pano(.18, 2.2, new THREE.Color(r).multiplyScalar(.62), i, .18, 1.27)), ...[-.55, .55].map(i => pano(.12, 2.3, new THREE.Color(r).multiplyScalar(.55), 3.07, .12, i, PI / 2))], x, y, z, ry)); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const n = [3, 2, 4, 3, 2, 4][i] - j; for (let k = 0; k < n; k++) kont(-26 + i * 6.5, .6 + k * 2.6, 15.4 - j * 2.7, renkK[(i * 3 + j * 2 + k * 5 + (R() * 2 | 0)) % 7]); }
    // yanaşmış yük gemisi
    const gm = [[-16, 0], [-14, -1.6], [15, -1.6], [18.5, 5], [-16, 5]]; l.push(levha(gm.map(q => [q[0], q[1] + .2]), 11, (k, x, y, z) => k.set(y < 1 ? 0x8a2f26 : 0x22344a), 22.5, 0, 0, PI / 2), blok(10.4, .5, 32, 0x6a4a3a, 22.5, 5, 0)); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 1 + (i + j) % 3; k++) l.push(blok(3.1, 2.5, 5.2, renkK[(i * 2 + j * 3 + k) % 7], 19.2 + j * 3.3, 5.5 + k * 2.55, -12 + i * 5.4)); l.push(blok(9, 10, 3.6, [0xd8d8d4, 0xffffff], 22.5, 5.5, 14.4), pencere(6, 1.35, .8, 1, SICAK, 22.5, 12.6, 16.25), pencere(6, 1.35, .7, .8, SICAK, 22.5, 9.4, 16.25), boru(.9, .8, 4, 0xe0452f, 22.5, 15.5, 13.6, 8));
    return bitir(l, { kir: .06, ton: .02 });
  }, isik: [] };
  { const s = S.kocaeli; s.isik = [[-3.4, 50.4, -8, 0xff3020], [-8.4, 50.4, 9, 0xff3020], [25, 33.5, -8, 0xff3020], [3, 61, 9, 0xff3020], [-2.4, 31, -2, 0xfff0d0], [-17.6, 31, -2, 0xfff0d0], [-7.4, 31, 15, 0xfff0d0], [-22.6, 31, 15, 0xfff0d0], [-7.4, 13.5, 15, 0xfff0d0], [22.5, 14, 17, IS]]; }
  return S;
})();
if (typeof module !== 'undefined') module.exports = { SIMGELER1 };
