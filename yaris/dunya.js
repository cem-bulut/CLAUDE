// Sahne: gökyüzü, arazi, yol, dekor ve araç modelleri (THREE r160, genel değişken)
const TEMALAR = {
  kapadokya: { ust: 0x3f78b8, orta: 0xf3b58f, alt: 0xffd9b0, gunes: 0xffd2a0, gunesYon: [-.55, .34, -.5], gunesG: 4.3, gunesCap: .035, hemi: [0xffd9c4, 0x9a5f48, .55], sis: [0xf6c6a2, 200, 1050],
    toprak: [0xd99b72, 0xeec39c, 0xc47a58], kaya: 0xe6b48d, yamac: 34, bulut: .55, yildiz: 0, poz: 1.0, kontur: [.75, .3], hacim: [.0038, 7, 1.7, 0, .55], parla: .3 },
  yayla: { ust: 0x5b93b8, orta: 0xbcd6d6, alt: 0xe6eee6, gunes: 0xfff3d8, gunesYon: [.45, .62, .3], gunesG: 3.9, gunesCap: .06, hemi: [0xe2f0f2, 0x4a6a38, .6], sis: [0xd3e2dc, 110, 760],
    toprak: [0x5d9440, 0x86b04c, 0x41702f], kaya: 0x8a8f86, yamac: 52, bulut: .9, yildiz: 0, poz: .95, kontur: [.6, .25], hacim: [.0028, 9, 1.2, 0, 1.1], parla: .3 },
  istanbul: { ust: 0x0a1238, orta: 0x3a2d68, alt: 0xc2587a, gunes: 0xa9b8ff, gunesYon: [.5, .55, -.35], gunesG: 2.6, gunesCap: .045, hemi: [0x9aa2ec, 0x57405c, 1.5], sis: [0x573867, 210, 1150],
    toprak: [0x3f4a52, 0x4d5a5a, 0x353c4a], kaya: 0x555, yamac: 14, bulut: .35, yildiz: 1, poz: 1.3, kontur: [1.3, .5], hacim: [.003, 8, .4, 150, .5], parla: .5, deniz: -3 },
};

