// Parçacıklar, lastik izi ve yumuşak ışık/gölge lekesi dokuları
let _temas; function temasDoku() { return _temas = _temas || tuval(96, 160, (c, w, h) => { const d = c.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.max(0, Math.abs(x / w - .5) * 3.1 - .55), dz = Math.max(0, Math.abs(y / h - .5) * 5.6 - 1.75), u = Math.max(0, 1 - Math.hypot(dx, dz) / .95); d.data[(y * w + x) * 4 + 3] = 255 * u * u * (3 - 2 * u); } c.putImageData(d, 0, 0); }); }
let _isik; function isikDoku() { return _isik = _isik || tuval(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }); }

/* ---------- Parçacıklar ve lastik izi ---------- */
function efektKur(N = 700) {
  let canli = 0; const P = new Float32Array(N * 3), C = new Float32Array(N * 4), B = new Float32Array(N), h = [], g = new THREE.BufferGeometry(); let s = 0;
  for (let i = 0; i < N; i++) h.push({ o: 0 });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('renk', new THREE.BufferAttribute(C, 4)); g.setAttribute('boy', new THREE.BufferAttribute(B, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { olc: { value: 600 } }, vertexShader: 'attribute vec4 renk;attribute float boy;varying vec4 r;uniform float olc;void main(){r=renk;vec4 p=modelViewMatrix*vec4(position,1.);r.a*=clamp((-p.z-1.)*.3,0.,1.);gl_PointSize=min(boy*olc/-p.z,260.);gl_Position=projectionMatrix*p;vec4 y=projectionMatrix*vec4(p.xy,p.z+min(boy*2.8,-p.z*.4),1.);gl_Position.z=y.z/y.w*gl_Position.w;}', // derinlik kameraya çekilir: duman yolla kesişip düz kenar yapmaz
   
    fragmentShader: 'varying vec4 r;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);a=r.a*min(1.,a*a*(3.-2.*a)*1.4);if(a<.01)discard;gl_FragColor=vec4(r.rgb,a);\n#include <colorspace_fragment>\n}' });
  const nokta = new THREE.Points(g, m); nokta.frustumCulled = false; nokta.renderOrder = 5; const k = new THREE.Color();
  const Q = 900, ip = new Float32Array(Q * 18), ig = new THREE.BufferGeometry(); let iz = 0; ig.setAttribute('position', new THREE.BufferAttribute(ip, 3));
  const izler = new THREE.Mesh(ig, new THREE.MeshBasicMaterial({ color: 0x0c0a0c, transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); izler.frustumCulled = false;
  return { nokta, izler, m,
    at(x, y, z, vx, vy, vz, renk, boy, omur, buyu = 1, a = .5, yer = 0) { const q = h[s]; s = (s + 1) % N; canli = 2; k.set(renk); q.o = q.t = omur; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.r = k.r; q.g = k.g; q.b = k.b; q.boy = boy; q.buyu = buyu; q.a = a; q.yer = yer; },
    iz(a, b) { ip.set([a[0], a[1], a[2], a[3], a[1], a[4], b[0], b[1], b[2], b[0], b[1], b[2], a[3], a[1], a[4], b[3], b[1], b[4]], iz * 18); iz = (iz + 1) % Q; ig.attributes.position.needsUpdate = true; },
    adim(dt) { if (!canli) return; canli--; for (let i = 0; i < N; i++) { const q = h[i]; if (q.o <= 0) { B[i] = 0; C[i * 4 + 3] = 0; continue; } canli = 2; q.o -= dt; q.vy -= q.yer * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const u = Math.max(0, q.o / q.t); P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; C[i * 4] = q.r; C[i * 4 + 1] = q.g; C[i * 4 + 2] = q.b; C[i * 4 + 3] = q.a * u; B[i] = q.boy * (1 + (1 - u) * q.buyu); } for (const a in g.attributes) g.attributes[a].needsUpdate = true; },
    yokEt() { g.dispose(); m.dispose(); ig.dispose(); izler.material.dispose(); },
    sil() { canli = 2; h.forEach(q => q.o = 0); ip.fill(0); ig.attributes.position.needsUpdate = true; } };
}
