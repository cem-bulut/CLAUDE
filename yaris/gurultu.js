// Prosedürel gürültü: tohumlu gradyan (Perlin) gürültüsü ve türevleri. Grafikten bağımsızdır.
// Tohumlu rastgele sayı üreteci, 0..1
function rastgele(t) { return () => { t |= 0; t = t + 0x6D2B79F5 | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
function gurultuKur(tohum = 1) {
  const P = new Uint8Array(512), a = [...Array(256).keys()]; let s = tohum >>> 0 || 1;
  const r = () => ((s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296);
  for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < 512; i++) P[i] = a[i & 255];
  const GX = [], GY = []; for (let i = 0; i < 256; i++) { GX.push(Math.cos(i / 256 * 2 * Math.PI) * Math.SQRT2); GY.push(Math.sin(i / 256 * 2 * Math.PI) * Math.SQRT2); }
  const yum = t => t * t * t * (t * (t * 6 - 15) + 10), kr = (a, b, t) => a + (b - a) * t;
  // Yaklaşık -1..1. tekrar verilirse o aralıkta dikişsiz yinelenir (2'nin kuvveti olması gerekmez).
  function perlin(x, y, tekrar = 256) {
    let i = Math.floor(x), j = Math.floor(y); const f = x - i, g = y - j, m = v => ((v % tekrar) + tekrar) % tekrar;
    const i1 = m(i + 1) & 255, j1 = m(j + 1) & 255; i = m(i) & 255; j = m(j) & 255;
    const n = (p, q, u, v) => { const h = P[P[p] + q]; return GX[h] * u + GY[h] * v; }, u = yum(f), v = yum(g);
    return kr(kr(n(i, j, f, g), n(i1, j, f - 1, g), u), kr(n(i, j1, f, g - 1), n(i1, j1, f - 1, g - 1), u), v);
  }
  const G = {
    perlin,
    // Oktav toplamı, 0..1 (ortalama .5)
    fbm(x, y, okt = 5, tekrar = 0) { let t = 0, g = .5, f = 1, top = 0; for (let o = 0; o < okt; o++) { t += g * perlin(x * f + (tekrar ? 0 : o * 17.3), y * f - (tekrar ? 0 : o * 9.7), tekrar ? tekrar * f : 256); top += g; g *= .5; f *= 2; } return Math.min(1, Math.max(0, .5 + t / top * .85)); },
    // Sırtlı çok katmanlı: keskin dağ sırtları, 0..1
    sirt(x, y, okt = 5) { let t = 0, g = .5, f = 1, w = 1, top = 0; for (let o = 0; o < okt; o++) { let n = 1 - Math.abs(perlin(x * f + o * 31.7, y * f + o * 11.1)); n *= n; t += n * g * w; top += g; w = Math.min(1, Math.max(0, n * 1.6)); g *= .5; f *= 2.03; } return t / top; },
    // Alan bükme: gürültüyü başka bir gürültüyle kaydırır; akmış, aşınmış biçimler verir
    bukulu(x, y, guc = .8, okt = 5) { return G.fbm(x + guc * perlin(x + 5.2, y + 1.3), y + guc * perlin(x - 8.1, y + 2.8), okt); },
    // Dikişsiz N×N doku verisi: R yükseklik, G/B eğim, A ince tane
    doku(N) {
      const h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = G.fbm(x / N * 6, y / N * 6, 5, 6);
      const al = (x, y) => h[(y + N) % N * N + (x + N) % N], b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([b(al(x, y)), b(.5 + (al(x + 1, y) - al(x - 1, y)) * 4), b(.5 + (al(x, y + 1) - al(x, y - 1)) * 4), b(.5 + .6 * perlin(x / N * 48, y / N * 48, 48))], (y * N + x) * 4);
      return d;
    },
  };
  return G;
}
if (typeof module !== 'undefined') module.exports = { gurultuKur };
