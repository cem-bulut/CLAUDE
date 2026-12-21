// lib/deri.js: GPU'da UV uzayına yordamsal doku pişirme (deri, giysi).
//
// Yöntem: ağ, köşe gölgelendiricisinde gl_Position = uv·2−1 ile doku uzayına çizilir. Parça gölgelendirici
// her doku pikseli için dinlenme konumunu (metre), normali ve UV teğetlerini alır, dokuyu 3B konum
// fonksiyonlarıyla hesaplar. Böylece desen UV yerleşiminden, dikişlerden ve gerilmelerden bağımsızdır.
// Kenar dikişleri genişletme (dilation) geçişleriyle doldurulur. Normal haritası, yükseklik haritasının
// doku uzayındaki türevinden ve doku pikseli başına metre ölçeğinden üretilir (teğet uzayı, three.js
// türev tabanlı TBN ile uyumlu: x → artan u, y → artan v).
//
// Gürültü işlevleri bu dosyada yazılmıştır: tamsayı karması (lowbias32, kamu malı), gradyan gürültü,
// Worley (hücresel) gürültü.

export const GLSL_NOISE = /* glsl */`
uint hu(uint x){ x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
uint hc(ivec3 c){ return hu(uint(c.x) * 1597334677U ^ hu(uint(c.y) * 3812015801U ^ hu(uint(c.z) * 2798796415U + 1U))); }
float h1(ivec3 c){ return float(hc(c)) * (1.0 / 4294967295.0); }
vec3 h3(ivec3 c){ uint a = hc(c); uint b = hu(a); uint d = hu(b); return vec3(float(a), float(b), float(d)) * (1.0 / 4294967295.0); }
float gnoise(vec3 p){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r[8];
  for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 g = h3(i + o) * 2.0 - 1.0; r[k] = dot(g, f - vec3(o)); }
  return mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z) * 1.6;
}
float fbm(vec3 p, int oct){ float a = 0.5, s = 0.0; for (int k = 0; k < 8; k++) { if (k >= oct) break; s += a * gnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
// Worley: x = en yakın uzaklık, y = ikinci, z = hücre rastgele değeri
vec3 worley(vec3 p){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z); vec3 hh = h3(i + o); vec3 r = vec3(o) + hh - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hh.x; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float sat(float x){ return clamp(x, 0.0, 1.0); }
float sm(float a, float b, float x){ return smoothstep(a, b, x); }
// Elipsoit maskesi: merkez c, yarı eksenler r (yumuşak kenar)
float ell(vec3 p, vec3 c, vec3 r, float soft){ vec3 q = (p - c) / r; return 1.0 - sm(1.0 - soft, 1.0 + soft, length(q)); }
`;

