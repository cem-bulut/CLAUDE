// Simge yapılar, plaka 42-81. Sözleşme: MIMARI.md "Simge". Her kur() kendi tohumuyla çalışır, sonuç hep aynıdır.
// Ortak kurucu (yapi) + yardımcılar (kemerli duvar, sur, kubbe, dağ, konak ...) + il tanımları.
const SIMGELER2 = (() => {
  const { PI, sin, cos, sqrt, abs, max, min, floor, hypot, atan2 } = Math, T = PI * 2;
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, kar = (a, b, t) => a + (b - a) * t;
  const yum = (a, b, v) => { v = kis((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const RG = {}, rg = h => RG[h] || (RG[h] = new THREE.Color(h)), gk = new THREE.Color();
  const PEN = 0x2b2f38, KIREMIT = [0x9c4128, 0xbd5a38], KURSUN = [0x5d6b76, 0x93a3ad], TEMEL = -2;
  const dizi = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  // Renk: 0xsayı | [alt, üst] düşey geçiş | (k, x, y, z) => ... işlevi
  const cizgi = (y0, y1, ...r) => (k, x, y) => { const t = kis((y - y0) / (y1 - y0), 0, .9999) * (r.length - 1), i = floor(t); k.copy(rg(r[i])).lerp(rg(r[i + 1]), t - i); };

  // Kurucu: parçaları biriktirir; grup() alt parçaları topluca döndürür, ölçekler ve taşır
  function yapi(tohum = 1) {
    let L = [], D = null;
    const R = rastgele(tohum * 7919), G = gurultuKur(tohum + 3);
    const renkle = (k, r, x, y, z, y0, y1) => { if (typeof r === 'function') r(k, x, y, z); else if (Array.isArray(r)) k.copy(rg(r[0])).lerp(rg(r[1]), kis((y - y0) / (y1 - y0 || 1), 0, 1)); else k.copy(rg(r)); };
    const bosalt = () => { if (!D || !D.p.length) return; const g = new THREE.BufferGeometry(); for (const [a, q] of [['position', D.p], ['normal', D.n], ['color', D.c]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(q), 3)); L.push(g); D = null; };
    const Y = {
      R, G,
      ek(g, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        const h = g.index ? g.toNonIndexed() : g; if (rx) h.rotateX(rx); if (ry) h.rotateY(ry); if (rz) h.rotateZ(rz); h.translate(x, y, z);
        let f = r; if (Array.isArray(r)) { h.computeBoundingBox(); const b = h.boundingBox; f = (k, a, b2) => renkle(k, r, a, b2, 0, b.min.y, b.max.y); }
        L.push(parca(h, f)); return Y;
      },
      // Düz yüzlü çokgen (dışbükey, saat yönünün tersi). r tek renk ya da köşe başına dizi (kose = true)
      yuz(P, r, y0 = 0, y1 = 1, kose = false) {
        D = D || { p: [], n: [], c: [] }; const [a, b] = P; let nx = 0, ny = 0, nz = 0;
        for (let i = 1; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2]; nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx; }
        const u = hypot(nx, ny, nz); if (u < 1e-9) return Y; nx /= u; ny /= u; nz /= u;
        for (let i = 1; i + 1 < P.length; i++) for (const j of [0, i, i + 1]) { const p = P[j]; D.p.push(p[0], p[1], p[2]); D.n.push(nx, ny, nz); renkle(gk, kose ? r[j] : r, p[0], p[1], p[2], y0, y1); D.c.push(gk.r, gk.g, gk.b); }
        return Y;
      },
      // Tabanı y'de duran, alt yüzü olmayan kutu. ust: üst yüzün küçülme oranı (şevli duvar)
      kutu(w, h, d, r, x = 0, y = 0, z = 0, ry = 0, ust = 1, ustRenk = null) {
        const c = cos(ry), s = sin(ry), p = (i, j, k) => { const o = j ? ust : 1, a = i * w / 2 * o, b = k * d / 2 * o; return [x + a * c + b * s, y + j * h, z - a * s + b * c]; };
        const y1 = y + h; for (const [i, k] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const q = i ? [[i, i], [i, -i]] : [[-k, k], [k, k]], [A, B] = q; Y.yuz([p(A[0], 0, A[1]), p(B[0], 0, B[1]), p(B[0], 1, B[1]), p(A[0], 1, A[1])], r, y, y1); }
        return Y.yuz([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], ustRenk || r, y, y1);
      },
      // Tabanı y'de duran silindir/prizma; kapaksız alt. n<9 ise düz yüzlü
      sil(r1, r0, h, n, r, x = 0, y = 0, z = 0, don = 0, kapak = true) {
        const g = r1 > .001 ? new THREE.CylinderGeometry(r1, r0, h, n, 1, true) : new THREE.ConeGeometry(r0, h, n, 1, true); g.rotateY(don);
        const k = g.toNonIndexed(); if (n < 9) k.computeVertexNormals(); Y.ek(k, r, x, y + h / 2, z);
        if (kapak && r1 > .02) Y.yuz(dizi(n, i => { const a = i / n * T + don; return [x + sin(a) * r1, y + h, z + cos(a) * r1]; }), r, y, y + h); return Y;
      },
      torna(P, n, r, x = 0, y = 0, z = 0, duz = false) { const g = new THREE.LatheGeometry(P.map(p => new THREE.Vector2(p[0], p[1])), n), k = g.toNonIndexed(); if (duz) k.computeVertexNormals(); return Y.ek(k, r, x, y, z); },
      top(rr, r, x, y, z, n = 8, ex = 1, ey = 1, ez = 1) { return Y.ek(new THREE.SphereGeometry(rr, n, max(4, n * .6 | 0)).scale(ex, ey, ez), r, x, y, z); },
      // İki nokta arası çubuk (kol, bacak, direk, halat)
      cubuk(a, b, r0, r1, r, n = 6) {
        const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = u.length(), g = new THREE.CylinderGeometry(r1, r0, h, n, 1, true).toNonIndexed();
        g.translate(0, h / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.normalize())); return Y.ek(g, r, ...a);
      },
      // f(u, v) -> [x, y, z] yüzeyi; normal dP/dv x dP/du yönündedir (açı + yukarı ya da x + z ızgarası dışa bakar)
      yuzey(nu, nv, f, r, puruzsuz = false) {
        const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv));
        const n = (i, j) => j * (nu + 1) + i; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = n(i, j), b = n(i + 1, j), c = n(i + 1, j + 1), d = n(i, j + 1); if ((i + j) % 2) I.push(a, c, b, a, d, c); else I.push(a, d, b, b, d, c); }
        let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
        if (puruzsuz) {
          g.computeVertexNormals(); const q = g.attributes.normal.array; // kapalı yüzeyde dikiş izini gider
          for (let j = 0; j <= nv; j++) { const a = n(0, j) * 3, b = n(nu, j) * 3; if (hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) < 1e-4) { const x = q[a] + q[b], y = q[a + 1] + q[b + 1], z = q[a + 2] + q[b + 2], u = hypot(x, y, z) || 1; q[a] = q[b] = x / u; q[a + 1] = q[b + 1] = y / u; q[a + 2] = q[b + 2] = z / u; } }
          g = g.toNonIndexed();
        } else { g = g.toNonIndexed(); g.computeVertexNormals(); }
        // Kutuplarda oluşan sıfır alanlı üçgenleri at
        const p = g.attributes.position.array, m = g.attributes.normal.array, q = [], o = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
        for (let i = 0; i < p.length; i += 9) { A.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]); B.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]); if (C.crossVectors(A, B).length() < 1e-5) continue; for (let j = 0; j < 9; j++) { q.push(p[i + j]); o.push(m[i + j]); } }
        const c = new Float32Array(q.length); for (let i = 0; i < q.length; i += 9) for (let j = 0; j < 9; j += 3) { renkle(gk, r, q[i + j], q[i + j + 1], q[i + j + 2], 0, 1); if (!puruzsuz && typeof r === 'function' && r.length > 4) r(gk, q[i + j], q[i + j + 1], q[i + j + 2], o[i + 1], i); gk.toArray(c, i + j); }
        const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q), 3)); s.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o), 3)); s.setAttribute('color', new THREE.BufferAttribute(c, 3)); L.push(s); return Y;
      },
      cift(P, r) { Y.yuz(P, r, 0, 1); return Y.yuz([...P].reverse(), r, 0, 1); },
      // Yol boyunca kesiti elips olan yumuşak gövde: denetim noktaları [x, y, z, yan yarıçap, üst yarıçap]. bol: ara bölme
      tup(K, n, r, bol = 3) {
        const Q = K.map(k => k.length > 4 ? k : [k[0], k[1], k[2], k[3], k[3]]), m = (Q.length - 1) * bol, P = dizi(m + 1, i => { const t = i / bol, j = min(floor(t), Q.length - 2), f = t - j, [a, b, c, d] = [Q[max(0, j - 1)], Q[j], Q[j + 1], Q[min(Q.length - 1, j + 2)]]; return b.map((_, e) => { const v = .5 * (2 * b[e] + (c[e] - a[e]) * f + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f ** 3); return e > 2 ? max(.002, v) : v; }); });
        const V = (a, b) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), N = [], B = []; let u = null;
        for (let i = 0; i <= m; i++) { const t = V(P[max(0, i - 1)], P[min(m, i + 1)]); if (!u) u = abs(t.y) > .9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); u = u.clone().addScaledVector(t, -u.dot(t)).normalize(); N.push(u); B.push(u.clone().cross(t)); }
        return Y.yuzey(n, m, (a, v) => { const i = Math.round(v * m), w = a % 1 * T, c = cos(w) * P[i][4], s = sin(w) * P[i][3], p = P[i]; return [0, 1, 2].map(e => p[e] + c * N[i].getComponent(e) + s * B[i].getComponent(e)); }, r, true);
      },
      // Yaprak: sırtı kırık, iki yüzlü; ry yönüne uzanır
      yaprak(x, y, z, u, w, ry, kalk, r) {
        const c = cos(ry), s = sin(ry), q = (a, b, h) => [x + s * a + c * b, y + h, z + c * a - s * b], O = q(0, 0, 0), M = q(u * .55, 0, kalk), E = q(u, 0, kalk * .75);
        for (const k of [1, -1]) { const A = q(u * .3, k * w * .45, kalk * .75), B = q(u * .7, k * w * .36, kalk * 1.02); Y.cift([O, A, M], r); Y.cift([A, B, M], r); Y.cift([B, E, M], r); } return Y;
      },
      grup(x, y, z, ry, o, f) {
        bosalt(); const eski = L; L = []; f(Y); bosalt(); const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(...(o.length ? o : [o, o, o]))).setPosition(x, y, z);
        for (const g of L) { g.applyMatrix4(m); eski.push(g); } L = eski; return Y;
      },
      bitir() { bosalt(); return birlestir(L); },

      // ---- Yapı öğeleri ----
      // Pencere/kapı: söve + cam, ry yönüne bakar (0 = +z). kemer: 0 düz, 1 yuvarlak, 2 sivri
      pen(x, y, z, w, h, ry = 0, r = PEN, sove = 0, kemer = 0) {
        const c = cos(ry), s = sin(ry), ciz = (w2, h0, h2, o, k) => {
          const P = [[-w2, h0], [w2, h0]]; if (!kemer) P.push([w2, h2], [-w2, h2]); else { const b = w2 * (kemer === 2 ? 1.25 : 1), t = kemer === 2 ? [[1, 0], [.72, .55], [0, 1], [-.72, .55], [-1, 0]] : [[1, 0], [.77, .64], [.28, .96], [-.28, .96], [-.77, .64], [-1, 0]]; for (const [i, j] of t) P.push([i * w2, h2 - b + j * b]); }
          Y.yuz(P.map(([a, b]) => [x + a * c + o * s, y + b, z - a * s + o * c]), k, y, y + h);
        };
        if (sove) ciz(w / 2 + w * .16, -.08 * h, h * 1.09, .06, sove); ciz(w / 2, 0, h, .12, r); return Y;
      },
      // Kemerli duvar/köprü: x0..x1 arası, z kalınlığı kal, üst çizgi tepe (sayı ya da x işlevi).
      // gozler: { x, a: açıklık, s: üzengi kotu, h: kemer yüksekliği, sivri, alt: göz tabanı }; halka: kemer taşı rengi
      kemerli({ x0, x1, alt = TEMEL, tepe, kal, gozler = [], seg = 8, adim = 1e9, renk, ic, halka, halkaEn = .5, z = 0 }) {
        const tp = typeof tepe === 'function' ? tepe : () => tepe, zo = z + kal / 2, za = z - kal / 2, iç = ic || renk, X = [];
        const y1 = max(tp(x0), tp(x1), tp((x0 + x1) / 2)), pro = (g, t) => { const e = g.sivri ? .45 : 0, q = (abs(t) + e) / (1 + e); return g.s + g.h * sqrt(max(0, 1 - q * q)) / sqrt(1 - (e / (1 + e)) ** 2); };
        const duvar = (a, b, la, lb, ha, hb) => { Y.yuz([[a, la, zo], [b, lb, zo], [b, hb, zo], [a, ha, zo]], renk, alt, y1); Y.yuz([[b, lb, za], [a, la, za], [a, ha, za], [b, hb, za]], renk, alt, y1); };
        const ust = (a, b) => Y.yuz([[a, tp(a), zo], [b, tp(b), zo], [b, tp(b), za], [a, tp(a), za]], renk, alt, y1);
        const dolu = (a, b) => { const n = max(1, Math.ceil((b - a) / adim)); for (let i = 0; i < n; i++) { const p = kar(a, b, i / n), q = kar(a, b, (i + 1) / n); duvar(p, q, alt, alt, tp(p), tp(q)); ust(p, q); } };
        let u = x0; for (const g of [...gozler].sort((p, q) => p.x - q.x)) {
          const l = g.x - g.a / 2, r = g.x + g.a / 2, ga = g.alt === undefined ? alt : g.alt, n = g.seg || seg; if (l > u + 1e-4) dolu(u, l);
          const N = dizi(n + 1, i => { const t = -cos(PI * i / n); return [g.x + t * g.a / 2, pro(g, t)]; });
          if (ga > alt + .01) { duvar(l, r, alt, alt, ga, ga); Y.yuz([[l, ga, zo], [r, ga, zo], [r, ga, za], [l, ga, za]], iç, alt, y1); }
          Y.yuz([[l, ga, zo], [l, ga, za], [l, g.s, za], [l, g.s, zo]], iç, alt, y1); Y.yuz([[r, ga, za], [r, ga, zo], [r, g.s, zo], [r, g.s, za]], iç, alt, y1);
          for (let i = 0; i < n; i++) {
            const [a, p] = N[i], [b, q] = N[i + 1]; duvar(a, b, p, q, tp(a), tp(b)); ust(a, b); Y.yuz([[a, p, zo], [a, p, za], [b, q, za], [b, q, zo]], iç, alt, y1);
            if (halka) for (const f of [1, -1]) { const e = (g.halkaEn || halkaEn), m = 1 + e / (g.a / 2), d = [[a, p], [b, q], [g.x + (b - g.x) * m, q + e * (q - g.s) / (g.h || 1)], [g.x + (a - g.x) * m, p + e * (p - g.s) / (g.h || 1)]], zz = f > 0 ? zo + .07 : za - .07; const Q = d.map(k => [k[0], k[1], zz]); Y.yuz(f > 0 ? Q : Q.reverse(), Array.isArray(halka) ? halka[i % 2] : halka); }
          }
          u = r;
        }
        if (x1 > u + 1e-4) dolu(u, x1);
        Y.yuz([[x1, alt, zo], [x1, alt, za], [x1, tp(x1), za], [x1, tp(x1), zo]], renk, alt, y1); Y.yuz([[x0, alt, za], [x0, alt, zo], [x0, tp(x0), zo], [x0, tp(x0), za]], renk, alt, y1); return Y;
      },
      // Sur parçası (x,z noktaları arasında), üstünde mazgal dişleri; noktaların 3. öğesi zemin kotu
      sur(P, h, kal, r, dis = 2.2, disR = r) {
        for (let i = 0; i + 1 < P.length; i++) { const [ax, az, ay = 0] = P[i], [bx, bz, by = 0] = P[i + 1], u = hypot(bx - ax, bz - az), ry = -atan2(bz - az, bx - ax), nx = -(bz - az) / u * kal / 2, nz = (bx - ax) / u * kal / 2, y0 = min(ay, by), q = (x, y, z, s) => [x + nx * s, y, z + nz * s];
          const A = ay + h, B = by + h, t = TEMEL; Y.yuz([q(ax, ay + t, az, 1), q(bx, by + t, bz, 1), q(bx, B, bz, 1), q(ax, A, az, 1)], r, y0, y0 + h); Y.yuz([q(bx, by + t, bz, -1), q(ax, ay + t, az, -1), q(ax, A, az, -1), q(bx, B, bz, -1)], r, y0, y0 + h); Y.yuz([q(ax, A, az, 1), q(bx, B, bz, 1), q(bx, B, bz, -1), q(ax, A, az, -1)], r, y0, y0 + h);
          if (dis) { const n = max(1, Math.round(u / dis)); for (let j = 0; j < n; j++) { const s = (j + .5) / n; Y.kutu(dis * .55, .9, kal * 1.04, disR, kar(ax, bx, s), kar(A, B, s) - .05, kar(az, bz, s), ry); } } }
        return Y;
      },
      // Burç: n=4 kare, değilse çokgen/yuvarlak; mazgal dişli taç
      burc(x, z, rr, h, r, n = 10, y = 0, disN = 8, disR = r) {
        const don = n === 4 ? PI / 4 : 0, k = n === 4 ? 1.414 : 1; Y.sil(rr * k * .94, rr * k * 1.06, h - TEMEL, n, r, x, y + TEMEL, z, don); Y.sil(rr * k * 1.06, rr * k * .97, .7, n, r, x, y + h - .7, z, don);
        for (let i = 0; i < disN; i++) { let a = i / disN * T, px, pz; if (n === 4) { const s = i / disN * 4, e = floor(s), f = (s - e) * 2 - 1 + 4 / disN, q = [[f, 1], [1, -f], [-f, -1], [-1, f]][e]; px = q[0] * rr * .93; pz = q[1] * rr * .93; a = e * PI / 2; } else { px = sin(a) * rr * .97; pz = cos(a) * rr * .97; } Y.kutu(rr * (n === 4 ? 5 : 4) / disN * .62, .95, rr * .2, disR, x + px, y + h - .04, z + pz, a); }
        return Y;
      },
      // Kubbe: isteğe bağlı pencereli kasnak ve alem. bas: yükseklik/yarıçap oranı
      kubbe(x, y, z, rr, r = KURSUN, { bas = .85, kasnak = 0, kr = 0xd8cdb8, n = 16, pencere = 0, alem = 1, m = 6 } = {}) {
        if (kasnak) { Y.sil(rr * 1.02, rr * 1.04, kasnak, n, kr, x, y, z, 0, false); Y.sil(rr * 1.09, rr * 1.02, kasnak * .14, n, kr, x, y + kasnak * .88, z); for (let i = 0; i < pencere; i++) { const a = (i + .5) / pencere * T, q = rr * 1.03; Y.pen(x + sin(a) * q, y + kasnak * .2, z + cos(a) * q, rr * 3 / pencere, kasnak * .6, a, PEN, 0, 1); } y += kasnak; }
        Y.torna(dizi(m + 1, i => { const a = i / m * PI / 2; return [max(.001, cos(a) * rr), sin(a) * rr * bas]; }), n, r, x, y, z);
        if (alem) Y.sil(.02, rr * .05, rr * .32, 5, 0xe2b33c, x, y + rr * bas - .02, z, 0, false); return Y;
      },
      minare(x, z, h, rr, r = 0xe2d8c4, kul = KURSUN, serefe = 1, n = 10, y = 0) {
        const g = h * .72, k = h * .22; Y.kutu(rr * 3, h * .2 - TEMEL, rr * 3, r, x, y + TEMEL, z); Y.sil(rr, rr * 1.9, h * .06, 8, r, x, y + h * .2, z, 0, false); Y.sil(rr * .88, rr, g - h * .26, n, r, x, y + h * .26, z, 0, false);
        for (let i = 0; i < serefe; i++) { const q = y + g - i * h * .17; Y.sil(rr * 1.6, rr * .92, h * .025, n, r, x, q - h * .045, z, 0, false); Y.sil(rr * 1.6, rr * 1.6, h * .02, n, r, x, q - h * .02, z); }
        Y.sil(rr * .78, rr * .82, h * .06, n, r, x, y + g, z, 0, false); Y.sil(0, rr * 1.02, k * .9, n, kul, x, y + g + h * .06, z, 0, false); return Y.sil(.01, rr * .12, h * .04, 4, 0xe2b33c, x, y + g + h * .06 + k * .88, z, 0, false);
      },
      // Kırma (kirma=1) ya da beşik çatı; taban ölçüsü saçak dahil
      cati(w, d, h, r, x = 0, y = 0, z = 0, ry = 0, kirma = 1) {
        const c = cos(ry), s = sin(ry), p = (a, j, b) => [x + a * c + b * s, y + j, z - a * s + b * c], W = w / 2, D = d / 2, m = w >= d ? [W - D * kirma, 0] : [0, D - W * kirma], y1 = y + h;
        const A = p(-W, 0, D), B = p(W, 0, D), C = p(W, 0, -D), E = p(-W, 0, -D), P = p(-m[0], h, m[1]), Q = p(m[0], h, -m[1]);
        if (w >= d) { Y.yuz([A, B, Q, P], r, y, y1); Y.yuz([C, E, P, Q], r, y, y1); Y.yuz([B, C, Q], r, y, y1); Y.yuz([E, A, P], r, y, y1); } else { Y.yuz([A, B, P], r, y, y1); Y.yuz([B, C, Q, P], r, y, y1); Y.yuz([C, E, Q], r, y, y1); Y.yuz([E, A, P, Q], r, y, y1); }
        return Y.yuz([E, C, B, A], 0x5a4030, y, y1);
      },
      // Ahşap çatkılı Osmanlı konağı: taş alt kat, çıkmalı beyaz üst kat, geniş saçaklı kırma çatı
      konak(x, z, w, d, kat = 2, { ry = 0, y = 0, siva = 0xf2ead9, ahsap = 0x5b3a24, tas = 0xa79c8b, pn = 4, cikma = .8, cr = KIREMIT, h = 3 } = {}) {
        return Y.grup(x, y, z, ry, 1, () => {
          Y.kutu(w, 2.8 + 2, d, tas, 0, TEMEL, 0); Y.pen(0, 0, d / 2, 1.5, 2.3, 0, ahsap, 0x7d7264, 1); for (const s of [-1, 1]) Y.pen(s * w * .32, 1, d / 2, .8, 1, 0, PEN, ahsap);
          const cizgiKat = (yy, w2, d2) => { Y.kutu(w2, h, d2, siva, 0, yy, 0); Y.kutu(w2 + .16, .22, d2 + .16, ahsap, 0, yy - .05, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) Y.kutu(.24, h, .24, ahsap, i * w2 / 2, yy, j * d2 / 2);
            for (const [en, uz, a] of [[w2, d2, 0], [d2, w2, PI / 2], [w2, d2, PI], [d2, w2, -PI / 2]]) { const n = max(2, Math.round(pn * en / w)); for (let i = 0; i < n; i++) { const t = (i + .5) / n * en - en / 2; Y.pen(t * cos(a) + sin(a) * uz / 2, yy + .75, -t * sin(a) + cos(a) * uz / 2, min(1, en / n * .55), 1.65, a, PEN, a === PI ? 0 : ahsap); } } };
          for (let i = 1; i < kat; i++) cizgiKat(2.8 + (i - 1) * h, w + cikma, d + cikma);
          const yy = 2.8 + (kat - 1) * h; Y.cati(w + cikma + 2, d + cikma + 2, min(w, d) * .3 + .4, cr, 0, yy, 0); Y.kutu(.7, 1.6, .7, 0xcfc4b0, w * .25, yy + min(w, d) * .1, -d * .12);
        });
      },
      sutun(x, y, z, h, rr, r = 0xe9e1d0, n = 8) { Y.kutu(rr * 2.8, h * .05, rr * 2.8, r, x, y, z); Y.sil(rr * .84, rr, h * .86, n, r, x, y + h * .05, z, 0, false); Y.sil(rr * 1.35, rr * .84, h * .05, n, r, x, y + h * .91, z, 0, false); return Y.kutu(rr * 3, h * .04, rr * 3, r, x, y + h * .96, z); },
      // Dağ/tepe: kutupsal ızgara. yuk(x, z, d) -> yükseklik; renk (k, x, y, z, egim)
      dag(rr, nu, nv, yuk, r, us = 1) { return Y.yuzey(nu, nv, (u, v) => { const a = u % 1 * T, d = 1 - v, q = rr * d ** us, x = cos(a) * q, z = sin(a) * q; return [x, v ? yuk(x, z, d) : TEMEL, z]; }, r); },
      arazi(x0, x1, z0, z1, nx, nz, yuk, r) { return Y.yuzey(nx, nz, (u, v) => { const x = kar(x0, x1, u), z = kar(z0, z1, v); return [x, yuk(x, z, u, v), z]; }, r); },
      // Kaya kütlesi: gürültüyle bozulmuş dönel gövde. pro(v) -> [yarıçap oranı, y oranı]
      kaya(x, y, z, rx, h, rz, r, { nu = 14, nv = 7, guc = .28, sik = 1.6, pro = v => [v < .02 ? 1.05 : cos(v * PI / 2) ** .55, v], ky = 1 } = {}) {
        const s = R() * 90; return Y.yuzey(nu, nv, (u, v) => { const a = u % 1 * T, [q, j] = pro(v), n = 1 + guc * 2 * (G.fbm(s + cos(a) * sik + 9, s + sin(a) * sik + j * 2.2 * ky, 3) - .5) * (1 - v * .4); return [x + cos(a) * rx * q * n, y + j * h * (v > .98 ? 1 : kar(1, n, .3)), z + sin(a) * rz * q * n]; }, r);
      },
      cam(x, y, z, h, r = [0x24482c, 0x4f7f44], n = 6) { Y.sil(h * .025, h * .035, h * .25, 4, 0x5a4030, x, y - .4, z, 0, false); for (let i = 0; i < 3; i++) Y.sil(0, h * (.24 - i * .055), h * .42, n, r, x, y + h * (.14 + i * .22), z, i, false); return Y; },
      agac(x, y, z, h, r = [0x35602f, 0x86a84c]) { Y.sil(h * .03, h * .05, h * .5, 5, 0x5e4632, x, y - .3, z, 0, false); for (const [a, b, c, q] of [[0, .68, 0, .3], [.17, .55, .08, .22], [-.16, .58, -.06, .23]]) Y.ek(new THREE.IcosahedronGeometry(h * q, 1), r, x + a * h, y + b * h, z + c * h); return Y; },
      servi(x, y, z, h) { return Y.torna([[.001, 0], [h * .1, h * .08], [h * .13, h * .3], [h * .09, h * .7], [.001, h]], 7, [0x1f3d28, 0x47703c], x, y, z); },
    };
    return Y;
  }
  // Kaya rengi: yatay katman bantları + eğim + gürültü. bant: metre başına katman
  const katman = (Y, renkler, bant = .3, sap = 1.2, cim = null, kar0 = 1e9, karR = 0xf4f8fb) => (k, x, y, z, egim, i) => {
    const n = Y.G.fbm(x * .05 + 7, z * .05 - 3, 3), t = (y + (n - .5) * 8 * sap) * bant, a = floor(t), m = renkler.length, f = yum(.55, 1, t - a);
    k.copy(rg(renkler[((a % m) + m) % m])).lerp(rg(renkler[(((a + 1) % m) + m) % m]), f); if (cim !== null && egim !== undefined) k.lerp(rg(cim), yum(.62, .86, egim)); if (egim !== undefined && y + (n - .5) * kar0 * .5 > kar0) k.lerp(rg(karR), yum(.3, .55, egim)); k.multiplyScalar(.88 + .24 * n);
  };
  const S = {}, tanim = (id, yer, r, h, kur, isik = []) => { S[id] = { r, h, yer, kur, isik }; };

  // 42 Konya: Çatalhöyük. Bitişik kerpiç evler, düz damlar, çatı açıklıkları ve merdivenler; öndeki ev kesit
  tanim('konya', 'orta', 27.1, 10.8, () => {
    const Y = yapi(42), { R } = Y, C = [0xb98a5c, 0xc79a6a, 0xa87b50, 0xd0a878], ag = 0x6b4a2e;
    const merdiven = (x, y, z, h, e, ry) => Y.grup(x, y, z, ry, 1, () => { for (const s of [-.35, .35]) Y.cubuk([s, 0, 0], [s, h, -e], .07, .06, ag, 4); for (let i = 1; i < h * 1.6; i++) { const t = i / (h * 1.6); Y.cubuk([-.42, h * t, -e * t], [.42, h * t, -e * t], .045, .045, 0x8a6440, 3); } });
    Y.dag(27, 26, 4, (x, z, d) => 1.6 * (1 - d) - 1 + .4 * d, 0x9c8a55);
    for (let j = 0; j < 4; j++) { let x = -21 + j * 2.2; const son = 21 - j * 2.2; for (let i = 0; x < son - 2; i++) {
      const w = min(son - x, 5.2 + R() * 2.6), h = 3 + j * 1.25 + R() * 1.7, z = 8 - j * 6.1, r = C[R() * 4 | 0], cx = x + w / 2; x += w; if (j === 0 && abs(cx) < 4) { x = 4.2; continue; }
      Y.kutu(w - .06, h - TEMEL, 6.1, [0x8f6844, r], cx, TEMEL, z, 0, .97, 0xd6b588);
      for (const [a, b, c, d] of [[w - .2, .3, 0, 2.85], [w - .2, .3, 0, -2.85], [.3, 5.6, w / 2 - .25, 0], [.3, 5.6, .25 - w / 2, 0]]) Y.kutu(a, .32, b, r, cx + c, h - .02, z + d);
      if (j < 3 || R() < .6) for (let k = 0; k < 4; k++) Y.kutu(.24, .24, .55, ag, cx + (k - 1.5) * w * .22, h - .75, z + 3.1);
      const hx = cx + (R() - .5) * w * .3; Y.kutu(1.9, .22, 1.7, 0x8a6440, hx, h, z); Y.yuz([[hx - .7, h + .25, z + .6], [hx + .7, h + .25, z + .6], [hx + .7, h + .25, z - .6], [hx - .7, h + .25, z - .6]], 0x20160f);
      merdiven(hx, h - .5, z + .35, 3, 1.1, R() * .6 - .3); if (R() < .4) Y.torna([[.3, 0], [.45, .35], [.2, .8], [.28, .95]], 7, 0x9b4f30, cx + w * .3, h, z + 1.5); if (R() < .35) merdiven(cx - w * .25, 0, z + 4.2, h + .7, 1.3, 0);
    } }
    // Kesit ev: sıvalı iç duvar, kırmızı av resmi, boğa boynuzları, sekiler
    Y.kutu(8.2, 6, .5, 0xeaddc4, 0, TEMEL, 5.2); for (const s of [-1, 1]) Y.kutu(.5, 6, 6, [0x9c744b, 0xc79a6a], s * 3.95, TEMEL, 8); Y.kutu(8.2, .45, 2.6, 0xc79a6a, 0, 3.9, 6.2); for (let i = 0; i < 5; i++) Y.kutu(.26, .26, 2.9, ag, -3 + i * 1.5, 3.62, 6.3);
    Y.kutu(8, 2.35, 6, 0xc9a87c, 0, TEMEL, 8); Y.kutu(2.6, .5, 3, 0xe5d3b0, -2.4, .35, 7); Y.kutu(2.4, .8, 2, 0xe5d3b0, 2.5, .35, 6.6);
    for (const [x, y, s] of [[-2.4, 2.1, 1], [0, 2.5, 1.5], [2.3, 2.2, .9]]) { Y.yuz([[x - s * .7, y, 5.5], [x + s * .6, y - .1, 5.5], [x + s * .8, y + s * .45, 5.5], [x - s * .5, y + s * .5, 5.5]], 0xa8321e); for (const k of [-.55, -.2, .3, .55]) Y.yuz([[x + s * k - .06, y - s * .4, 5.5], [x + s * k + .06, y - s * .4, 5.5], [x + s * k + .08, y + .1, 5.5], [x + s * k - .08, y + .1, 5.5]], 0xa8321e); }
    for (const x of [1.7, 3.2]) { Y.kutu(.5, .8, .5, 0xe8d8bc, x, 1.15, 7); for (const s of [-1, 1]) Y.tup([[x, 1.8, 7, .12], [x + s * .55, 1.95, 7.1, .11], [x + s * .75, 2.6, 7.2, .02]], 5, 0x4b3a2a, 2); }
    merdiven(-.6, .3, 9.4, 4.6, 1.8, 0); return Y.bitir();
  }, [[0, 3, 7, 0xffb060], [-12, 6, 5, 0xffa050], [11, 7, -1, 0xffa050]]);

  // 43 Kütahya: anıt boyunda çini vazo; lale, karanfil ve bulut desenleri yüzeye oturan parçalarla
  tanim('kutahya', 'yakin', 5.9, 13, () => {
    const Y = yapi(43), KO = 0x173f94, TU = 0x18a0ae, KI = 0xc8321f, BE = 0xf6f4ec, YE = 0x2f8a55, y0 = 2.6;
    const pr = [[0, 1.5], [.45, 1.65], [.8, 1.35], [1.3, 1.5], [2.2, 2.3], [3.4, 2.95], [4.6, 3.1], [5.7, 2.75], [6.6, 1.9], [7.3, 1.12], [8.2, .9], [9.2, 1.02], [9.9, 1.5], [10.3, 1.85]];
    const rad = y => { let i = 0; while (i < pr.length - 2 && pr[i + 1][0] < y) i++; const a = pr[max(0, i - 1)], b = pr[i], c = pr[i + 1], d = pr[min(pr.length - 1, i + 2)], t = (y - b[0]) / (c[0] - b[0]); return kar(b[1], c[1], t) + ((c[1] - b[1]) - (d[1] - a[1]) * .5) * t * (1 - t) * (t < .5 ? -1 : 1) * .35; };
    const yer = (a, y, o = .05) => { const q = rad(y) + o; return [sin(a) * q, y0 + y, cos(a) * q]; }, ciz = (P, r) => Y.yuz(P.map(p => yer(...p)), r);
    const YK = [0, .3, .45, .8, 1.05, 1.06, 1.35, 1.36, 2, 2.8, 3.6, 4.4, 5.2, 5.9, 5.91, 6.35, 6.36, 6.9, 7.3, 7.31, 7.6, 7.61, 8.4, 9.2, 9.6, 9.61, 9.95, 10.3];
    Y.yuzey(32, YK.length - 1, (u, v) => { const y = YK[Math.round(v * (YK.length - 1))], q = rad(y), a = u % 1 * T; return [cos(a) * q, y0 + y, sin(a) * q]; }, (k, x, y) => { y -= y0; k.copy(rg(y < .9 || y > 9.605 ? KO : y > 1.055 && y < 1.355 || y > 7.305 && y < 7.605 ? TU : y > 5.905 && y < 6.355 ? KO : BE)); }, true);
    Y.torna([[1.85, 10.3], [1.5, 9.95], [.95, 9.2]].reverse(), 24, 0x0f2a63, 0, y0, 0); Y.yuz(dizi(16, i => { const a = i / 16 * T; return [sin(a) * 1.55, y0 + 10, cos(a) * 1.55]; }), 0x0c1f49);
    const lale = (a, y, s, r) => { const w = s / rad(y); for (const d of [-1, 1]) { const P = [[a, y], [a + d * w * .07, y + .55 * s], [a + d * w * .44, y + 1.3 * s], [a + d * w * .42, y + .4 * s]]; ciz(d < 0 ? P : [P[0], P[3], P[2], P[1]], r); } ciz([[a, y], [a + .2 * w, y + .5 * s], [a, y + 1.25 * s], [a - .2 * w, y + .5 * s]], r === KI ? 0xe2523a : 0x2c62c4); };
    const cicek = (a, y, s, r, n = 7) => { for (let i = 0; i < n; i++) { const b = i / n * T, w = 1 / rad(y), q = (e, m) => [a + sin(b + e) * m * s * w, y + cos(b + e) * m * s]; ciz([[a, y], q(-.36, .8), q(0, 1), q(.36, .8)].reverse(), r); } ciz(dizi(6, i => { const b = -i / 6 * T; return [a + sin(b) * s * .28 / rad(y), y + cos(b) * s * .28, .08]; }), 0xf2c14a); };
    const sap = (P, r) => { for (let i = 0; i + 1 < P.length; i++) { const [a, y] = P[i], [b, z] = P[i + 1], w = .045 / rad(y); ciz([[a - w, y], [a + w, y], [b + w, z], [b - w, z]], r); } };
    const yap = (a, y, s, e) => { const w = s / rad(y); ciz([[a, y], [a + e * w * .75 + w * .1, y + s * .45], [a + e * w, y + s * 1.05], [a + e * w * .45 - w * .1, y + s * .7]], TU); };
    for (let i = 0; i < 6; i++) { const a = i / 6 * T; sap([[a, 1.5], [a + .03, 2.4], [a - .02, 3.3], [a, 4.1]], KO); lale(a, 4.05, 1.25, KI); yap(a, 1.8, 1.5, .8); yap(a, 1.8, 1.5, -.8); const b = a + PI / 6; sap([[b, 1.5], [b - .03, 2.2], [b, 2.8]], YE); cicek(b, 3.25, .72, KO, 8); cicek(b, 5.05, .5, KI, 6); for (const e of [-1, 1]) { yap(b, 1.6, .9, e * .7); cicek(b + e * .2, 4.25, .26, TU, 5); } }
    for (let i = 0; i < 16; i++) { const a = i / 16 * T; ciz([[a, 5.98], [a + .1, 6.13], [a, 6.28], [a - .1, 6.13]], i % 2 ? BE : 0xf2c14a); if (i % 2) { lale(a, 7.75, .55, i % 4 === 1 ? KI : KO); lale(a, 8.75, .42, TU); } ciz([[a, .5], [a + .12, .65], [a, .8], [a - .12, .65]], BE); ciz([[a, 9.68], [a + .1, 9.8], [a, 9.92], [a - .1, 9.8]], BE); }
    // Çinili sekizgen kaide ve fıskiye havuzu
    Y.sil(5.6, 5.8, 2.9, 8, [0xb9b1a2, 0xd9d2c2], 0, TEMEL, 0, PI / 8); Y.sil(5.1, 5.1, .06, 8, 0x3f9fc0, 0, .9, 0, PI / 8); Y.sil(2.5, 2.7, 1.5, 8, BE, 0, .9, 0, PI / 8); Y.sil(2.75, 2.75, .25, 8, KO, 0, 2.36, 0, PI / 8);
    for (let i = 0; i < 8; i++) Y.grup(0, 0, 0, i / 8 * T, 1, () => { Y.yuz([[-.75, 1.15, 2.53], [.75, 1.15, 2.53], [.75, 2.2, 2.4], [-.75, 2.2, 2.4]], KO); Y.yuz([[0, 1.25, 2.6], [.55, 1.67, 2.55], [0, 2.1, 2.5], [-.55, 1.67, 2.55]], i % 2 ? TU : BE); Y.yuz([[0, 1.45, 2.66], [.28, 1.67, 2.62], [0, 1.9, 2.58], [-.28, 1.67, 2.62]], KI); });
    return Y.bitir();
  });

  // 44 Malatya: dev kayısılar, biri çekirdeği görünecek biçimde yarılmış
  tanim('malatya', 'yakin', 10, 10.1, () => {
    const Y = yapi(44), govde = (s, yar) => { const kes = yar ? .5 : 1; // yarma düzlemi yüzeyin kendi u = 0 ve u = .5 çizgisidir
      Y.yuzey(yar ? 16 : 28, 14, (u, v) => { const a = u * kes * T, f = -PI / 2 + v * PI, c = cos(f), o = 1 - .13 * Math.exp(-(((a > PI ? a - T : a) - (yar ? 9 : PI / 2)) ** 2) * 26) * c, d = 1 - .1 * Math.exp(-((1 - v) ** 2) * 90); return [cos(a) * c * s * o * 1.02, s * 1 + sin(f) * s * .98 * d, sin(a) * c * s * o * .97]; },
        (k, x, y, z) => { const n = Y.G.fbm(x * .5 + 4, y * .5 + z * .3, 3); k.copy(rg(0xf09a26)).lerp(rg(0xdb4f22), yum(.42, .8, n + (x / s) * .18 + (y / s - 1) * .12)); if (n < .4) k.lerp(rg(0xf9bd4e), (.4 - n) * 3); }, true); };
    const yarim = s => { govde(s, 1); Y.yuz(dizi(28, i => { const a = -i / 28 * T; return [cos(a) * s, s + sin(a) * s * .97, .01]; }), 0xf6a93a); Y.yuz(dizi(24, i => { const a = -i / 24 * T; return [cos(a) * s * .9, s + sin(a) * s * .87, -.03]; }), 0xfbc364); Y.yuz(dizi(14, i => { const a = -i / 14 * T; return [cos(a) * s * .46, s + sin(a) * s * .54, -.07]; }), 0xd9852a);
      Y.yuzey(12, 7, (u, v) => { const a = u % 1 * T, f = -PI / 2 + v * PI; return [cos(a) * cos(f) * s * .38, s + sin(f) * s * .47, -.08 + sin(a) * cos(f) * s * .3]; }, (k, x, y) => k.set(0x7a4a26).multiplyScalar(.8 + .5 * Y.G.fbm(x * 3, y * 3, 2)), true); };
    // Hasır sepet/kasa
    Y.kutu(16.5, 2.9, 9, [0x7a5533, 0x9b7044], 0, TEMEL, 0); for (const [x, z, w, d] of [[0, 4.6, 17, .35], [0, -4.6, 17, .35], [8.35, 0, .35, 9.4], [-8.35, 0, .35, 9.4]]) for (let i = 0; i < 3; i++) Y.kutu(w, .62, d, [0xa87848, 0xc99a62], x, -.2 + i * .75, z); for (const x of [-8.3, -2.8, 2.8, 8.3]) Y.kutu(.55, 2.4, .5, 0x84592f, x, -.3, 4.7);
    const { R } = Y;
    Y.grup(-3.3, .9, -.4, -.25, 1, () => govde(3.7)); Y.grup(4.1, 1, .6, PI - .25, 1, () => { yarim(3); }); Y.grup(1.2, 1, -3.4, 1.4, 1, () => govde(2.5));
    for (let i = 0; i < 9; i++) { const x = [-7, -5.5, -.2, 1.3, 7.2, 6.9, -7.2, .6, 3][i], z = [3.3, 3.9, 3.6, 3.9, 3.6, -2.5, -2.8, 2.7, 3.9][i]; Y.ek(new THREE.IcosahedronGeometry(.85 + R() * .25, 1).scale(1, .95, 1), [0xdd6f22, 0xf7b245], x, 1.6, z); }
    Y.tup([[-3.3, 7.9, -.4, .2], [-3.1, 8.9, -.5, .15], [-2.3, 9.8, -.7, .14]], 6, 0x5f4326, 2); for (const [a, k, u] of [[.9, .5, 3.6], [2.5, .9, 3], [-1.2, .3, 3.2]]) Y.yaprak(-2.9, 9.1, -.5, u * 1.15, 2.6, a, k, 0x5c9a3a); Y.yaprak(1.2, 5.8, -3.2, 2.2, 1.3, .5, .5, 0x4f8d35);
    return Y.bitir();
  });

  // 45 Manisa: Sardes Mermer Avlusu, iki katlı sütunlu cephe
  tanim('manisa', 'orta', 26.5, 22.7, () => {
    const Y = yapi(45), M = [0xd9cbb0, 0xf1e7d2], K = 0xe9dcc3, GR = [0xb9a58c, 0xd8c8b0], KO = [0xa4583f, 0xc98a6c];
    Y.kutu(50, 3.4, 13, [0xa99a80, 0xd8ccb4], 0, TEMEL, -2); for (let i = 0; i < 3; i++) Y.kutu(44, .47, 1, K, 0, i * .47, 6.6 - i * .9 + .9); // basamaklar
    const y = 1.4, g = [[-14.5, 3], [-7.2, 2.6], [7.2, 2.6], [14.5, 3]].map(([x, a]) => ({ x, a, s: y + 4.2, h: a / 2, alt: y }));
    Y.kemerli({ x0: -22, x1: 22, alt: 0, tepe: 11, kal: 1.8, z: -5, gozler: [...g, { x: 0, a: 5.2, s: y + 5.6, h: 2.6, alt: y }], renk: GR, ic: 0x8d7c66, halka: K }); Y.kutu(44, 9, .5, 0x5b5044, 0, 1, -6.6);
    Y.kemerli({ x0: -22, x1: 22, alt: 11, tepe: 19.2, kal: 1.4, z: -5, gozler: [-18, -11, -4.6, 4.6, 11, 18].map(x => ({ x, a: 2, s: 15.4, h: 1, alt: 12.8 })), renk: GR, ic: 0x8d7c66, halka: K }); Y.kutu(44, 5, .4, 0x5b5044, 0, 12, -6.2);
    const cift = (x, w, yy, h, rr, r, alin) => { Y.kutu(w + 2, 1.1, 2.6, M, x, yy, -2.9); for (const s of [-1, 1]) { Y.sutun(x + s * w / 2, yy + 1.1, -2.7, h, rr, r, 9); Y.kutu(rr * 2.9, h * .06, rr * 2.9, 0xc9b590, x + s * w / 2, yy + 1.1 + h * .87, -2.7); } Y.kutu(w + 2.1, .8, 2.9, M, x, yy + 1.1 + h, -3); Y.kutu(w + 2.7, .45, 3.5, K, x, yy + 1.9 + h, -3); if (alin) { Y.yuz([[x - w / 2 - 1.35, yy + 2.35 + h, -1.3], [x + w / 2 + 1.35, yy + 2.35 + h, -1.3], [x, yy + 2.35 + h + alin, -1.3]], K); Y.cati(w + 2.7, 3.6, alin, 0xc9baa0, x, yy + 2.35 + h, -3.05, 0, 0); } };
    for (const s of [-1, 1]) { cift(s * 18.2, 3.2, y, 6.2, .5, M); cift(s * 11, 3.2, y, 6.2, .5, KO); cift(s * 4.4, 2.2, y, 6.2, .55, M); cift(s * 14.6, 3.2, 11, 4.6, .4, KO, 1.4); cift(s * 7.7, 3, 11, 4.6, .4, M, 1.4); Y.kutu(3, 2.2, 5.5, K, s * 23.4, y, -1); for (const z of [2, -.6]) Y.sutun(s * 23.4, 3.6, z, 6.2, .5, M, 9); Y.kutu(2.6, 1.2, 6, K, s * 23.4, 9.8, -.8); Y.kutu(2, 6.6, 1.6, GR, s * 23.4, 3.4, -4.4); }
    Y.kutu(44.6, 1.1, 2.6, M, 0, 9.9, -4.6); Y.kutu(45.4, .4, 3.2, K, 0, 11, -4.4); Y.kutu(44.4, .9, 2.2, M, 0, 18.7, -4.7);
    // Orta alınlık: kemeri yukarı kırılan üçgen
    for (const s of [-1, 1]) { Y.sutun(s * 3.5, 12.4, -2.7, 5.6, .5, M, 9); Y.kutu(1.7, 1.2, 2.6, M, s * 3.5, 11.2, -2.9); Y.kutu(2.2, 1.1, 3, K, s * 3.5, 18, -3); } Y.kemerli({ x0: -5, x1: 5, alt: 19, tepe: x => 22.6 - abs(x) * .62, kal: 3, z: -3.1, gozler: [{ x: 0, a: 4.6, s: 19.1, h: 2, alt: 19 }], renk: M, ic: 0xb7a78c, halka: K });
    return Y.bitir();
  });

  // 46 Kahramanmaraş: dondurma tezgâhı, kazanlar ve dev külah
  tanim('kahramanmaras', 'yakin', 7.8, 17.3, () => {
    const Y = yapi(46), KI = 0xb3202a, AL = 0xe8b84a, BE = 0xfbf5e6, BA = [0x9c5228, 0xe29a5c];
    Y.kutu(13, 2.35, 8.4, [0x9a8f80, 0xc9bfae], 0, TEMEL, 0); Y.kutu(10.4, 2.5, 2.8, [0x6e1118, KI], 0, .35, 1.6); Y.kutu(11, .28, 3.4, [0x7a4a24, 0xa86c38], 0, 2.85, 1.6);
    for (let i = 0; i < 5; i++) { const x = -4 + i * 2; Y.yuz([[x - .8, .7, 3.05], [x + .8, .7, 3.05], [x + .8, 2.5, 3.05], [x - .8, 2.5, 3.05]], AL); Y.yuz([[x - .68, .82, 3.1], [x + .68, .82, 3.1], [x + .68, 2.38, 3.1], [x - .68, 2.38, 3.1]], 0x8e1620); Y.yuz([[x, .95, 3.14], [x + .45, 1.6, 3.14], [x, 2.25, 3.14], [x - .45, 1.6, 3.14]], AL); Y.yuz([[x, 1.25, 3.18], [x + .22, 1.6, 3.18], [x, 1.95, 3.18], [x - .22, 1.6, 3.18]], KI); }
    for (const x of [-3.4, -1.2, 1]) { Y.torna([[.72, 0], [.85, .5], [.86, 1.05], [.95, 1.12], [.95, 1.25]], 14, BA, x, 3.12, 1.7); Y.top(.88, BE, x, 4.32, 1.7, 12, 1, .5, 1); }
    // Uzun saplı dondurma demiri
    Y.cubuk([1, 4.4, 1.7], [2.6, 7.2, 2.6], .07, .07, 0xb9c0c6, 6); Y.kutu(.6, .1, .8, 0xb9c0c6, 1, 4.6, 1.7);
    for (const x of [-5.2, 5.2]) for (const z of [3.4, -3]) { Y.cubuk([x, .3, z], [x, z > 0 ? 6.6 : 7.8, z], .14, .14, AL, 8); Y.top(.26, AL, x, z > 0 ? 6.7 : 7.9, z, 8); }
    Y.kutu(10.4, 5, .25, [0x7a1219, KI], 0, .35, -3); for (let i = 0; i < 4; i++) Y.pen(-3.75 + i * 2.5, 1.2, -2.87, 1.7, 3.2, 0, 0x5d0e15, AL, 2);
    // Çizgili gölgelik: önde kemerli saçak
    const n = 12; for (let i = 0; i < n; i++) { const a = -5.8 + i * 11.6 / n, b = a + 11.6 / n, r = i % 2 ? BE : KI; Y.cift([[a, 6.5, 4.3], [b, 6.5, 4.3], [b, 8.2, -3.3], [a, 8.2, -3.3]], r); Y.cift([[a, 6.5, 4.3], [a, 5.9, 4.32], [(a + b) / 2, 5.5, 4.34], [b, 5.9, 4.32], [b, 6.5, 4.3]], r); }
    // Dev külah ve salepli dondurma topları
    const X = 4.3, Z = .6, by = 8; Y.cubuk([X, 7, Z], [X, by + .2, Z], .5, .5, AL, 8);
    Y.torna([[.35, 0], [2.0, 4.8]], 20, (k, x, y, z) => { k.copy(rg(0xd9984e)).lerp(rg(0xf0c07c), (y - by) / 5); }, X, by, Z); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const q = t => { const a = i / 10 * T + s * t * 1.9, rr = .4 + 1.65 * t; return [X + sin(a) * rr, by + t * 4.8, Z + cos(a) * rr]; }; for (let j = 0; j < 4; j++) Y.cubuk(q(j / 4), q((j + 1) / 4), .05, .06, 0xa9682c, 3); } Y.torna([[1.95, 4.5], [2.25, 4.7], [2.25, 5.3], [1.9, 5.35]], 20, [0xc98540, 0xe8b46c], X, by, Z);
    const topu = (x, y, z, s, a, b) => Y.yuzey(18, 9, (u, v) => { const w = u % 1 * T, f = -PI / 2 + v * PI, d = 1 + .07 * sin(w * 5 + v * 9) * cos(f) + (v < .35 ? .09 : 0); return [x + cos(w) * cos(f) * s * d, y + sin(f) * s * .9, z + sin(w) * cos(f) * s * d]; }, (k, px, py) => k.copy(rg(a)).lerp(rg(b), kis((py - y) / s * .6 + .5, 0, 1)), true);
    topu(X - .85, by + 6.2, Z + .3, 1.35, 0xefe2c4, 0xfffbf0); topu(X + .95, by + 6.2, Z - .1, 1.3, 0x5f9b45, 0xa9cf74); topu(X, by + 7.9, Z, 1.35, 0xeadbbb, 0xfffdf4); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = .3 + (i % 4) * .22; Y.kutu(.16, .16, .16, 0x6fae3a, X + sin(a) * q, by + 9.13 - q * q * .55, Z + cos(a) * q, a); }
    // Bakır dibek ve külah kulesi
    Y.torna([[.5, 0], [.75, .3], [.45, .7], [.8, 1.7], [.9, 1.8]], 12, BA, -5.4, .35, 4); Y.cubuk([-5.4, 1.5, 4], [-5, 4.2, 3.6], .14, .1, 0x7a4a24, 6); for (let i = 0; i < 4; i++) Y.torna([[.05, 1.3], [.34, 0]].reverse(), 9, 0xe0a55c, 3.4, 3.13 + i * .34, 2.2);
    return Y.bitir();
  });

  // 47 Mardin: yamaca basamak basamak dizilen sarı taş evler, dilimli kubbe, minare ve tepedeki kale
  tanim('mardin', 'orta', 39.1, 29.9, () => {
    const Y = yapi(47), { R } = Y, C = [0xd3a765, 0xe0b777, 0xc79a58, 0xe8c68b], IS = [0xffd98a, 0xffc766, 0x4a3a2c, 0x3a3028];
    const zem = z => kis((16 - z) * .52, 0, 17);
    Y.dag(39, 34, 7, (x, z, d) => (1 - d ** 2.4) * (3 + zem(z)) * (1 - .25 * (x / 39) ** 2) - 1, katman(Y, [0xa98658, 0xb99566, 0x8f7147], .22));
    for (let j = 0; j < 6; j++) { const z = 14 - j * 5, en = 33 - j * 3.1 - (j ? 0 : 6), y = zem(z) * .97 - .4; let x = -en; while (x < en - 3) {
      const w = min(en - x + .5, 4.6 + R() * 4.2), h = 3.6 + R() * 1.8 + (R() < .35 ? 3 : 0), cx = x + w / 2, r = C[R() * 4 | 0], dz = R() * 1.2; x += w; if (j === 3 && abs(cx - 9) < 5.5) continue;
      Y.kutu(w, h + 4.5, 5.2, [0xa67c46, r], cx, y - 3.5, z - dz); Y.kutu(w + .25, .3, 5.4, 0xf0d8a6, cx, y + h + .95, z - dz);
      const k = h > 6.4 ? 2 : 1, n = max(1, floor(w / 1.8)); for (let q = 0; q < k; q++) for (let i = 0; i < n; i++) Y.pen(cx + (i - (n - 1) / 2) * w / n, y + 1.4 + q * 3.1, z - dz + 2.6, w / n * (q === k - 1 && n < 4 ? .62 : .42), q === k - 1 ? 2.1 : 1.7, 0, IS[R() * 4 | 0], i % 2 || k > 1 ? 0 : 0xf4e0b4, q === k - 1 ? 2 : 1);
      if (R() < .35) Y.kutu(w * .45, 2.4, 3, [0xa67c46, r], cx - w * .2, y + h + 1.1, z - dz - .8);
    } }
    // Ulu Cami: dilimli kubbe, işlemeli tek minare
    const uy = zem(-1) - .4; Y.kutu(11, 7.5, 6, [0xa67c46, 0xe0b777], 9, uy - 3.5, -1); for (let i = 0; i < 5; i++) Y.pen(5 + i * 2, uy + .7, 2.02, 1.3, 2.5, 0, IS[i % 2], 0xf4e0b4, 2);
    Y.sil(3, 3.1, 1.5, 12, 0xd9ae6c, 7.6, uy + 3.9, -1.2); Y.yuzey(32, 6, (u, v) => { const a = u % 1 * T, f = v * PI / 2, q = 2.9 * cos(f) * (1 + .06 * cos(a * 16)); return [7.6 + cos(a) * q, uy + 5.4 + sin(f) * 3.1, -1.2 + sin(a) * q]; }, 0xdcb374);
    const mx = 13.4, mz = -1.6; Y.kutu(2.6, 9, 2.6, [0xa67c46, 0xe0b777], mx, uy - 3, mz); Y.sil(.95, 1.05, 11, 12, [0xd3a765, 0xefcf97], mx, uy + 6, mz); for (const q of [7.6, 10.4, 13.2]) { Y.sil(1.18, 1.12, .35, 12, 0xf6e0b2, mx, uy + q, mz); for (let i = 0; i < 6; i++) Y.pen(mx + sin(i * T / 6) * 1.02, uy + q + .6, mz + cos(i * T / 6) * 1.02, .42, 1.6, i * T / 6, 0xa97c40, 0, 1); }
    Y.sil(1.6, 1, .6, 12, 0xe0b777, mx, uy + 16.6, mz); Y.sil(1.6, 1.6, .7, 12, 0xefcf97, mx, uy + 17.2, mz); Y.sil(.7, .75, 2, 10, 0xe0b777, mx, uy + 17.9, mz); Y.kubbe(mx, uy + 19.9, mz, .85, [0xc79a58, 0xefcf97], { bas: 1.5, n: 10, m: 4 });
    // Kale kayalığı
    Y.yuzey(26, 4, (u, v) => { const a = u % 1 * T, n = Y.G.fbm(cos(a) * 2 + 8, sin(a) * 2 + v * .6, 3), q = (v < .99 ? 1 : .0) * (1.08 - v * .12 + (n - .5) * .3); return [cos(a) * 21 * q, 13 + min(v, .75) * 13 + (n - .5) * 1.4, -22 + sin(a) * 8 * q]; }, katman(Y, [0xb48a56, 0xd0a56c, 0x9d7646], .5));
    Y.sur([[-18, -18], [-9, -15.4], [2, -15], [11, -15.6], [18, -18.5]].map(p => [...p, 21.4]), 3.4, 1, [0xb48a56, 0xdcb478], 2.4); for (const [x, z] of [[-18, -18], [-3, -15], [11, -15.6], [18, -18.5]]) Y.burc(x, z, 1.7, 27, [0xa67c46, 0xdcb478], 8, 0, 6);
    return Y.bitir();
  }, [[-20, 5, 17, 0xffc060], [0, 5, 17, 0xffb850], [20, 6, 16, 0xffc060], [-12, 12, 6, 0xffb850], [9, 14, 3, 0xffd080], [13.4, 28, -1, 0xffe0a0], [0, 26, -13, 0xffc878], [-24, 11, 7, 0xffb850]]);

  // 48 Muğla: Bodrum Kalesi, kayalık yarımadada iç içe surlar ve kare kuleler
  tanim('mugla', 'ufuk', 74.1, 54.1, () => {
    const Y = yapi(48), K = [0xa69680, 0xd8cbb2], K2 = [0xb0a08a, 0xe3d8c2], F = (x, z) => 5 + 9 * yum(1, .1, hypot(x / 60, z / 36));
    Y.dag(74, 36, 6, (x, z, d) => { const q = hypot(x / 70, z / 44); return (1 - yum(.72, 1.04, q + .12 * (Y.G.fbm(x * .06, z * .06, 3) - .5))) * F(x, z) - 1.6; }, katman(Y, [0x8f8468, 0xb0a283, 0x7d7a52], .35, 1, 0x7f8a4a));
    const kule = (x, z, w, h, r = K, bay = 0) => { const y = F(x, z) - 2; Y.burc(x, z, w, h, r, 4, y, 12); Y.kutu(w * 2.16, .5, w * 2.16, 0xe9dfca, x, y + h - 3, z); for (const a of [0, PI / 2, -PI / 2]) for (const [q, b] of [[.62, -.4], [.62, .4]]) Y.pen(x + sin(a) * w * 1.01 + cos(a) * b * w, y + h * q, z + cos(a) * w * 1.01 - sin(a) * b * w, 1, 2.4, a, 0x4a4238); if (bay) { Y.cubuk([x, y + h, z], [x, y + h + 9, z], .18, .12, 0xdedede, 4); Y.cift([[x, y + h + 5.6, z], [x + 5.4, y + h + 5.9, z + .5], [x + 5.4, y + h + 9.1, z + .5], [x, y + h + 8.9, z]], 0xd21f2c); } };
    const D = [[-54, 6], [-46, 20], [-24, 27], [2, 29], [26, 25], [46, 16], [53, -2], [40, -19], [12, -25], [-20, -24], [-44, -15], [-54, 6]]; Y.sur(D.map(([x, z]) => [x, z, F(x, z) - 3]), 9, 2, K, 6.5); for (const [x, z] of D.slice(0, 7)) Y.burc(x, z, 3.6, 12, K, 9, F(x, z) - 3, 6);
    Y.sur([[-34, 4], [-26, 15], [4, 17], [27, 13], [34, -2], [20, -13], [-18, -14], [-34, 4]].map(([x, z]) => [x, z, F(x, z) - 2]), 11, 1.8, K2, 6.5);
    kule(-6, -4, 6.4, 33, K2, 1); kule(9.5, -5, 5.2, 28, K2); kule(33, 6, 5.6, 23, K, 1); kule(-32, 6, 5, 21); kule(-20, -10, 4.4, 20); Y.burc(20, 14, 4.6, 17, K, 12, 8, 9);
    // Şapel/cami, avlu evleri ve ağaçlar
    Y.kutu(9, 9, 6, K2, 14, 8, 6); Y.cati(10, 7, 2.6, KIREMIT, 14, 17, 6, 0, 0); Y.sil(.9, 1, 12, 8, 0xeae0cc, 20, 12, 5); Y.sil(0, 1.2, 4, 8, KURSUN, 20, 24, 5); for (const [x, z, w] of [[-14, 10, 9], [-22, 0, 7], [22, -4, 8]]) { Y.kutu(w, 8, 6, K2, x, F(x, z) - 1, z); Y.cati(w + 1, 7, 2.2, KIREMIT, x, F(x, z) + 7, z); }
    for (const [x, z, h] of [[-10, 12, 9], [-4, 12, 8], [2, 10, 10], [27, 4, 9], [-27, 9, 8]]) Y.servi(x, F(x, z) - 1, z, h + 6); return Y.bitir();
  }, [[-6, 47, -4, 0xffd9a0], [33, 26, 6, 0xffcf90], [-32, 25, 6, 0xffcf90], [0, 12, 31, 0xffb870]]);

  // 49 Muş: kendiliğinden açan kızıl laleler
  tanim('mus', 'yakin', 13.5, 12.4, () => {
    const Y = yapi(49), { R } = Y; Y.dag(13.4, 24, 5, (x, z, d) => 1.5 * (1 - d * d) - .3 + .5 * Y.G.perlin(x * .3, z * .3), (k, x, y, z) => k.copy(rg(0x4d7a2e)).lerp(rg(0x86a543), Y.G.fbm(x * .4, z * .4, 2)));
    const lale = (x, z, h, s, eg, r1, r2) => { const X = x + sin(eg) * h * .16, Z = z + cos(eg) * h * .12, y = h; Y.tup([[x, -.5, z, s * .13], [x + (X - x) * .25, h * .45, z + (Z - z) * .25, s * .1], [X, y, Z, s * .11]], 7, 0x4f8a38, 3);
      const f = (dis, ic) => (u, v) => { const a = (ic ? 1 - u : u) % 1 * T, dal = abs(cos(a * 1.5 + dis)), ust = 1.25 + .75 * dal ** .7, q = s * (sin(min(1, v * 1.35) * PI / 2) ** .7 * (1 - .22 * yum(.55, 1, v)) + .16 * v ** 6 * dal) * (1 - .07 * (1 - dal)) * (ic ? .9 : dis ? .93 : 1); return [X + cos(a) * q, y + v * s * ust + (ic ? .05 : 0), Z + sin(a) * q]; };
      const renk = (k, px, py) => { const t = (py - y) / (s * 2); k.copy(rg(r1)).lerp(rg(r2), yum(.1, .9, t)); if (t < .14) k.lerp(rg(0xe9b22e), .75); };
      Y.yuzey(24, 6, f(0, 0), renk, true); Y.yuzey(24, 6, f(PI / 2, 0), renk, true); Y.yuzey(18, 4, f(0, 1), (k, a, b) => { const t = (b - y) / (s * 2); k.copy(rg(0x241018)).lerp(rg(0x9c1420), yum(.1, .6, t)); }, true);
      for (let i = 0; i < 6; i++) Y.cubuk([X, y + s * .3, Z], [X + sin(i) * s * .25, y + s * 1.2, Z + cos(i) * s * .25], s * .03, s * .06, 0x2a1a20, 3);
      for (const [a, u] of [[eg + 1.8, .62], [eg - 1.3, .5]]) { let on = null; for (let i = 0; i <= 4; i++) { const t = i / 4, w = s * .42 * sin(PI * (t * .85 + .12)), o = h * u * t, X1 = x + sin(a) * o * .55, Z1 = z + cos(a) * o * .55, Y1 = .3 + h * u * 1.35 * (t - .32 * t * t), q = [[X1 - cos(a) * w, Y1 + w * .3, Z1 + sin(a) * w], [X1, Y1, Z1], [X1 + cos(a) * w, Y1 + w * .3, Z1 - sin(a) * w]]; if (on) for (const m of [0, 1]) Y.cift([on[m], on[m + 1], q[m + 1], q[m]], i > 2 ? 0x6ea04a : 0x4a8038); on = q; } } };
    lale(0, 0, 8.4, 1.95, .5, 0x9e0f1c, 0xe8342c); lale(-5.4, 1.6, 6, 1.6, -1, 0xa81020, 0xee4030); lale(5.2, 2.2, 5.4, 1.5, 1.3, 0x9a0d1a, 0xe02c28);
    for (let i = 0; i < 56; i++) { const a = R() * T, q = 5 + R() * 7.6, x = cos(a) * q, z = sin(a) * q, h = 1.4 + R() * 1.2, y = .2; if (hypot(x, z) > 12.9) continue; Y.sil(.03, .05, h, 3, 0x4f8038, x, y - .2, z, 0, false); Y.sil(.3, .1, .5, 5, [0x7e0c18, 0xe03428], x, y + h - .25, z, 0, false); Y.sil(.17, .3, .3, 5, 0xf04a38, x, y + h + .24, z, 0, false); Y.yaprak(x, y, z, .9, .35, a, .9, 0x558c3c); }
    return Y.bitir();
  });

  // 50 Nevşehir: Ürgüp Üç Güzeller, koyu şapkalı üç peribacası
  tanim('nevsehir', 'orta', 26.1, 23.4, () => {
    const Y = yapi(50), KR = [0xe9c39a, 0xf2d6b2, 0xd9a47c, 0xefcda6], zem = (x, z) => 3.4 * Math.exp(-((x / 19) ** 2 + (z / 9) ** 2)) - .5;
    Y.dag(26, 40, 8, (x, z, d) => (zem(x, z) + 1.8 * (Y.G.sirt(x * .09, z * .09, 3) - .5)) * (1 - d ** 5) - d ** 5, katman(Y, [0xe2b288, 0xecc8a0, 0xcf9670], .8));
    const peri = (x, z, h, r, sr, eg) => { const y = zem(x, z) - 1.5, s = x * 3.1 + 40;
      Y.yuzey(22, 16, (u, v) => { const a = u % 1 * T, q = v < .1 ? kar(1.5, 1.12, v / .1) : kar(1.12, .5, ((v - .1) / .9) ** .8), n = 1 + .3 * (Y.G.fbm(s + cos(a) * 1.4, sin(a) * 1.4 + v * 1.5, 3) - .5) - .09 * (1 - v) * Math.pow(abs(sin(a * 4 + s)), 3) + .05 * sin(v * 40) * (v > .15 ? .5 : 0); return [x + cos(a) * r * q * n + eg * v, y + v * (h + 1.5), z + sin(a) * r * q * n]; }, katman(Y, KR, .42, .5));
      const cy = y + h + 1.2; Y.kaya(x + eg, cy - .25, z, sr * .82, 1, sr * .8, [0xa97d63, 0x7a5a4c], { nu: 14, nv: 3, guc: .14, pro: v => [v < .99 ? 1 : 0, min(1, v * 1.5)] });
      Y.kaya(x + eg, cy + .55, z, sr * 1.12, sr * 1.2, sr * 1.02, (k, a, b, c) => k.copy(rg(0x4d3a35)).lerp(rg(0x8a6a5a), Y.G.fbm(a * .5, b * .7 + c * .4, 3)), { nu: 16, nv: 7, guc: .3, sik: 1.2, pro: v => [v < .16 ? kar(.72, 1.05, v / .16) : max(0, 1.05 - .88 * ((v - .16) / .84) ** 1.5) * (v > .99 ? 0 : 1), v] }); };
    peri(-6.4, 1, 14.6, 3.3, 2.5, .3); peri(6, -.6, 17.2, 3.7, 2.8, -.4); peri(.6, 2.6, 9.2, 2.1, 1.6, .1);
    // Ufak konik oluşumlar
    for (const [x, z, h, r] of [[-14, -2, 5.5, 3], [14.5, 1.5, 4.8, 2.8], [-10, 5.5, 3, 2], [11.5, -6, 6, 3]]) Y.kaya(x, -1.2, z, r, h + 1, r, katman(Y, KR, .6), { nu: 12, nv: 6, guc: .3, pro: v => [kar(1.1, .12, v ** .8) * (v > .99 ? 0 : 1), v] }); return Y.bitir();
  });

  // 51 Niğde: Tyana (Kemerhisar) su kemeri; bir ucu yıkılmış tek sıra yüksek kemerler
  tanim('nigde', 'orta', 38.6, 13, () => {
    const Y = yapi(51), { R } = Y, K = [0xb9ab8f, 0xeadfc6], L = 0xf0e6d0, B = 6.6, N = 9, x0 = -37, g = dizi(N, i => ({ x: x0 + 1.9 + B * (i + .5), a: 4.5, s: 8.6, h: 2.25, alt: TEMEL }));
    const xs = x0 + 1.9 + B * N - 1; Y.kemerli({ x0: x0 + 1, x1: xs + 1.05, tepe: x => x > xs - 3 ? 11.6 + 1.6 * (Y.G.perlin(x * .9, 3)) : 12.6, kal: 2.6, gozler: g, renk: K, ic: 0xa79878, halka: [0xd8cbae, 0xf4ecd8], halkaEn: .75, adim: 1.2 });
    Y.kutu(xs - x0 - 4, .45, 3.3, L, (xs + x0) / 2 - 1.4, 11.75, 0); for (const s of [-1, 1]) Y.kutu(xs - x0 - 6, .75, .55, [0xcdbf9f, L], (xs + x0) / 2 - 2.4, 12.2, s * 1.05);
    for (let i = 0; i <= N; i++) { const x = x0 + 1.9 + B * i, w = i === 0 ? 1.8 : 2.1; Y.kutu(w + .55, .42, 3.2, L, i ? x : x + .1, 8.2, 0); Y.kutu(w + .6, 2.9, 3.3, [0xa2947a, 0xd6c9ac], i ? x : x + .1, TEMEL, 0); for (let j = 0; j < 4; j++) for (const s of [-1, 1]) { const q = R(); Y.kutu(w * (.4 + q * .3), .7, .12, q > .5 ? 0xd9ccb0 : 0xc3b496, x + (R() - .5) * .8, 1.4 + j * 1.7, s * 1.3); } }
    // Kopuk ayaklar ve düşmüş bloklar
    for (const [x, h] of [[xs + 7.2, 7], [xs + 13, 3.6]]) Y.kemerli({ x0: x - 1, x1: x + 1, tepe: q => h + 1.5 * Y.G.perlin(q * 1.3, h), kal: 2.5, renk: K, adim: .5 }); for (let i = 0; i < 16; i++) { const s = .7 + R() * .8; Y.grup(xs + 2 + R() * 13, -.3 + R() * .2, (R() - .4) * 9, R() * 6, 1, () => Y.kutu(s * 1.6, s + .3, s, K, 0, 0, 0, 0, .92)); }
    for (const [x, z, h] of [[-30, -6, 7], [-12, -7, 8], [10, -6, 6.5]]) Y.agac(x, 0, z, h); return Y.bitir();
  });

  // 52 Ordu: Boztepe; kalkış pisti, havada üç yamaç paraşütü ve teleferik
  tanim('ordu', 'orta', 30.1, 31.5, () => {
    const Y = yapi(52), tepe = (x, z) => 11 * Math.exp(-(((x + 11) / 13) ** 2 + ((z + 3) / 11) ** 2));
    Y.dag(30, 40, 9, (x, z, d) => tepe(x, z) * (1 - d ** 6) - d ** 5 + .7 * Y.G.perlin(x * .15, z * .15) * (1 - d), (k, x, y, z) => k.copy(rg(0x3f7a30)).lerp(rg(0x8db84e), Y.G.fbm(x * .15, z * .15, 3)));
    const parasut = (x, y, z, ry, w, R1, R2) => Y.grup(x, y, z, ry, 1, () => {
      const n = 18, kes = (u, v, ust) => { const a = (u - .5) * 2.1, k = sqrt(max(0, 1 - (2 * u - 1) ** 2)) * .55 + .45, q = w * .55 + ust * k * w * .055 * sin(PI * min(1, v * 1.25 + .08)); return [sin(a) * q, cos(a) * q - w * .55, (v - .4) * w * .3 * k]; };
      for (const u of [1, -.25]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const P = [kes(i / n, j / 3, u), kes(i / n, (j + 1) / 3, u), kes((i + 1) / n, (j + 1) / 3, u), kes((i + 1) / n, j / 3, u)], e = abs(i - (n - 1) / 2), r = j === 2 && u > 0 ? 0xffffff : e > 7 ? R2 : e < 2.5 ? 0xffffff : e % 4 < 2 ? R1 : R2; Y.yuz(u > 0 ? P : P.reverse(), r); }
      const py = -w * .78; for (const s of [-1, 1]) for (const u of [.04, .2, .35, .46]) for (const v of [.15, .75]) Y.cubuk(kes(.5 + s * (.5 - u), v, 0), [s * .3, py + 1.5, .1], .025, .02, 0xe8e8e8, 3);
      Y.tup([[0, py + .1, -.3, .3, .35], [0, py + .7, -.35, .42, .4], [0, py + 1.35, -.1, .32, .28], [0, py + 1.6, 0, .15]], 8, R2, 2); Y.top(.3, R1, 0, py + 1.95, .05, 8); for (const s of [-1, 1]) { Y.tup([[s * .18, py + .2, 0, .19], [s * .2, py + .3, .9, .16], [s * .2, py - .5, 1.25, .11], [s * .2, py - .6, 1.5, .1]], 6, 0x26324a, 2); Y.cubuk([s * .4, py + 1.3, 0], [s * .75, py + 1.95, .2], .11, .09, R2, 5); } });
    parasut(2, 27, 6, .35, 13, 0xf0402c, 0xffb020); parasut(17, 20, 2, -.35, 10, 0x1e90d8, 0xf6d21e); parasut(-14, 31, -4, .9, 9, 0x7a3cc0, 0x2fc48a);
    // Ahşap kalkış rampası, rüzgâr hortumu, seyir kahvesi
    Y.kutu(7, 1, 6, [0x7d5632, 0xb0814e], -9, 9.9, 1); for (let i = 0; i < 6; i++) Y.cift([[-12.4, 10.93 - i * .55, 4 + i * .9], [-5.6, 10.93 - i * .55, 4 + i * .9], [-5.6, 10.4 - i * .55, 4.9 + i * .9], [-12.4, 10.4 - i * .55, 4.9 + i * .9]], i % 2 ? 0xc9995e : 0xb0814e); for (const x of [-12.2, -9, -5.8]) Y.cubuk([x, 3, 8.6], [x, 7.8, 9.2], .15, .15, 0x6b4628, 5);
    Y.cubuk([-4.8, 9, -2], [-4.8, 16, -2], .1, .07, 0xeeeeee, 5); for (let i = 0; i < 4; i++) Y.ek(new THREE.CylinderGeometry(.5 - i * .08, .58 - i * .08, .7, 8, 1, true), i % 2 ? 0xffffff : 0xf05020, -4.5 + .4 + i * .7, 15.7 - i * .12, -2, 0, 0, -PI / 2);
    Y.kutu(6, 3, 4.4, [0x8a6a4a, 0xf0e2c8], -15, 9.2, -5); Y.cati(7.6, 6, 2, KIREMIT, -15, 12.2, -5); for (const x of [-17, -15, -13]) Y.pen(x, 10, -2.78, 1.2, 1.5, 0, PEN, 0x6b4628);
    // Teleferik direği ve iki kabin
    const D = [22, -6]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Y.cubuk([D[0] + a * 1.4, TEMEL, D[1] + b * 1.4], [D[0] + a * .4, 17, D[1] + b * .4], .16, .13, 0xc9d2d8, 5); for (let i = 0; i < 5; i++) { const s = 1.4 - i * .19, y = i * 3.3; for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1], [-1, -1, -1, 1]]) Y.cubuk([D[0] + a * s, y, D[1] + b * s], [D[0] + c * s * .85, y + 3.2, D[1] + d * s * .85], .08, .08, 0xaab5bd, 3); } Y.kutu(5, .4, .6, 0xc9d2d8, D[0], 17, D[1]);
    const ip = (x, t) => { const u = (x + 15) / 37, y = kar(14.6, 17.4, u) - 5 * u * (1 - u); return [x, y, kar(-5, -6, u) + t]; }; for (const s of [-2.2, 2.2]) for (let i = 0; i < 6; i++) Y.cubuk(ip(-15 + i * 37 / 6, s), ip(-15 + (i + 1) * 37 / 6, s), .06, .06, 0x4a5058, 3);
    for (const [x, s, r] of [[4, 2.2, 0xd9352b], [13, -2.2, 0x2a6fc0]]) { const [a, b, c] = ip(x, s); Y.cubuk([a, b, c], [a, b - 1.4, c], .07, .07, 0x4a5058, 4); Y.kutu(1.9, .8, 1.6, r, a, b - 3.4, c); Y.kutu(1.86, .95, 1.56, 0x9fc6d8, a, b - 2.6, c); Y.kutu(2, .25, 1.7, r, a, b - 1.65, c); }
    for (const [x, z, h] of [[-24, 4, 6], [-20, 8, 7], [-3, -11, 7], [6, -8, 6], [-26, -4, 7]]) Y.cam(x, tepe(x, z) - .3, z, h); return Y.bitir();
  });

  // 53 Rize: ince belli çay bardağı biçimli cam bina
  tanim('rize', 'orta', 25.1, 33.8, () => {
    const Y = yapi(53), P = [[0, 6.2], [1.5, 7.6], [4, 8.6], [7, 8.7], [10, 7.9], [13, 6.5], [16, 5.7], [19, 5.75], [22, 6.6], [25, 7.7], [28, 8.4], [30, 8.6]], y0 = 3.2, n = 30, kat = 15;
    const rad = y => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < y) i++; const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], t = (y - b[0]) / (c[0] - b[0]); return .5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t * t + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t ** 3); };
    Y.yuzey(n, kat, (u, v) => { const a = u % 1 * T, q = rad(v * 30) - .12; return [cos(a) * q, y0 + v * 30, sin(a) * q]; }, (k, x, y) => k.set(y - y0 > 23.9 ? 0xcfdfe4 : 0x5a1a0a));
    for (let j = 0; j < kat; j++) { const a0 = j * 2 + .14, a1 = j * 2 + 1.86, cay = j < 12; for (let i = 0; i < n; i++) { const b = (i + .06) / n * T, c = (i + .94) / n * T, q = rad(a0), s = rad(a1), h = ((i * 7 + j * 13) % 5) / 5; const r = cay ? [0x9c2a0c, 0xb5380f, 0xc64a14, 0xaa300d, 0xd85a1c][(i * 7 + j * 3 + (i * j) % 4) % 5] : [0xa9cfdc, 0x8fbccd, 0xbfe0ea][(i + j) % 3]; Y.yuz([[sin(b) * q, y0 + a0, cos(b) * q], [sin(c) * q, y0 + a0, cos(c) * q], [sin(c) * s, y0 + a1, cos(c) * s], [sin(b) * s, y0 + a1, cos(b) * s]], cay ? [r, h > .5 ? 0xe8742a : r] : r, y0 + a0, y0 + a1); } }
    Y.torna([[8.45, 30], [8.95, 30], [8.95, 30.5], [8.3, 30.5], [8.0, 26]], n, 0xf2f6f7, 0, y0, 0); Y.sil(7.95, 7.95, .1, n, 0xb8440f, 0, y0 + 26, 0);
    // Tabak: altın yaldızlı porselen, altında zemin kat
    Y.torna([[6, 0], [11.4, .7], [14.6, 1.9], [14.9, 1.95], [14.6, 2.15], [11.2, 1.1], [6.4, .9]], 40, (k, x, y, z) => { const q = hypot(x, z); k.set(q > 14.3 ? 0xd9a93a : q > 13 && y > 2.4 ? 0xc22a2a : 0xf7f4ec); }, 0, y0 - 1, 0); Y.sil(9.4, 9.8, 4.2, 24, [0x8d9298, 0xd5d9da], 0, TEMEL, 0); for (let i = 0; i < 18; i++) { const a = (i + .5) / 18 * T; Y.pen(sin(a) * 9.55, .2, cos(a) * 9.55, 2.3, 1.7, a, 0x3b5a68, 0xf2f2ee); }
    // Çay kaşığı ve çevrede çay ocakları
    Y.tup([[13, 5, 3, .5, .14], [14.2, 5, 5, .9, .16], [12.9, 4.9, 6.6, .35, .12], [8, 6, 10.8, .2, .1], [3, 6.2, 13.6, .3, .1]].map(p => [p[0], p[1] + .1, ...p.slice(2)]), 8, 0xd5dce0, 3);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 16; i++) { const a = (i + .5 * (j % 2)) / 16 * T + .1, q = 18 + j * 3; if (cos(a) > .93) continue; Y.ek(new THREE.IcosahedronGeometry(1.6, 0).scale(1.35, .75, .75), [0x2f6a26, 0x79b043], sin(a) * q, .5, cos(a) * q, 0, a); } return Y.bitir();
  }, [[0, 24, 8, 0xffa860], [6, 4, 10, 0xffe0b0], [-6, 4, 10, 0xffe0b0]]);

  // 54 Sakarya: Acarlar Longozu, suya basmış dişbudaklar ve ahşap yürüyüş yolu
  tanim('sakarya', 'orta', 26.6, 20.4, () => {
    const Y = yapi(54), { R } = Y; Y.yuzey(36, 3, (u, v) => { const a = u % 1 * T, q = [25, 24, 22.4, 0][Math.round(v * 3)] * (v < 1 ? 1 + .16 * (Y.G.fbm(cos(a) * 1.5 + 5, sin(a) * 1.5 + 5, 2) - .5) : 0); return [cos(a) * q, [TEMEL, .35, .1, .1][Math.round(v * 3)], sin(a) * q]; }, (k, x, y, z) => { const q = hypot(x, z); q > 21.4 ? k.copy(rg(0x5f7a38)).lerp(rg(0x44602c), R()) : k.copy(rg(0x35584c)); });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 4 + i * 1.8; Y.yuz(dizi(8, j => { const b = j / 8 * T; return [cos(a) * q + sin(b) * (3 + i % 3), .14 + i * .004, sin(a) * q + cos(b) * 1.1]; }), i % 2 ? 0x4d7468 : 0x6f9486); }
    const agac = (x, z, h, r) => { const e = R() * 6, l = (R() - .5) * 2.5; Y.yuzey(9, 5, (u, v) => { const a = u % 1 * T, k = (1 - v) ** 5, q = r * (1 - .55 * v) + k * r * 1.5 * (.55 + .45 * cos(a * 4 + e)), t = v; return [x + cos(a) * q + l * t * t, TEMEL + v * (h * .72 + 2), z + sin(a) * q]; }, (k, a, y, c) => k.copy(rg(y < 1.2 ? 0x3c3a28 : 0x6f6a50)).lerp(rg(0x8f8a6c), kis(y / 14 + R() * .2 - .1, 0, 1)), true);
      for (const s of [-1, 1]) Y.cubuk([x + l * .4, h * .5, z], [x + l * .6 + s * h * .18, h * .78, z + s * 1.2], r * .32, r * .12, 0x6f6a50, 5);
      for (const [a, b, c, q] of [[l, .84, 0, .25], [l * .6 + h * .17, .72, 1, .19], [l * .6 - h * .17, .74, -1, .2]]) Y.ek(Y_top(h * q), (k, px, py, pz) => k.copy(rg(0x33602a)).lerp(rg(0x8fb54a), kis((py - b * h) / (h * q) * .5 + .4 + (R() - .5) * .25, 0, 1)), x + a, b * h, z + c); };
    const Y_top = s => new THREE.IcosahedronGeometry(s, 1).scale(1.15, .72, 1.1);
    for (const [x, z, h, r] of [[-16, -9, 17, .75], [-7, -12, 20, .85], [4, -14, 18, .75], [14, -10, 19, .85], [-18.5, 3, 15, .65], [-9, -1, 18, .8], [10, -1, 17, .8], [19, 1, 15, .65], [-12, 10.5, 14, .65], [13, 11, 13.5, .6]]) agac(x, z, h, r);
    // Yürüyüş yolu, kayık, nilüfer, saz
    const yol = u => [kar(-21, 21, u), 1.35, 5.2 + 2.6 * sin(u * 5)]; for (let i = 0; i < 26; i++) { const [x, y, z] = yol(i / 26), [X, , Z] = yol((i + 1) / 26); Y.grup((x + X) / 2, y, (z + Z) / 2, -atan2(Z - z, X - x), 1, () => { Y.kutu(1.45, .16, 2.4, i % 2 ? 0xa98456 : 0x94703f, 0, 0, 0); if (i % 3 === 0) for (const s of [-1.1, 1.1]) { Y.kutu(.18, 4.6, .18, 0x6f5232, 0, -3.3, s); } }); if (i % 3 === 0 && i < 24) { const [a, , c] = yol((i + 3.5) / 26); for (const s of [-1.1, 1.1]) Y.cubuk([(x + X) / 2, 2.6, (z + Z) / 2 + s], [a, 2.6, c + s], .07, .07, 0x86643c, 4); } }
    Y.grup(3, .1, 13, .5, 1, () => { Y.yuzey(6, 10, (u, v) => { const a = PI * (1 - u), w = sin(PI * v) ** .6 * .85, s = abs(2 * v - 1) ** 3 * .45; return [cos(a) * w, .75 - sin(a) * .8 * sin(PI * v) ** .4 + s, (v - .5) * 5.4]; }, 0x7a4a26); Y.yuz(dizi(12, i => { const a = i / 12 * T; return [sin(a) * .74, .5, cos(a) * 2.4]; }), 0x4a2f1a); for (const z of [-1, 1]) Y.kutu(1.5, .1, .4, 0xb0814e, 0, .62, z); });
    for (let i = 0; i < 32; i++) { const a = R() * T, q = 5 + R() * 15.5, x = cos(a) * q, z = sin(a) * q, s = .5 + R() * .4, b = R() * 6; Y.yuz(dizi(6, j => { const c = b + j / 6.6 * T; return [x + sin(c) * s, .19 + i * .001, z + cos(c) * s]; }), i % 3 ? 0x5f9440 : 0x7bab4c); if (i % 3 === 0) Y.sil(.32, .08, .34, 6, [0xe9d44a, 0xfffaf0], x, .2, z, 0, false); }
    for (let i = 0; i < 26; i++) { const a = R() * T, x = cos(a) * 21.5, z = sin(a) * 21.5; for (let j = 0; j < 2; j++) Y.cubuk([x + j * .5, 0, z], [x + j * .6 + R() - .5, 2 + R(), z + R() - .5], .06, .02, 0x7f9a48, 3); } return Y.bitir();
  });

  // İnsan heykeli için gövde öğeleri 55'te; dört ayaklılar 58, 62, 75'te tup() ile kurulur
  // 55 Samsun: Amazon savaşçısı, mızrak ve hilal kalkan; iki yanda aslanlar
  tanim('samsun', 'orta', 16.4, 25, () => {
    const Y = yapi(55), BR = 0x8a6236, br = (k, x, y, z) => k.copy(rg(0x6d4a28)).lerp(rg(0xd8a860), kis(.25 + Y.G.fbm(x * .5, y * .35 + z * .3, 3) * .55 + y * .008, 0, 1)), TN = [0x9a938c, 0xd4cec4];
    Y.kutu(30, 2.7, 13, TN, 0, TEMEL, 0); Y.kutu(26.4, .6, 10.4, TN, 0, .7, 0); Y.kutu(8.4, 4.6, 7, [0x77706a, 0xb9b1a6], 0, 1.3, -.6, 0, .92); Y.kutu(8.6, .5, 7.2, 0xd8d2c6, 0, 5.8, -.6); Y.yuz([[-2.6, 2.4, 2.85], [2.6, 2.4, 2.85], [2.6, 4.7, 2.72], [-2.6, 4.7, 2.72]], BR); 
    Y.grup(0, 6.3, -.6, 0, 1.18, () => {
      Y.tup([[-1, .15, .3, .5, .35], [-1, .5, 0, .42], [-1.05, 2.1, .05, .58], [-1, 3.3, .1, .52], [-.8, 5.2, 0, .82]], 10, br); Y.tup([[1.3, .15, 1.3, .5, .35], [1.3, .5, 1, .42], [1.2, 2.1, .95, .58], [1.05, 3.3, .9, .52], [.75, 5.2, .1, .82]], 10, br);
      for (const [x, z] of [[-1, .55], [1.3, 1.55]]) Y.tup([[x, .22, z - .6, .34, .25], [x, .25, z, .4, .25], [x, .15, z + .75, .25, .12]], 7, br, 2); for (const [x, z] of [[-1.05, .05], [1.2, .95]]) Y.sil(.72, .6, .5, 10, 0xb98848, x, 2.6, z);
      // Etek (pteruges), kemer, gövde, göğüs zırhı
      for (let i = 0; i < 14; i++) { const a = i / 14 * T, b = (i + .86) / 14 * T, q = (w, r, y) => [sin(w) * r * 1.08, y, cos(w) * r * .92]; Y.cift([q(a, 2.05, 4 + (i % 2) * .25), q(b, 2.05, 4 + (i % 2) * .25), q(b, 1.2, 6.3), q(a, 1.2, 6.3)], br); } Y.sil(1.24, 1.3, .5, 14, 0xe0b050, 0, 6.1, 0);
      Y.tup([[0, 5.7, 0, 1.25, 1.05], [0, 6.8, 0, 1.02, .85], [0, 8, .1, 1.35, 1.02], [0, 9.1, 0, 1.55, .85], [0, 9.65, -.05, .7, .5], [0, 10.2, 0, .42]], 14, br); for (const s of [-1, 1]) Y.top(.56, br, s * .6, 8.35, .78, 10); Y.tup([[-1.3, 9.2, .2, .1, .16], [-.2, 8.2, 1.35, .1, .16], [1, 6.7, 1, .1, .16]], 5, 0xe0b050);
      // Baş, miğfer sorgucu, örgülü saç
      Y.tup([[0, 9.95, .1, .4], [0, 10.4, .22, .55, .5], [0, 10.95, .18, .66, .64], [0, 11.5, .05, .55, .55], [0, 11.75, 0, .1]], 12, br); Y.kutu(.16, .3, .22, 0xc89450, 0, 10.72, .72); for (const s of [-1, 1]) Y.kutu(.2, .08, .1, 0x35210f, s * .24, 10.98, .74); Y.torna([[.74, 0], [.72, .3], [.5, .62], [.02, .75]], 12, 0xe0b050, 0, 11.1, 0);
      for (let i = 0; i < 9; i++) { const a = -.6 + i * .32, q = b => [0, 11.15 + cos(a) * b, -sin(a) * b], c = b => [0, 11.15 + cos(a + .32) * b, -sin(a + .32) * b]; for (const s of [-.12, .12]) { const P = [q(.7), q(1.35), c(1.35), c(.7)].map(p => [s, p[1], p[2]]); Y.cift(P, i % 2 ? 0xa8401e : 0xc05428); } } Y.tup([[0, 10.8, -.55, .42], [.1, 9.8, -1, .4], [.05, 8.6, -1.15, .3], [0, 7.6, -1.1, .1]], 8, 0x5b3a1c);
      // Sağ kol mızrakta, sol kolda hilal kalkan (pelta)
      Y.tup([[-1.35, 9, 0, .52], [-2.3, 8.2, .3, .42], [-3, 7.4, .8, .36], [-3, 8.3, 1.5, .3], [-2.95, 8.9, 1.75, .3]], 8, br); Y.cubuk([-2.95, .1, 1.75], [-2.95, 14.2, 1.75], .11, .1, 0x8f6a3a, 6); Y.sil(0, .38, 1.7, 4, 0xe9e0c8, -2.95, 14.1, 1.75); Y.torna([[.1, 0], [.3, .15], [.1, .3]], 6, 0xe0b050, -2.95, 13.9, 1.75);
      Y.tup([[1.35, 9, 0, .52], [2.3, 7.9, .1, .42], [2.75, 7, .5, .36], [2.6, 6.9, 1.6, .3]], 8, br);
      Y.grup(2.7, 6.6, 1.75, .35, 1, () => { const n = 18, q = (i, z) => { const a = (i / n) * T, o = 2.15 * (1 - .8 * Math.exp(-(((a > PI ? a - T : a)) ** 2) * 2.4)); return [sin(a) * o, cos(a) * o * 1.02, z]; }; for (let i = 0; i < n; i++) { Y.yuz([[0, -.5, .45], q(i + 1, .12), q(i, .12)], [0xb07a3a, 0xe6bb6a][i % 2]); Y.yuz([[0, -.5, -.05], q(i, -.1), q(i + 1, -.1)], 0x6d4a28); Y.yuz([q(i, .12), q(i + 1, .12), q(i + 1, -.1), q(i, -.1)], 0xf0cf80); } Y.top(.4, 0xf0cf80, 0, -.5, .4, 8); });
      Y.cubuk([-1.3, 6.4, .9], [-1.7, 3.2, .3], .13, .16, 0x54381c, 6);
    });
    // Oturan aslanlar
    for (const s of [-1, 1]) Y.grup(s * 9.4, 1.3, .6, -s * .22, 1, () => { const A = (k, x, y, z) => k.copy(rg(0x9c7434)).lerp(rg(0xe6bf70), kis(.2 + y * .09 + Y.G.fbm(x, y + z, 2) * .4, 0, 1)); Y.kutu(5, 1.1, 6.6, TN, 0, -.1, 0);
      Y.grup(0, 1, -.2, 0, 1, () => { Y.tup([[0, .9, -2.4, .3], [0, 1.2, -1.9, 1.15, 1.1], [0, 2.1, -.9, 1.25, 1.3], [0, 3.4, .1, 1.15, 1.2], [0, 4.6, .6, .9, .9], [0, 5.2, .8, .4]], 9, A, 2); for (const e of [-1, 1]) { Y.tup([[e * .75, 3.3, .8, .55], [e * .8, 1.7, 1.25, .42], [e * .8, .4, 1.35, .36], [e * .8, .22, 1.9, .42, .25], [e * .8, .15, 2.3, .2, .1]], 6, A, 2); Y.tup([[e * 1.05, 1.5, -1.3, .6, .95], [e * 1.25, .8, -.3, .5, .6], [e * 1.25, .25, .5, .4, .25], [e * 1.25, .15, 1, .15]], 6, A, 2); }
        Y.yuzey(14, 6, (u, v) => { const a = u % 1 * T, f = -PI / 2 + v * PI, d = 1 + .12 * sin(a * 7 + v * 14); return [cos(a) * cos(f) * 1.6 * d, 5.4 + sin(f) * 1.75 * d, .55 + sin(a) * cos(f) * 1.25 * d]; }, (k, x, y) => k.copy(rg(0x6b4418)).lerp(rg(0xb88238), kis((y - 3.8) / 3.4, 0, 1))); Y.tup([[0, 5.7, 1.2, .85, .95], [0, 5.6, 1.9, .82, .85], [0, 5.25, 2.5, .55, .5], [0, 5.2, 2.85, .3, .25]], 8, A, 2); Y.kutu(.4, .24, .2, 0x3c2412, 0, 5.4, 2.8); for (const e of [-1, 1]) { Y.top(.32, A, e * .85, 6.75, .9, 7); Y.top(.13, 0x241405, e * .38, 5.95, 2.38, 6); } Y.tup([[0, .7, -2.6, .2], [s * 1.2, .4, -2.8, .18], [s * 2, .3, -1.7, .15], [s * 2.1, .4, -.8, .32], [s * 2.05, .4, -.2, .05]], 6, A, 2); }); });
    return Y.bitir();
  }, [[-5, 2.4, 6, 0xffd9a0], [5, 2.4, 6, 0xffd9a0], [0, 20, 3, 0xffe6c0], [-9.4, 8, 4, 0xffc880], [9.4, 8, 4, 0xffc880]]);

  // 56 Siirt: cas (alçı) sıvalı, yukarı doğru daralan beyaz evler
  tanim('siirt', 'orta', 33.1, 22.5, () => {
    const Y = yapi(56), { R } = Y, B = [0xcfc4ae, 0xfaf6ea], G = 0xe3dac6, AH = 0x6b4a2e;
    Y.dag(33, 36, 6, (x, z, d) => (1 - d ** 3) * (2.2 + 3 * yum(10, -16, z)) - 1, katman(Y, [0xb09468, 0xc4a87a, 0x99825a], .5)); const zem = z => .6 + 3.4 * yum(10, -16, z);
    const ev = (x, z, w, d, kat, ry, q = 0) => { const y = zem(z), h = kat * 3.7; Y.grup(x, y, z, ry, 1, () => { const dar = 1 - .055 * kat, W = t => w / 2 * (1 - (1 - dar) * t); Y.kutu(w, h + 3.5, d, B, 0, -3.5, 0, 0, dar); Y.kutu(w * dar + .5, .3, d * dar + .5, G, 0, h, 0);
      for (const [a, b, c, e] of [[w * dar + .1, .4, 0, d * dar / 2], [w * dar + .1, .4, 0, -d * dar / 2], [.4, d * dar, w * dar / 2, 0], [.4, d * dar, -w * dar / 2, 0]]) Y.kutu(a, .8, b, 0xfaf6ea, c, h + .28, e);
      for (let k = 0; k < kat; k++) { const t = (k * 3.7 + 4.4) / (h + 3.5), n = max(2, Math.round(w / 2.6)); if (k) for (const [a, u, v] of [[0, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) Y.grup(sin(a) * (v / 2 * (1 - (1 - dar) * (t - .12)) + .05), k * 3.7 - .1, cos(a) * (v / 2 * (1 - (1 - dar) * (t - .12)) + .05), a, 1, () => Y.kutu(u * .97, .28, .22, G, 0, 0, 0)); for (const [a, u, v] of [[0, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) { if (a && k % 2) continue; const m = a ? 2 : n; for (let i = 0; i < m; i++) { if (!k && !a && i === (m >> 1)) continue; const s = (i + .5) / m * u - u / 2, o = v / 2 * (1 - (1 - dar) * t) + .08 + (v * (1 - dar) / 2) * .1; Y.pen(sin(a) * o + cos(a) * s, k * 3.7 + 1, cos(a) * o - sin(a) * s, k ? 1.05 : .8, k ? 2 : 1.1, a, 0x3d4852, a ? 0 : 0xfffdf6, 1); } } }
      const o = d / 2 * .985 + .1; Y.pen(w / 2 * (((Math.round(w / 2.6)) >> 1) + .5) * 2 / max(2, Math.round(w / 2.6)) - w / 2, 0, o, 1.5, 2.7, 0, AH, 0xd9c9a4, 1);
      if (q) { Y.kemerli({ x0: -w * .3, x1: w * .3, alt: h, tepe: h + 3.4, kal: 3, z: -1, gozler: [-1, 0, 1].map(i => ({ x: i * w * .18, a: w * .13, s: h + 1.7, h: w * .075, alt: h + .3, seg: 4 })), renk: B, ic: 0xcfc4ae }); Y.kutu(w * .66, .25, 3.6, G, 0, h + 3.4, -1); }
      for (let i = 0; i < 4; i++) Y.kutu(.16, .16, .7, AH, -w * .36 + i * w * .24, h - .5, d * dar / 2 + .2); if (R() < .6) { Y.torna([[.3, 0], [.5, .5], [.2, 1], [.3, 1.1]], 7, 0xb0633a, w * .28, h + .3, d * .2); } }); };
    ev(-14, 8, 9, 7.5, 2, .12, 0); ev(-1, 9, 10.5, 8, 3, 0, 1); ev(13.5, 8, 8.5, 7.5, 2, -.14, 1); ev(-20, -4, 8.5, 7.5, 3, .1, 0); ev(-9, -5, 9, 8, 3, .04, 1); ev(5, -5.5, 9.5, 8, 4, 0, 0); ev(17, -5, 9, 8, 3, -.1, 0); ev(-1, -16, 9, 7, 4, 0, 1); ev(-14, -16, 8, 7, 3, .1, 0); ev(12, -16, 8, 7, 3, -.05, 0);
    return Y.bitir();
  });

  // 57 Sinop: ahşap kotra maketi, beşiğinin üstünde
  tanim('sinop', 'yakin', 12.3, 23.3, () => {
    const Y = yapi(57), AH = 0x8a5228, KO = 0x5a3218, YE = 0xfbf4e2, L = 17, yk = 4.6, en = t => 2.1 * (sin(PI * kis(t * .92 + .1, 0, 1)) ** .62) * (t > .9 ? sqrt(max(0, (1 - t) / .1)) : 1), sir = t => 3 + 1.5 * (2 * t - .9) ** 2 * (t > .45 ? 1.15 : .6);
    // Tekne: v omurgadan küpeşteye, u kıçtan başa
    const D = (t, v, s) => { const w = en(t), k = v * PI / 2, om = .2 + 1.7 * (t > .75 ? ((t - .75) / .25) ** 2.2 : t < .12 ? ((.12 - t) / .12) * .8 : 0); return [(t - .5) * L + (t > .8 ? v * 1.1 * ((t - .8) / .2) : 0) - (t < .1 ? v * .6 : 0), yk + kar(om, sir(t), v ** 1.15), s * w * sin(k) ** .75]; };
    for (const s of [1, -1]) for (const [a, b, n, r] of [[0, .36, 4, 0x9c2f22], [.36, .42, 1, YE], [.42, .8, 4, AH], [.8, .9, 1, 0x1f4d7a], [.9, 1, 1, 0xd9a650]]) Y.yuzey(20, n, (u, v) => D(s > 0 ? 1 - u : u, kar(a, b, v), s), r === AH ? (k, x, y) => k.set(AH).multiplyScalar(.85 + .3 * abs(sin(y * 7))) : r, true);
    for (let i = 0; i < 12; i++) { const a = i / 12, b = (i + 1) / 12, p = D(a, 1, 1), q = D(b, 1, 1), h = -.35; Y.yuz([[p[0], p[1] + h, p[2] * .97], [q[0], q[1] + h, q[2] * .97], [q[0], q[1] + h, -q[2] * .97], [p[0], p[1] + h, -p[2] * .97]], i % 2 ? 0xcf9a5c : 0xbd8648); for (const s of [1, -1]) { Y.cubuk([p[0], p[1] + .02, s * p[2]], [q[0], q[1] + .02, s * q[2]], .1, .1, KO, 4); } }
    { const P = dizi(6, i => D(0, i / 5, 1)); for (let i = 0; i < 5; i++) Y.yuz([P[i], P[i + 1], [P[i + 1][0], P[i + 1][1], -P[i + 1][2]], [P[i][0], P[i][1], -P[i][2]]].reverse(), i > 3 ? 0xd9a650 : AH); }
    Y.kutu(3.4, 1.1, 2, [0x8a5228, 0xc58a4c], -3.6, yk + 2.9, 0); Y.kutu(3.7, .18, 2.3, KO, -3.6, yk + 4, 0); for (const s of [0, PI]) for (const x of [-4.6, -3.6, -2.6]) Y.pen(x, yk + 3.35, cos(s) * 1, .5, .4, s, 0x9fd0e0, 0xd9a650); Y.kutu(1.5, .5, 1.3, 0xc58a4c, 3.4, yk + 3, 0);
    // Direk, bumba, randa, flok yelkenleri
    const my = yk + 2.6, mh = 15.6; Y.cubuk([.9, my, 0], [.9, my + mh, 0], .22, .09, 0xb07a40, 8); Y.cubuk([.9, my + 1.9, 0], [-7.6, my + 2.5, 0], .13, .09, 0xb07a40, 6); Y.cubuk([.9, my + 9.6, 0], [-4.4, my + 13.2, 0], .11, .07, 0xb07a40, 6); Y.cubuk([8, yk + 4.6, 0], [12.2, yk + 6, 0], .16, .07, 0xb07a40, 6);
    const yelken = (A, B, C, E, sis, r) => { const n = 7, f = s => (u, v) => { if (s < 0) u = 1 - u; const p = i => kar(kar(A[i], B[i], u), kar(E[i], C[i], u), v); return [p(0), p(1), sis * sin(PI * u) * sin(PI * kis(v * .9 + .08, 0, 1)) ]; }; for (const s of [1, -1]) Y.yuzey(n, n, f(s), (k, x, y) => { k.set(r); k.multiplyScalar(.9 + .1 * abs(sin(y * 1.6))); }, true); };
    yelken([-7.4, my + 2.7], [.7, my + 2.2], [.75, my + 9.5], [-4.3, my + 13], 1.1, YE); yelken([-4, my + 13.1], [.75, my + 10], [.8, my + 15.2], [.7, my + 15.2], .4, 0xf3e3c2);
    yelken([1.6, my + 1.7], [7.7, yk + 5], [1.15, my + 12.6], [1.1, my + 12.6], .9, YE); yelken([4.6, my + 2.7], [12, yk + 6.2], [1.2, my + 14.6], [1.1, my + 14.6], 1, 0xf3e3c2);
    for (const s of [-1, 1]) { for (const x of [.1, 1.6]) Y.cubuk([x, yk + 3.2, s * 2], [.9, my + 11.5, 0], .035, .03, 0x4a3524, 3); } Y.cubuk([-8.6, yk + 4.6, 0], [.9, my + 15, 0], .035, .03, 0x4a3524, 3); Y.cubuk([12.2, yk + 6, 0], [.9, my + 15.2, 0], .035, .03, 0x4a3524, 3); Y.cift([[.9, my + 15.3, 0], [-.8, my + 15.1, .15], [-.8, my + 15.9, .15], [.9, my + 16.1, 0]], 0xd21f2c);
    for (let i = 0; i < 2; i++) Y.torna([[.45, -.12], [.7, 0], [.45, .12]], 10, i ? 0xffffff : 0xf05020, i ? 2 : -1.2, yk + 3.35, 1.8);
    // Beşik ve kaide
    Y.kutu(17, 2.8, 6, [0x8f8a80, 0xcfc8ba], 0, TEMEL, 0); Y.kutu(17.6, .35, 6.6, 0xe3ddcf, 0, .8, 0); for (const x of [-4.8, 4]) { Y.kutu(.7, 3.2, 4.6, [KO, AH], x, 1.1, 0, 0, .8); for (const s of [-1, 1]) Y.cubuk([x, 2, s * 2.6], [x, yk + 1.7, s * 1.85], .3, .22, AH, 5); } Y.kutu(12, .5, .6, KO, -.4, 1.4, 0); Y.kutu(.5, 3.3, .3, KO, -.4, 1.2, 0); return Y.bitir();
  }, [[0, 1.6, 3.4, 0xffe0b0], [-6, 8.8, 0, 0xffc070]]);

  // 58 Sivas: kangal; krem gövde, kara maske, dikenli tasma, kıvrık kuyruk
  tanim('sivas', 'yakin', 9.2, 13.6, () => {
    const Y = yapi(58), KR = (k, x, y, z) => k.copy(rg(0xb58e5c)).lerp(rg(0xecd5a8), kis(.35 + (y - 5) * .06 + (Y.G.fbm(x * .8 + 3, y * .8 + z * .5, 3) - .4) * .6, 0, 1)), KA = 0x2a221e;
    Y.kaya(0, TEMEL, 0, 8.4, 4.6, 5, katman(Y, [0x9c9484, 0xb8ae9a, 0x857c6c], .8), { nu: 20, nv: 5, guc: .16, pro: v => [v > .99 ? 0 : v > .7 ? .93 : 1.05 - v * .1, min(1, v * 1.25)] });
    Y.grup(-.4, 2.5, 0, .0, 1.12, () => {
      Y.tup([[-4.35, 5.2, 0, .3], [-4, 5.2, 0, 1.15, 1.2], [-2.7, 5.35, 0, 1.45, 1.5], [-.9, 5.15, 0, 1.45, 1.55], [1.2, 5.05, 0, 1.65, 1.85], [2.5, 5.5, 0, 1.5, 1.8], [3.3, 6.6, 0, 1.25, 1.45], [3.8, 7.6, 0, 1.1, 1.15]], 16, KR);
      const bacak = (P, n = 9) => Y.tup(P, n, KR, 3); for (const s of [-1, 1]) { const o = s > 0 ? .35 : -.25; bacak([[2.1 + o, 5.2, s * .85, .75, .95], [2.2 + o, 3.6, s * .95, .52, .62], [2.15 + o, 2.2, s * .95, .4, .42], [2.25 + o, .9, s * .95, .34, .36], [2.35 + o, .4, s * .95, .4, .4]]); bacak([[2.1 + o, .3, s * .95, .4, .3], [2.6 + o, .32, s * .95, .5, .32], [3.05 + o, .2, s * .95, .35, .18]]); const a = s > 0 ? -.45 : .35; bacak([[-3.2, 5, s * .75, .8, 1.25], [-3.1 + a, 3.7, s * .95, .62, .95], [-3.9 + a, 2.3, s * .95, .38, .45], [-3.7 + a, 1, s * .95, .33, .33], [-3.6 + a, .4, s * .95, .38, .38]]); bacak([[-3.8 + a, .3, s * .95, .38, .3], [-3.3 + a, .32, s * .95, .48, .3], [-2.9 + a, .2, s * .95, .33, .16]]); }
      // Baş: geniş kafatası, kara burun ve maske
      const yuz = (k, x, y, z) => { KR(k, x, y, z); k.lerp(rg(KA), yum(5.0, 5.5, x + abs(z) * .1)); }; Y.tup([[2.9, 8.1, 0, .6, .7], [3.6, 8.5, 0, 1.3, 1.2], [4.5, 8.6, 0, 1.38, 1.25], [5.15, 8.25, 0, 1, .98], [5.8, 8, 0, .76, .74], [6.3, 7.95, 0, .62, .58], [6.5, 7.95, 0, .12]], 14, yuz, 3);
      Y.tup([[4.7, 7.5, 0, .7, .4], [5.6, 7.35, 0, .56, .26], [6.15, 7.4, 0, .25, .1]], 8, KA, 2); Y.top(.27, 0x0c0a0a, 6.42, 8.25, 0, 7); for (const s of [-1, 1]) { Y.top(.17, 0x4a2a10, 5.02, 8.88, s * .68, 7); Y.top(.08, 0xffffff, 5.16, 8.96, s * .72, 5); Y.tup([[3.75, 9.4, s * .95, .3, .16], [3.8, 9.25, s * 1.4, .52, .16], [3.95, 8.6, s * 1.62, .44, .14], [4.1, 8.0, s * 1.55, .1, .06]], 7, KA, 2); }
      // Dikenli demir tasma
      Y.grup(3.45, 6.95, 0, 0, [1.18, 1.18, 1.12], () => { const E = new THREE.TorusGeometry(1.14, .17, 5, 16); E.rotateY(PI / 2); Y.ek(E, 0x54585e, 0, 0, 0, 0, 0, 1.05); for (let i = 0; i < 11; i++) { const a = i / 11 * T, q = r => { const x = 0, y = cos(a) * r, z = sin(a) * r; return [x * cos(1.05) - y * sin(1.05), x * sin(1.05) + y * cos(1.05), z]; }; Y.cubuk(q(1.15), q(1.95), .16, .01, 0xc9ced4, 4); } });
      // Sırtın üstüne kıvrılan kuyruk
      Y.tup([[-4.2, 5.7, 0, .4], [-5.1, 6.4, .1, .42], [-5.3, 7.6, .2, .45], [-4.5, 8.3, .3, .45], [-3.6, 7.8, .35, .38], [-3.7, 7.1, .4, .2], [-3.9, 6.95, .4, .04]], 9, (k, x, y, z) => { KR(k, x, y, z); if (x > -4.1 && y > 6.8) k.lerp(rg(KA), .55); });
    });
    return Y.bitir();
  });

  // 59 Tekirdağ: dev ayçiçekleri
  tanim('tekirdag', 'yakin', 13.1, 13.8, () => {
    const Y = yapi(59), { R } = Y; Y.dag(13, 24, 4, (x, z, d) => 1.1 * (1 - d * d) - .3 + .3 * Y.G.perlin(x * .4, z * .4), (k, x, y, z) => k.copy(rg(0x6b5a34)).lerp(rg(0x6f9040), Y.G.fbm(x * .5, z * .5, 2)));
    const cicek = (x, z, h, s, ry, eg, det) => { const bx = x + sin(ry) * s * .55, bz = z + cos(ry) * s * .55; Y.tup([[x, -.5, z, s * .13], [x - sin(ry) * s * .12, h * .5, z, s * .11], [x - sin(ry) * s * .1, h * .93, z - cos(ry) * s * .1, s * .1], [bx - sin(ry) * s * .25, h + s * .05, bz - cos(ry) * s * .25, s * .1]], 6, 0x5f8f3a, det ? 3 : 1);
      const yn = det ? 5 : 2; for (let i = 0; i < yn; i++) { const a = i * 2.4 + x, y = h * (.2 + .55 * i / yn); Y.yaprak(x, y, z, s * (1.45 - i * .1), s * 1.05, a, s * .28, i % 2 ? 0x4c7f30 : 0x629a3c); }
      const g = new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeRotationX(eg)).setPosition(bx, h, bz), v = new THREE.Vector3(), q = (a, b, c) => { v.set(a, b, c).applyMatrix4(g); return [v.x, v.y, v.z]; }, n = det ? 20 : 12;
      for (const [o, u, c0, c1, zz] of det ? [[.5, 1.62, 0xe59a10, 0xffc21c, -.06], [0, 1.45, 0xf0a818, 0xffdc3a, .04]] : [[0, 1.5, 0xeaa014, 0xffd02a, 0]]) for (let i = 0; i < n; i++) { const a = (i + o) / n * T, w = PI / n * 1.12, p = (e, m, z) => q(sin(a + e) * m * s, cos(a + e) * m * s, z * s), k = u * (.94 + .12 * R()), P = [p(0, .74, zz), p(-w * .95, 1.05, zz + .02), p(-w * .45, k * .88, zz + .12), p(0, k, zz + .05), p(w * .45, k * .88, zz + .12), p(w * .95, 1.05, zz + .02)]; Y.yuz(P.reverse(), i % 3 ? c1 : 0xffcf28); Y.yuz([...P].reverse(), c0); }
      const halka = det ? [[.86, .02, 0x7a4a14], [.8, .12, 0xa86a1c], [.62, .2, 0x4a2a10], [.4, .19, 0x6b4018], [.2, .14, 0x7f8a34], [0, .12, 0x9aa63e]] : [[.8, .05, 0x7a4a14], [.45, .18, 0x3a200c], [0, .14, 0x5e3a16]], m = det ? 24 : 10; for (let j = 0; j + 1 < halka.length; j++) for (let i = 0; i < m; i++) { const [r0, z0, k0] = halka[j], [r1, z1, k1] = halka[j + 1], a = i / m * T, b = (i + 1) / m * T, P = [q(sin(a) * r0 * s, cos(a) * r0 * s, z0 * s), q(sin(a) * r1 * s, cos(a) * r1 * s, z1 * s), q(sin(b) * r1 * s, cos(b) * r1 * s, z1 * s), q(sin(b) * r0 * s, cos(b) * r0 * s, z0 * s)], k = (i + j) % 2 ? k0 : k1; Y.yuz(r1 ? P : [P[0], P[1], P[3]], k); }
      Y.yuz(dizi(det ? 14 : 8, i => { const a = i / (det ? 14 : 8) * T; return q(sin(a) * .95 * s, cos(a) * .95 * s, -.09 * s); }), 0x4c7f30); };
    cicek(0, -.5, 9.4, 2.7, .1, .12, 1); cicek(-6, .8, 6.8, 2.2, -.22, .05, 1); cicek(5.9, 1.2, 6.3, 2.1, .32, .1, 1); cicek(-3.2, -4.6, 8.4, 1.9, -.1, -.05, 0); cicek(4.2, -4.4, 8, 1.9, .2, 0, 0);
    for (let i = 0; i < 9; i++) { const a = -PI / 2 + (i + .5) / 9 * PI, q = 10 + (i % 2) * 1.2; cicek(sin(a) * q, cos(a) * q * .85, 2.7 + (i * 7 % 5) * .4, .85, a * .3, .15, 0); } return Y.bitir();
  });

  // 60 Tokat: rüzgârda dalgalanan yazmalar
  tanim('tokat', 'yakin', 13.5, 10.8, () => {
    const Y = yapi(60), AH = 0x6f4a2a, { R } = Y, RK = [[0xb01e2c, 0xf6e9cf, 0xf2b134], [0x1e3f7a, 0xf6e9cf, 0xe05038], [0x2a7a52, 0xfdf3d8, 0xf2b134], [0x3a1f28, 0xe8cf9a, 0xd23a3a], [0xe07a1f, 0xfff3da, 0x7a1f2a], [0x6b2a6e, 0xfbe6d0, 0xf0b040], [0x12808a, 0xfdf3d8, 0xf06a3a]];
    Y.kutu(25, 2.25, 9, [0x7c6a50, 0xb8a580], 0, TEMEL, -.4); const yazma = (x, y, z, w, h, e, [zr, ac, vr]) => {
      const f = (u, v, o = 0) => { const a = v * v; return [x + (u - .5) * w * (1 - .05 * a) + .25 * a * sin(e), y - v * h - .22 * sin(PI * u) * (1 - v), z + a * (1.3 + .6 * sin(e + u * 7)) + .28 * sin(u * 9 + e + v * 3) * v + o]; };
      for (const s of [1, -1]) Y.yuzey(9, 8, (u, v) => f(s > 0 ? u : 1 - u, 1 - v), (k, px, py) => k.copy(rg(zr)).multiplyScalar(.82 + .3 * kis((y - py) / h, 0, 1)), true);
      const ciz = (P, r) => { const Q = P.map(([u, v]) => f(u, v, .09)); Y.yuz(Q, r); const B = P.map(([u, v]) => f(u, v, -.09)).reverse(); Y.yuz(B, r); };
      for (let i = 0; i < 8; i++) { const a = i / 8, b = (i + 1) / 8; ciz([[a, .9], [b, .9], [b, .84], [a, .84]], ac); ciz([[a, .1], [b, .1], [b, .055], [a, .055]], ac); for (const [p, q] of [[.05, .09], [.91, .95]]) ciz([[p, b], [q, b], [q, a], [p, a]], ac); }
      const cic = (u, v, s, n, r1, r2) => { const o = w / h; for (let i = 0; i < n; i++) { const a = i / n * T, q = (d, m) => [u + sin(a + d) * m * s, v - cos(a + d) * m * s * o]; ciz([[u, v], q(.42, .72), q(0, 1), q(-.42, .72)], r1); } const Q = dizi(6, i => { const a = -i / 6 * T; return [u + sin(a) * s * .32, v - cos(a) * s * .32 * o]; }); Y.yuz(Q.map(([a, b]) => f(a, b, .14)), r2); Y.yuz(Q.map(([a, b]) => f(a, b, -.14)).reverse(), r2); };
      cic(.5, .47, .2, 8, ac, vr); for (const [u, v] of [[.22, .24], [.78, .24], [.22, .72], [.78, .72]]) cic(u, v, .085, 5, vr, ac);
      for (let i = 0; i < 7; i++) { const [a, b, c] = f((i + .5) / 7, 1); Y.cift([[a - .13, b, c], [a + .13, b, c], [a, b - .42, c]], vr); } for (const u of [.04, .96]) { const [a, b, c] = f(u, 0); Y.kutu(.12, .42, .2, 0xe0c090, a, b - .2, c); } };
    let i = 0; for (const [y, z, n, w, h] of [[9.2, -2.6, 4, 4.5, 4.7], [6.4, 1.2, 3, 5, 4.7]]) { const en = n === 4 ? 11.4 : 9.6; for (let j = 0; j < n; j++) yazma((j - (n - 1) / 2) * (en * 2 / n), y, z, w, h, i * 1.7, RK[i++ % 7]); for (let j = 0; j < 8; j++) { const p = q => [kar(-en, en, q), y + .1 + .5 * (2 * q - 1) ** 2, z]; Y.cubuk(p(j / 8), p((j + 1) / 8), .05, .05, 0xd8c8a0, 3); } for (const s of [-1, 1]) { Y.cubuk([s * en, 0, z], [s * en, y + 1.2, z], .2, .15, AH, 7); Y.cubuk([s * (en - .1), 1.8, z], [s * en, 0, z + 1.5], .1, .1, AH, 5); Y.top(.24, 0xd9a650, s * en, y + 1.3, z, 6); } }
    // Baskı tezgâhı, ıhlamur kalıplar ve boya kapları
    Y.kutu(5.4, .22, 1.7, 0xa87848, 0, 1.5, 2.9); for (const x of [-2.4, 2.4]) Y.kutu(.25, 1.3, 1.4, AH, x, .25, 2.9); Y.kutu(2.4, .06, 1.4, 0xfdf3d8, -1.1, 1.72, 2.9); for (const [x, r] of [[.6, 0xb01e2c], [1.4, 0x1e3f7a], [2.2, 0xe0a020]]) { Y.sil(.3, .26, .35, 8, 0x9c6a3a, x, 1.72, 2.7); Y.sil(.25, .25, .04, 8, r, x, 2.06, 2.7); } Y.kutu(.6, .3, .5, 0xd0a060, -1.3, 1.78, 2.9); return Y.bitir();
  });
  return S;
})();
if (typeof module !== 'undefined') module.exports = SIMGELER2;
