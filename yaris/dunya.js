// Dünya kurucu: il kaydı + tema + kalite kademesinden sahneyi üretir. Üreteç işlevidir (function*):
// her aşamadan sonra yükleme oranını verir, böylece yükleme ekranı donmaz.
const TEPE = { // arazi biçimleri: f 0..1 bükülmüş gürültü, S tema
  dag: (f, S) => f * S.yamac,
  dalga: (f, S) => (f - .25) * S.yamac,
  teras: (f, S) => Math.floor(f * 7) / 7 * S.yamac * .55 + f * S.yamac * .6 - 4,
};
const KULELI = ['istanbul', 'ankara', 'izmir', 'kocaeli']; // gökdelen yalnız bu şehirlerde
function* dunyaUret(T, il, ciz) {
  const k = Kalite.k, S = temaKur(il), R = rastgele(il.plaka * 77 + 5), sahne = new THREE.Scene(), canli = [], w = T.w, gece = S.gece, pbr = k.pbr;
  const gyon = new THREE.Vector3(...S.gunesYon).normalize(), renk = h => new THREE.Color(h), gc = new THREE.Color(), atik = [];
  const gorus = Math.min(S.sis[2] * k.gorus, 1500); sahne.fog = new THREE.Fog(S.sis[0], S.sis[1] * k.gorus, gorus);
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
  const gok = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), gokMat); gok.frustumCulled = false; gok.renderOrder = -1; let ortam = null, hazirGok = null, kupRt = null, ortRt = null;
  const gokPisir = () => { // bağlam geri gelince yeniden çağrılır
    gok.material = gokMat; gok.position.set(0, 0, 0);
    const es = new THREE.Scene(), tm = ciz.toneMapping; es.add(gok); ciz.toneMapping = THREE.NoToneMapping;
    if (pbr) {
      const p = new THREE.PMREMGenerator(ciz);
      if (S.yildiz) { // gece: yansımalarda görünsün diye ufka lamba ve pencere ışıkları diz
        const Q = rastgele(12), g = kutu(1, 1, 1), m = [0xffb45e, 0xffd99a, 0xff7a4a, 0xbfd4ff, 0xff5a86].map(r => new THREE.MeshBasicMaterial({ color: new THREE.Color(r).multiplyScalar(9), fog: false }));
        for (let i = 0; i < 150; i++) { const a = Q() * 6.283, h = 60 + Q() * Q() * 420, q = new THREE.Mesh(g, m[Q() * 5 | 0]); q.position.set(Math.cos(a) * 1000, h, Math.sin(a) * 1000); q.scale.set(26, 26 + Q() * 60, 26); es.add(q); } atik.push(g, ...m);
      }
      if (ortRt) ortRt.dispose(); ortRt = p.fromScene(es, 0, 1, 3000); sahne.environment = ortRt.texture; p.dispose();
    }
    if (k.gokHazir) { // bulut gürültüsünü bir kez küp dokuya çiz: her karede hesaplanmasın
      const rt = kupRt = kupRt || new THREE.WebGLCubeRenderTarget(Kalite.kademe ? 512 : 256, { type: Kalite.hdrVar ? THREE.HalfFloatType : THREE.UnsignedByteType }), kk = new THREE.CubeCamera(1, 4000, rt), t2 = new THREE.Scene(); t2.add(gok); kk.update(ciz, t2); ortam = rt.texture;
      gok.material = hazirGok = hazirGok || new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { k: { value: ortam } }, vertexShader: 'varying vec3 y;void main(){y=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec3 y;uniform samplerCube k;void main(){gl_FragColor=vec4(textureCube(k,vec3(-y.x,y.y,y.z)).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    }
    ciz.toneMapping = tm; sahne.add(gok);
  };
  gokPisir(); canli.push((t, kam) => { gok.position.copy(kam.position); gokMat.uniforms.t.value = t; });
  sahne.add(new THREE.HemisphereLight(S.hemi[0], S.hemi[1], S.hemi[2] * (pbr ? 1 : 1.75)));
  const ax = Math.min(...T.x), bx = Math.max(...T.x), az = Math.min(...T.z), bz = Math.max(...T.z), orx = (ax + bx) / 2, orz = (az + bz) / 2, yar = 640;
  const gunes = gunesKur(sahne, S, gyon, orx, orz, k), kapsar = serpmeKur(sahne, orx - yar, orz - yar, yar * 2, k.golge ? GOLGE.yakin * 1.2 : 12);
  yield .12;

  /* Arazi */
  const yakin = enYakinKur(T, orx, orz, yar), toprakMat = ayrinti(malzeme({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: .35 }), S.leke, S.kabart, S.olcek);
  // Kıyı: yolun -z yanındaki sınırı izleyen kıyı çizgisi; ötesi deniz ya da göl
  const altY = Math.min(...T.y), KN = 64, kiyi = il.kiyi ? new Float32Array(KN + 1).fill(1e9) : null; let deniz = null;
  if (kiyi) {
    deniz = altY - 3; for (let i = 0; i < T.n; i++) for (let j = 0; j <= KN; j++) { const x = orx - yar + j / KN * yar * 2, d = Math.abs(T.x[i] - x); if (d < 90) kiyi[j] = Math.min(kiyi[j], T.z[i] + d * .25); }
    for (let j = 0; j <= KN; j++) kiyi[j] = Math.min(kiyi[j] === 1e9 ? az + 60 : kiyi[j], az + 150) - w - 34; for (let g = 0; g < 6; g++) for (let j = 1; j < KN; j++) kiyi[j] = Math.min(kiyi[j], (kiyi[j - 1] + kiyi[j] * 2 + kiyi[j + 1]) / 4);
  }
  const kiyiZ = x => { const u = kis((x - orx + yar) / (yar * 2), 0, .9999) * KN, j = u | 0; return kiyi[j] + (kiyi[j + 1] - kiyi[j]) * (u - j) + (GUR.fbm(x / 60, 3.3, 3) - .5) * 26; };
  const bicim = TEPE[S.bicim] || TEPE.dalga, tepe = (x, z) => {
    const f = GUR.bukulu(x / 150 + 40 + il.plaka * 3.7, z / 150 + 40), kn = yumusak(330, 620, Math.hypot(x - orx, z - orz)); let h = bicim(f, S) + altY * .6 + kn * (10 + S.kenar * GUR.sirt(x / 240 + il.plaka, z / 240));
    if (kiyi) { const u = z - kiyiZ(x); h = Math.max(h, deniz + 2.2); h = deniz - 9 + (h - deniz + 9) * yumusak(-16, 46, u); if (u > 46) h = Math.max(h, deniz + 2); }
    return h; };
  // Dere geçişi ve yanındaki göl: yolun en alçak noktasına (T.su) göre yerleşir
  const su = T.su && (() => { const { i } = T.su, d = w + 48, x = T.x[i] - T.tz[i] * d, z = T.z[i] + T.tx[i] * d; return { x, z, y: T.y[i] - 3.1, R: 30, gx: T.x[i], gz: T.z[i], gy: T.su.y, gol: yakin(x, z)[0] > w + 34 }; })();
  const golU = (x, z) => { const a = Math.atan2(z - su.z, x - su.x); return Math.hypot(x - su.x, z - su.z) / (su.R * (1 + .13 * Math.sin(a * 2 + 1) + .07 * Math.sin(a * 5))); };
  const simge = simgeYeri(T, il, yakin, w, orx, orz, su, kiyi && kiyiZ, S), tabanlar = simge ? [simge] : [];
  const zemin0 = (x, z, y) => { const [D, i] = y, ry = T.y[i], e = yumusak(w + 9, w + 75, D); if (D < w + 6) return ry - .9; let h = (ry - .25) * (1 - e) + Math.max(tepe(x, z), ry * .3 - 20) * e;
    for (const t of tabanlar) { const u = Math.hypot(x - t.x, z - t.z); if (u < t.r * 1.7) h += (t.y - h) * yumusak(t.r * 1.7, t.r * 1.02, u) * yumusak(w + 6, w + 12, D); } return h; };
  const zemin = (x, z, y = yakin(x, z)) => { const h = zemin0(x, z, y); if (!su || !su.gol) return h; const u = golU(x, z); if (u > 2) return h; const dip = u < 1 ? su.y - 2.5 * (1 - u * u) ** .8 - .02 : su.y + (u - 1) * 3; return h + (dip - h) * yumusak(1.9, .95, u) * yumusak(w + 8, w + 14, y[0]); };
  if (simge) { const q = yakin(simge.x, simge.z), t = tabanlar.pop(), h = zemin0(simge.x, simge.z, q); t.y = kiyi ? Math.max(h, deniz + 1.6) : h; if (simge.yer === 'ufuk') t.y = Math.min(h, T.y[q[1]] + 6); if (simge.sulu) t.y = deniz; else tabanlar.push(t); }
  const [c1, c2, c3] = S.toprak.map(renk), kr = renk(S.kaya), kat = S.katman && S.katman.map(renk), kum = renk(gece ? 0x6a6478 : S.kar ? 0xdfe6ec : 0xdcc89c);
  const zrenk = (q, x, z, y, dik) => { const f = GUR.bukulu(x / 34, z / 34, .7, 4); q.copy(c1).lerp(c2, yumusak(.42, .66, f)).lerp(c3, yumusak(.5, .3, f) * .8).lerp(kr, dik);
    if (kat) q.lerp(kat[Math.floor(y / 2.6) & 1], (.28 + dik * .4) * (gece ? .4 : 1)); if (kiyi && y < deniz + 2.4) q.lerp(kum, yumusak(deniz + 2.4, deniz + .9, y)); return q.multiplyScalar(.93 + karma(x, z) * .12); };
  {
    const KR = 7, N = Math.round(k.arazi / KR) * KR, a = yar * 2 / N, H = new Float32Array((N + 1) ** 2), P = new Float32Array((N + 1) ** 2 * 3), Nr = new Float32Array(P.length), C = new Float32Array(P.length), q = new THREE.Color(), v = new THREE.Vector3(), m = N + 1;
    for (let j = 0; j <= N; j++) { for (let i = 0; i <= N; i++) { const x = orx - yar + i * a, z = orz - yar + j * a, t = j * m + i; H[t] = zemin(x, z); P[t * 3] = x; P[t * 3 + 1] = H[t]; P[t * 3 + 2] = z; } if (j % 24 === 23) yield .12 + .22 * j / N; }
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const t = j * m + i; v.set(H[j * m + Math.max(0, i - 1)] - H[j * m + Math.min(N, i + 1)], 2 * a, H[Math.max(0, j - 1) * m + i] - H[Math.min(N, j + 1) * m + i]).normalize().toArray(Nr, t * 3); zrenk(q, P[t * 3], P[t * 3 + 2], H[t], yumusak(.86, .6, v.y));
      if (su && su.gol) { const u = golU(P[t * 3], P[t * 3 + 2]); if (u < 1.25) q.lerp(gc.set(0xc9b98c).lerp(kr, fbm(P[t * 3] / 5, P[t * 3 + 2] / 5) * .6), yumusak(1.25, 1, u)); } q.toArray(C, t * 3); }
    // karo karo: görüş dışındaki arazi çizilmez
    const e = N / KR; for (let J = 0; J < KR; J++) for (let I = 0; I < KR; I++) {
      const n = e + 1, p = new Float32Array(n * n * 3), nr = new Float32Array(n * n * 3), c = new Float32Array(n * n * 3), ix = new Uint16Array(e * e * 6); let u = 0;
      for (let j = 0; j < n; j++) { const s = ((J * e + j) * m + I * e) * 3; p.set(P.subarray(s, s + n * 3), j * n * 3); nr.set(Nr.subarray(s, s + n * 3), j * n * 3); c.set(C.subarray(s, s + n * 3), j * n * 3); }
      for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) { const t = j * n + i; ix[u++] = t; ix[u++] = t + n; ix[u++] = t + 1; ix[u++] = t + 1; ix[u++] = t + n; ix[u++] = t + n + 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); const M = new THREE.Mesh(g, toprakMat); M.receiveShadow = true; sahne.add(M);
    }
  }
  if (kiyi) { const d = denizMat(S, gyon, il.biyom === 'gol' ? 0x1a5e6a : 0x0d4a5c), g = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2), d); g.position.set(orx, deniz, orz); sahne.add(g); canli.push(z => { d.zaman.value = z; }); }
  yield .38;

  /* Yol */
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
  const lambalar = [], aynasiz = [], cift = THREE.DoubleSide, dk = k.doku, karli = !!S.kar || S.yagis === 'kar', islak = S.islak; // aynasiz: yansımada çizilmeyenler
  const yolDoku = dokuBellek('yol' + dk + (gece ? 'g' : '') + (karli ? 'k' : islak ? 'i' : 'd'), () => { const t = tuval(dk, dk, (c, a) => {
    const R = rastgele(3); c.fillStyle = gece ? '#3a3b48' : karli ? '#6d7078' : islak ? '#45464e' : '#5a5659'; c.fillRect(0, 0, a, a);
    for (let i = 0; i < a * a / 29; i++) { const v = R(); c.fillStyle = v > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; c.fillRect(R() * a, R() * a, 1 + R() * 2, 1 + R() * 3); }
    for (const x of [.27, .4, .6, .73]) { const g = c.createLinearGradient((x - .06) * a, 0, (x + .06) * a, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, karli ? 'rgba(20,24,34,.34)' : 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, a, a); }
    if (karli) for (const [x, e] of [[0, .13], [.87, .13], [.47, .06]]) for (let i = 0; i < 260; i++) { const y = R() * a, b = (.01 + R() * .05) * a; c.fillStyle = `rgba(236,242,250,${.05 + R() * .22})`; for (const o of [0, -a, a]) { c.beginPath(); c.ellipse((x + R() * e) * a, y + o, b * .5, b * 1.6, 0, 0, 7); c.fill(); } }
    c.fillStyle = '#f3eee2'; c.fillRect(a * .035, 0, a * .014, a); c.fillRect(a * .951, 0, a * .014, a); c.fillRect(a * .4935, 0, a * .013, a * .45);
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
  const parlakYol = gece || islak, yolM = malzeme({ map: yolDoku, roughness: parlakYol ? .42 : .85, metalness: parlakYol ? .15 : 0, side: cift, envMapIntensity: parlakYol ? 1 : .5 }), yolG = [[-w, 0], [0, .06], [w, 0]];
  if (pbr) { ayrinti(yolM, .42, parlakYol ? .12 : .3, 5, .22, islak); kabart(yolM, dokuBellek('asfaltN', () => KABARTMA.asfalt(GUR)), parlakYol ? .8 : 1.1); puruzlu(yolM, dokuBellek('asfaltP', () => PURUZ.asfalt(GUR)), parlakYol ? .55 : 1); }
  const yol = serit(yolG, yolM); yield .5;
  for (const y of [-1, 1]) serit([[y * w, -.02], [y * (w + 3), -.05], [y * (w + 5.5), -.05], [y * (w + 9), -1.1]], toprakMat, { renk: (q, x, z, h) => zrenk(q, x, z, h, 0) });
  // Bordür: virajlarda kırmızı-beyaz
  const bd = dokuBellek('bordur', () => { const t = tuval(8, 64, c => { c.fillStyle = '#f5f0e6'; c.fillRect(0, 0, 8, 64); c.fillStyle = '#d8322a'; c.fillRect(0, 0, 8, 32); }); t.wrapT = THREE.RepeatWrapping; return t; });
  const vir = i => { for (let j = -5; j < 6; j++) if (Math.abs(T.k[mod(i + j, T.n)]) > .011) return true; return false; };
  const bdm = malzeme({ map: bd, roughness: .7, side: cift }); if (k.kabartma) puruzlu(kabart(bdm, dokuBellek('bordurN', () => KABARTMA.bordur()), .8), dokuBellek('bordurP', () => PURUZ.bordur(GUR)));
  for (const y of [-1, 1]) serit([[y * (w - .1), .01], [y * (w + .5), .1], [y * (w + 1.1), .0]], bdm, { boy: 4, sart: vir });
  // Bariyer
  const bar = dokuBellek('bariyer', () => { const t = tuval(8, 32, c => { const g = c.createLinearGradient(0, 0, 8, 0); g.addColorStop(0, '#8f949c'); g.addColorStop(.5, '#eef0f2'); g.addColorStop(1, '#8f949c'); c.fillStyle = g; c.fillRect(0, 0, 8, 32); }); t.wrapT = THREE.RepeatWrapping; return t; });
  const bm = malzeme({ map: bar, roughness: .38, metalness: .55, side: cift }); if (k.kabartma) puruzlu(kabart(bm, dokuBellek('bariyerN', () => KABARTMA.bariyer()), .9), dokuBellek('bariyerP', () => PURUZ.bariyer(GUR)));
  for (const y of [-1, 1]) serit([[y * (w + 4.7), .45], [y * (w + 4.6), .62], [y * (w + 4.7), .85]], bm).castShadow = Kalite.kademe > 1;
  yield .58;

  /* Dekor */
  KONTUR.gKonGok.value.set(S.orta).lerp(renk(S.ust), .35).multiplyScalar(S.kontur[0]); KONTUR.gKonAlt.value.set(S.alt).multiplyScalar(S.kontur[0] * .8); KONTUR.gKonGun.value = S.kontur[1];
  const vm = konturla(ayrinti(malzeme({ vertexColors: true, roughness: .9, envMapIntensity: .5 }), kat ? .55 : .4, kat ? 1.3 : .8, 5), .9, 3.6), isikMat = (g, t) => isikli(konturla(ayrinti(malzeme({ vertexColors: true, roughness: .8, envMapIntensity: .6 }), .3, .6, 5), .9, 3.6), g, t), isikM = isikMat(gece ? 1.25 : S.gunesG < 3 ? .6 : il.vakit === 'aksam' ? .35 : 0, 0);
  const canliMat = (leke, rk, mesafe, sarma, guc, ek) => { const m = ayrinti(malzeme({ vertexColors: true, roughness: .85, envMapIntensity: .5, ...ek }), leke, .8, 5); return m.isMeshStandardMaterial ? konturla(gecirgen(m, rk, mesafe, sarma, guc), .8, 3.6) : m; };
  const cokla = (g, l, m = vm, golge = true, uzak) => kapsar.ekle(g, m, l, { golge, uzak });
  const dolu = tabanlar.map(t => [t.x, t.z, t.r * (il.biyom === 'sehir' ? 1.35 : 1.08) + 3]), sac = (n, pay, maks, f, ara = 0) => { let d = 0; for (let q = 0; q < n * 10 && d < n; q++) {
    // çoğu örnek yola yakın düşsün: rastgele bir pist noktasından yana doğru
    let x, z; if (R() < .75) { const i = R() * T.n | 0, u = (R() < .5 ? -1 : 1) * (w + pay + R() * R() * (maks - w - pay)); x = T.x[i] - T.tz[i] * u + (R() - .5) * 12; z = T.z[i] + T.tx[i] * u + (R() - .5) * 12; } else { x = orx + (R() * 2 - 1) * 560; z = orz + (R() * 2 - 1) * 560; }
    const y = yakin(x, z); if (y[0] < w + pay || y[0] > maks) continue; if (ara) { let c = false; for (const u of dolu) if (Math.hypot(u[0] - x, u[1] - z) < ara + u[2]) { c = true; break; } if (c) continue; } else if (tabanlar.some(t => Math.hypot(t.x - x, t.z - z) < t.r)) continue;
    if (kiyi && z < kiyiZ(x) + 14) continue; if (su && su.gol && golU(x, z) < 1.06) continue; const h = zemin(x, z, y); if (kiyi && h < deniz + 1.2) continue; if (Math.abs(zemin(x + 3, z) - h) + Math.abs(zemin(x, z + 3) - h) > 3.4) continue; if (ara) dolu.push([x, z, ara]); f(x, h, z, y); d++; } };
  const nok = (i, d, dy = 0) => { i = mod(i, T.n); return [T.x[i] - T.tz[i] * d, T.y[i] + dy, T.z[i] + T.tx[i] * d, Math.atan2(T.tx[i], T.tz[i])]; };
  { const l = []; for (let i = 0; i < T.n; i += 2) l.push(nok(i, w + 4.75), nok(i, -w - 4.75)); cokla(parca(kutu(.14, 1.1, .14), 0x6f737a, 0, .3, 0), l, vm, false, 140); }
  // Viraj okları (dış kenarda)
  { const ok = dokuBellek('ok', () => tuval(128, 128, c => { c.fillStyle = '#d8322a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#fff'; c.lineWidth = 26; c.beginPath(); c.moveTo(44, 16); c.lineTo(86, 64); c.lineTo(44, 112); c.stroke(); }));
    const sag = [], sol = []; for (let i = 0; i < T.n; i += 4) { const c = T.k[i]; if (Math.abs(c) > .02) { const q = nok(i, -Math.sign(c) * (w + 5.6), 1.5); q[3] += Math.PI; (c > 0 ? sag : sol).push(q); } }
    const m = malzeme({ map: ok, roughness: .6, emissive: 0xffffff, emissiveMap: ok, emissiveIntensity: gece ? .7 : .15, side: cift }), g = new THREE.PlaneGeometry(1.7, 1.7), h = g.clone(); h.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = 1 - v; });
    cokla(g, sag, m, false, 420); cokla(h, sol, m, false, 420); }
  // Başlangıç: damalı çizgi ve kemer
  { const dm = tuval(256, 32, c => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#141218' : '#f7f3ea'; c.fillRect(x * 16, y * 16, 16, 16); } });
    const a = Math.atan2(T.tx[0], T.tz[0]), g = new THREE.Group(); g.position.set(T.x[0], T.y[0], T.z[0]); g.rotation.y = a;
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 2.2).rotateX(-Math.PI / 2), malzeme({ map: dm, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4 })); c.position.y = .075; aynasiz.push(c); c.receiveShadow = true;
    const yz = tuval(1024, 128, (c, A, B) => { c.fillStyle = '#d8322a'; c.fillRect(0, 0, A, B); c.fillStyle = '#fff'; c.font = 'italic 900 88px "Saira Extra Condensed", "Arial Narrow", Arial'; c.textAlign = 'center'; c.fillText('ANADOLU RALLİSİ', A / 2, 95); for (const x of [0, A - 128]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#141218' : '#f7f3ea'; c.fillRect(x + i * 32, j * 32, 32, 32); } });
    const kr2 = malzeme({ color: 0xd8322a, roughness: .5 }), af = malzeme({ map: yz, roughness: .6, emissive: 0xffffff, emissiveMap: yz, emissiveIntensity: gece ? .8 : .1 });
    const ust = new THREE.Mesh(kutu(w * 2 + 9, 2.4, .8), [kr2, kr2, kr2, kr2, af, af]); ust.position.y = 7; g.add(c, ust);
    for (const y of [-1, 1]) { const d = new THREE.Mesh(sil(.45, .6, 8, 14), kr2); d.position.set(y * (w + 4), 3.4, 0); g.add(d); }
    g.traverse(q => { if (q.isMesh && q !== c) q.castShadow = true; }); sahne.add(g); }
  // Hız şeritleri
  { const t = tuval(128, 256, (c) => { c.fillStyle = '#0fb5c9'; c.fillRect(0, 0, 128, 256); c.strokeStyle = '#f4ffff'; c.lineWidth = 20; for (let y = -10; y < 256; y += 64) { c.beginPath(); c.moveTo(14, y + 56); c.lineTo(64, y + 18); c.lineTo(114, y + 56); c.stroke(); } }); t.wrapT = THREE.RepeatWrapping;
    const m = malzeme({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .7, polygonOffset: true, polygonOffsetFactor: -4 });
    for (const p of T.pedler) { const q = nok(p.i, p.d, .09), g = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 7).rotateX(-Math.PI / 2).rotateY(Math.PI), m); g.rotation.order = 'YXZ'; g.rotation.set(-Math.atan(T.egim[p.i]), q[3], 0); g.position.set(q[0], q[1], q[2]); sahne.add(g); }
    canli.push(z => { t.offset.y = -z * 1.4 % 1; }); }

  // Biyomun dekoru (dekorlar.js)
  const turler = [...(DEKORLAR[il.biyom] || []), ...(DEKORLAR.ortak || [])].filter(d => (!d.gece || gece) && (!d.kiyi || kiyi || su && su.gol) && !(d.ad.includes('iş kulesi') && !KULELI.includes(il.id))), canliMlz = {};
  for (let t = 0; t < turler.length; t++) {
    const d = turler[t], geo = d.kur(rastgele(t * 31 + 7)), l = [], kume = d.kume || 1, [oa, ob] = d.olcek || [1, 1], rk = d.renkler, ek = (x, h, z, q) => { const y = q[1], a = d.yonlu ? Math.atan2(T.x[y] - x, T.z[y] - z) : R() * 6.283; l.push([x, h - .05, z, a, oa + R() * (ob - oa), rk ? rk[R() * rk.length | 0] : null]); };
    if (d.kiyi && kiyi) { // tekne, iskele, saz: kıyı çizgisi boyunca, denize dönük
      for (let q = 0, a = 0; q < 300 && a < d.n * k.dekor; q++) { const x = ax - 60 + R() * (bx - ax + 120); let z = kiyiZ(x) + 30; for (let j = 0; j < 40 && zemin(x, z) > deniz + .35; j++) z -= 2; const y = yakin(x, z), h = zemin(x, z, y); if (y[0] < w + d.pay || h < deniz - 1.5 || h > deniz + 2) continue; l.push([x, Math.max(h, deniz - .1), z, Math.PI + (R() - .5) * .8, oa + R() * (ob - oa), rk ? rk[R() * rk.length | 0] : null]); a++; }
    } else sac(Math.ceil(d.n * (d.ara > 6 ? Math.min(1, k.dekor + .25) : k.dekor) / kume), d.pay, Math.min(w + d.maks, 330), (x, h, z, y) => { ek(x, h, z, y); for (let j = 1; j < kume; j++) { const X = x + (R() - .5) * 2 * (d.yayil || 5), Z = z + (R() - .5) * 2 * (d.yayil || 5), D = yakin(X, Z); if (D[0] < w + Math.max(5.6, d.pay * .8) || kiyi && Z < kiyiZ(X) + 14 || su && su.gol && golU(X, Z) < 1.06) continue; ek(X, zemin(X, Z, D), Z, D); } }, d.ara || 0);
    geo.computeBoundingSphere(); const boy = geo.boundingSphere.radius * ob, m = d.tip === 'isikli' ? isikM : d.tip === 'canli' ? canliMlz[d.sss] || (canliMlz[d.sss] = canliMat(.35, d.sss || 0xc4e070, .7, .45, 1.8)) : vm;
    cokla(geo, l, m, d.golge !== false && (Kalite.kademe > 1 || boy > 2), kis(boy * (pbr ? 85 : 55), 70, 1500));
    if (t % 3 === 2) yield .62 + .22 * t / turler.length;
  }
  /* İlin simgesi */
  if (simge) {
    const g = simge.s.kur(); if (simge.yer === 'ufuk' && !simge.sulu) { // dağ eteği arazinin rengine karışsın
      const p = g.attributes.position, c = g.attributes.color, q = new THREE.Color(), e = new THREE.Color(), H = simge.s.h; for (let i = 0; i < p.count; i++) { const y = p.getY(i), u = Math.max(yumusak(H * .3, H * .05, y), yumusak(simge.r * .8, simge.r, Math.hypot(p.getX(i), p.getZ(i)))) * (S.kar ? 1 : .85); if (u <= 0) continue; e.fromBufferAttribute(c, i).lerp(zrenk(q, simge.x + p.getX(i), simge.z + p.getZ(i), y, 0), u); c.setXYZ(i, e.r, e.g, e.b); } }
    const m = gece ? isikMat(1.25, .22) : vm, M = new THREE.Mesh(g, m); M.position.set(simge.x, simge.y, simge.z); M.rotation.y = simge.a; M.castShadow = simge.yer !== 'ufuk'; M.receiveShadow = simge.yer !== 'ufuk'; sahne.add(M);
    if (simge.s.isik && (gece || il.vakit === 'aksam')) { const ig = new THREE.BufferGeometry(), c = []; simge.s.isik.forEach(q => gc.set(q[3]).toArray(c, c.length)); ig.setAttribute('position', new THREE.Float32BufferAttribute(simge.s.isik.flatMap(q => q.slice(0, 3)), 3)); ig.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); M.add(new THREE.Points(ig, isiyan(new THREE.PointsMaterial({ size: kis(simge.r * .16, 1.4, 6), map: isikDoku(), vertexColors: true, transparent: true, depthWrite: false, opacity: gece ? 1 : .6 })))); }
  }
  yield .88;
  /* Dere geçişi ve göl */
  if (su) {
    const yuzey = (geo, der, mat) => { const p = geo.attributes.position, d = new Float32Array(p.count); for (let i = 0; i < p.count; i++) d[i] = der(p.getX(i), p.getZ(i)); geo.setAttribute('derinlik', new THREE.BufferAttribute(d, 1)); const m = new THREE.Mesh(geo, mat); m.renderOrder = 1; m.receiveShadow = false; sahne.add(m); return m; };
    const sm = (...a) => { if (k.kostik) return suYuzeyi(...a); const m = denizMat(S, gyon, a[0], .5); m.side = cift; canli.push(z => { m.zaman.value = z; }); return m; };
    if (su.gol) yuzey(new THREE.PlaneGeometry(92, 92, 46, 46).rotateX(-Math.PI / 2).translate(su.x, su.y, su.z), (x, z) => golU(x, z) < 1.4 ? su.y - zemin(x, z) : 0, sm(0x0c5a62, 7.5, .13, .3, .15));
    // dere: yol ekseni boyunca düz su yüzeyi; derinlik yolun kendi çukurundan gelir
    const n = 14, L = w + 4.4, P = [], D = [], I = []; for (let q = -n; q <= n; q++) for (let j = 0; j <= 16; j++) { const i = mod(T.su.i + q, T.n), d = -L + j * L / 8, y = T.y[i] + (Math.abs(d) < w ? .06 * (1 - Math.abs(d) / w) : -.05); P.push(T.x[i] - T.tz[i] * d, su.gy, T.z[i] + T.tx[i] * d); D.push(Math.min(su.gy - y, (L - Math.abs(d)) * .4)); if (q < n && j < 16) { const a = (q + n) * 17 + j; I.push(a, a + 1, a + 17, a + 1, a + 18, a + 17); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dg.setAttribute('derinlik', new THREE.Float32BufferAttribute(D, 1)); dg.setIndex(I); dg.computeVertexNormals(); const dm = sm(0x1c7c80, 4.2, .1, 0, .8); dm.side = cift; const dy = new THREE.Mesh(dg, dm); dy.renderOrder = 1; sahne.add(dy);
    KOSTIK.gGol.value.set(su.x, su.gol ? su.y : -999, su.z, su.R * 1.35); KOSTIK.gGec.value.set(su.gx, su.gy, su.gz, 30); KOSTIK.gGecN.value.set(-T.tz[T.su.i], T.tx[T.su.i], w + 4.6); if (k.kostik) sahne.traverse(q => { if (q.material && q.material._kab) sualti(q.material); });
    if (su.gol) { const kt = []; for (let i = 0; i < 46; i++) { const a = R() * 6.283, u = .45 + R() * .75, x = su.x + Math.cos(a) * su.R * u, z = su.z + Math.sin(a) * su.R * u, D = yakin(x, z); if (D[0] > w + 7) kt.push([x, zemin(x, z, D) + .05, z, R() * 6, [.4 + R() * 1.1, .3 + R() * .8, .4 + R() * 1.1]]); } cokla(parca(new THREE.DodecahedronGeometry(1, 0), 0xa59f90), kt); }
  }
  /* Gece: sokak lambaları ve yola düşen ışık */
  if (gece) {
    const L = [], H = [], P = []; for (let i = 0, y = 1; i < T.n; i += 9, y = -y) { const n = nok(i, y * (w + 5.3)); if (y < 0) n[3] += Math.PI; L.push(n); const h = nok(i, y * (w + 2.3)); H.push(h[0], h[1] + 7.5, h[2]); lambalar.push(new THREE.Vector3(h[0], h[1] + 7.5, h[2])); { const p = nok(i, y * (w * .45), .14); p.push(1, null, -Math.atan(T.egim[mod(i, T.n)])); P.push(p); } }
    cokla(isikIsle(birlestir([parca(sil(.09, .15, 7.8, 7), 0x3a3d50, 0, 3.7, 0), parca(kutu(3.2, .1, .1), 0x3a3d50, 1.5, 7.6, 0), parca(kutu(1, .12, .35), 0xffe0a8, 3, 7.55, 0)])), L, isikM, false, 500);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(H, 3)); sahne.add(new THREE.Points(hg, isiyan(new THREE.PointsMaterial({ color: 0xffc478, size: 5.5, map: isikDoku(), transparent: true, depthWrite: false }))));
    const havuz = cokla(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), P, isiyan(new THREE.MeshBasicMaterial({ map: isikDoku(), color: 0x8c6238, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -20 }), false), false, 260); havuz.receiveShadow = false; aynasiz.push(havuz);
  }
  if (OZEL[il.id]) OZEL[il.id]({ sahne, canli, orx, orz, vm, nok, R, T, renk, cift, canliMat, cokla, kapsar, deniz });
  yield .93;
  gunes.uzakCiz(ciz); aynasiz.push(yol); if (!su) { KOSTIK.gGol.value.y = KOSTIK.gGec.value.y = -999; }
  const sisYer = k.sis ? sisZemini(T, zemin, deniz === null ? -1e3 : deniz) : null, hava = S.yagis ? havaKur(S.yagis, k.yagis, gece) : null; if (hava) sahne.add(hava.M);
  return { tazele() { gokPisir(); kapsar.hepsi(); gunes.uzakCiz(ciz); }, su, sisYer, lambalar, aynasiz, sahne, gunes, gyon, S, gece, ortam, gorus, hava, simge, kapsar, zemin, islak,
    guncelle(t, kam, olc) { for (let i = 0; i < canli.length; i++) canli[i](t, kam); kapsar.guncelle(kam, gorus); if (hava) hava.guncelle(t, kam, olc); },
    yokEt() { const g = new Set(), m = new Set(); sahne.traverse(q => { if (q.geometry && !q.geometry.kalici) g.add(q.geometry); if (q.material) [].concat(q.material).forEach(a => m.add(a)); if (q.isInstancedMesh) q.dispose(); });
      g.forEach(q => q.dispose()); m.forEach(q => { for (const a of ['map', 'emissiveMap', '_nm', '_rm']) if (q[a] && !q[a].kalici) q[a].dispose(); q.dispose(); }); atik.forEach(q => q.dispose()); for (const q of [ortRt, kupRt, gokMat]) if (q) q.dispose(); if (sisYer) sisYer.doku.dispose(); gunes.sil(); sahne.clear(); } };
}