const GUR = gurultuKur(34), fbm = GUR.fbm, karma = (x, y) => { let h = Math.imul(Math.round(x * 16), 374761393) + Math.imul(Math.round(y * 16), 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const yumusak = (a, b, v) => { v = kis((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// Yüzey ayrıntısı: tek dikişsiz gürültü dokusunu dünya uzayında üç düzlemden ve üç ölçekte örnekler
let _gd; function gurultuDoku() { if (!_gd) { _gd = new THREE.DataTexture(GUR.doku(256), 256, 256); _gd.wrapS = _gd.wrapT = THREE.RepeatWrapping; _gd.magFilter = THREE.LinearFilter; _gd.minFilter = THREE.LinearMipmapLinearFilter; _gd.generateMipmaps = true; _gd.anisotropy = 4; _gd.needsUpdate = true; } return _gd; }
// renk: leke gücü, kabart: kabartma gücü, olcek: desenin metre cinsinden boyu
// puruz: lekelerin parlaklığa etkisi, su: 1 ise alçak lekelerde su birikintisi
function ayrinti(m, renk, kabart, olcek = 9, puruz = .3, su = 0) {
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
// Su: aynı doku iki yönde kayar, dalga eğimini verir
function suMat(renk) {
  const m = new THREE.MeshStandardMaterial({ color: renk, roughness: .16, metalness: .75 }), t = { value: 0 }; m.zaman = t;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { gDoku: { value: gurultuDoku() }, gT: t });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gP;').replace('#include <project_vertex>', '#include <project_vertex>\ngP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gP;uniform sampler2D gDoku;uniform float gT;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec2 e=texture2D(gDoku,gP.xz*.021+gT*vec2(.012,.006)).gb+texture2D(gDoku,gP.zx*.053-gT*vec2(.009,.015)).gb-1.;normal=normalize((viewMatrix*vec4(normalize(vec3(-e.x*.55,1.,-e.y*.55)),0.)).xyz);}`); };
  return m;
}

// Renkli parçaları tek geometride birleştirir (köşe rengiyle)
function parca(g, renk, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g = g.index ? g.toNonIndexed() : g; g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) { typeof renk === 'function' ? renk(k, g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : k.set(renk); k.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function birlestir(l) {
  const o = new THREE.BufferGeometry();
  for (const [ad, b] of [['position', 3], ['normal', 3], ['color', 3]]) {
    const d = new Float32Array(l.reduce((t, g) => t + g.attributes[ad].array.length, 0)); let u = 0;
    for (const g of l) { d.set(g.attributes[ad].array, u); u += g.attributes[ad].array.length; }
    o.setAttribute(ad, new THREE.BufferAttribute(d, b));
  }
  return o;
}
const kutu = (a, b, c) => new THREE.BoxGeometry(a, b, c), sil = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
function tuval(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/* ---------- Araç ---------- */
let aracGeo;
function aracGeolari() {
  if (aracGeo) return aracGeo;
  const cek = (s, w, b) => { const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -(w - 2 * b) / 2); g.rotateY(-Math.PI / 2); return g; };
  const G = new THREE.Shape(); G.moveTo(-2.08, .34); G.lineTo(-2.16, .72); G.quadraticCurveTo(-2.12, 1.0, -1.85, 1.03); G.lineTo(-1.2, 1.06); G.lineTo(.8, .98); G.quadraticCurveTo(1.75, .9, 2.05, .7); G.quadraticCurveTo(2.2, .55, 2.14, .3);
  G.lineTo(1.79, .3); G.absarc(1.32, .36, .47, 0, Math.PI, false); G.lineTo(.8, .26); G.lineTo(-.8, .26); G.absarc(-1.28, .36, .47, 0, Math.PI, false); G.closePath();
  const C = new THREE.Shape(); C.moveTo(-1.9, 1); C.quadraticCurveTo(-1.75, 1.4, -1.35, 1.52); C.lineTo(-.2, 1.54); C.quadraticCurveTo(.3, 1.45, .98, .96); C.closePath();
  const beyaz = 0xffffff, koyu = 0x15151a;
  const govde = birlestir([parca(cek(G, 1.86, .09), beyaz), parca(kutu(1.2, .07, 1.25), beyaz, 0, 1.55, -.78),
    parca(kutu(.09, .5, .1), beyaz, .62, 1.27, .3, -.85), parca(kutu(.09, .5, .1), beyaz, -.62, 1.27, .3, -.85), // ön direk
    parca(kutu(1.95, .06, .42), beyaz, 0, 1.62, -1.95, -.12), parca(kutu(.06, .4, .4), beyaz, .97, 1.52, -1.95), parca(kutu(.06, .4, .4), beyaz, -.97, 1.52, -1.95),
    parca(kutu(.24, .15, .16), beyaz, 1.02, 1.12, .52), parca(kutu(.24, .15, .16), beyaz, -1.02, 1.12, .52),
    parca(kutu(.5, .1, .55), beyaz, 0, 1.0, 1.05, .1)]);
  const ek = birlestir([parca(cek(C, 1.5, .1), 0x10161f), parca(kutu(1.94, .1, 1.7), koyu, 0, .27, 0), parca(kutu(1.75, .2, .16), koyu, 0, .36, 2.1), parca(kutu(1.6, .22, .14), koyu, 0, .36, -2.1),
    parca(kutu(.9, .14, .06), koyu, 0, .62, 2.13), parca(kutu(.42, .74, .03), 0xf6f2ea, 0, 1.07, 1.05, -1.45), parca(kutu(.36, .02, 2), 0xf6f2ea, .32, 1.59, -.78 + .3), 
    parca(sil(.07, .07, .2), 0x888888, .55, .32, -2.2, Math.PI / 2), parca(sil(.07, .07, .2), 0x888888, .38, .32, -2.2, Math.PI / 2),
    parca(kutu(.05, .5, .6), koyu, .62, 1.5, -1.95), parca(kutu(.05, .5, .6), koyu, -.62, 1.5, -1.95),
    parca(kutu(.02, .42, .62), 0xf6f2ea, .935, .72, -.1), parca(kutu(.02, .42, .62), 0xf6f2ea, -.935, .72, -.1)]);
  const far = birlestir([parca(kutu(.42, .15, .1), beyaz, .62, .74, 2.02), parca(kutu(.42, .15, .1), beyaz, -.62, .74, 2.02)]);
  const stop = birlestir([parca(kutu(.5, .13, .06), beyaz, .6, .82, -2.14), parca(kutu(.5, .13, .06), beyaz, -.6, .82, -2.14)]);
  const jant = []; for (let i = 0; i < 5; i++) { const g = parca(kutu(.06, .27, .09), 0xe9e4da, 0, .14, 0); g.rotateX(i * Math.PI * .4); g.translate(.13, 0, 0); jant.push(g); const h = g.clone(); h.translate(-.26, 0, 0); jant.push(h); }
  const teker = birlestir([parca(sil(.36, .36, .27, 20), 0x17171b, 0, 0, 0, 0, 0, Math.PI / 2), parca(sil(.25, .25, .275, 16), 0x3c3c44, 0, 0, 0, 0, 0, Math.PI / 2), ...jant]);
  [govde, ek].forEach(yumusakNormal); return aracGeo = { govde, ek, far, stop, teker };
}
function aracModeli(renk, no) {
  const G = aracGeolari(), g = new THREE.Group(), kasa = new THREE.Group(); g.rotation.order = 'YXZ';
  const boya = konturla(kaporta(new THREE.MeshStandardMaterial({ color: renk, metalness: .25, roughness: .28, envMapIntensity: 1.1 })), 2.2, 4, true);
  const m2 = konturla(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .2, roughness: .32 }), 1.6, 4, true);
  const stop = new THREE.MeshStandardMaterial({ color: 0x660808, emissive: 0xff0804, emissiveIntensity: .8 });
  const far = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1 });
  for (const [a, b] of [[G.govde, boya], [G.ek, m2], [G.far, far], [G.stop, stop]]) { const m = new THREE.Mesh(a, b); m.castShadow = true; kasa.add(m); }
  const nt = tuval(64, 64, c => { c.fillStyle = '#f6f2ea'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#1b1720'; c.font = '900 52px Arial'; c.textAlign = 'center'; c.fillText(no, 32, 51); });
  for (const y of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.58, .4), new THREE.MeshStandardMaterial({ map: nt, roughness: .5 })); p.position.set(.95 * y, .72, -.1); p.rotation.y = y * Math.PI / 2; kasa.add(p); }
  g.add(kasa);
  const tm = konturla(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), .5, 4), tek = [];
  for (const [x, z] of [[.84, 1.32], [-.84, 1.32], [.84, -1.28], [-.84, -1.28]]) { const h = new THREE.Group(), t = new THREE.Mesh(G.teker, tm); t.castShadow = true; h.position.set(x, .36, z); h.add(t); g.add(h); tek.push(h); }
  // nitro alevi
  const alev = new THREE.Mesh(new THREE.ConeGeometry(.14, 1.3, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.65), isiyan(new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: .8, depthWrite: false })));
  alev.position.set(.46, .32, -2.25); alev.visible = false; g.add(alev);
  // temas gölgesi: aracın altındaki yumuşak karartı
  const temas = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: temasDoku(), color: 0x000000, transparent: true, opacity: .72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); temas.position.y = .045; g.add(temas);
  return { g, kasa, tek, stop, alev, boya, temas };
}

