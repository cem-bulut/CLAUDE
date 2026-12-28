// Yumuşak güneş gölgesi (PCSS): gölge, düşüren nesneye yakınken keskin, uzaklaştıkça yayvandır.
// İki kademe vardır: 0. ışık aracı izler ve her kare çizilir; 1. ışık bütün pisti kapsar, bir kez çizilir.
// gunes.shadow.radius güneşin görünen büyüklüğüdür (tanjant); 0 ise sert gölge kullanılır.
const GOLGE = { yakin: 60, yakinDer: 319, uzak: 460, uzakDer: 1399 };
{
  const C = THREE.ShaderChunk, fl = v => v.toFixed(1);
  C.shadowmap_pars_fragment += `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 1
  // Düşük ve orta kademe: tek harita, dört okuma, kenarda sönerek biter
  float gunesGolgesi(){
    vec3 a=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;vec2 k=abs(a.xy-.5)*2.;float w=1.-smoothstep(.75,.96,max(k.x,k.y));
    if(w<=0.||a.z<0.||a.z>1.)return 1.;
    vec2 boy=directionalLightShadows[0].shadowMapSize,h=a.xy*boy-.5,f=fract(h),q=(floor(h)+.5)/boy,p=1./boy;float z=a.z+directionalLightShadows[0].shadowBias;
    #define G_B(x,y) step(z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],q+vec2(x,y)*p)))
    return mix(1.,mix(mix(G_B(0.,0.),G_B(1.,0.),f.x),mix(G_B(0.,1.),G_B(1.,1.),f.x),f.y),w);}
  #endif
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
  float gGurultu(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;}
  vec2 gDisk(float i,float n,float don){float a=i*2.39996+don;return vec2(cos(a),sin(a))*sqrt((i+.5)/n);}
  float gYakin(sampler2D m,vec2 boy,float egri,float aci,vec3 c){
    // alıcı düzleminin eğimi: geniş süzgeçte yüzey kendi üstüne gölge düşürmesin
    vec3 X=dFdx(c),Y=dFdy(c);float det=X.x*Y.y-X.y*Y.x;
    vec2 e=abs(det)>1e-12?vec2(Y.y*X.z-X.y*Y.z,X.x*Y.z-Y.x*X.z)/det:vec2(0.);e=clamp(e,-1.2,1.2);
    float don=gGurultu(),z=c.z+egri,en=${fl(GOLGE.yakin * 2)};
    if(aci<=0.){ // sert gölge: tek texel genişliğinde çift doğrusal süzme
      vec2 h=c.xy*boy-.5,f=fract(h),q=(floor(h)+.5)/boy,p=1./boy;
      #define G_O(x,y) step(z,unpackRGBAToDepth(texture2D(m,q+vec2(x,y)*p)))
      return mix(mix(G_O(0.,0.),G_O(1.,0.),f.x),mix(G_O(0.,1.),G_O(1.,1.),f.x),f.y);}
    // 1) engel arama: ne kadar uzakta bir nesne ışığı kesiyor?
    float ara=min(aci*45.,2.6)/en,top=0.,say=0.;
    for(int i=0;i<12;i++){vec2 o=gDisk(float(i),12.,don)*ara;float d=unpackRGBAToDepth(texture2D(m,c.xy+o));if(d<z+dot(o,e)-.0002){top+=d;say+=1.;}}
    if(say<.5)return 1.;
    // 2) yarı gölge genişliği (metre), 3) o genişlikte süzme
    float r=clamp((z-top/say)*${fl(GOLGE.yakinDer)}*aci,.05,2.6)/en,t=0.;
    for(int i=0;i<20;i++){vec2 o=gDisk(float(i),20.,don)*r;t+=step(z+dot(o,e)-.0001,unpackRGBAToDepth(texture2D(m,c.xy+o)));}
    return t/20.;}
  float gUzak(sampler2D m,float egri,float aci,vec3 c){
    if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 1.;
    float t=0.,don=gGurultu(),r=(aci>0.?.75:.25)/${fl(GOLGE.uzak * 2)};for(int i=0;i<8;i++)t+=step(c.z+egri,unpackRGBAToDepth(texture2D(m,c.xy+gDisk(float(i),8.,don)*r)));return t/8.;}
  float gunesGolgesi(){
    vec3 a=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w,b=vDirectionalShadowCoord[1].xyz/vDirectionalShadowCoord[1].w;
    vec2 k=abs(a.xy-.5)*2.;float w=1.-smoothstep(.8,.96,max(k.x,k.y));if(a.z<0.||a.z>1.)w=0.;
    DirectionalLightShadow s=directionalLightShadows[0],u=directionalLightShadows[1];
    float y=gYakin(directionalShadowMap[0],s.shadowMapSize,s.shadowBias,s.shadowRadius,a);
    return w>=1.?y:mix(gUzak(directionalShadowMap[1],u.shadowBias,s.shadowRadius,b),y,w);}
  #ifdef SSS
  // Işığın nesne içinde aldığı yol (metre): yüzeyin ışığa uzaklığı eksi ışığın nesneye girdiği yer
  float gYol(sampler2D m,vec3 c,float en,float der){
    if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 0.;
    float t=0.,don=gGurultu();for(int i=0;i<6;i++)t+=max(0.,c.z-unpackRGBAToDepth(texture2D(m,c.xy+gDisk(float(i),6.,don)*.22/en)));return t/6.*der;}
  // gSss: rgb geçen ışığın rengi, a sönüm mesafesi (m). gSss2: x sarma, y arkadan parlama gücü
  vec3 yuzeyAlti(vec3 isik,vec3 L,vec3 N,vec3 V){
    vec3 a=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w,b=vDirectionalShadowCoord[1].xyz/vDirectionalShadowCoord[1].w;vec2 k=abs(a.xy-.5)*2.;
    float yol=max(k.x,k.y)<.9&&a.z>0.&&a.z<1.?gYol(directionalShadowMap[0],a,${fl(GOLGE.yakin * 2)},${fl(GOLGE.yakinDer)}):max(0.,gYol(directionalShadowMap[1],b,${fl(GOLGE.uzak * 2)},${fl(GOLGE.uzakDer)})-.4);
    vec3 gec=exp(-yol/(gSss.a*(.45+gSss.rgb))); // her renk ayrı söner: kalınlaştıkça gSss rengine kayar
    float nl=dot(N,L),sar=max(0.,(nl+gSss2.x)/(1.+gSss2.x))-max(0.,nl);
    float arka=pow(clamp(dot(V,-normalize(L+N*.4)),0.,1.),4.)*gSss2.y+max(0.,-nl)*.3*gSss2.y;
    return isik*gec*gSss.rgb*(sar+arka);}
  #endif
  #endif
  `;
  const kod = C.lights_fragment_begin, bas = kod.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  if (bas < 0) throw new Error('three gölge kodu beklenen biçimde değil');
  C.lights_fragment_begin = kod.slice(0, bas) + `
  #if defined(RE_Direct) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  {DirectionalLight g0=directionalLights[0];getDirectionalLightInfo(g0,directLight);
  #ifdef KOSTIK
  directLight.color*=kostik(g0.direction);
  #endif
  #if defined(SSS) && NUM_DIR_LIGHT_SHADOWS > 1
  reflectedLight.directDiffuse+=yuzeyAlti(g0.color,g0.direction,geometryNormal,geometryViewDir)*BRDF_Lambert(material.diffuseColor);
  #endif
  if(receiveShadow)directLight.color*=gunesGolgesi();
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
  #elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )` + kod.slice(bas + '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'.length);
}
// k: kalite kademesi (kalite.js). golge 0 ise hiç harita yoktur; uzakG 0 ise yalnız aracı izleyen kademe vardır.
function gunesKur(sahne, S, yon, mx, mz, k) {
  const isik = (guc, boy, yar, der) => { const g = new THREE.DirectionalLight(S.gunes, guc); if (boy) { const c = g.shadow.camera; g.castShadow = true; g.shadow.mapSize.set(boy, boy); Object.assign(c, { left: -yar, right: yar, top: yar, bottom: -yar, near: 1, far: 1 + der }); c.updateProjectionMatrix(); } sahne.add(g, g.target); return g; };
  const yakin = isik(S.gunesG * (k.golge ? 1 : .8), k.golge, GOLGE.yakin, GOLGE.yakinDer); let uzak = null;
  yakin.shadow.bias = -.0004; yakin.shadow.normalBias = .04;
  if (k.uzakG) {
    uzak = isik(0, k.uzakG, GOLGE.uzak, GOLGE.uzakDer); uzak.shadow.bias = -.0006; uzak.shadow.normalBias = .35;
    uzak.target.position.set(mx, 0, mz); uzak.position.copy(uzak.target.position).addScaledVector(yon, 700); uzak.shadow.autoUpdate = false;
  }
  yakin.golgeKur = a => { yakin.shadow.radius = a ? S.gunesCap : 0; }; yakin.golgeKur(k.pcss);
  // Araçlar eklenmeden önce uzak haritayı bir kez çiz
  yakin.uzakCiz = ciz => { if (!uzak) return; uzak.shadow.needsUpdate = true; const rt = new THREE.WebGLRenderTarget(4, 4), k = new THREE.PerspectiveCamera(1, 1, .1, 1); k.position.set(mx, 900, mz); k.lookAt(mx, 2000, mz); const e = ciz.getRenderTarget(); ciz.setRenderTarget(rt); ciz.render(sahne, k); ciz.setRenderTarget(e); rt.dispose(); };
  yakin.uzak = uzak;
  yakin.sil = () => [yakin, uzak].forEach(g => g && g.shadow.map && g.shadow.map.dispose());
  return yakin;
}
