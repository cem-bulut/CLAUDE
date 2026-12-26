// Su kostiği: dalgalı yüzeyden kırılan güneş ışınlarının dipte toplandığı parlak ağlar.
// Her karede yoğun bir ızgara, ışınların dibe düştüğü yere kaydırılıp toplanarak çizilir; parlaklık = eski alan / yeni alan.
// Dalgalar tam sayı frekanslı olduğundan doku dikişsiz döşenir.
const DALGA = (() => { const R = rastgele(77), l = []; for (let i = 0; i < 11; i++) { const f = 1.5 + i * .62, a = R() * 6.283, x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f) || 1, k = Math.hypot(x, y); l.push([x, y, .9 / (k * k + 2), Math.sqrt(k) * 1.35, R() * 6.283]); } return l; })();
const DALGA_KOD = `vec2 dalga(vec2 p,float t){vec2 g=vec2(0.);${DALGA.map(d => `g+=vec2(${d[0]}.,${d[1]}.)*${(d[2]).toFixed(5)}*cos(6.28319*dot(p,vec2(${d[0]}.,${d[1]}.))+t*${d[3].toFixed(4)}+${d[4].toFixed(4)});`).join('')}return g;}`;
const KOSTIK = { gKos: { value: null }, gKosG: { value: 0 }, gGol: { value: new THREE.Vector4(0, -999, 0, 1) }, gGec: { value: new THREE.Vector4(0, -999, 0, 1) }, gGecN: { value: new THREE.Vector3(1, 0, 0) }, gZaman: { value: 0 } };
let kostikAcik = true;
const KOSTIK_KOD = `
  #ifdef KOSTIK
  uniform sampler2D gKos;uniform float gKosG;uniform vec4 gGol,gGec;uniform vec3 gGecN; // gGecN: yolun yan yönü (xy) ve yarı genişliği (z)
  float gSuDer(){float a=distance(gP.xz,gGol.xz)<gGol.w?gGol.y-gP.y:0.,b=distance(gP.xz,gGec.xz)<gGec.w?gGec.y-gP.y:0.;return max(a,b<.34&&abs(dot(gP.xz-gGec.xz,gGecN.xy))<gGecN.z?b:0.);}
  vec3 kostik(vec3 L){
    bool gol=distance(gP.xz,gGol.xz)<gGol.w;float d=gSuDer();if(d<=0.)return vec3(1.);
    vec3 l=inverseTransformDirection(L,viewMatrix);vec2 p=(gP.xz+l.xz/max(l.y,.2)*d)/(gol?7.5:4.2);
    // renkler biraz farklı kırılır: ağın kenarında hafif gökkuşağı
    vec3 c=vec3(texture2D(gKos,p).r,texture2D(gKos,p+.0045).r,texture2D(gKos,p+.009).r);
    float g=gol?smoothstep(0.,.35,d)*exp(-d*.13):smoothstep(0.,.07,d);
    return mix(vec3(1.),.12+pow(c,vec3(1.35))*1.9,g*gKosG)*exp(-d*vec3(.38,.09,.07));}
  #endif`;
// ayrinti() uygulanmış malzemeyi su altı ışığına açar
function sualti(m) { m.defines.KOSTIK = ''; return m; }

function kostikKur() {
  const N = 176, B = 512, g = new THREE.PlaneGeometry(1.5, 1.5, N, N); g.translate(.5, .5, 0);
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: KOSTIK.gZaman },
    vertexShader: `varying vec2 e;uniform float t;${DALGA_KOD}void main(){e=position.xy;vec2 y=e-dalga(e,t)*.036;gl_Position=vec4(y*2.-1.,0.,1.);}`,
    fragmentShader: `varying vec2 e;void main(){vec2 a=dFdx(e),b=dFdy(e);gl_FragColor=vec4(min(abs(a.x*b.y-a.y*b.x)*${(B * B).toFixed(1)},9.),0.,0.,1.);}` });
  const s = new THREE.Scene(), k = new THREE.Camera(), y = new THREE.Mesh(g, m); y.frustumCulled = false; s.add(y); s.background = null;
  const rt = new THREE.WebGLRenderTarget(B, B, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }); KOSTIK.gKos.value = rt.texture;
  return { rt, ciz(ciz, zaman) { KOSTIK.gZaman.value = zaman; KOSTIK.gKosG.value = kostikAcik ? 1 : 0; if (!kostikAcik) return; const r = new THREE.Color(), a = ciz.getClearAlpha(); ciz.getClearColor(r); ciz.setClearColor(0x000000, 1); ciz.setRenderTarget(rt); ciz.clear(); ciz.render(s, k); ciz.setRenderTarget(null); ciz.setClearColor(r, a); } };
}

// Su yüzeyi: köşe başına derinlik taşır; sığ yer saydam, derin yer koyu, yatık bakışta gök yansır
function suYuzeyi(derin, doseme, dalgaG, kopuk, matlik) {
  const m = new THREE.MeshStandardMaterial({ color: derin, roughness: .07, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.15 });
  m.onBeforeCompile = s => {
    s.uniforms.gZaman = KOSTIK.gZaman; s.uniforms.gDoku = { value: gurultuDoku() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float derinlik;varying float gD;varying vec3 gP;').replace('#include <project_vertex>', '#include <project_vertex>\ngD=derinlik;gP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float gD;varying vec3 gP;uniform float gZaman;uniform sampler2D gDoku;${DALGA_KOD}`)
      .replace('#include <normal_fragment_maps>', `if(gD<=.002)discard;
        vec2 gE=dalga(gP.xz/${doseme.toFixed(2)},gZaman)*${dalgaG.toFixed(3)}*(1.-smoothstep(30.,140.,-vViewPosition.z*-1.));
        normal=normalize((viewMatrix*vec4(normalize(vec3(-gE.x,1.,-gE.y)),0.)).xyz);`)
      .replace('#include <opaque_fragment>', `float gF=.02+.98*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.);
        float gK=texture2D(gDoku,gP.xz*.21+gZaman*.02).r*.6+texture2D(gDoku,gP.zx*.63-gZaman*.03).r*.4;
        float gS=smoothstep(.5,.62,gK+.1*sin(gD*${(9 / (kopuk || 1)).toFixed(1)}-gZaman*1.6))*(1.-smoothstep(0.,${Math.max(kopuk, .01).toFixed(2)},gD))*${kopuk ? '.75' : '0.'}; // kıyı köpüğü
        diffuseColor.a=max(gS,clamp((1.-exp(-gD*${matlik.toFixed(2)}))*.85+gF,0.,.96))*smoothstep(0.,.03,gD);
        outgoingLight=mix(outgoingLight,vec3(.85),gS);
        #include <opaque_fragment>`);
  };
  return m;
}