/* ---------- Dünya ---------- */
function dunyaKur(T, ciz) {
  const id = T.def.id, S = TEMALAR[id], R = rastgele(id.length * 77 + 5), sahne = new THREE.Scene(), canli = [], w = T.w;
  const gyon = new THREE.Vector3(...S.gunesYon).normalize(), renk = h => new THREE.Color(h);
  sahne.fog = new THREE.Fog(S.sis[0], S.sis[1], S.sis[2]);
  // Gökyüzü
  const gokMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ust: { value: renk(S.ust) }, orta: { value: renk(S.orta) }, alt: { value: renk(S.sis[0]) }, gc: { value: renk(S.gunes) }, gy: { value: gyon }, bul: { value: S.bulut }, yil: { value: S.yildiz }, t: { value: 0 } },
    vertexShader: 'varying vec3 y;void main(){y=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 y;uniform vec3 ust,orta,alt,gc,gy;uniform float bul,yil,t;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    float fb(vec2 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*9.)*.08;}
    void main(){vec3 d=normalize(y);float e=max(d.y,0.),isi=0.;vec3 c=mix(alt,orta,smoothstep(0.,.16,e));c=mix(c,ust,smoothstep(.1,.62,e));
    float s=max(dot(d,gy),0.);c+=gc*(pow(s,6.)*.16+pow(s,60.)*.35)+gc*smoothstep(.9988,.9993,s)*2.5;isi=smoothstep(.9988,.9993,s)*4.;
    if(d.y>.02){vec2 p=d.xz/(d.y+.16);float b=smoothstep(.62-bul*.18,.86,fb(p*1.5+t*.006));float ic=fb(p*1.5+gy.xz*.12+t*.006);
    vec3 bc=mix(gc*1.05,mix(orta,ust,.35),smoothstep(.45,.85,ic));c=mix(c,bc,b*.8*smoothstep(.02,.14,d.y));isi*=1.-b*.8;
    vec2 q=d.xz/(d.y+.4)*70.;float st=step(.985,h(floor(q)))*smoothstep(.35,.0,length(fract(q)-.5));c+=yil*st*(1.-b)*smoothstep(.08,.4,d.y)*.9;isi+=yil*st*(1.-b)*smoothstep(.08,.4,d.y)*.5;}
    gl_FragColor=vec4(c,1./(1.+isi));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const gok = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), gokMat); gok.frustumCulled = false; gok.renderOrder = -1;
  { const es = new THREE.Scene(), p = new THREE.PMREMGenerator(ciz); es.add(gok); const tm = ciz.toneMapping;
    if (S.yildiz) { // gece: yansımalarda görünsün diye ufka lamba ve pencere ışıkları diz
      const Q = rastgele(12), g = kutu(1, 1, 1), m = [0xffb45e, 0xffd99a, 0xff7a4a, 0xbfd4ff, 0xff5a86].map(r => new THREE.MeshBasicMaterial({ color: new THREE.Color(r).multiplyScalar(9), fog: false }));
      for (let i = 0; i < 150; i++) { const a = Q() * 6.283, h = 60 + Q() * Q() * 420, k = new THREE.Mesh(g, m[Q() * 5 | 0]); k.position.set(Math.cos(a) * 1000, h, Math.sin(a) * 1000); k.scale.set(26, 26 + Q() * 60, 26); es.add(k); }
    }
    const rt = p.fromScene(es, 0, 1, 3000); ciz.toneMapping = tm; sahne.environment = rt.texture; p.dispose(); }
  sahne.add(gok); canli.push((t, kam) => { gok.position.copy(kam.position); gokMat.uniforms.t.value = t; });
  sahne.add(new THREE.HemisphereLight(S.hemi[0], S.hemi[1], S.hemi[2]));
  const gunes = gunesKur(sahne, S, gyon, (Math.min(...T.x) + Math.max(...T.x)) / 2, (Math.min(...T.z) + Math.max(...T.z)) / 2);

  // Arazi
  const toprakMat = ayrinti(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: .35 }), id === 'istanbul' ? .5 : .62, id === 'yayla' ? 1.5 : 1.1, id === 'yayla' ? 6 : 11);
  const orx = (Math.min(...T.x) + Math.max(...T.x)) / 2, orz = (Math.min(...T.z) + Math.max(...T.z)) / 2, yar = 640;
  const yakin = (x, z) => { let b = 1e12, k = 0; for (let i = 0; i < T.n; i++) { const a = T.x[i] - x, c = T.z[i] - z, q = a * a + c * c; if (q < b) { b = q; k = i; } } return [Math.sqrt(b), k]; };
  const tepe = (x, z) => {
    const f = GUR.bukulu(x / 150 + 40, z / 150 + 40), kenar = yumusak(330, 620, Math.hypot(x - orx, z - orz));
    if (id === 'istanbul') return -14 * yumusak(20, 90, z - (Math.min(...T.z) * -0 + 420)) - 16 * yumusak(40, 110, -z) + f * S.yamac * yumusak(-10, 60, z) * (1 - yumusak(380, 440, z)) - 3 * yumusak(360, 460, Math.abs(x)) ;
    if (id === 'kapadokya') return Math.floor(f * 7 + .0) / 7 * S.yamac * .55 + f * S.yamac * .6 - 4 + kenar * (20 + 130 * GUR.sirt(x / 210, z / 210));
    return f * S.yamac + kenar * (10 + 230 * GUR.sirt(x / 260, z / 260));
  };
  // Yayla gölü ve dere geçişi: yolun en alçak noktasına (T.su) göre yerleşir
  const su = T.su && (() => { const { i } = T.su, d = w + 48, x = T.x[i] - T.tz[i] * d, z = T.z[i] + T.tx[i] * d; return { x, z, y: T.y[i] - 3.1, R: 30, gx: T.x[i], gz: T.z[i], gy: T.su.y }; })();
  const golU = (x, z) => { const a = Math.atan2(z - su.z, x - su.x); return Math.hypot(x - su.x, z - su.z) / (su.R * (1 + .13 * Math.sin(a * 2 + 1) + .07 * Math.sin(a * 5))); };
  const zemin0 = (x, z, y) => { const [D, i] = y, ry = T.y[i], e = yumusak(w + 9, w + 75, D); return D < w + 6 ? ry - .9 : (ry - .25) * (1 - e) + Math.max(tepe(x, z), ry * .3 - 20) * e; };
  const zemin = (x, z, y = yakin(x, z)) => { const h = zemin0(x, z, y); if (!su) return h; const u = golU(x, z); if (u > 2) return h; const dip = u < 1 ? su.y - 2.5 * (1 - u * u) ** .8 - .02 : su.y + (u - 1) * 3; return h + (dip - h) * yumusak(1.9, .95, u) * yumusak(w + 8, w + 14, y[0]); };
  const [c1, c2, c3] = S.toprak.map(renk), kr = renk(S.kaya), gc = new THREE.Color();
  const zrenk = (k, x, z, y, dik) => { const f = GUR.bukulu(x / 34, z / 34, .7, 4); k.copy(c1).lerp(c2, yumusak(.42, .66, f)).lerp(c3, yumusak(.5, .3, f) * .8).lerp(kr, dik);
    if (id === 'kapadokya') k.lerp(gc.set(Math.floor(y / 2.6) % 2 ? 0xf2d3b3 : 0xd08562), .28 + dik * .4); return k.multiplyScalar(.93 + karma(x, z) * .12); };
  {
    const N = 210, g = new THREE.PlaneGeometry(yar * 2, yar * 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + orx, z = p.getZ(i) + orz; p.setXYZ(i, x, zemin(x, z), z); }
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) zrenk(k, p.getX(i), p.getZ(i), p.getY(i), yumusak(.86, .6, g.attributes.normal.getY(i))).toArray(c, i * 3);
    if (su) for (let i = 0; i < p.count; i++) { const u = golU(p.getX(i), p.getZ(i)); if (u < 1.25) { k.fromArray(c, i * 3).lerp(gc.set(0xc9b98c).lerp(kr, fbm(p.getX(i) / 5, p.getZ(i) / 5) * .6), yumusak(1.25, 1, u)).toArray(c, i * 3); } } // kumlu, çakıllı dip
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, toprakMat); m.receiveShadow = true; sahne.add(m);
  }
  // Şerit üretici: her örnekte (yanal, yükseklik) noktalarından yüzey
  const serit = (kes, mat, o = {}) => {
    const n = T.n, m = kes.length, P = new Float32Array((n + 1) * m * 3), U = new Float32Array((n + 1) * m * 2), C = o.renk && new Float32Array((n + 1) * m * 3), I = [], k = new THREE.Color();
    for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) {
      const q = i % n, a = (i * m + j), d = kes[j][0], x = T.x[q] - T.tz[q] * d, z = T.z[q] + T.tx[q] * d, y = T.y[q] + kes[j][1];
      P.set([x, y, z], a * 3); U.set([kes[j][2] ?? j / (m - 1), i * T.ds / (o.boy || 12)], a * 2); if (C) o.renk(k, x, z, y).toArray(C, a * 3);
      if (i < n && j < m - 1 && (!o.sart || o.sart(q))) I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals(); const M = new THREE.Mesh(g, mat); M.receiveShadow = true; sahne.add(M); return M;
  };
  const lambalar = [], aynasiz = []; // yansımada çizilmeyenler (yol ve üstündeki ince katmanlar)
  const cift = THREE.DoubleSide, gece = id === 'istanbul';
  const yolDoku = tuval(512, 512, (c, a) => {
    c.fillStyle = gece ? '#3a3b48' : '#5a5659'; c.fillRect(0, 0, a, a);
    for (let i = 0; i < 9000; i++) { const v = R(); c.fillStyle = v > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; c.fillRect(R() * a, R() * a, 1 + R() * 2, 1 + R() * 3); }
    for (const x of [.27, .4, .6, .73]) { const g = c.createLinearGradient((x - .06) * a, 0, (x + .06) * a, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, a, a); }
    c.fillStyle = '#f3eee2'; c.fillRect(a * .035, 0, a * .014, a); c.fillRect(a * .951, 0, a * .014, a); c.fillRect(a * .4935, 0, a * .013, a * .45);
  }); yolDoku.wrapS = yolDoku.wrapT = THREE.RepeatWrapping;
  const yol = serit([[-w, 0], [0, .06], [w, 0]], puruzlu(kabart(ayrinti(new THREE.MeshStandardMaterial({ map: yolDoku, roughness: gece ? .42 : .85, metalness: gece ? .15 : 0, side: cift, envMapIntensity: gece ? 1 : .5 }), .42, gece ? .12 : .3, 5, .22, gece ? 1 : 0), KABARTMA.asfalt(GUR), gece ? .8 : 1.1), PURUZ.asfalt(GUR), gece ? .55 : 1));
  for (const y of [-1, 1]) serit([[y * w, -.02], [y * (w + 3), -.05], [y * (w + 5.5), -.05], [y * (w + 9), -1.1]], toprakMat, { renk: (k, x, z, q) => zrenk(k, x, z, q, 0) });
  // Bordür: virajlarda kırmızı-beyaz
  const bd = tuval(8, 64, (c) => { c.fillStyle = '#f5f0e6'; c.fillRect(0, 0, 8, 64); c.fillStyle = '#d8322a'; c.fillRect(0, 0, 8, 32); }); bd.wrapT = THREE.RepeatWrapping;
  const vir = i => { for (let j = -5; j < 6; j++) if (Math.abs(T.k[mod(i + j, T.n)]) > .011) return true; return false; };
  const bdm = puruzlu(kabart(new THREE.MeshStandardMaterial({ map: bd, roughness: .7, side: cift }), KABARTMA.bordur(), .8), PURUZ.bordur(GUR));
  for (const y of [-1, 1]) serit([[y * (w - .1), .01], [y * (w + .5), .1], [y * (w + 1.1), .0]], bdm, { boy: 4, sart: vir });
  // Bariyer
  const bar = tuval(8, 32, c => { const g = c.createLinearGradient(0, 0, 8, 0); g.addColorStop(0, '#8f949c'); g.addColorStop(.5, '#eef0f2'); g.addColorStop(1, '#8f949c'); c.fillStyle = g; c.fillRect(0, 0, 8, 32); }); bar.wrapT = THREE.RepeatWrapping;
  const bm = puruzlu(kabart(new THREE.MeshStandardMaterial({ map: bar, roughness: .38, metalness: .55, side: cift }), KABARTMA.bariyer(), .9), PURUZ.bariyer(GUR));
  for (const y of [-1, 1]) serit([[y * (w + 4.7), .45], [y * (w + 4.6), .62], [y * (w + 4.7), .85]], bm).castShadow = true;

  // Dekor yardımcıları
  KONTUR.gKonGok.value.set(S.orta).lerp(renk(S.ust), .35).multiplyScalar(S.kontur[0]); KONTUR.gKonAlt.value.set(S.alt).multiplyScalar(S.kontur[0] * .8); KONTUR.gKonGun.value = S.kontur[1];
  const vm = konturla(ayrinti(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, envMapIntensity: .5 }), id === 'kapadokya' ? .55 : .4, id === 'kapadokya' ? 1.3 : .8, 5), .9, 3.6), o = new THREE.Object3D();
  const canliMat = (leke, renk, mesafe, sarma, guc, ek) => konturla(gecirgen(ayrinti(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .5, ...ek }), leke, .8, 5), renk, mesafe, sarma, guc), .8, 3.6);
  const cokla = (g, l, m = vm, golge = true) => { if (!l.length) return; const M = new THREE.InstancedMesh(g, m, l.length); l.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(0, q[3] || 0, 0); const s = q[4] || 1; Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); M.setMatrixAt(i, o.matrix); if (q[5]) M.setColorAt(i, gc.set(q[5])); }); M.castShadow = golge; M.receiveShadow = true; M.frustumCulled = false; sahne.add(M); return M; };
  const dolu = [], sac = (n, pay, maks, f, ara = 0) => { let d = 0; for (let q = 0; q < n * 12 && d < n; q++) { const x = orx + (R() * 2 - 1) * 470, z = orz + (R() * 2 - 1) * 470, y = yakin(x, z); if (y[0] < w + pay || y[0] > maks) continue; if (ara && dolu.some(u => Math.hypot(u[0] - x, u[1] - z) < ara + u[2])) continue; const h = zemin(x, z, y); if (S.deniz != null && h < S.deniz + 1.5) continue; if (su && golU(x, z) < 1.06) continue; if (ara) dolu.push([x, z, ara]); f(x, h, z, y); d++; } };
  const nok = (i, d, dy = 0) => { i = mod(i, T.n); return [T.x[i] - T.tz[i] * d, T.y[i] + dy, T.z[i] + T.tx[i] * d, Math.atan2(T.tx[i], T.tz[i])]; };
  { const l = []; for (let i = 0; i < T.n; i += 2) l.push(nok(i, w + 4.75), nok(i, -w - 4.75)); cokla(parca(kutu(.14, 1.1, .14), 0x6f737a, 0, .3, 0), l, vm, false); }
  // Viraj okları (dış kenarda)
  { const ok = tuval(128, 128, c => { c.fillStyle = '#d8322a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#fff'; c.lineWidth = 26; c.beginPath(); c.moveTo(44, 16); c.lineTo(86, 64); c.lineTo(44, 112); c.stroke(); });
    const sag = [], sol = []; for (let i = 0; i < T.n; i += 4) { const k = T.k[i]; if (Math.abs(k) > .02) { const q = nok(i, -Math.sign(k) * (w + 5.6), 1.5); q[3] += Math.PI; (k > 0 ? sag : sol).push(q); } }
    const m = new THREE.MeshStandardMaterial({ map: ok, roughness: .6, emissive: 0xffffff, emissiveMap: ok, emissiveIntensity: gece ? .7 : .15, side: cift }), g = new THREE.PlaneGeometry(1.7, 1.7), h = g.clone(); h.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = 1 - v; });
    cokla(g, sag, m); cokla(h, sol, m); }
  // Başlangıç: damalı çizgi ve kemer
  { const dm = tuval(256, 32, c => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#141218' : '#f7f3ea'; c.fillRect(x * 16, y * 16, 16, 16); } });
    const a = Math.atan2(T.tx[0], T.tz[0]), g = new THREE.Group(); g.position.set(T.x[0], T.y[0], T.z[0]); g.rotation.y = a;
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: dm, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4 })); c.position.y = .075; aynasiz.push(c); c.receiveShadow = true;
    const yz = tuval(1024, 128, (c, A, B) => { c.fillStyle = '#d8322a'; c.fillRect(0, 0, A, B); c.fillStyle = '#fff'; c.font = 'italic 900 88px "Saira Extra Condensed", "Arial Narrow", Arial'; c.textAlign = 'center'; c.fillText('ANADOLU RALLİSİ', A / 2, 95); for (const x of [0, A - 128]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#141218' : '#f7f3ea'; c.fillRect(x + i * 32, j * 32, 32, 32); } });
    const kr2 = new THREE.MeshStandardMaterial({ color: 0xd8322a, roughness: .5 }), af = new THREE.MeshStandardMaterial({ map: yz, roughness: .6, emissive: 0xffffff, emissiveMap: yz, emissiveIntensity: gece ? .8 : .1 });
    const ust = new THREE.Mesh(kutu(w * 2 + 9, 2.4, .8), [kr2, kr2, kr2, kr2, af, af]); ust.position.y = 7; g.add(c, ust);
    for (const y of [-1, 1]) { const d = new THREE.Mesh(sil(.45, .6, 8, 14), kr2); d.position.set(y * (w + 4), 3.4, 0); g.add(d); }
    g.traverse(q => { if (q.isMesh && q !== c) q.castShadow = true; }); sahne.add(g); }
  // Hız şeritleri
  { const t = tuval(128, 256, (c) => { c.fillStyle = '#0fb5c9'; c.fillRect(0, 0, 128, 256); c.strokeStyle = '#f4ffff'; c.lineWidth = 20; for (let y = -10; y < 256; y += 64) { c.beginPath(); c.moveTo(14, y + 56); c.lineTo(64, y + 18); c.lineTo(114, y + 56); c.stroke(); } }); t.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .7, polygonOffset: true, polygonOffsetFactor: -4 });
    for (const p of T.pedler) { const q = nok(p.i, p.d, .09), g = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 7).rotateX(-Math.PI / 2).rotateY(Math.PI), m); g.rotation.order = 'YXZ'; g.rotation.set(-Math.atan(T.egim[p.i]), q[3], 0); g.position.set(q[0], q[1], q[2]); sahne.add(g); }
    canli.push(z => { t.offset.y = -z * 1.4 % 1; }); }

  if (id === 'kapadokya') {
    const katman = (a, b) => (k, x, y) => { k.set(a).lerp(gc.set(b), .5 + .5 * Math.sin(y * 2.3 + Math.sin(x) * .4)); };
    const baca = (pr, sr, sy) => { const g = new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(...q)), 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + .13 * Math.sin(a * 3 + y * .5) + .07 * Math.sin(a * 5 - y); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } g.computeVertexNormals();
      const pen = []; for (let i = 0; i < 5; i++) { const a = R() * 6.28, y = 1.5 + R() * 4, r = 2.9 - y * .22; pen.push(parca(kutu(.5, .8, .3), 0x5a3326, 0, y, r + .1, 0, 0, 0).rotateY(a)); }
      return birlestir([parca(g, katman(0xf0cba4, 0xdc9f78)), ...pen, parca(new THREE.SphereGeometry(sr, 10, 7).scale(1, .62, 1), 0x7a4a3c, .1, sy, 0), parca(new THREE.ConeGeometry(sr * .85, sr * 1.3, 10), 0x8a5745, .1, sy + sr * .75, 0)]); };
    const V = [baca([[3.4, -2], [3, 0], [2.4, 3], [1.5, 6.5], [.9, 9], [.7, 10]], 1.9, 10.4), baca([[3.8, -2], [3.2, 1], [2.6, 4], [1.9, 6], [1.2, 7.6]], 2.3, 8.2), baca([[2.6, -2], [2.3, 1], [1.8, 5], [1.1, 9], [.7, 12.5]], 1.5, 12.9)], L = [[], [], []];
    sac(230, 11, 150, (x, y, z) => { const n = 1 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const X = x + (R() - .5) * 11, Z = z + (R() - .5) * 11, D = yakin(X, Z); if (D[0] > w + 10) L[R() * 3 | 0].push([X, zemin(X, Z, D) - .4, Z, R() * 6, .6 + R() * R() * 1.5]); } }, 5);
    V.forEach((g, i) => cokla(g, L[i]));
    const cali = [], ot = parca(new THREE.IcosahedronGeometry(1, 1).scale(1, .7, 1), (k, x, y) => k.set(0x8a8a4a).lerp(gc.set(0xc2a85c), y * .5 + .4)); sac(420, 5.6, 90, (x, y, z) => cali.push([x, y + .1, z, R() * 6, .4 + R() * .9])); cokla(ot, cali, canliMat(.4, 0xe8c860, .5, .4, 1.3));
    // Balonlar
    const br = [[0xd8322a, 0xf7efe0], [0x1f4fa8, 0xf5b83d], [0x0f9aa8, 0xf7efe0], [0xf08a24, 0x7c2050], [0x7c2050, 0xf5b83d], [0xf5b83d, 0xd8322a]];
    br.forEach(([a, b], t) => {
      const p = []; p.push(new THREE.Vector2(1, 0), new THREE.Vector2(2.6, 2.2)); for (let i = 0; i <= 16; i++) { const q = -.62 + i / 16 * (Math.PI / 2 + .62); p.push(new THREE.Vector2(Math.max(.02, Math.cos(q) * 6.3), 8.4 + Math.sin(q) * 6.6)); }
      const g = birlestir([parca(new THREE.LatheGeometry(p, 24), (k, x, y, z) => k.set(Math.floor((Math.atan2(z, x) + 3.15) / 6.3 * 12 + (y > 11 ? 1 : 0)) % 2 ? a : b))]), sepet = birlestir([parca(kutu(1.7, 1.2, 1.7), 0x7a4a2a, 0, -2.6, 0), ...[-1, 1].flatMap(i => [-1, 1].map(j => parca(sil(.04, .04, 2.4, 4), 0x333333, i * .8, -1, j * .8)))]);
      const l = []; for (let i = 0; i < 4; i++) { const n = nok(R() * T.n | 0, (R() > .5 ? 1 : -1) * (35 + R() * 130)); l.push([n[0], n[1] + 26 + R() * 62, n[2], R() * 6, .9 + R() * .6]); }
      const M = cokla(g, l, canliMat(.16, 0xffb878, 6, .35, 1.05, { side: cift, roughness: .7 }), false), M2 = cokla(sepet, l, vm, false); M.material.emissive = renk(0xff8a50); M.material.emissiveIntensity = .06;
      canli.push(z => { M.position.set(Math.sin(z * .05 + t) * 9, Math.sin(z * .13 + t * 2) * 2.4, Math.cos(z * .04 + t) * 9); M2.position.copy(M.position); });
    });
  }
  if (id === 'yayla') {
    const cam = a => birlestir([parca(sil(.22, .34, 2, 7), 0x5b3d28, 0, .8, 0), ...[0, 1, 2, 3].map(i => parca(new THREE.ConeGeometry(2.3 - i * .48, 2.9 - i * .25, 9), (k, x, y) => k.set(a).lerp(gc.set(0x9dbb5a), kis((y - 1 - i * 1.6) * .12 + .1, 0, .4)), Math.sin(i * 2) * .08, 2.6 + i * 1.65, 0, 0, i))]);
    const A = [], B = []; sac(1100, 8, 230, (x, y, z) => { if (fbm(x / 80, z / 80, 3) > .45) (R() > .5 ? A : B).push([x, y - .2, z, R() * 6, .75 + R() * .95]); }); const igne = canliMat(.4, 0xc4ea4c, .9, .45, 2.2); cokla(cam(0x2d5b38), A, igne); cokla(cam(0x3c6e3c), B, igne);
    const catı = (w2, h, d) => { const s = new THREE.Shape(); s.moveTo(-w2, 0); s.lineTo(0, h); s.lineTo(w2, 0); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
    const ev = birlestir([parca(kutu(6, 2.4, 7), 0x9a948a, 0, .2, 0), parca(kutu(6.2, 2.8, 7.2), (k, x, y) => k.set(Math.floor(y * 3.2) % 2 ? 0x8a5a36 : 0x744827), 0, 2.8, 0), parca(catı(4.3, 2.5, 8.6), 0xb0442f, 0, 4.1, 0), ...[-1.7, 1.7].flatMap(x => [3.62, -3.62].map(z => parca(kutu(1.1, 1.2, .08), 0xffe9b0, x, 3, z))), ...[-2, 0, 2].flatMap(z => [3.12, -3.12].map(x => parca(kutu(.08, 1.1, 1), 0xffe9b0, x, 3, z))), parca(kutu(.8, 1.8, .8), 0x77736c, 1.6, 6, -1.5)]);
    const E = []; sac(34, 15, 80, (x, y, z, q) => E.push([x, y + .3, z, Math.atan2(T.tx[q[1]], T.tz[q[1]]) + (R() > .5 ? 1.57 : 0) + R() * .3, .9 + R() * .4]), 11); cokla(ev, E);
    const koyun = birlestir([parca(new THREE.IcosahedronGeometry(.62, 1).scale(.85, .8, 1.2), 0xf3eee2, 0, .85, 0), parca(new THREE.IcosahedronGeometry(.27, 1).scale(.8, 1, 1.2), 0x2c2724, 0, 1.12, .85), ...[-.25, .25].flatMap(x => [-.35, .35].map(z => parca(sil(.07, .06, .5, 5), 0x2c2724, x, .25, z)))]);
    const K = []; sac(34, 7, 45, (x, y, z) => { for (let i = 0; i < 6; i++) { const X = x + (R() - .5) * 9, Z = z + (R() - .5) * 9, D = yakin(X, Z); if (D[0] > w + 7 && !(golU(X, Z) < 1.06)) K.push([X, zemin(X, Z, D) - .05, Z, R() * 6, .9 + R() * .3]); } }); cokla(koyun, K, canliMat(.15, 0xffdcb8, .3, .6, 1.2));
    const C = []; sac(1500, 5.7, 32, (x, y, z) => C.push([x, y, z, R() * 6, .5 + R() * .7, [0xf6d64a, 0xffffff, 0xd76aa8, 0xe85c3c][R() * 4 | 0]])); cokla(birlestir([parca(new THREE.IcosahedronGeometry(.2, 0), 0xffffff, 0, .55, 0), parca(new THREE.IcosahedronGeometry(.16, 0), 0xffffff, .4, .42, .2), parca(new THREE.IcosahedronGeometry(.17, 0), 0xffffff, -.3, .4, -.3)]), C, canliMat(.1, 0xffe0a0, 1, .5, 1.8), false);
    if (su) {
      const yuzey = (geo, der, mat) => { const p = geo.attributes.position, d = new Float32Array(p.count); for (let i = 0; i < p.count; i++) d[i] = der(p.getX(i), p.getZ(i)); geo.setAttribute('derinlik', new THREE.BufferAttribute(d, 1)); const m = new THREE.Mesh(geo, mat); m.renderOrder = 1; m.receiveShadow = false; sahne.add(m); return m; };
      yuzey(new THREE.PlaneGeometry(92, 92, 46, 46).rotateX(-Math.PI / 2).translate(su.x, su.y, su.z), (x, z) => golU(x, z) < 1.4 ? su.y - zemin(x, z) : 0, suYuzeyi(0x0c5a62, 7.5, .13, .3, .15));
      // dere: yol ekseni boyunca düz su yüzeyi; derinlik yolun kendi çukurundan gelir
      const n = 14, L = w + 4.4, P = [], D = [], I = []; for (let q = -n; q <= n; q++) for (let j = 0; j <= 16; j++) { const i = mod(T.su.i + q, T.n), d = -L + j * L / 8, y = T.y[i] + (Math.abs(d) < w ? .06 * (1 - Math.abs(d) / w) : -.05); P.push(T.x[i] - T.tz[i] * d, su.gy, T.z[i] + T.tx[i] * d); D.push(Math.min(su.gy - y, (L - Math.abs(d)) * .4)); if (q < n && j < 16) { const a = (q + n) * 17 + j; I.push(a, a + 1, a + 17, a + 1, a + 18, a + 17); } }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dg.setAttribute('derinlik', new THREE.Float32BufferAttribute(D, 1)); dg.setIndex(I); dg.computeVertexNormals(); const dm = suYuzeyi(0x1c7c80, 4.2, .1, 0, .8); dm.side = cift; const dy = new THREE.Mesh(dg, dm); dy.renderOrder = 1; sahne.add(dy);
      KOSTIK.gGol.value.set(su.x, su.y, su.z, su.R * 1.35); KOSTIK.gGec.value.set(su.gx, su.gy, su.gz, 30); KOSTIK.gGecN.value.set(-T.tz[T.su.i], T.tx[T.su.i], w + 4.6); sahne.traverse(q => { if (q.material && q.material._kab) sualti(q.material); });
      const kt = []; for (let i = 0; i < 46; i++) { const a = R() * 6.283, u = .45 + R() * .75, x = su.x + Math.cos(a) * su.R * u, z = su.z + Math.sin(a) * su.R * u, D = yakin(x, z); if (D[0] > w + 7) kt.push([x, zemin(x, z, D) + .05, z, R() * 6, [.4 + R() * 1.1, .3 + R() * .8, .4 + R() * 1.1]]); } cokla(parca(new THREE.DodecahedronGeometry(1, 0), 0xa59f90), kt);
    }
    const tas = []; sac(150, 7, 160, (x, y, z) => tas.push([x, y, z, R() * 6, [.6 + R() * 2, .5 + R() * 1.4, .6 + R() * 2]])); cokla(parca(new THREE.DodecahedronGeometry(1, 0), 0x8d928a), tas);
  }
  if (gece) {
    const su = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2), suMat(0x1b2a58)); su.position.set(orx, S.deniz, orz); sahne.add(su); canli.push(z => { su.material.zaman.value = z; });
    // Pencereli binalar: her boy için ayrı doku tekrarı
    for (let t = 0; t < 7; t++) {
      const gx = 9 + t % 3 * 3, gy = 9 + t * 4.5, gz = 9 + t % 2 * 4, kr3 = [0x8a6a72, 0x6a6e90, 0x9a7a62, 0x5c6488, 0x7c5a78, 0x8c8088, 0x5a6a8c][t];
      const kat = Math.round(gy / 3), sut = 5, dk = isik => tuval(sut * 20, kat * 24, (c, A, B) => { const Q = rastgele(t * 9 + 3); c.fillStyle = isik ? '#000' : '#fff'; c.fillRect(0, 0, A, B); for (let x = 0; x < sut; x++) for (let y = 0; y < kat; y++) { const v = Q(), y2 = Q(); c.fillStyle = v < .5 ? ['#ffcf7a', '#ffe3ae', '#ffb45e', '#cfe0ff'][y2 * 4 | 0] : isik ? '#000' : '#23243c'; c.fillRect(x * 20 + 5, y * 24 + 6, 10, 13); } });
      const b = puruzlu(kabart(new THREE.MeshStandardMaterial({ map: dk(0), color: kr3, emissive: 0xffffff, emissiveMap: dk(1), emissiveIntensity: .95, roughness: .7 }), KABARTMA.bina(kat, sut, GUR), 1), PURUZ.bina(kat, sut, GUR)), ct = new THREE.MeshStandardMaterial({ color: 0x6a3a38, roughness: .9 }), l = [];
      sac(t < 3 ? 50 : 26, 9 + Math.max(gx, gz) * .75, 150, (x, y, z, q) => l.push([x, y + gy / 2 - 1.5, z, Math.atan2(T.tx[q[1]], T.tz[q[1]])]), Math.max(gx, gz) * .62);
      const g = kutu(gx, gy, gz); const M = cokla(g, l, b); if (M) M.material = [b, b, ct, ct, b, b];
    }
    // Camiler
    const cami = birlestir([parca(kutu(26, 11, 26), 0xc9b8b4, 0, 4, 0), parca(new THREE.SphereGeometry(10, 24, 12, 0, 6.3, 0, 1.57), 0x7f8aa6, 0, 12, 0), parca(sil(10.3, 10.6, 3, 24), 0xd6c6c0, 0, 11, 0), parca(sil(.1, .2, 3, 5), 0xffd070, 0, 23, 0),
      ...[0, 1, 2, 3].flatMap(i => { const a = i * 1.571; return [parca(new THREE.SphereGeometry(6, 18, 9, 0, 6.3, 0, 1.57), 0x7f8aa6, Math.cos(a) * 9, 9.4, Math.sin(a) * 9), ...[[1.1, 1.3, 34, 15], [1.7, 1.4, 1, 21], [1.6, 1.3, 1, 28]].map(q => parca(sil(q[0], q[1], q[2], 10), 0xe4d8d0, Math.cos(a + .785) * 20, q[3], Math.sin(a + .785) * 20)), parca(new THREE.ConeGeometry(1.25, 7, 10), 0x7f8aa6, Math.cos(a + .785) * 20, 35.5, Math.sin(a + .785) * 20)]; })]);
    const cm = vm.clone(); cm.emissive = renk(0xffb070); cm.emissiveIntensity = .2;
    const cl = []; for (const [u, d] of [[.2, -75], [.55, -70], [.86, 72]]) { let en = null; for (let q = 0; q < 60; q++) { const n = nok((u * T.n | 0) + q * 3, d), D = yakin(n[0], n[2])[0]; if (!en || D > en[1]) en = [n, D]; } if (en[1] > w + 30) cl.push([en[0][0], zemin(en[0][0], en[0][2]) - 1, en[0][2], .6, .85]); }
    cokla(cami, cl, cm);
    // Boğaz köprüsü
    const kop = [parca(kutu(9, 1.4, 760), 0x8088a8, 0, 34, 0)], isk = [];
    for (const z of [-200, 200]) { for (const x of [-5.5, 5.5]) kop.push(parca(kutu(3, 100, 4), 0xb0b4cc, x, 46, z)); for (const y of [92, 66]) kop.push(parca(kutu(12, 4, 3.4), 0xb0b4cc, 0, y, z)); }
    for (let z = -380; z <= 380; z += 8) { const u = Math.abs(z) <= 200 ? (z / 200) ** 2 : 1 - (Math.abs(z) - 200) / 180, y = 37 + 57 * u; for (const x of [-5, 5]) { isk.push([x, y, z]); if (z % 16 === 0) kop.push(parca(kutu(.25, y - 34, .25), 0x9aa0c0, x, (y + 34) / 2, z)); } isk.push([0, 36, z]); }
    const kg = new THREE.Group(), km2 = vm.clone(); km2.emissive = renk(0x5a50d0); km2.emissiveIntensity = .35; km2.fog = false; kg.add(new THREE.Mesh(birlestir(kop), km2));
    const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute(isk.flat(), 3)); const im = isiyan(new THREE.PointsMaterial({ color: 0xff6a8a, size: 5, sizeAttenuation: true, fog: false, transparent: true, map: isikDoku(), depthWrite: false })); kg.add(new THREE.Points(ig, im));
    kg.position.set(orx + 60, 0, -330); kg.rotation.y = 1.25; sahne.add(kg); canli.push(z => im.color.setHSL(.93 + .1 * Math.sin(z * .25), 1, .68));
    // Sokak lambaları ve yola düşen ışık
    const L = [], H = [], P = []; for (let i = 0, y = 1; i < T.n; i += 9, y = -y) { const n = nok(i, y * (w + 5.3)); if (y < 0) n[3] += Math.PI; L.push(n); const h = nok(i, y * (w + 2.3)); H.push(h[0], h[1] + 7.5, h[2]); lambalar.push(new THREE.Vector3(h[0], h[1] + 7.5, h[2])); const p = nok(i, y * (w * .45), .1); P.push(p); }
    cokla(birlestir([parca(sil(.09, .15, 7.8, 7), 0x3a3d50, 0, 3.7, 0), parca(kutu(3.2, .1, .1), 0x3a3d50, 1.5, 7.6, 0), parca(kutu(1, .12, .35), 0xffe0a8, 3, 7.55, 0)]), L);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(H, 3)); sahne.add(new THREE.Points(hg, isiyan(new THREE.PointsMaterial({ color: 0xffc478, size: 5.5, map: isikDoku(), transparent: true, depthWrite: false }))));
    const havuz = cokla(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), P, isiyan(new THREE.MeshBasicMaterial({ map: isikDoku(), color: 0x8c6238, transparent: true, depthWrite: false }), false), false); havuz.receiveShadow = false; aynasiz.push(havuz);
    const ag = []; sac(260, 6.5, 60, (x, y, z) => ag.push([x, y - .2, z, R() * 6, .7 + R() * .6]), 1.5); cokla(birlestir([parca(sil(.2, .3, 2.6, 6), 0x4a3a34, 0, 1.2, 0), parca(new THREE.IcosahedronGeometry(1.9, 1), 0x3f6a4c, 0, 3.8, 0), parca(new THREE.IcosahedronGeometry(1.3, 1), 0x4c7a54, .9, 4.7, .4)]), ag, canliMat(.4, 0xb6e46a, .8, .45, 1.8));
  }
  gunes.uzakCiz(ciz);
  aynasiz.push(yol); if (!su) { KOSTIK.gGol.value.y = KOSTIK.gGec.value.y = -999; }
  const sisYer = sisZemini(T, zemin, S.deniz ?? -1e3);
  return { su, sisYer, lambalar, aynasiz, sahne, gunes, gyon, S, gece, guncelle: (t, kam) => canli.forEach(f => f(t, kam)),
    yokEt() { sahne.traverse(q => { if (q.geometry && !Object.values(aracGeo || {}).includes(q.geometry)) q.geometry.dispose(); if (q.material) [].concat(q.material).forEach(m => { m.map && m.map !== _isik && m.map !== _temas && m.map.dispose(); m._nm && m._nm.dispose(); m._rm && m._rm.dispose(); m.dispose(); }); }); sahne.environment && sahne.environment.dispose(); sisYer.doku.dispose(); gunes.sil(); } };
}
let _temas; function temasDoku() { return _temas ||= tuval(96, 160, (c, w, h) => { const d = c.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.max(0, Math.abs(x / w - .5) * 3.1 - .55), dz = Math.max(0, Math.abs(y / h - .5) * 5.6 - 1.75), u = Math.max(0, 1 - Math.hypot(dx, dz) / .95); d.data[(y * w + x) * 4 + 3] = 255 * u * u * (3 - 2 * u); } c.putImageData(d, 0, 0); }); }
let _isik; function isikDoku() { return _isik ||= tuval(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }); }

