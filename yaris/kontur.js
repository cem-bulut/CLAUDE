// Fresnel kontur ışığı: bakışa teğet kenarlarda gökyüzü ışığı ve nesnenin arkasındaki güneş/ay parlar.
// Hesap golge.js'teki yönlü ışık bloğundan çağrılır; güneş payı gölgede kaybolur.
const KONTUR = { gKonGok: { value: new THREE.Color() }, gKonAlt: { value: new THREE.Color() }, gKonGun: { value: .3 } };
let konturAcik = true;
THREE.ShaderChunk.shadowmap_pars_fragment += `
  #ifdef KONTUR
  uniform vec3 gKonGok,gKonAlt;uniform float gKonGun;uniform vec2 gKon; // gKon: x güç, y üs
  #ifdef KONTUR_YUM
  varying vec4 gKN; // xyz yumuşak normal, w kenar payı (geniş panelde küçük)
  #endif
  vec3 kontur(vec3 isik,vec3 L,vec3 N,vec3 V,float golge,vec3 renk){
    #ifdef KONTUR_YUM
    N=normalize(gKN.xyz);
    #endif
    float f=pow(1.-saturate(dot(N,V)),gKon.y);
    #ifdef KONTUR_YUM
    f*=gKN.w;
    #endif
    float y=dot(N,viewMatrix[1].xyz);
    float arka=smoothstep(-.35,.9,-dot(V,L))*smoothstep(-.35,.5,dot(N,L)); // ışık karşıdan geliyorsa kenar tutuşur
    vec3 gok=mix(gKonAlt,gKonGok,smoothstep(-.2,.7,y))*smoothstep(-.75,.15,y);
    return f*gKon.x*(gok+isik*gKonGun*arka*golge)*mix(vec3(1.),renk,.25);}
  #endif
`;
// Işığı golge.js'in hesapladığı gölgeyle birlikte uygula
{ const C = THREE.ShaderChunk, a = 'if(receiveShadow)directLight.color*=gunesGolgesi();'; if (!C.lights_fragment_begin.includes(a)) throw new Error('kontur: gölge bloğu bulunamadı');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(a, `float gGol1=receiveShadow?gunesGolgesi():1.;directLight.color*=gGol1;
  #ifdef KONTUR
  reflectedLight.directSpecular+=kontur(g0.color,g0.direction,geometryNormal,geometryViewDir,gGol1,diffuseColor.rgb);
  #endif`); }

// Alan ağırlıklı ortalama normal: geniş paneller düz kalır (soluklaşmaz), aradaki dar pahlar yuvarlak kenar gibi kontur ışığı alır
function yumusakNormal(g) {
  const p = g.attributes.position, t = new Map(), ix = g.index, say = ix ? ix.count : p.count, c = new Float32Array(p.count * 4), duz = new Map(), yuz = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  const ad = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 500)).join(), nm = g.attributes.normal;
  for (let i = 0; i < say; i += 3) { const u = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k); a.fromBufferAttribute(p, u[0]); b.fromBufferAttribute(p, u[1]).sub(a); d.fromBufferAttribute(p, u[2]).sub(a); b.cross(d);
    const n = d.copy(b).normalize(), e = [n.x, n.y, n.z, n.dot(a)].map(v => Math.round(v * 50)).join(); duz.set(e, (duz.get(e) || 0) + b.length() / 2); for (const k of u) yuz[k] = e; // aynı düzlemdeki toplam alan
    for (const k of u) { const h = ad(k); if (!t.has(h)) t.set(h, new THREE.Vector3()); t.get(h).add(b); } }
  for (let i = 0; i < p.count; i++) { a.copy(t.get(ad(i)) || b.set(0, 0, 0)); if (a.lengthSq() < 1e-14) a.fromBufferAttribute(nm, i); a.normalize().toArray(c, i * 4); const v = Math.min(1, Math.max(0, ((duz.get(yuz[i]) || 0) - .05) / .1)); c[i * 4 + 3] = 1 - .88 * v; }
  g.setAttribute('yumNormal', new THREE.BufferAttribute(c, 4)); return g;
}
// yum: geometri yumNormal taşıyor. Malzemenin önceki yaması korunur; önbellek anahtarı ayrılmazsa three farklı yamaları aynı sanır
function konturla(m, guc, us = 3, yum = false) {
  if (!m.isMeshStandardMaterial) return m;
  const eski = m.onBeforeCompile, anahtar = eski.toString() + '|kontur'; m._kon = 1; if (yum) m.defines.KONTUR_YUM = '';
  m.onBeforeCompile = (s, r) => { eski.call(m, s, r); Object.assign(s.uniforms, KONTUR, { gKon: { value: new THREE.Vector2(guc, us) } });
    if (yum) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef KONTUR\nattribute vec4 yumNormal;varying vec4 gKN;\n#endif').replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef KONTUR\ngKN=vec4(normalMatrix*yumNormal.xyz,yumNormal.w);\n#endif'); };
  m.customProgramCacheKey = () => anahtar; kabartmaKur(m); return m;
}
