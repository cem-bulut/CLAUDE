// Biçim Işın İzleyici — WebGL2 üzerinde ilerlemeli (progressive) GPU yol izleme.
//
// Yapı:
//   • Sahnedeki görünür mesh'ler her değişimde dünya uzayında tek bir geometride birleştirilir,
//     üzerine SAH ile bir BVH (three-mesh-bvh) kurulur ve dokulara paketlenir.
//   • Parça gölgelendiricisi piksel başına bir yol izler: ince mercek kamerası (alan derinliği),
//     GGX mikro yüzey yansıması (VNDF örnekleme, Heitz 2018), Lambert yayılımı, şeffaf kaplama
//     (clearcoat), parlak kumaş (sheen), dielektrik kırılma (cam/su), opaklık ve toplamalı parıltı.
//   • Her sıçramada bir ışık rastgele seçilip gölge ışınıyla doğrudan örneklenir (NEE).
//     Işıyan yüzeyler (emissive) yolun çarptığı yerde eklenir ve dolaylı ışık verir.
//   • Rus ruleti, dolaylı ışık kırpma (ateş böceği/firefly bastırma) — Cycles'taki "Clamp Indirect".
//   • Örnekler kayan nokta hedefte ortalanır; gürültü, normal/derinlik/albedo yönlendirmeli
//     kenar korumalı À-Trous dalgacık süzgeciyle (SVGF'nin uzamsal kısmı) temizlenir.
import * as THREE from 'three';
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, SAH, BVHShaderGLSL } from '../vendor/three-mesh-bvh.module.js';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const MAT_TEXELS = 13, LIGHT_TEXELS = 6, TEX_W = 1024;

export const PT_DEFAULTS = { spp: 64, bounces: 5, denoise: true, clamp: 8, dofScale: 2 };