const VS = /* glsl */`
attribute vec3 tanU; attribute vec3 tanV;
varying vec3 vP; varying vec3 vN; varying vec3 vTu; varying vec3 vTv; varying vec2 vUv;
void main(){ vP = position; vN = normal; vTu = tanU; vTv = tanV; vUv = uv; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const QUAD_VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** UV teğetleri: her çizim köşesi için ∂P/∂u ve ∂P/∂v (metre / uv birimi) */
export function uvTangents(geo) {
  const P = geo.attributes.position.array, U = geo.attributes.uv.array, I = geo.index.array, n = P.length / 3;
  const Tu = new Float32Array(n * 3), Tv = new Float32Array(n * 3), cnt = new Float32Array(n);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
    const e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const du1 = U[b * 2] - U[a * 2], dv1 = U[b * 2 + 1] - U[a * 2 + 1], du2 = U[c * 2] - U[a * 2], dv2 = U[c * 2 + 1] - U[a * 2 + 1];
    const det = du1 * dv2 - du2 * dv1; if (Math.abs(det) < 1e-12) continue;
    const r = 1 / det;
    for (let k = 0; k < 3; k++) {
      const tu = (e1[k] * dv2 - e2[k] * dv1) * r, tv = (e2[k] * du1 - e1[k] * du2) * r;
      for (const v of [a, b, c]) { Tu[v * 3 + k] += tu; Tv[v * 3 + k] += tv; }
    }
    cnt[a]++; cnt[b]++; cnt[c]++;
  }
  for (let v = 0; v < n; v++) if (cnt[v]) for (let k = 0; k < 3; k++) { Tu[v * 3 + k] /= cnt[v]; Tv[v * 3 + k] /= cnt[v]; }
  return { Tu, Tv };
}

/**
 * Pişirici. geo: dinlenme konumlu, uv'li, normalli BufferGeometry.
 * maps: { ad: { glsl: 'vec4 shade(...) gövdesi', float: true/false, mip: true } }
 * Ortak GLSL (common) her geçişe eklenir. Yükseklik haritası "height" adıyla verilirse "normal" türetilir.
 */
export function createBaker(api, geo, { size = 4096, common = '', uniforms = {} } = {}) {
  const { THREE, renderer: R } = api;
  const { Tu, Tv } = uvTangents(geo);
  const g = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, geo.attributes[a].clone());
  g.setAttribute('tanU', new THREE.BufferAttribute(Tu, 3)); g.setAttribute('tanV', new THREE.BufferAttribute(Tv, 3));
  g.setIndex(geo.index.clone());
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sceneM = new THREE.Scene(), sceneQ = new THREE.Scene();
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false; sceneM.add(mesh); sceneQ.add(quad);
  const rt = (float, mip) => {
    const t = new THREE.WebGLRenderTarget(size, size, {
      type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false,
      generateMipmaps: !!mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    });
    t.texture.userData.bicimInit = true;
    t.texture.anisotropy = R.capabilities.getMaxAnisotropy();
    return t;
  };
  const U = { texel: { value: 1 / size }, ...uniforms };
  const run = (sceneX, mat, target) => {
    const prevT = R.getRenderTarget(), prevAuto = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha();
    const prevTM = R.toneMapping;
    R.toneMapping = THREE.NoToneMapping;
    (sceneX === sceneM ? mesh : quad).material = mat;
    R.setRenderTarget(target); R.setClearColor(0x000000, 0); R.clear(true, false, false);
    R.render(sceneX, cam);
    R.setRenderTarget(prevT); R.autoClear = prevAuto; R.setClearColor(cc, ca); R.toneMapping = prevTM;
  };
  const meshMat = (body, extraU = {}) => new THREE.ShaderMaterial({
    vertexShader: VS, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { ...U, ...extraU },
    fragmentShader: `precision highp float; precision highp int;\n${GLSL_NOISE}\n${common}\nvarying vec3 vP; varying vec3 vN; varying vec3 vTu; varying vec3 vTv; varying vec2 vUv;\n${body}\nvoid main(){ gl_FragColor = shade(vP, normalize(vN), vTu, vTv, vUv); }`,
  });
  const quadMat = (frag, extraU = {}) => new THREE.ShaderMaterial({
    vertexShader: QUAD_VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { ...U, ...extraU }, fragmentShader: `precision highp float;\nvarying vec2 vUv;\n${frag}`,
  });
  // Genişletme: kaplanmamış (alfa 0) pikselleri komşuların ortalamasıyla doldur
  const dil = quadMat(`uniform sampler2D src; uniform float texel;
    void main(){ vec4 c = texture2D(src, vUv); if (c.a > 0.0) { gl_FragColor = vec4(c.rgb, 1.0); return; }
      vec4 s = vec4(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 q = texture2D(src, vUv + vec2(float(x), float(y)) * texel); if (q.a > 0.0) s += vec4(q.rgb, 1.0); }
      gl_FragColor = s.a > 0.0 ? vec4(s.rgb / s.a, 1.0) : vec4(0.0); }`, { src: { value: null } });
  const dilate = (src, float, mip, passes = 8) => {
    let a = src, b = rt(float, false);
    for (let i = 0; i < passes; i++) {
      const last = i === passes - 1;
      const dst = last ? rt(float, mip) : b;
      dil.uniforms.src.value = a.texture; run(sceneQ, dil, dst);
      if (last) { a !== src && a.dispose(); src.dispose(); b !== dst && b.dispose(); return dst; }
      [a, b] = [dst, a === src ? rt(float, false) : a];
    }
    return a;
  };
  const nrmMat = quadMat(`uniform sampler2D hmap; uniform float texel; uniform float strength;
    void main(){
      vec4 c = texture2D(hmap, vUv);
      float hl = texture2D(hmap, vUv - vec2(texel, 0.0)).r, hr = texture2D(hmap, vUv + vec2(texel, 0.0)).r;
      float hd = texture2D(hmap, vUv - vec2(0.0, texel)).r, hu_ = texture2D(hmap, vUv + vec2(0.0, texel)).r;
      // c.g, c.b: doku pikseli başına metre (u ve v yönünde)
      float su = max(c.g, 1e-7), sv = max(c.b, 1e-7);
      float dx = (hr - hl) / (2.0 * su), dy = (hu_ - hd) / (2.0 * sv);
      vec3 n = normalize(vec3(-dx * strength, -dy * strength, 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }`, { hmap: { value: null }, strength: { value: 1 } });

  const out = {};
  return {
    /** Bir haritayı pişir: body GLSL içinde vec4 shade(vec3 p, vec3 n, vec3 tu, vec3 tv, vec2 uv) tanımlar. */
    bake(name, body, { float = false, mip = true, passes = 8, uniforms: eu = {} } = {}) {
      const t = rt(float, false); run(sceneM, meshMat(body, eu), t);
      out[name] = dilate(t, float, mip, passes);
      return out[name].texture;
    },
    /** Yükseklik haritasından (r: yükseklik, metre) normal haritası. Yükseklik gölgelendiricisi g/b'ye ölçek yazmalı. */
    normalFrom(hName, name = 'normal', strength = 1) {
      const t = rt(false, true);
      nrmMat.uniforms.hmap.value = out[hName].texture; nrmMat.uniforms.strength.value = strength;
      run(sceneQ, nrmMat, t);
      out[name] = t; return t.texture;
    },
    tex: n => out[n]?.texture,
    /** Yüksekliği CPU'ya okumak gibi hata ayıklama işleri için */
    targets: out, size,
    dispose() { g.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------
// Deri (genç erkek, açık buğday ten). Yer işaretleri #define ile verilir (kök yerelinde, metre):
//   EYE_L, EYE_R (göz merkezleri), NOSE (burun ucu), EAR_L (sol kulak dış noktası), MOUTH_Z, LIP_UP, LIP_LO
// Bölge maskeleri, yükseklik (µm), renk (doğrusal) ve pürüzlülük ortak işlevlerdedir.
export const SKIN_REGIONS = /* glsl */`
#define EZ (EYE_L.z)
float scalpLine(vec3 p){
  // Saç çizgisi: başın düşey ekseni etrafındaki açıya (0 = ön) göre yükseklik
  vec2 d = vec2(p.x - 0.035, abs(p.y)); float a = degrees(atan(d.y, d.x));
  float H = EZ + 0.068 + 0.004 * sm(10.0, 38.0, a);          // alın, hafif şakak girintisi
  H = mix(H, EZ + 0.042, sm(40.0, 62.0, a));                  // şakak
  H = mix(H, EZ - 0.014, sm(58.0, 80.0, a));                  // favori (kulak önü)
  H = mix(H, EZ + 0.030, sm(84.0, 94.0, a));                  // kulak üstü
  H = mix(H, EZ - 0.030, sm(100.0, 118.0, a));                // kulak arkası
  H = mix(H, EZ - 0.080, sm(112.0, 170.0, a));                // ense
  return H;
}
float earMask(vec3 p){ vec3 e = vec3(EAR_L.x - 0.016, sign(p.y) * (EAR_L.y - 0.010), EAR_L.z - 0.002); return ell(p, e, vec3(0.020, 0.020, 0.033), 0.2); }
float scalpMask(vec3 p){
  if (p.z < EZ - 0.12) return 0.0;
  float bkA = sm(105.0, 150.0, degrees(atan(abs(p.y), p.x - 0.035)));
  float m = sm(-0.004, mix(0.004, 0.034, bkA), p.z - scalpLine(p));
  // favori şeridi: kulağın önünde dar
  float a = degrees(atan(abs(p.y), p.x - 0.035));
  float sb = sm(60.0, 66.0, a) * (1.0 - sm(80.0, 86.0, a));
  m *= mix(1.0, sm(0.020, 0.032, p.x * -1.0 + 0.085), 0.0);
  m *= 1.0 - earMask(p);
  m *= 1.0 - sm(0.064, 0.071, abs(p.y)) * ell(vec3(p.x, 0.0, p.z), vec3(EAR_L.x - 0.017, 0.0, EAR_L.z + 0.002), vec3(0.024, 1.0, 0.040), 0.25);
  m *= 1.0 - 0.0 * sb;
  return sat(m);
}
// Dudak kırmızısı (vermilyon): önden (y,z) şekli. 1 içeride.
float lipMask(vec3 p){
  float w = 0.0240, y = abs(p.y) / w; if (y > 1.25 || p.x < 0.125) return 0.0;
  float zm = MOUTH_Z + 0.0012 * y * y;                              // ağız çizgisi köşelere hafif kalkar
  float bow = 0.0011 * exp(-pow(abs(p.y) / 0.0035, 2.0));          // Cupid yayı çukuru
  float peak = 0.0004 * exp(-pow((abs(p.y) - 0.0052) / 0.004, 2.0));
  float up = zm + (LIP_UP - MOUTH_Z) * pow(max(0.0, 1.0 - y * y), 0.75) - bow + peak;
  float lo = zm - (MOUTH_Z - LIP_LO) * pow(max(0.0, 1.0 - y * y), 0.85);
  float e = 0.0007;
  return sm(lo - e, lo + e, p.z) * (1.0 - sm(up - e, up + e, p.z)) * (1.0 - sm(0.98, 1.06, y));
}
float beardMask(vec3 p){
  if (p.z > EZ + 0.01 || p.z < EZ - 0.20) return 0.0;
  float a = degrees(atan(abs(p.y), p.x - 0.035));
  // yanak üst sınırı: favoriden ağız köşesine çapraz
  float top = mix(EZ - 0.016, EZ - 0.058, sm(70.0, 25.0, a));
  top += 0.004 * gnoise(p * 180.0) + 0.002 * gnoise(p * 600.0);
  float m = 1.0 - sm(top - 0.010, top + 0.006, p.z);
  m *= sm(95.0, 80.0, a);                                          // kulak arkası yok
  m *= sm(EZ - 0.165, EZ - 0.135, p.z) + sm(0.02, 0.06, p.x) * 0.0; // boyun alt sınırı
  m *= 1.0 - lipMask(p);
  // bıyık ve dudak altı yoğun, yanaklar seyrek
  float dens = mix(0.62, 1.0, sm(45.0, 15.0, a)) * mix(0.5, 1.0, sm(EZ - 0.03, EZ - 0.06, p.z));
  m *= 1.0 - 0.6 * ell(p, vec3(NOSE.x - 0.01, 0.0, NOSE.z - 0.01), vec3(0.025, 0.017, 0.012), 0.3);   // burun altı boşluğu değil, burun
  return sat(m * dens) * (1.0 - scalpMask(p));
}
float browHW(float t){ return t < 0.55 ? mix(BROW_HWH, BROW_HWM, t / 0.55) : mix(BROW_HWM, BROW_HWT, pow((t - 0.55) / 0.45, 1.2)); }
float browMask(vec3 p){
  float y = abs(p.y); if (p.x < 0.08 || y < 0.006 || y > BROW_Y0 + BROW_LEN + 0.01) return 0.0;
  float t = sat((y - BROW_Y0) / BROW_LEN);
  float zc = EZ + BROW_Z0 + BROW_ARCH * sin(3.14159 * pow(t, 0.8)) - BROW_SLOPE * pow(t, 1.5);
  float hw = browHW(t);
  // erkek kaşı: baş yumuşak ve seyrek (deri görünür), kuyruk kısa; alt kenar yoğun, üst kenar seyrek
  float d = p.z - zc;
  return (1.0 - sm(hw * 0.6, hw * 1.3, abs(d))) * mix(0.75, 1.0, sm(hw * 0.6, -hw * 0.4, d)) * sm(-0.06, 0.16, t) * (1.0 - sm(0.86, 1.0, t));
}
// Kapak kenarı: alt bölümlenmiş ağda göz merkezinden ≈16–17 mm (kaba ağda 13–14 mm; Catmull–Clark dışa iter)
float eyeRim(vec3 p){ vec3 e = p.y > 0.0 ? EYE_L : EYE_R; float d = length(p - e); return 1.0 - sm(EYE_RIM, EYE_RIM + 0.0011, d); }
// Gözün iç köşesindeki pembe et (karünkül) ve alt kapak kenarının ıslak şeridi (gözyaşı menisküsü)
float caruncle(vec3 p){ vec3 e = p.y > 0.0 ? EYE_L : EYE_R; float s = sign(p.y); return ell(p, e + vec3(0.0005, -s * 0.0168, -0.0008), vec3(0.0030, 0.0028, 0.0028), 0.5); }
float wetLid(vec3 p){ vec3 e = p.y > 0.0 ? EYE_L : EYE_R; float d = length(p - e); return (1.0 - sm(EYE_RIM - 0.0001, EYE_RIM + 0.0006, d)) * sm(-0.0008, -0.0030, p.z - e.z); }
// Burun delikleri: burun ucunun altında, aşağı bakan yüzeylerde koyu iç
float nostril(vec3 p, vec3 n){ float s = sign(p.y); return ell(p, NOSE + vec3(-0.018, s * 0.0085, -0.0160), vec3(0.0075, 0.0055, 0.0050), 0.45) * sm(0.1, -0.4, n.z); }
float isFace(vec3 p){ return sm(EZ - 0.16, EZ - 0.12, p.z) * sm(-0.02, 0.06, p.x + 0.0 * p.y); }

`;
export const SKIN_GLSL = /* glsl */`
uniform float texel;
uniform float uDebug;
${SKIN_REGIONS}
// Gözenek ve mikro kabartı (µm)
float skinHeight(vec3 p, vec3 n){
  vec3 q = p * vec3(1.0);
  float h = 0.0;
  bool fine = p.z > 1.30 || abs(p.y) > 0.40;   // yüz/boyun/eller: ayrıntılı
  // geniş ölçekli düzensizlik
  h += 10.0 * fbm(q * 120.0, 2);
  if (fine) {
    // alın çizgileri (çok hafif), kaz ayağı, göz altı
    float fz = p.z - EZ;
    float fore = sm(0.025, 0.035, fz) * (1.0 - sm(0.065, 0.075, fz)) * sm(0.06, 0.10, p.x) * (1.0 - sm(0.045, 0.06, abs(p.y)));
    float lines = pow(abs(sin((fz + 0.002 * gnoise(p * 60.0)) * 3.14159 / 0.0105)), 18.0);
    h -= 5.0 * fore * lines * (0.6 + 0.4 * gnoise(p * 40.0));
    vec3 ec = p.y > 0.0 ? EYE_L : EYE_R;
    vec3 dE = p - ec; float lat = abs(p.y) - abs(ec.y);
    float crow = sm(0.016, 0.022, lat) * (1.0 - sm(0.032, 0.040, lat)) * (1.0 - sm(0.006, 0.016, abs(dE.z)));
    float ang = atan(dE.z, lat);
    h -= 4.0 * crow * pow(abs(sin(ang * 9.0 + 2.0 * gnoise(p * 80.0))), 10.0);
    float under = (1.0 - sm(0.006, 0.012, abs(abs(p.y) - abs(ec.y)))) ;
    // dudak dikey çizgileri
    float lip = lipMask(p);
    if (lip > 0.0) h -= lip * 9.0 * pow(abs(sin(p.y * 3.14159 / 0.0009 + 3.0 * gnoise(p * 300.0))), 3.0) * (0.5 + 0.5 * sm(0.0, 0.004, abs(p.z - MOUTH_Z)));
    // boyun halkaları
    float nk = sm(EZ - 0.20, EZ - 0.17, p.z) * (1.0 - sm(EZ - 0.13, EZ - 0.11, p.z)) * sm(0.0, 0.04, p.x);
    h -= 7.0 * nk * pow(abs(sin((p.z - EZ) * 3.14159 / 0.017 + 1.0 * gnoise(p * 50.0))), 24.0);
    // sakal kökleri: küçük çukurlar
    float bm = beardMask(p);
    if (bm > 0.01) { vec3 b = worley(q / 0.00055); h -= 12.0 * bm * (1.0 - sm(0.05, 0.16, b.x)); }
  }
  return h;
}

vec3 skinAlbedo(vec3 p, vec3 n, float cav){
  vec3 base = pow(vec3(0.78, 0.60, 0.49), vec3(2.2));   // sRGB ~ (199,153,125)
  vec3 c = base;
  float face = isFace(p);
  // bölgesel kızarıklık (hemoglobin)
  float red = 0.0;
  red += 0.70 * ell(p, vec3(EYE_L.x + 0.010, sign(p.y) * 0.040, EZ - 0.032), vec3(0.030, 0.028, 0.026), 0.6);
  red += 0.80 * ell(p, NOSE + vec3(-0.008, 0.0, -0.004), vec3(0.022, 0.024, 0.020), 0.5);
  red += 0.40 * ell(p, vec3(EYE_L.x - 0.006, sign(p.y) * abs(EYE_L.y), EZ + 0.004), vec3(0.016, 0.018, 0.010), 0.5);   // üst kapak
  red += 0.70 * earMask(p) * sm(EAR_L.y - 0.016, EAR_L.y - 0.008, abs(p.y));   // kulak: ince, kanlı
  red += 0.35 * ell(p, NOSE + vec3(-0.012, 0.0, -0.010), vec3(0.016, 0.018, 0.010), 0.5);              // burun kanatları
  red += 0.25 * ell(p, vec3(0.13, 0.0, LIP_LO - 0.022), vec3(0.025, 0.03, 0.016), 0.6);   // çene
  red += 0.10 * face * (0.5 + 0.5 * fbm(p * 45.0, 3));
  red += 0.12 * sm(0.5, 1.0, gnoise(p * 160.0)) * face;     // kılcal damar lekeleri
  red = sat(red);
  c *= mix(vec3(1.0), vec3(1.04, 0.79, 0.79), red);
  // genel ton dalgalanması (melanin): çok ölçekli; gerçek deride ±%8–10 benekli dağılım vardır
  c *= 1.0 + 0.05 * fbm(p * 25.0 + 3.0, 3) + 0.035 * fbm(p * 90.0 + 11.0, 2) + 0.02 * gnoise(p * 400.0);
  // hemoglobin beneklenmesi: kılcal yoğunluğu bölgesel ve yamalı (kırmızılık yalnız yeşil/mavi kanalı düşürür)
  float hb = sm(0.05, 0.6, fbm(p * 40.0 + 5.0, 3)) * face;
  c *= mix(vec3(1.0), vec3(1.0, 0.90, 0.90), hb * 0.55);
  // ince damarlar: şakak ve göz kapağında mavimsi-yeşil, derinin altından soluk
  float tmp = ell(p, vec3(EYE_L.x - 0.03, sign(p.y) * 0.062, EZ + 0.02), vec3(0.03, 0.02, 0.035), 0.6) + 0.6 * ell(p, vec3(EYE_L.x, sign(p.y) * abs(EYE_L.y), EZ + 0.008), vec3(0.012, 0.016, 0.006), 0.5);
  float vein = (1.0 - sm(0.02, 0.07, abs(gnoise(p * vec3(60.0, 90.0, 140.0) + 2.0)))) * sat(tmp);
  c *= mix(vec3(1.0), vec3(0.90, 0.94, 1.02), vein * 0.6);
  // göz altı halkaları
  vec3 ec = p.y > 0.0 ? EYE_L : EYE_R;
  float uc = ell(p, ec + vec3(0.008, 0.0, -0.017), vec3(0.012, 0.016, 0.008), 0.6);
  c *= mix(vec3(1.0), vec3(0.86, 0.80, 0.86), uc * 0.8);
  // göz kapağı kıvrımı ve iç köşe pembeliği
  float rim = eyeRim(p);
  c = mix(c, pow(vec3(0.66, 0.40, 0.37), vec3(2.2)), rim * 0.55);
  c = mix(c, pow(vec3(0.78, 0.45, 0.44), vec3(2.2)), caruncle(p) * 0.9);
  c = mix(c, pow(vec3(0.70, 0.38, 0.36), vec3(2.2)), wetLid(p) * 0.6);
  c = mix(c, pow(vec3(0.20, 0.08, 0.07), vec3(2.2)), nostril(p, n));
  // dudaklar
  float lip = lipMask(p);
  vec3 lipC = pow(vec3(0.62, 0.37, 0.35), vec3(2.2)) * (1.0 + 0.06 * gnoise(p * 900.0));
  lipC *= mix(1.0, 0.82, sm(0.0, 0.015, abs(p.y) - 0.012));   // köşelere doğru koyulaşır
  lipC = mix(lipC, lipC * vec3(0.9, 0.75, 0.75), sm(0.0025, 0.0, abs(p.z - MOUTH_Z)));  // dudak çizgisi
  // ağız yarığı: içe dönen iç dudak yüzeyleri (normal yukarı/aşağı ya da geriye bakar) gölgede ve koyu
  float inner = max(sm(0.35, 0.75, abs(n.z)), sm(0.1, -0.3, n.x)) * sm(0.006 * MOUTH_IN, 0.002 * MOUTH_IN, abs(p.z - MOUTH_Z));
  lipC = mix(lipC, lipC * vec3(0.20, 0.12, 0.12), inner);
  c = mix(c, lipC, lip);
  // ağız içi (dudak maskesinin dışında kalan iç yüzeyler): koyu, kırmızımsı
  float mouthIn = sm(0.032, 0.022, abs(p.y)) * sm(0.005 * MOUTH_IN, 0.0025 * MOUTH_IN, abs(p.z - MOUTH_Z)) * max(sm(0.35, 0.75, abs(n.z)), sm(0.25, -0.15, n.x));
  c = mix(c, pow(vec3(0.30, 0.12, 0.11), vec3(2.2)), mouthIn);
  // sakal gölgesi + tek tek kıl dipleri
  float bm = beardMask(p);
  if (bm > 0.0) {
    vec3 w = worley(p / 0.00055);
    float dot_ = 1.0 - sm(0.06, 0.17, w.x);
    c *= mix(vec3(1.0), vec3(0.64, 0.66, 0.74), bm);
    c *= mix(vec3(1.0), vec3(0.35, 0.33, 0.33), bm * dot_ * 0.85);
  }
  // saçlı deri: kök noktaları ve koyu ton
  float sc = scalpMask(p);
  if (sc > 0.0) {
    vec3 w = worley(p / 0.00045);
    float bkA = sm(105.0, 150.0, degrees(atan(abs(p.y), p.x - 0.035)));
    float dense = sm(0.004, mix(0.012, 0.045, bkA), p.z - scalpLine(p) + 0.003 * gnoise(p * 300.0));   // içeride yoğun; ensede kademeli
    c *= mix(vec3(1.0), vec3(0.62, 0.58, 0.56), sc);
    c = mix(c, pow(vec3(0.20, 0.15, 0.12), vec3(2.2)), mix(0.85, 0.7, bkA) * dense);
    c *= mix(1.0, 0.25, sc * (1.0 - sm(0.05, 0.2, w.x)));
  }
  // kaş altı: yoğun kıl dipleri deriyi koyulaştırır (kıl gölgesi + kısa kıllar)
  float brm = browMask(p);
  if (brm > 0.0) {
    vec3 wb = worley(p / 0.0004);
    c *= mix(vec3(1.0), vec3(0.74, 0.70, 0.68), brm);
    c *= mix(1.0, 0.45, brm * (1.0 - sm(0.05, 0.18, wb.x)));
  }
  // benler ve çiller
  vec3 m = worley(p / 0.022);
  float mole = (1.0 - sm(0.035, 0.05, m.x)) * step(0.93, m.z);
  c = mix(c, pow(vec3(0.42, 0.28, 0.22), vec3(2.2)), mole * 0.9 * face);
  vec3 fr = worley(p / 0.0028);
  float frk = (1.0 - sm(0.12, 0.3, fr.x)) * step(0.82, fr.z) * face * (1.0 - lip);
  c *= mix(vec3(1.0), vec3(0.86, 0.80, 0.78), frk * 0.7 * sm(0.0, 0.5, fbm(p * 30.0, 2) + 0.2));
  // gövde: biraz daha açık ve sarımsı (güneş görmeyen)
  float torso = (1.0 - sm(EZ - 0.20, EZ - 0.16, p.z)) * (1.0 - sm(0.30, 0.40, abs(p.y)));
  c *= mix(vec3(1.0), vec3(1.04, 1.02, 0.98), torso);
  // gözenek boşluğu (mikro gölge)
  c *= 1.0 - 0.10 * sat(-cav / 25.0);
  return c;
}
float skinRough(vec3 p, float cav){
  float r = 0.54;   // Unreal deri kılavuzu ≈0,4'ten başlar; 0,66 geniş, saten gibi bir parıltı veriyordu
  float face = isFace(p);
  float tz = max(ell(p, vec3(0.13, 0.0, EZ + 0.045), vec3(0.04, 0.035, 0.03), 0.6), ell(p, NOSE + vec3(-0.012, 0.0, 0.0), vec3(0.025, 0.016, 0.04), 0.4));
  r = mix(r, 0.46, tz * face);
  r = mix(r, 0.48, ell(p, vec3(0.12, sign(p.y) * 0.04, EZ - 0.03), vec3(0.03, 0.03, 0.03), 0.6));
  r = mix(r, 0.40, lipMask(p));
  r = mix(r, 0.40, eyeRim(p));
  r = mix(r, 0.16, max(caruncle(p), wetLid(p)));     // ıslak: keskin parlama
  r = mix(r, 0.36, ell(p, NOSE + vec3(-0.006, 0.0, 0.0), vec3(0.012, 0.012, 0.010), 0.5));   // burun ucu yağlı
  r = mix(r, 0.62, scalpMask(p));
  r += 0.05 * fbm(p * 90.0, 2) + 0.10 * sat(-cav / 20.0);
  return clamp(r, 0.2, 0.9);
}
`;

// Çizim anında hesaplanan mikro kabartı (gözenek + deri oluk ağı). Dinlenme konumundan (vRest) hesaplanır,
// ekran türevleriyle tümsek haritası gibi normali bozar; piksel izi büyüyünce söner (örtüşme olmaz).
export const MICRO_GLSL = /* glsl */`
vec2 microH(vec3 p){
  float h = 0.0;
  vec3 q = p;
  float nose = ell(p, NOSE + vec3(-0.012, 0.0, 0.004), vec3(0.03, 0.026, 0.032), 0.4);
  float cheek = ell(p, vec3(EYE_L.x + 0.005, sign(p.y) * 0.040, EZ - 0.035), vec3(0.04, 0.035, 0.035), 0.5);
  float sp = mix(0.00042, 0.00058, nose);
  sp = mix(sp, 0.00050, cheek * (1.0 - nose));
  float depth = mix(14.0, 34.0, max(nose, 0.7 * cheek)) * isFace(p) + 8.0;
  vec3 w = worley(q / sp);
  float pr = 0.20 + 0.12 * h1(ivec3(floor(q / sp)));
  float pit = (1.0 - sm(pr * 0.35, pr, w.x)) * step(0.22, w.z);
  h -= depth * pit;
  float g1 = abs(gnoise(q * 1400.0)), g2 = abs(gnoise(q * 3100.0 + 7.0));
  h -= (9.0 + 6.0 * (1.0 - isFace(p))) * (1.0 - sm(0.0, 0.18, g1));
  h -= 4.0 * (1.0 - sm(0.0, 0.15, g2));
  h += 3.0 * gnoise(q * 6000.0);
  return vec2(h, pit * sat(depth / 30.0));
}
`;

/** Deri malzemesine çizim anı mikro kabartı kancası (api.raw shaderHook). Geometride 'rest' özniteliği gerekir. */
const WRINKLE_GLSL = `
// İfade kırışıklıkları (dinamik kırışıklık haritası yerine yordamsal): ağırlıklar her karede ifade
// şekillerinden gelir. wrA = (alın, kaş arası, kaz ayağı L, kaz ayağı R), wrB = (burun-dudak L, R, burun kökü, çene).
// Dönüş: (yükseklik m, oyuk koyuluğu)
uniform vec4 wrA; uniform vec4 wrB;
float wrLine(float v, float w){ float d = abs(fract(v) - 0.5); return exp(-pow(d / w, 2.0)); }
vec2 wrinkleH(vec3 p){
  float h = 0.0, cav = 0.0;
  if (p.x < NOSE.x - 0.085) return vec2(0.0);
  float ay = abs(p.y), side = step(0.0, p.y);
  // alın: yatay, hafif kavisli, kesik kesik çizgiler
  if (wrA.x > 0.001) {
    float m = ell(p, vec3(NOSE.x - 0.04, 0.0, EYE_L.z + 0.047), vec3(0.06, 0.052, 0.026), 0.35);
    float v = (p.z - EYE_L.z - 0.03 + 0.012 * pow(ay / 0.05, 2.0)) / 0.0085 + 0.35 * gnoise(p * 70.0);
    float g = wrLine(v, 0.10) * (0.55 + 0.45 * sm(-0.3, 0.4, gnoise(p * 45.0 + 3.0)));
    h -= wrA.x * m * g * 0.00034; cav += wrA.x * m * g * 0.35;
  }
  // kaş arası: iki dikey çizgi
  if (wrA.y > 0.001) {
    float m = sm(0.020, 0.012, ay) * sm(EYE_L.z + 0.002, EYE_L.z + 0.010, p.z) * sm(EYE_L.z + 0.034, EYE_L.z + 0.024, p.z);
    float g = exp(-pow((ay - 0.0055 - 0.0015 * gnoise(p * 90.0)) / 0.0011, 2.0));
    h -= wrA.y * m * g * 0.00045; cav += wrA.y * m * g * 0.45;
  }
  // kaz ayakları: dış göz köşesinden yelpaze
  float cw = side > 0.5 ? wrA.z : wrA.w;
  if (cw > 0.001) {
    vec2 c = vec2(EYE_L.y + 0.0175, EYE_L.z - 0.0015);
    vec2 d = vec2(ay - c.x, p.z - c.y); float r = length(d);
    float ang = atan(d.y, d.x);
    float m = sm(0.004, 0.009, r) * sm(0.024, 0.014, r) * sm(-1.4, -0.9, ang) * sm(1.3, 0.8, ang) * sm(-0.004, 0.0, d.x);
    float g = wrLine(ang / 0.42 + 0.35 * gnoise(p * 60.0), 0.10) * (0.4 + 0.6 * sm(-0.2, 0.5, gnoise(p * 120.0 + 7.0)));
    h -= cw * m * g * 0.00034; cav += cw * m * g * 0.35;
  }
  // burun-dudak kıvrımı: burun kanadından ağız köşesinin dışına; yanak tarafı kabarır
  float nw = side > 0.5 ? wrB.x : wrB.y;
  if (nw > 0.001) {
    vec2 a = vec2(0.0195, MOUTH_Z + 0.024), b = vec2(0.0345, MOUTH_Z - 0.016);
    vec2 q = vec2(ay, p.z), ab = b - a; float t = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
    vec2 cl = a + ab * t; vec2 dq = q - cl; float sd = dq.x * 0.9 - dq.y * 0.4;   // + yanak tarafı
    float ends = sm(0.0, 0.15, t) * sm(1.0, 0.8, t);
    float groove = exp(-pow(sd / 0.0018, 2.0)), bulge = exp(-pow((sd - 0.004) / 0.004, 2.0));
    h += nw * ends * (-groove * 0.0009 + bulge * 0.0007); cav += nw * ends * groove * 0.4;
  }
  // burun kökü (tavşan çizgileri)
  if (wrB.z > 0.001) {
    float m = sm(0.016, 0.010, ay) * sm(0.004, 0.007, ay) * sm(EYE_L.z - 0.020, EYE_L.z - 0.012, p.z) * sm(EYE_L.z + 0.004, EYE_L.z - 0.002, p.z);
    float g = wrLine((p.z - EYE_L.z + ay * 0.8) / 0.0032, 0.14);
    h -= wrB.z * m * g * 0.00025; cav += wrB.z * m * g * 0.3;
  }
  // çene (mentalis): portakal kabuğu
  if (wrB.w > 0.001) {
    float m = ell(p, vec3(NOSE.x - 0.012, 0.0, MOUTH_Z - 0.030), vec3(0.03, 0.018, 0.012), 0.3);
    float w_ = worley(p * 900.0).x;
    h -= wrB.w * m * sm(0.15, 0.5, w_) * 0.00015; cav += wrB.w * m * 0.1;
  }
  return vec2(h, cav);
}
`;

export function skinHook(defs, opt = {}) {
  return sh => {
    sh.uniforms.microStrength = { value: opt.micro ?? 1 };
    sh.uniforms.wrA = opt.wrinkles?.a || { value: new opt.THREE.Vector4() }; sh.uniforms.wrB = opt.wrinkles?.b || { value: new opt.THREE.Vector4() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float microStrength; vec3 skinGrad = vec3(0.0); float skinDet = 0.0;\n' + GLSL_NOISE + defs + SKIN_REGIONS + MICRO_GLSL + WRINKLE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // ince doku maskesi (ışık geçirgenliği, app.js deri gölgelendiricisi kullanır): kulak kepçesi ve burun kanatları
        // kulak kepçesi: kafa yüzeyinden dışa çıkan kısım (|y| > ≈6,8 cm), kulağın çevresindeki deri değil
        skinThin = earMask(vRest) * sm(EAR_L.y - 0.013, EAR_L.y - 0.007, abs(vRest.y))
                 + 0.12 * ell(vRest, NOSE + vec3(-0.014, sign(vRest.y) * 0.015, -0.012), vec3(0.007, 0.005, 0.006), 0.5);
        float microFw = length(fwidth(vRest)); float microFade = 1.0 - smoothstep(0.00009, 0.00030, microFw);
        vec2 microHC = microFade > 0.0 ? microH(vRest) : vec2(0.0);
        // orta ölçek (mezo) doku: 0,7–2 mm'lik portakal kabuğu ve deri oluk ağı. Gözeneklerden farklı olarak yüz
        // planında çözülür ve parlamayı kırar (pürüzsüz parlama lekesi plastik/mum görünümün ana nedenidir).
        float mesoFade = (1.0 - smoothstep(0.0006, 0.0025, microFw)) * isFace(vRest);
        float mesoH_ = 0.0;
        if (mesoFade > 0.0) {
          vec3 wm = worley(vRest / 0.0011);
          mesoH_ = mesoFade * (0.000030 * (sm(0.0, 0.5, wm.x) - 0.5) + 0.000016 * fbm(vRest * 520.0, 2) + 0.000008 * gnoise(vRest * 1700.0))
                 * (1.0 - 0.6 * lipMask(vRest));
        }
        diffuseColor.rgb *= 1.0 - 0.12 * microFade * microHC.y;
        vec2 wrHC = wrinkleH(vRest); diffuseColor.rgb *= 1.0 - 0.22 * clamp(wrHC.y, 0.0, 1.0);
        // ağız içi adası (MakeHuman UV atlasında elle çakıştığı için pişirilemez): çizimde koyu kırmızı, içe doğru daha koyu.
        // Sabit dudak ön yüzeyi MakeHuman'a göre; kendi tabanımızda (meta.mouthIsland = 0) kapalı, yoksa çene koyulaşır.
        float mIn = 0.0;
        { float xf = 0.1535 - 22.0 * vRest.y * vRest.y; float dep = xf - vRest.x;
          mIn = MOUTH_ISLAND * smoothstep(0.0, 0.003, dep) * smoothstep(0.036, 0.028, abs(vRest.y)) * smoothstep(0.022, 0.014, abs(vRest.z - MOUTH_Z - 0.0015));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.13, 0.04, 0.035), vec3(0.03, 0.008, 0.006), smoothstep(0.004, 0.02, dep)), mIn); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 1.0, mIn);
        roughnessFactor *= 1.0 + 0.12 * fbm(vRest * 160.0 + 4.0, 2);   // yağ/kuruluk yamaları: parlama düzensiz`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (microFade > 0.0 || wrHC.x != 0.0 || mesoH_ != 0.0) {
          float hh = microHC.x * 1e-6 * microStrength * microFade + wrHC.x + mesoH_;
          vec3 sp_ = -vViewPosition; vec3 sx = dFdx(sp_), sy = dFdy(sp_);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
          normal = normalize(abs(det) * normal - grad);
          skinGrad = grad; skinDet = abs(det);
        }`)
      // clearcoat (yağ tabakası) kendi normalini kullanır: aynı kabartı ona da uygulanmazsa keskin parlama pürüzsüz kalır
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          if (skinDet > 0.0) clearcoatNormal = normalize(skinDet * clearcoatNormal - skinGrad);
        #endif`);
  };
}

