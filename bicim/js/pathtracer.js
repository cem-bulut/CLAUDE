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
const MAT_TEXELS = 7, LIGHT_TEXELS = 4, TEX_W = 1024;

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
uniform sampler2D matTex;
uniform sampler2D lightTex;
uniform int lightCount;
uniform sampler2D envMap; uniform bool useEnvMap; uniform mat3 envRot; uniform float envIntensity, bgIntensity;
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
             float clearcoat; float ccRough; float sheen; float sheenRough; vec3 sheenColor; float thickness; vec3 sssColor; float sss; float spec; };
Mat getMat(float id){
  uint b = uint(id + 0.5) * ${MAT_TEXELS}u; Mat m;
  vec4 a = texelFetch1D(matTex, b), c = texelFetch1D(matTex, b + 1u), d = texelFetch1D(matTex, b + 2u), e = texelFetch1D(matTex, b + 3u), f = texelFetch1D(matTex, b + 4u), g = texelFetch1D(matTex, b + 5u), k = texelFetch1D(matTex, b + 6u);
  m.color = a.rgb; m.opacity = a.a; m.emissive = c.rgb; m.rough = c.a; m.metal = d.x; m.flags = d.y; m.ior = d.z; m.transmission = d.w;
  m.clearcoat = e.x; m.ccRough = e.y; m.sheen = e.z; m.sheenRough = e.w; m.sheenColor = f.rgb; m.thickness = f.a; m.sssColor = g.rgb; m.sss = g.a; m.spec = k.x;
  return m;
}
bool isAdd(Mat m){ return mod(m.flags, 2.0) > 0.5; }
bool noShadow(Mat m){ return mod(floor(m.flags / 2.0), 2.0) > 0.5; }

bool trace(vec3 ro, vec3 rd, out float dist, out vec3 n, out vec3 gn, out float matId, out float side){
  uvec4 fi; vec3 fn, bc; float sd, d;
  if (!bvhIntersectFirstHit(bvh, ro, rd, fi, fn, bc, sd, d)) return false;
  dist = d; gn = fn; side = sd;
  n = normalize(textureSampleBarycoord(attrTex, bc, fi.xyz).xyz) * sd;
  matId = texelFetch1D(attrTex, fi.x).w;
  if (dot(n, gn) < 0.2) n = normalize(n + gn * (0.2 - dot(n, gn)));   // gölgelendirme normali geometriden çok sapmasın
  return true;
}