// ---------------------------------------------------------------------------------------------
const PT_FS = /* glsl */`
precision highp isampler2D;
precision highp usampler2D;
#define BVH_STACK_DEPTH 64
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_ray_functions}

#define PI 3.14159265359
uniform BVH bvh;
uniform sampler2D attrTex;   // xyz: normal, w: materyal kimliği
uniform sampler2D posTex;    // xyz: nesne uzayı konumu (yordamsal kaplama deseni yüzeye yapışık kalır)
uniform sampler2D matTex;
uniform sampler2D lightTex;
uniform int lightCount;
uniform sampler2D envMap; uniform bool useEnvMap, envFlip; uniform mat3 envRot; uniform float envIntensity, bgIntensity;
uniform vec3 hemiSky, hemiGround, hemiUp, ambient, bgColor; uniform bool bgFromEnv;
uniform vec3 fogColor; uniform float fogDensity;
uniform mat4 cameraWorld, invProj; uniform bool ortho; uniform float lensRadius, focusDist;
uniform sampler2D prevTex; uniform float sampleIndex, seed; uniform vec2 resolution;
uniform int maxBounces, mode; uniform float clampIndirect;
varying vec2 vUv;

uint rng;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rand(){ rng = pcg(rng); return float(rng) * (1.0 / 4294967296.0); }
vec2 rand2(){ return vec2(rand(), rand()); }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

struct Mat { vec3 color; float opacity; vec3 emissive; float rough; float metal; float flags; float ior; float transmission;
             float clearcoat; float ccRough; float sheen; float sheenRough; vec3 sheenColor; float thickness; vec3 sssColor; float sss; float spec;
             float sType, sScale, sDust, sTop, sAxis; vec3 sOff, sVein; mat3 sNM; };
Mat getMat(float id){
  uint b = uint(id + 0.5) * ${MAT_TEXELS}u; Mat m;
  vec4 a = texelFetch1D(matTex, b), c = texelFetch1D(matTex, b + 1u), d = texelFetch1D(matTex, b + 2u), e = texelFetch1D(matTex, b + 3u), f = texelFetch1D(matTex, b + 4u), g = texelFetch1D(matTex, b + 5u), k = texelFetch1D(matTex, b + 6u);
  m.color = a.rgb; m.opacity = a.a; m.emissive = c.rgb; m.rough = c.a; m.metal = d.x; m.flags = d.y; m.ior = d.z; m.transmission = d.w;
  m.clearcoat = e.x; m.ccRough = e.y; m.sheen = e.z; m.sheenRough = e.w; m.sheenColor = f.rgb; m.thickness = f.a; m.sssColor = g.rgb; m.sss = g.a; m.spec = k.x;
  vec4 s0 = texelFetch1D(matTex, b + 7u); m.sType = s0.x; m.sScale = s0.y; m.sDust = s0.z; m.sTop = s0.w;
  if (m.sType > 0.5) {
    vec4 s1 = texelFetch1D(matTex, b + 8u), s2 = texelFetch1D(matTex, b + 9u);
    m.sAxis = s1.x; m.sOff = s1.yzw; m.sVein = s2.rgb;
    m.sNM = mat3(texelFetch1D(matTex, b + 10u).xyz, texelFetch1D(matTex, b + 11u).xyz, texelFetch1D(matTex, b + 12u).xyz);
  }
  return m;
}
bool isAdd(Mat m){ return mod(m.flags, 2.0) > 0.5; }
bool noShadow(Mat m){ return mod(floor(m.flags / 2.0), 2.0) > 0.5; }
bool isThin(Mat m){ return mod(floor(m.flags / 4.0), 2.0) > 0.5; }

vec3 gObjP; uvec4 gFi; vec3 gBc;   // son isabetin üçgeni ve ağırlıkları (nesne uzayı konumu gerektiğinde okunur)
bool trace(vec3 ro, vec3 rd, out float dist, out vec3 n, out vec3 gn, out float matId, out float side){
  uvec4 fi; vec3 fn, bc; float sd, d;
  if (!bvhIntersectFirstHit(bvh, ro, rd, fi, fn, bc, sd, d)) return false;
  dist = d; gn = fn; side = sd; gFi = fi; gBc = bc;
  n = normalize(textureSampleBarycoord(attrTex, bc, fi.xyz).xyz) * sd;
  matId = texelFetch1D(attrTex, fi.x).w;
  if (dot(n, gn) < 0.2) n = normalize(n + gn * (0.2 - dot(n, gn)));   // gölgelendirme normali geometriden çok sapmasın
  return true;
}


// ---- Yordamsal kaplama (raster surfShader'ın eşi; desenler nesne uzayında, kabartı sonlu farkla) ----
float sfH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sfN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfH(i), sfH(i + vec3(1,0,0)), f.x), mix(sfH(i + vec3(0,1,0)), sfH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sfH(i + vec3(0,0,1)), sfH(i + vec3(1,0,1)), f.x), mix(sfH(i + vec3(0,1,1)), sfH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sfF(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * sfN(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
vec3 sfAX(Mat m, vec3 P) { vec3 q = P + m.sOff; return m.sAxis < 0.5 ? q : m.sAxis < 1.5 ? q.yxz : q.zxy; }
vec3 sfH3(vec3 p) { return vec3(sfH(p), sfH(p + vec3(31.7, 4.1, 7.3)), sfH(p + vec3(5.3, 17.9, 23.1))); }
vec3 sfVor(vec3 x) { vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, h = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 g = vec3(a, b, c), r = g + 0.15 + 0.7 * sfH3(i + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; h = sfH(i + g + vec3(0.37, 0.11, 0.73)); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), h); }
// karo: derz (G) ve karo karması (h)
float sfTile(Mat m, vec3 P, out float h){ vec2 g = sfAX(m, P).yz * m.sScale, c = floor(g), f = fract(g);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), w = 0.0028 * m.sScale; h = sfH(vec3(c, 1.3));
  return 1.0 - smoothstep(w * 0.55, w, e); }
float sfWood(vec3 sq);
// parke: derz (G), damar (B), tahta karması (h)
float sfParq(Mat m, vec3 P, out float B, out float h){ vec3 q = sfAX(m, P); float sc = m.sScale;
  float row = floor(q.z * sc), u = q.y + sfH(vec3(row, 4.0, 1.0)) * 1.4, seg = floor(u / 1.4), fu = fract(u / 1.4) * 1.4, fv = fract(q.z * sc) / sc;
  float e = min(min(fu, 1.4 - fu), min(fv, 1.0 / sc - fv)); h = sfH(vec3(row, seg, 2.1));
  float h2 = sfH(vec3(row, seg, 7.7)), h3 = sfH(vec3(seg, row, 3.3));
  // düz biçilmiş tahta: halka merkezi her tahtada farklı derinlik/yanal kaymada → kimi tahtada katedral, kimide düz lif
  float ring = sfWood(vec3(u * (0.35 + 0.5 * h2) + h3 * 9.0, (fv - 0.5 / sc) * (0.6 + h * 1.4) + 0.05 + h2 * 0.25, 0.03 + h3 * 0.35));
  float fib = sfN(vec3(u * 3.0 + h * 50.0, fv * 900.0, h3 * 40.0));
  B = mix(ring, fib, 0.35);
  return 1.0 - smoothstep(0.0006, 0.0013, e); }
// tür: 1 boya, 2 ahşap, 3 deri, 4 kauçuk, 5 metal, 6 demir, 7 krom, 8 beton, 9 mermer, 10 fırçalanmış, 11 kumaş,
//      12 taş duvar, 13 karo, 14 sıva, 15 parke
float sfWood(vec3 sq){ float r = fract(length(sq.yz) * 26.0 + sfF(sq * vec3(1.2, 7.0, 7.0)) * 3.5 + sq.x * 0.6);
  return smoothstep(0.0, 0.12, r) * smoothstep(0.7, 0.3, r); }
float surfHeight(Mat m, vec3 P){
  int T = int(m.sType + 0.5); float sc = m.sScale;
  if (T == 1) return (sfF(P * 4.5 * sc) - 0.5) * 0.0006;
  if (T == 2) return sfWood(sfAX(m, P) * sc) * 0.0005;
  if (T == 3) return (sfN(P * 330.0 * sc) - 0.5) * 0.00022 + (sfF(P * 45.0) - 0.5) * 0.0006;
  if (T == 6) return (sfF(P * 70.0) - 0.5) * 0.0004;
  if (T == 8) { vec3 sq = P * sc; return (sfF(sq * 55.0) - 0.5) * 0.0005 - smoothstep(0.82, 0.9, sfN(sq * 160.0)) * 0.0008; }
  if (T == 10) return (sfN(sfAX(m, P) * sc * vec3(3.0, 1400.0, 1400.0)) - 0.5) * 0.00008;
  if (T == 12) { vec3 q = (P + m.sOff) * sc * vec3(1.0, 1.0, 1.9); vec3 V = sfVor(q); float E = V.y - V.x;
    // taş yüzü: kenarda hızla yükselen, ortada düz (yontulmuş taş), taş başına eğim; içte oyuk ve kum dokusu
    vec3 tl = sfH3(vec3(V.z * 53.0, 2.0, 9.0)) - 0.5;
    return smoothstep(0.0, 0.11, E) * 0.016 + dot(tl, q) * 0.0022 + (sfF(P * 11.0) - 0.5) * 0.005
      - smoothstep(0.62, 0.8, sfF(P * 23.0 + V.z * 7.0)) * 0.002 + (sfN(P * 160.0) - 0.5) * 0.0008; }
  if (T == 13) { float h; float G = sfTile(m, P, h); return -G * 0.0015 + (h - 0.5) * 0.0004; }
  if (T == 14) return (sfN(P * 700.0) - 0.5) * 0.00025 + (sfF(P * 22.0) - 0.5) * 0.0008;
  if (T == 15) { float B, h; float G = sfParq(m, P, B, h); return -G * 0.0008 + B * 0.0002; }
  if (T == 17) return (sfF(P * vec3(9.0, 9.0, 3.0)) - 0.5) * 0.03 + (sfN(P * 60.0) - 0.5) * 0.006;
  if (T == 16) { vec3 V = sfVor(P * sc); vec3 W = sfVor(P * sc * 3.1 + 7.0);
    return ((1.0 - V.x) * (1.0 - V.x) * 0.9 + (1.0 - W.x) * 0.25) / sc * 0.35; }
  return 0.0;
}
void applySurfColor(inout Mat m, vec3 P){
  int T = int(m.sType + 0.5); float sc = m.sScale;
  if (T == 1) {
    float D = m.sDust * smoothstep(m.sTop, m.sTop * 0.2, P.z) * (0.55 + 0.45 * sfF(P * 5.0));
    m.color *= 0.975 + 0.05 * sfF(P * 1.7); m.color = mix(m.color, vec3(0.42, 0.37, 0.31), D * 0.55);
    m.rough += D * 0.45 + (sfF(P * 3.1) - 0.5) * 0.06;
  } else if (T == 2) {
    vec3 sq = sfAX(m, P) * sc; float B = sfWood(sq);
    m.color *= mix(0.72, 1.12, B) * (0.88 + 0.24 * sfF(sq * vec3(0.7, 16.0, 16.0)));
    m.rough += (1.0 - B) * 0.12;
  } else if (T == 3) {
    float G = sfN(P * 330.0 * sc), C = sfF(P * 22.0);
    m.color *= 0.86 + 0.2 * C; m.rough += (G - 0.5) * 0.18 - (C - 0.5) * 0.1;
  } else if (T == 4) {
    float D = sfF(P * 9.0);
    m.color = mix(m.color, vec3(0.24, 0.225, 0.21), clamp(m.sDust * (0.08 + D * 0.3), 0.0, 0.35)); m.rough += (D - 0.5) * 0.1 + m.sDust * 0.08;
  } else if (T == 5 || T == 6) {
    float t = smoothstep(0.42, 0.78, sfF(P * 6.0 * sc));
    vec3 ox = T == 6 ? vec3(0.2, 0.15, 0.12) : m.color * vec3(0.55, 0.5, 0.38);
    m.color = mix(m.color, ox, t * (T == 6 ? 0.16 : 0.3)); m.rough += t * 0.22 + (sfF(P * 28.0) - 0.5) * 0.06;
  } else if (T == 7) {
    m.rough += smoothstep(0.55, 0.82, sfF(P * 3.5)) * 0.07;
  } else if (T == 8) {
    vec3 sq = P * sc; float M = sfF(sq * 3.0), V = smoothstep(0.82, 0.9, sfN(sq * 160.0));
    m.color *= (0.84 + 0.26 * M) * (1.0 - 0.45 * V) * (0.94 + 0.08 * sfF(sq * 40.0));
    m.rough = clamp(max(m.rough, 0.78) + (M - 0.5) * 0.12, 0.3, 1.0);
  } else if (T == 9) {
    vec3 sq = sfAX(m, P) * sc; float t = sfF(sq * 2.2) * 6.0 + sfF(sq * 9.0) * 1.2;
    float V = pow(1.0 - abs(sin(sq.x * 7.0 + sq.y * 3.0 + t)), 9.0);
    m.color = mix(m.color * (0.95 + 0.06 * sfF(sq * 5.0)), m.sVein, V * 0.8); m.rough += V * 0.05;
  } else if (T == 10) {
    float L = sfN(sfAX(m, P) * sc * vec3(3.0, 1400.0, 1400.0));
    m.color *= 0.93 + 0.1 * L; m.rough += (L - 0.5) * 0.16;
  } else if (T == 11) {
    m.color *= 0.9 + 0.1 * sfN(P * 420.0) + 0.06 * (sfF(P * 6.0) - 0.5);  } else if (T == 12) {
    vec3 V = sfVor((P + m.sOff) * sc * vec3(1.0, 1.0, 1.9)); float E = V.y - V.x, Mo = 1.0 - smoothstep(0.022, 0.05, E);
    // taş başına parlaklık ve ton (sıcak pas / soğuk gri / kireçli açık), iki ölçekte benek, oyuklarda koyulaşma,
    // liken lekeleri; derz geride ve gölgede (kenara doğru boşluk kararması)
    float h1 = sfH(vec3(V.z * 91.0, 3.0, 7.0)), h2 = sfH(vec3(V.z * 37.0, 11.0, 5.0)), h3 = sfH(vec3(V.z * 13.0, 5.0, 2.0));
    vec3 tint = h2 < 0.38 ? vec3(1.13, 0.97, 0.78) : h2 < 0.72 ? vec3(0.88, 0.9, 0.94) : vec3(1.06, 1.04, 0.98);
    float pit = smoothstep(0.62, 0.8, sfF(P * 23.0 + V.z * 7.0));
    vec3 St = m.color * (0.62 + 0.62 * V.z) * mix(vec3(1.0), tint, 0.45 + 0.55 * h1)
      * (0.78 + 0.44 * sfF(P * 7.0 + h3 * 9.0)) * (0.86 + 0.28 * sfF(P * 38.0)) * (0.93 + 0.14 * sfN(P * 170.0))
      * (1.0 - 0.32 * pit) * mix(0.62, 1.0, smoothstep(0.03, 0.14, E));
    float lich = smoothstep(0.66, 0.78, sfF(P * 4.0 + vec3(3.1, 7.7, 1.3))) * smoothstep(0.4, 0.7, sfF(P * 31.0));
    St = mix(St, St * vec3(0.78, 0.84, 0.62) + vec3(0.04, 0.045, 0.02), lich * 0.6);
    m.color = mix(St, m.sVein * (0.5 + 0.25 * sfF(P * 60.0)) * mix(0.55, 1.0, smoothstep(0.0, 0.03, E)), Mo);
    m.rough = mix(max(m.rough, 0.72) + (V.z - 0.5) * 0.12 + pit * 0.1, 0.97, Mo);
  } else if (T == 13) {
    float h; float G = sfTile(m, P, h);
    m.color = mix(m.color * (0.93 + 0.12 * h) * (0.97 + 0.06 * sfF(P * 7.0)), m.sVein, G);
    m.rough = mix(m.rough + (h - 0.5) * 0.08, 0.95, G);
  } else if (T == 14) {
    float D = m.sDust * smoothstep(m.sTop, m.sTop * 0.2, (P + m.sOff).z) * (0.5 + 0.5 * sfF(P * vec3(9.0, 9.0, 1.5)));
    vec3 Q = P + m.sOff; m.color *= (0.955 + 0.07 * sfF(Q * 0.9)) * (0.985 + 0.03 * sfF(Q * 14.0));
    m.color = mix(m.color, vec3(0.45, 0.41, 0.36), D * 0.5); m.rough = max(m.rough, 0.8) + D * 0.1;
  } else if (T == 15) {
    float B, h; float G = sfParq(m, P, B, h);
    float h2 = sfH(vec3(h * 17.0, 3.0, 9.0));
    m.color *= mix(0.82, 1.1, B) * (0.82 + 0.3 * h) * mix(vec3(1.0), vec3(1.06, 0.98, 0.9), h2) * (1.0 - G * 0.6);
    m.rough += (1.0 - B) * 0.08 + G * 0.3 + (h2 - 0.5) * 0.08 + (sfF(P * 2.3) - 0.5) * 0.1;
  } else if (T == 17) {
    // Ege çayırı (uzak plan): büyük ölçekte saman / koyu yeşil maki örtüsü / kızıl toprak lekeleri, ince çizgili ot dokusu
    vec3 Q = P * sc; float a = sfF(Q * 0.9 + vec3(4.0, 1.0, 0.0)), b = sfF(Q * 2.7 + vec3(9.0, 3.0, 0.0)), c = sfF(Q * 7.0);
    float scrub = smoothstep(0.47, 0.56, a * 0.6 + b * 0.4), soil = smoothstep(0.54, 0.62, sfF(Q * 1.6 + vec3(2.0, 8.0, 0.0))) * (1.0 - scrub);
    vec3 straw = m.color * (0.62 + 0.8 * c) * mix(vec3(1.0), vec3(1.08, 1.0, 0.86), b);
    vec3 col = mix(straw, m.sVein * (0.7 + 0.5 * c), scrub * 0.9);
    col = mix(col, vec3(0.42, 0.3, 0.22) * (0.8 + 0.4 * c), soil * 0.7);
    m.color = col * (0.9 + 0.2 * sfN(P * 45.0));
    m.rough = 1.0;
  } else if (T == 16) {
    // yaprak kütlesi: Voronoi hücresi = yaprak kümesi. Hücre arası boşluk koyu (iç gölge), küme başına ton,
    // bir kısmı yaprak altı (vein rengi: zeytinde gümüşi)
    vec3 V = sfVor(P * sc), W = sfVor(P * sc * 3.1 + 7.0); float E = V.y - V.x;
    float gap = 1.0 - smoothstep(0.0, 0.22, E) * smoothstep(1.05, 0.55, V.x);
    float hh = sfH(vec3(V.z * 71.0, 1.0, 4.0));
    m.color *= (0.7 + 0.6 * V.z) * (0.8 + 0.35 * (1.0 - W.x)) * mix(1.0, 0.28, gap);
    m.color = mix(m.color, m.sVein * (0.7 + 0.5 * (1.0 - W.x)) * mix(1.0, 0.3, gap), step(0.72, hh) * 0.75);
    m.rough = clamp(m.rough + gap * 0.2, 0.3, 1.0);
  }
  m.rough = clamp(m.rough, 0.02, 1.0);
}
vec3 objPos(){ return textureSampleBarycoord(posTex, gBc, gFi.xyz).xyz; }
// Kabartı: yükseklik alanının nesne uzayı eğimi → dünya (normal matrisi kovektörü doğru taşır) → yüzeye teğet kısım
vec3 applySurfBump(Mat m, vec3 P, vec3 n){
  int T = int(m.sType + 0.5);
  if (!(T == 1 || T == 2 || T == 3 || T == 6 || T == 8 || T == 10 || T >= 12)) return n;
  float e = T == 10 ? 0.00005 : T == 3 ? 0.0002 : T == 12 ? 0.001 : T == 14 ? 0.0003 : T == 16 ? 0.004 : T == 17 ? 0.01 : 0.0004;
  float h0 = surfHeight(m, P);
  vec3 g = vec3(surfHeight(m, P + vec3(e, 0, 0)) - h0, surfHeight(m, P + vec3(0, e, 0)) - h0, surfHeight(m, P + vec3(0, 0, e)) - h0) / e;
  g = m.sNM * g; g -= n * dot(g, n);
  return normalize(n - g);
}

vec3 envRadiance(vec3 d){
  if (useEnvMap) {
    vec3 t = envRot * d;
    float v = asin(clamp(t.y, -1.0, 1.0)) / PI;
    vec2 uv = vec2(atan(t.z, t.x) * (0.5 / PI) + 0.5, envFlip ? 0.5 - v : 0.5 + v);   // flipY'siz veri dokusunda (yordamsal gök) satır 0 = başucu
    return texture(envMap, uv).rgb * envIntensity;
  }
  float k = 0.5 * dot(d, hemiUp) + 0.5;
  return mix(hemiGround, hemiSky, k) + ambient;
}
vec3 background(vec3 d){
  if (bgFromEnv && useEnvMap) return envRadiance(d) / max(envIntensity, 1e-4) * bgIntensity;
  return bgColor;
}

// Gölge ışını: saydam/toplamalı/gölge vermeyen yüzeylerden geçer; geçirgenlik döner
vec3 shadowT(vec3 ro, vec3 rd, float maxD){
  vec3 T = vec3(1.0);
  for (int i = 0; i < 6; i++) {
    float d, id, sd; vec3 n, gn;
    if (!trace(ro, rd, d, n, gn, id, sd) || d >= maxD) return T;
    Mat m = getMat(id);
    if (!(isAdd(m) || noShadow(m))) {
      if (m.transmission > 0.0) T *= mix(vec3(1.0), m.color, 0.5) * m.transmission * (1.0 - m.metal);
      else if (m.opacity < 1.0) T *= 1.0 - m.opacity;
      else return vec3(0.0);
    }
    if (max(T.r, max(T.g, T.b)) < 0.01) return vec3(0.0);
    float adv = d + 1e-3; ro += rd * adv; maxD -= adv;
  }
  return T;
}

// Işık dokusu: t0 = (tür, konum/yön), t1 = (renk·şiddet, yarıçap/açısal yarıçap), t2 = (spot yönü, cos dış), t3 = (cos iç, mesafe, azalma, gölge)
float gLightPdf;   // son örneklenen alan ışığının katı açı olasılığı (MIS için; nokta/spot/güneşte 0)
void sampleLight(int i, vec3 p, out vec3 L, out float dist, out vec3 rad, out bool shadow){
  gLightPdf = 0.0;
  uint b = uint(i) * ${LIGHT_TEXELS}u;
  vec4 t0 = texelFetch1D(lightTex, b), t1 = texelFetch1D(lightTex, b + 1u), t2 = texelFetch1D(lightTex, b + 2u), t3 = texelFetch1D(lightTex, b + 3u);
  shadow = t3.w > 0.5;
  if (t0.x > 2.5) {               // dikdörtgen alan ışığı: tek yüzlü Lambert yayıcı, alanı düzgün örneklenir
    vec3 U = texelFetch1D(lightTex, b + 4u).xyz, Vv = texelFetch1D(lightTex, b + 5u).xyz;
    vec2 u = rand2(); vec3 lp = t0.yzw + U * (2.0 * u.x - 1.0) + Vv * (2.0 * u.y - 1.0);
    vec3 v = lp - p; dist = length(v); L = v / max(dist, 1e-5);
    float cl = dot(-L, t2.xyz); float A = 4.0 * length(U) * length(Vv);
    rad = cl > 0.0 ? t1.rgb * cl * A / max(dist * dist, 1e-4) : vec3(0.0);
    gLightPdf = cl > 0.0 ? dist * dist / (cl * A) : 0.0;
    return;
  }
  if (t0.x < 0.5) {               // güneş: küçük açısal yarıçaplı koni (yumuşak gölge)
    vec3 dir = normalize(t0.yzw);
    vec3 tt = normalize(abs(dir.z) < 0.9 ? cross(dir, vec3(0, 0, 1)) : cross(dir, vec3(1, 0, 0))), bb = cross(dir, tt);
    vec2 u = rand2(); float r = sqrt(u.x) * t1.w, ph = 2.0 * PI * u.y;
    L = normalize(dir + (tt * cos(ph) + bb * sin(ph)) * r);
    dist = 1e20; rad = t1.rgb; return;
  }
  vec2 u = rand2(); float z = 1.0 - 2.0 * u.x, rr = sqrt(max(0.0, 1.0 - z * z)), ph = 2.0 * PI * u.y;
  vec3 lp = t0.yzw + vec3(rr * cos(ph), rr * sin(ph), z) * t1.w * sqrt(rand());
  vec3 v = lp - p; dist = length(v); L = v / max(dist, 1e-5);
  float fall = 1.0 / max(pow(dist, t3.z), 0.01);
  if (t3.y > 0.0) { float q = clamp(1.0 - pow(dist / t3.y, 4.0), 0.0, 1.0); fall *= q * q; }
  if (t0.x > 1.5) fall *= smoothstep(t2.w, t3.x, dot(-L, normalize(t2.xyz)));   // spot konisi
  rad = t1.rgb * fall;
}

// BSDF örneklemesiyle bulunan alan ışıkları (MIS'in ikinci yarısı): ışın, sahne isabetinden önce bir alan ışığını keserse
// ışıması güç sezgisel ağırlığıyla eklenir. Parlak (düşük pürüzlü) yüzeylerde pencere yansıması böylece gürültüsüz çıkar.
vec3 hitAreaLights(vec3 ro, vec3 rd, float tmax, float pdfB){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= lightCount) break;
    uint b = uint(i) * ${LIGHT_TEXELS}u; vec4 t0 = texelFetch1D(lightTex, b);
    if (t0.x < 2.5) continue;
    vec3 n = texelFetch1D(lightTex, b + 2u).xyz; float dn = dot(rd, n);
    if (dn >= 0.0) continue;
    float t = dot(t0.yzw - ro, n) / dn; if (t <= 1e-4 || t >= tmax) continue;
    vec3 U = texelFetch1D(lightTex, b + 4u).xyz, Vv = texelFetch1D(lightTex, b + 5u).xyz, q = ro + rd * t - t0.yzw;
    if (abs(dot(q, U)) > dot(U, U) || abs(dot(q, Vv)) > dot(Vv, Vv)) continue;
    float A = 4.0 * length(U) * length(Vv), pl = t * t / (-dn * A) / float(lightCount);
    sum += texelFetch1D(lightTex, b + 1u).rgb * pdfB * pdfB / (pdfB * pdfB + pl * pl);
  }
  return sum;
}

// ---- BSDF ----
float D_GGX(float NoH, float a){ float a2 = a * a, d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float G1(float NoX, float a){ float a2 = a * a; return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX)); }
vec3 F_Schlick(vec3 f0, float c){ return f0 + (1.0 - f0) * pow(1.0 - c, 5.0); }
float F_Diel(float cosi, float eta){
  float s2 = eta * eta * (1.0 - cosi * cosi); if (s2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s2), rs = (eta * cosi - ct) / (eta * cosi + ct), rp = (cosi - eta * ct) / (cosi + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}
vec3 vndf(vec3 Ve, float a, vec2 u){
  vec3 Vh = normalize(vec3(a * Ve.x, a * Ve.y, Ve.z));
  float l2 = Vh.x * Vh.x + Vh.y * Vh.y;
  vec3 T1 = l2 > 0.0 ? vec3(-Vh.y, Vh.x, 0.0) * inversesqrt(l2) : vec3(1.0, 0.0, 0.0), T2 = cross(Vh, T1);
  float r = sqrt(u.x), ph = 2.0 * PI * u.y, t1 = r * cos(ph), t2 = r * sin(ph), s = 0.5 * (1.0 + Vh.z);
  t2 = (1.0 - s) * sqrt(max(0.0, 1.0 - t1 * t1)) + s * t2;
  vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * Vh;
  return normalize(vec3(a * Nh.x, a * Nh.y, max(1e-6, Nh.z)));
}
mat3 basis(vec3 n){
  vec3 t = normalize(abs(n.z) < 0.999 ? cross(n, vec3(0, 0, 1)) : cross(n, vec3(1, 0, 0)));
  return mat3(t, cross(n, t), n);
}
float sheenD(float NoH, float r){ float a = max(r * r, 0.07), inv = 1.0 / a, s2 = 1.0 - NoH * NoH; return (2.0 + inv) * pow(s2, inv * 0.5) / (2.0 * PI); }

struct Lobes { float pd, ps, pc; };
Lobes lobes(Mat m, float NoV){
  vec3 f0 = mix(vec3(0.04), m.color, m.metal);
  float s = lum(F_Schlick(f0, NoV)) * mix(m.spec, 1.0, m.metal), d = (1.0 - m.metal) * max(lum(m.color), 0.05), c = m.clearcoat * 0.25;
  s = max(s, 0.05); float t = s + d + c; Lobes l; l.pd = d / t; l.ps = s / t; l.pc = c / t; return l;
}
// f·cosθ ve karma olasılık yoğunluğu
void evalBSDF(Mat m, vec3 n, vec3 V, vec3 L, out vec3 f, out float pdf){
  f = vec3(0.0); pdf = 0.0;
  float NoL = dot(n, L), NoV = max(dot(n, V), 1e-4); if (NoL <= 0.0) return;
  vec3 H = normalize(V + L); float NoH = max(dot(n, H), 0.0), VoH = max(dot(V, H), 0.0);
  float a = max(m.rough * m.rough, 0.002), ac = max(m.ccRough * m.ccRough, 0.002);
  vec3 f0 = mix(vec3(0.04), m.color, m.metal), F = F_Schlick(f0, VoH) * mix(m.spec, 1.0, m.metal);   // yansıma şiddeti (specular)
  float D = D_GGX(NoH, a), G1v = G1(NoV, a);
  vec3 spec = F * D * G1v * G1(NoL, a) / (4.0 * NoV);           // ·NoL içerilmiş
  vec3 diff = (1.0 - m.metal) * (1.0 - F) * m.color / PI * NoL;
  float Fc = 0.04 + 0.96 * pow(1.0 - VoH, 5.0);
  float Dc = D_GGX(NoH, ac);
  vec3 cc = vec3(m.clearcoat * Fc * Dc * G1(NoV, ac) * G1(NoL, ac) / (4.0 * NoV));
  vec3 sh = m.sheen * m.sheenColor * sheenD(NoH, m.sheenRough) / (4.0 * (NoL + NoV - NoL * NoV)) * NoL;
  f = (diff + spec + sh) * (1.0 - m.clearcoat * Fc) + cc;
  Lobes l = lobes(m, NoV);
  pdf = l.pd * NoL / PI + l.ps * G1v * D / (4.0 * NoV) + l.pc * G1(NoV, ac) * Dc / (4.0 * NoV);
}
vec3 sampleBSDF(Mat m, vec3 n, vec3 V){
  float NoV = max(dot(n, V), 1e-4); Lobes l = lobes(m, NoV); float u = rand();
  mat3 B = basis(n);
  if (u < l.pd) { vec2 r = rand2(); float s = sqrt(r.x), ph = 2.0 * PI * r.y; return B * vec3(s * cos(ph), s * sin(ph), sqrt(max(0.0, 1.0 - r.x))); }
  float a = u < l.pd + l.ps ? max(m.rough * m.rough, 0.002) : max(m.ccRough * m.ccRough, 0.002);
  vec3 Vl = transpose(B) * V; vec3 H = B * vndf(Vl, a, rand2());
  return reflect(-V, H);
}

// albedo örneklerinin yürüyen ortalaması (alan derinliği ve kenar yumuşatma süzgeçte de doğru olsun)
vec4 albAcc(vec3 a){ return vec4(mix(texture(prevTex, vUv).rgb, a, 1.0 / (sampleIndex + 1.0)), 1.0); }
void main(){
  rng = pcg(uint(gl_FragCoord.x) + uint(gl_FragCoord.y) * 8191u) ^ pcg(uint(seed));
  // Kamera ışını (ince mercek)
  vec2 jit = mode == 1 ? vec2(0.5) : rand2();   // albedo (2) da titreşimli: ince derz/çizgi testere dişi olmasın
  vec2 ndc = ((gl_FragCoord.xy - 0.5 + jit) / resolution) * 2.0 - 1.0;
  vec3 ro, rd;
  if (ortho) {
    vec4 p0 = invProj * vec4(ndc, -1.0, 1.0); p0 /= p0.w;
    ro = (cameraWorld * vec4(p0.xyz, 1.0)).xyz; rd = normalize(mat3(cameraWorld) * vec3(0, 0, -1));
  } else {
    vec4 p = invProj * vec4(ndc, -1.0, 1.0); vec3 dir = normalize(p.xyz / p.w);
    vec3 lens = vec3(0.0);
    if (lensRadius > 0.0 && mode != 1) {
      vec2 r = rand2(); float s = sqrt(r.x) * lensRadius, ph = 2.0 * PI * r.y; lens = vec3(s * cos(ph), s * sin(ph), 0.0);
      vec3 fp = dir * (focusDist / max(-dir.z, 1e-4)); dir = normalize(fp - lens);
    }
    ro = (cameraWorld * vec4(lens, 1.0)).xyz; rd = normalize(mat3(cameraWorld) * dir);
  }

  // G-arabelleği: 1 = normal + derinlik, 2 = albedo (gürültü süzgeci için)
  if (mode > 0) {
    float d, id, sd; vec3 n, gn;
    for (int i = 0; i < 6; i++) {
      if (!trace(ro, rd, d, n, gn, id, sd)) { gl_FragColor = mode == 1 ? vec4(-rd, 1e6) : albAcc(vec3(1.0)); return; }
      Mat m = getMat(id);
      if (isAdd(m) || m.opacity < 0.5) { ro += rd * (d + 1e-3); continue; }
      // pürüzsüz cam/su: G-arabelleği camın ardındakini göstersin, yoksa süzgeç cam düzlemini tek yüzey sanıp
      // ardındaki her şeyi buzlu cam gibi bulandırır. Işın Snell ile kırılır: düz camda iki kırılma birbirini
      // götürür, eğri kalın camda (küre) görüntü renk arabelleğiyle aynı ters dönmüş görüntü olur.
      if (i < 5 && m.transmission > 0.5 && m.rough < 0.05 && m.metal < 0.5) {
        vec3 hp = ro + rd * d;
        if (isThin(m)) { ro = hp + rd * 1e-3; continue; }
        bool into = sd > 0.0;                       // izleyiciyle aynı: sd > 0 ise cama giriyor
        vec3 nn = dot(n, rd) < 0.0 ? n : -n;
        vec3 t = refract(rd, nn, into ? 1.0 / max(m.ior, 1.0) : max(m.ior, 1.0));
        if (dot(t, t) > 0.0) { rd = normalize(t); ro = hp + rd * 1e-3; continue; }
      }
      if (m.sType > 0.5 && mode == 2) applySurfColor(m, objPos());   // gürültü süzgeci dokuyu albedo olarak korusun
      float camZ = dot(ro + rd * d - cameraWorld[3].xyz, -normalize(cameraWorld[2].xyz));
      if (mode == 1) gl_FragColor = vec4(n, camZ);
      else gl_FragColor = albAcc(lum(m.emissive) > 0.5 ? vec3(1.0) : clamp(mix(m.color, vec3(0.5), m.transmission * 0.8), 0.04, 1.0));
      return;
    }
    gl_FragColor = mode == 1 ? vec4(-rd, 1e6) : albAcc(vec3(1.0)); return;
  }

  vec3 Lo = vec3(0.0), T = vec3(1.0);
  float primaryDist = -1.0, prevPdf = 0.0;   // prevPdf > 0: ışın BSDF örneklemesinden geldi (alan ışığı MIS)
  int bounce = 0, nB = 0;   // nB: yüzeyde saçılma sayısı (cam kırılması sayılmaz). Kırpma Cycles gibi yalnız dolaylıda:
                            // camın ardındaki gök ve ilk yüzeyin gördüğü gök/alan ışığı (doğrudan ışık) kırpılmaz
  for (int it = 0; it < 24; it++) {
    if (bounce > maxBounces) break;
    float d, id, sd; vec3 n, gn;
    bool hit = trace(ro, rd, d, n, gn, id, sd);
    if (prevPdf > 0.0) {
      vec3 c = T * hitAreaLights(ro, rd, hit ? d : 1e20, prevPdf);
      if (nB > 1) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; }
      Lo += c;
    }
    if (!hit) {
      vec3 e = bounce == 0 ? background(rd) : envRadiance(rd);
      vec3 c = T * e; if (nB > 1) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; }
      Lo += c; break;
    }
    if (primaryDist < 0.0) primaryDist = d;
    Mat m = getMat(id);
    if (m.sType > 0.5) { vec3 P = objPos(); applySurfColor(m, P); n = applySurfBump(m, P, n); if (dot(n, gn) < 0.05) n = normalize(n + gn * (0.05 - dot(n, gn))); }
    vec3 p = ro + rd * d;
    vec3 V = -rd;
    // Toplamalı (parıltı/huzme): yalnız ışık ekler, ışın sapmadan geçer
    if (isAdd(m)) { Lo += T * (m.emissive + m.color * 0.0) * m.opacity; ro = p + rd * 1e-3; continue; }
    // İnce cam (thin): iki yüzlü ince kabuk (ampul). Işın sapmadan geçer ve renk alır, ya da Fresnel olasılığıyla yansır.
    // Opaklıkla yazı-tura atılsaydı kabuk %13 olasılıkla opak parlak yüzey olur, içteki yakın nokta ışığı keskin parıltı noktaları yapardı.
    if (isThin(m)) {
      Lo += T * m.emissive * m.opacity;
      vec3 nn = dot(n, V) < 0.0 ? -n : n;
      float R = F_Diel(clamp(dot(V, nn), 0.0, 1.0), 1.0 / max(m.ior, 1.01)); R = 2.0 * R / (1.0 + R);   // iki arayüz
      if (rand() < R) {
        float a = max(m.rough * m.rough, 0.002); mat3 B = basis(nn);
        vec3 H = B * vndf(transpose(B) * V, a, rand2()); rd = reflect(rd, H);
        if (dot(rd, nn) <= 0.0) rd = reflect(-V, nn);
        ro = p + nn * 1e-3;
      } else { T *= mix(vec3(1.0), m.color, m.opacity); ro = p + rd * 1e-3; }
      prevPdf = 0.0; bounce++; continue;
    }
    // Opaklık: olasılıksal geçiş
    if (m.opacity < 1.0 && rand() > m.opacity) { ro = p + rd * 1e-3; continue; }
    // Işıma
    if (lum(m.emissive) > 0.0) { vec3 c = T * m.emissive; if (nB > 0) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; } Lo += c; }
    // Dielektrik geçirgenlik (cam, su, göz korneası)
    float pT = m.transmission * (1.0 - m.metal);
    if (pT > 0.0 && rand() < pT) {
      bool entering = sd > 0.0; float eta = entering ? 1.0 / m.ior : m.ior;
      float a = max(m.rough * m.rough, 0.002);
      mat3 B = basis(n); vec3 H = B * vndf(transpose(B) * V, a, rand2());
      float cosi = clamp(dot(V, H), 0.0, 1.0), Fr = F_Diel(cosi, eta);
      prevPdf = 0.0;
      if (rand() < Fr) { rd = reflect(rd, H); ro = p + gn * 1e-3; }
      else {
        vec3 t = refract(rd, H, eta);
        if (dot(t, t) < 1e-6) { rd = reflect(rd, H); ro = p + gn * 1e-3; }
        else { rd = normalize(t); ro = p - gn * 1e-3; if (entering) T *= m.color; }
      }
      bounce++; continue;
    }
    // Doğrudan ışık (NEE): bir ışık rastgele seçilir
    if (lightCount > 0) {
      int li = min(int(rand() * float(lightCount)), lightCount - 1);
      vec3 L, rad; float ld; bool sh;
      sampleLight(li, p, L, ld, rad, sh);
      vec3 f; float pdf; evalBSDF(m, n, V, L, f, pdf);
      if (max(f.r, max(f.g, f.b)) > 0.0 && dot(L, gn) > 0.0) {
        vec3 vis = sh ? shadowT(p + gn * 1e-3, L, ld - 2e-3) : vec3(1.0);
        vec3 c = T * f * rad * vis * float(lightCount);
        if (gLightPdf > 0.0) { float pl = gLightPdf / float(lightCount); c *= pl * pl / (pl * pl + pdf * pdf); }   // MIS (güç sezgisi)
        if (nB > 0) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; }
        Lo += c;
      }
    }
    // Yüzey altı saçılma yaklaşımı: yayınık geçirgenlik — ışık yüzeyin içinden ilerler ve renk alır
    if (m.sss > 0.0 && rand() < m.sss * 0.5 * (1.0 - m.metal)) {
      vec2 r = rand2(); float s = sqrt(r.x), ph = 2.0 * PI * r.y;
      rd = basis(-gn) * vec3(s * cos(ph), s * sin(ph), sqrt(max(0.0, 1.0 - r.x)));
      ro = p - gn * 2e-3; T *= m.color * m.sssColor; prevPdf = 0.0; bounce++; nB++; continue;
    }
    // Sonraki yön
    vec3 L = sampleBSDF(m, n, V);
    vec3 f; float pdf; evalBSDF(m, n, V, L, f, pdf);
    if (pdf <= 1e-6 || dot(L, gn) <= 0.0) break;
    T *= f / pdf; prevPdf = pdf;
    bounce++; nB++;
    if (bounce > 2) { float q = clamp(max(T.r, max(T.g, T.b)), 0.05, 0.95); if (rand() > q) break; T /= q; }
    ro = p + gn * 1e-3; rd = L;
  }
  // Üstel sis (yalnız birincil ışın boyunca, rasterleştirmeyle aynı formül)
  if (fogDensity > 0.0 && primaryDist > 0.0) { float fd = fogDensity * primaryDist; Lo = mix(fogColor, Lo, exp(-fd * fd)); }
  if (any(isnan(Lo)) || any(isinf(Lo))) Lo = vec3(0.0);
  vec3 prev = texture(prevTex, vUv).rgb;
  gl_FragColor = vec4(mix(prev, Lo, 1.0 / (sampleIndex + 1.0)), 1.0);
}
`;