// Kaş biçimi parametreleri (gercek.js BROW ile aynı): JS kök örnekleme ve GLSL deri maskesi aynı şekli kullanır
const BROW_DEF = { y0: 0.0095, len: 0.050, z0: 0.0105, arch: 0.0030, slope: 0.0030, hwH: 0.0058, hwM: 0.0052, hwT: 0.0028 };
function browDefs(b = BROW_DEF) { return Object.entries({ ...BROW_DEF, ...b }).map(([k, v]) => `#define BROW_${k.toUpperCase()} ${(+v).toFixed(5)}\n`).join(''); }
/** Deri dokularını pişirir. Dönüş: {map, normalMap, roughnessMap} */
export function bakeSkin(api, geo, L, { size = 4096, debug = 0, normalStrength = 1 } = {}) {
  const f3 = v => `vec3(${v.map(x => (+x).toFixed(5)).join(',')})`;
  const defs = `#define EYE_L ${f3(L.eyeL)}\n#define EYE_R ${f3(L.eyeR)}\n#define EYE_RAD ${(+L.eyeRad).toFixed(5)}\n#define NOSE ${f3(L.nose)}\n#define EAR_L ${f3(L.earL)}\n#define MOUTH_Z ${L.mouthZ.toFixed(5)}\n#define LIP_UP ${L.lipUp.toFixed(5)}\n#define LIP_LO ${L.lipLo.toFixed(5)}\n#define MOUTH_IN ${(+(L.mouthIn ?? 1)).toFixed(3)}\n#define MOUTH_ISLAND ${(+(L.mouthIsland ?? 1)).toFixed(1)}\n#define EYE_RIM ${(+(L.eyeRim ?? 0.016)).toFixed(5)}\n` + browDefs(L.brow);
  const bk = createBaker(api, geo, { size, common: defs + SKIN_GLSL, uniforms: { uDebug: { value: debug } } });
  bk.bake('h', `vec4 shade(vec3 p, vec3 n, vec3 tu, vec3 tv, vec2 uv){ return vec4(skinHeight(p, n), length(tu) * texel * 1000.0, length(tv) * texel * 1000.0, 1.0); }`, { float: true, mip: false, passes: 4 });
  const normalMap = bk.normalFrom('h', 'normal', normalStrength * 1e-3);
  const hTex = bk.tex('h');
  const map = bk.bake('alb', `uniform sampler2D hTex;
    vec4 shade(vec3 p, vec3 n, vec3 tu, vec3 tv, vec2 uv){
      float cav = texture2D(hTex, uv).r;
      if (uDebug > 0.5) { vec3 c = vec3(0.7); c = mix(c, vec3(0.9,0.1,0.1), lipMask(p)); c = mix(c, vec3(0.1,0.1,0.9), beardMask(p)*0.8); c = mix(c, vec3(0.1,0.7,0.1), scalpMask(p)); c = mix(c, vec3(0.9,0.8,0.0), browMask(p)); c = mix(c, vec3(1.0,0.0,1.0), eyeRim(p)); c = mix(c, vec3(0.0,1.0,1.0), earMask(p)*0.5); return vec4(c, 1.0); }
      return vec4(skinAlbedo(p, n, cav), 1.0); }`, { uniforms: { hTex: { value: hTex } } });
  const roughnessMap = bk.bake('r', `uniform sampler2D hTex;
    vec4 shade(vec3 p, vec3 n, vec3 tu, vec3 tv, vec2 uv){ float r = skinRough(p, texture2D(hTex, uv).r); return vec4(r, r, r, 1.0); }`, { uniforms: { hTex: { value: hTex } } });
  return { map, normalMap, roughnessMap, baker: bk, defs };
}