vec3 envRadiance(vec3 d){
  if (useEnvMap) {
    vec3 t = envRot * d;
    vec2 uv = vec2(atan(t.z, t.x) * (0.5 / PI) + 0.5, asin(clamp(t.y, -1.0, 1.0)) / PI + 0.5);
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
void sampleLight(int i, vec3 p, out vec3 L, out float dist, out vec3 rad, out bool shadow){
  uint b = uint(i) * ${LIGHT_TEXELS}u;
  vec4 t0 = texelFetch1D(lightTex, b), t1 = texelFetch1D(lightTex, b + 1u), t2 = texelFetch1D(lightTex, b + 2u), t3 = texelFetch1D(lightTex, b + 3u);
  shadow = t3.w > 0.5;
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

void main(){
  rng = pcg(uint(gl_FragCoord.x) + uint(gl_FragCoord.y) * 8191u) ^ pcg(uint(seed));
  // Kamera ışını (ince mercek)
  vec2 jit = mode == 0 ? rand2() : vec2(0.5);
  vec2 ndc = ((gl_FragCoord.xy - 0.5 + jit) / resolution) * 2.0 - 1.0;
  vec3 ro, rd;
  if (ortho) {
    vec4 p0 = invProj * vec4(ndc, -1.0, 1.0); p0 /= p0.w;
    ro = (cameraWorld * vec4(p0.xyz, 1.0)).xyz; rd = normalize(mat3(cameraWorld) * vec3(0, 0, -1));
  } else {
    vec4 p = invProj * vec4(ndc, -1.0, 1.0); vec3 dir = normalize(p.xyz / p.w);
    vec3 lens = vec3(0.0);
    if (lensRadius > 0.0 && mode == 0) {
      vec2 r = rand2(); float s = sqrt(r.x) * lensRadius, ph = 2.0 * PI * r.y; lens = vec3(s * cos(ph), s * sin(ph), 0.0);
      vec3 fp = dir * (focusDist / max(-dir.z, 1e-4)); dir = normalize(fp - lens);
    }
    ro = (cameraWorld * vec4(lens, 1.0)).xyz; rd = normalize(mat3(cameraWorld) * dir);
  }

  // G-arabelleği: 1 = normal + derinlik, 2 = albedo (gürültü süzgeci için)
  if (mode > 0) {
    float d, id, sd; vec3 n, gn;
    for (int i = 0; i < 4; i++) {
      if (!trace(ro, rd, d, n, gn, id, sd)) { gl_FragColor = mode == 1 ? vec4(-rd, 1e6) : vec4(1.0); return; }
      Mat m = getMat(id);
      if (isAdd(m) || m.opacity < 0.5) { ro += rd * (d + 1e-3); continue; }
      float camZ = dot(ro + rd * d - cameraWorld[3].xyz, -normalize(cameraWorld[2].xyz));
      if (mode == 1) gl_FragColor = vec4(n, camZ);
      else gl_FragColor = vec4(lum(m.emissive) > 0.5 ? vec3(1.0) : clamp(mix(m.color, vec3(0.5), m.transmission * 0.8), 0.04, 1.0), 1.0);
      return;
    }
    gl_FragColor = mode == 1 ? vec4(-rd, 1e6) : vec4(1.0); return;
  }

  vec3 Lo = vec3(0.0), T = vec3(1.0);
  float primaryDist = -1.0;
  int bounce = 0;
  for (int it = 0; it < 24; it++) {
    if (bounce > maxBounces) break;
    float d, id, sd; vec3 n, gn;
    if (!trace(ro, rd, d, n, gn, id, sd)) {
      vec3 e = bounce == 0 ? background(rd) : envRadiance(rd);
      vec3 c = T * e; if (bounce > 0) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; }
      Lo += c; break;
    }
    if (primaryDist < 0.0) primaryDist = d;
    Mat m = getMat(id);
    vec3 p = ro + rd * d;
    vec3 V = -rd;
    // Toplamalı (parıltı/huzme): yalnız ışık ekler, ışın sapmadan geçer
    if (isAdd(m)) { Lo += T * (m.emissive + m.color * 0.0) * m.opacity; ro = p + rd * 1e-3; continue; }
    // Opaklık: olasılıksal geçiş
    if (m.opacity < 1.0 && rand() > m.opacity) { ro = p + rd * 1e-3; continue; }
    // Işıma
    if (lum(m.emissive) > 0.0) { vec3 c = T * m.emissive; if (bounce > 0) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; } Lo += c; }
    // Dielektrik geçirgenlik (cam, su, göz korneası)
    float pT = m.transmission * (1.0 - m.metal);
    if (pT > 0.0 && rand() < pT) {
      bool entering = sd > 0.0; float eta = entering ? 1.0 / m.ior : m.ior;
      float a = max(m.rough * m.rough, 0.002);
      mat3 B = basis(n); vec3 H = B * vndf(transpose(B) * V, a, rand2());
      float cosi = clamp(dot(V, H), 0.0, 1.0), Fr = F_Diel(cosi, eta);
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
        if (bounce > 0) { float lc = lum(c); if (lc > clampIndirect) c *= clampIndirect / lc; }
        Lo += c;
      }
    }
    // Yüzey altı saçılma yaklaşımı: yayınık geçirgenlik — ışık yüzeyin içinden ilerler ve renk alır
    if (m.sss > 0.0 && rand() < m.sss * 0.5 * (1.0 - m.metal)) {
      vec2 r = rand2(); float s = sqrt(r.x), ph = 2.0 * PI * r.y;
      rd = basis(-gn) * vec3(s * cos(ph), s * sin(ph), sqrt(max(0.0, 1.0 - r.x)));
      ro = p - gn * 2e-3; T *= m.color * m.sssColor; bounce++; continue;
    }
    // Sonraki yön
    vec3 L = sampleBSDF(m, n, V);
    vec3 f; float pdf; evalBSDF(m, n, V, L, f, pdf);
    if (pdf <= 1e-6 || dot(L, gn) <= 0.0) break;
    T *= f / pdf;
    bounce++;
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

export class PathTracer {
  constructor(renderer) {
    this.r = renderer;
    const gl = renderer.getContext();
    this.rtType = gl.getExtension('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
    this.bvh = new MeshBVHUniformStruct();
    this.attr = new FloatVertexAttributeTexture();
    this.matTex = dataTex([], 1); this.lightTex = dataTex([], 1);
    this.blackEnv = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); this.blackEnv.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: PT_FS, depthTest: false, depthWrite: false,
      uniforms: {
        bvh: { value: this.bvh }, attrTex: { value: this.attr }, matTex: { value: this.matTex }, lightTex: { value: this.lightTex }, lightCount: { value: 0 },
        envMap: { value: this.blackEnv }, useEnvMap: { value: false }, envRot: { value: new THREE.Matrix3() }, envIntensity: { value: 1 }, bgIntensity: { value: 1 },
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
    this.stats = { tris: 0, build: 0 };
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quadScene, this.quadCam); }

  setSize(w, h) {
    if (this.size[0] === w && this.size[1] === h) return;
    this.size = [w, h];
    for (const t of [this.a, this.b, this.nd, this.alb, this.d1, this.d2]) t?.dispose();
    const T = this.rtType;
    this.a = floatRT(w, h, T); this.b = floatRT(w, h, T); this.nd = floatRT(w, h, T); this.alb = floatRT(w, h, T);
    this.d1 = floatRT(w, h, T); this.d2 = floatRT(w, h, T);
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
    const matOf = m => {
      const M = m.material, key = M.uuid + (m.castShadow ? 's' : 'n');
      if (matIndex.has(key)) return matIndex.get(key);
      const i = mats.length; matIndex.set(key, i);
      const flags = (M.blending === THREE.AdditiveBlending ? 1 : 0) + (m.castShadow ? 0 : 2);
      const em = M.emissive ? M.emissive.clone().multiplyScalar(M.emissiveIntensity ?? 1) : new THREE.Color(0, 0, 0);
      const sc = M.sheenColor || new THREE.Color(1, 1, 1);
      mats.push([M.color.r, M.color.g, M.color.b, M.transparent || M.blending === THREE.AdditiveBlending ? M.opacity : 1,
        em.r, em.g, em.b, Math.max(0.02, M.roughness ?? 0.5),
        M.metalness ?? 0, flags, M.ior ?? 1.5, M.transmission ?? 0,
        M.clearcoat ?? 0, Math.max(0.02, M.clearcoatRoughness ?? 0.05), M.sheen ?? 0, M.sheenRoughness ?? 0.5,
        sc.r, sc.g, sc.b, M.thickness ?? 0,
        ...new THREE.Color(M.userData.sssColor || '#ff6a4a').toArray(), M.userData.sss || 0,
        M.specularIntensity ?? 1, 0, 0, 0]);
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
        L.push(0, v.x, v.y, v.z, c.r, c.g, c.b, l.userData.angularRadius ?? 0.012, 0, 0, 0, 0, 0, 0, 0, l.castShadow ? 1 : 0);
      } else {
        l.getWorldPosition(v);
        const r = l.userData.radius ?? 0.05;
        if (l.isSpotLight) {
          l.target.getWorldPosition(t); t.sub(v).normalize();
          L.push(2, v.x, v.y, v.z, c.r, c.g, c.b, r, t.x, t.y, t.z, Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)), l.distance, l.decay, l.castShadow ? 1 : 0);
        } else L.push(1, v.x, v.y, v.z, c.r, c.g, c.b, r, 0, 0, 0, 0, 0, l.distance, l.decay, l.castShadow ? 1 : 0);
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
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 4);
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    let k = 0;
    meshes.forEach((m, mi) => {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
      nm.getNormalMatrix(m.matrixWorld);
      const cnt = I ? I.count : P.count;
      for (let j = 0; j < cnt; j++) {
        const vi = I ? I.getX(j) : j;
        v.fromBufferAttribute(P, vi).applyMatrix4(m.matrixWorld);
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
      U.mode.value = 1; U.seed.value = 1; this.pass(this.mat, this.nd);
      U.mode.value = 2; this.pass(this.mat, this.alb);
      this.gbufValid = true;
    }
    U.mode.value = 0;
    for (let i = 0; i < n; i++) {
      U.prevTex.value = this.a.texture; U.sampleIndex.value = this.samples;
      U.seed.value = ((opt.seedBase ?? 0) * 7919 + this.samples * 104729 + 17) % 4294967295;
      this.pass(this.mat, this.b);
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
    this.bvh.dispose(); this.attr.dispose(); this.matTex.dispose(); this.lightTex.dispose();
    this.mat.dispose(); this.atrous.dispose(); this.copy.dispose();
  }
}