// En yakın pist noktası: kaba ızgaranın her hücresi yalnız aday noktaları tutar (sonuç kesin). Dönen: [uzaklık, dizin]
function enYakinKur(T, orx, orz, yar) {
  const H = 32, x0 = orx - yar - H, z0 = orz - yar - H, N = Math.ceil(yar * 2 / H) + 2, g = new Array(N * N), KOS = H * Math.SQRT2;
  const hucre = (i, j) => { const x = x0 + (i + .5) * H, z = z0 + (j + .5) * H, u = new Float32Array(T.n); let b = 1e9; for (let t = 0; t < T.n; t++) { u[t] = Math.hypot(T.x[t] - x, T.z[t] - z); if (u[t] < b) b = u[t]; } const l = []; for (let t = 0; t < T.n; t++) if (u[t] <= b + KOS) l.push(t); return l; };
  return (x, z) => {
    const i = kis(Math.floor((x - x0) / H), 0, N - 1), j = kis(Math.floor((z - z0) / H), 0, N - 1), a = g[j * N + i] || (g[j * N + i] = hucre(i, j)); let b = 1e12, k = 0;
    for (let q = 0; q < a.length; q++) { const t = a[q], dx = T.x[t] - x, dz = T.z[t] - z, d = dx * dx + dz * dz; if (d < b) { b = d; k = t; } } return [Math.sqrt(b), k];
  };
}
const DENIZDE = ['yalova', 'giresun', 'mersin']; // simgesi suyun içinde duran iller
// Simge için yer: yola çarpmayan, pistin en çok noktasından karşıda görünen konum
function simgeYeri(T, il, yakin, w, orx, orz, su, kiyiZ, S) {
  const s = SIMGELER1[il.id] || SIMGELER2[il.id]; if (!s) return null; let en = null; const ufuk = s.yer === 'ufuk', r = s.r, sulu = kiyiZ && DENIZDE.includes(il.id);
  const dene = (x, z) => {
    const D = yakin(x, z); if (D[0] < r + w + (ufuk ? 40 : 7)) return; if (kiyiZ && (sulu ? z + r * .7 > kiyiZ(x) - 12 : z - r * (ufuk ? .5 : 1) < kiyiZ(x) + 18)) return; if (su && Math.hypot(su.x - x, su.z - z) < r + 46) return; let p = 0;
    for (let j = 0; j < T.n; j += 3) { const dx = x - T.x[j], dz = z - T.z[j], u = Math.hypot(dx, dz); if (u < r + 12 || u > (ufuk ? 900 : 300)) continue; const c = (dx * T.tx[j] + dz * T.tz[j]) / u; if (c > .82) p += (c - .8) * (ufuk ? 1 : 1.4 - u / 300) * (j < T.n * .08 || j > T.n * .95 ? 3 : 1); }
    p -= Math.max(0, D[0] - r - w - 30) * .004; if (!en || p > en.p) en = { p, x, z, i: D[1] }; };
  if (sulu) for (let i = 0; i < T.n; i += 3) for (const u of [30, 60, 100, 160]) dene(T.x[i], kiyiZ(T.x[i]) - r * .7 - u); else if (ufuk) for (let a = 0; a < 6.28; a += .13) for (const u of [330, 400, 470]) dene(orx + Math.cos(a) * u, orz + Math.sin(a) * u);
  else for (const pay of [8, 16, 30]) for (let i = 0; i < T.n; i += 4) for (const y of [-1, 1]) { const d = y * (w + r + pay); dene(T.x[i] - T.tz[i] * d, T.z[i] + T.tx[i] * d); }
  if (!en) return null; return { s, x: en.x, z: en.z, y: 0, r, yer: s.yer, sulu, a: Math.atan2(T.x[en.i] - en.x, T.z[en.i] - en.z) };
}
// Tek bir ile özgü hareketli ya da büyük öğeler
const OZEL = {
  nevsehir({ sahne, canli, nok, R, T, renk, cift, canliMat, vm }) {
    // Sıcak hava balonları
    const gc = new THREE.Color(), o = new THREE.Object3D(), ornek = (g, l, m) => { const M = new THREE.InstancedMesh(g, m, l.length); l.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(0, q[3], 0); o.scale.setScalar(q[4]); o.updateMatrix(); M.setMatrixAt(i, o.matrix); }); M.frustumCulled = false; sahne.add(M); return M; };
    const br = [[0xd8322a, 0xf7efe0], [0x1f4fa8, 0xf5b83d], [0x0f9aa8, 0xf7efe0], [0xf08a24, 0x7c2050], [0x7c2050, 0xf5b83d], [0xf5b83d, 0xd8322a]];
    br.forEach(([a, b], t) => {
      const p = []; p.push(new THREE.Vector2(1, 0), new THREE.Vector2(2.6, 2.2)); for (let i = 0; i <= 16; i++) { const q = -.62 + i / 16 * (Math.PI / 2 + .62); p.push(new THREE.Vector2(Math.max(.02, Math.cos(q) * 6.3), 8.4 + Math.sin(q) * 6.6)); }
      const g = birlestir([parca(new THREE.LatheGeometry(p, 24), (k, x, y, z) => k.set(Math.floor((Math.atan2(z, x) + 3.15) / 6.3 * 12 + (y > 11 ? 1 : 0)) % 2 ? a : b))]), sepet = birlestir([parca(kutu(1.7, 1.2, 1.7), 0x7a4a2a, 0, -2.6, 0), ...[-1, 1].flatMap(i => [-1, 1].map(j => parca(sil(.04, .04, 2.4, 4), 0x333333, i * .8, -1, j * .8)))]);
      const l = []; for (let i = 0; i < 4; i++) { const n = nok(R() * T.n | 0, (R() > .5 ? 1 : -1) * (35 + R() * 130)); l.push([n[0], n[1] + 26 + R() * 62, n[2], R() * 6, .9 + R() * .6]); }
      const M = ornek(g, l, canliMat(.16, 0xffb878, 6, .35, 1.05, { side: cift, roughness: .7 })), M2 = ornek(sepet, l, vm); M.material.emissive = renk(0xff8a50); M.material.emissiveIntensity = .06;
      canli.push(z => { M.position.set(Math.sin(z * .05 + t) * 9, Math.sin(z * .13 + t * 2) * 2.4, Math.cos(z * .04 + t) * 9); M2.position.copy(M.position); });
    });
  },
  istanbul({ sahne, canli, orx, vm, renk }) {
    // Boğaz köprüsü
    const kop = [parca(kutu(9, 1.4, 760), 0x8088a8, 0, 34, 0)], isk = [];
    for (const z of [-200, 200]) { for (const x of [-5.5, 5.5]) kop.push(parca(kutu(3, 100, 4), 0xb0b4cc, x, 46, z)); for (const y of [92, 66]) kop.push(parca(kutu(12, 4, 3.4), 0xb0b4cc, 0, y, z)); }
    for (let z = -380; z <= 380; z += 8) { const u = Math.abs(z) <= 200 ? (z / 200) ** 2 : 1 - (Math.abs(z) - 200) / 180, y = 37 + 57 * u; for (const x of [-5, 5]) { isk.push([x, y, z]); if (z % 16 === 0) kop.push(parca(kutu(.25, y - 34, .25), 0x9aa0c0, x, (y + 34) / 2, z)); } isk.push([0, 36, z]); }
    const kg = new THREE.Group(), km2 = vm.clone(); km2.emissive = renk(0x5a50d0); km2.emissiveIntensity = .35; km2.fog = false; kg.add(new THREE.Mesh(birlestir(kop), km2));
    const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute(isk.flat(), 3)); const im = isiyan(new THREE.PointsMaterial({ color: 0xff6a8a, size: 5, sizeAttenuation: true, fog: false, transparent: true, map: isikDoku(), depthWrite: false })); kg.add(new THREE.Points(ig, im));
    kg.position.set(orx + 60, 0, -330); kg.rotation.y = 1.25; sahne.add(kg); canli.push(z => im.color.setHSL(.93 + .1 * Math.sin(z * .25), 1, .68));
  },
};
