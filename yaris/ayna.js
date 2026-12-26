// Düzlemsel yansıma: sahne, yolun aracın altındaki düzlemine göre aynalanmış kamerayla yarım çözünürlükte çizilir.
// Yol eğri bir yüzey olduğundan düzlemden ve araçtan uzaklaştıkça yansıma ortam haritasına karışır (bkz. AYNA_KOD).
const AYNA = { gAyna: { value: null }, gAynaM: { value: new THREE.Matrix4() }, gAynaN: { value: new THREE.Vector4(0, 1, 0, 0) }, gAynaO: { value: new THREE.Vector3() }, gAynaG: { value: 0 } };
const AYNA_BAS = `
  #ifdef AYNA
  uniform sampler2D gAyna;uniform mat4 gAynaM;uniform vec4 gAynaN;uniform vec3 gAynaO;uniform float gAynaG;
  #endif`;
// gSu: birikinti maskesi (0..1), dokuda parlaklık haritasıyla birlikte hesaplanır
const AYNA_KOD = `#include <lights_fragment_end>
  #if defined(AYNA) && defined(PURUZ)
  if(gAynaG>0.){
    float sap=abs(dot(gAynaN.xyz,gP)+gAynaN.w),guv=gAynaG*(1.-smoothstep(.5,2.6,sap))*(1.-smoothstep(70.,150.,distance(gP,gAynaO)));
    if(guv>.01){
      vec4 q=gAynaM*vec4(gP,1.);vec2 p=q.xy/q.w;
      vec3 sap3=inverseTransformDirection(normal,viewMatrix)-gAynaN.xyz;p+=sap3.xz*mix(.035,.012,gSu); // dalga ve asfalt kabartısı yansımayı büker
      float yay=mix(.05,.0025,gSu),lod=mix(3.2,0.,gSu);vec3 r=vec3(0.); // nemli asfaltta dikey uzayan ışık izleri
      for(int i=0;i<5;i++)r+=min(texture2D(gAyna,p+vec2(0.,(float(i)-2.)*yay*.5),lod).rgb,vec3(6.));r*=.2;
      float f=.04+.96*pow(1.-saturate(dot(normal,geometryViewDir)),5.);
      reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,r*f*mix(.75,1.25,gSu),guv*mix(.6,1.,gSu));
    }
  }
  #endif`;
function aynaKur(ciz) {
  const k = new THREE.PerspectiveCamera(), n = new THREE.Vector3(), o = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Matrix4(), pl = new THREE.Plane(), c4 = new THREE.Vector4(), q = new THREE.Vector4(), v2 = new THREE.Vector2(); let rt;
  return {
    kapat() { AYNA.gAynaG.value = 0; },
    // o: düzlem noktası, n: düzlem normali; gizle: aynada çizilmeyecek nesneler
    ciz(sahne, kam, x, y, z, nx, ny, nz, gizle) {
      ciz.getDrawingBufferSize(v2); const w = Math.max(2, v2.x >> 1), h = Math.max(2, v2.y >> 1);
      if (!rt || rt.width !== w || rt.height !== h) { rt && rt.dispose(); rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); AYNA.gAyna.value = rt.texture; }
      n.set(nx, ny, nz).normalize(); o.set(x, y, z); kam.updateMatrixWorld();
      const yansit = p => p.addScaledVector(n, -2 * (p.dot(n) - o.dot(n)));
      a.setFromMatrixPosition(kam.matrixWorld); if (a.dot(n) - o.dot(n) < .05) { AYNA.gAynaG.value = 0; return; }
      b.set(0, 0, -1).transformDirection(kam.matrixWorld).add(a); yansit(a); yansit(b);
      k.up.set(0, 1, 0).transformDirection(kam.matrixWorld).reflect(n); k.position.copy(a); k.lookAt(b); k.near = kam.near; k.far = kam.far; k.updateMatrixWorld(); k.projectionMatrix.copy(kam.projectionMatrix);
      // yatay çevrilen görüntü: dünya konumundan ayna dokusuna
      AYNA.gAynaM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
      // yakın kırpma düzlemini ayna düzlemine yatır: yolun altındakiler görüntüye girmesin
      pl.setFromNormalAndCoplanarPoint(n, o).applyMatrix4(k.matrixWorldInverse); c4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = k.projectionMatrix.elements;
      q.set((Math.sign(c4.x) + e[8]) / e[0], (Math.sign(c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c4.multiplyScalar(2 / c4.dot(q)); e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1; e[14] = c4.w; k.projectionMatrixInverse.copy(k.projectionMatrix).invert();
      const eski = gizle.map(g => g.visible), sg = ciz.shadowMap.autoUpdate; gizle.forEach(g => g.visible = false); ciz.shadowMap.autoUpdate = false;
      ciz.setRenderTarget(rt); ciz.clear(); ciz.render(sahne, k); ciz.setRenderTarget(null);
      ciz.shadowMap.autoUpdate = sg; gizle.forEach((g, i) => g.visible = eski[i]);
      AYNA.gAynaN.value.set(n.x, n.y, n.z, -o.dot(n)); AYNA.gAynaO.value.copy(o); AYNA.gAynaG.value = 1;
    },
  };
}
