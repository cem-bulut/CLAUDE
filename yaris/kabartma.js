// Normal ve pürüzlülük haritaları: üretir ve malzemelere bağlar.
let kabartmaAcik = true, puruzAcik = true, aoAcik = true, sssAcik = true;

// h: 0..1 yükseklik dizisi (tuval sırasıyla, satır 0 üstte). Kenarlar dikişsiz sarılır. Alfa kanalı yüksekliği taşır.
function normalVeri(h, w, n, guc) {
  const d = new Uint8Array(w * n * 4), al = (x, y) => h[(y + n) % n * w + (x + w) % w];
  for (let y = 0; y < n; y++) for (let x = 0; x < w; x++) { // Sobel süzgeci
    const gx = (al(x + 1, y - 1) + 2 * al(x + 1, y) + al(x + 1, y + 1) - al(x - 1, y - 1) - 2 * al(x - 1, y) - al(x - 1, y + 1)) / 8;
    const gy = (al(x - 1, y + 1) + 2 * al(x, y + 1) + al(x + 1, y + 1) - al(x - 1, y - 1) - 2 * al(x, y - 1) - al(x + 1, y - 1)) / 8;
    const nx = -gx * guc, ny = gy * guc, u = Math.hypot(nx, ny, 1); // tuval y'si aşağı, v yukarı: işaret ters
    d.set([(nx / u * .5 + .5) * 255 + .5, (ny / u * .5 + .5) * 255 + .5, (1 / u * .5 + .5) * 255 + .5, al(x, y) * 255], ((n - 1 - y) * w + x) * 4);
  }
  return d;
}
// ciz(c, w, h) gri tonlu değer çizer; ek(x, y) isteğe bağlı gürültü ekler
function griVeri(w, n, ciz, ek) {
  const c = document.createElement('canvas'); c.width = w; c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, w, n); ciz && ciz(g, w, n);
  const p = g.getImageData(0, 0, w, n).data, h = new Float32Array(w * n); for (let i = 0; i < h.length; i++) h[i] = p[i * 4] / 255 + (ek ? ek(i % w, i / w | 0) : 0);
  for (let i = 0; i < h.length; i++) h[i] = Math.min(1, Math.max(0, h[i]));
  return h;
}
const normalDoku = (w, n, guc, ciz, ek) => veriDoku(normalVeri(griVeri(w, n, ciz, ek), w, n, guc), w, n);
// Pürüzlülük: 0 ayna, 1 mat. three.js yeşil kanalı okur.
const puruzDoku = (w, n, ciz, ek) => veriDoku(puruzVeri(griVeri(w, n, ciz, ek), w, n), w, n);
function puruzVeri(h, w, n) { const d = new Uint8Array(w * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < w; x++) { const v = Math.round(h[y * w + x] * 255); d.set([v, v, v, 255], ((n - 1 - y) * w + x) * 4); } return d; }
function veriDoku(veri, w, n) {
  const t = new THREE.DataTexture(veri, w, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function kabart(m, doku, guc = 1) { m._nm = doku; m.normalScale = new THREE.Vector2(guc, guc); kabartmaKur(m); return m; }
// Oyuk örtülmesi: çevresinden alçak kalan noktalar daha az ortam ışığı alır. Pürüz dokusunun kırmızı kanalına yazılır (aoMap onu okur).
function oyukYaz(nm, pr) {
  const w = nm.width, n = nm.height, R = Math.max(2, Math.min(8, w >> 4)), b = new Float32Array(w * n), c = new Float32Array(w * n), m = (a, k) => ((a % k) + k) % k;
  for (let y = 0; y < n; y++) { let t = 0; for (let q = -R; q <= R; q++) t += nm.data[(y * w + m(q, w)) * 4 + 3]; for (let x = 0; x < w; x++) { b[y * w + x] = t; t += nm.data[(y * w + m(x + R + 1, w)) * 4 + 3] - nm.data[(y * w + m(x - R, w)) * 4 + 3]; } }
  for (let x = 0; x < w; x++) { let t = 0; for (let q = -R; q <= R; q++) t += b[m(q, n) * w + x]; for (let y = 0; y < n; y++) { c[y * w + x] = t; t += b[m(y + R + 1, n) * w + x] - b[m(y - R, n) * w + x]; } }
  const k = 1 / (2 * R + 1) ** 2; for (let i = 0; i < w * n; i++) pr.data[i * 4] = 255 * (1 - Math.min(.8, Math.max(0, (c[i] * k - nm.data[i * 4 + 3]) / 255 * 2.4)));
}
// Harita mutlak pürüzlülük taşır (kat ile çarpılır); kapalıyken malzemenin kendi değeri geçerlidir
function puruzlu(m, doku, kat = 1) { m._rm = doku; if (m._nm) oyukYaz(m._nm.image, doku.image); m._r0 = m.roughness; m._rk = kat; kabartmaKur(m); return m; }
// Ayara göre haritayı ya da KABARTMA tanımını takıp çıkarır; kapalıyken örnekleme maliyeti de kalkar
function kabartmaKur(m) {
  if (m._nm) m.normalMap = kabartmaAcik ? m._nm : null; if (m._kab) { if (kabartmaAcik) m.defines.KABARTMA = ''; else delete m.defines.KABARTMA; }
  if (m._rm) { m.roughnessMap = puruzAcik ? m._rm : null; m.roughness = puruzAcik ? m._rk : m._r0; } if (m._kab) { if (puruzAcik) m.defines.PURUZ = ''; else delete m.defines.PURUZ; }
  if (m._rm && m._nm) m.aoMap = aoAcik ? m._rm : null;
  if (m._sss) { if (sssAcik) m.defines.SSS = ''; else delete m.defines.SSS; }
  if (m._kon) { if (konturAcik) m.defines.KONTUR = ''; else delete m.defines.KONTUR; }
  if (m._nm || m._kab || m._rm || m._kon) m.needsUpdate = true;
}
function yuzeyAyar(kab, par, sahne, ao = aoAcik, sss = sssAcik) { aoAcik = ao; sssAcik = sss; kabartmaAcik = kab; puruzAcik = par; sahne && sahne.traverse(q => q.material && [].concat(q.material).forEach(kabartmaKur)); }

// Yüzey altı saçılması: ayrinti() uygulanmış malzemeye ışık geçirgenliği verir (hesap golge.js içinde).
// Gölge haritasına ön yüz yazılır; kalınlık ancak böyle ölçülebilir.
function gecirgen(m, renk, mesafe, sarma, guc) { const c = new THREE.Color(renk); m._sss = [new THREE.Vector4(c.r, c.g, c.b, mesafe), new THREE.Vector2(sarma, guc)]; m.shadowSide = THREE.FrontSide; kabartmaKur(m); return m; }

const gri = v => { v = Math.round(v * 255); return `rgb(${v},${v},${v})`; };
const oluk = (g, w, yol, derin = .2) => { g.lineJoin = 'round'; for (const [k, v] of [[1, .5 - (.5 - derin) * .35], [.6, .5 - (.5 - derin) * .7], [.3, derin]]) { g.strokeStyle = gri(v); g.lineWidth = w * k; g.beginPath(); yol(g); g.stroke(); } };

/* Yüzeye özel haritalar */
const KABARTMA = {
  asfalt: G => normalDoku(1024, 1024, 5, (g, w) => {
    const R = rastgele(9);
    for (let i = 0; i < 9; i++) { let x = w * (.08 + R() * .84), y = R() * w; const p = [[x, y]]; for (let j = 0; j < 14; j++) { x += (R() - .5) * 26; y += 12 + R() * 14; p.push([x, y]); } for (const k of [0, -w]) oluk(g, 5, c => p.forEach(q => c.lineTo(q[0], q[1] + k)), .22); } // çatlaklar, dikişsiz
    for (let i = 0; i < 4; i++) { const x = w * (.1 + R() * .6), y = w * (.05 + R() * .6), a = 90 + R() * 120, b = 60 + R() * 150; g.fillStyle = gri(.56); g.fillRect(x, y, a, b); oluk(g, 5, c => c.rect(x, y, a, b), .3); } // yamalar
    g.fillStyle = gri(.6); g.fillRect(w * .035, 0, w * .014, w); g.fillRect(w * .951, 0, w * .014, w); g.fillRect(w * .4935, 0, w * .013, w * .45); // kalın yol boyası
  }, (x, y) => G.perlin(x / 4, y / 4, 256) * .11 + G.perlin(x / 8 + .5, y / 8 + .5, 128) * .08 + G.perlin(x / 128, y / 128, 8) * .1),
  bariyer: () => normalDoku(64, 512, 5, (g, w, h) => { // W profil ve cıvatalar
    for (let x = 0; x < w; x++) { g.fillStyle = gri(.5 - .42 * Math.cos(x / w * Math.PI * 4)); g.fillRect(x, 0, 1, h); }
    for (let y = 32; y < h; y += 128) { oluk(g, 4, c => { c.moveTo(0, y - 18); c.lineTo(w, y - 18); }, .1); for (const u of [16, 48]) for (const [r, v] of [[6, .15], [4.5, 1]]) { g.fillStyle = gri(v); g.beginPath(); g.arc(u, y, r, 0, 7); g.fill(); } }
  }),
  bordur: () => normalDoku(32, 128, 3, (g, w, h) => { for (let y = 0; y < h; y++) { g.fillStyle = gri(.5 + .4 * Math.sin(y / h * Math.PI * 16)); g.fillRect(0, y, w, 1); } }),
  bina: (kat, sut, G) => normalDoku(sut * 48, kat * 48, 4, (g, w) => {
    for (let y = 0; y < kat; y++) { g.fillStyle = gri(.72); g.fillRect(0, y * 48 + 43, w, 5); // kat silmesi
      for (let x = 0; x < sut; x++) { const X = x * 48 + 12, Y = y * 48 + 12; g.fillStyle = gri(.74); g.fillRect(X - 3, Y - 3, 30, 32); g.fillStyle = gri(.22); g.fillRect(X, Y, 24, 26); g.fillStyle = gri(.5); g.fillRect(X + 11, Y, 2, 26); g.fillStyle = gri(.85); g.fillRect(X - 4, Y + 27, 32, 3); } } // söve, girinti, kayıt, denizlik
  }, (x, y) => G.perlin(x / 3, y / 3) * .012),
};

const PURUZ = {
  asfalt: G => puruzDoku(1024, 1024, (g, w) => {
    g.fillStyle = gri(.9); g.fillRect(0, 0, w, w);
    for (const [x, v] of [[.27, .62], [.4, .68], [.6, .68], [.73, .62]]) { const q = g.createLinearGradient((x - .06) * w, 0, (x + .06) * w, 0), k = Math.round(v * 255); q.addColorStop(0, `rgba(${k},${k},${k},0)`); q.addColorStop(.5, `rgba(${k},${k},${k},1)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect((x - .06) * w, 0, .12 * w, w); } // lastiğin cilaladığı izler
    const R = rastgele(9); for (let i = 0; i < 9; i++) { R(); R(); for (let j = 0; j < 28; j++) R(); } // yamaları normal haritasıyla aynı yere koy
    for (let i = 0; i < 4; i++) { const x = w * (.1 + R() * .6), y = w * (.05 + R() * .6), a = 90 + R() * 120, b = 60 + R() * 150; g.fillStyle = gri(.7); g.fillRect(x, y, a, b); }
    g.fillStyle = gri(.48); g.fillRect(w * .035, 0, w * .014, w); g.fillRect(w * .951, 0, w * .014, w); g.fillRect(w * .4935, 0, w * .013, w * .45);
  }, (x, y) => G.perlin(x / 4, y / 4, 256) * .1 + G.perlin(x / 64, y / 64, 16) * .16),
  bariyer: G => puruzDoku(64, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, gri(.8)); q.addColorStop(.35, gri(.34)); q.addColorStop(1, gri(.24)); g.fillStyle = q; g.fillRect(0, 0, w, h); }, (x, y) => Math.max(0, G.perlin(x / 16, y / 32, 16)) * .7),
  bordur: G => puruzDoku(32, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, gri(.42)); q.addColorStop(.5, gri(.75)); q.addColorStop(1, gri(.45)); g.fillStyle = q; g.fillRect(0, 0, w, h); }, (x, y) => G.perlin(x / 8, y / 8, 4) * .2),
  bina: (kat, sut, G) => puruzDoku(sut * 48, kat * 48, (g, w, h) => { g.fillStyle = gri(.88); g.fillRect(0, 0, w, h); for (let y = 0; y < kat; y++) for (let x = 0; x < sut; x++) { g.fillStyle = gri(.5); g.fillRect(x * 48 + 9, y * 48 + 9, 30, 32); g.fillStyle = gri(.08); g.fillRect(x * 48 + 12, y * 48 + 12, 24, 26); } }, (x, y) => G.perlin(x / 24, y / 24) * .08),
};

/* Araç: kaporta çizgileri gövde uzayında yandan ve üstten izdüşürülür */
let _kap;
function kaportaDokulari() {
  if (_kap) return _kap; const W = 1024, B = 4.6, X = z => (z + 2.3) / B * W;
  const yan = normalDoku(W, 400, 4, (g, w, h) => { const Y = y => h - y / 1.8 * h;
    for (const z of [1.32, -1.28]) for (const [r, v] of [[.62, .56], [.59, .64], [.56, .72]]) { g.fillStyle = gri(v); g.beginPath(); g.arc(X(z), Y(.36), r / B * W, 0, 7); g.fill(); } // çamurluk
    oluk(g, 9, c => { c.moveTo(X(.62), Y(1.02)); c.lineTo(X(.68), Y(.72)); c.lineTo(X(.58), Y(.36)); c.lineTo(X(-.52), Y(.36)); c.lineTo(X(-.66), Y(.72)); c.lineTo(X(-.66), Y(1.04)); }, 0); // kapı
    oluk(g, 7, c => { c.moveTo(X(-2.2), Y(.88)); c.lineTo(X(2), Y(.8)); }, .3); // omuz çizgisi
    oluk(g, 7, c => { c.moveTo(X(1.86), Y(.3)); c.lineTo(X(1.8), Y(.85)); c.moveTo(X(-1.86), Y(.3)); c.lineTo(X(-1.82), Y(1.02)); }, .05); // tampon dikişi
    g.fillStyle = gri(.1); g.fillRect(X(-.6), Y(.95), 40, 12); g.fillStyle = gri(.85); g.fillRect(X(-.58), Y(.94), 32, 6); // kol
    for (let i = 0; i < 3; i++) oluk(g, 9, c => { c.moveTo(X(.76 + i * .07), Y(.92)); c.lineTo(X(.73 + i * .07), Y(.78)); }, 0); // panjur
  });
  const ust = normalDoku(W, 448, 4, (g, w, h) => { const Y = x => h - (x + 1) / 2 * h;
    oluk(g, 8, c => { c.moveTo(X(.95), Y(-.76)); c.lineTo(X(1.85), Y(-.66)); c.lineTo(X(1.93), Y(0)); c.lineTo(X(1.85), Y(.66)); c.lineTo(X(.95), Y(.76)); }, 0); // kaput
    for (const y of [-1, 1]) { for (let i = 0; i < 4; i++) oluk(g, 11, c => { c.moveTo(X(1.2 + i * .1), Y(y * .32)); c.lineTo(X(1.2 + i * .1), Y(y * .58)); }, 0); for (const u of [.22, .42]) { g.fillStyle = gri(.7); g.fillRect(X(-1.35), Y(y * u) - 5, X(-.2) - X(-1.35), 10); } } // ızgaralar, tavan kaburgaları
    oluk(g, 7, c => { c.moveTo(X(-1.75), Y(-.8)); c.lineTo(X(-1.75), Y(.8)); }, .05); // bagaj
  });
  return _kap = { yan, ust };
}
function kaporta(m) {
  m._kab = 1; m._kir = { value: .12 }; kabartmaKur(m);
  m.onBeforeCompile = s => { const k = kaportaDokulari(); s.uniforms.gKir = m._kir; s.uniforms.gDoku = { value: gurultuDoku() }; s.uniforms.gYan = { value: k.yan }; s.uniforms.gUst = { value: k.ust };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gO,gON;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngO=position;gON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 gO,gON;uniform sampler2D gYan,gUst,gDoku;uniform float gKir;
      #ifdef KABARTMA
      uniform mat3 normalMatrix;
      #endif`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef KABARTMA
      {vec3 n=normalize(gON);float u=(gO.z+2.3)/4.6,a=smoothstep(.55,.8,abs(n.x)),b=smoothstep(.6,.85,n.y);
      vec4 y=texture2D(gYan,vec2(u,gO.y/1.8)),t=texture2D(gUst,vec2(u,(gO.x+1.)*.5));vec2 p=(y.xy*2.-1.)*a,q=(t.xy*2.-1.)*b;
      normal=normalize(normalMatrix*normalize(n+vec3(q.y,p.y,p.x+q.x)));
      diffuseColor.rgb*=1.-.75*(a*smoothstep(.46,.1,y.a)+b*smoothstep(.46,.1,t.a));}
      #endif
      #ifdef PURUZ
      {float l=texture2D(gDoku,gO.zy*.17+gO.x*.05).r,i=texture2D(gDoku,vec2(gO.z*.9,gO.y*.8)+gO.x*.3).r;
      float arka=max(smoothstep(.95,.0,length(gO.zy-vec2(.75,.35))),smoothstep(.95,.0,length(gO.zy-vec2(-1.85,.35))));
      float k=smoothstep(.0,.35,gKir*(1.5-gO.y*.95+arka*.8)+(l-.5)*.9+(i-.5)*.7-.28);
      roughnessFactor=mix(roughnessFactor*.6+l*.14,.92,k);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.115,.07),k*.82);}
      #endif`); };
  return m;
}
if (typeof module !== 'undefined') module.exports = { normalVeri, puruzVeri, oyukYaz };
