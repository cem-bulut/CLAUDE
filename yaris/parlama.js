// Işıyan yüzey parlaması (emissive bloom). Opak malzemeler saydamlık kanalına ışıma şiddetini yazar: a = 1/(1+L).
// Böylece beyaz boya ya da gündüz göğü değil, yalnızca gerçekten ışık saçan yüzeyler parlar.
// Tuval doğrudan çizildiğinde a<1 kalabilir; canvas'ın zemini bu yüzden siyahtır (rengi değiştirmez).
{ const C = THREE.ShaderChunk, a = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'; if (!C.opaque_fragment.includes(a)) throw new Error('parlama: opaque_fragment beklenen biçimde değil');
  C.opaque_fragment = C.opaque_fragment.replace(a, a + `
  #if defined(OPAQUE) && defined(STANDARD)
  gl_FragColor.a=1./(1.+max(0.,max(totalEmissiveRadiance.r,max(totalEmissiveRadiance.g,totalEmissiveRadiance.b))-.38));
  #endif`); }
// Toplamalı karışan ışıklar (alev, lamba hâlesi): renk eklenir, maske ışıma yönüne çekilir. isir=false: maskeye dokunmaz
function isiyan(m, isir = true) { Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: isir ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor }); return m; }

function parlamaKur(ciz) {
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sahne = new THREE.Scene(), yuz = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); yuz.frustumCulled = false; sahne.add(yuz);
  const U = { t: { value: null }, alt: { value: null }, px: { value: new THREE.Vector2() } }, KAT = 6, bas = 'varying vec2 u;uniform sampler2D t,alt;uniform vec2 px;';
  const mal = (fs, ek) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: bas + fs, depthTest: false, depthWrite: false, toneMapped: false, ...ek });
  // 1) ışıyanları ayır: renk tonu görüntüden, şiddet maskeden
  const sec = mal(`vec4 o(vec2 p){vec4 c=texture2D(t,p);float m=1.-c.a,L=min(m/(1.02-m),5.);vec3 k=clamp(c.rgb,0.,64.);return vec4(k/max(max(k.r,max(k.g,k.b)),.02)*L,1.);}
    void main(){vec2 h=px*.5;gl_FragColor=(o(u+h)+o(u-h)+o(u+vec2(h.x,-h.y))+o(u+vec2(-h.x,h.y)))*.25;}`);
  // 2) küçülterek bulanıklaştır, 3) büyütürken katları topla
  const kucult = mal('void main(){vec4 s=texture2D(t,u)*4.;for(int i=0;i<4;i++){vec2 k=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);s+=texture2D(t,u+k*px)*3.;}gl_FragColor=s/16.;}');
  const buyut = mal(`void main(){vec4 s=texture2D(alt,u)*4.;s+=(texture2D(alt,u+vec2(px.x,0.))+texture2D(alt,u-vec2(px.x,0.))+texture2D(alt,u+vec2(0.,px.y))+texture2D(alt,u-vec2(0.,px.y)))*2.;
    s+=texture2D(alt,u+px)+texture2D(alt,u-px)+texture2D(alt,u+vec2(px.x,-px.y))+texture2D(alt,u+vec2(-px.x,px.y));gl_FragColor=texture2D(t,u)+s/16.*1.05;}`);
  let A = [], B = [], gw, gh;
  const hedef = (w, h) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType });
  const gec = (m, rt, t, w, h, alt = null) => { yuz.material = m; U.t.value = t; U.alt.value = alt; U.px.value.set(1 / w, 1 / h); ciz.setRenderTarget(rt); ciz.render(sahne, kam); };
  return (kaynak) => { // kaynak: ana hedef; dönen: yarım çözünürlükte parlama dokusu
    const w = kaynak.width, h = kaynak.height;
    if (w !== gw || h !== gh) { [...A, ...B].forEach(r => r.dispose()); A = []; B = []; for (let i = 0; i < KAT; i++) { const x = Math.max(2, w >> i + 1), y = Math.max(2, h >> i + 1); A.push(hedef(x, y)); if (i < KAT - 1) B.push(hedef(x, y)); } gw = w; gh = h; }
    gec(sec, A[0], kaynak.texture, w, h);
    for (let i = 1; i < KAT; i++) gec(kucult, A[i], A[i - 1].texture, A[i - 1].width, A[i - 1].height);
    for (let i = KAT - 2; i >= 0; i--) { const q = i === KAT - 2 ? A[KAT - 1] : B[i + 1]; gec(buyut, B[i], A[i].texture, q.width, q.height, q.texture); }
    return B[0].texture;
  };
}