// Kenar korumalı À-Trous dalgacık süzgeci (Dammertz 2010; SVGF'deki uzamsal geçiş)
const ATROUS_FS = /* glsl */`
uniform sampler2D tColor, tND, tAlb; uniform vec2 res; uniform float stepW, sigmaL, demod; uniform int first, last;
varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main(){
  vec4 nd0 = texture2D(tND, vUv); vec3 a0 = max(texture2D(tAlb, vUv).rgb, vec3(0.04));
  vec3 c0 = texture2D(tColor, vUv).rgb; if (demod > 0.5 && first == 1) c0 /= a0;
  float l0 = lum(c0);
  if (nd0.w > 1e5) { vec3 o = c0; if (last == 1 && demod > 0.5) o *= a0; gl_FragColor = vec4(o, 1.0); return; }
  float h[5]; h[0] = 1.0/16.0; h[1] = 1.0/4.0; h[2] = 3.0/8.0; h[3] = 1.0/4.0; h[4] = 1.0/16.0;
  vec3 sum = vec3(0.0); float wsum = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * stepW / res;
    vec4 nd = texture2D(tND, uv);
    vec3 c = texture2D(tColor, uv).rgb; if (demod > 0.5 && first == 1) c /= max(texture2D(tAlb, uv).rgb, vec3(0.04));
    float wn = pow(max(0.0, dot(nd0.xyz, nd.xyz)), 64.0);
    float wz = exp(-abs(nd.w - nd0.w) / (0.015 * nd0.w * stepW + 1e-3));
    float wl = exp(-abs(lum(c) - l0) / (sigmaL * (sqrt(l0) + 0.1) + 1e-4));
    float w = h[x + 2] * h[y + 2] * wn * wz * wl;
    sum += c * w; wsum += w;
  }
  vec3 o = sum / max(wsum, 1e-6);
  if (last == 1 && demod > 0.5) o *= a0;
  gl_FragColor = vec4(o, 1.0);
}`;