/* ---------- Parçacıklar ve lastik izi ---------- */
function efektKur() {
  const N = 700, P = new Float32Array(N * 3), C = new Float32Array(N * 4), B = new Float32Array(N), h = [], g = new THREE.BufferGeometry(); let s = 0;
  for (let i = 0; i < N; i++) h.push({ o: 0 });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('renk', new THREE.BufferAttribute(C, 4)); g.setAttribute('boy', new THREE.BufferAttribute(B, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { olc: { value: 600 } }, vertexShader: 'attribute vec4 renk;attribute float boy;varying vec4 r;uniform float olc;void main(){r=renk;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(boy*olc/-p.z,260.);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec4 r;void main(){float d=length(gl_PointCoord-.5)*2.;float a=r.a*(1.-smoothstep(.25,1.,d));if(a<.01)discard;gl_FragColor=vec4(r.rgb,a);\n#include <colorspace_fragment>\n}' });
  const nokta = new THREE.Points(g, m); nokta.frustumCulled = false; const k = new THREE.Color();
  const Q = 900, ip = new Float32Array(Q * 18), ig = new THREE.BufferGeometry(); let iz = 0; ig.setAttribute('position', new THREE.BufferAttribute(ip, 3));
  const izler = new THREE.Mesh(ig, new THREE.MeshBasicMaterial({ color: 0x0c0a0c, transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); izler.frustumCulled = false;
  return { nokta, izler, m,
    at(x, y, z, vx, vy, vz, renk, boy, omur, buyu = 1, a = .5, yer = 0) { const q = h[s]; s = (s + 1) % N; k.set(renk); Object.assign(q, { o: omur, t: omur, x, y, z, vx, vy, vz, r: k.r, g: k.g, b: k.b, boy, buyu, a, yer }); },
    iz(a, b) { ip.set([a[0], a[1], a[2], a[3], a[1], a[4], b[0], b[1], b[2], b[0], b[1], b[2], a[3], a[1], a[4], b[3], b[1], b[4]], iz * 18); iz = (iz + 1) % Q; ig.attributes.position.needsUpdate = true; },
    adim(dt) { for (let i = 0; i < N; i++) { const q = h[i]; if (q.o <= 0) { B[i] = 0; C[i * 4 + 3] = 0; continue; } q.o -= dt; q.vy -= q.yer * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const u = Math.max(0, q.o / q.t); P.set([q.x, q.y, q.z], i * 3); C.set([q.r, q.g, q.b, q.a * u], i * 4); B[i] = q.boy * (1 + (1 - u) * q.buyu); } for (const a in g.attributes) g.attributes[a].needsUpdate = true; },
    sil() { h.forEach(q => q.o = 0); ip.fill(0); ig.attributes.position.needsUpdate = true; } };
}
