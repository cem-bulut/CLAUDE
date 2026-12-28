// Ekran uzayı ortam örtülmesi (SSAO): sahne derinliğinden, yarım çözünürlükte hesaplanır,
// Sahne doğrusal HDR hedefe çizilir; örtülme, sis ve parlama orada birleşir, ACES ton eşleme en sonda bir kez uygulanır.
// Örtülme derinliğe duyarlı bulanıklaştırılıp görüntüye çarpılır. Hacimsel sis (sis.js) de aynı derinliği ve süzgeci kullanır.
function ortulmeKur(ciz) {
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sahne = new THREE.Scene(), yuz = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); yuz.frustumCulled = false; sahne.add(yuz);
  const v2 = new THREE.Vector2(), vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const ortak = `varying vec2 u;uniform sampler2D der;uniform mat4 ters;uniform vec2 tam;
    vec3 konum(vec2 p){p=(floor(p/tam)+.5)*tam; // derinlik en yakın noktadan okunur; konum da o noktanınki olmalı
      vec4 q=ters*vec4(vec3(p,texture2D(der,p).r)*2.-1.,1.);return q.xyz/q.w;}`;
  const U = { der: { value: null }, ters: { value: null }, iz: { value: null }, px: { value: new THREE.Vector2() }, tam: { value: new THREE.Vector2() }, son: { value: 160 }, renk: { value: null }, ao: { value: null }, guc: { value: 1 }, yalniz: { value: 0 }, sis: { value: null }, sisVar: { value: 0 }, par: { value: null }, parG: { value: 0 }, poz: { value: 1 }, ton: { value: 1 } };
  const hesap = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: ortak + `uniform mat4 iz;uniform vec2 px;uniform float son;
    void main(){
      if(texture2D(der,u).r>=1.){gl_FragColor=vec4(1.);return;}
      vec3 P=konum(u);float z=-P.z;if(z>son){gl_FragColor=vec4(1.);return;}
      // yüzey normali: kenarlarda taşmasın diye iki komşudan derinliği yakın olan seçilir
      vec3 a=konum(u+vec2(px.x,0.))-P,b=P-konum(u-vec2(px.x,0.)),c=konum(u+vec2(0.,px.y))-P,d=P-konum(u-vec2(0.,px.y));
      vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
      const float R=1.7;float r=min(R*iz[1][1]*.5/z,.16),oran=px.x/px.y;if(r<px.y*1.5){gl_FragColor=vec4(1.);return;}
      vec2 g=floor(gl_FragCoord.xy);float don=mod(g.x+g.y*2.,4.)*.3927+mod(floor(g.x*.5)+g.y,4.)*1.5708,t=0.; // 4x4 karo deseni, bulanıklıkta kaybolur
      for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,w=float(i)*2.39996+don;
        vec2 q=u+vec2(cos(w)*oran,sin(w))*r*sqrt(k)*k;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)continue;
        vec3 v=konum(q)-P;float m=dot(v,v),f=max(0.,1.-m/(R*R));t+=f*f*max(0.,dot(v,N)-.035-z*.003)/sqrt(m+.004);}
      float o=clamp(1.-t/14.*5.5,0.,1.);gl_FragColor=vec4(vec3(mix(o,1.,smoothstep(son*.45,son,z))),1.);}` });
  const birles = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: ortak + `uniform sampler2D renk,ao,sis,par;uniform float parG,poz,ton;
    // ACES filmik eğrisi (S. Hill uydurması, three.js ile aynı): RRT + ODT, sRGB girişli
    vec3 aces(vec3 c){
      c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*(c/.6);
      c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
      return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
    uniform vec2 px;uniform float guc,yalniz,sisVar;
    void main(){
      float d=1.,o=1.;if(guc>0.||sisVar>0.)d=texture2D(der,u).r;vec4 s=vec4(0.);
      if(guc>0.&&d<1.||sisVar>0.){float z=-konum(u).z,t=0.,w=0.;
        for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 q=(floor(u/px-.5)+vec2(float(i),float(j))-.5)*px; // tam 4x4 karo: desen birebir sadeleşir
          float k=max(0.,1.-abs(-konum(q).z-z)/(.12+z*.03))+.0001;t+=texture2D(ao,q).r*k;if(sisVar>0.)s+=texture2D(sis,q)*k;w+=k;}
        o=d<1.&&guc>0.?t/w:1.;s/=w;}
      vec4 c=texture2D(renk,u);c.rgb=clamp(c.rgb,0.,64.);
      o=mix(1.,o*o,guc*clamp(c.a,0.,1.)); // ışık saçan yüzeyler (a<1) kararmasın
      vec3 r=c.rgb*mix(vec3(o),vec3(1.),vec3(.0,.02,.06));
      if(sisVar>0.)r=r*s.a+s.rgb;
      if(parG>0.)r+=texture2D(par,u).rgb*parG;
      r*=poz;r=ton>.5?aces(r):clamp(r,0.,1.);
      r=mix(r*12.92,1.055*pow(max(r,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,r));
      gl_FragColor=vec4(mix(r,vec3(o),yalniz)+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,1.);
    }` });
  const parla = parlamaKur(ciz), sisM = sisMalzeme(U, vs, ortak); let ana, yari, sisH;
  function hazirla(derin) {
    ciz.getDrawingBufferSize(v2); const w = v2.x, h = v2.y; if (ana && ana.width === w && ana.height === h && ana._d === derin) return;
    birak();
    ana = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType, depthTexture: derin ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null }); ana._d = derin;
    yari = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false }); sisH = new THREE.WebGLRenderTarget(yari.width, yari.height, { depthBuffer: false, type: THREE.HalfFloatType }); U.px.value.set(1 / yari.width, 1 / yari.height); U.tam.value.set(1 / w, 1 / h);
  }
  function birak() { if (!ana) return; if (ana.depthTexture) ana.depthTexture.dispose(); ana.dispose(); yari.dispose(); sisH.dispose(); ana = null; }
  return { U, birak,
    // aoVar: örtülme hesaplansın mı; sisKur: sahne çizildikten sonra sis değerlerini hazırlayan işlev (yoksa sis yok)
    ciz(s, k, son, aoVar = true, sisKur = null, parG = 0) {
      hazirla(!!(aoVar || sisKur)); ciz.setRenderTarget(ana);
      ciz.render(s, k); U.poz.value = ciz.toneMappingExposure; // three hedefe çizerken ton eşlemez: içerik doğrusal HDR
      U.der.value = ana.depthTexture; U.renk.value = ana.texture; U.ao.value = yari.texture; U.ters.value = k.projectionMatrixInverse; U.iz.value = k.projectionMatrix; U.son.value = son;
      U.guc.value = aoVar ? 1 : 0; U.sis.value = null; U.sisVar.value = 0; U.par.value = parG ? parla(ana) : null; U.parG.value = parG;
      if (aoVar) { yuz.material = hesap; ciz.setRenderTarget(yari); ciz.render(sahne, kam); }
      if (sisKur && sisKur(U)) { yuz.material = sisM; ciz.setRenderTarget(sisH); ciz.render(sahne, kam); U.sis.value = sisH.texture; U.sisVar.value = 1; }
      yuz.material = birles; ciz.setRenderTarget(null); ciz.render(sahne, kam);
    } };
}