const COPY_FS = `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }`;

function floatRT(w, h, type) {
  return new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace });
}
function dataTex(arr, texels) {
  const h = Math.max(1, Math.ceil(texels / TEX_W));
  const data = new Float32Array(TEX_W * h * 4); data.set(arr);
  const t = new THREE.DataTexture(data, TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}

const ALB_N = 32;   // albedo ortalaması için örnek sayısı
export class PathTracer {
  constructor(renderer) {
    this.r = renderer;
    const gl = renderer.getContext();
    this.rtType = gl.getExtension('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
    this.bvh = new MeshBVHUniformStruct();
    this.attr = new FloatVertexAttributeTexture(); this.posAttr = new FloatVertexAttributeTexture();
    this.matTex = dataTex([], 1); this.lightTex = dataTex([], 1);
    this.blackEnv = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); this.blackEnv.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: PT_FS, depthTest: false, depthWrite: false,
      uniforms: {
        bvh: { value: this.bvh }, attrTex: { value: this.attr }, posTex: { value: this.posAttr }, matTex: { value: this.matTex }, lightTex: { value: this.lightTex }, lightCount: { value: 0 },
        envMap: { value: this.blackEnv }, useEnvMap: { value: false }, envRot: { value: new THREE.Matrix3() }, envFlip: { value: false }, envIntensity: { value: 1 }, bgIntensity: { value: 1 },
        hemiSky: { value: new THREE.Color() }, hemiGround: { value: new THREE.Color() }, hemiUp: { value: new THREE.Vector3(0, 0, 1) }, ambient: { value: new THREE.Color() },
        bgColor: { value: new THREE.Color() }, bgFromEnv: { value: false },
        fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 },
        cameraWorld: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() }, ortho: { value: false }, lensRadius: { value: 0 }, focusDist: { value: 10 },
        prevTex: { value: null }, sampleIndex: { value: 0 }, seed: { value: 0 }, resolution: { value: new THREE.Vector2() },
        maxBounces: { value: 5 }, mode: { value: 0 }, clampIndirect: { value: 8 },
      },
    });
    this.atrous = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: ATROUS_FS, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tND: { value: null }, tAlb: { value: null }, res: { value: new THREE.Vector2() }, stepW: { value: 1 }, sigmaL: { value: 1 }, demod: { value: 1 }, first: { value: 1 }, last: { value: 0 } },
    });
    this.copy = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: COPY_FS, depthTest: false, depthWrite: false, uniforms: { t: { value: null } } });
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.samples = 0; this.geoSig = ''; this.camSig = ''; this.size = [0, 0];
    this.strips = 1; // görünümde >1 (passStrips)
    this.linearOut = !!gl.getExtension('OES_texture_float_linear') || this.rtType !== THREE.FloatType;
    this.stats = { tris: 0, build: 0 };
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quadScene, this.quadCam); }
  /** Işın izleme geçişini yatay şeritlere bölerek çiz: her şeritten sonra gl.flush. Görünümde tek bir uzun GPU işi
   *  Windows TDR / tarayıcı GPU gözetimcisini tetikleyip bağlamı düşürüyordu (ekran bembeyaz). */
  passStrips(mat, target) {
    const n = Math.max(1, this.strips | 0);
    if (n === 1 || !target) { this.pass(mat, target); return; }
    const [w, h] = this.size, gl = this.r.getContext(), hs = Math.ceil(h / n);
    for (let i = 0; i < n; i++) {
      const y = i * hs; if (y >= h) break;
      target.scissor.set(0, y, w, Math.min(hs, h - y)); target.scissorTest = true;
      target.viewport.set(0, 0, w, h);
      this.pass(mat, target);
      gl.flush();
    }
    target.scissorTest = false;
  }

  setSize(w, h) {
    if (this.size[0] === w && this.size[1] === h) return;
    this.size = [w, h];
    for (const t of [this.a, this.b, this.nd, this.alb, this.alb2, this.d1, this.d2]) t?.dispose();
    const T = this.rtType;
    this.a = floatRT(w, h, T); this.b = floatRT(w, h, T); this.nd = floatRT(w, h, T); this.alb = floatRT(w, h, T); this.alb2 = floatRT(w, h, T);
    this.d1 = floatRT(w, h, T); this.d2 = floatRT(w, h, T);
    // gürültü giderici çıktısı görünümde büyütülerek çizilir: mümkünse doğrusal süzgeç
    if (this.linearOut) for (const t of [this.d1, this.d2]) { t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; }
    this.reset();
  }
  reset() { this.samples = 0; this.gbufValid = false; }

  /** Sahneyi topla. filter(mesh) hangi mesh'lerin dahil olacağını söyler. Geometri değiştiyse BVH yeniden kurulur. */
  update(scene, filter = () => true) {
    scene.updateMatrixWorld(true);
    const meshes = [], lights = [];
    let hemi = null, ambient = null;
    const visibleChain = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    scene.traverse(o => {
      if (o.isMesh && o.layers.isEnabled(0) && o.material && !Array.isArray(o.material) && o.material.visible !== false && filter(o) && visibleChain(o)) meshes.push(o);
      else if (o.isLight && visibleChain(o) && o.layers.isEnabled(0)) {
        if (o.isHemisphereLight) hemi = o; else if (o.isAmbientLight) ambient = o; else if (o.isDirectionalLight || o.isPointLight || o.isSpotLight) lights.push(o);
      }
    });
    // Geometri imzası: dönüşüm + geometri kimliği
    let sig = '';
    for (const m of meshes) { const e = m.matrixWorld.elements; sig += m.geometry.uuid + (m.geometry.attributes.position?.version | 0) + ':' + e[0].toFixed(5) + e[1].toFixed(5) + e[5].toFixed(5) + e[10].toFixed(5) + e[12].toFixed(5) + e[13].toFixed(5) + e[14].toFixed(5) + e[2].toFixed(5) + e[6].toFixed(5) + ';'; }
    // Malzemeler
    const mats = [], matIndex = new Map();
    const SURF_T = { paint: 1, wood: 2, leather: 3, rubber: 4, metal: 5, iron: 6, chrome: 7, concrete: 8, marble: 9, brushed: 10, fabric: 11, stone: 12, tile: 13, plaster: 14, parquet: 15, foliage: 16, meadow: 17 };
    const nmS = new THREE.Matrix3();
    const matOf = m => {
      const M = m.material, sf = M.userData.surf && SURF_T[M.userData.surf.type] ? M.userData.surf : null;
      // kaplamalı malzeme nesneye özgü (desen nesne uzayında, eğim nesnenin normal matrisiyle dünyaya taşınır)
      const key = M.uuid + (m.castShadow ? 's' : 'n') + (sf ? m.uuid : '');
      if (matIndex.has(key)) return matIndex.get(key);
      const i = mats.length; matIndex.set(key, i);
      const flags = (M.blending === THREE.AdditiveBlending ? 1 : 0) + (m.castShadow ? 0 : 2) + (M.userData.thin ? 4 : 0);
      const em = M.emissive ? M.emissive.clone().multiplyScalar(M.emissiveIntensity ?? 1) : new THREE.Color(0, 0, 0);
      const sc = M.sheenColor || new THREE.Color(1, 1, 1);
      mats.push([M.color.r, M.color.g, M.color.b, M.transparent || M.blending === THREE.AdditiveBlending ? M.opacity : 1,
        em.r, em.g, em.b, Math.max(0.02, M.roughness ?? 0.5),
        M.metalness ?? 0, flags, M.ior ?? 1.5, M.transmission ?? 0,
        M.clearcoat ?? 0, Math.max(0.02, M.clearcoatRoughness ?? 0.05), M.sheen ?? 0, M.sheenRoughness ?? 0.5,
        sc.r, sc.g, sc.b, M.thickness ?? 0,
        ...new THREE.Color(M.userData.sssColor || '#ff6a4a').toArray(), M.userData.sss || 0,
        M.specularIntensity ?? 1, 0, 0, 0]);
      if (sf) {
        nmS.getNormalMatrix(m.matrixWorld); const e = nmS.elements, vein = new THREE.Color(sf.vein || { stone: '#b9b0a0', tile: '#9d978d' }[sf.type] || '#6d6a66'), off = sf.offset || [0, 0, 0];
        mats[i].push(SURF_T[sf.type], sf.scale ?? 1, sf.dust ?? 0, sf.dustTop ?? 0.62,
          { x: 0, y: 1, z: 2 }[sf.axis || 'x'] ?? 0, off[0], off[1], off[2], vein.r, vein.g, vein.b, 0,
          e[0], e[1], e[2], 0, e[3], e[4], e[5], 0, e[6], e[7], e[8], 0);
      } else mats[i].push(...new Array(24).fill(0));
      return i;
    };
    const matIds = meshes.map(matOf);
    const matArr = mats.flat();
    if (this.matTex.image.data.length < matArr.length || !this.matTexOk) { this.matTex.dispose(); this.matTex = dataTex(matArr, mats.length * MAT_TEXELS); this.mat.uniforms.matTex.value = this.matTex; this.matTexOk = true; }
    else { this.matTex.image.data.fill(0); this.matTex.image.data.set(matArr); this.matTex.needsUpdate = true; }
    const msig = matArr.map(v => v.toFixed(4)).join(',');

    if (sig !== this.geoSig) {
      const t0 = performance.now();
      this.buildGeometry(meshes, matIds);
      this.geoSig = sig; this.reset();
      this.stats.build = performance.now() - t0;
    } else if (this.matIdsKey !== matIds.join(',')) {
      this.buildGeometry(meshes, matIds); this.reset();
    }
    this.matIdsKey = matIds.join(',');
    if (msig !== this.matSig) { this.matSig = msig; this.reset(); }

    // Işıklar
    const L = [];
    const v = new THREE.Vector3(), t = new THREE.Vector3();
    for (const l of lights) {
      const c = l.color.clone().multiplyScalar(l.intensity);
      if (l.isDirectionalLight) {
        l.getWorldPosition(v); l.target.getWorldPosition(t); v.sub(t).normalize();
        L.push(0, v.x, v.y, v.z, c.r, c.g, c.b, l.userData.angularRadius ?? 0.012, 0, 0, 0, 0, 0, 0, 0, l.castShadow ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0);
      } else {
        l.getWorldPosition(v);
        const r = l.userData.radius ?? 0.05;
        const ar = l.userData.area;
        if (ar) {
          // alan ışığı: nesnenin yerel −Z'sine bakar, X boyunca w, Y boyunca h; ışıma = 0,8·P / A (nokta ışıkla aynı akı)
          const mw = l.matrixWorld, ux = new THREE.Vector3().setFromMatrixColumn(mw, 0).normalize(), uy = new THREE.Vector3().setFromMatrixColumn(mw, 1).normalize();
          const nz = new THREE.Vector3().setFromMatrixColumn(mw, 2).normalize().negate();
          const rad = l.color.clone().multiplyScalar(0.8 * ar.power / (ar.w * ar.h));
          L.push(3, v.x, v.y, v.z, rad.r, rad.g, rad.b, 0, nz.x, nz.y, nz.z, 0, 0, 0, 0, l.castShadow ? 1 : 0,
            ux.x * ar.w / 2, ux.y * ar.w / 2, ux.z * ar.w / 2, 0, uy.x * ar.h / 2, uy.y * ar.h / 2, uy.z * ar.h / 2, 0);
        } else if (l.isSpotLight) {
          l.target.getWorldPosition(t); t.sub(v).normalize();
          L.push(2, v.x, v.y, v.z, c.r, c.g, c.b, r, t.x, t.y, t.z, Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)), l.distance, l.decay, l.castShadow ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0);
        } else L.push(1, v.x, v.y, v.z, c.r, c.g, c.b, r, 0, 0, 0, 0, 0, l.distance, l.decay, l.castShadow ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0);
      }
    }
    if (this.lightTex.image.data.length < L.length) { this.lightTex.dispose(); this.lightTex = dataTex(L, L.length / 4); this.mat.uniforms.lightTex.value = this.lightTex; }
    else { this.lightTex.image.data.fill(0); this.lightTex.image.data.set(L); this.lightTex.needsUpdate = true; }
    const lsig = L.map(x => x.toFixed(4)).join(',');
    if (lsig !== this.lightSig) { this.lightSig = lsig; this.reset(); }
    const U = this.mat.uniforms;
    U.lightCount.value = lights.length;

    // Dünya: gökyüzü dokusu (eşdikdörtgen) ya da yarıküre ışığı
    const bg = scene.background;
    const envTex = bg && bg.isTexture && bg.mapping === THREE.EquirectangularReflectionMapping ? bg : null;
    U.useEnvMap.value = !!envTex; U.envMap.value = envTex || this.blackEnv;
    U.envFlip.value = !!envTex && !envTex.flipY;
    U.bgFromEnv.value = !!envTex; U.bgIntensity.value = scene.backgroundIntensity ?? 1;
    U.envIntensity.value = envTex ? (scene.environmentIntensity ?? 1) : 1;
    // Dünya yönü → eşdikdörtgen doku yönü (Biçim'in Z-yukarı göğü için backgroundRotation = (−90°, 0, 0))
    U.envRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(scene.backgroundRotation || new THREE.Euler()));
    U.bgColor.value.copy(bg && bg.isColor ? bg : new THREE.Color(0, 0, 0));
    if (hemi) {
      // Yarıküre ışığı ışınımı E → eşdeğer ışıma L = E / π
      U.hemiSky.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
      U.hemiGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);
      U.hemiUp.value.copy(hemi.getWorldPosition(new THREE.Vector3())).normalize();
    } else { U.hemiSky.value.setRGB(0, 0, 0); U.hemiGround.value.setRGB(0, 0, 0); }
    U.ambient.value.copy(ambient ? ambient.color.clone().multiplyScalar(ambient.intensity / Math.PI) : new THREE.Color(0, 0, 0));
    const fog = scene.fog;
    U.fogDensity.value = fog?.isFogExp2 ? fog.density : 0;
    if (fog) U.fogColor.value.copy(fog.color);
    const wsig = [U.useEnvMap.value, envTex?.uuid, envTex?.version, U.envIntensity.value, U.bgColor.value.getHex(), U.hemiSky.value.getHex(), U.hemiGround.value.getHex(), U.fogDensity.value, fog?.color.getHex()].join('|');
    if (wsig !== this.worldSig) { this.worldSig = wsig; this.reset(); }
    return meshes.length;
  }

  buildGeometry(meshes, matIds) {
    let nv = 0;
    for (const m of meshes) nv += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    nv = Math.max(nv, 3);
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 4), opos = new Float32Array(nv * 4);
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    let k = 0;
    meshes.forEach((m, mi) => {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
      nm.getNormalMatrix(m.matrixWorld);
      const cnt = I ? I.count : P.count;
      for (let j = 0; j < cnt; j++) {
        const vi = I ? I.getX(j) : j;
        v.fromBufferAttribute(P, vi); opos[k * 4] = v.x; opos[k * 4 + 1] = v.y; opos[k * 4 + 2] = v.z;
        v.applyMatrix4(m.matrixWorld);
        pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
        if (N) n.fromBufferAttribute(N, vi).applyMatrix3(nm).normalize(); else n.set(0, 0, 1);
        nrm[k * 4] = n.x; nrm[k * 4 + 1] = n.y; nrm[k * 4 + 2] = n.z; nrm[k * 4 + 3] = matIds[mi];
        k++;
      }
      // Düz gölgelemede (normal yoksa) yüz normali
      if (!N) for (let j = k - cnt; j < k; j += 3) {
        const a = new THREE.Vector3().fromArray(pos, j * 3), b = new THREE.Vector3().fromArray(pos, j * 3 + 3), c = new THREE.Vector3().fromArray(pos, j * 3 + 6);
        const fn = b.sub(a).cross(c.sub(a)).normalize();
        for (let q = 0; q < 3; q++) { nrm[(j + q) * 4] = fn.x; nrm[(j + q) * 4 + 1] = fn.y; nrm[(j + q) * 4 + 2] = fn.z; }
      }
    });
    if (k === 0) { pos.set([0, 0, -1e6, 1e-6, 0, -1e6, 0, 1e-6, -1e6]); nrm.set([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]); k = 3; }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const idx = new Uint32Array(k); for (let i = 0; i < k; i++) idx[i] = i;
    geom.setIndex(new THREE.BufferAttribute(idx, 1));
    const bvh = new MeshBVH(geom, { strategy: SAH, maxLeafSize: 4 });
    this.bvh.updateFrom(bvh);
    this.attr.updateFrom(new THREE.BufferAttribute(nrm, 4));
    this.posAttr.updateFrom(new THREE.BufferAttribute(opos, 4));
    this.stats.tris = k / 3;
    // Kamera ve ışık değişiminden bağımsız olarak örnekleme baştan
  }

  setCamera(cam, opt = {}) {
    const U = this.mat.uniforms;
    cam.updateMatrixWorld();
    U.cameraWorld.value.copy(cam.matrixWorld);
    U.invProj.value.copy(cam.projectionMatrixInverse);
    U.ortho.value = !!cam.isOrthographicCamera;
    let lens = 0;
    if (opt.dof && cam.isPerspectiveCamera) {
      const flmm = 12 / Math.tan(cam.fov * Math.PI / 360);      // 24 mm sensör yüksekliği
      lens = flmm / 1000 / (2 * (opt.fstop || 2.8)) * (opt.dofScale ?? PT_DEFAULTS.dofScale);
    }
    U.lensRadius.value = lens; U.focusDist.value = opt.focus ?? 10;
    const s = cam.matrixWorld.elements.map(x => x.toFixed(5)).join(',') + cam.projectionMatrix.elements.map(x => x.toFixed(5)).join(',') + lens.toFixed(5) + (opt.focus ?? 10).toFixed(3);
    if (s !== this.camSig) { this.camSig = s; this.reset(); }
  }

  /** n örnek ekle */
  sample(n = 1, opt = {}) {
    const U = this.mat.uniforms, [w, h] = this.size;
    U.resolution.value.set(w, h);
    U.maxBounces.value = opt.bounces ?? PT_DEFAULTS.bounces;
    U.clampIndirect.value = opt.clamp ?? PT_DEFAULTS.clamp;
    const prevAuto = this.r.autoClear; this.r.autoClear = true;
    if (!this.gbufValid) {
      U.mode.value = 1; U.seed.value = 1; this.passStrips(this.mat, this.nd);
      this.gbufValid = true; this.albN = 0;
    }
    for (let i = 0; i < n; i++) {
      // albedo: ilk ALB_N örnekte titreşimli/mercekli ışınlarla ortalanır
      if (this.albN < ALB_N) {
        U.mode.value = 2; U.prevTex.value = this.alb.texture; U.sampleIndex.value = this.albN;
        U.seed.value = (this.albN * 7741 + 911) % 4294967295; this.passStrips(this.mat, this.alb2);
        [this.alb, this.alb2] = [this.alb2, this.alb]; this.albN++;
      }
      U.mode.value = 0;
      U.prevTex.value = this.a.texture; U.sampleIndex.value = this.samples;
      U.seed.value = ((opt.seedBase ?? 0) * 7919 + this.samples * 104729 + 17) % 4294967295;
      this.passStrips(this.mat, this.b);
      [this.a, this.b] = [this.b, this.a];
      this.samples++;
    }
    this.r.autoClear = prevAuto;
  }

  /** Gürültü giderilmiş (ya da ham) sonuç dokusu */
  output(denoise = true) {
    if (!denoise || this.samples === 0) return this.a.texture;
    const A = this.atrous.uniforms, [w, h] = this.size;
    A.res.value.set(w, h); A.tND.value = this.nd.texture; A.tAlb.value = this.alb.texture;
    // Örnek sayısı arttıkça süzgeç daha seçici (sigma küçülür)
    const iters = this.samples >= 512 ? 2 : this.samples >= 128 ? 3 : this.samples >= 16 ? 4 : 5;
    let src = this.a.texture;
    for (let i = 0; i < iters; i++) {
      A.tColor.value = src; A.stepW.value = 1 << i; A.first.value = i === 0 ? 1 : 0; A.last.value = i === iters - 1 ? 1 : 0; A.demod.value = 1;
      A.sigmaL.value = 3.0 / Math.sqrt(this.samples) * (i === 0 ? 1 : 0.7);
      const dst = i % 2 === 0 ? this.d1 : this.d2;
      this.pass(this.atrous, dst); src = dst.texture;
    }
    return src;
  }

  /** Belirli bir hedefe (ör. son işlem sahne hedefi) kopyala */
  blit(tex, target) { this.copy.uniforms.t.value = tex; this.pass(this.copy, target); }

  dispose() {
    for (const t of [this.a, this.b, this.nd, this.alb, this.d1, this.d2]) t?.dispose();
    this.bvh.dispose(); this.attr.dispose(); this.posAttr.dispose(); this.matTex.dispose(); this.lightTex.dispose();
    this.mat.dispose(); this.atrous.dispose(); this.copy.dispose();
  }
}
