// Malzemeler: kademeye göre fiziksel (Standard) ya da ucuz (Lambert) malzeme üretir ve yüzey ayrıntısını bağlar.
// Üretimi pahalı dokular dokuBellek içinde bir kez yapılır, dünyalar arasında paylaşılır (kalici) ve silinmez.
const _bellek = {}; function dokuBellek(ad, f) { let t = _bellek[ad]; if (!t) { t = _bellek[ad] = f(); t.kalici = true; } return t; }
// p: Standard malzeme değerleri. Lambert'te metalik/pürüz yoktur.
function malzeme(p) {
  if (Kalite.k.pbr) return new THREE.MeshStandardMaterial(p);
  const q = { ...p }; for (const a of ['roughness', 'metalness', 'envMapIntensity', 'normalMap', 'roughnessMap']) delete q[a]; return new THREE.MeshLambertMaterial(q);
}
const GUR = gurultuKur(34), fbm = GUR.fbm, karma = (x, y) => { let h = Math.imul(Math.round(x * 16), 374761393) + Math.imul(Math.round(y * 16), 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const yumusak = (a, b, v) => { v = kis((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// Yüzey ayrıntısı: tek dikişsiz gürültü dokusunu dünya uzayında üç düzlemden ve üç ölçekte örnekler
let _gd; function gurultuDoku() { if (!_gd) { _gd = new THREE.DataTexture(GUR.doku(256), 256, 256); _gd.wrapS = _gd.wrapT = THREE.RepeatWrapping; _gd.magFilter = THREE.LinearFilter; _gd.minFilter = THREE.LinearMipmapLinearFilter; _gd.generateMipmaps = true; _gd.anisotropy = 4; _gd.needsUpdate = true; } return _gd; }
// renk: leke gücü, kabart: kabartma gücü, olcek: desenin metre cinsinden boyu
// puruz: lekelerin parlaklığa etkisi, su: 1 ise alçak lekelerde su birikintisi
function ayrinti(m, renk, kabart, olcek = 9, puruz = .3, su = 0) {
  if (!m.isMeshStandardMaterial) return basit(m, renk, olcek);
  m._kab = 1; if (su) m.defines.AYNA = ''; kabartmaKur(m);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { gDoku: { value: gurultuDoku() }, gAyar: { value: new THREE.Vector3(renk, kabart, 1 / olcek) }, gPur: { value: new THREE.Vector2(puruz, su) }, gSss: { value: m._sss ? m._sss[0] : null }, gSss2: { value: m._sss ? m._sss[1] : null } }, AYNA, KOSTIK);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gP;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 gw=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      gw=instanceMatrix*gw;
      #endif
      gP=(modelMatrix*gw).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 gP;uniform sampler2D gDoku;uniform vec3 gAyar;uniform vec2 gPur;
      #ifdef SSS
      uniform vec4 gSss;uniform vec2 gSss2;
      #endif
      float gSu=0.;${AYNA_BAS}${KOSTIK_KOD}
      vec4 gOrnek(vec2 p){vec4 a=texture2D(gDoku,p*gAyar.z),b=texture2D(gDoku,p*gAyar.z*.23+.37),c=texture2D(gDoku,p.yx*gAyar.z*.049+.71);
        return vec4((a.r-.5)*.8+(a.a-.5)*.35+(b.r-.5)*1.1+(c.r-.5)*1.1,(a.gb-.5)+(b.gb-.5)*.6,c.r*.55+b.r*.45);}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec3 gN=inverseTransformDirection(normal,viewMatrix),w=pow(abs(gN),vec3(4.));w/=w.x+w.y+w.z;
      vec4 y=gOrnek(gP.xz),x=gOrnek(gP.zy),z=gOrnek(gP.xy);
      float gL=y.r*w.y+x.r*w.x+z.r*w.z;diffuseColor.rgb*=max(.2,1.+gAyar.x*gL);
      #ifdef KABARTMA
      vec3 e=vec3(y.g,0.,y.b)*w.y+vec3(0.,x.b,x.g)*w.x+vec3(z.g,z.b,0.)*w.z;
      normal=normalize((viewMatrix*vec4(normalize(gN-e*gAyar.y),0.)).xyz);
      #endif
      #ifdef PURUZ
      roughnessFactor=clamp(roughnessFactor+gPur.x*gL,.05,1.);
      if(gPur.y>0.){float s=gPur.y*smoothstep(.5,.4,y.a+(y.r*.08));gSu=s;roughnessFactor=mix(roughnessFactor,.05,s);diffuseColor.rgb*=1.-.35*s;normal=normalize(mix(normal,nonPerturbedNormal,s*.96));}
      #endif
      }`).replace('#include <lights_fragment_end>', AYNA_KOD);
  };
  return m;
}
// Ucuz yüzey: tek doku okumasıyla renk lekesi (düşük kademeler)
function basit(m, renk, olcek) {
  m.onBeforeCompile = s => { s.uniforms.gDoku = { value: gurultuDoku() }; s.uniforms.gB = { value: new THREE.Vector2(renk * 1.5, 1 / olcek * .5) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gQ;uniform vec2 gB;').replace('#include <project_vertex>', `#include <project_vertex>
      {vec4 w=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      w=instanceMatrix*w;
      #endif
      w=modelMatrix*w;gQ=(w.xz+w.y*.7)*gB.y;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 gQ;uniform sampler2D gDoku;uniform vec2 gB;').replace('#include <color_fragment>', '#include <color_fragment>\n{vec4 a=texture2D(gDoku,gQ);diffuseColor.rgb*=1.+gB.x*(a.r-.5+(a.a-.5)*.25);}'); };
  m.customProgramCacheKey = () => 'basit'; return m;
}
// Geometrinin `isik` özniteliği (vec3) gece yanan yüzeyleri işaretler (pencere, lamba). guc: 0 gündüz .. 1 gece
// taban: projektörle aydınlatılmış yapı gibi, yüzeyin kendi renginden hafif ışıma (simgeler için)
function isikli(m, guc, taban = 0) {
  const eski = m.onBeforeCompile, a = eski.toString() + m.customProgramCacheKey() + '|isikli', G = { value: new THREE.Vector2(guc, taban) };
  m.onBeforeCompile = (s, r) => { eski.call(m, s, r); s.uniforms.gIsi = G; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 isik;varying vec3 gIs;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngIs=isik;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 gIsi;varying vec3 gIs;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance+=gIs*gIsi.x+diffuseColor.rgb*gIsi.y;`); };
  m.customProgramCacheKey = () => a; return m;
}
// Köşe rengi verilen eşikten parlak olan yerleri ışık kaynağı yapar
function isikIsle(g, esik = .75) { const c = g.attributes.color.array, d = new Float32Array(c.length); for (let i = 0; i < c.length; i += 3) if (c[i] > esik) { d[i] = c[i]; d[i + 1] = c[i + 1]; d[i + 2] = c[i + 2]; } g.setAttribute('isik', new THREE.BufferAttribute(d, 3)); return g; }
// Deniz ve göl: tek geçişte gök yansıması, güneş pırıltısı ve sis. Bütün kademelerde aynı malzeme.
function denizMat(S, gyon, derin = 0x0d4a5c, seffaf = 0) {
  const c = h => new THREE.Color(h), U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, gy: { value: gyon }, gr: { value: c(S.gunes).multiplyScalar(S.gece ? .8 : 2) }, ust: { value: c(S.ust) }, orta: { value: c(S.orta) }, alt: { value: c(S.sis[0]) }, der: { value: c(derin).multiplyScalar(S.gece ? .3 : 1) }, sef: { value: seffaf } }]); U.gDoku = { value: gurultuDoku() };
  const m = new THREE.ShaderMaterial({ uniforms: U, fog: true, transparent: !!seffaf, depthWrite: !seffaf, vertexShader: `varying vec3 gP;
    #include <fog_pars_vertex>
    void main(){vec4 w=modelMatrix*vec4(position,1.);gP=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`, fragmentShader: `varying vec3 gP;uniform sampler2D gDoku;uniform float t,sef;uniform vec3 gy,gr,ust,orta,alt,der;
    #include <common>
    #include <fog_pars_fragment>
    void main(){
      vec3 V=cameraPosition-gP;float u=length(V);V/=u;
      vec2 e=texture2D(gDoku,gP.xz*.021+t*vec2(.012,.006)).gb+texture2D(gDoku,gP.zx*.053-t*vec2(.009,.015)).gb-1.;
      vec3 N=normalize(vec3(-e.x*.6,1.,-e.y*.6)),R=reflect(-V,N);R.y=abs(R.y);
      vec3 g=mix(alt,orta,smoothstep(0.,.16,R.y));g=mix(g,ust,smoothstep(.1,.62,R.y));
      float f=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 c=mix(der*(.8+e.x*.5),g,min(f,.85));
      c+=gr*pow(max(dot(R,gy),0.),180.)*1.5;
      gl_FragColor=vec4(c,sef>0.?clamp(sef+f,0.,.96):1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }` });
  m.zaman = U.t; return m;
}
