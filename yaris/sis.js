// Hacimsel sis: kameradan yüzeye uzanan ışın adım adım yürünür; her adımda sis yoğunluğu ile
// güneşin gölge haritaları okunur (ışık huzmeleri buradan doğar). ortulme.js yarım çözünürlükte çizer,
// derinliğe duyarlı süzer ve görüntüye bindirir. Çıktı: rgb eklenen ışık, a geçen ışık oranı.
const SIS_LAMBA = 10, SIS_FAR = 6;
function sisMalzeme(U, vs, ortak) {
  const v3 = n => Array.from({ length: n }, () => new THREE.Vector3());
  Object.assign(U, { gm0: { value: null }, gm1: { value: null }, gM0: { value: new THREE.Matrix4() }, gM1: { value: new THREE.Matrix4() }, dunyaM: { value: null }, gYon: { value: new THREE.Vector3() }, gRenk: { value: new THREE.Color() }, oRenk: { value: new THREE.Color() },
    sisA: { value: new THREE.Vector4() }, yer: { value: null }, yerA: { value: new THREE.Vector4() }, gur: { value: null }, sz: { value: 0 }, lamba: { value: v3(SIS_LAMBA) }, lSay: { value: 0 }, farP: { value: v3(SIS_FAR) }, farY: { value: v3(SIS_FAR) }, fSay: { value: 0 } });
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: ortak + `
    #include <packing>
    uniform sampler2D gm0,gm1,yer,gur;uniform mat4 gM0,gM1,dunyaM;uniform vec3 gYon,gRenk,oRenk,lamba[${SIS_LAMBA}],farP[${SIS_FAR}],farY[${SIS_FAR}];uniform vec4 sisA,yerA;uniform float sz;uniform int lSay,fSay;
    // sisA: x yoğunluk (1/m), y katman kalınlığı (m), z güneş payı, w lamba payı. yerA: xy köşe, zw 1/boy
    float yog(vec3 p){
      float h=p.y-texture2D(yer,(p.xz-yerA.xy)*yerA.zw).r;
      float a=texture2D(gur,p.xz*.011+vec2(sz*.004,p.y*.013)).r,b=texture2D(gur,p.zx*.037+vec2(p.y*.03,sz*.011)).r;
      return sisA.x*exp(-max(h,0.)/sisA.y)*smoothstep(.34,.66,a*.65+b*.35)*2.;}
    float gun(vec3 p){
      vec3 a=(gM0*vec4(p,1.)).xyz;vec2 k=abs(a.xy-.5);
      if(max(k.x,k.y)<.48&&a.z>0.&&a.z<1.)return step(a.z-.0006,unpackRGBAToDepth(texture2D(gm0,a.xy)));
      a=(gM1*vec4(p,1.)).xyz;k=abs(a.xy-.5);
      return max(k.x,k.y)<.5&&a.z<1.?step(a.z-.0008,unpackRGBAToDepth(texture2D(gm1,a.xy))):1.;}
    void main(){
      vec3 o=dunyaM[3].xyz,q=(dunyaM*vec4(konum(u),1.)).xyz-o;float uz=length(q),D=min(uz,240.);vec3 d=q/uz;
      vec2 g=floor(gl_FragCoord.xy);float j=(mod(g.x+g.y*2.,4.)*4.+mod(floor(g.x*.5)*2.+g.y,4.)+.5)/16.; // 4x4 karo, süzgeçte kaybolur
      float m=dot(d,gYon),faz=.3+min(.7*.51/pow(1.49-1.4*m,1.5)*.6,1.9); // ileri saçılma: güneşe bakınca parlar
      float T=1.,son=0.,top=0.;vec3 S=vec3(0.);
      for(int i=0;i<26;i++){
        float s=(float(i)+j)/26.,t=D*pow(s,1.7),dt=D*(pow(float(i+1)/26.,1.7)-pow(float(i)/26.,1.7));
        vec3 p=o+d*t;float y=yog(p),k=exp(-y*dt);vec3 L=oRenk+gRenk*(gun(p)*faz*sisA.z);
        for(int f=0;f<${SIS_FAR};f++){if(f>=fSay)break;vec3 v=p-farP[f];float n=dot(v,farY[f]);if(n<0.||n>45.)continue;float r=length(v-farY[f]*n)/(.55+n*.2);L+=vec3(1.,.93,.75)*exp(-r*r*2.)*17./(1.+n*.16)*(1.-n/45.);}
        S+=T*(1.-k)*L;T*=k;top+=y*dt;}
      // sokak lambaları: ışın boyunca 1/r² saçılmanın kapalı çözümü, aşağı bakan külahla
      float ort=top/max(D,1.);
      for(int i=0;i<${SIS_LAMBA};i++){if(i>=lSay)break;vec3 v=lamba[i]-o;float tc=dot(v,d);vec3 n=o+d*clamp(tc,0.,D)-lamba[i];float e=length(n),h=sqrt(max(0.,dot(v,v)-tc*tc)+.12);
        float kul=.05+smoothstep(.72,.93,-n.y/max(e,.01));S+=vec3(1.,.66,.3)*sisA.w*kul*(atan((D-tc)/h)+atan(tc/h))/h*max(ort,sisA.x*.3)*exp(-e*.09)*exp(-max(tc,0.)*.008);}
      gl_FragColor=vec4(S,T);}` });
}
// Zemin yüksekliği dokusu: sis tabakası araziyi izler, çukurlarda birikir
function sisZemini(T, zemin, taban) {
  const N = 96, k = 140, x0 = Math.min(...T.x) - k, z0 = Math.min(...T.z) - k, en = Math.max(...T.x) + k - x0, boy = Math.max(...T.z) + k - z0, v = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v[j * N + i] = THREE.DataUtils.toHalfFloat(Math.max(taban, zemin(x0 + (i + .5) / N * en, z0 + (j + .5) / N * boy)));
  const d = new THREE.DataTexture(v, N, N, THREE.RedFormat, THREE.HalfFloatType); d.magFilter = d.minFilter = THREE.LinearFilter; d.needsUpdate = true;
  return { doku: d, a: new THREE.Vector4(x0, z0, 1 / en, 1 / boy) };
}
// Her karede: gölge haritaları, en yakın lambalar, araç farları
function sisGuncelle(U, dunya, kam, zaman, araclar) {
  const S = dunya.S, g = dunya.gunes, z = dunya.sisYer; if (!g.shadow.map || !g.uzak.shadow.map) return false;
  U.gm0.value = g.shadow.map.texture; U.gm1.value = g.uzak.shadow.map.texture; U.gM0.value = g.shadow.matrix; U.gM1.value = g.uzak.shadow.matrix; U.dunyaM.value = kam.matrixWorld; U.gYon.value.copy(dunya.gyon);
  U.gRenk.value.set(S.gunes).convertLinearToSRGB(); U.oRenk.value.set(S.sis[0]).convertLinearToSRGB().multiplyScalar(S.hacim[4]); U.sisA.value.fromArray(S.hacim); U.yer.value = z.doku; U.yerA.value = z.a; U.gur.value = gurultuDoku(); U.sz.value = zaman;
  const p = kam.position, l = dunya.lambalar.map(q => [q, q.distanceToSquared(p)]).filter(q => q[1] < 170 * 170).sort((a, b) => a[1] - b[1]).slice(0, SIS_LAMBA); l.forEach((q, i) => U.lamba.value[i].copy(q[0])); U.lSay.value = l.length;
  let n = 0; if (dunya.gece) for (const a of araclar) { if (n >= SIS_FAR) break; const m = a.m.kasa.matrixWorld; U.farP.value[n].set(0, .74, 2.1).applyMatrix4(m); U.farY.value[n++].set(0, -.05, 1).transformDirection(m); } U.fSay.value = n;
  return true;
}
