// Biçim — tarayıcıda çalışan Blender benzeri 3B modelleme uygulaması.
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import * as PM from './polymesh.js';
import { ViewNav, NavGizmo } from './viewport.js';
import { encodeWebM, videoSupported } from './webm.js';
import { PostFX, POST_DEFAULTS } from './post.js';
import { PathTracer, PT_DEFAULTS } from './pathtracer.js';
import { WalkNav } from './walk.js';

const HEADLESS = new URLSearchParams(location.search).has('headless');

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const DEG = Math.PI / 180;
const HELPER = 1; // yalnızca görünümde çizilen yardımcılar katmanı
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ======================= Durum ======================= */
const S = {
  objects: [], selected: new Set(), active: null,
  mode: 'object', selectMode: 'vert', editSel: new Set(), xray: false, prop: { on: false, radius: 1 },
  shading: 'solid', tool: 'select', propTab: 'object',
  frame: 1, start: 1, end: 120, fps: 24, playing: false,
  cursor: new THREE.Vector3(),
  world: { color: '#404040', strength: 1, useEnv: false, fog: 0, fogColor: null },
  render: { w: 1920, h: 1080, shadows: true, scale: 50, mbps: 8, engine: 'raster', spp: 64, bounces: 5, denoise: true, clamp: 8, outFps: 0 },
  post: { ...POST_DEFAULTS }, // sinematik son işleme
  markers: [], // kamera kesmeleri: { f, cam }
  titles: [],  // yazı kartları: { start, end, text, sub, card, color, size }
  sceneCamera: null, nextId: 1,
};
let lastOp = null;

/* ======================= Three kurulum ======================= */
const vpBody = $('#vp-body');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.className = 'gl';
vpBody.prepend(renderer.domElement);
const canvas = renderer.domElement;
// GPU bağlamı düşerse (uzun ışın izleme geçişi, sürücü sıfırlaması) bembeyaz ekran yerine açıklama göster
let glLost = false;
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); glLost = true;
  const wasPath = S.shading === 'path';
  if (wasPath) { ptBudget = Math.max(60000, ptBudget / 2); try { localStorage.setItem('bicim.ptBudget', String(Math.round(ptBudget))); } catch { /* yok */ } }
  console.error('WebGL bağlamı kayboldu' + (wasPath ? ' (ışın izleme görünümünde)' : ''));
  setTimeout(() => openModal('Ekran kartı bağlantısı koptu', el('div', 'note', (wasPath
    ? 'Işın izleme bu sahnede ekran kartını bir karede çok uzun meşgul etti ve tarayıcı/Windows GPU bağlantısını sıfırladı. '
      + 'Görünüm ışın izlemesinin çözünürlüğü bu bilgisayar için yarıya indirildi. '
    : 'Tarayıcı ekran kartı bağlantısını sıfırladı. ')
    + 'Sayfayı yenileyin (F5); çalışmanız otomatik kaydedildi. Sorun sürerse ışın izlenmiş kareyi Render › Görüntü İşle (F12) ile alın: '
    + 'o yol görüntüyü parça parça işler.')), 50);
});
canvas.addEventListener('webglcontextrestored', () => { glLost = false; toast('Ekran kartı bağlantısı geri geldi — sayfayı yenilemeniz önerilir'); });
// Gölgelendirici derleme hatasını görünür yap (yoksa ışın izleme sessizce boş/beyaz kalır)
renderer.debug.onShaderError = (gl, program, vs, fs) => {
  const log = (gl.getShaderInfoLog(fs) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getProgramInfoLog(program) || '');
  console.error('Gölgelendirici derlenemedi:\n' + log.slice(0, 4000));
  try { toast('Gölgelendirici derlenemedi (ayrıntı: F12 › Console): ' + log.split('\n').find(l => /error/i.test(l))?.slice(0, 160)); } catch { /* arayüz henüz yok */ }
};

const scene = new THREE.Scene();
const VP_BG = new THREE.Color('#3d3d3d');
scene.background = VP_BG.clone();

const nav = new ViewNav();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const post = new PostFX(renderer);
let pt = null; // ışın izleyici (ilk kullanımda kurulur)
function getPT() { return pt || (pt = new PathTracer(renderer)); }
const ptFilter = o => o.userData.kind === 'mesh';

// Gökyüzü: başucu/ufuk/yer gradyanı + güneş/ay parıltısı, HDR eşdikdörtgen doku (ortam ışığı olarak da kullanılır)
let skyCache = { key: null };
function skyTextures() {
  const sky = S.world.sky;
  if (!sky) return null;
  const key = JSON.stringify(sky);
  if (skyCache.key === key) return skyCache;
  skyCache.tex?.dispose(); skyCache.env?.dispose();
  const cl = sky.clouds, W = cl ? 1024 : 512, H = cl ? 512 : 256, data = new Float32Array(W * H * 4);
  // bulutlar: gök kubbesine izdüşürülmüş değer gürültüsü fbm'i; güneşe bakan yüz aydınlık, alt yüz gölgeli
  const hsh = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7 + (cl?.seed ?? 3) * 74.7) * 43758.5453; return h - Math.floor(h); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return (hsh(i, j) * (1 - ux) + hsh(i + 1, j) * ux) * (1 - uy) + (hsh(i, j + 1) * (1 - ux) + hsh(i + 1, j + 1) * ux) * uy; };
  const fbm = (x, y) => { let a = 0, w = 0.5; for (let o = 0; o < 6; o++) { a += w * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; w *= 0.5; } return a; };
  const cCol = new THREE.Color(cl?.color || '#ffffff'), cSh = new THREE.Color(cl?.shade || '#8c97a8');
  const zen = new THREE.Color(sky.zenith || '#2a4a7a'), hor = new THREE.Color(sky.horizon || '#9db8d8'), gnd = new THREE.Color(sky.ground || '#2a2a2a');
  const glows = (sky.glow ? [sky.glow] : []).concat(sky.glows || []).map(g => ({ d: new THREE.Vector3(...g.dir).normalize(), c: new THREE.Color(g.color || '#ffffff'), size: (g.size ?? 3) * DEG, power: g.power ?? 4, halo: g.halo ?? 0.25 }));
  const curve = sky.curve ?? 0.6, c = new THREE.Color(), wd = new THREE.Vector3();
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H, lat = (v - 0.5) * Math.PI;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, phi = (u - 0.5) * 2 * Math.PI;
      const tx = Math.cos(phi) * Math.cos(lat), ty = Math.sin(lat), tz = Math.sin(phi) * Math.cos(lat);
      wd.set(tx, -tz, ty); // doku yönü → Z-yukarı dünya yönü
      if (ty >= 0) c.copy(hor).lerp(zen, Math.pow(ty, curve)); else c.copy(hor).lerp(gnd, Math.min(1, -ty * 5));
      let cov = 0;
      if (cl && ty > 0.005) {
        // düz bulut tabakası: yön → tabaka düzlemi (ufka doğru sıkışır)
        const k = (cl.scale ?? 1.6) / (ty + 0.12), px = wd.x * k, py = wd.y * k;
        const n = fbm(px, py), n2 = fbm(px + 0.35 * (glows[0]?.d.x ?? 0), py + 0.35 * (glows[0]?.d.y ?? 0));
        const cover = cl.cover ?? 0.5, e0 = 1 - cover;
        cov = Math.min(1, Math.max(0, (n - e0) / 0.22)) * Math.min(1, ty * 9) * (cl.opacity ?? 0.95);
        const lit = Math.min(1, Math.max(0, 0.55 + (n - n2) * 6));          // güneşe doğru incelen yüz aydınlık
        const cr = cSh.r + (cCol.r - cSh.r) * lit, cg = cSh.g + (cCol.g - cSh.g) * lit, cb = cSh.b + (cCol.b - cSh.b) * lit;
        const br = cl.bright ?? 1.15;
        c.r += (cr * br - c.r) * cov; c.g += (cg * br - c.g) * cov; c.b += (cb * br - c.b) * cov;
      }
      for (const g of glows) {
        const a = Math.acos(Math.min(1, Math.max(-1, wd.dot(g.d))));
        const k = (g.power * Math.exp(-((a / g.size) ** 2))) * (1 - cov * 0.85) + g.halo * Math.exp(-a / (g.size * 6)) * (1 - cov * 0.4);
        c.r += g.c.r * k; c.g += g.c.g * k; c.b += g.c.b * k;
      }
      const i = (y * W + x) * 4; data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.flipY = false; tex.needsUpdate = true;
  skyCache = { key, tex, env: pmrem.fromEquirectangular(tex).texture };
  return skyCache;
}

// Stüdyo ışığı (katı görünüm)
const studio = new THREE.Group();
const studioHemi = new THREE.HemisphereLight(0xffffff, 0x50504a, 1.6);
studioHemi.position.set(0, 0, 1);
const studioKey = new THREE.DirectionalLight(0xffffff, 1.6);
studio.add(studioHemi, studioKey, studioKey.target);
scene.add(studio);
const worldHemi = new THREE.HemisphereLight(0x404040, 0x202020, 1);
worldHemi.position.set(0, 0, 1);
scene.add(worldHemi);

// Zemin ızgarası ve eksenler
const helpers = new THREE.Group();
scene.add(helpers);
function setHelperLayer(o) { o.traverse(c => c.layers.set(HELPER)); return o; }
// Sonsuz görünümlü zemin ızgarası: büyük bir düzlem üzerinde shader ile çizilir (uzaklaştıkça solar)
const gridMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { camPos: { value: new THREE.Vector3() }, fadeDist: { value: 60 } },
  vertexShader: `varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec3 vPos; uniform vec3 camPos; uniform float fadeDist;
    float line(vec2 p, float s){ vec2 c = p / s; vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c); return 1.0 - min(min(g.x, g.y), 1.0); }
    void main(){
      vec2 p = vPos.xy;
      float d = length(p - camPos.xy);
      float fade = 1.0 - smoothstep(fadeDist * 0.25, fadeDist, d);
      float g1 = line(p, 1.0), g10 = line(p, 10.0);
      vec4 col = vec4(vec3(0.33), max(g1 * 0.55, g10 * 0.9));
      float ax = 1.0 - min(abs(p.y) / (fwidth(p.y) * 1.2), 1.0);
      float ay = 1.0 - min(abs(p.x) / (fwidth(p.x) * 1.2), 1.0);
      if (ax > 0.01) col = mix(col, vec4(0.85, 0.26, 0.31, 1.0), ax);
      if (ay > 0.01) col = mix(col, vec4(0.50, 0.71, 0.16, 1.0), ay);
      col.a *= fade;
      if (col.a < 0.01) discard;
      gl_FragColor = col;
    }`,
});
const grid = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), gridMat);
grid.renderOrder = -1;
helpers.add(grid);
setHelperLayer(helpers);

// 3B imleç
const cursorObj = new THREE.Group();
{
  const pts = [];
  for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0)); }
  const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xff3030, dashSize: 0.05, gapSize: 0.05, depthTest: false }));
  ring.computeLineDistances();
  const ring2 = new THREE.Line(ring.geometry, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.8 }));
  const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.32, 0, 0), new THREE.Vector3(-0.1, 0, 0), new THREE.Vector3(0.1, 0, 0), new THREE.Vector3(0.32, 0, 0),
    new THREE.Vector3(0, -0.32, 0), new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0, 0.32, 0)]),
  new THREE.LineBasicMaterial({ color: 0x111111, depthTest: false }));
  ring.renderOrder = ring2.renderOrder = cross.renderOrder = 10;
  cursorObj.add(ring2, ring, cross);
  setHelperLayer(cursorObj);
  scene.add(cursorObj);
}

// Kısıt ekseni çizgisi (G/R/S sırasında)
const axisLine = (a, b, color) => new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color }));
const constraintLine = axisLine(new THREE.Vector3(-1000, 0, 0), new THREE.Vector3(1000, 0, 0), 0xffffff);
constraintLine.matrixAutoUpdate = false; constraintLine.visible = false;
setHelperLayer(constraintLine); scene.add(constraintLine);

// Düzenleme modu kafesi
const editOverlay = new THREE.Group();
editOverlay.matrixAutoUpdate = false;
scene.add(editOverlay);
const editPts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true }));
const editLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true }));
const editFaces = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
const editPick = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
editPts.renderOrder = 3; editLines.renderOrder = 2;
const previewLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd84a, depthTest: false, transparent: true }));
previewLines.renderOrder = 10;
editOverlay.add(editLines, editFaces, editPts, editPick, previewLines);
setHelperLayer(editOverlay);

// Gizmo ve özet nesnesi
const pivotProxy = new THREE.Object3D();
scene.add(pivotProxy);
const tc = new TransformControls(nav.camera, canvas);
tc.setSpace('world');
const tcHelper = tc.getHelper();
scene.add(tcHelper);

// Seçim çerçevesi: şablon (stencil) tamponu + ekran uzayında şişirilmiş kabuk
const outlineRes = new THREE.Vector2(1, 1);
function makeOutlineMat() {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
    uniforms: { color: { value: new THREE.Color(0xff9a1f) }, width: { value: 2.0 }, res: { value: outlineRes } },
    vertexShader: `uniform float width; uniform vec2 res;
      void main(){
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy;
        float l = length(dir);
        if (l > 1e-5) clip.xy += dir / l * width / res * 2.0 * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }`,
  });
}

/* ======================= Nesneler ======================= */
const W2CD = 0.2; // Blender watt → three.js candela yaklaşık dönüşümü
const lightIntensity = L => L.type === 'sun' ? L.power : L.type === 'area' ? 0.8 * L.power : L.power * W2CD;
const MAT_DEFAULT = { color: '#cccccc', metal: 0, rough: 0.5, emissive: '#000000', emissiveStrength: 1, opacity: 1,
  clearcoat: 0, clearcoatRough: 0.05, sheen: 0, sheenColor: '#ffffff', sheenRough: 0.5, transmission: 0, ior: 1.45, thickness: 0.5, subsurface: 0, subsurfaceColor: '#ff6a4a' };

function lineMat() { return new THREE.LineBasicMaterial({ color: 0x111111 }); }
function pickProxy(geo, owner) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false }));
  m.userData.owner = owner; return m;
}

function createObject(d) {
  let obj;
  const kind = d.kind || 'mesh';
  if (kind === 'mesh') {
    obj = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }));
    obj.receiveShadow = true;
    const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111111 }));
    edges.layers.set(HELPER); edges.visible = false;
    obj.add(edges);
    const hull = new THREE.Mesh(new THREE.BufferGeometry(), makeOutlineMat());
    hull.layers.set(HELPER); hull.visible = false; hull.renderOrder = 10;
    obj.add(hull);
    Object.assign(obj.userData, {
      pm: d.mesh instanceof PM.PolyMesh ? d.mesh : PM.PolyMesh.fromJSON(d.mesh),
      smooth: typeof d.smooth === 'number' ? d.smooth : !!d.smooth, mods: (d.mods || []).map(m => ({ ...m })), mat: { ...MAT_DEFAULT, ...(d.mat || {}) }, edges, hull,
      castShadow: d.castShadow !== false,
    });
    // Ham ağ: betiğin kendi BufferGeometry'si (dokulu, büyük, her karede deforme edilen ağlar)
    if (d.raw) { obj.userData.raw = true; obj.geometry.dispose(); obj.geometry = d.raw; obj.userData.maps = d.maps || {}; }
    obj.userData.pick = obj;
  } else if (kind === 'light') {
    obj = new THREE.Group();
    const L = { type: 'point', color: '#ffffff', power: 1000, radius: 0.1, angle: 45, blend: 0.15, shadow: true, ...(d.light || {}) };
    obj.userData.lightData = L;
    obj.userData.pick = pickProxy(new THREE.SphereGeometry(0.35, 8, 6), obj);
    obj.add(obj.userData.pick);
    buildLight(obj);
  } else if (kind === 'camera') {
    obj = new THREE.Group();
    const C = { fov: 39.6, near: 0.1, far: 500, ...(d.camera || {}) };
    obj.userData.camData = C;
    const cam = new THREE.PerspectiveCamera(C.fov, 16 / 9, C.near, C.far);
    cam.up.set(0, 1, 0);
    cam.layers.enable(HELPER);
    obj.add(cam);
    obj.userData.cam = cam;
    const icon = new THREE.LineSegments(cameraIconGeo(), lineMat());
    icon.layers.set(HELPER);
    obj.add(icon);
    obj.userData.icon = icon;
    obj.userData.pick = pickProxy(new THREE.BoxGeometry(1, 0.7, 1.2).translate(0, 0, -0.6), obj);
    obj.add(obj.userData.pick);
  }
  obj.userData.kind = kind;
  obj.userData.id = d.id || S.nextId++;
  S.nextId = Math.max(S.nextId, obj.userData.id + 1);
  obj.name = d.name || 'Nesne';
  obj.visible = d.visible !== false;
  if (d.p) obj.position.fromArray(d.p);
  if (d.r) obj.rotation.set(d.r[0], d.r[1], d.r[2]);
  if (d.s) obj.scale.fromArray(d.s);
  obj.userData.keys = d.keys ? JSON.parse(JSON.stringify(d.keys)) : {};
  if (d.noise) obj.userData.noise = JSON.parse(JSON.stringify(d.noise));
  if (d.rest) obj.userData.rest = JSON.parse(JSON.stringify(d.rest));
  if (kind === 'mesh') { applyMaterial(obj); rebuildMesh(obj); }
  scene.add(obj);
  S.objects.push(obj);
  applyShading();
  return obj;
}

function cameraIconGeo() {
  const w = 0.5, h = 0.28, z = -0.9, p = [];
  const c = [[-w, -h], [w, -h], [w, h], [-w, h]];
  for (let i = 0; i < 4; i++) {
    p.push(0, 0, 0, c[i][0], c[i][1], z);
    p.push(c[i][0], c[i][1], z, c[(i + 1) % 4][0], c[(i + 1) % 4][1], z);
  }
  p.push(-w * 0.6, h + 0.05, z, w * 0.6, h + 0.05, z, w * 0.6, h + 0.05, z, 0, h + 0.3, z, 0, h + 0.3, z, -w * 0.6, h + 0.05, z);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}

function buildLight(obj) {
  const L = obj.userData.lightData;
  if (obj.userData.light) { obj.remove(obj.userData.light); obj.userData.light.dispose?.(); }
  if (obj.userData.icon) obj.remove(obj.userData.icon);
  const col = new THREE.Color(L.color);
  let light;
  if (L.type === 'sun') {
    light = new THREE.DirectionalLight(col, L.power);
    light.target.position.set(0, 0, -1);
    light.add(light.target);
    Object.assign(light.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.1, far: 200 });
    // Gölge kamerası için ışığı kendi ekseninde geri çek (yön aynı kalır)
    light.position.set(0, 0, 50);
  } else if (L.type === 'spot') {
    light = new THREE.SpotLight(col, L.power * W2CD, 0, L.angle * DEG / 2, L.blend, 2);
    // three.js kurucusu konumu DEFAULT_UP'a koyar; Z-yukarı düzende bu (0,0,1) olur ve ışık nesnenin 1 m
    // gerisinden yanar (yarışmada 17 tasarımcı bu yüzden ışık havuzunu masaya düşüremedi). Konum nesnenindir.
    light.position.set(0, 0, 0);
    light.target.position.set(0, 0, -1);
    light.add(light.target);
  } else if (L.type === 'area') {
    // Dikdörtgen alan ışığı (yerel −Z'ye bakar, size: [X genişliği, Y yüksekliği] m). Işın izleyici gerçek alan olarak örnekler;
    // raster yaklaşımı geniş, yumuşak kenarlı bir spot (normal yönündeki şiddet = 0,8·P: nokta ışıkla aynı toplam akı).
    const [aw, ah] = L.size || [1, 1];
    light = new THREE.SpotLight(col, lightIntensity(L), 0, 80 * DEG, 1, 2);
    light.position.set(0, 0, 0);
    light.target.position.set(0, 0, -1);
    light.add(light.target);
    light.userData.area = { w: aw, h: ah, power: L.power };
  } else {
    light = new THREE.PointLight(col, L.power * W2CD, 0, 2);
  }
  light.castShadow = !!L.shadow;
  // Işın izleyici için ışık boyutu: nokta/spot yarıçapı (m), güneşte açısal çap (derece) → yumuşak gölge
  light.userData.radius = L.radius ?? 0.1;
  light.userData.angularRadius = ((L.sunAngle ?? 1.5) * DEG) / 2;
  light.shadow.mapSize.set(L.type === 'sun' ? 2048 : 1024, L.type === 'sun' ? 2048 : 1024);
  if (L.type === 'sun' && L.shadowSize) Object.assign(light.shadow.camera, { left: -L.shadowSize, right: L.shadowSize, top: L.shadowSize, bottom: -L.shadowSize });
  light.shadow.bias = L.shadowBias ?? -0.0005;
  light.shadow.normalBias = L.normalBias ?? 0.02;
  if (L.shadowMap) light.shadow.mapSize.set(L.shadowMap, L.shadowMap);
  if (L.type !== 'sun') {
    // Gölge kamerası: three varsayılanı near 0,5 m; masa ölçeğinde (lamba, el feneri) yakındaki her şey gölge dışında kalır
    light.shadow.camera.near = L.shadowNear ?? 0.02;
    light.shadow.camera.far = L.shadowFar ?? 200;
  }
  if (light.shadow.radius !== undefined) light.shadow.radius = 3;
  obj.add(light);
  obj.userData.light = light;
  // Simge
  let pts = [];
  const circle = (r, z = 0) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(b) * r, Math.sin(b) * r, z); } };
  circle(0.15); circle(0.22);
  if (L.type === 'sun') for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pts.push(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0, Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0); }
  const icMat = lineMat();
  const billboard = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), icMat);
  pts = [];
  if (L.type === 'sun') {
    pts.push(0, 0, 0, 0, 0, -2.5);
  } else if (L.type === 'spot') {
    const r = Math.tan((L.angle * DEG) / 2) * 1.5;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; pts.push(0, 0, 0, Math.cos(a) * r, Math.sin(a) * r, -1.5); }
    circle(r, -1.5);
  }
  if (L.type === 'area') {
    const [aw, ah] = L.size || [1, 1], x = aw / 2, y = ah / 2;
    pts.push(-x, -y, 0, x, -y, 0, x, -y, 0, x, y, 0, x, y, 0, -x, y, 0, -x, y, 0, -x, -y, 0, 0, 0, 0, 0, 0, -0.5);
  }
  if (L.type === 'point') pts.push(0, 0, 0, 0, 0, 0);
  const icon = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), icMat);
  icon.add(billboard);
  setHelperLayer(icon);
  obj.add(icon);
  obj.userData.icon = icon;
  obj.userData.billboard = billboard;
  applyShading();
}

function applyMaterial(obj) {
  const m = obj.material, d = obj.userData.mat;
  m.color.set(d.color); m.metalness = d.metal; m.roughness = d.rough;
  m.emissive.set(d.emissive); m.emissiveIntensity = d.emissiveStrength;
  m.opacity = d.opacity;
  m.clearcoat = d.clearcoat || 0; m.clearcoatRoughness = d.clearcoatRough ?? 0.05;
  m.sheen = d.sheen || 0; m.sheenColor.set(d.sheenColor || '#ffffff'); m.sheenRoughness = d.sheenRough ?? 0.5;
  m.transmission = d.transmission || 0; m.ior = d.ior ?? 1.45; m.thickness = d.thickness ?? 0.5;
  m.specularIntensity = d.specular ?? 1;   // yansıma şiddeti (saç teli gibi ince yüzeylerde kısılır)
  // Doku haritaları (yalnız ham ağlar): map, normalMap, roughnessMap, clearcoatNormalMap…
  const maps = obj.userData.maps;
  if (maps) {
    for (const k of ['map', 'normalMap', 'roughnessMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'aoMap', 'alphaMap', 'specularIntensityMap', 'thicknessMap']) {
      const t = maps[k] || null;
      if (m[k] !== t) { m[k] = t; m.needsUpdate = true; }
      if (t && !t.userData.bicimInit) { t.userData.bicimInit = true; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (k === 'map') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }
    }
    if (maps.normalScale != null) m.normalScale.setScalar(maps.normalScale);
    if (maps.clearcoatNormalScale != null) m.clearcoatNormalScale.setScalar(maps.clearcoatNormalScale);
    if (maps.alphaTest != null) m.alphaTest = maps.alphaTest;
  }
  // Deri gölgelendirici (skin: {wrap, tint}): ön-tümleşik saçılma yaklaşımı. Kanal başına sarmalı (wrap)
  // Lambert ve kanal başına normal karışımı: kırmızı ışık derinde saçıldığı için pürüzsüz geometri
  // normalini, mavi ise gözenekli normal haritasını izler. Gölge sınırında kırmızımsı geçiş kendiliğinden oluşur.
  const skin = d.skin;
  if (skin) {
    const key = 'skin' + JSON.stringify(skin) + (obj.userData.shaderKey || '');
    if (m.userData.skinKey !== key) {
      m.userData.skinKey = key; m.userData.sss = -1;
      const w = skin.wrap ?? 0.45, mixN = skin.normalMix || [0.25, 0.65, 0.85], ws = skin.wrapRGB || [1, 0.42, 0.26];
      const f3 = a => `vec3(${a.map(x => (+x).toFixed(4)).join(',')})`;
      m.onBeforeCompile = sh => {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvec3 skinGeoN; float skinThin = 0.0;')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nskinGeoN = nonPerturbedNormal;')
          .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
            'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
            `{
              vec3 mn = ${f3(mixN)}, wr = ${(+w).toFixed(4)} * ${f3(ws)};
              vec3 L = directLight.direction;
              vec3 ndl = vec3(dot(normalize(mix(skinGeoN, geometryNormal, mn.x)), L), dot(normalize(mix(skinGeoN, geometryNormal, mn.y)), L), dot(normalize(mix(skinGeoN, geometryNormal, mn.z)), L));
              vec3 dif = pow(clamp((ndl + wr) / (1.0 + wr), 0.0, 1.0), vec3(1.0) + wr);
              reflectedLight.directDiffuse += dif * directLight.color * diffuseBRDF * ( 1.0 - F );
              // ince bölgelerden (kulak, burun kanadı) geçen ışık: arkadan gelen ışık kırmızımsı sızar
              float bt = clamp(dot(-skinGeoN, L) * 0.7 + 0.3, 0.0, 1.0);
              reflectedLight.directDiffuse += skinThin * bt * bt * directLight.color * material.diffuseColor * vec3(1.0, 0.32, 0.16) * ${(+(skin.trans ?? 0.9)).toFixed(3)};
            }`));
        // Kütüphane kancası: ör. çizim anında yordamsal mikro kabartı (lib/gercek.js)
        if (obj.userData.shaderHook) obj.userData.shaderHook(sh);
      };
      m.customProgramCacheKey = () => key;
      m.needsUpdate = true;
    }
  } else if (m.userData.skinKey) { m.userData.skinKey = null; m.userData.sss = -1; }
  // Yüzey altı saçılma yaklaşımı: ışığın yüzeyin altından sızdığı yumuşak, renkli "sarma" aydınlatma.
  // Yordamsal kaplama (surf): nesne uzayında gürültüyle boya dalgası/tozu, ahşap damarı, deri dokusu, metal oksidi.
  const sss = skin ? -1 : d.subsurface || 0;
  // Röntgen kenarı (rim: {min, pow}): saydamlık bakış açısına bağlı; yüzü kameraya dönük yüzeyler neredeyse görünmez,
  // dış hatlar belirgin. Yarı saydam gövdede iç katmanların buruşuk görünmesini önler.
  const rimKey = !skin && d.rim ? JSON.stringify(d.rim) : '';
  const surfKey = (!skin && d.surf ? JSON.stringify(d.surf) : '') + rimKey;
  m.userData.surf = !skin && d.surf ? d.surf : null;
  m.userData.thin = !!d.thin;   // ışın izleyicide ince cam (ampul): Fresnel yansıması + düz geçiş; raster'da opaklık   // ışın izleyici aynı kaplamayı kendi gölgelendiricisinde çizer
  if (!skin && ((m.userData.sss || 0) !== sss || m.userData.sssColor !== d.subsurfaceColor || (m.userData.surfKey || '') !== surfKey)) {
    m.userData.sss = sss; m.userData.sssColor = d.subsurfaceColor; m.userData.surfKey = surfKey;
    const surf = !skin && d.surf ? d.surf : null, rim = rimKey ? d.rim : null;
    m.onBeforeCompile = (sss > 0 || surf || rim) ? sh => {
      if (sss > 0) {
        sh.uniforms.sssAmt = { value: sss }; sh.uniforms.sssCol = { value: new THREE.Color(d.subsurfaceColor || '#ff6a4a') };
        sh.fragmentShader = 'uniform float sssAmt; uniform vec3 sssCol;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += sssAmt * sssCol * diffuseColor.rgb * (reflectedLight.directDiffuse * 0.6 + 0.08);');
      }
      if (surf) surfShader(sh, surf);
      if (rim) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>',
        `{ float rimNV = abs(dot(normalize(normal), normalize(vViewPosition)));
           diffuseColor.a *= mix(${(+(rim.min ?? 0.1)).toFixed(3)}, 1.0, pow(1.0 - rimNV, ${(+(rim.pow ?? 3)).toFixed(3)})); }
        #include <lights_fragment_begin>`);
    } : () => {};
    m.customProgramCacheKey = () => 'sss' + (sss > 0 ? sss + (d.subsurfaceColor || '') : '0') + surfKey;
    m.needsUpdate = true;
  }
  const tr = d.opacity < 1;
  const bl = d.blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending;
  if (m.transparent !== tr || m.blending !== bl || !m.userData.init) { m.transparent = tr; m.blending = bl; m.needsUpdate = true; m.userData.init = true; }
  m.depthWrite = !tr;
  const side = d.side === 'double' ? THREE.DoubleSide : d.side === 'back' ? THREE.BackSide : THREE.FrontSide;
  if (m.side !== side) { m.side = side; m.needsUpdate = true; }
  obj.castShadow = obj.userData.castShadow !== false && !tr;
  // saydam ince kabuklarda (cam) gölge sivilcesi kumlanma yapar: gölge almaz (d.receiveShadow ile zorlanabilir)
  obj.receiveShadow = d.receiveShadow != null ? !!d.receiveShadow : !tr;
}

/* Yordamsal kaplama gölgelendiricisi. surf: {type: paint|wood|leather|rubber|metal|iron|chrome|fabric, dust, scale}.
 * Nesne uzayı konumuyla çalışır (ağ dönse de desen yüzeye yapışık). Kabartı ekran türeviyle (bump) uygulanır ve
 * piksel izi desen boyuna yaklaştıkça söner (moiré/titreşim olmaz). */
const SURF_GLSL = `
varying vec3 vSurfP;
float sfH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sfN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfH(i), sfH(i + vec3(1,0,0)), f.x), mix(sfH(i + vec3(0,1,0)), sfH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sfH(i + vec3(0,0,1)), sfH(i + vec3(1,0,1)), f.x), mix(sfH(i + vec3(0,1,1)), sfH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sfF(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * sfN(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
vec3 sfH3(vec3 p) { return vec3(sfH(p), sfH(p + vec3(31.7, 4.1, 7.3)), sfH(p + vec3(5.3, 17.9, 23.1))); }
// Voronoi hücresi: x = en yakın, y = ikinci yakın uzaklık, z = hücre karması (taş başına renk)
vec3 sfVor(vec3 x) { vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, h = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 g = vec3(a, b, c), r = g + 0.15 + 0.7 * sfH3(i + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; h = sfH(i + g + vec3(0.37, 0.11, 0.73)); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), h); }
float sfWoodG(vec3 sq) { float r = fract(length(sq.yz) * 26.0 + sfF(sq * vec3(1.2, 7.0, 7.0)) * 3.5 + sq.x * 0.6);
  return smoothstep(0.0, 0.12, r) * smoothstep(0.7, 0.3, r); }
float sfK(float lam) { return clamp(1.0 - length(fwidth(vSurfP)) / (lam * 0.35), 0.0, 1.0); }
vec3 sfBump(vec3 n, float h, vec3 vpos) {
  vec3 sx = dFdx(-vpos), sy = dFdy(-vpos), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - g);
}`;
function surfShader(sh, o) {
  const f = x => (+x).toFixed(5), sc = f(o.scale ?? 1), dust = f(o.dust ?? 0);
  const T = o.type;
  // axis: damar/fırça yönü ('x' varsayılan, 'y', 'z'); offset: desen merkezi kayması [x,y,z] (m)
  const off = o.offset ? `vec3(${o.offset.map(f).join(',')})` : 'vec3(0.0)';
  const sw = { x: '.xyz', y: '.yxz', z: '.zxy' }[o.axis || 'x'] || '.xyz';
  const AX = `(vSurfP + ${off})${sw}`;
  const dTop = f(o.dustTop ?? 0.62);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurfP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfP = position;');
  let col = '', rgh = '', nrm = '', cc = '';
  if (T === 'paint') {
    col = `float sfD = ${dust} * smoothstep(${dTop}, ${dTop} * 0.2, vSurfP.z) * (0.55 + 0.45 * sfF(vSurfP * 5.0));
      diffuseColor.rgb *= 0.975 + 0.05 * sfF(vSurfP * 1.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.37, 0.31), sfD * 0.55);`;
    rgh = `roughnessFactor = clamp(roughnessFactor + sfD * 0.45 + (sfF(vSurfP * 3.1) - 0.5) * 0.06, 0.02, 1.0);`;
    nrm = `float sfW = (sfF(vSurfP * 4.5 * ${sc}) - 0.5) * 0.0006 * sfK(0.12);`;
    cc = `#ifdef USE_CLEARCOAT
    clearcoatNormal = sfBump(clearcoatNormal, sfW, vViewPosition);
    #endif`;   // vernik yoksa clearcoatNormal tanımsız (derleme hatası)
  } else if (T === 'wood') {
    col = `vec3 sq = ${AX} * ${sc}; float sfR = fract(length(sq.yz) * 26.0 + sfF(sq * vec3(1.2, 7.0, 7.0)) * 3.5 + sq.x * 0.6);
      float sfB = smoothstep(0.0, 0.12, sfR) * smoothstep(0.7, 0.3, sfR);
      diffuseColor.rgb *= mix(0.72, 1.12, sfB) * (0.88 + 0.24 * sfF(sq * vec3(0.7, 16.0, 16.0)));`;
    rgh = `roughnessFactor = clamp(roughnessFactor + (1.0 - sfB) * 0.12, 0.02, 1.0);`;
    nrm = `float sfW = sfB * 0.0005 * sfK(0.012);`;
  } else if (T === 'leather') {
    col = `float sfG = sfN(vSurfP * 330.0 * ${sc}), sfC = sfF(vSurfP * 22.0);
      diffuseColor.rgb *= 0.86 + 0.2 * sfC;`;
    rgh = `roughnessFactor = clamp(roughnessFactor + (sfG - 0.5) * 0.18 * sfK(0.004) - (sfC - 0.5) * 0.1, 0.05, 1.0);`;
    nrm = `float sfW = (sfG - 0.5) * 0.00022 * sfK(0.004) + (sfF(vSurfP * 45.0) - 0.5) * 0.0006 * sfK(0.03);`;
  } else if (T === 'rubber') {
    col = `float sfD = sfF(vSurfP * 9.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.225, 0.21), clamp(${dust} * (0.08 + sfD * 0.3), 0.0, 0.35));`;
    rgh = `roughnessFactor = clamp(roughnessFactor + (sfD - 0.5) * 0.1 + ${dust} * 0.08, 0.05, 1.0);`;
  } else if (T === 'metal' || T === 'iron') {
    const ox = T === 'iron' ? 'vec3(0.2, 0.15, 0.12)' : 'diffuseColor.rgb * vec3(0.55, 0.5, 0.38)';
    col = `float sfT = smoothstep(0.42, 0.78, sfF(vSurfP * 6.0 * ${sc}));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${ox}, sfT * ${T === 'iron' ? 0.16 : 0.3});`;
    rgh = `roughnessFactor = clamp(roughnessFactor + sfT * 0.22 + (sfF(vSurfP * 28.0) - 0.5) * 0.06, 0.03, 1.0);`;
    if (T === 'iron') nrm = `float sfW = (sfF(vSurfP * 70.0) - 0.5) * 0.0004 * sfK(0.01);`;
  } else if (T === 'chrome') {
    rgh = `roughnessFactor = clamp(roughnessFactor + smoothstep(0.55, 0.82, sfF(vSurfP * 3.5)) * 0.07, 0.02, 1.0);`;
  } else if (T === 'concrete') {
    // ham beton: lekeli gri, kabarcık boşlukları (koyu nokta), pürüzlü
    col = `vec3 sq = vSurfP * ${sc}; float sfM = sfF(sq * 3.0), sfP = sfN(sq * 160.0);
      float sfV = smoothstep(0.82, 0.9, sfP) * sfK(0.006);
      diffuseColor.rgb *= (0.84 + 0.26 * sfM) * (1.0 - 0.45 * sfV) * (0.94 + 0.08 * sfF(sq * 40.0));`;
    rgh = `roughnessFactor = clamp(max(roughnessFactor, 0.78) + (sfM - 0.5) * 0.12, 0.3, 1.0);`;
    nrm = `float sfW = ((sfF(sq * 55.0) - 0.5) * 0.0005 - sfV * 0.0008) * sfK(0.008);`;
  } else if (T === 'marble') {
    // mermer: çalkantılı damarlar (vein rengi), parlatılmış
    const vein = new THREE.Color(o.vein || '#6d6a66');
    col = `vec3 sq = ${AX} * ${sc}; float sfT = sfF(sq * 2.2) * 6.0 + sfF(sq * 9.0) * 1.2;
      float sfVn = pow(1.0 - abs(sin(sq.x * 7.0 + sq.y * 3.0 + sfT)), 9.0);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.95 + 0.06 * sfF(sq * 5.0)), vec3(${vein.r.toFixed(3)}, ${vein.g.toFixed(3)}, ${vein.b.toFixed(3)}), sfVn * 0.8);`;
    rgh = `roughnessFactor = clamp(roughnessFactor + sfVn * 0.05, 0.02, 1.0);`;
  } else if (T === 'brushed') {
    // fırçalanmış metal: axis boyunca ince çizgiler (pürüz ve parlaklık dalgası)
    col = `vec3 sq = ${AX} * ${sc}; float sfL = sfN(sq * vec3(3.0, 1400.0, 1400.0)) * sfK(0.0015) + 0.5 * (1.0 - sfK(0.0015));
      diffuseColor.rgb *= 0.93 + 0.1 * sfL;`;
    rgh = `roughnessFactor = clamp(roughnessFactor + (sfL - 0.5) * 0.16, 0.04, 1.0);`;
    nrm = `float sfW = (sfL - 0.5) * 0.00008 * sfK(0.0015);`;
  } else if (T === 'stone') {
    // taş duvar: düzensiz yatık taşlar (Voronoi, yatayda uzun), taş başına renk, çukur derz (vein = derz rengi)
    const v = new THREE.Color(o.vein || '#b9b0a0'), vc = `vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)})`;
    col = `vec3 sfV = sfVor((vSurfP + ${off}) * ${sc} * vec3(1.0, 1.0, 1.9)); float sfE = sfV.y - sfV.x;
      float sfMo = 1.0 - smoothstep(0.018, 0.04, sfE);
      float sfH1 = sfH(vec3(sfV.z * 91.0, 3.0, 7.0)), sfH2 = sfH(vec3(sfV.z * 37.0, 11.0, 5.0));
      vec3 sfSt = diffuseColor.rgb * (0.68 + 0.6 * sfV.z) * mix(vec3(1.0), mix(vec3(1.12, 0.98, 0.8), vec3(0.86, 0.9, 0.95), step(0.5, sfH2)), sfH1 * 0.8)
        * (0.8 + 0.4 * sfF(vSurfP * 9.0)) * (0.9 + 0.2 * sfF(vSurfP * 45.0)) * mix(0.7, 1.0, smoothstep(0.03, 0.16, sfE));
      diffuseColor.rgb = mix(sfSt, ${vc} * (0.9 + 0.2 * sfF(vSurfP * 60.0)), sfMo);`;
    rgh = `roughnessFactor = clamp(mix(max(roughnessFactor, 0.7) + (sfV.z - 0.5) * 0.15, 0.95, sfMo), 0.3, 1.0);`;
    nrm = `float sfW = (smoothstep(0.0, 0.3, sfE) * 0.012 + (sfF(vSurfP * 14.0) - 0.5) * 0.004 + (sfF(vSurfP * 40.0) - 0.5) * 0.0015) * sfK(0.04);`;
  } else if (T === 'tile') {
    // karo: axis karonun normal eksenidir (zemin 'z', y'ye bakan duvar 'y'); scale = metrede karo sayısı; vein = derz rengi
    const v = new THREE.Color(o.vein || '#9d978d'), vc = `vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)})`;
    col = `vec2 sfG2 = ${AX}.yz * ${sc}; vec2 sfC = floor(sfG2), sfFr = fract(sfG2);
      float sfEd = min(min(sfFr.x, 1.0 - sfFr.x), min(sfFr.y, 1.0 - sfFr.y)), sfWg = 0.0028 * ${sc};
      float sfGr = mix(min(sfWg * 3.0, 1.0), 1.0 - smoothstep(sfWg * 0.55, sfWg, sfEd), sfK(0.006 / ${sc} * 1.67)), sfTh = sfH(vec3(sfC, 1.3));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.93 + 0.12 * sfTh) * (0.97 + 0.06 * sfF(vSurfP * 7.0)), ${vc}, sfGr);`;
    rgh = `roughnessFactor = clamp(mix(roughnessFactor + (sfTh - 0.5) * 0.08, 0.95, sfGr), 0.02, 1.0);`;
    nrm = `float sfW = (-sfGr * 0.0015 + (sfTh - 0.5) * 0.0004) * sfK(0.004);`;
  } else if (T === 'plaster') {
    // dış sıva: mala lekeleri, ince kum taneleri, alt kenarda yağmur kiri (dust, dustTop: kir yüksekliği; offset ile taban)
    col = `float sfD = ${dust} * smoothstep(${dTop}, ${dTop} * 0.2, (vSurfP + ${off}).z) * (0.5 + 0.5 * sfF(vSurfP * vec3(9.0, 9.0, 1.5)));
      vec3 sfQp = vSurfP + ${off};
      diffuseColor.rgb *= (0.955 + 0.07 * sfF(sfQp * 0.9)) * (0.985 + 0.03 * sfF(sfQp * 14.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.41, 0.36), sfD * 0.5);`;
    rgh = `roughnessFactor = clamp(max(roughnessFactor, 0.8) + sfD * 0.1, 0.3, 1.0);`;
    nrm = `float sfW = (sfN(vSurfP * 700.0) - 0.5) * 0.00025 * sfK(0.0015) + (sfF(vSurfP * 22.0) - 0.5) * 0.0008 * sfK(0.05);`;
  } else if (T === 'parquet') {
    // parke: axis = zemin normali ('z'); tahtalar ikinci eksen boyunca, scale = metrede tahta sırası; şaşırtmalı ekler, tahta başına ton
    col = `vec3 sfQ = ${AX}; float sfRow = floor(sfQ.z * ${sc}), sfU = sfQ.y + sfH(vec3(sfRow, 4.0, 1.0)) * 1.4;
      float sfSeg = floor(sfU / 1.4), sfFu = fract(sfU / 1.4) * 1.4, sfFv = fract(sfQ.z * ${sc}) / ${sc};
      float sfEd2 = min(min(sfFu, 1.4 - sfFu), min(sfFv, 1.0 / ${sc} - sfFv)), sfPh = sfH(vec3(sfRow, sfSeg, 2.1));
      float sfGr = mix(0.004 * ${sc}, 1.0 - smoothstep(0.0006, 0.0013, sfEd2), sfK(0.004));
      float sfB = sfWoodG(vec3(sfU * 0.8, sfQ.z + 0.3 + sfPh * 0.4, sfQ.x - 0.25 - sfPh * 0.3));
      diffuseColor.rgb *= mix(0.72, 1.12, sfB) * (0.8 + 0.35 * sfPh) * (1.0 - sfGr * 0.6);`;
    rgh = `roughnessFactor = clamp(roughnessFactor + (1.0 - sfB) * 0.1 + sfGr * 0.3, 0.02, 1.0);`;
    nrm = `float sfW = (-sfGr * 0.0008 + sfB * 0.0002) * sfK(0.004);`;
  } else if (T === 'meadow') {
    const v = new THREE.Color(o.vein || '#4a5230'), vc = `vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)})`;
    col = `vec3 sfQ = vSurfP * ${sc}; float sfA = sfF(sfQ * 0.9 + vec3(4.0, 1.0, 0.0)), sfB2 = sfF(sfQ * 2.7 + vec3(9.0, 3.0, 0.0)), sfC2 = sfF(sfQ * 7.0);
      float sfSc = smoothstep(0.47, 0.56, sfA * 0.6 + sfB2 * 0.4), sfSo = smoothstep(0.54, 0.62, sfF(sfQ * 1.6 + vec3(2.0, 8.0, 0.0))) * (1.0 - sfSc);
      vec3 sfCo = mix(diffuseColor.rgb * (0.62 + 0.8 * sfC2) * mix(vec3(1.0), vec3(1.08, 1.0, 0.86), sfB2), ${vc} * (0.7 + 0.5 * sfC2), sfSc * 0.9);
      sfCo = mix(sfCo, vec3(0.42, 0.3, 0.22) * (0.8 + 0.4 * sfC2), sfSo * 0.7);
      diffuseColor.rgb = sfCo * (0.9 + 0.2 * sfN(vSurfP * 45.0));`;
    rgh = `roughnessFactor = 1.0;`;
  } else if (T === 'foliage') {
    // yaprak kütlesi (ışın izleyicideki eşi: pathtracer.js T == 16)
    const v = new THREE.Color(o.vein || '#a0a890'), vc = `vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)})`;
    col = `vec3 sfV = sfVor(vSurfP * ${sc}), sfW2 = sfVor(vSurfP * ${sc} * 3.1 + 7.0); float sfE = sfV.y - sfV.x;
      float sfGp = 1.0 - smoothstep(0.0, 0.22, sfE) * smoothstep(1.05, 0.55, sfV.x), sfHh = sfH(vec3(sfV.z * 71.0, 1.0, 4.0));
      diffuseColor.rgb *= (0.7 + 0.6 * sfV.z) * (0.8 + 0.35 * (1.0 - sfW2.x)) * mix(1.0, 0.28, sfGp);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${vc} * (0.7 + 0.5 * (1.0 - sfW2.x)) * mix(1.0, 0.3, sfGp), step(0.72, sfHh) * 0.75);`;
    rgh = `roughnessFactor = clamp(roughnessFactor + sfGp * 0.2, 0.3, 1.0);`;
    nrm = `float sfW = ((1.0 - sfV.x) * (1.0 - sfV.x) * 0.9 + (1.0 - sfW2.x) * 0.25) / ${sc} * 0.35;`;
  } else if (T === 'fabric') {
    col = `diffuseColor.rgb *= 0.9 + 0.1 * mix(0.5, sfN(vSurfP * 420.0), sfK(0.003)) + 0.06 * (sfF(vSurfP * 6.0) - 0.5);`;
  }
  let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SURF_GLSL)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + col)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rgh);
  if (nrm) {
    fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + nrm + '\nnormal = sfBump(normal, sfW, vViewPosition);');
    if (cc) fs = fs.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + cc);
  }
  sh.fragmentShader = fs;
}

function evaluated(obj) { return PM.applyModifiers(obj.userData.pm, obj.userData.mods); }

function rebuildMesh(obj) {
  if (obj.userData.raw) {
    const g = obj.geometry;
    obj.userData.evalCount = { v: g.attributes.position.count, f: (g.index ? g.index.count : g.attributes.position.count) / 3 };
    return;
  }
  const ev = evaluated(obj);
  obj.geometry.dispose();
  obj.geometry = PM.toGeometry(ev, obj.userData.smooth);
  const e = obj.userData.edges;
  e.geometry.dispose();
  e.geometry = PM.edgesGeometry(ev);
  obj.userData.hull.geometry.dispose();
  obj.userData.hull.geometry = PM.toGeometry(ev, true);
  obj.userData.evalCount = { v: ev.verts.length, f: ev.faces.length };
  if (S.mode === 'edit' && obj === S.active) rebuildEditOverlay();
}

function serializeObject(o) {
  const d = { id: o.userData.id, name: o.name, kind: o.userData.kind, visible: o.visible, p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: o.scale.toArray(), keys: o.userData.keys, parent: parentOf(o)?.userData.id ?? null };
  if (o.userData.noise?.length) { d.noise = o.userData.noise; if (o.userData.rest) d.rest = o.userData.rest; }
  if (d.kind === 'mesh') Object.assign(d, { mesh: o.userData.pm.toJSON(), smooth: o.userData.smooth, mods: o.userData.mods, mat: o.userData.mat, castShadow: o.userData.castShadow });
  if (d.kind === 'light') d.light = { ...o.userData.lightData };
  if (d.kind === 'camera') d.camera = { ...o.userData.camData };
  return d;
}

function serialize() {
  return {
    app: 'bicim', version: 1,
    objects: S.objects.map(serializeObject),
    selected: [...S.selected].map(o => o.userData.id), active: S.active?.userData.id ?? null,
    mode: S.mode, selectMode: S.selectMode, editSel: [...S.editSel],
    frame: S.frame, start: S.start, end: S.end, fps: S.fps,
    cursor: S.cursor.toArray(), world: { ...S.world }, render: { ...S.render },
    sceneCamera: S.sceneCamera, nextId: S.nextId,
    markers: S.markers.map(m => ({ ...m })), titles: S.titles.map(t => ({ ...t })), post: { ...S.post },
  };
}

function clearScene() {
  for (const o of S.objects) { o.removeFromParent(); o.geometry?.dispose(); }
  S.objects = []; S.selected.clear(); S.active = null;
  frameHooks.length = 0;
}

function deserialize(data, keepView = true) {
  if (nav.lookThrough) nav.lookThrough = null;
  clearScene();
  S.nextId = data.nextId || 1;
  for (const d of data.objects || []) createObject(d);
  const byId = id => S.objects.find(o => o.userData.id === id) || null;
  for (const d of data.objects || []) if (d.parent != null) { const c = byId(d.id), p = byId(d.parent); if (c && p && c !== p) p.add(c); }
  S.markers = (data.markers || []).map(m => ({ ...m }));
  S.titles = (data.titles || []).map(t => ({ ...t }));
  S.post = { ...POST_DEFAULTS, ...(data.post || { enabled: false }) };
  for (const id of data.selected || []) { const o = byId(id); if (o) S.selected.add(o); }
  S.active = byId(data.active);
  S.frame = data.frame ?? 1; S.start = data.start ?? 1; S.end = data.end ?? 120; S.fps = data.fps ?? 24;
  S.cursor.fromArray(data.cursor || [0, 0, 0]);
  Object.assign(S.world, { fog: 0, fogColor: null, sky: null }, data.world || {});
  Object.assign(S.render, data.render || {});
  S.sceneCamera = data.sceneCamera ?? S.objects.find(o => o.userData.kind === 'camera')?.userData.id ?? null;
  S.selectMode = data.selectMode || 'vert';
  S.mode = 'object';
  if (data.mode === 'edit' && S.active?.userData.kind === 'mesh') {
    S.mode = 'edit';
    S.editSel = new Set((data.editSel || []).filter(i => i < S.active.userData.pm.verts.length));
  } else S.editSel = new Set();
  if (!keepView) nav.update();
  applyShading();
  syncModeUI();
  changed({ outliner: true });
}

/* ======================= Geri al / Kaydet ======================= */
const undo = { stack: [], idx: -1 };
let autosaveTimer = 0;
function pushUndo(label) {
  const snap = JSON.stringify(serialize());
  undo.stack.length = undo.idx + 1;
  undo.stack.push({ label, snap });
  if (undo.stack.length > 100) undo.stack.shift();
  undo.idx = undo.stack.length - 1;
  clearTimeout(autosaveTimer);
  if (HEADLESS) return;
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem('bicim.autosave', snap); $('#savestate').textContent = 'Otomatik kaydedildi ' + new Date().toLocaleTimeString('tr-TR'); } catch { /* kota dolu */ }
  }, 600);
}
function replaceUndoTop() { if (undo.idx >= 0) undo.stack[undo.idx].snap = JSON.stringify(serialize()); }
function doUndo() {
  if (T) cancelTransform();
  if (undo.idx <= 0) return toast('Geri alınacak işlem yok');
  const label = undo.stack[undo.idx].label;
  undo.idx--;
  deserialize(JSON.parse(undo.stack[undo.idx].snap));
  lastOp = null; renderLastOp();
  toast('Geri alındı: ' + label);
}
function doRedo() {
  if (undo.idx >= undo.stack.length - 1) return toast('Yinelenecek işlem yok');
  undo.idx++;
  deserialize(JSON.parse(undo.stack[undo.idx].snap));
  toast('Yinelendi: ' + undo.stack[undo.idx].label);
}

/* ======================= Değişiklik bildirimi ======================= */
let dirty = { outliner: true, props: true, timeline: true };
function changed(what = {}) {
  dirty.props = true; dirty.timeline = true;
  if (what.outliner) dirty.outliner = true;
  updateSelectionVisuals();
}

function updateSelectionVisuals() {
  for (const o of S.objects) {
    const isSel = S.selected.has(o);
    if (o.userData.kind === 'mesh') {
      const show = isSel && S.mode === 'object' && S.shading !== 'wire';
      const m = o.material, h = o.userData.hull;
      h.visible = show;
      h.material.uniforms.color.value.set(o === S.active ? 0xffaa40 : 0xe36d00);
      m.stencilWrite = show; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp;
      o.userData.edges.material.color.set(isSel && S.mode === 'object' ? (o === S.active ? 0xffcc66 : 0xff9a1f) : 0x111111);
    } else if (o.userData.icon) {
      o.userData.icon.material.color.set(isSel ? (o === S.active ? 0xffcc66 : 0xff9a1f) : 0x111111);
    }
  }
  updateGizmo();
}

/* ======================= Görünüm modları ======================= */
function applyShading() {
  const m = S.shading, rendered = m === 'rendered' || m === 'path';
  studio.visible = m === 'solid' || m === 'wire';
  worldHemi.visible = rendered;
  const wc = new THREE.Color(S.world.color);
  worldHemi.color.copy(wc); worldHemi.groundColor.copy(wc).multiplyScalar(0.45); worldHemi.intensity = S.world.strength * 2.2;
  scene.environment = m === 'material' || (rendered && S.world.useEnv) ? envTex : m === 'solid' ? envTex : null;
  scene.environmentIntensity = m === 'solid' ? 0.35 : rendered ? S.world.strength : 1;
  scene.background = rendered ? wc : VP_BG;
  const sky = rendered ? skyTextures() : null;
  if (sky) {
    scene.background = sky.tex; scene.backgroundRotation.set(-Math.PI / 2, 0, 0);
    scene.environment = sky.env; scene.environmentRotation.set(-Math.PI / 2, 0, 0);
    scene.environmentIntensity = S.world.strength;
    worldHemi.visible = false;
  } else { scene.backgroundRotation.set(0, 0, 0); scene.environmentRotation.set(0, 0, 0); }
  scene.fog = rendered && S.world.fog > 0 ? new THREE.FogExp2(S.world.fogColor || S.world.sky?.horizon || S.world.color, S.world.fog) : null;
  // post({toneMap}): 'agx' (varsayılan, gerçekçi; doygun renkleri parlak ışıkta soldurur), 'neutral' (renkleri korur), 'aces'
  const TM = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping, aces: THREE.ACESFilmicToneMapping };
  renderer.toneMapping = m === 'solid' || m === 'wire' ? THREE.NeutralToneMapping : TM[S.post.toneMap] ?? THREE.AgXToneMapping;
  for (const o of S.objects) {
    if (o.userData.kind === 'light') { o.userData.light.visible = rendered; o.userData.light.castShadow = rendered && S.render.shadows && o.userData.lightData.shadow; }
    if (o.userData.kind === 'mesh') {
      o.material.visible = m !== 'wire';
      o.userData.edges.visible = m === 'wire' && !(S.mode === 'edit' && o === S.active);
      const xr = S.xray && m !== 'wire';
      o.material.transparent = xr || o.userData.mat.opacity < 1;
      o.material.opacity = xr ? Math.min(0.45, o.userData.mat.opacity) : o.userData.mat.opacity;
      o.material.depthWrite = !xr && o.userData.mat.opacity >= 1;
      const edit = S.mode === 'edit' && o === S.active;
      o.material.polygonOffset = edit; o.material.polygonOffsetFactor = 2; o.material.polygonOffsetUnits = 8;
    }
  }
  editPts.material.depthTest = editLines.material.depthTest = !S.xray;
  document.querySelectorAll('#shading button').forEach(b => b.classList.toggle('on', b.dataset.shade === m));
  $('#xray').classList.toggle('on', S.xray);
  updateSelectionVisuals();
}

/* ======================= Düzenleme modu ======================= */
function rebuildEditOverlay() {
  const o = S.active;
  if (S.mode !== 'edit' || !o) { editOverlay.visible = false; return; }
  editOverlay.visible = true;
  const pm = o.userData.pm, sel = S.editSel;
  const vp = [], vc = [];
  const cSel = new THREE.Color(0xff9a1f), cAct = new THREE.Color(0xffffff), cN = new THREE.Color(0x101010);
  if (S.selectMode === 'vert') {
    pm.verts.forEach((v, i) => { vp.push(v.x, v.y, v.z); const c = sel.has(i) ? cSel : cN; vc.push(c.r, c.g, c.b); });
  } else if (S.selectMode === 'face') {
    // Yüz merkez noktaları
    pm.faces.forEach(f => { const c = pm.faceCenter(f); vp.push(c.x, c.y, c.z); const s = f.every(i => sel.has(i)) ? cSel : cN; vc.push(s.r, s.g, s.b); });
  }
  editPts.geometry.dispose();
  editPts.geometry = new THREE.BufferGeometry();
  editPts.geometry.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
  editPts.geometry.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
  editPts.material.size = S.selectMode === 'face' ? 4 : 6;
  const lp = [], lc = [];
  for (const [a, b] of pm.edges()) {
    const p = pm.verts[a], q = pm.verts[b];
    lp.push(p.x, p.y, p.z, q.x, q.y, q.z);
    const sa = sel.has(a), sb = sel.has(b);
    const ca = S.selectMode === 'vert' ? (sa ? cSel : cN) : (sa && sb ? cSel : cN);
    const cb = S.selectMode === 'vert' ? (sb ? cSel : cN) : (sa && sb ? cSel : cN);
    lc.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b);
  }
  editLines.geometry.dispose();
  editLines.geometry = new THREE.BufferGeometry();
  editLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  editLines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const sf = PM.selectedFaces(pm, sel);
  editFaces.geometry.dispose();
  editFaces.geometry = PM.toGeometry(new PM.PolyMesh(pm.verts, sf.map(i => pm.faces[i])), false);
  editPick.geometry.dispose();
  editPick.geometry = PM.toGeometry(pm, false);
  syncEditOverlayMatrix();
  dirty.props = true;
}
function syncEditOverlayMatrix() {
  if (!S.active) return;
  S.active.updateMatrixWorld();
  editOverlay.matrix.copy(S.active.matrixWorld);
  editOverlay.matrixWorldNeedsUpdate = true;
}

function setMode(mode) {
  if (T) confirmTransform();
  if (mode === 'edit') {
    const o = S.active;
    if (!o || o.userData.kind !== 'mesh' || !S.selected.has(o)) { toast('Düzenleme modu için bir mesh nesnesi seçin'); mode = 'object'; }
    else if (!o.visible) { toast('Gizli nesne düzenlenemez'); mode = 'object'; }
  }
  if (mode === S.mode) { syncModeUI(); return; }
  S.mode = mode;
  if (mode === 'edit') S.editSel = new Set();
  lastOp = null; renderLastOp();
  applyShading();
  syncModeUI();
  pushUndo(mode === 'edit' ? 'Düzenleme moduna geç' : 'Nesne moduna geç');
  changed({ outliner: true });
}
function syncModeUI() {
  document.body.classList.toggle('editmode', S.mode === 'edit');
  $('#mode-select').value = S.mode;
  document.querySelectorAll('#selmode button').forEach(b => b.classList.toggle('on', b.dataset.sel === S.selectMode));
  rebuildEditOverlay();
  updateHints();
}
function setSelectMode(m) {
  if (S.mode !== 'edit') return;
  const pm = S.active.userData.pm;
  // Kip değişince seçimi yeni kipe uygun hale getir
  if (m === 'face' && S.selectMode !== 'face') {
    const fs = PM.selectedFaces(pm, S.editSel); S.editSel = new Set(fs.flatMap(i => pm.faces[i]));
  } else if (m === 'edge' && S.selectMode === 'vert') {
    S.editSel = new Set(PM.selectedEdges(pm, S.editSel).flat());
  }
  S.selectMode = m;
  syncModeUI();
  pushUndo('Seçim kipi');
}

/* ======================= Seçim ======================= */
function selectOnly(o) { S.selected.clear(); if (o) { S.selected.add(o); S.active = o; } changed({ outliner: true }); }
function selectAll(state) {
  if (S.mode === 'edit') {
    const pm = S.active.userData.pm;
    S.editSel = state ? new Set(pm.verts.keys()) : new Set();
    rebuildEditOverlay();
  } else {
    S.selected.clear();
    if (state) S.objects.filter(o => o.visible).forEach(o => S.selected.add(o));
  }
  changed({ outliner: true });
  pushUndo(state ? 'Tümünü seç' : 'Seçimi kaldır');
}
function invertSelection() {
  if (S.mode === 'edit') {
    const pm = S.active.userData.pm;
    S.editSel = new Set([...pm.verts.keys()].filter(i => !S.editSel.has(i)));
    rebuildEditOverlay();
  } else {
    for (const o of S.objects) { if (!o.visible) continue; if (S.selected.has(o)) S.selected.delete(o); else S.selected.add(o); }
  }
  changed({ outliner: true });
  pushUndo('Seçimi ters çevir');
}

const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
raycaster.params.Line.threshold = 0.05;
function ndc(x, y) { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); }
function rayAt(x, y) { raycaster.setFromCamera(ndc(x, y), nav.camera); return raycaster.ray.clone(); }
function toScreen(v) {
  const r = canvas.getBoundingClientRect();
  const p = v.clone().project(nav.camera);
  return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, z: p.z };
}

function pickObject(x, y) {
  raycaster.setFromCamera(ndc(x, y), nav.camera);
  const targets = S.objects.filter(o => o.visible).map(o => o.userData.pick);
  const hits = raycaster.intersectObjects(targets, false);
  for (const h of hits) { const o = h.object.userData.owner || h.object; if (S.objects.includes(o)) return { obj: o, point: h.point }; }
  return null;
}

function vertVisible(world) {
  if (S.xray) return true;
  const cam = nav.camera;
  const origin = nav.ortho && !nav.lookThrough ? world.clone().addScaledVector(nav.forward(), -1000) : new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  const dir = world.clone().sub(origin); const dist = dir.length(); dir.normalize();
  raycaster.set(origin, dir); raycaster.far = dist - Math.max(1e-3, dist * 1e-3);
  const hit = raycaster.intersectObject(editPick, false);
  raycaster.far = Infinity;
  return hit.length === 0;
}

function editClick(x, y, extend) {
  const o = S.active, pm = o.userData.pm, mw = o.matrixWorld;
  syncEditOverlayMatrix(); editOverlay.updateMatrixWorld(true);
  let found = null;
  if (S.selectMode === 'vert') {
    let best = 18 * 18;
    pm.verts.forEach((v, i) => {
      const w = v.clone().applyMatrix4(mw), s = toScreen(w);
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < best && s.z < 1 && vertVisible(w)) { best = d; found = [i]; }
    });
  } else if (S.selectMode === 'edge') {
    let best = 14;
    for (const [a, b] of pm.edges()) {
      const wa = pm.verts[a].clone().applyMatrix4(mw), wb = pm.verts[b].clone().applyMatrix4(mw);
      const sa = toScreen(wa), sb = toScreen(wb);
      const dx = sb.x - sa.x, dy = sb.y - sa.y, L = dx * dx + dy * dy || 1;
      const t = THREE.MathUtils.clamp(((x - sa.x) * dx + (y - sa.y) * dy) / L, 0, 1);
      const d = Math.hypot(sa.x + t * dx - x, sa.y + t * dy - y);
      if (d < best && vertVisible(wa.clone().lerp(wb, t))) { best = d; found = [a, b]; }
    }
  } else {
    raycaster.setFromCamera(ndc(x, y), nav.camera);
    const h = raycaster.intersectObject(editPick, false)[0];
    if (h) { const fi = editPick.geometry.userData.faceOfTri[h.faceIndex]; found = pm.faces[fi].slice(); }
  }
  if (!extend) S.editSel.clear();
  if (found) {
    const allSel = found.every(i => S.editSel.has(i));
    if (extend && allSel) found.forEach(i => S.editSel.delete(i));
    else found.forEach(i => S.editSel.add(i));
  }
  rebuildEditOverlay();
  changed();
  pushUndo('Seç');
}

function boxSelect(r, mode /* set|add|sub */) {
  const inRect = s => s.x >= r.x0 && s.x <= r.x1 && s.y >= r.y0 && s.y <= r.y1 && s.z < 1;
  if (S.mode === 'edit') {
    const o = S.active, pm = o.userData.pm;
    syncEditOverlayMatrix(); editOverlay.updateMatrixWorld(true);
    if (mode === 'set') S.editSel.clear();
    const check = pm.verts.length < 4000;
    if (S.selectMode === 'face') {
      pm.faces.forEach(f => {
        const w = pm.faceCenter(f).applyMatrix4(o.matrixWorld);
        if (inRect(toScreen(w)) && (!check || vertVisible(w))) f.forEach(i => mode === 'sub' ? S.editSel.delete(i) : S.editSel.add(i));
      });
    } else {
      pm.verts.forEach((v, i) => {
        const w = v.clone().applyMatrix4(o.matrixWorld);
        if (inRect(toScreen(w)) && (!check || vertVisible(w))) mode === 'sub' ? S.editSel.delete(i) : S.editSel.add(i);
      });
    }
    rebuildEditOverlay();
  } else {
    if (mode === 'set') S.selected.clear();
    for (const o of S.objects) {
      if (!o.visible) continue;
      let hit = false;
      if (o.userData.kind === 'mesh') {
        const pos = o.geometry.attributes.position, v = new THREE.Vector3();
        const step = Math.max(1, Math.floor(pos.count / 3000));
        for (let i = 0; i < pos.count && !hit; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); hit = inRect(toScreen(v)); }
      } else hit = inRect(toScreen(o.getWorldPosition(new THREE.Vector3())));
      if (hit) { if (mode === 'sub') S.selected.delete(o); else { S.selected.add(o); if (!S.active || !S.selected.has(S.active)) S.active = o; } }
    }
    if (S.active && !S.selected.has(S.active) && mode === 'sub') { /* etkin kalabilir */ }
  }
  changed({ outliner: true });
  pushUndo('Kutu seçimi');
}

/* ======================= Dönüşüm (G / R / S) ======================= */
let T = null;
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const AXIS_COL = { x: 0xff3352, y: 0x8bdc00, z: 0x2890ff, n: 0xffcc33 };

function selectionPivot() {
  if (S.mode === 'edit') {
    const o = S.active, pm = o.userData.pm;
    if (!S.editSel.size) return null;
    const c = new THREE.Vector3(); S.editSel.forEach(i => c.add(pm.verts[i])); c.divideScalar(S.editSel.size);
    return c.applyMatrix4(o.matrixWorld);
  }
  const objs = topSelected().filter(o => o.visible);
  if (!objs.length) return null;
  const c = new THREE.Vector3(); objs.forEach(o => c.add(o.getWorldPosition(new THREE.Vector3()))); return c.divideScalar(objs.length);
}

function captureOriginals() {
  if (S.mode === 'edit') {
    const o = S.active; o.updateMatrixWorld();
    const pm = o.userData.pm, verts = new Map();
    S.editSel.forEach(i => verts.set(i, pm.verts[i].clone()));
    // oransal düzenleme: seçili olmayan köşelerin en yakın seçili köşeye dünya uzaklığı
    let prop = null;
    if (S.prop.on && S.editSel.size) {
      const mw = o.matrixWorld, sw = [...S.editSel].map(i => pm.verts[i].clone().applyMatrix4(mw)), w = new THREE.Vector3();
      const exact = sw.length * pm.verts.length < 3e7, piv = selectionPivot();
      prop = [];
      pm.verts.forEach((v, i) => {
        if (S.editSel.has(i)) return;
        w.copy(v).applyMatrix4(mw);
        let d = Infinity;
        if (exact) for (const q of sw) d = Math.min(d, w.distanceToSquared(q)); else d = w.distanceToSquared(piv);
        prop.push({ i, v: v.clone(), d: Math.sqrt(d) });
      });
    }
    return { kind: 'edit', obj: o, verts, prop, mw: o.matrixWorld.clone(), inv: o.matrixWorld.clone().invert() };
  }
  return { kind: 'object', items: topSelected().filter(o => o.visible).map(o => {
    o.parent.updateMatrixWorld(true);
    const pw = o.parent.matrixWorld.clone();
    return { o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), pw, pwInv: pw.clone().invert() };
  }) };
}
function restoreOriginals(orig) {
  if (orig.kind === 'edit') { const pm = orig.obj.userData.pm; orig.verts.forEach((v, i) => pm.verts[i].copy(v)); orig.prop?.forEach(p => pm.verts[p.i].copy(p.v)); rebuildMesh(orig.obj); }
  else orig.items.forEach(it => { it.o.position.copy(it.p); it.o.quaternion.copy(it.q); it.o.scale.copy(it.s); });
}

function beginTransform(kind, opts = {}) {
  if (T) return;
  const pivot = selectionPivot();
  if (!pivot) return toast('Önce bir şey seçin');
  const m = opts.mouse || lastMouse;
  T = {
    kind, pivot, orig: captureOriginals(), axis: null, axisName: null, num: '', label: opts.label || null,
    startMouse: { x: m.x, y: m.y }, mouse: { x: m.x, y: m.y }, pivotScreen: toScreen(pivot), onCancel: opts.onCancel, undoLabel: opts.undoLabel,
  };
  if (opts.axis) setConstraint(opts.axis, opts.axisName || 'n');
  T.startPoint = grabPoint(T.startMouse);
  T.prevAngle = screenAngle(T.startMouse); T.angle = 0;
  tc.enabled = false; tcHelper.visible = false;
  updateTransform();
}
function setConstraint(axis, name) {
  T.axis = axis ? axis.clone().normalize() : null; T.axisName = axis ? name : null;
  if (axis) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), T.axis);
    constraintLine.matrix.compose(T.pivot, q, new THREE.Vector3(1, 1, 1));
    constraintLine.material.color.set(AXIS_COL[name] || 0xffffff);
    constraintLine.visible = true;
  } else constraintLine.visible = false;
  T.startPoint = grabPoint(T.startMouse);
}
function grabPoint(m) {
  const ray = rayAt(m.x, m.y);
  if (T.axis) {
    // Fare ışınına en yakın eksen noktası
    const w0 = T.pivot.clone().sub(ray.origin), a = T.axis, d = ray.direction;
    const b = a.dot(d), denom = 1 - b * b;
    if (Math.abs(denom) < 1e-6) return T.pivot.clone();
    const t = (b * w0.dot(d) - w0.dot(a)) / denom;
    return T.pivot.clone().addScaledVector(a, t);
  }
  const n = nav.camera.getWorldDirection(new THREE.Vector3());
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, T.pivot);
  return ray.intersectPlane(plane, new THREE.Vector3()) || T.pivot.clone();
}
function screenAngle(m) { const p = T.pivotScreen; return Math.atan2(-(m.y - p.y), m.x - p.x); }

function updateTransform() {
  if (!T) return;
  const ctrl = T.ctrl, numVal = T.num !== '' && T.num !== '-' ? parseFloat(T.num) : null;
  restoreOriginals(T.orig);
  let D = new THREE.Matrix4(), info = '';
  const fmt = v => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(4);
  if (T.kind === 'grab') {
    let d;
    if (numVal !== null && !isNaN(numVal)) d = (T.axis || AXES.x).clone().multiplyScalar(numVal);
    else {
      d = grabPoint(T.mouse).sub(T.startPoint);
      if (ctrl) { const st = T.shift ? 0.1 : 1; d.set(Math.round(d.x / st) * st, Math.round(d.y / st) * st, Math.round(d.z / st) * st); }
    }
    D.makeTranslation(d.x, d.y, d.z);
    info = `Taşı  D: ${fmt(d.length())} m  (${fmt(d.x)}, ${fmt(d.y)}, ${fmt(d.z)})`;
    T.delta = d;
  } else if (T.kind === 'rotate') {
    let ang;
    if (numVal !== null && !isNaN(numVal)) ang = numVal * DEG;
    else {
      const a = screenAngle(T.mouse); let da = a - T.prevAngle;
      if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      T.angle += da; T.prevAngle = a; ang = T.angle;
      if (ctrl) ang = Math.round(ang / (5 * DEG)) * 5 * DEG;
    }
    const toViewer = nav.camera.getWorldDirection(new THREE.Vector3()).negate();
    let axis = T.axis ? T.axis.clone() : toViewer;
    if (T.axis && T.axis.dot(toViewer) < 0 && numVal === null) axis.negate();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
    D.makeTranslation(T.pivot.x, T.pivot.y, T.pivot.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-T.pivot.x, -T.pivot.y, -T.pivot.z));
    info = `Döndür  ${(ang / DEG).toFixed(2)}°`;
    T.rot = { q, axis };
  } else {
    let f;
    if (numVal !== null && !isNaN(numVal)) f = numVal;
    else {
      const p = T.pivotScreen, d0 = Math.hypot(T.startMouse.x - p.x, T.startMouse.y - p.y) || 1;
      f = Math.hypot(T.mouse.x - p.x, T.mouse.y - p.y) / d0;
      if (ctrl) f = Math.round(f * 10) / 10;
    }
    const sv = T.axis ? new THREE.Vector3(1, 1, 1).addScaledVector(new THREE.Vector3(Math.abs(T.axis.x), Math.abs(T.axis.y), Math.abs(T.axis.z)), f - 1) : new THREE.Vector3(f, f, f);
    D.makeTranslation(T.pivot.x, T.pivot.y, T.pivot.z).multiply(new THREE.Matrix4().makeScale(sv.x, sv.y, sv.z)).multiply(new THREE.Matrix4().makeTranslation(-T.pivot.x, -T.pivot.y, -T.pivot.z));
    info = `Ölçekle  ${fmt(f)}`;
    T.scaleF = f; T.scaleV = sv;
  }
  applyDelta(T.orig, D, T);
  const axisTxt = T.axisName ? { x: '  X ekseni', y: '  Y ekseni', z: '  Z ekseni', n: '  Normal' }[T.axisName] : '';
  const head = $('#op-header');
  head.hidden = false;
  const propTxt = T.orig.prop ? `   Oransal: r = ${S.prop.radius.toFixed(3)} m (tekerlek)` : '';
  head.textContent = info + axisTxt + propTxt + (T.num ? `   [${T.num}]` : '') + '\nX/Y/Z: eksen  •  sayı: değer  •  Ctrl: adım  •  Tık/Enter: onayla  •  Sağ tık/Esc: iptal';
  changed();
}

// D: dünya uzayında birleşik dönüşüm. Nesnelerde kayma olmaması için bileşenlere ayrılarak uygulanır.
function applyDelta(orig, D, info) {
  if (orig.kind === 'edit') {
    const pm = orig.obj.userData.pm, M = new THREE.Matrix4().multiplyMatrices(orig.inv, D).multiply(orig.mw);
    orig.verts.forEach((v, i) => pm.verts[i].copy(v).applyMatrix4(M));
    if (orig.prop) {
      // yumuşak düşüş (Blender "Smooth"): w = 3t² − 2t³, t = 1 − d/r
      const r = S.prop.radius, t = new THREE.Vector3();
      for (const p of orig.prop) {
        const x = 1 - p.d / r;
        if (x <= 0) { pm.verts[p.i].copy(p.v); continue; }
        const w = x * x * (3 - 2 * x);
        pm.verts[p.i].copy(p.v).lerp(t.copy(p.v).applyMatrix4(M), w);
      }
    }
    rebuildMesh(orig.obj);
    return;
  }
  const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
  for (const it of orig.items) {
    const o = it.o;
    // Dünya uzayındaki başlangıç dönüşümü (ebeveyn varsa onun matrisiyle)
    const W0 = new THREE.Matrix4().compose(it.p, it.q, it.s).premultiply(it.pw);
    W0.decompose(wp, wq, ws);
    let W;
    if (!info || info.kind === 'gizmo') W = W0.clone().premultiply(D);
    else {
      const np = wp.clone().applyMatrix4(D), nq = wq.clone(), ns = ws.clone();
      if (info.kind === 'rotate') nq.premultiply(info.rot.q);
      if (info.kind === 'scale') {
        if (!info.axis) ns.multiplyScalar(info.scaleF);
        else {
          // Dünya eksenine en çok hizalı yerel ekseni ölçekle
          const m = new THREE.Matrix4().makeRotationFromQuaternion(wq);
          let best = 0, bi = 0;
          for (let k = 0; k < 3; k++) { const d = Math.abs(new THREE.Vector3().setFromMatrixColumn(m, k).dot(info.axis)); if (d > best) { best = d; bi = k; } }
          ns.setComponent(bi, ws.getComponent(bi) * info.scaleF);
        }
      }
      W = new THREE.Matrix4().compose(np, nq, ns);
    }
    W.premultiply(it.pwInv).decompose(o.position, o.quaternion, o.scale);
  }
}

function confirmTransform() {
  if (!T) return;
  const label = T.undoLabel || { grab: 'Taşı', rotate: 'Döndür', scale: 'Ölçekle' }[T.kind];
  endTransform();
  pushUndo(label);
}
function cancelTransform() {
  if (!T) return;
  restoreOriginals(T.orig);
  const cb = T.onCancel;
  endTransform();
  if (cb) cb();
  changed();
}
function endTransform() {
  T = null;
  constraintLine.visible = false;
  $('#op-header').hidden = true;
  tc.enabled = true;
  updateGizmo();
  changed();
}
function transformKey(e) {
  const k = e.key.toLowerCase();
  if (k === 'escape') { cancelTransform(); return true; }
  if (k === 'enter') { confirmTransform(); return true; }
  if (k === 'x' || k === 'y' || k === 'z') {
    if (T.axisName === k) setConstraint(null);
    else setConstraint(AXES[k], k);
    updateTransform(); return true;
  }
  if (/^[0-9.]$/.test(e.key)) { T.num += e.key; updateTransform(); return true; }
  if (e.key === '-') { T.num = T.num.startsWith('-') ? T.num.slice(1) : '-' + T.num; updateTransform(); return true; }
  if (k === 'backspace') { T.num = T.num.slice(0, -1); updateTransform(); return true; }
  if (k === 'g' || k === 'r' || k === 's') {
    const kind = { g: 'grab', r: 'rotate', s: 'scale' }[k];
    if (kind !== T.kind) { const m = T.mouse; const orig = T.orig; restoreOriginals(orig); T = null; constraintLine.visible = false; beginTransform(kind, { mouse: m }); }
    return true;
  }
  return true;
}

/* ---------- Gizmo (araç çubuğundaki Taşı/Döndür/Ölçekle) ---------- */
let gizmoState = null;
function updateGizmo() {
  const toolMode = { move: 'translate', rotate: 'rotate', scale: 'scale' }[S.tool];
  const pivot = toolMode && !T && !walk.active ? selectionPivot() : null;
  if (!pivot) { tc.detach(); tcHelper.visible = false; return; }
  if (gizmoState) return; // sürükleme sırasında özet nesnesine dokunma
  pivotProxy.position.copy(pivot); pivotProxy.quaternion.identity(); pivotProxy.scale.set(1, 1, 1);
  pivotProxy.updateMatrixWorld();
  tc.setMode(toolMode);
  if (tc.object !== pivotProxy) tc.attach(pivotProxy);
  tcHelper.visible = true;
}
tc.addEventListener('mouseDown', () => {
  pivotProxy.updateMatrixWorld();
  gizmoState = { orig: captureOriginals(), start: pivotProxy.matrixWorld.clone() };
});
tc.addEventListener('objectChange', () => {
  if (!gizmoState) return;
  pivotProxy.updateMatrixWorld();
  const D = pivotProxy.matrixWorld.clone().multiply(gizmoState.start.clone().invert());
  restoreOriginals(gizmoState.orig);
  applyDelta(gizmoState.orig, D, { kind: 'gizmo' });
  changed();
});
tc.addEventListener('mouseUp', () => {
  if (!gizmoState) return;
  gizmoState = null;
  pushUndo({ translate: 'Taşı', rotate: 'Döndür', scale: 'Ölçekle' }[tc.mode]);
  updateGizmo();
});

/* ======================= Nesne işlemleri ======================= */
// Ebeveyn–çocuk hiyerarşisi
const isUserObj = o => !!o && S.objects.includes(o);
function parentOf(o) { return isUserObj(o.parent) ? o.parent : null; }
function childrenOf(o) { return o.children.filter(isUserObj); }
function isAncestor(a, o) { for (let p = parentOf(o); p; p = parentOf(p)) if (p === a) return true; return false; }
function topSelected() { const sel = [...S.selected]; return sel.filter(o => !sel.some(a => a !== o && isAncestor(a, o))); }
function setParent(child, parent, keepWorld = true) {
  if (parent === child || (parent && isAncestor(child, parent))) return false;
  const target = parent || scene;
  if (keepWorld) target.attach(child); else target.add(child);
  return true;
}
function parentSelected() {
  const a = S.active;
  const kids = [...S.selected].filter(o => o !== a);
  if (!a || !kids.length) return toast('Önce çocukları, en son ebeveyni seçin (Ctrl+P)');
  let n = 0;
  for (const o of kids) if (setParent(o, a)) n++;
  changed({ outliner: true }); pushUndo('Ebeveyn ata');
  toast(`${n} nesne “${a.name}” nesnesine bağlandı`);
}
function clearParentSelected() {
  let n = 0;
  for (const o of S.selected) if (parentOf(o)) { setParent(o, null); n++; }
  if (!n) return toast('Seçili nesnelerin ebeveyni yok');
  changed({ outliner: true }); pushUndo('Ebeveyni temizle');
}

function uniqueName(base) {
  const names = new Set(S.objects.map(o => o.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) { const n = `${base}.${String(i).padStart(3, '0')}`; if (!names.has(n)) return n; }
}

function addPrimitive(type, params) {
  const info = PM.PRIMITIVES[type];
  if (S.mode === 'edit') {
    // Düzenleme modunda ilkel şekil mevcut mesh'e eklenir
    const o = S.active, pm = o.userData.pm;
    const add = PM.makePrimitive(type, params);
    const local = new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(S.cursor.x, S.cursor.y, S.cursor.z));
    add.applyMatrix4(local);
    const base = pm.verts.length;
    pm.verts.push(...add.verts); pm.faces.push(...add.faces.map(f => f.map(i => i + base)));
    S.editSel = new Set(add.verts.map((_, i) => base + i));
    rebuildMesh(o); changed();
    pushUndo(info.label + ' ekle');
    return;
  }
  const p = { ...info.params, ...(params || {}) };
  const o = createObject({ kind: 'mesh', name: uniqueName(info.label), mesh: PM.makePrimitive(type, p), p: S.cursor.toArray(), smooth: false });
  selectOnly(o);
  pushUndo(info.label + ' ekle');
  lastOp = { kind: 'add', type, params: p, id: o.userData.id, title: info.label + ' Ekle' };
  renderLastOp();
}
function addLight(type) {
  const label = { point: 'Nokta Işık', sun: 'Güneş', spot: 'Spot Işık' }[type];
  const o = createObject({ kind: 'light', name: uniqueName(label), light: { type, power: type === 'sun' ? 3 : 1000 }, p: S.cursor.toArray() });
  if (type !== 'point') o.position.z += 3;
  selectOnly(o); pushUndo(label + ' ekle');
}
function addCamera() {
  const o = createObject({ kind: 'camera', name: uniqueName('Kamera'), p: S.cursor.toArray() });
  // Görünüm yönüne bak
  o.quaternion.copy(nav.camera.quaternion);
  if (!S.sceneCamera) S.sceneCamera = o.userData.id;
  selectOnly(o); pushUndo('Kamera ekle');
}

function deleteSelected() {
  if (S.mode === 'edit') return editDelete();
  if (!S.selected.size) return;
  for (const o of S.selected) {
    // Silinmeyen çocuklar en yakın silinmeyen üst nesneye (ya da sahneye) bağlanır
    let up = parentOf(o); while (up && S.selected.has(up)) up = parentOf(up);
    for (const c of childrenOf(o)) if (!S.selected.has(c)) (up || scene).attach(c);
  }
  for (const o of S.selected) {
    o.removeFromParent(); o.geometry?.dispose();
    S.objects.splice(S.objects.indexOf(o), 1);
    if (o.userData.id === S.sceneCamera) S.sceneCamera = S.objects.find(x => x.userData.kind === 'camera')?.userData.id ?? null;
    if (nav.lookThrough === o) nav.exitCameraView();
  }
  const n = S.selected.size;
  S.selected.clear(); S.active = null;
  changed({ outliner: true }); pushUndo('Sil');
  toast(`${n} nesne silindi`);
}

function duplicateSelected() {
  if (S.mode === 'edit') {
    const o = S.active, pm = o.userData.pm;
    const fIdx = PM.selectedFaces(pm, S.editSel);
    if (!fIdx.length) return toast('Çoğaltmak için yüz seçin');
    const map = new Map();
    const dup = i => { if (!map.has(i)) { map.set(i, pm.verts.length); pm.verts.push(pm.verts[i].clone()); } return map.get(i); };
    fIdx.forEach(fi => pm.faces.push(pm.faces[fi].map(dup)));
    S.editSel = new Set(map.values());
    rebuildMesh(o); changed();
    pushUndo('Çoğalt');
    beginTransform('grab', { undoLabel: 'Çoğalt ve taşı' });
    return;
  }
  if (!S.selected.size) return;
  const news = [];
  for (const o of S.selected) {
    const d = serializeObject(o); delete d.id; d.name = uniqueName(o.name.replace(/\.\d{3}$/, ''));
    const n = createObject(d); news.push([o, n]);
    if (parentOf(o)) parentOf(o).add(n);
  }
  S.selected.clear();
  news.forEach(([o, n]) => { S.selected.add(n); if (o === S.active) S.active = n; });
  changed({ outliner: true });
  pushUndo('Çoğalt');
  beginTransform('grab', { undoLabel: 'Çoğalt ve taşı' });
}

function setVisible(o, v) { o.visible = v; if (!v) S.selected.delete(o); }
function hideSelected(others = false) {
  if (S.mode === 'edit') return toast('Düzenleme modunda gizleme desteklenmiyor');
  for (const o of S.objects) if (others ? !S.selected.has(o) : S.selected.has(o)) setVisible(o, false);
  changed({ outliner: true }); pushUndo('Gizle');
}
function unhideAll() {
  for (const o of S.objects) if (!o.visible) { o.visible = true; S.selected.add(o); }
  changed({ outliner: true }); pushUndo('Göster');
}

function joinSelected() {
  const a = S.active;
  const meshes = [...S.selected].filter(o => o.userData.kind === 'mesh' && o !== a);
  if (!a || a.userData.kind !== 'mesh' || !meshes.length) return toast('Birleştirmek için en az iki mesh seçin (etkin olan da mesh olmalı)');
  a.updateMatrixWorld();
  const inv = a.matrixWorld.clone().invert(), pm = a.userData.pm;
  for (const o of meshes) {
    o.updateMatrixWorld();
    const add = o.userData.pm.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const base = pm.verts.length;
    pm.verts.push(...add.verts); pm.faces.push(...add.faces.map(f => f.map(i => i + base)));
    for (const c of childrenOf(o)) (parentOf(o) || scene).attach(c);
    o.removeFromParent(); S.objects.splice(S.objects.indexOf(o), 1); S.selected.delete(o);
  }
  rebuildMesh(a); changed({ outliner: true }); pushUndo('Birleştir');
}

function applyTransforms() {
  for (const o of S.selected) {
    if (o.userData.kind !== 'mesh') continue;
    o.updateMatrix();
    const M = o.matrix.clone();
    o.userData.pm.applyMatrix4(M);
    for (const c of childrenOf(o)) c.applyMatrix4(M);
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    rebuildMesh(o);
  }
  changed(); pushUndo('Dönüşümleri uygula');
}
function originToGeometry() {
  for (const o of S.selected) {
    if (o.userData.kind !== 'mesh') continue;
    const pm = o.userData.pm;
    const c = new THREE.Box3().setFromPoints(pm.verts).getCenter(new THREE.Vector3());
    pm.verts.forEach(v => v.sub(c));
    o.updateMatrix();
    o.position.copy(c.clone().applyMatrix4(o.matrix));
    for (const ch of childrenOf(o)) ch.position.sub(c);
    rebuildMesh(o);
  }
  changed(); pushUndo('Orijini geometriye taşı');
}
function setSmooth(v) {
  for (const o of S.selected) if (o.userData.kind === 'mesh') { o.userData.smooth = v; rebuildMesh(o); }
  changed(); pushUndo(v ? 'Yumuşak gölgele' : 'Düz gölgele');
}
function clearTransform(kind) {
  for (const o of S.selected) {
    if (kind === 'g') o.position.set(0, 0, 0);
    if (kind === 'r') o.rotation.set(0, 0, 0);
    if (kind === 's') o.scale.set(1, 1, 1);
  }
  changed(); pushUndo({ g: 'Konumu sıfırla', r: 'Dönüşü sıfırla', s: 'Ölçeği sıfırla' }[kind]);
}
function applyModifiersPermanently(o) {
  if (o.userData.kind !== 'mesh' || !o.userData.mods.length) return;
  o.userData.pm = evaluated(o); o.userData.mods = [];
  rebuildMesh(o); changed(); pushUndo('Düzenleyicileri uygula');
}

/* ---------- Kipli araçlar (halka kesim, pah): fare/tekerlek ile ayarla, tık onayla, Esc/sağ tık iptal ---------- */
let MO = null;
function moStart(m) { MO = m; tc.enabled = false; tcHelper.visible = false; m.move?.(lastMouse); moInfo(); }
function moInfo() { changed(); }
function moEnd(ok) {
  const m = MO; MO = null;
  setPreview([]);
  if (ok) m.confirm?.(); else m.cancel?.();
  changed();
}
function setPreview(pts) {
  previewLines.geometry.dispose();
  previewLines.geometry = new THREE.BufferGeometry();
  previewLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
/** Fareye en yakın görünür kenar (yerel köşe indeksleri) */
function edgeUnderMouse(x, y, maxPx = 40) {
  const o = S.active, pm = o.userData.pm, mw = o.matrixWorld;
  syncEditOverlayMatrix(); editOverlay.updateMatrixWorld(true);
  let best = maxPx, found = null;
  const check = pm.verts.length < 20000;
  for (const [a, b] of pm.edges()) {
    const wa = pm.verts[a].clone().applyMatrix4(mw), wb = pm.verts[b].clone().applyMatrix4(mw);
    const sa = toScreen(wa), sb = toScreen(wb);
    if (sa.z > 1 || sb.z > 1) continue;
    const dx = sb.x - sa.x, dy = sb.y - sa.y, L = dx * dx + dy * dy || 1;
    const t = THREE.MathUtils.clamp(((x - sa.x) * dx + (y - sa.y) * dy) / L, 0, 1);
    const d = Math.hypot(sa.x + t * dx - x, sa.y + t * dy - y);
    if (d < best && (!check || vertVisible(wa.clone().lerp(wb, t)))) { best = d; found = [a, b]; }
  }
  return found;
}
/** Pikselden dünya birimine (seçim merkezinin derinliğinde) */
function worldPerPixel(p) {
  if (nav.ortho && !nav.lookThrough) { const c = nav.camera; return (c.top - c.bottom) / c.zoom / canvas.clientHeight; }
  const cam = nav.camera, d = p.distanceTo(new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld));
  return 2 * d * Math.tan((cam.fov * DEG) / 2) / canvas.clientHeight;
}

function editLoopCut() {
  if (!needEdit()) return;
  const o = S.active, pm = o.userData.pm;
  let ring = null, edge = null, n = 1;
  const draw = () => {
    const pts = [];
    if (ring) {
      // her geçilen dörtgende kesim doğrularını çiz
      for (const { e1, e2 } of ring.faces) {
        const [u, v] = ring.edges[e1], [u2, v2] = ring.edges[e2];
        for (let k = 1; k <= n; k++) {
          const t = k / (n + 1), A = pm.verts[u].clone().lerp(pm.verts[v], t), B = pm.verts[u2].clone().lerp(pm.verts[v2], t);
          pts.push(A.x, A.y, A.z, B.x, B.y, B.z);
        }
      }
    }
    setPreview(pts);
  };
  moStart({
    info: () => ring ? `Halka kesim: ${n} kesim (tekerlek: sayı) — tık: uygula, Esc: iptal` : 'Halka kesim: bir kenarın üzerine gelin',
    move: m => {
      const e = edgeUnderMouse(m.x, m.y);
      if (e && (!edge || e[0] !== edge[0] || e[1] !== edge[1])) { edge = e; ring = PM.edgeRing(pm, e[0], e[1]); if (ring && !ring.faces.length) ring = null; }
      draw(); moInfo();
    },
    wheel: dy => { n = THREE.MathUtils.clamp(n + (dy < 0 ? 1 : -1), 1, 64); draw(); moInfo(); },
    confirm: () => {
      if (!ring) return;
      lastOp = { kind: 'loopcut', title: 'Halka Kesim', base: pm.clone(), edge, params: { cuts: n, slide: 0 }, id: o.userData.id };
      runLoopCut(); pushUndo('Halka kesim'); renderLastOp();
    },
  });
}
function runLoopCut() {
  const o = S.active; o.userData.pm = lastOp.base.clone();
  const pm = o.userData.pm, ring = PM.edgeRing(pm, lastOp.edge[0], lastOp.edge[1]);
  if (!ring) return;
  S.editSel = PM.loopCut(pm, ring, Math.max(1, Math.round(lastOp.params.cuts)), THREE.MathUtils.clamp(lastOp.params.slide, -0.95, 0.95));
  rebuildMesh(o); changed();
}

function editBevel() {
  if (!needEdit()) return;
  const o = S.active, base = o.userData.pm.clone(), sel0 = new Set(S.editSel);
  const test = base.clone();
  if (!PM.bevelEdges(test, new Set(sel0), 0.01, 1)) return toast('Pah için iki yüzlü kenar seçin');
  o.updateMatrixWorld();
  const pivot = selectionPivot(), ps = toScreen(pivot), wpp = worldPerPixel(pivot);
  const sc = new THREE.Vector3().setFromMatrixScale(o.matrixWorld), sAvg = (Math.abs(sc.x) + Math.abs(sc.y) + Math.abs(sc.z)) / 3 || 1;
  const d0 = Math.max(20, Math.hypot(lastMouse.x - ps.x, lastMouse.y - ps.y));
  // ilk genişlik: seçili kenarların ortalama uzunluğunun %10'u; fare uzaklığıyla orantılı değişir
  const lens = PM.selectedEdges(base, sel0).map(([a, b]) => base.verts[a].distanceTo(base.verts[b]));
  const w0 = (lens.reduce((x, y) => x + y, 0) / Math.max(1, lens.length)) * 0.1;
  let width = w0, segs = 1;
  const apply = () => { o.userData.pm = base.clone(); S.editSel = PM.bevelEdges(o.userData.pm, new Set(sel0), width, segs) || sel0; rebuildMesh(o); };
  moStart({
    info: () => `Pah: genişlik ${(width * sAvg).toFixed(4)} m, ${segs} segment (tekerlek) — tık: uygula, Esc: iptal`,
    move: m => { const d = Math.hypot(m.x - ps.x, m.y - ps.y); width = Math.max(0, w0 + (d - d0) * wpp / sAvg); apply(); moInfo(); },
    wheel: dy => { segs = THREE.MathUtils.clamp(segs + (dy < 0 ? 1 : -1), 1, 16); apply(); moInfo(); },
    confirm: () => {
      lastOp = { kind: 'bevel', title: 'Pah', base, sel: sel0, params: { width, segments: segs }, id: o.userData.id };
      runBevel(); pushUndo('Pah'); renderLastOp();
    },
    cancel: () => { o.userData.pm = base; S.editSel = sel0; rebuildMesh(o); },
  });
}
function runBevel() {
  const o = S.active; o.userData.pm = lastOp.base.clone();
  S.editSel = PM.bevelEdges(o.userData.pm, new Set(lastOp.sel), Math.max(0, lastOp.params.width), THREE.MathUtils.clamp(Math.round(lastOp.params.segments), 1, 32)) || new Set(lastOp.sel);
  rebuildMesh(o); changed();
}

/** Alt+tık: köşe/kenar kipinde kenar döngüsü, yüz kipinde yüz halkası */
function editLoopSelect(x, y, extend) {
  const o = S.active, pm = o.userData.pm;
  const e = edgeUnderMouse(x, y, 24);
  if (!e) return;
  let ids;
  if (S.selectMode === 'face') {
    const r = PM.edgeRing(pm, e[0], e[1]);
    ids = new Set(); if (r) r.faces.forEach(({ fi }) => pm.faces[fi].forEach(i => ids.add(i)));
  } else ids = PM.edgeLoop(pm, e[0], e[1]);
  if (!extend) S.editSel.clear();
  const all = [...ids].every(i => S.editSel.has(i));
  ids.forEach(i => (extend && all ? S.editSel.delete(i) : S.editSel.add(i)));
  rebuildEditOverlay(); changed(); pushUndo('Döngü seç');
}

/* ---------- Düzenleme modu işlemleri ---------- */
function needEdit() { if (S.mode !== 'edit') { toast('Bu işlem düzenleme modunda çalışır (Tab)'); return false; } return true; }
function editDelete(kind) {
  if (!needEdit()) return;
  const o = S.active, pm = o.userData.pm;
  if (!S.editSel.size) return;
  kind = kind || (S.selectMode === 'face' ? 'faces' : 'verts');
  if (kind === 'faces') PM.deleteFacesOnly(pm, S.editSel); else PM.deleteVerts(pm, S.editSel);
  S.editSel.clear(); rebuildMesh(o); changed(); pushUndo('Sil');
}
function editExtrude() {
  if (!needEdit()) return;
  const o = S.active, pm = o.userData.pm;
  const before = pm.clone(), beforeSel = new Set(S.editSel);
  const r = PM.extrude(pm, S.editSel);
  if (!r) return toast('Ekstrüzyon için yüz ya da kenar seçin');
  S.editSel = r.sel; rebuildMesh(o); changed();
  let axis = null;
  if (r.dir) { o.updateMatrixWorld(); axis = r.dir.clone().transformDirection(o.matrixWorld); }
  beginTransform('grab', {
    axis, axisName: 'n', undoLabel: 'Ekstrüde',
    onCancel: () => { o.userData.pm = before; S.editSel = beforeSel; rebuildMesh(o); changed(); },
  });
}
function editInset(amount = 0.2) {
  if (!needEdit()) return;
  const o = S.active;
  if (!PM.selectedFaces(o.userData.pm, S.editSel).length) return toast('İçe kaydırma için yüz seçin');
  lastOp = { kind: 'inset', title: 'Yüzleri İçe Kaydır', base: o.userData.pm.clone(), sel: new Set(S.editSel), params: { amount }, id: o.userData.id };
  runInset(); pushUndo('İçe kaydır'); renderLastOp();
}
function runInset() {
  const o = S.active; o.userData.pm = lastOp.base.clone();
  S.editSel = PM.insetFaces(o.userData.pm, new Set(lastOp.sel), THREE.MathUtils.clamp(lastOp.params.amount, 0, 1));
  rebuildMesh(o); changed();
}
function editFill() {
  if (!needEdit()) return;
  const o = S.active;
  if (!PM.fillFace(o.userData.pm, S.editSel)) return toast('Yüz oluşturmak için en az 3 köşe seçin');
  rebuildMesh(o); changed(); pushUndo('Yüz oluştur');
}
function editMerge() {
  if (!needEdit()) return;
  const o = S.active, k = PM.mergeAtCenter(o.userData.pm, S.editSel);
  if (k == null) return toast('Birleştirmek için en az 2 köşe seçin');
  S.editSel = new Set(k >= 0 ? [k] : []); rebuildMesh(o); changed(); pushUndo('Merkezde birleştir');
}
function editSubdivide() {
  if (!needEdit()) return;
  const o = S.active;
  if (!PM.selectedFaces(o.userData.pm, S.editSel).length) return toast('Bölmek için yüz seçin');
  S.editSel = PM.subdivideSelected(o.userData.pm, S.editSel);
  rebuildMesh(o); changed(); pushUndo('Böl');
}
function editFlip() {
  if (!needEdit()) return;
  PM.flipNormals(S.active.userData.pm, S.editSel.size ? S.editSel : null);
  rebuildMesh(S.active); changed(); pushUndo('Normalleri çevir');
}
function editSelectLinked() {
  if (!needEdit()) return;
  S.editSel = PM.selectLinked(S.active.userData.pm, S.editSel);
  rebuildEditOverlay(); changed(); pushUndo('Bağlıları seç');
}

/* ======================= Animasyon ======================= */
// Anahtar kare: { p, r, s, m: {color, emissive, es, opacity}, l: {color, power}, c: {fov}, ease }
// Her kanal kendi anahtarları arasında ayrı ayrı ara değerlenir. ease, anahtardan SONRAKİ geçişi belirler.
const CHANNELS = ['p', 'r', 's', 'm', 'l', 'c'];
const EASES = {
  auto: 'Otomatik Bezier (akıcı)', smooth: 'Yumuşak (anahtarda durur)', linear: 'Doğrusal', constant: 'Sabit',
  in: 'Hızlanan', out: 'Yavaşlayan', inout: 'Güçlü yumuşak', back: 'Hedefi aşıp geri dönen', elastic: 'Yaylanan', bounce: 'Seken',
};
const EASE_FN = {
  smooth: t => t * t * (3 - 2 * t), linear: t => t, constant: t => (t >= 1 ? 1 : 0),
  in: t => t * t * t, out: t => 1 - (1 - t) ** 3,
  inout: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  bounce: t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
// Blender'ın "Auto Clamped" tutamaçlarına benzer: anahtarlardan akıcı geçer, uç değerlerde ve
// eğim yön değiştirdiğinde düzleşir, böylece anahtarlar arasında taşma (overshoot) olmaz.
function autoSlope(T, V, j) {
  if (j <= 0 || j >= V.length - 1) return 0;
  const d0 = (V[j] - V[j - 1]) / (T[j] - T[j - 1]), d1 = (V[j + 1] - V[j]) / (T[j + 1] - T[j]);
  if (d0 * d1 <= 0) return 0;
  let m = (V[j + 1] - V[j - 1]) / (T[j + 1] - T[j - 1]);
  const lim = 3 * Math.min(Math.abs(d0), Math.abs(d1));
  if (Math.abs(m) > lim) m = Math.sign(m) * lim;
  return m;
}
function hermite(T, V, i, f) {
  const t0 = T[i], t1 = T[i + 1], h = t1 - t0, s = (f - t0) / h;
  const m0 = autoSlope(T, V, i), m1 = autoSlope(T, V, i + 1);
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * V[i] + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * V[i + 1] + (s3 - s2) * h * m1;
}
// Değer yapısı içindeki her sayı için ayrı Hermite eğrisi (renkler yumuşak geçişle)
function autoInterp(vals, T, i, f) {
  const x = vals[i];
  if (typeof x === 'number') return hermite(T, vals.map(v => (typeof v === 'number' ? v : x)), i, f);
  if (Array.isArray(x)) return x.map((_, k) => autoInterp(vals.map(v => (Array.isArray(v) ? v[k] : v)), T, i, f));
  if (x && typeof x === 'object') { const r = {}; for (const k in x) r[k] = autoInterp(vals.map(v => (v && k in v ? v[k] : x[k])), T, i, f); return r; }
  const u = (f - T[i]) / (T[i + 1] - T[i]);
  return lerpVal(x, vals[i + 1], u * u * (3 - 2 * u));
}
// Gürültü (F-eğrisi "Noise" düzenleyicisi gibi): yumuşak, tekrarlanabilir sözde rastgele sinyal
function smoothNoise(x, seed) {
  const h = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), u = x - i, w = u * u * (3 - 2 * u);
  const g0 = h(i) * 2 - 1, g1 = h(i + 1) * 2 - 1;
  return (g0 * (1 - w) + g1 * w);
}
function fbm(x, seed) { return smoothNoise(x, seed) * 0.6 + smoothNoise(x * 2.03 + 17, seed + 3) * 0.3 + smoothNoise(x * 4.1 + 41, seed + 7) * 0.1; }
function applyNoise(o, f) {
  for (const n of o.userData.noise || []) {
    if ((n.start != null && f < n.start) || (n.end != null && f > n.end)) continue;
    // Başlangıç ve bitişte yumuşak giriş/çıkış
    let k = 1;
    if (n.fade) { if (n.start != null) k = Math.min(k, (f - n.start) / n.fade); if (n.end != null) k = Math.min(k, (n.end - f) / n.fade); k = Math.max(0, Math.min(1, k)); }
    const x = f * (n.freq ?? 0.05), seed = n.seed ?? 1;
    const tgt = n.ch === 'r' ? o.rotation : n.ch === 's' ? o.scale : o.position;
    const amp = n.amp || [0, 0, 0];
    ['x', 'y', 'z'].forEach((c, j) => { if (amp[j]) tgt[c] += amp[j] * k * fbm(x, seed * 13 + j * 101) * (n.ch === 'r' ? DEG : 1); });
  }
}
function sortedKeys(o) { return Object.keys(o.userData.keys).map(Number).sort((a, b) => a - b); }
function packChannel(o, ch) {
  const ud = o.userData;
  if (ch === 'p') return o.position.toArray();
  if (ch === 'r') return [o.rotation.x, o.rotation.y, o.rotation.z];
  if (ch === 's') return o.scale.toArray();
  if (ch === 'm' && ud.kind === 'mesh') return { color: ud.mat.color, emissive: ud.mat.emissive, es: ud.mat.emissiveStrength, opacity: ud.mat.opacity };
  if (ch === 'l' && ud.kind === 'light') return { color: ud.lightData.color, power: ud.lightData.power };
  if (ch === 'c' && ud.kind === 'camera') return { fov: ud.camData.fov };
  return undefined;
}
const _ca = new THREE.Color(), _cb = new THREE.Color();
function lerpVal(x, y, t) {
  if (typeof x === 'number') return typeof y === 'number' ? x + (y - x) * t : x;
  if (typeof x === 'string') { if (x[0] !== '#' || typeof y !== 'string') return t < 1 ? x : y; return '#' + _ca.set(x).lerp(_cb.set(y), t).getHexString(); }
  if (Array.isArray(x)) return x.map((v, i) => lerpVal(v, y?.[i] ?? v, t));
  if (x && typeof x === 'object') { const r = {}; for (const k in x) r[k] = y && k in y ? lerpVal(x[k], y[k], t) : x[k]; return r; }
  return x;
}
function writeChannel(o, ch, v) {
  const ud = o.userData;
  if (ch === 'p') o.position.fromArray(v);
  else if (ch === 'r') o.rotation.set(v[0], v[1], v[2]);
  else if (ch === 's') o.scale.fromArray(v);
  else if (ch === 'm' && ud.kind === 'mesh') {
    const M = ud.mat;
    if (v.color != null) M.color = v.color;
    if (v.emissive != null) M.emissive = v.emissive;
    if (v.es != null) M.emissiveStrength = v.es;
    if (v.opacity != null) M.opacity = v.opacity;
    applyMaterial(o);
    if (S.xray) applyShading();
  } else if (ch === 'l' && ud.kind === 'light') {
    const L = ud.lightData;
    if (v.color != null) { L.color = v.color; ud.light.color.set(v.color); }
    if (v.power != null) { L.power = v.power; ud.light.intensity = lightIntensity(L); if (ud.light.userData.area) ud.light.userData.area.power = L.power; }
  } else if (ch === 'c' && ud.kind === 'camera' && v.fov != null) {
    ud.camData.fov = v.fov; ud.cam.fov = v.fov; ud.cam.updateProjectionMatrix();
  }
}
function insertKey(objs = [...S.selected], channels = ['p', 'r', 's'], quiet = false) {
  if (!objs.length) return toast('Anahtar kare için nesne seçin');
  for (const o of objs) {
    const k = o.userData.keys[S.frame] || (o.userData.keys[S.frame] = {});
    for (const ch of channels) { const v = packChannel(o, ch); if (v !== undefined) k[ch] = v; }
  }
  if (quiet) return;
  changed(); pushUndo('Anahtar kare ekle');
  const nm = { p: 'konum', r: 'dönüş', s: 'ölçek', m: 'malzeme', l: 'ışık', c: 'lens' };
  toast(`Kare ${S.frame}: anahtar eklendi (${channels.map(c => nm[c]).join(', ')})`);
}
function keyButton(o, ch, title) {
  const b = el('button', 'keybtn' + (o.userData.keys[S.frame]?.[ch] !== undefined ? ' on' : ''), '◆');
  b.title = title || 'Bu karede anahtar ekle';
  b.onclick = () => insertKey([o], [ch]);
  return b;
}
function deleteKey() {
  let n = 0;
  for (const o of S.selected) if (o.userData.keys[S.frame]) { delete o.userData.keys[S.frame]; n++; }
  if (!n) return toast('Bu karede anahtar yok');
  changed(); pushUndo('Anahtar kareyi sil');
}
function evaluateObject(o, f) {
  const keys = o.userData.keys, ks = sortedKeys(o);
  if (!ks.length) { if (o.userData.noise?.length) { if (!o.userData.rest) o.userData.rest = { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: o.scale.toArray() }; writeChannel(o, 'p', o.userData.rest.p); writeChannel(o, 'r', o.userData.rest.r); writeChannel(o, 's', o.userData.rest.s); applyNoise(o, f); } return; }
  evalKeys(o, f, keys, ks);
  applyNoise(o, f);
}
function evalKeys(o, f, keys, ks) {
  for (const ch of CHANNELS) {
    let a = null, b = null;
    for (const k of ks) {
      if (keys[k][ch] === undefined) continue;
      if (k <= f) a = k;
      if (k >= f) { b = k; break; }
    }
    if (a === null && b === null) continue;
    if (a === null) { writeChannel(o, ch, keys[b][ch]); continue; }
    if (b === null || a === b) { writeChannel(o, ch, keys[a][ch]); continue; }
    const ease = keys[a].ease || 'auto';
    if (ease === 'auto') {
      const T = ks.filter(k => keys[k][ch] !== undefined), i = T.indexOf(a);
      writeChannel(o, ch, autoInterp(T.map(k => keys[k][ch]), T, i, f));
    } else {
      const t = (EASE_FN[ease] || EASE_FN.smooth)((f - a) / (b - a));
      writeChannel(o, ch, lerpVal(keys[a][ch], keys[b][ch], t));
    }
  }
}
// Betik kancaları: her kare değerlendirmesinden sonra çağrılır (rüzgâr, su, prosedürel deformasyon).
// Proje dosyasına kaydedilmez; betikten (film dosyasından) kurulan sahnelerde çalışır.
const frameHooks = [];
function evaluateAnimation(f = S.frame) {
  for (const o of S.objects) evaluateObject(o, f);
  for (const h of frameHooks) { try { h(f); } catch (err) { console.error('Kare kancası hatası', err); } }
}
function setFrame(f) {
  S.frame = Math.round(THREE.MathUtils.clamp(f, -10000, 100000));
  evaluateAnimation();
  if (nav.lookThrough && S.markers.length) { const c = getSceneCamera(); if (c && c !== nav.lookThrough) { nav.lookThrough = c; syncCameras(); } }
  if (S.mode === 'edit') syncEditOverlayMatrix();
  changed();
}
function jumpKey(dir) {
  const all = new Set();
  for (const o of (S.selected.size ? [...S.selected] : S.objects)) sortedKeys(o).forEach(k => all.add(k));
  const ks = [...all].sort((a, b) => a - b);
  const k = dir > 0 ? ks.find(k => k > S.frame) : ks.reverse().find(k => k < S.frame);
  if (k !== undefined) setFrame(k);
}
let playClock = 0;
function togglePlay() {
  S.playing = !S.playing; playClock = performance.now();
  $('#tl-play').textContent = S.playing ? '⏸' : '▶';
  if (!S.playing) pushUndo('Kare değiştir');
}

/* ======================= Render ======================= */
// Kesme işaretçileri varsa o karede geçerli kamera, yoksa etkin sahne kamerası
function getSceneCamera(frame = S.frame) {
  const cams = S.objects.filter(o => o.userData.kind === 'camera');
  if (S.markers.length) {
    let best = null;
    for (const m of S.markers) if (m.f <= frame && (!best || m.f >= best.f)) best = m;
    const c = best && cams.find(o => o.userData.id === best.cam);
    if (c) return c;
  }
  return cams.find(o => o.userData.id === S.sceneCamera) || cams[0];
}

function renderSize() {
  const even = v => Math.max(2, Math.round(v / 2) * 2);
  return { w: even(S.render.w * S.render.scale / 100), h: even(S.render.h * S.render.scale / 100) };
}

// Yazı kartları (başlık, alt yazı, jenerik): 2B tuval üzerine, kenarlarda yumuşak geçişle
function drawTitles(ctx, w, h, f, cam = null) {
  for (const t of S.titles) {
    if (f < t.start || f > t.end) continue;
    const fade = t.fade ?? Math.round(S.fps * 0.6);
    const a = fade > 0 ? Math.min(1, (f - t.start + 1) / fade, (t.end - f + 1) / fade) : 1;
    if (t.panel) { drawPanel(ctx, w, h, t, a); continue; }
    if (t.label) { if (cam) drawLabel(ctx, w, h, t, a, cam); continue; }
    ctx.save();
    if (t.card) { ctx.globalAlpha = t.cardFade === false ? 1 : a; ctx.fillStyle = t.cardColor || '#000'; ctx.fillRect(0, 0, w, h); }
    ctx.globalAlpha = a;
    const size = Math.round(h * (t.size ?? 0.09)), y = h * (t.y ?? 0.5);
    ctx.textAlign = t.align || 'center'; ctx.textBaseline = 'middle';
    const x = t.align === 'left' ? w * 0.06 : t.align === 'right' ? w * 0.94 : w / 2;
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = size * 0.25;
    ctx.fillStyle = t.color || '#ffffff';
    ctx.font = `${t.weight || 600} ${size}px "Segoe UI", system-ui, sans-serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(t.spacing ?? 0.12) * size}px`;
    if (t.text) ctx.fillText(t.text, x, t.sub ? y - size * 0.25 : y);
    if (t.sub) {
      const ss = Math.round(size * (t.subSize ?? 0.36));
      ctx.font = `400 ${ss}px "Segoe UI", system-ui, sans-serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${ss * 0.08}px`;
      ctx.globalAlpha = a * 0.85;
      ctx.fillText(t.sub, x, t.text ? y + size * 0.55 : y);
    }
    ctx.restore();
  }
}

// 3B etiket: {label: true, at: [x,y,z] | nesne adı, local: [x,y,z], text, sub, dx, dy, accent}. Bağlantı noktası her karede
// kameraya izdüşürülür; nokta + kırık çizgi + yarı saydam kutuda yazı. dx/dy yazının noktadan uzaklığı (yükseklik oranı).
const _lv = new THREE.Vector3();
function drawLabel(ctx, w, h, t, a, cam) {
  if (Array.isArray(t.at)) _lv.set(...t.at);
  else {
    const o = S.objects.find(o => o.name === t.at); if (!o) return;
    o.updateWorldMatrix(true, false); _lv.set(...(t.local || [0, 0, 0])); o.localToWorld(_lv);
  }
  _lv.project(cam); if (_lv.z > 1) return;
  const px = (_lv.x * 0.5 + 0.5) * w, py = (-_lv.y * 0.5 + 0.5) * h;
  const u = h / 1080;
  let dx = (t.dx ?? 0.08) * h, dy = (t.dy ?? -0.08) * h;
  // kutu ekran dışına taşacaksa yazıyı noktanın öbür yanına al (yaklaşık genişlik: karakter başına 0,55 × yazı boyu)
  const estW = (Math.max((t.text || '').length, (t.sub || '').length * 0.68) * 0.55 * 30 * (t.size ?? 1) + 60) * u;
  if (dx >= 0 && px + dx + estW > w - 12 * u) dx = -dx; else if (dx < 0 && px + dx - estW < 12 * u) dx = -dx;
  if (py + dy < 60 * u || py + dy > h - 40 * u) dy = -dy;
  const ex = px + dx, ey = py + dy, hx = ex + Math.sign(dx || 1) * 28 * u;
  // giriş: çizgi uzar, sonra yazı belirir
  const g = Math.min(1, a * 1.6), ta = Math.max(0, Math.min(1, a * 2 - 0.6));
  ctx.save();
  ctx.globalAlpha = g; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2 * u;
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6 * u;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (ex - px) * g, py + (ey - py) * g);
  if (g >= 1) ctx.lineTo(hx, ey);
  ctx.stroke();
  ctx.fillStyle = t.accent || '#ffd27a'; ctx.beginPath(); ctx.arc(px, py, 6 * u, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * u; ctx.stroke();
  if (ta > 0) {
    const fs = Math.round(30 * u * (t.size ?? 1)), ss = Math.round(fs * 0.68);
    ctx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
    const tw = ctx.measureText(t.text).width;
    ctx.font = `400 ${ss}px "Segoe UI", system-ui, sans-serif`;
    const sw = t.sub ? ctx.measureText(t.sub).width : 0;
    const bw = Math.max(tw, sw) + 28 * u, bh = fs * 1.5 + (t.sub ? ss * 1.35 : 0);
    const left = dx >= 0, bx = left ? hx : hx - bw, by = ey - bh / 2;
    ctx.globalAlpha = ta * 0.78; ctx.shadowBlur = 0; ctx.fillStyle = '#0b0f16';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 8 * u) : ctx.rect(bx, by, bw, bh); ctx.fill();
    ctx.globalAlpha = ta; ctx.fillStyle = t.accent || '#ffd27a'; ctx.fillRect(left ? bx : bx + bw - 4 * u, by, 4 * u, bh);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`; ctx.fillText(t.text, bx + 14 * u, by + fs * 0.78);
    if (t.sub) { ctx.globalAlpha = ta * 0.8; ctx.font = `400 ${ss}px "Segoe UI", system-ui, sans-serif`; ctx.fillText(t.sub, bx + 14 * u, by + fs * 1.5 + ss * 0.55); }
  }
  ctx.restore();
}

// Bilgi paneli (belgesel alt üçte biri): {panel: true, year, text, lines: [...], accent, x, y, width}
// Yarı saydam koyu panel, solda renkli şerit, büyük yıl, başlık ve bilgi satırları. Girişte yana kayar.
function drawPanel(ctx, w, h, t, a) {
  const u = h / 1080, pad = 34 * u, W = w * (t.width ?? 0.36);
  const ys = 64 * u * (t.yearSize ?? 1), ts = 40 * u, ls = 27 * u, lh = ls * 1.42;
  const lines = t.lines || [];
  const H = pad * 2 + (t.year ? ys * 1.05 : 0) + (t.text ? ts * 1.35 : 0) + (lines.length ? 14 * u + lines.length * lh : 0);
  const e = 1 - Math.pow(1 - Math.min(1, a), 3);
  const X = w * (t.x ?? 0.045) - (1 - e) * 60 * u, Y = h * (t.y ?? 0.93) - H;
  ctx.save();
  ctx.globalAlpha = a * (t.panelAlpha ?? 0.72);
  ctx.fillStyle = t.panelColor || '#0b0f16';
  const r = 10 * u;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(X, Y, W, H, r); else ctx.rect(X, Y, W, H);
  ctx.fill();
  ctx.globalAlpha = a;
  ctx.fillStyle = t.accent || '#e8b04a';
  ctx.fillRect(X, Y + r, 6 * u, H - 2 * r);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  let y = Y + pad;
  const x = X + pad + 8 * u, font = '"Inter", "Segoe UI", "DejaVu Sans", system-ui, sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  if (t.year) { ctx.font = `700 ${ys}px ${font}`; ctx.fillText(t.year, x, y); y += ys * 1.05; }
  if (t.text) { ctx.fillStyle = t.color || '#ffffff'; ctx.font = `600 ${ts}px ${font}`; ctx.fillText(t.text, x, y); y += ts * 1.35; }
  if (lines.length) {
    y += 14 * u; ctx.font = `400 ${ls}px ${font}`; ctx.fillStyle = t.lineColor || 'rgba(235,240,248,0.92)';
    for (const l of lines) { ctx.fillText(l, x, y); y += lh; }
  }
  ctx.restore();
}

let RENDERING = false;
function beginRender(size = renderSize()) {
  if (T) confirmTransform();
  if (S.playing) togglePlay();
  RENDERING = true;
  const { w, h } = size;
  const st = {
    w, h, prevSel: new Set(S.selected), prevShade: S.shading, prevFrame: S.frame,
    prevSize: renderer.getSize(new THREE.Vector2()), prevPR: renderer.getPixelRatio(),
    hidden: [tcHelper, editOverlay, constraintLine, cursorObj, helpers].filter(o => o.visible),
    cam: new THREE.PerspectiveCamera(),
  };
  st.cam.layers.set(0);
  S.selected.clear();
  S.shading = 'rendered'; applyShading();
  st.hidden.forEach(o => (o.visible = false));
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  st.out = document.createElement('canvas'); st.out.width = w; st.out.height = h;
  st.ctx = st.out.getContext('2d');
  return st;
}
function setupRenderCam(st, camObj) {
  scene.updateMatrixWorld(true);
  const src = camObj.userData.cam, cam = st.cam;
  // döşemeli render (S.render.region): tam karenin bir dikdörtgeni, kamera izdüşümü kaydırılarak işlenir
  const rg = S.render.region;
  Object.assign(cam, { fov: src.fov, aspect: rg ? rg.fullW / rg.fullH : st.w / st.h, near: src.near, far: src.far });
  if (rg) cam.setViewOffset(rg.fullW, rg.fullH, rg.x, rg.y, st.w, st.h); else cam.clearViewOffset();
  cam.updateProjectionMatrix();
  src.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
  cam.updateMatrixWorld(true);
  return cam;
}
function focusDistance(camObj, cam) {
  const C = camObj.userData.camData;
  const fo = C.focusObj != null && S.objects.find(o => o.userData.id === C.focusObj);
  if (fo) {
    const p = fo.getWorldPosition(new THREE.Vector3()), dir = cam.getWorldDirection(new THREE.Vector3());
    return Math.max(0.05, p.sub(cam.position).dot(dir));
  }
  return C.focus ?? 10;
}
function renderFrameInto(st, f) {
  if (f != null && f !== S.frame) { S.frame = f; evaluateAnimation(f); }
  const camObj = getSceneCamera(S.frame);
  if (!camObj) throw new Error('Sahnede kamera yok — Ekle › Kamera');
  if (S.render.engine === 'path') {
    // Işın izleme: her alt karede (hareket bulanıklığı) örnekler paylaştırılır, sonra son işlem uygulanır
    const C = camObj.userData.camData, base = S.frame, R = S.render, P = getPT();
    const n = S.post.enabled ? Math.max(1, S.post.motionBlur | 0) : 1, per = Math.max(1, Math.ceil(R.spp / n));
    const draw = (cam, target, i) => {
      P.setSize(st.w, st.h); P.update(scene, ptFilter);
      P.setCamera(cam, C.dof ? { dof: true, fstop: C.fstop ?? 2.8, focus: focusDistance(camObj, cam), dofScale: S.post.dofScale } : {});
      P.reset(); P.sample(per, { bounces: R.bounces, clamp: R.clamp, seedBase: Math.round(S.frame * 977) + i });
      P.blit(P.output(R.denoise), target);
    };
    const pp = S.post.enabled ? { ...S.post, dof: false } : { ...NEUTRAL_POST, samples: 0 };
    post.render(scene, (i, nn) => {
      if (nn > 1) evaluateAnimation(base + (i / (nn - 1) - 0.5) * S.post.shutter * S.fps / outFps());
      return setupRenderCam(st, camObj);
    }, { ...pp, samples: 0, motionBlur: n, drawScene: draw }, st.w, st.h, base);
    if (n > 1) evaluateAnimation(base);
  } else if (S.post.enabled) {
    const C = camObj.userData.camData, base = S.frame;
    const opts = { ...S.post, dof: !!C.dof, fstop: C.fstop ?? 2.8 };
    post.render(scene, (i, n) => {
      if (n > 1) evaluateAnimation(base + (i / (n - 1) - 0.5) * S.post.shutter * S.fps / outFps());
      const cam = setupRenderCam(st, camObj);
      if (i === 0 || n > 1) opts.focusDist = focusDistance(camObj, cam);
      return cam;
    }, opts, st.w, st.h, base);
    if (S.post.motionBlur > 1) evaluateAnimation(base);
  } else {
    renderer.render(scene, setupRenderCam(st, camObj));
  }
  st.ctx.drawImage(renderer.domElement, 0, 0);
  drawTitles(st.ctx, st.w, st.h, S.frame, S.titles.some(t => t.label) ? setupRenderCam(st, camObj) : null);
  st.camName = camObj.name;
  return st.out;
}
function endRender(st) {
  renderer.setPixelRatio(st.prevPR);
  renderer.setSize(st.prevSize.x, st.prevSize.y, false);
  st.hidden.forEach(o => (o.visible = true));
  st.prevSel.forEach(o => S.selected.add(o));
  S.shading = st.prevShade; applyShading();
  RENDERING = false;
  resize();
  setFrame(st.prevFrame);
}

// Tek kare → PNG veri adresi
function renderPNG(frame = S.frame, size) {
  if (!getSceneCamera(frame)) throw new Error('Sahnede kamera yok');
  const st = beginRender(size);
  try { renderFrameInto(st, frame); return { url: st.out.toDataURL('image/png'), w: st.w, h: st.h, cam: st.camName }; }
  finally { endRender(st); }
}

function renderImage() {
  if (!getSceneCamera()) return toast('Sahnede kamera yok — Ekle › Kamera');
  const t0 = performance.now();
  let r;
  try { r = renderPNG(S.frame); } catch (err) { return toast(err.message); }
  const ms = Math.round(performance.now() - t0);
  const body = el('div');
  const img = el('img'); img.src = r.url; body.append(img);
  const row = el('div', 'btnrow');
  const dl = el('button', null, 'PNG olarak indir'); dl.onclick = () => downloadURL(r.url, `render_${String(S.frame).padStart(4, '0')}.png`);
  row.append(el('span', 'dim', `${r.w}×${r.h} • ${esc(r.cam)} • kare ${S.frame} • ${ms} ms`), dl);
  body.append(row);
  openModal('Render Sonucu', body);
}

// Animasyonu kare kare işleyip WebM videosu üretir
// Çıktı kare hızı: animasyon S.fps ile anahtarlanır; çıktı (ör. 60 fps) ara karelerde değerlendirilir.
function outFps() { return S.render.outFps > 0 ? S.render.outFps : S.fps; }
function outTiming(start, end) {
  const of = outFps(), n = Math.max(1, Math.round((end - start + 1) * of / S.fps));
  return { of, n, frameAt: i => start + i * S.fps / of };
}
async function renderAnimation({ start = S.start, end = S.end, size, onProgress, signal } = {}) {
  if (!getSceneCamera(start)) throw new Error('Sahnede kamera yok');
  if (!videoSupported()) throw new Error('Tarayıcınız video kodlamayı (WebCodecs) desteklemiyor; PNG kare dizisi kullanın.');
  const st = beginRender(size);
  const T = outTiming(start, end);
  // Yüksek çözünürlük/kare hızında bit hızını ölçekle (4K60 ≈ 40 Mbit/s)
  const mbps = Math.max(S.render.mbps, st.w * st.h * T.of * 0.07 / 1e6);
  try {
    return await encodeWebM({
      width: st.w, height: st.h, fps: T.of, frames: T.n, source: st.out,
      draw: i => renderFrameInto(st, T.frameAt(i)), mbps, onProgress, signal,
    });
  } finally { endRender(st); }
}
// Kare dizisi (PNG) — WebCodecs olmayan tarayıcılar ve harici kodlayıcılar için
async function renderFrames({ start = S.start, end = S.end, size, onFrame, signal } = {}) {
  const st = beginRender(size), T = outTiming(start, end);
  try {
    for (let i = 0; i < T.n; i++) {
      if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
      renderFrameInto(st, T.frameAt(i));
      await onFrame(st.out, start + i, i, T.n);
      await new Promise(r => setTimeout(r, 0));
    }
  } finally { endRender(st); }
}

let renderJob = null;
function renderAnimationUI() {
  if (renderJob) return;
  if (!getSceneCamera()) return toast('Sahnede kamera yok — Ekle › Kamera');
  const { w, h } = renderSize(), OT = outTiming(S.start, S.end), n = OT.n;
  const body = el('div');
  const info = el('div', 'note', `${w}×${h} • ${n} kare (${S.start}–${S.end}) • ${OT.of} fps • ${(n / OT.of).toFixed(1)} sn` + (S.render.engine === 'path' ? ` • ışın izleme ${S.render.spp} örnek` : ''));
  const bar = el('div', 'progress', '<div></div>'), status = el('div', 'dim', 'Hazırlanıyor…');
  const preview = el('canvas'); preview.style.cssText = 'width:100%;background:#000;display:block;margin-top:6px';
  preview.width = Math.min(640, w); preview.height = Math.round(preview.width * h / w);
  const row = el('div', 'btnrow'), cancel = el('button', null, 'İptal');
  row.append(cancel);
  body.append(info, bar, status, preview, row);
  openModal('Animasyon İşleniyor', body);
  const ac = new AbortController();
  cancel.onclick = () => ac.abort();
  const t0 = performance.now();
  const pctx = preview.getContext('2d');
  const progress = (i, total) => {
    bar.firstChild.style.width = (100 * i / total).toFixed(1) + '%';
    const el2 = (performance.now() - t0) / 1000, eta = el2 / i * (total - i);
    status.textContent = `Kare ${i}/${total} • ${el2.toFixed(0)} sn geçti • ~${eta.toFixed(0)} sn kaldı`;
  };
  const useVideo = videoSupported();
  renderJob = (async () => {
    try {
      if (useVideo) {
        const blob = await renderAnimation({ signal: ac.signal, onProgress: (i, t) => { progress(i, t); if (i % 3 === 1) pctx.drawImage(renderer.domElement, 0, 0, preview.width, preview.height); } });
        const url = URL.createObjectURL(blob);
        const vid = el('video'); vid.src = url; vid.controls = true; vid.loop = true; vid.autoplay = true; vid.muted = true;
        const done = el('div');
        const r2 = el('div', 'btnrow');
        const dl = el('button', null, `WebM indir (${(blob.size / 1048576).toFixed(1)} MB)`); dl.onclick = () => downloadURL(url, 'animasyon.webm');
        r2.append(el('span', 'dim', `${w}×${h} • ${n} kare • ${((performance.now() - t0) / 1000).toFixed(1)} sn'de işlendi`), dl);
        done.append(vid, r2);
        openModal('Animasyon Hazır', done);
      } else {
        const files = [];
        await renderFrames({ signal: ac.signal, onFrame: async (c, f, i) => { files.push([f, await new Promise(r => c.toBlob(r, 'image/png'))]); progress(i + 1, n); pctx.drawImage(c, 0, 0, preview.width, preview.height); } });
        status.textContent = 'Kareler indiriliyor…';
        for (const [f, b] of files) { downloadBlob(b, `kare_${String(f).padStart(4, '0')}.png`, 'image/png'); await new Promise(r => setTimeout(r, 120)); }
        closeModal();
      }
    } catch (err) {
      if (err.name === 'AbortError') { toast('Animasyon render iptal edildi'); closeModal(); }
      else { console.error(err); status.textContent = 'Hata: ' + err.message; }
    } finally { renderJob = null; }
  })();
}

/* ======================= Dosya işlemleri ======================= */
function downloadURL(url, name) { const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); }
function downloadBlob(data, name, type) { const url = URL.createObjectURL(new Blob([data], { type })); downloadURL(url, name); setTimeout(() => URL.revokeObjectURL(url), 2000); }

function newScene(empty = false) {
  if (T) cancelTransform();
  try { if (walk.active) walk.stop(); } catch { /* başlangıçta henüz yok */ }
  S.walk = null;
  clearScene();
  S.nextId = 1; S.frame = 1; S.cursor.set(0, 0, 0); S.mode = 'object'; S.editSel = new Set();
  S.markers = []; S.titles = []; S.sceneCamera = null; S.post = { ...POST_DEFAULTS };
  Object.assign(S.world, { color: '#404040', strength: 1, useEnv: false, fog: 0, fogColor: null, sky: null });
  if (!empty) {
    const cube = createObject({ kind: 'mesh', name: 'Küp', mesh: PM.makePrimitive('cube') });
    createObject({ kind: 'light', name: 'Işık', p: [4.08, 1.0, 5.9], light: { type: 'point', power: 1000 } });
    const cam = createObject({ kind: 'camera', name: 'Kamera', p: [7.36, -6.93, 4.96] });
    const t = new THREE.PerspectiveCamera(); t.up.set(0, 0, 1); t.position.copy(cam.position); t.lookAt(0, 0, 0);
    cam.quaternion.copy(t.quaternion);
    S.sceneCamera = cam.userData.id;
    S.selected.add(cube); S.active = cube;
  }
  Object.assign(nav, { target: new THREE.Vector3(), dist: 14, yaw: -62 * DEG, pitch: 26 * DEG, viewName: 'Kullanıcı', ortho: false, lookThrough: null });
  nav.update();
  applyShading(); syncModeUI();
  lastOp = null; renderLastOp();
  undo.stack = []; undo.idx = -1;
  changed({ outliner: true }); pushUndo('Yeni sahne');
}

function saveProject() {
  downloadBlob(JSON.stringify(serialize()), 'sahne.bicim.json', 'application/json');
  toast('Proje indirildi (sahne.bicim.json)');
}

function exportGroup() {
  const g = new THREE.Group();
  g.rotation.x = -Math.PI / 2; // Z-yukarı → Y-yukarı
  for (const o of S.objects) {
    if (!o.visible || o.userData.kind !== 'mesh') continue;
    const m = new THREE.Mesh(PM.toGeometry(evaluated(o), o.userData.smooth), o.material.clone());
    Object.assign(m.material, { visible: true, transparent: o.userData.mat.opacity < 1, opacity: o.userData.mat.opacity, depthWrite: true, polygonOffset: false });
    m.name = o.name; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    g.add(m);
  }
  g.updateMatrixWorld(true);
  return g;
}
async function exportGLB() {
  const g = exportGroup();
  if (!g.children.length) return toast('Dışa aktarılacak mesh yok');
  const data = await new GLTFExporter().parseAsync(g, { binary: true });
  downloadBlob(data, 'sahne.glb', 'model/gltf-binary');
}
function exportOBJ() {
  const g = exportGroup();
  if (!g.children.length) return toast('Dışa aktarılacak mesh yok');
  downloadBlob(new OBJExporter().parse(g), 'sahne.obj', 'text/plain');
}

function importObject3D(root, baseName) {
  root.updateMatrixWorld(true);
  const yToZ = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const added = [];
  root.traverse(m => {
    if (!m.isMesh || !m.geometry?.attributes.position) return;
    const pm = PM.fromBufferGeometry(m.geometry, yToZ.clone().multiply(m.matrixWorld));
    const c = new THREE.Box3().setFromPoints(pm.verts).getCenter(new THREE.Vector3());
    pm.verts.forEach(v => v.sub(c));
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    const md = { ...MAT_DEFAULT };
    if (mat?.color) md.color = '#' + mat.color.getHexString();
    if (mat?.metalness !== undefined) md.metal = mat.metalness;
    if (mat?.roughness !== undefined) md.rough = mat.roughness;
    added.push(createObject({ kind: 'mesh', name: uniqueName(m.name || baseName), mesh: pm, p: c.toArray(), smooth: !!m.geometry.attributes.normal, mat: md }));
  });
  if (!added.length) return toast('Dosyada mesh bulunamadı');
  S.selected.clear(); added.forEach(o => S.selected.add(o)); S.active = added[added.length - 1];
  changed({ outliner: true }); pushUndo('İçe aktar');
  toast(`${added.length} nesne içe aktarıldı`);
}
function openFile(accept) {
  const inp = $('#file-input');
  inp.accept = accept; inp.value = '';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const name = f.name.toLowerCase(), base = f.name.replace(/\.[^.]+$/, '');
    try {
      if (name.endsWith('.json')) {
        const data = JSON.parse(await f.text());
        if (data.app !== 'bicim') throw new Error('Biçim proje dosyası değil');
        undo.stack = []; undo.idx = -1;
        deserialize(data); pushUndo('Proje aç'); toast('Proje açıldı: ' + f.name);
      } else if (name.endsWith('.obj')) {
        importObject3D(new OBJLoader().parse(await f.text()), base);
      } else if (name.endsWith('.glb') || name.endsWith('.gltf')) {
        const buf = name.endsWith('.glb') ? await f.arrayBuffer() : await f.text();
        const gltf = await new GLTFLoader().parseAsync(buf, '');
        importObject3D(gltf.scene, base);
      } else toast('Desteklenmeyen dosya türü');
    } catch (err) { console.error(err); toast('Dosya açılamadı: ' + err.message); }
  };
  inp.click();
}

/* ======================= Arayüz: menüler ======================= */
let popup = null;
function closePopup() { if (popup) { popup.el.remove(); popup.onClose?.(); popup = null; } }
function showPopup(x, y, title, items, opts = {}) {
  closePopup();
  const p = el('div', 'popup');
  if (title) p.append(el('div', 'pt', esc(title)));
  const rows = [];
  for (const it of items) {
    if (it === '-') { p.append(el('div', 'ps')); continue; }
    const r = el('div', 'pi' + (it.disabled ? ' disabled' : ''), `<span class="ic">${it.icon || ''}</span><span class="lb">${esc(it.label)}</span><span class="sc">${esc(it.key || '')}${it.sub ? ' ▸' : ''}</span>`);
    r.addEventListener('pointerup', e => {
      e.stopPropagation();
      if (e.button !== 0) return;
      if (it.sub) { const rc = r.getBoundingClientRect(); const parent = popup; showPopup(rc.right - 4, rc.top - 4, it.label, it.sub); return; }
      closePopup(); it.action?.();
    });
    r.addEventListener('pointerdown', e => e.stopPropagation());
    if (it.sub) r.addEventListener('pointerenter', () => { /* alt menü tıkla açılır */ });
    p.append(r); rows.push(r);
  }
  $('#popup-layer').append(p);
  const w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px';
  p.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) + 'px';
  popup = { el: p, onClose: opts.onClose };
}
document.addEventListener('pointerdown', e => { if (popup && !popup.el.contains(e.target) && !e.target.closest?.('[data-menu]')) closePopup(); }, true);
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b) b.blur(); });

const addMeshItems = () => Object.entries(PM.PRIMITIVES).map(([k, v]) => ({ label: v.label, icon: '▲', action: () => addPrimitive(k) }));
function menuItems(name) {
  const edit = S.mode === 'edit';
  switch (name) {
    case 'file': return [
      { label: 'Yeni', icon: '🗋', key: 'Ctrl N', action: () => newScene() },
      { label: 'Yeni (boş sahne)', action: () => newScene(true) },
      { label: 'Aç…', icon: '📂', key: 'Ctrl O', action: () => openFile('.json') },
      { label: 'Kaydet (indir)', icon: '💾', key: 'Ctrl S', action: saveProject },
      '-',
      { label: 'İçe Aktar', sub: [
        { label: 'Wavefront (.obj)', action: () => openFile('.obj') },
        { label: 'glTF 2.0 (.glb/.gltf)', action: () => openFile('.glb,.gltf') }] },
      { label: 'Dışa Aktar', sub: [
        { label: 'Wavefront (.obj)', action: exportOBJ },
        { label: 'glTF 2.0 (.glb)', action: exportGLB }] },
    ];
    case 'edit': return [
      { label: 'Geri Al', key: 'Ctrl Z', action: doUndo, disabled: undo.idx <= 0 },
      { label: 'Yinele', key: 'Ctrl Shift Z', action: doRedo, disabled: undo.idx >= undo.stack.length - 1 },
      '-',
      { label: 'Tümünü Seç', key: 'A', action: () => selectAll(true) },
      { label: 'Seçimi Kaldır', key: 'Alt A', action: () => selectAll(false) },
      { label: 'Seçimi Ters Çevir', key: 'Ctrl I', action: invertSelection },
    ];
    case 'add': return [
      { label: 'Mesh', icon: '▲', sub: addMeshItems() },
      { label: 'Işık', icon: '✹', disabled: edit, sub: [
        { label: 'Nokta', action: () => addLight('point') }, { label: 'Güneş', action: () => addLight('sun') }, { label: 'Spot', action: () => addLight('spot') }] },
      { label: 'Kamera', icon: '🎥', disabled: edit, action: addCamera },
    ];
    case 'object': return [
      { label: 'Çoğalt', key: 'Shift D', action: duplicateSelected },
      { label: 'Sil', key: 'X', action: deleteSelected },
      { label: 'Birleştir', key: 'Ctrl J', action: joinSelected, disabled: edit },
      { label: 'Ebeveyn Ata (etkin nesneye)', key: 'Ctrl P', action: parentSelected, disabled: edit },
      { label: 'Ebeveyni Temizle', key: 'Alt P', action: clearParentSelected, disabled: edit },
      '-',
      { label: 'Dönüşümleri Uygula', key: 'Ctrl A', action: applyTransforms, disabled: edit },
      { label: 'Orijini Geometriye Taşı', action: originToGeometry, disabled: edit },
      { label: 'Konumu Sıfırla', key: 'Alt G', action: () => clearTransform('g'), disabled: edit },
      { label: 'Dönüşü Sıfırla', key: 'Alt R', action: () => clearTransform('r'), disabled: edit },
      { label: 'Ölçeği Sıfırla', key: 'Alt S', action: () => clearTransform('s'), disabled: edit },
      '-',
      { label: 'Yumuşak Gölgele', action: () => setSmooth(true) },
      { label: 'Düz Gölgele', action: () => setSmooth(false) },
      '-',
      { label: 'Gizle', key: 'H', action: () => hideSelected() },
      { label: 'Diğerlerini Gizle', key: 'Shift H', action: () => hideSelected(true) },
      { label: 'Tümünü Göster', key: 'Alt H', action: unhideAll },
      '-',
      { label: 'Anahtar Kare Ekle', key: 'I', action: () => insertKey() },
      { label: 'Anahtar Kareyi Sil', key: 'Alt I', action: deleteKey },
    ];
    case 'mesh': return [
      { label: edit ? 'Nesne Moduna Geç' : 'Düzenleme Moduna Geç', key: 'Tab', action: () => setMode(edit ? 'object' : 'edit') },
      '-',
      { label: 'Ekstrüde', key: 'E', action: editExtrude, disabled: !edit },
      { label: 'Yüzleri İçe Kaydır', key: 'I', action: () => editInset(), disabled: !edit },
      { label: 'Böl', action: editSubdivide, disabled: !edit },
      { label: 'Halka Kesim', key: 'Ctrl R', action: editLoopCut, disabled: !edit },
      { label: 'Pah', key: 'Ctrl B', action: editBevel, disabled: !edit },
      { label: 'Yüz Oluştur', key: 'F', action: editFill, disabled: !edit },
      { label: 'Merkezde Birleştir', key: 'M', action: editMerge, disabled: !edit },
      { label: 'Çoğalt', key: 'Shift D', action: duplicateSelected, disabled: !edit },
      '-',
      { label: 'Köşeleri Sil', key: 'X', action: () => editDelete('verts'), disabled: !edit },
      { label: 'Yüzleri Sil', action: () => editDelete('faces'), disabled: !edit },
      '-',
      { label: 'Normalleri Çevir', action: editFlip, disabled: !edit },
      { label: 'Bağlıları Seç', key: 'Ctrl L', action: editSelectLinked, disabled: !edit },
      { label: (S.prop.on ? '✓ ' : '') + 'Oransal Düzenleme', key: 'O', action: toggleProp, disabled: !edit },
    ];
    case 'view': return [
      { label: 'Tümünü Çerçevele', key: 'Home', action: frameAll },
      { label: 'Seçiliyi Çerçevele', key: 'Numpad .', action: frameSelected },
      '-',
      { label: 'Kamera', key: 'Numpad 0', action: toggleCameraView },
      { label: (walk.active ? '✓ ' : '') + 'Yürüme Kipi (birinci şahıs)', icon: '🚶', key: 'Shift `', action: () => walkMode() },
      { label: 'Ön', key: 'Numpad 1', action: () => nav.setView('front') },
      { label: 'Sağ', key: 'Numpad 3', action: () => nav.setView('right') },
      { label: 'Üst', key: 'Numpad 7', action: () => nav.setView('top') },
      { label: 'Arka', key: 'Ctrl Numpad 1', action: () => nav.setView('back') },
      { label: 'Sol', key: 'Ctrl Numpad 3', action: () => nav.setView('left') },
      { label: 'Alt', key: 'Ctrl Numpad 7', action: () => nav.setView('bottom') },
      { label: 'Perspektif / Ortografik', key: 'Numpad 5', action: toggleOrtho },
      '-',
      { label: 'İmleci Sıfırla ve Tümünü Gör', key: 'Shift C', action: () => { S.cursor.set(0, 0, 0); frameAll(); } },
      { label: 'İmleci Seçiliye Taşı', action: () => { const p = selectionPivot(); if (p) S.cursor.copy(p); } },
      { label: (grid.visible ? '✓ ' : '') + 'Zemin Izgarası', action: () => { grid.visible = !grid.visible; } },
      { label: 'Kenar Panelini Aç/Kapat', key: 'N', action: () => document.body.classList.toggle('show-side') },
    ];
    case 'render': return [
      { label: 'Görüntü İşle', icon: '📷', key: 'F12', action: renderImage },
      { label: 'Animasyonu İşle (video)', icon: '🎬', key: 'Ctrl F12', action: () => renderAnimationUI() },
      '-',
      { label: 'Betik Çalıştır…', icon: '⌨', action: scriptUI },
      { label: 'Örnek Film: Fener', icon: '🌊', action: () => loadFilm('films/fener.js') },
      { label: 'Örnek Film: Ateşböceği', icon: '✨', action: () => loadFilm('films/atesbocegi.js') },
      { label: 'Örnek Film: Filiz (60 fps)', icon: '🌱', action: () => loadFilm('films/filiz.js') },
      { label: 'Örnek Film: Çırak (60 fps)', icon: '🔮', action: () => loadFilm('films/cirak.js') },
      { label: 'Örnek Film: Deniz — gerçekçi insan (60 fps)', icon: '🧑', action: () => loadFilm('films/deniz.js') },
      { label: 'Örnek Film: Bakış — tarama kalitesinde insan (60 fps)', icon: '👁', action: () => loadFilm('films/bakis.js') },
      { label: 'Örnek Film: Anı — mimik ve jest (60 fps)', icon: '🙂', action: () => loadFilm('films/ani.js') },
      { label: 'Örnek Film: Otomobilin Hikâyesi (belgesel)', icon: '🚗', action: () => loadFilm('films/otomobil.js') },
      { label: 'Örnek Film: Nasıl Çalışır — otomobil mekanizmaları', icon: '⚙', action: () => loadFilm('films/otomobil_mekanizma.js') },
      { label: 'Örnek Model: Kazan Dairesi — yarışma birincisi masa lambası', icon: '💡', action: () => loadFilm('films/yarisma_12.js') },
      { label: 'Örnek Model: Kazan Dairesi — gerçekçi vitrin (ışın izleme)', icon: '📷', action: () => loadFilm('films/kazan_vitrin.js') },
      { label: 'Örnek Model: Zeytinli Ev — mimari (gündüz, ışın izleme)', icon: '🏡', action: () => loadFilm('films/ev.js') },
      { label: 'Örnek Model: Zeytinli Ev — mavi saat', icon: '🌆', action: () => loadFilm('films/ev_aksam.js') },
      { label: 'Zeytinli Ev — içinde gez (yürüme kipi)', icon: '🚶', action: () => loadFilm('films/ev.js').then(ok => ok && walkMode()) },
      { label: 'Zeytinli Ev — akşam gezintisi (yürüme kipi)', icon: '🚶', action: () => loadFilm('films/ev_aksam.js').then(ok => ok && walkMode()) },
      '-',
      { label: 'Render Ayarları', action: () => { S.propTab = 'render'; dirty.props = true; } },
    ];
    case 'help': return [
      { label: 'Klavye Kısayolları', key: 'F1', action: showHelp },
      { label: 'Hakkında', action: () => openModal('Biçim hakkında', el('div', 'note', 'Biçim, tamamen tarayıcıda çalışan Blender benzeri bir 3B modelleme aracıdır. Kurulum ya da sunucu gerekmez; projeler tarayıcıda otomatik kaydedilir ve JSON olarak indirilebilir. Görselleştirme: three.js (MIT).')) },
    ];
  }
  return [];
}
document.querySelectorAll('[data-menu]').forEach(b => {
  b.addEventListener('pointerdown', e => {
    e.stopPropagation();
    const wasOpen = b.classList.contains('open');
    closePopup();
    document.querySelectorAll('[data-menu].open').forEach(x => x.classList.remove('open'));
    if (wasOpen) return;
    const r = b.getBoundingClientRect();
    b.classList.add('open');
    showPopup(r.left, r.bottom + 2, null, menuItems(b.dataset.menu), { onClose: () => b.classList.remove('open') });
  });
});

function contextMenu(x, y) {
  if (S.mode === 'edit') {
    showPopup(x, y, { vert: 'Köşe', edge: 'Kenar', face: 'Yüz' }[S.selectMode] + ' Menüsü', [
      { label: 'Ekstrüde', key: 'E', action: editExtrude },
      { label: 'İçe Kaydır', key: 'I', action: () => editInset() },
      { label: 'Böl', action: editSubdivide },
      { label: 'Halka Kesim', key: 'Ctrl R', action: editLoopCut },
      { label: 'Pah', key: 'Ctrl B', action: editBevel },
      { label: 'Yüz Oluştur', key: 'F', action: editFill },
      { label: 'Merkezde Birleştir', key: 'M', action: editMerge },
      { label: 'Çoğalt', key: 'Shift D', action: duplicateSelected },
      '-',
      { label: 'Sil', key: 'X', action: () => editDelete() },
      { label: 'Normalleri Çevir', action: editFlip },
    ]);
  } else {
    showPopup(x, y, 'Nesne', [
      { label: 'Yumuşak Gölgele', action: () => setSmooth(true) },
      { label: 'Düz Gölgele', action: () => setSmooth(false) },
      '-',
      { label: 'Çoğalt', key: 'Shift D', action: duplicateSelected },
      { label: 'Birleştir', key: 'Ctrl J', action: joinSelected },
      { label: 'Anahtar Kare Ekle', key: 'I', action: () => insertKey() },
      '-',
      { label: 'Sil', key: 'X', action: deleteSelected },
    ]);
  }
}

/* ======================= Arayüz: alanlar ======================= */
function numField(get, set, o = {}) {
  const step = o.step ?? 0.1, prec = o.prec ?? 3, unit = o.unit || '';
  const box = el('div', 'num' + (o.label ? ' labeled' : ''));
  const show = () => {
    const v = get();
    box.innerHTML = (o.label ? `<span class="nl">${esc(o.label)}</span>` : '') + `<span>${(o.int ? Math.round(v) : (+v).toFixed(prec)) + unit}</span>`;
  };
  show();
  const clamp = v => { if (o.min !== undefined) v = Math.max(o.min, v); if (o.max !== undefined) v = Math.min(o.max, v); return o.int ? Math.round(v) : v; };
  let drag = null;
  box.addEventListener('pointerdown', e => {
    if (box.querySelector('input')) return;
    e.preventDefault(); box.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v0: +get(), moved: false };
    box.dataset.active = '1';
  });
  box.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 3) drag.moved = true;
    if (drag.moved) {
      let v = drag.v0 + dx * step * (e.shiftKey ? 0.1 : 1) * (o.int ? 0.1 : 1);
      if (e.ctrlKey) v = Math.round(v / (step * 10)) * step * 10;
      set(clamp(v)); show(); o.live?.();
    }
  });
  box.addEventListener('pointerup', () => {
    if (!drag) return;
    const moved = drag.moved; drag = null; delete box.dataset.active;
    if (moved) { o.commit?.(); return; }
    // Tıklama: değer yazma
    const inp = el('input'); inp.value = o.int ? Math.round(get()) : +(+get()).toFixed(6);
    box.innerHTML = ''; box.append(inp); inp.focus(); inp.select();
    const done = ok => {
      if (ok) {
        const txt = inp.value.replace(',', '.').trim();
        let v = Number(txt);
        if (isNaN(v) && /^[-+*/().\d\s]+$/.test(txt)) { try { v = Number(Function('"use strict";return (' + txt + ')')()); } catch { v = NaN; } }
        if (!isNaN(v)) { set(clamp(v)); o.live?.(); o.commit?.(); }
      }
      show();
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.onblur = null; done(false); } });
    inp.onblur = () => done(true);
  });
  box.refresh = show;
  return box;
}
function row(label, ...content) { const r = el('div', 'row'); r.append(el('label', null, esc(label))); const c = el('div'); c.append(...content); r.append(c); return r; }
function vec3Row(label, obj, prop, o = {}) {
  const r3 = el('div', 'col3');
  const keyed = S.active && S.active.userData.keys[S.frame];
  const animated = S.active && Object.keys(S.active.userData.keys).length;
  ['X', 'Y', 'Z'].forEach((ax, i) => {
    const k = 'xyz'[i];
    const f = numField(() => (o.deg ? obj[prop][k] / DEG : obj[prop][k]), v => { obj[prop][k] = o.deg ? v * DEG : v; }, { ...o, label: ax, live: () => { if (S.mode === 'edit') syncEditOverlayMatrix(); changed(); }, commit: () => pushUndo(label) });
    if (keyed) f.classList.add('keyed'); else if (animated) f.classList.add('animated');
    r3.append(f);
  });
  return row(label, r3);
}
function section(title, build, closedKey) {
  const s = el('div', 'sec' + (sectionClosed[closedKey || title] ? ' closed' : ''));
  const h = el('div', 'st', `<span class="tg">${sectionClosed[closedKey || title] ? '▸' : '▾'}</span>${esc(title)}`);
  h.onclick = () => { sectionClosed[closedKey || title] = !sectionClosed[closedKey || title]; dirty.props = true; };
  const b = el('div', 'sb'); build(b);
  s.append(h, b); return s;
}
const sectionClosed = {};
function checkbox(get, set, label) {
  const l = el('label', null); l.style.display = 'flex'; l.style.gap = '6px'; l.style.alignItems = 'center';
  const c = el('input'); c.type = 'checkbox'; c.checked = !!get();
  c.onchange = () => { set(c.checked); c.blur(); };
  l.append(c, document.createTextNode(label)); return l;
}
function colorInput(get, set, commitLabel) {
  const c = el('input'); c.type = 'color'; c.value = get();
  c.oninput = () => set(c.value);
  c.onchange = () => { pushUndo(commitLabel); c.blur(); };
  return c;
}
function selectInput(options, get, set) {
  const s = el('select'); s.style.width = '100%';
  for (const [v, l] of options) { const o = el('option', null, esc(l)); o.value = v; s.append(o); }
  s.value = get(); s.onchange = () => { set(s.value); s.blur(); }; return s;
}

/* ======================= Arayüz: sahne ağacı ======================= */
function renderOutliner() {
  const list = $('#outliner-list');
  list.innerHTML = '';
  list.append(el('div', 'ol-coll', '▾ 🗀 Sahne Koleksiyonu'));
  const ordered = [];
  const walk = (o, depth) => { ordered.push([o, depth]); for (const c of S.objects) if (parentOf(c) === o) walk(c, depth + 1); };
  for (const o of S.objects) if (!parentOf(o)) walk(o, 0);
  for (const [o, depth] of ordered) {
    const kind = o.userData.kind;
    const r = el('div', 'ol-row' + (S.selected.has(o) ? ' sel' : '') + (o === S.active ? ' active' : '') + (o.visible ? '' : ' hidden'));
    const icon = { mesh: '▲', light: '✹', camera: '🎥' }[kind];
    const isSceneCam = kind === 'camera' && o.userData.id === S.sceneCamera;
    r.style.paddingLeft = 18 + depth * 14 + 'px';
    r.innerHTML = (depth ? '<span class="dim">└</span>' : '') + `<span class="ic ${kind}">${icon}</span><span class="nm">${esc(o.name)}${o.userData.mods?.length ? ' <span class="dim">🔧</span>' : ''}${isSceneCam ? ' <span class="dim">(etkin kamera)</span>' : ''}</span><span class="eye" title="Görünürlük">${o.visible ? '👁' : '◌'}</span>`;
    r.querySelector('.eye').addEventListener('click', e => { e.stopPropagation(); if (S.mode === 'edit' && o === S.active) return; setVisible(o, !o.visible); changed({ outliner: true }); pushUndo('Görünürlük'); });
    r.addEventListener('click', e => {
      if (S.mode === 'edit') { if (o !== S.active) toast('Önce nesne moduna dönün (Tab)'); return; }
      if (!o.visible) return;
      if (e.ctrlKey || e.shiftKey) { if (S.selected.has(o) && S.active === o) S.selected.delete(o); else { S.selected.add(o); S.active = o; } }
      else selectOnly(o);
      changed({ outliner: true }); pushUndo('Seç');
    });
    r.addEventListener('dblclick', () => {
      const nm = r.querySelector('.nm'), inp = el('input'); inp.value = o.name;
      nm.innerHTML = ''; nm.append(inp); inp.focus(); inp.select();
      const done = ok => { const nn = inp.value.trim(); if (ok && nn && nn !== o.name) { o.name = uniqueName(nn); pushUndo('Yeniden adlandır'); } changed({ outliner: true }); };
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.onblur = null; done(false); } });
      inp.onblur = () => done(true);
    });
    list.append(r);
  }
}

/* ======================= Arayüz: özellikler ======================= */
const TABS = [
  ['render', '📷', 'Render'], ['world', '🌐', 'Dünya'], ['object', '🟧', 'Nesne'],
  ['modifiers', '🔧', 'Düzenleyiciler'], ['data', '▲', 'Nesne Verisi'], ['material', '⬤', 'Malzeme'],
];
function renderProps() {
  const tabs = $('#prop-tabs'), body = $('#prop-body');
  const o = S.active && S.selected.has(S.active) ? S.active : S.active;
  const kind = o?.userData.kind;
  const avail = TABS.filter(([k]) => {
    if (k === 'modifiers' || k === 'material') return kind === 'mesh';
    if (k === 'object' || k === 'data') return !!o;
    return true;
  });
  if (!avail.find(t => t[0] === S.propTab)) S.propTab = o ? 'object' : 'render';
  tabs.innerHTML = '';
  for (const [k, ic, title] of avail) {
    const b = el('button', k === S.propTab ? 'on' : '', ic); b.title = title;
    if (k === 'data') b.textContent = { mesh: '▲', light: '💡', camera: '🎥' }[kind] || '▲';
    b.onclick = () => { S.propTab = k; dirty.props = true; };
    tabs.append(b);
  }
  const scroll = body.scrollTop;
  body.innerHTML = '';
  const tab = S.propTab;
  if (tab === 'render') {
    body.append(el('div', 'ph', '📷 Render'));
    body.append(section('Çıktı', b => {
      b.append(row('Çözünürlük X', numField(() => S.render.w, v => (S.render.w = v), { int: true, min: 16, max: 8192, step: 10, unit: ' px', commit: () => pushUndo('Çözünürlük') })));
      b.append(row('Y', numField(() => S.render.h, v => (S.render.h = v), { int: true, min: 16, max: 8192, step: 10, unit: ' px', commit: () => pushUndo('Çözünürlük') })));
      b.append(row('Oran', numField(() => S.render.scale, v => (S.render.scale = v), { int: true, min: 1, max: 200, step: 1, unit: ' %', commit: () => pushUndo('Çözünürlük oranı') })));
      b.append(row('Kare aralığı', numField(() => S.start, v => (S.start = v), { int: true, label: 'Baş', step: 1, commit: () => pushUndo('Kare aralığı') })));
      b.append(row('', numField(() => S.end, v => (S.end = v), { int: true, label: 'Son', step: 1, commit: () => pushUndo('Kare aralığı') })));
      b.append(row('Kare hızı', numField(() => S.fps, v => (S.fps = v), { int: true, min: 1, max: 120, step: 1, unit: ' fps', commit: () => pushUndo('Kare hızı') })));
    }));
    body.append(section('Işıklandırma', b => {
      b.append(row('', checkbox(() => S.render.shadows, v => { S.render.shadows = v; applyShading(); pushUndo('Gölgeler'); }, 'Gölgeler')));
      const cams = S.objects.filter(x => x.userData.kind === 'camera');
      b.append(row('Kamera', cams.length ? selectInput(cams.map(c => [c.userData.id, c.name]), () => S.sceneCamera, v => { S.sceneCamera = +v; changed({ outliner: true }); pushUndo('Etkin kamera'); }) : el('span', 'dim', 'Sahnede kamera yok')));
    }));
    body.append(section('Render motoru', b => {
      const R = S.render;
      b.append(row('Motor', selectInput([['raster', 'Rasterleştirme (hızlı, Eevee benzeri)'], ['path', 'Işın izleme (gerçekçi, Cycles benzeri)']], () => R.engine, v => { R.engine = v; changed(); pushUndo('Render motoru'); })));
      if (R.engine === 'path') {
        b.append(row('Örnek / piksel', numField(() => R.spp, v => (R.spp = v), { int: true, min: 1, max: 16384, step: 8, commit: () => pushUndo('Örnek sayısı') })));
        b.append(row('Işık sıçraması', numField(() => R.bounces, v => (R.bounces = v), { int: true, min: 1, max: 16, step: 1, commit: () => pushUndo('Sıçrama') })));
        b.append(row('Dolaylı kırpma', numField(() => R.clamp, v => (R.clamp = v), { min: 0.5, max: 100, step: 0.5, prec: 1, commit: () => pushUndo('Kırpma') })));
        b.append(row('', checkbox(() => R.denoise, v => { R.denoise = v; pushUndo('Gürültü giderme'); }, 'Gürültü giderme (À-Trous)')));
        b.append(el('div', 'note', 'Işın izleme gerçek yansıma, kırılma (cam/su), yumuşak gölge ve dolaylı ışık hesaplar. Canlı önizleme için görünümde ✦ düğmesini kullanın. Hareket bulanıklığı açıksa örnekler alt karelere paylaştırılır.'));
      }
    }));
    body.append(section('Son işlem', b => {
      const P = S.post, c = l => () => pushUndo(l);
      b.append(row('', checkbox(() => P.enabled, v => { P.enabled = v; pushUndo('Son işlem'); }, 'Sinematik son işlem')));
      b.append(row('Örnekleme', numField(() => P.samples, v => (P.samples = v), { int: true, min: 0, max: 8, step: 1, unit: '× MSAA', commit: c('MSAA') })));
      b.append(row('Hareket bulanıklığı', numField(() => P.motionBlur, v => (P.motionBlur = v), { int: true, min: 0, max: 16, step: 1, unit: ' alt kare', commit: c('Hareket bulanıklığı') })));
      b.append(row('Obtüratör', numField(() => P.shutter, v => (P.shutter = v), { min: 0, max: 1, step: 0.05, prec: 2, unit: ' kare', commit: c('Obtüratör') })));
      b.append(row('Parlama (bloom)', numField(() => P.bloom, v => (P.bloom = v), { min: 0, max: 5, step: 0.05, prec: 2, commit: c('Bloom') })));
      b.append(row('Bloom eşiği', numField(() => P.bloomThreshold, v => (P.bloomThreshold = v), { min: 0, max: 10, step: 0.05, prec: 2, commit: c('Bloom') })));
      b.append(row('Pozlama', numField(() => P.exposure, v => (P.exposure = v), { min: -5, max: 5, step: 0.05, prec: 2, unit: ' EV', commit: c('Pozlama') })));
      b.append(row('Kontrast', numField(() => P.contrast, v => (P.contrast = v), { min: 0.5, max: 2, step: 0.01, prec: 2, commit: c('Kontrast') })));
      b.append(row('Doygunluk', numField(() => P.saturation, v => (P.saturation = v), { min: 0, max: 2, step: 0.01, prec: 2, commit: c('Doygunluk') })));
      b.append(row('Sıcaklık', numField(() => P.temperature, v => (P.temperature = v), { min: -1, max: 1, step: 0.01, prec: 2, commit: c('Sıcaklık') })));
      b.append(row('Vinyet', numField(() => P.vignette, v => (P.vignette = v), { min: 0, max: 1, step: 0.01, prec: 2, commit: c('Vinyet') })));
      b.append(row('Film greni', numField(() => P.grain, v => (P.grain = v), { min: 0, max: 0.3, step: 0.005, prec: 3, commit: c('Gren') })));
      b.append(el('div', 'note', 'Son işlem F12 / Ctrl F12 çıktısına uygulanır: kenar yumuşatma, hareket bulanıklığı, alan derinliği, parlama ve renk düzenleme.'));
    }));
    body.append(section('Kamera kesmeleri', b => {
      const cams = S.objects.filter(x => x.userData.kind === 'camera');
      if (!S.markers.length) b.append(el('div', 'note', 'Belirli karelerde etkin kamerayı değiştirerek filmde planlar arası kesme yapın.'));
      S.markers.slice().sort((a, c) => a.f - c.f).forEach(m => {
        const del = el('button', null, '✕'); del.title = 'Kesmeyi sil';
        del.onclick = () => { S.markers.splice(S.markers.indexOf(m), 1); changed(); pushUndo('Kesmeyi sil'); };
        b.append(row('Kare ' + m.f, selectInput(cams.map(c => [c.userData.id, c.name]), () => m.cam, v => { m.cam = +v; setFrame(S.frame); pushUndo('Kesme kamerası'); }), del));
      });
      const add = el('button', null, `＋ Kare ${S.frame}'de kesme ekle`);
      add.disabled = !cams.length;
      add.onclick = () => { S.markers = S.markers.filter(m => m.f !== S.frame); S.markers.push({ f: S.frame, cam: getSceneCamera()?.userData.id ?? cams[0].userData.id }); changed(); pushUndo('Kesme ekle'); };
      b.append(add);
    }));
    body.append(section('Yazı kartları', b => {
      if (!S.titles.length) b.append(el('div', 'note', 'Başlık, alt yazı ve jenerik gibi metinler render çıktısının üzerine yumuşak geçişlerle yazılır.'));
      S.titles.forEach((t, i) => {
        const box = el('div', 'titlebox');
        const tx = el('input'); tx.value = t.text || ''; tx.placeholder = 'Başlık'; tx.onkeydown = e => e.stopPropagation(); tx.onchange = () => { t.text = tx.value; pushUndo('Yazı'); };
        const sub = el('input'); sub.value = t.sub || ''; sub.placeholder = 'Alt yazı'; sub.onkeydown = e => e.stopPropagation(); sub.onchange = () => { t.sub = sub.value; pushUndo('Yazı'); };
        box.append(row('Metin', tx), row('Alt metin', sub));
        box.append(row('Kareler', numField(() => t.start, v => (t.start = v), { int: true, label: 'Baş', step: 1, commit: () => pushUndo('Yazı') }), numField(() => t.end, v => (t.end = v), { int: true, label: 'Son', step: 1, commit: () => pushUndo('Yazı') })));
        const del = el('button', null, 'Sil'); del.onclick = () => { S.titles.splice(i, 1); changed(); pushUndo('Yazıyı sil'); };
        box.append(row('', checkbox(() => !!t.card, v => { t.card = v; pushUndo('Yazı'); }, 'Siyah zemin (kart)'), del));
        b.append(box);
      });
      const add = el('button', null, '＋ Yazı ekle');
      add.onclick = () => { S.titles.push({ start: S.frame, end: S.frame + S.fps * 3, text: 'Başlık', sub: '' }); changed(); pushUndo('Yazı ekle'); };
      b.append(add);
    }));
    body.append(section('Video', b => {
      b.append(row('Çıktı kare hızı', selectInput([['0', `Sahneyle aynı (${S.fps})`], ['24', '24 fps (sinema)'], ['30', '30 fps'], ['48', '48 fps'], ['60', '60 fps (akıcı)'], ['120', '120 fps']], () => String(S.render.outFps || 0), v => { S.render.outFps = +v; changed(); pushUndo('Çıktı kare hızı'); })));
      const pr = el('div', 'btnrow');
      for (const [l, w, h] of [['HD 720p', 1280, 720], ['Full HD 1080p', 1920, 1080], ['QHD 1440p', 2560, 1440], ['4K UHD', 3840, 2160]]) {
        const bt = el('button', S.render.w * S.render.scale / 100 === w && S.render.h * S.render.scale / 100 === h ? 'on' : '', l);
        bt.onclick = () => { S.render.w = w; S.render.h = h; S.render.scale = 100; changed(); pushUndo('Çözünürlük'); };
        pr.append(bt);
      }
      b.append(row('Hazır boyut', pr));
      b.append(row('Bit hızı', numField(() => S.render.mbps, v => (S.render.mbps = v), { min: 1, max: 80, step: 0.5, prec: 1, unit: ' Mbit/s', commit: () => pushUndo('Bit hızı') })));
      b.append(el('div', 'note', videoSupported() ? 'Animasyon, tarayıcının WebCodecs kodlayıcısıyla kare kare işlenip WebM (VP9) videosu olarak indirilir.' : 'Bu tarayıcı WebCodecs desteklemiyor; animasyon PNG kare dizisi olarak işlenebilir.'));
    }));
    const btn = el('button', null, '📷 Görüntü İşle (F12)'); btn.style.width = '100%'; btn.onclick = renderImage;
    const btn2 = el('button', null, '🎬 Animasyonu İşle (Ctrl F12)'); btn2.style.width = '100%'; btn2.style.marginTop = '4px'; btn2.onclick = () => renderAnimationUI();
    body.append(btn, btn2);
  } else if (tab === 'world') {
    body.append(el('div', 'ph', '🌐 Dünya'));
    body.append(section('Yüzey', b => {
      b.append(row('Renk', colorInput(() => S.world.color, v => { S.world.color = v; applyShading(); }, 'Dünya rengi')));
      b.append(row('Güç', numField(() => S.world.strength, v => { S.world.strength = v; applyShading(); }, { min: 0, max: 20, step: 0.01, commit: () => pushUndo('Dünya gücü') })));
      b.append(row('', checkbox(() => S.world.useEnv, v => { S.world.useEnv = v; applyShading(); pushUndo('Ortam ışığı'); }, 'Stüdyo ortam yansıması (HDRI)')));
      b.append(row('Sis yoğunluğu', numField(() => S.world.fog, v => { S.world.fog = v; applyShading(); }, { min: 0, max: 1, step: 0.002, prec: 3, commit: () => pushUndo('Sis') })));
      b.append(row('Sis rengi', colorInput(() => S.world.fogColor || S.world.color, v => { S.world.fogColor = v; applyShading(); }, 'Sis rengi')));
      b.append(el('div', 'note', 'Dünya ayarları “Render önizleme” görünümünde ve F12 çıktısında kullanılır.'));
    }));
  } else if (tab === 'object' && o) {
    body.append(el('div', 'ph', `🟧 ${esc(o.name)}`));
    body.append(section('Dönüşüm', b => {
      b.append(vec3Row('Konum', o, 'position', { step: 0.05, prec: 3, unit: ' m' }));
      b.append(vec3Row('Dönüş', o, 'rotation', { step: 1, prec: 1, deg: true, unit: '°' }));
      b.append(vec3Row('Ölçek', o, 'scale', { step: 0.02, prec: 3 }));
      const dims = el('div', 'note');
      if (kind === 'mesh') {
        const box = new THREE.Box3().setFromPoints(evaluated(o).verts), s = box.getSize(new THREE.Vector3()).multiply(o.scale);
        dims.textContent = `Boyutlar: ${s.x.toFixed(3)} × ${s.y.toFixed(3)} × ${s.z.toFixed(3)} m`;
        b.append(dims);
      }
    }));
    body.append(section('Görünürlük', b => {
      b.append(row('Ad', (() => { const i = el('input'); i.value = o.name; i.style.width = '100%'; i.onchange = () => { o.name = i.value.trim() || o.name; changed({ outliner: true }); pushUndo('Yeniden adlandır'); }; i.onkeydown = e => e.stopPropagation(); return i; })()));
      b.append(row('', checkbox(() => o.visible, v => { setVisible(o, v); changed({ outliner: true }); pushUndo('Görünürlük'); }, 'Görünümde göster')));
    }));
    body.append(section('Animasyon', b => {
      const ks = sortedKeys(o);
      b.append(el('div', 'note', ks.length ? `Anahtar kareler: ${ks.join(', ')}` : 'Anahtar kare yok. Zaman çizelgesinde kare seçip I tuşuna basın.'));
      const r = el('div', 'btnrow');
      const add = el('button', null, '◆ Anahtar ekle'); add.onclick = () => insertKey([o]);
      const del = el('button', null, 'Bu kareyi sil'); del.onclick = deleteKey;
      const clr = el('button', null, 'Tümünü temizle'); clr.onclick = () => { o.userData.keys = {}; changed(); pushUndo('Animasyonu temizle'); };
      r.append(add, del, clr); b.append(r);
      const k = o.userData.keys[S.frame];
      if (k) b.append(row('Geçiş (bu kareden)', selectInput(Object.entries(EASES), () => k.ease || 'auto', v => { k.ease = v; setFrame(S.frame); pushUndo('Geçiş türü'); })));
      else b.append(el('div', 'note', 'Geçiş türünü (yumuşak, doğrusal, sabit…) seçmek için bir anahtar kareye gidin.'));
    }));
  } else if (tab === 'modifiers' && o) {
    body.append(el('div', 'ph', `🔧 Düzenleyiciler — ${esc(o.name)}`));
    const addSel = selectInput([['', 'Düzenleyici ekle…'], ...Object.entries(PM.MODIFIERS).map(([k, v]) => [k, v.label])], () => '', v => {
      if (!v) return;
      o.userData.mods.push({ type: v, enabled: true, ...PM.MODIFIERS[v].defaults });
      rebuildMesh(o); changed({ outliner: true }); pushUndo('Düzenleyici ekle');
    });
    body.append(addSel);
    o.userData.mods.forEach((m, i) => {
      const box = el('div', 'mod');
      const h = el('div', 'mod-h');
      const en = el('input'); en.type = 'checkbox'; en.checked = m.enabled !== false; en.title = 'Görünümde etkin';
      en.onchange = () => { m.enabled = en.checked; rebuildMesh(o); pushUndo('Düzenleyici'); };
      h.append(en, el('span', 'nm', esc(PM.MODIFIERS[m.type].label)));
      const mk = (t, title, fn) => { const b = el('button', null, t); b.title = title; b.onclick = fn; h.append(b); };
      const swap = j => { const a = o.userData.mods; [a[i], a[j]] = [a[j], a[i]]; rebuildMesh(o); changed(); pushUndo('Düzenleyici sırası'); };
      if (i > 0) mk('↑', 'Yukarı', () => swap(i - 1));
      if (i < o.userData.mods.length - 1) mk('↓', 'Aşağı', () => swap(i + 1));
      mk('Uygula', 'Mesh’e kalıcı uygula', () => {
        const before = o.userData.mods.slice(0, i + 1), after = o.userData.mods.slice(i + 1);
        o.userData.pm = PM.applyModifiers(o.userData.pm, before); o.userData.mods = after;
        rebuildMesh(o); changed({ outliner: true }); pushUndo('Düzenleyiciyi uygula');
      });
      mk('✕', 'Kaldır', () => { o.userData.mods.splice(i, 1); rebuildMesh(o); changed({ outliner: true }); pushUndo('Düzenleyiciyi kaldır'); });
      const b = el('div', 'mod-b');
      const live = () => rebuildMesh(o), commit = () => pushUndo('Düzenleyici ayarı');
      if (m.type === 'subsurf') b.append(row('Seviye', numField(() => m.levels, v => (m.levels = v), { int: true, min: 0, max: 4, step: 1, live, commit })));
      if (m.type === 'mirror') {
        b.append(row('Eksen', selectInput([['x', 'X'], ['y', 'Y'], ['z', 'Z']], () => m.axis, v => { m.axis = v; live(); commit(); })));
        b.append(row('', checkbox(() => m.merge, v => { m.merge = v; live(); commit(); }, 'Merkezdeki köşeleri birleştir')));
      }
      if (m.type === 'array') {
        b.append(row('Adet', numField(() => m.count, v => (m.count = v), { int: true, min: 1, max: 200, step: 1, live, commit })));
        const r3 = el('div', 'row3');
        ['ox', 'oy', 'oz'].forEach((k, j) => r3.append(numField(() => m[k], v => (m[k] = v), { label: 'XYZ'[j], step: 0.02, live, commit })));
        b.append(row('Göreli öteleme', r3));
      }
      if (m.type === 'solidify') b.append(row('Kalınlık', numField(() => m.thickness, v => (m.thickness = v), { step: 0.005, unit: ' m', live, commit })));
      box.append(h, b);
      body.append(box);
    });
    if (!o.userData.mods.length) body.append(el('div', 'note', 'Düzenleyiciler mesh’i bozmadan değiştirir: Yüzey Bölümleme ile yumuşatın, Ayna ile simetrik modelleyin, Dizi ile tekrarlayın.'));
  } else if (tab === 'data' && o) {
    if (kind === 'mesh') {
      const pm = o.userData.pm;
      body.append(el('div', 'ph', `▲ Mesh — ${esc(o.name)}`));
      body.append(section('Gölgeleme', b => {
        b.append(row('', checkbox(() => o.userData.smooth, v => { o.userData.smooth = v; rebuildMesh(o); pushUndo('Gölgeleme'); }, 'Yumuşak gölgeleme')));
      }));
      body.append(section('İstatistik', b => {
        b.append(el('div', 'note', `Köşe: ${pm.verts.length} • Kenar: ${pm.edges().length} • Yüz: ${pm.faces.length}<br>Düzenleyicilerle: ${o.userData.evalCount.v} köşe, ${o.userData.evalCount.f} yüz` + (S.mode === 'edit' ? `<br>Seçili köşe: ${S.editSel.size}` : '')));
      }));
    } else if (kind === 'light') {
      const L = o.userData.lightData;
      body.append(el('div', 'ph', `💡 Işık — ${esc(o.name)}`));
      body.append(section('Işık', b => {
        const typeRow = el('div', 'group');
        for (const [t, l] of [['point', 'Nokta'], ['sun', 'Güneş'], ['spot', 'Spot'], ['area', 'Alan']]) {
          const bt = el('button', L.type === t ? 'on' : '', l);
          bt.onclick = () => { L.type = t; if (t === 'sun' && L.power > 100) L.power = 3; if (t !== 'sun' && L.power < 50) L.power = 1000; buildLight(o); changed(); pushUndo('Işık türü'); };
          typeRow.append(bt);
        }
        b.append(row('Tür', typeRow));
        b.append(row('Renk', colorInput(() => L.color, v => { L.color = v; o.userData.light.color.set(v); }, 'Işık rengi')));
        const upd = () => { o.userData.light.intensity = lightIntensity(L); if (o.userData.light.userData.area) o.userData.light.userData.area.power = L.power; };
        b.append(row(L.type === 'sun' ? 'Güç' : 'Güç (W)', numField(() => L.power, v => { L.power = v; upd(); }, { min: 0, step: L.type === 'sun' ? 0.05 : 10, prec: L.type === 'sun' ? 2 : 0, commit: () => pushUndo('Işık gücü') })));
        if (L.type === 'spot') {
          b.append(row('Açı', numField(() => L.angle, v => { L.angle = v; }, { min: 1, max: 180, step: 0.5, prec: 1, unit: '°', live: () => { o.userData.light.angle = L.angle * DEG / 2; }, commit: () => { buildLight(o); pushUndo('Spot açısı'); } })));
          b.append(row('Yumuşaklık', numField(() => L.blend, v => { L.blend = v; o.userData.light.penumbra = v; }, { min: 0, max: 1, step: 0.01, commit: () => pushUndo('Spot yumuşaklığı') })));
        }
        if (L.type === 'sun') b.append(row('Açısal çap', numField(() => L.sunAngle ?? 1.5, v => { L.sunAngle = v; o.userData.light.userData.angularRadius = v * DEG / 2; }, { min: 0, max: 30, step: 0.1, prec: 2, unit: '°', commit: () => pushUndo('Güneş açısı') })));
        else b.append(row('Yarıçap', numField(() => L.radius ?? 0.1, v => { L.radius = v; o.userData.light.userData.radius = v; }, { min: 0, max: 10, step: 0.01, prec: 3, unit: ' m', commit: () => pushUndo('Işık yarıçapı') })));
        b.append(row('', checkbox(() => L.shadow, v => { L.shadow = v; applyShading(); pushUndo('Gölge'); }, 'Gölge düşür')));
        b.append(row('Anahtar kare', keyButton(o, 'l', 'Işık rengi ve gücü için bu karede anahtar ekle')));
        b.append(el('div', 'note', 'Işıklar “Render önizleme” (☀) görünümünde ve F12 çıktısında etkindir. Güneş ve spot, nesnenin −Z yönüne bakar; döndürerek yönlendirin.'));
      }));
    } else if (kind === 'camera') {
      const C = o.userData.camData;
      body.append(el('div', 'ph', `🎥 Kamera — ${esc(o.name)}`));
      body.append(section('Lens', b => {
        const cam = o.userData.cam;
        b.append(row('Görüş açısı', numField(() => C.fov, v => { C.fov = v; cam.fov = v; cam.updateProjectionMatrix(); }, { min: 1, max: 170, step: 0.2, prec: 1, unit: '°', commit: () => pushUndo('Görüş açısı') }), keyButton(o, 'c', 'Görüş açısı (zum) için anahtar ekle')));
        b.append(row('Yakın kırpma', numField(() => C.near, v => { C.near = v; cam.near = v; cam.updateProjectionMatrix(); }, { min: 0.001, step: 0.01, commit: () => pushUndo('Kırpma') })));
        b.append(row('Uzak kırpma', numField(() => C.far, v => { C.far = v; cam.far = v; cam.updateProjectionMatrix(); }, { min: 1, step: 1, prec: 1, commit: () => pushUndo('Kırpma') })));
        const r = el('div', 'btnrow');
        const act = el('button', null, 'Etkin kamera yap'); act.onclick = () => { S.sceneCamera = o.userData.id; changed({ outliner: true }); pushUndo('Etkin kamera'); };
        const look = el('button', null, 'Kameradan bak'); look.onclick = () => { S.sceneCamera = o.userData.id; nav.lookThrough = o; nav.update(); syncCameras(); };
        const fromView = el('button', null, 'Görünüme hizala'); fromView.title = 'Kamerayı mevcut görünüme taşı (Ctrl+Alt+Numpad 0)'; fromView.onclick = () => alignCameraToView(o);
        r.append(act, look, fromView); b.append(r);
      }));
      body.append(section('Alan derinliği', b => {
        b.append(row('', checkbox(() => !!C.dof, v => { C.dof = v; pushUndo('Alan derinliği'); }, 'Alan derinliği (bokeh)')));
        const objs = S.objects.filter(x => x !== o);
        b.append(row('Odak nesnesi', selectInput([['', '— (mesafe kullan)'], ...objs.map(x => [x.userData.id, x.name])], () => C.focusObj ?? '', v => { C.focusObj = v === '' ? null : +v; pushUndo('Odak nesnesi'); })));
        b.append(row('Odak mesafesi', numField(() => C.focus ?? 10, v => (C.focus = v), { min: 0.05, max: 1000, step: 0.05, prec: 2, unit: ' m', commit: () => pushUndo('Odak mesafesi') })));
        b.append(row('F-durağı', numField(() => C.fstop ?? 2.8, v => (C.fstop = v), { min: 0.5, max: 64, step: 0.1, prec: 1, label: 'f/', commit: () => pushUndo('F-durağı') })));
        b.append(el('div', 'note', 'Küçük f-durağı = daha bulanık arka plan. Etki, Render › Son işlem açıkken çıktıda görülür.'));
      }));
    }
  } else if (tab === 'material' && o) {
    const M = o.userData.mat;
    body.append(el('div', 'ph', `⬤ Malzeme — ${esc(o.name)}`));
    body.append(section('Yüzey (İlkeli BSDF)', b => {
      const live = () => applyMaterial(o), commit = () => pushUndo('Malzeme');
      b.append(row('Temel renk', colorInput(() => M.color, v => { M.color = v; live(); }, 'Malzeme rengi')));
      b.append(row('Metalik', numField(() => M.metal, v => (M.metal = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Pürüzlülük', numField(() => M.rough, v => (M.rough = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Işıma rengi', colorInput(() => M.emissive, v => { M.emissive = v; live(); }, 'Işıma rengi')));
      b.append(row('Işıma gücü', numField(() => M.emissiveStrength, v => (M.emissiveStrength = v), { min: 0, max: 100, step: 0.05, live, commit })));
      b.append(row('Opaklık', numField(() => M.opacity, v => (M.opacity = v), { min: 0, max: 1, step: 0.01, live: () => { live(); applyShading(); }, commit })));
      b.append(row('', checkbox(() => M.blend === 'add', v => { M.blend = v ? 'add' : undefined; applyMaterial(o); pushUndo('Karışım'); }, 'Toplamalı karışım (ışık huzmesi, parıltı)')));
      b.append(row('Anahtar kare', keyButton(o, 'm', 'Renk, ışıma ve opaklık için bu karede anahtar ekle')));
      b.append(row('', checkbox(() => o.userData.castShadow !== false, v => { o.userData.castShadow = v; applyMaterial(o); pushUndo('Gölge düşürme'); }, 'Gölge düşürür')));
    }));
    body.append(section('Gelişmiş katmanlar', b => {
      const live = () => applyMaterial(o), commit = () => pushUndo('Malzeme');
      b.append(row('Şeffaf kaplama', numField(() => M.clearcoat || 0, v => (M.clearcoat = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Kaplama pürüz.', numField(() => M.clearcoatRough ?? 0.05, v => (M.clearcoatRough = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Parlak tüy (sheen)', numField(() => M.sheen || 0, v => (M.sheen = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Tüy rengi', colorInput(() => M.sheenColor || '#ffffff', v => { M.sheenColor = v; live(); }, 'Tüy rengi')));
      b.append(row('Tüy pürüz.', numField(() => M.sheenRough ?? 0.5, v => (M.sheenRough = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Geçirgenlik', numField(() => M.transmission || 0, v => (M.transmission = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Kırılma (IOR)', numField(() => M.ior ?? 1.45, v => (M.ior = v), { min: 1, max: 3, step: 0.01, live, commit })));
      b.append(row('Yüzey altı', numField(() => M.subsurface || 0, v => (M.subsurface = v), { min: 0, max: 1, step: 0.01, live, commit })));
      b.append(row('Yüzey altı rengi', colorInput(() => M.subsurfaceColor || '#ff6a4a', v => { M.subsurfaceColor = v; live(); }, 'Yüzey altı rengi')));
      b.append(el('div', 'note', 'Şeffaf kaplama: araba boyası, ıslak yüzey, göz korneası. Sheen: kadife, kumaş, tüylü cilt. Geçirgenlik + IOR: cam (1.5), su (1.33), göz (1.38). Yüzey altı: cilt, mum, yaprak.'));
    }));
    body.append(section('Hazır malzemeler', b => {
      const presets = [
        ['Kil', { color: '#c9b8a6', metal: 0, rough: 0.9 }], ['Plastik kırmızı', { color: '#d0302b', metal: 0, rough: 0.35 }],
        ['Altın', { color: '#ffc85a', metal: 1, rough: 0.25 }], ['Krom', { color: '#eeeeee', metal: 1, rough: 0.05 }],
        ['Cam', { color: '#f2fbff', metal: 0, rough: 0.02, transmission: 1, ior: 1.5 }], ['Neon', { color: '#111111', emissive: '#3ff0ff', emissiveStrength: 4 }],
        ['Cilt', { color: '#e0a383', rough: 0.45, sheen: 0.3, sheenColor: '#ffd8c8', subsurface: 0.5, subsurfaceColor: '#ff5a3c', clearcoat: 0.08, clearcoatRough: 0.35 }],
        ['Kadife', { color: '#5a1430', rough: 0.8, sheen: 1, sheenColor: '#ff7fae', sheenRough: 0.35 }],
        ['Araba boyası', { color: '#0b3a8a', metal: 0.6, rough: 0.35, clearcoat: 1, clearcoatRough: 0.03 }],
        ['Su', { color: '#e8fbff', rough: 0.01, transmission: 1, ior: 1.33 }],
      ];
      const r = el('div', 'btnrow');
      for (const [n, p] of presets) {
        const bt = el('button', null, esc(n));
        bt.onclick = () => { Object.assign(M, { ...MAT_DEFAULT, ...p }); applyMaterial(o); applyShading(); changed(); pushUndo('Hazır malzeme'); };
        r.append(bt);
      }
      b.append(r);
      b.append(el('div', 'note', 'Malzemeyi görmek için ◐ (malzeme önizleme) ya da ☀ (render) görünümüne geçin.'));
    }));
  }
  body.scrollTop = scroll;
}

function alignCameraToView(o) {
  const c = nav.camera;
  if (nav.lookThrough === o) return;
  o.position.copy(c.position); o.quaternion.copy(c.quaternion);
  o.userData.camData.fov = nav.persp.fov; o.userData.cam.fov = nav.persp.fov; o.userData.cam.updateProjectionMatrix();
  changed(); pushUndo('Kamerayı görünüme hizala');
}

/* ======================= Son işlem paneli ======================= */
function renderLastOp() {
  const box = $('#lastop');
  if (!lastOp) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '';
  const h = el('div', 'lo-head', '▾ ' + esc(lastOp.title));
  h.onclick = () => { box.classList.toggle('collapsed'); h.textContent = (box.classList.contains('collapsed') ? '▸ ' : '▾ ') + lastOp.title; };
  const b = el('div', 'lo-body');
  if (lastOp.kind === 'add') {
    for (const [k, v] of Object.entries(lastOp.params)) {
      const isInt = Number.isInteger(PM.PRIMITIVES[lastOp.type].params[k]) && !['size', 'radius', 'depth', 'major'].includes(k);
      b.append(row(PM.PARAM_LABELS[k] || k, numField(() => lastOp.params[k], nv => (lastOp.params[k] = nv), {
        int: isInt, min: isInt ? 1 : 0.001, step: isInt ? 1 : 0.02, live: rerunLastOp, commit: () => replaceUndoTop(),
      })));
    }
  } else if (lastOp.kind === 'loopcut') {
    b.append(row('Kesim sayısı', numField(() => lastOp.params.cuts, v => (lastOp.params.cuts = v), { int: true, min: 1, max: 64, step: 1, live: rerunLastOp, commit: () => replaceUndoTop() })));
    b.append(row('Kaydırma', numField(() => lastOp.params.slide, v => (lastOp.params.slide = v), { min: -0.95, max: 0.95, step: 0.01, live: rerunLastOp, commit: () => replaceUndoTop() })));
  } else if (lastOp.kind === 'bevel') {
    b.append(row('Genişlik', numField(() => lastOp.params.width, v => (lastOp.params.width = v), { min: 0, step: 0.005, live: rerunLastOp, commit: () => replaceUndoTop() })));
    b.append(row('Segment', numField(() => lastOp.params.segments, v => (lastOp.params.segments = v), { int: true, min: 1, max: 32, step: 1, live: rerunLastOp, commit: () => replaceUndoTop() })));
  } else if (lastOp.kind === 'inset') {
    b.append(row('Miktar', numField(() => lastOp.params.amount, v => (lastOp.params.amount = v), { min: 0, max: 1, step: 0.005, live: rerunLastOp, commit: () => replaceUndoTop() })));
  }
  box.append(h, b);
}
function rerunLastOp() {
  const o = S.objects.find(x => x.userData.id === lastOp.id);
  if (!o) { lastOp = null; renderLastOp(); return; }
  if (lastOp.kind === 'add') { o.userData.pm = PM.makePrimitive(lastOp.type, lastOp.params); rebuildMesh(o); changed(); }
  else if (lastOp.kind === 'inset') runInset();
  else if (lastOp.kind === 'loopcut') runLoopCut();
  else if (lastOp.kind === 'bevel') runBevel();
}

/* ======================= Zaman çizelgesi ======================= */
const tlCanvas = $('#tl-canvas'), tlCtx = tlCanvas.getContext('2d');
let tlFields = {};
function setupTimelineFields() {
  const mk = (id, get, set, label) => { const f = numField(get, set, { int: true, step: 1, label, live: () => changed(), commit: () => pushUndo(label) }); $(id).append(f); return f; };
  tlFields.frame = mk('#tl-frame', () => S.frame, v => setFrame(v), 'Kare');
  tlFields.start = mk('#tl-startf', () => S.start, v => (S.start = Math.min(v, S.end - 1)), 'Baş');
  tlFields.end = mk('#tl-endf', () => S.end, v => (S.end = Math.max(v, S.start + 1)), 'Son');
}
function drawTimeline() {
  const dpr = window.devicePixelRatio || 1, w = tlCanvas.clientWidth, h = tlCanvas.clientHeight;
  if (tlCanvas.width !== w * dpr || tlCanvas.height !== h * dpr) { tlCanvas.width = w * dpr; tlCanvas.height = h * dpr; }
  const c = tlCtx; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#282828'; c.fillRect(0, 0, w, h);
  const pad = 14, a = S.start, b = S.end, X = f => pad + ((f - a) / Math.max(1, b - a)) * (w - 2 * pad);
  c.fillStyle = '#2f2f2f'; c.fillRect(X(a), 0, X(b) - X(a), h);
  const span = b - a, stepOpts = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const step = stepOpts.find(s => (span / s) * 40 < w) || 1000;
  c.font = '10px system-ui,sans-serif'; c.textAlign = 'center';
  for (let f = Math.ceil(a / step) * step; f <= b; f += step) {
    c.strokeStyle = '#3a3a3a'; c.beginPath(); c.moveTo(X(f) + 0.5, 16); c.lineTo(X(f) + 0.5, h); c.stroke();
    c.fillStyle = '#9a9a9a'; c.fillText(f, X(f), 11);
  }
  // Anahtar kareler
  const objs = S.selected.size ? [...S.selected] : [];
  const keys = new Set(); objs.forEach(o => sortedKeys(o).forEach(k => keys.add(k)));
  const ky = h / 2 + 8;
  for (const k of keys) {
    const x = X(k);
    c.fillStyle = k === S.frame ? '#ffcc33' : '#d8d8d8'; c.strokeStyle = '#000';
    c.beginPath(); c.moveTo(x, ky - 6); c.lineTo(x + 6, ky); c.lineTo(x, ky + 6); c.lineTo(x - 6, ky); c.closePath(); c.fill(); c.stroke();
  }
  // Kamera kesmeleri
  for (const m of S.markers) {
    if (m.f < a || m.f > b) continue;
    const x = X(m.f), cam = S.objects.find(o => o.userData.id === m.cam);
    c.fillStyle = '#9fd0ff'; c.beginPath(); c.moveTo(x - 4, h); c.lineTo(x + 4, h); c.lineTo(x, h - 7); c.closePath(); c.fill();
    c.textAlign = 'left'; c.fillStyle = '#7fa8cc'; c.fillText('🎥 ' + (cam ? cam.name : '?'), x + 5, h - 3); c.textAlign = 'center';
  }
  // Yazı kartları
  c.fillStyle = 'rgba(255,255,255,.08)';
  for (const t of S.titles) { const x0 = X(Math.max(a, t.start)), x1 = X(Math.min(b, t.end)); if (x1 > x0) c.fillRect(x0, h - 16, x1 - x0, 5); }
  // Geçerli kare
  const fx = X(S.frame);
  c.strokeStyle = '#4772b3'; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, 0); c.lineTo(fx, h); c.stroke(); c.lineWidth = 1;
  c.fillStyle = '#4772b3'; const tw = c.measureText(S.frame).width + 10;
  c.beginPath(); c.roundRect(fx - tw / 2, 1, tw, 14, 4); c.fill();
  c.fillStyle = '#fff'; c.fillText(S.frame, fx, 11.5);
  tlFields.frame?.refresh(); tlFields.start?.refresh(); tlFields.end?.refresh();
}
{
  let drag = false;
  const toFrame = e => {
    const r = tlCanvas.getBoundingClientRect(), pad = 14;
    return Math.round(S.start + ((e.clientX - r.left - pad) / (r.width - 2 * pad)) * (S.end - S.start));
  };
  tlCanvas.addEventListener('pointerdown', e => { drag = true; tlCanvas.setPointerCapture(e.pointerId); setFrame(toFrame(e)); });
  tlCanvas.addEventListener('pointermove', e => { if (drag) setFrame(toFrame(e)); });
  tlCanvas.addEventListener('pointerup', () => { if (drag) { drag = false; pushUndo('Kare değiştir'); } });
  $('#tl-play').onclick = togglePlay;
  $('#tl-start').onclick = () => setFrame(S.start);
  $('#tl-end').onclick = () => setFrame(S.end);
  $('#tl-prevkey').onclick = () => jumpKey(-1);
  $('#tl-nextkey').onclick = () => jumpKey(1);
  $('#tl-key').onclick = () => insertKey();
}

/* ======================= Görünüm işlemleri ======================= */
function frameObjects(objs) {
  const box = new THREE.Box3();
  for (const o of objs) {
    if (o.userData.kind === 'mesh') { o.updateMatrixWorld(); box.expandByObject(o); }
    else box.expandByPoint(o.getWorldPosition(new THREE.Vector3()));
  }
  if (box.isEmpty()) return;
  nav.frameSphere(box.getBoundingSphere(new THREE.Sphere()));
}
function frameAll() { frameObjects(S.objects.filter(o => o.visible)); }
function frameSelected() {
  if (S.mode === 'edit' && S.editSel.size) {
    const o = S.active, pts = [...S.editSel].map(i => o.userData.pm.verts[i].clone().applyMatrix4(o.matrixWorld));
    const sp = new THREE.Sphere().setFromPoints(pts); sp.radius = Math.max(sp.radius, 0.5); nav.frameSphere(sp); return;
  }
  frameObjects([...S.selected]);
}
function toggleOrtho() { nav.exitCameraView(); nav.ortho = !nav.ortho; nav._autoOrtho = false; nav.update(); syncCameras(); }
function toggleCameraView() {
  if (nav.lookThrough) { nav.exitCameraView(); syncCameras(); return; }
  const c = getSceneCamera();
  if (!c) return toast('Sahnede kamera yok');
  nav.lookThrough = c; nav.update(); syncCameras();
}
function syncCameras() {
  const cam = nav.camera;
  tc.camera = cam;
  $('#nav-ortho').classList.toggle('on', nav.ortho && !nav.lookThrough);
  $('#nav-cam').classList.toggle('on', !!nav.lookThrough);
}

/* ======================= Görünüm girişi (fare/dokunma) ======================= */
let lastMouse = { x: innerWidth / 2, y: innerHeight / 2 };
let navDrag = null, leftDown = null;
const touches = new Map();

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  closePopup();
  canvas.focus?.();
  lastMouse = { x: e.clientX, y: e.clientY };
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { leftDown = null; $('#boxsel').hidden = true; navDrag = { kind: 'touch' }; return; }
  }
  if (T) {
    if (e.button === 0) confirmTransform();
    else if (e.button === 2) cancelTransform();
    e.preventDefault(); return;
  }
  if (MO) { if (e.button === 0) moEnd(true); else if (e.button === 2) moEnd(false); e.preventDefault(); return; }
  if (e.button === 1 || (e.button === 0 && e.altKey)) {
    e.preventDefault();
    navDrag = { kind: e.shiftKey ? 'pan' : e.ctrlKey ? 'zoom' : 'orbit', x: e.clientX, y: e.clientY };
    // düzenleme modunda sürüklemeden bırakılan Alt+tık döngü seçimidir (Shift ile ekle)
    if (e.button === 0 && S.mode === 'edit') navDrag.alt = { x: e.clientX, y: e.clientY, shift: e.shiftKey, moved: false };
    canvas.setPointerCapture(e.pointerId); return;
  }
  if (e.button === 2) {
    if (e.shiftKey) placeCursor(e.clientX, e.clientY);
    else contextMenu(e.clientX, e.clientY);
    return;
  }
  if (e.button === 0) {
    if (tc.axis !== null && tcHelper.visible) return; // gizmo tutamacı
    if (S.tool === 'cursor') { placeCursor(e.clientX, e.clientY); return; }
    leftDown = { x: e.clientX, y: e.clientY, shift: e.shiftKey, ctrl: e.ctrlKey, box: false };
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', e => {
  lastMouse = { x: e.clientX, y: e.clientY };
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    const prev = [...touches.values()].map(p => ({ ...p }));
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && navDrag?.kind === 'touch') {
      const now = [...touches.values()];
      const d0 = Math.hypot(prev[0].x - prev[1].x, prev[0].y - prev[1].y), d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
      const mx = (now[0].x + now[1].x) / 2 - (prev[0].x + prev[1].x) / 2, my = (now[0].y + now[1].y) / 2 - (prev[0].y + prev[1].y) / 2;
      if (d0 > 0) nav.zoom(d0 / d1);
      nav.pan(mx, my, canvas.clientHeight);
      syncCameras(); return;
    }
  }
  if (T) { T.mouse = { x: e.clientX, y: e.clientY }; T.ctrl = e.ctrlKey; T.shift = e.shiftKey; updateTransform(); return; }
  if (MO) { MO.move?.(lastMouse); return; }
  if (navDrag?.alt && !navDrag.alt.moved) {
    if (Math.hypot(e.clientX - navDrag.alt.x, e.clientY - navDrag.alt.y) < 4) return;
    navDrag.alt.moved = true;
  }
  if (navDrag && navDrag.kind !== 'touch') {
    const dx = e.clientX - navDrag.x, dy = e.clientY - navDrag.y;
    navDrag.x = e.clientX; navDrag.y = e.clientY;
    if (navDrag.kind === 'orbit') nav.orbit(dx, dy);
    else if (navDrag.kind === 'pan') nav.pan(dx, dy, canvas.clientHeight);
    else nav.zoom(Math.pow(1.01, dy));
    syncCameras(); return;
  }
  if (leftDown) {
    if (!leftDown.box && Math.hypot(e.clientX - leftDown.x, e.clientY - leftDown.y) > 5) leftDown.box = true;
    if (leftDown.box) {
      const r = vpBody.getBoundingClientRect(), b = $('#boxsel');
      b.hidden = false;
      Object.assign(b.style, { left: Math.min(e.clientX, leftDown.x) - r.left + 'px', top: Math.min(e.clientY, leftDown.y) - r.top + 'px', width: Math.abs(e.clientX - leftDown.x) + 'px', height: Math.abs(e.clientY - leftDown.y) + 'px' });
    }
  }
});
canvas.addEventListener('pointerup', e => {
  touches.delete(e.pointerId);
  if (navDrag) {
    const a = navDrag.alt;
    if (navDrag.kind !== 'touch' || touches.size === 0) navDrag = null;
    if (a && !a.moved) editLoopSelect(e.clientX, e.clientY, a.shift);
    return;
  }
  if (!leftDown) return;
  const d = leftDown; leftDown = null;
  if (d.box) {
    $('#boxsel').hidden = true;
    boxSelect({ x0: Math.min(d.x, e.clientX), x1: Math.max(d.x, e.clientX), y0: Math.min(d.y, e.clientY), y1: Math.max(d.y, e.clientY) }, d.ctrl ? 'sub' : d.shift ? 'add' : 'set');
    return;
  }
  if (S.mode === 'edit') { editClick(e.clientX, e.clientY, d.shift); return; }
  const hit = pickObject(e.clientX, e.clientY);
  if (hit) {
    const o = hit.obj;
    if (d.shift) {
      if (S.selected.has(o) && S.active === o) { S.selected.delete(o); }
      else { S.selected.add(o); S.active = o; }
    } else selectOnly(o);
  } else if (!d.shift) { S.selected.clear(); }
  changed({ outliner: true }); pushUndo('Seç');
});
canvas.addEventListener('pointercancel', e => { touches.delete(e.pointerId); navDrag = null; leftDown = null; $('#boxsel').hidden = true; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (T) { if (T.orig.prop) { S.prop.radius = THREE.MathUtils.clamp(S.prop.radius * (e.deltaY > 0 ? 1 / 1.15 : 1.15), 1e-3, 1e4); updateTransform(); } return; }
  if (MO) { MO.wheel?.(e.deltaY); return; }
  if (e.ctrlKey && !e.deltaMode && Math.abs(e.deltaY) < 50) nav.zoom(Math.pow(1.01, e.deltaY)); // dokunmatik yüzey kıstırma
  else if (e.shiftKey) nav.pan(-e.deltaY * 0.5, 0, canvas.clientHeight);
  else if (e.ctrlKey) nav.pan(0, -e.deltaY * 0.5, canvas.clientHeight);
  else nav.zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1);
  syncCameras();
}, { passive: false });

function placeCursor(x, y) {
  const hit = pickObject(x, y);
  if (hit) S.cursor.copy(hit.point);
  else {
    const ray = rayAt(x, y), p = new THREE.Vector3();
    const plane = Math.abs(ray.direction.z) > 0.05 ? new THREE.Plane(new THREE.Vector3(0, 0, 1), 0) : new THREE.Plane().setFromNormalAndCoplanarPoint(nav.camera.getWorldDirection(new THREE.Vector3()), S.cursor);
    if (ray.intersectPlane(plane, p)) S.cursor.copy(p);
  }
  changed();
}

// Gezinme düğmeleri (sürükle)
function dragButton(btn, fn) {
  let last = null;
  btn.addEventListener('pointerdown', e => { e.stopPropagation(); btn.setPointerCapture(e.pointerId); last = { x: e.clientX, y: e.clientY }; });
  btn.addEventListener('pointermove', e => { if (!last) return; fn(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; syncCameras(); });
  btn.addEventListener('pointerup', () => { last = null; });
}
dragButton($('#nav-zoom'), (dx, dy) => nav.zoom(Math.pow(1.01, dy)));
dragButton($('#nav-pan'), (dx, dy) => nav.pan(dx, dy, canvas.clientHeight));
$('#nav-cam').onclick = toggleCameraView;
$('#nav-ortho').onclick = toggleOrtho;
const gizmo = new NavGizmo($('#navgizmo'), nav, syncCameras);
// Yürüme kipi (birinci şahıs gezinme): Shift+` ya da Görünüm › Yürüme Kipi
const walk = new WalkNav({ nav, scene, S, canvas, host: vpBody, toast, onChange: () => { syncCameras(); updateGizmo(); },
  getMeshes: () => S.objects.filter(o => o.userData.kind === 'mesh') });
function walkMode(point) {
  if (walk.active) { walk.stop(); updateGizmo(); return; }
  if (S.mode === 'edit') setMode('object');
  if (S.shading === 'solid' || S.shading === 'wire') setShading('rendered');
  walk.start(point);
  updateGizmo();
}

/* ======================= Klavye ======================= */
window.addEventListener('keydown', e => {
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
  if (!$('#modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
  if (popup && e.key === 'Escape') { closePopup(); return; }
  if (T) { if (transformKey(e)) e.preventDefault(); return; }
  if (MO) {
    if (e.key === 'Escape') moEnd(false);
    else if (e.key === 'Enter') moEnd(true);
    else if (e.key === '+' || e.code === 'NumpadAdd' || e.key === 'PageUp') MO.wheel?.(-1);
    else if (e.key === '-' || e.code === 'NumpadSubtract' || e.key === 'PageDown') MO.wheel?.(1);
    e.preventDefault(); return;
  }
  const k = e.key.toLowerCase(), code = e.code, ctrl = e.ctrlKey || e.metaKey, alt = e.altKey, shift = e.shiftKey;
  const edit = S.mode === 'edit';
  const handled = () => { e.preventDefault(); e.stopPropagation(); };

  if (shift && (code === 'Backquote' || code === 'IntlBackslash')) { walkMode(); return handled(); }
  // Sayısal tuş takımı görünümleri
  if (code.startsWith('Numpad')) {
    const n = code.slice(6);
    if (n === '1') nav.setView(ctrl ? 'back' : 'front');
    else if (n === '3') nav.setView(ctrl ? 'left' : 'right');
    else if (n === '7') nav.setView(ctrl ? 'bottom' : 'top');
    else if (n === '5') toggleOrtho();
    else if (n === '0') { if (ctrl && alt && S.active?.userData.kind === 'camera') alignCameraToView(S.active); else toggleCameraView(); }
    else if (n === 'Decimal') frameSelected();
    else if (n === '4') nav.orbit(-15 / 0.008 * DEG, 0);
    else if (n === '6') nav.orbit(15 / 0.008 * DEG, 0);
    else if (n === '8') nav.orbit(0, -15 / 0.008 * DEG);
    else if (n === '2') nav.orbit(0, 15 / 0.008 * DEG);
    else if (n === 'Add') nav.zoom(1 / 1.2);
    else if (n === 'Subtract') nav.zoom(1.2);
    else return;
    syncCameras(); return handled();
  }
  if (ctrl) {
    if (k === 'z' && shift) { doRedo(); return handled(); }
    if (k === 'z') { doUndo(); return handled(); }
    if (k === 'y') { doRedo(); return handled(); }
    if (k === 's') { saveProject(); return handled(); }
    if (k === 'o') { openFile('.json'); return handled(); }
    if (k === 'n') { newScene(); return handled(); }
    if (k === 'j') { joinSelected(); return handled(); }
    if (k === 'p' && !edit) { parentSelected(); return handled(); }
    if (k === 'f12') { renderAnimationUI(); return handled(); }
    if (k === 'a' && !edit) { applyTransforms(); return handled(); }
    if (k === 'i') { invertSelection(); return handled(); }
    if (k === 'l' && edit) { editSelectLinked(); return handled(); }
    if (k === 'r' && edit) { editLoopCut(); return handled(); }
    if (k === 'b' && edit) { editBevel(); return handled(); }
    return;
  }
  switch (k) {
    case 'tab': setMode(edit ? 'object' : 'edit'); return handled();
    case 'f1': showHelp(); return handled();
    case 'f12': renderImage(); return handled();
    case 'home': frameAll(); syncCameras(); return handled();
    case ' ': togglePlay(); return handled();
    case 'escape': return;
    case 'n': document.body.classList.toggle('show-side'); return handled();
  }
  if (k === 'a' && shift) { const r = canvas.getBoundingClientRect(); const m = lastMouse.x > r.left && lastMouse.y > r.top ? lastMouse : { x: r.left + 40, y: r.top + 40 }; showPopup(m.x, m.y, 'Ekle', menuItems('add')); return handled(); }
  if (k === 'a') { selectAll(!alt); return handled(); }
  if (k === 'z' && alt) { S.xray = !S.xray; applyShading(); return handled(); }
  if (k === 'z' && !shift) { showPopup(lastMouse.x, lastMouse.y, 'Görünüm Gölgeleme', [['wire', 'Tel kafes', '◯'], ['solid', 'Katı', '●'], ['material', 'Malzeme önizleme', '◐'], ['rendered', 'Render önizleme', '☀'], ['path', 'Işın izleme', '✦']].map(([v, l, i]) => ({ label: l, icon: i, action: () => setShading(v) }))); return handled(); }
  if (k === 'c' && shift) { S.cursor.set(0, 0, 0); frameAll(); syncCameras(); changed(); return handled(); }
  if (k === 'd' && shift) { duplicateSelected(); return handled(); }
  if (k === 'h') { if (alt) unhideAll(); else hideSelected(shift); return handled(); }
  if (k === 'p' && alt && !edit) { clearParentSelected(); return handled(); }
  if (k === 'x' || k === 'delete') {
    if (edit && k === 'x') showPopup(lastMouse.x, lastMouse.y, 'Sil', [{ label: 'Köşeler', action: () => editDelete('verts') }, { label: 'Yüzler', action: () => editDelete('faces') }]);
    else deleteSelected();
    return handled();
  }
  if (k === 'g' || k === 'r' || k === 's') {
    if (alt && !edit) { clearTransform(k); return handled(); }
    if (!edit && !S.selected.size) return;
    beginTransform({ g: 'grab', r: 'rotate', s: 'scale' }[k]); return handled();
  }
  if (k === 'i') { if (edit) editInset(); else if (alt) deleteKey(); else insertKey(); return handled(); }
  if (k === 'w') { setTool('select'); return handled(); }
  if (k === 'o' && !alt) { toggleProp(); return handled(); }
  if (edit) {
    if (k === '1' || k === '2' || k === '3') { setSelectMode({ 1: 'vert', 2: 'edge', 3: 'face' }[k]); return handled(); }
    if (k === 'e') { editExtrude(); return handled(); }
    if (k === 'f') { editFill(); return handled(); }
    if (k === 'm') { editMerge(); return handled(); }
    if (k === 'l') { editSelectLinked(); return handled(); }
  }
  if (k === 'arrowright' && shift) { setFrame(S.end); return handled(); }
  if (k === 'arrowleft' && shift) { setFrame(S.start); return handled(); }
  if (k === 'arrowright') { setFrame(S.frame + 1); return handled(); }
  if (k === 'arrowleft') { setFrame(S.frame - 1); return handled(); }
  if (k === 'arrowup') { jumpKey(1); return handled(); }
  if (k === 'arrowdown') { jumpKey(-1); return handled(); }
});
window.addEventListener('keyup', e => { if (T && (e.key === 'Control' || e.key === 'Shift')) { T.ctrl = e.ctrlKey; T.shift = e.shiftKey; updateTransform(); } });

/* ======================= Araçlar, gölgeleme düğmeleri ======================= */
function setTool(t) {
  S.tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  updateGizmo(); updateHints();
}
function setShading(m) { S.shading = m; applyShading(); }
document.querySelectorAll('[data-tool]').forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
document.querySelectorAll('[data-op]').forEach(b => (b.onclick = () => ({ extrude: editExtrude, inset: () => editInset(), subdivide: editSubdivide })[b.dataset.op]()));
document.querySelectorAll('[data-shade]').forEach(b => (b.onclick = () => setShading(b.dataset.shade)));
document.querySelectorAll('[data-sel]').forEach(b => (b.onclick = () => setSelectMode(b.dataset.sel)));
$('#mode-select').onchange = e => setMode(e.target.value);
$('#xray').onclick = () => { S.xray = !S.xray; applyShading(); };
function toggleProp() { S.prop.on = !S.prop.on; $('#prop-edit').classList.toggle('on', S.prop.on); toast('Oransal düzenleme ' + (S.prop.on ? 'açık: G/R/S sırasında tekerlekle etki yarıçapı' : 'kapalı')); }
$('#prop-edit').onclick = toggleProp;

/* ======================= Modal, ipuçları, bildirim ======================= */
function openModal(title, body) { $('#modal-title').textContent = title; const b = $('#modal-body'); b.innerHTML = ''; b.append(body); $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal-close').onclick = closeModal;
$('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });
let toastTimer = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2200); }

function updateHints() {
  const H = (pairs) => pairs.map(([k, v]) => `<b>${k}</b>${v}`).join('');
  $('#hints').innerHTML = S.mode === 'edit'
    ? H([['Tık', 'Seç'], ['Sürükle', 'Kutu seç'], ['G/R/S', 'Dönüştür'], ['E', 'Ekstrüde'], ['I', 'İçe kaydır'], ['1/2/3', 'Köşe/Kenar/Yüz'], ['Tab', 'Nesne modu']])
    : H([['Tık', 'Seç'], ['Orta tuş', 'Döndür'], ['Shift+Orta', 'Kaydır'], ['Shift+A', 'Ekle'], ['G/R/S', 'Dönüştür'], ['Tab', 'Düzenle'], ['F1', 'Kısayollar']]);
}

function showHelp() {
  const groups = [
    ['Görünüm', [['Orta tuş sürükle / Alt+Sol', 'Yörünge'], ['Shift+Orta tuş', 'Kaydır'], ['Tekerlek / Ctrl+Orta', 'Yakınlaştır'], ['Numpad 1 / 3 / 7', 'Ön / Sağ / Üst (Ctrl: ters)'], ['Numpad 5', 'Perspektif ↔ Ortografik'], ['Numpad 0', 'Kamera görünümü'], ['Numpad .', 'Seçiliyi çerçevele'], ['Home', 'Tümünü çerçevele'], ['Z', 'Gölgeleme menüsü'], ['Alt+Z', 'X-ışını'], ['Shift+Sağ tık', '3B imleci yerleştir'], ['Shift+C', 'İmleci sıfırla, tümünü gör'], ['Shift+`', 'Yürüme kipi (WASD, fare, F uç, 1–9 noktalar, Esc)']]],
    ['Nesne Modu', [['Sol tık / Shift+tık', 'Seç / seçime ekle'], ['Sol sürükle', 'Kutu seçimi (Ctrl: çıkar)'], ['A / Alt+A', 'Tümünü seç / kaldır'], ['Shift+A', 'Ekle menüsü'], ['G / R / S', 'Taşı / Döndür / Ölçekle'], ['…sonra X / Y / Z', 'Eksene kısıtla'], ['…sonra sayı', 'Tam değer gir'], ['Alt+G / R / S', 'Sıfırla'], ['Shift+D', 'Çoğalt'], ['X / Delete', 'Sil'], ['H / Shift+H / Alt+H', 'Gizle / diğerlerini gizle / göster'], ['Ctrl+J', 'Birleştir'], ['Ctrl+A', 'Dönüşümleri uygula'], ['Sağ tık', 'Bağlam menüsü']]],
    ['Düzenleme Modu', [['Tab', 'Mod değiştir'], ['1 / 2 / 3', 'Köşe / Kenar / Yüz seçimi'], ['E', 'Ekstrüde'], ['I', 'İçe kaydır'], ['F', 'Yüz oluştur'], ['M', 'Merkezde birleştir'], ['L / Ctrl+L', 'Bağlıları seç'], ['Ctrl+R', 'Halka kesim (tekerlek: kesim sayısı)'], ['Ctrl+B', 'Pah (fare: genişlik, tekerlek: segment)'], ['Alt+tık', 'Kenar döngüsü / yüz halkası seç'], ['O', 'Oransal düzenleme (G/R/S\'de tekerlek: yarıçap)'], ['Ctrl+I', 'Seçimi ters çevir'], ['X', 'Sil menüsü']]],
    ['Animasyon ve Dosya', [['I / Alt+I', 'Anahtar kare ekle / sil'], ['Boşluk', 'Oynat / durdur'], ['← / →', 'Önceki / sonraki kare'], ['↑ / ↓', 'Sonraki / önceki anahtar'], ['Ctrl+Z / Ctrl+Shift+Z', 'Geri al / yinele'], ['Ctrl+S / Ctrl+O', 'Projeyi indir / aç'], ['F12 / Ctrl+F12', 'Görüntü / animasyon işle'], ['Ctrl+P / Alt+P', 'Ebeveyn ata / temizle']]],
  ];
  const d = el('div', 'help-cols');
  for (const [g, rows] of groups) {
    const s = el('section'); s.append(el('h4', null, esc(g)));
    const t = el('table', 'keys');
    for (const [a, b] of rows) t.append(el('tr', null, `<td>${esc(a)}</td><td>${esc(b)}</td>`));
    s.append(t); d.append(s);
  }
  d.append(el('div', 'note', 'Numpad’i olmayan klavyelerde sağ üstteki eksen gizmosuna tıklayın ya da sürükleyin. Dokunmatik ekranda iki parmakla yakınlaştırıp kaydırabilirsiniz.'));
  openModal('Klavye Kısayolları', d);
}

/* ======================= Döngü ======================= */
function resize() {
  if (RENDERING) return;
  const w = vpBody.clientWidth, h = vpBody.clientHeight;
  renderer.setSize(w, h, false);
  outlineRes.set(w, h);
  nav.resize(w, h);
  syncCameras();
}
new ResizeObserver(resize).observe(vpBody);

function updateInfo() {
  const o = S.active;
  $('#vp-info').innerHTML = `${esc(nav.label())}<br><span class="dim">(${S.frame}) Sahne Koleksiyonu | ${o ? esc(o.name) : '—'}</span>`;
  if (MO) $('#vp-info').insertAdjacentHTML('beforeend', `<br><span class="op-hint">${esc(MO.info?.() || '')}</span>`);
  let v = 0, f = 0;
  for (const x of S.objects) if (x.visible && x.userData.kind === 'mesh') { v += x.userData.evalCount.v; f += x.userData.evalCount.f; }
  const sel = S.mode === 'edit' ? `Köşe ${S.editSel.size}/${S.active.userData.pm.verts.length}` : `Nesne ${S.selected.size}/${S.objects.length}`;
  $('#stats').textContent = `${sel}  •  Köşe ${v.toLocaleString('tr-TR')}  •  Yüz ${f.toLocaleString('tr-TR')}  •  Biçim 1.0`;
}

let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = now - lastT; lastT = now;
  if (RENDERING || glLost) return;
  if (S.playing) {
    const step = 1000 / S.fps;
    if (now - playClock >= step) {
      playClock += step * Math.floor((now - playClock) / step);
      let f = S.frame + 1; if (f > S.end) f = S.start;
      setFrame(f);
    }
  }
  // Stüdyo ışığını görünüm kamerasına bağla
  updateCamFrame();
  if (walk.active) walk.tick(dt / 1000);
  const cam = nav.camera;
  cam.updateMatrixWorld();
  studioKey.position.copy(cam.position).add(new THREE.Vector3(2, 0, 4).applyQuaternion(cam.quaternion));
  studioKey.target.position.copy(nav.target);
  // İmleç görünüme dönük
  cursorObj.position.copy(S.cursor);
  cursorObj.quaternion.copy(cam.quaternion);
  const cd = nav.ortho ? nav.dist * 0.15 : cam.position.distanceTo(S.cursor) * 0.06;
  cursorObj.scale.setScalar(Math.max(0.01, cd));
  if (S.mode === 'edit') syncEditOverlayMatrix();
  for (const o of S.objects) if (o.userData.kind === 'camera') o.userData.icon.visible = nav.lookThrough !== o;
  if (dirty.outliner) { renderOutliner(); dirty.outliner = false; }
  if (dirty.props && !$('#prop-body [data-active]') && document.activeElement?.closest?.('#prop-body') == null) { renderProps(); dirty.props = false; }
  drawTimeline();
  updateInfo();
  gizmo.draw();
  gridMat.uniforms.camPos.value.copy(cam.position);
  gridMat.uniforms.fadeDist.value = nav.ortho ? nav.dist * 4 : Math.max(30, Math.abs(cam.position.z) * 12 + nav.dist * 2);
  for (const o of S.objects) if (o.userData.kind === 'light') {
    // Işık simgesinin halkaları görünüme dönük
    const bb = o.userData.billboard; o.getWorldQuaternion(bb.quaternion).invert().multiply(cam.quaternion);
  }
  if (S.shading === 'path') { ptViewport(cam); return; }
  renderer.render(scene, cam);
}

// Gerçek zamanlı ışın izleme görünümü: her karede 1 örnek eklenir, sahne/kamera değişince baştan başlar
const NEUTRAL_POST = { ...POST_DEFAULTS, bloom: 0, exposure: 0, contrast: 1, saturation: 1, vignette: 0, grain: 0, temperature: 0, tint: 0, lift: [0, 0, 0], gain: [1, 1, 1] };
// Görünüm ışın izlemesi iç çözünürlüğü: en çok ≈0,5 MP (büyük sahnede tek geçiş GPU'yu saniyelerce meşgul ediyordu).
// Bağlam bir kez düşerse (localStorage bicim.ptBudget) yarıya iner.
let ptBudget = +(localStorage.getItem('bicim.ptBudget') || 500000);
function ptViewport(cam) {
  const P = getPT(), cw = Math.max(16, vpBody.clientWidth), ch = Math.max(16, vpBody.clientHeight);
  const k = Math.min(1, Math.sqrt(ptBudget / (cw * ch)));
  const w = Math.max(16, Math.round(cw * k)), h = Math.max(16, Math.round(ch * k));
  try {
    P.setSize(w, h);
    // her şerit ≈64 bin piksel; büyük sahnede (>300 bin üçgen) ≈32 bin
    P.strips = Math.ceil(w * h / (P.stats.tris > 300000 ? 32768 : 65536));
    P.update(scene, ptFilter);
    const camObj = nav.lookThrough, C = camObj?.userData.camData;
    P.setCamera(cam, C?.dof ? { dof: true, fstop: C.fstop ?? 2.8, focus: focusDistance(camObj, cam), dofScale: S.post.dofScale } : {});
    const cap = Math.max(S.render.spp, 256);
    if (P.samples < cap) P.sample(1, { bounces: Math.min(S.render.bounces, 5), clamp: S.render.clamp, seedBase: 1 });
    const tex = P.output(S.render.denoise);
    const prevPR = renderer.getPixelRatio();
    renderer.setRenderTarget(null);
    post.finish(tex, S.post.enabled ? { ...S.post, dof: false } : NEUTRAL_POST, w, h, P.samples);
    renderer.setPixelRatio(prevPR);
    // Yardımcılar (seçim çerçevesi, ızgara, simgeler) üstte; yürüme kipinde çizilmez
    if (walk.active) { $('#vp-info').insertAdjacentHTML('beforeend', `<br><span class="dim">✦ Işın izleme: ${P.samples} örnek • ${w}×${h} — durunca netleşir</span>`); return; }
    const layers = cam.layers.mask;
    cam.layers.set(HELPER);
    const bg = scene.background, ac = renderer.autoClear;
    scene.background = null; renderer.autoClear = false;
    renderer.setRenderTarget(null); renderer.clearDepth();
    renderer.render(scene, cam);
    scene.background = bg; renderer.autoClear = ac; cam.layers.mask = layers;
    $('#vp-info').insertAdjacentHTML('beforeend', `<br><span class="dim">✦ Işın izleme: ${P.samples} örnek • ${P.stats.tris.toLocaleString('tr-TR')} üçgen • ${w}×${h}</span>`);
  } catch (err) {
    console.error(err); toast('Işın izleme başlatılamadı: ' + err.message); setShading('rendered');
  }
}
// Kamera görünümünde render karesini göster (dışı karartılır)
function updateCamFrame() {
  const f = $('#camframe');
  if (!nav.lookThrough) { f.hidden = true; return; }
  const vw = vpBody.clientWidth, vh = vpBody.clientHeight, ra = S.render.w / S.render.h;
  const frac = nav.syncCamView(ra), h = vh * frac, w = h * ra;
  f.hidden = false;
  Object.assign(f.style, { width: w + 'px', height: h + 'px', left: (vw - w) / 2 + 'px', top: (vh - h) / 2 + 'px' });
  // Yazı kartlarının önizlemesi
  const tp = $('#title-preview'), active = S.titles.some(t => S.frame >= t.start && S.frame <= t.end);
  if (!active && !tp.dataset.drawn) return;
  const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
  if (tp.width !== cw || tp.height !== ch) { tp.width = cw; tp.height = ch; }
  const c = tp.getContext('2d'); c.clearRect(0, 0, cw, ch);
  if (active) { drawTitles(c, cw, ch, S.frame); tp.dataset.drawn = '1'; } else delete tp.dataset.drawn;
}

/* ======================= Başlangıç ======================= */
setupTimelineFields();
updateHints();
resize();
let restored = false;
try {
  const saved = localStorage.getItem('bicim.autosave');
  if (saved && !HEADLESS) { const data = JSON.parse(saved); if (data.app === 'bicim') { deserialize(data); pushUndo('Oturumu geri yükle'); restored = true; toast('Önceki oturum geri yüklendi'); } }
} catch (err) { console.warn('Otomatik kayıt okunamadı', err); }
if (!restored) newScene();
syncCameras();
requestAnimationFrame(loop);

/* ======================= Betik API'si ======================= */
// Sahneleri koddan kurmak, canlandırmak ve render almak için. Açılar derece cinsindendir.
const v3 = a => (a == null ? null : Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2] ?? 0) : a.isVector3 ? a.clone() : a.isObject3D ? a.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(a.x, a.y, a.z));
const toRad = a => a.map(x => x * DEG);
function lookQuat(obj, target) {
  // Nesnenin −Z ekseni hedefe, +Y yukarıya (Z) bakacak şekilde; ebeveyn varsa onun uzayına çevrilir
  scene.updateMatrixWorld(true);
  const eye = obj.getWorldPosition(new THREE.Vector3()), tgt = v3(target);
  const m = new THREE.Matrix4().lookAt(eye, tgt, new THREE.Vector3(0, 0, 1));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (parentOf(obj)) q.premultiply(obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  return q;
}
function unwrapEuler(r, prev) {
  if (!prev) return r;
  return r.map((v, i) => { let x = v; while (x - prev[i] > Math.PI) x -= 2 * Math.PI; while (x - prev[i] < -Math.PI) x += 2 * Math.PI; return x; });
}
function prevKeyVal(o, f, ch) {
  let best = null;
  for (const k of sortedKeys(o)) if (k < f && o.userData.keys[k][ch] !== undefined) best = k;
  return best === null ? undefined : o.userData.keys[best][ch];
}
function applyCommon(o, opt) {
  if (opt.parent) setParent(o, findObj(opt.parent), false);
  if (opt.p) o.position.copy(v3(opt.p));
  if (opt.rot) o.rotation.set(...toRad(opt.rot));
  if (opt.s != null) typeof opt.s === 'number' ? o.scale.setScalar(opt.s) : o.scale.fromArray(opt.s);
  if (opt.visible === false) o.visible = false;
  if (opt.target) o.quaternion.copy(lookQuat(o, opt.target));
  o.updateMatrixWorld(true);
  return o;
}
function findObj(x) { return typeof x === 'string' ? S.objects.find(o => o.name === x) : typeof x === 'number' ? S.objects.find(o => o.userData.id === x) : x; }
const MAT_KEYS = ['side', 'receiveShadow', 'surf', 'rim', 'color', 'metal', 'rough', 'emissive', 'emissiveStrength', 'opacity', 'blend', 'clearcoat', 'clearcoatRough', 'sheen', 'sheenColor', 'sheenRough', 'transmission', 'ior', 'thickness', 'subsurface', 'subsurfaceColor', 'specular', 'skin', 'thin'];

const LIGHT_KEYS = ['color', 'power', 'angle', 'blend', 'shadow', 'radius', 'sunAngle', 'size', 'shadowSize', 'shadowNear', 'shadowFar', 'shadowBias', 'normalBias', 'shadowMap'];
const COMMON_KEYS = ['name', 'p', 'rot', 's', 'target', 'parent', 'visible'];
const MESH_KEYS = [...COMMON_KEYS, ...MAT_KEYS, 'smooth', 'mods', 'castShadow', 'params', 'maps', 'shaderHook', 'shaderKey'];
/** Tanınmayan seçenek sessizce yok sayılmasın: render günlüğüne (console.error) bir kez uyarı düşer. */
const warned = new Set();
function warnUnknown(fn, opt, keys) {
  for (const k in opt) if (!keys.includes(k) && !COMMON_KEYS.includes(k)) {
    const id = fn + '.' + k; if (warned.has(id)) continue; warned.add(id);
    console.error(`[Biçim] ${fn}(): bilinmeyen seçenek '${k}' yok sayıldı.`);
  }
}

const api = {
  THREE, PM, S, DEG,
  /** WebGL çizicisi (kütüphanelerin GPU'da doku pişirmesi için) */
  renderer,
  /** Sahneyi boşaltır (dünya, kesmeler ve yazılar sıfırlanır). */
  clear() { newScene(true); return api; },
  /** Her kare için çağrılacak işlev: fn(kare). Kare kesirli olabilir (60 fps çıktı, hareket bulanıklığı).
   *  Geometriyi değiştirmek için api.deform kullanın. */
  onFrame(fn) { frameHooks.push(fn); return api; },
  /** Hızlı köşe deformasyonu: rest = başlangıç köşeleri, fn(rest, out) out dizisini doldurur. */
  deform(obj, fn) {
    const o = findObj(obj), pm = o.userData.pm;
    if (!o.userData.restVerts) o.userData.restVerts = pm.verts.map(v => v.clone());
    fn(o.userData.restVerts, pm.verts); rebuildMesh(o); return api;
  },
  /** İlkel şekil: cube, plane, grid, circle, uvsphere, icosphere, cylinder, cone, torus */
  mesh(type, opt = {}) {
    const info = PM.PRIMITIVES[type];
    if (!info) throw new Error('Bilinmeyen ilkel şekil: ' + type);
    return api.meshFrom(PM.makePrimitive(type, opt.params || {}), { name: info.label, ...opt });
  },
  /** Köşe ve yüz listesinden mesh: meshFrom(verts, faces, opt) ya da meshFrom({verts, faces} | PolyMesh, opt).
   *  verts: [[x,y,z],…], faces: [[i,j,k,…],…] */
  meshFrom(pmOrVerts, faces, opt) {
    let pm = pmOrVerts;
    if (!Array.isArray(pm)) { opt = faces; faces = pm.faces; pm = pm instanceof PM.PolyMesh ? pm : pm.verts; }
    if (Array.isArray(pm)) pm = new PM.PolyMesh(pm.map(v => new THREE.Vector3(...v)), faces.map(f => f.slice()));
    opt = opt || {};
    warnUnknown('meshFrom', opt, MESH_KEYS);
    const mat = {}; for (const k of MAT_KEYS) if (opt[k] != null) mat[k] = opt[k];
    const mods = (opt.mods || []).map(m => ({ enabled: true, ...PM.MODIFIERS[m.type].defaults, ...m }));
    // smooth: true (tam yumuşak) ya da sayı (otomatik yumuşatma açısı, derece; ör. 35)
    const smooth = typeof opt.smooth === 'number' ? opt.smooth : !!opt.smooth;
    const o = createObject({ kind: 'mesh', name: uniqueName(opt.name || 'Mesh'), mesh: pm, smooth, mods, mat, castShadow: opt.castShadow });
    return applyCommon(o, opt);
  },
  /** Ham ağ: hazır bir THREE.BufferGeometry (position, normal, uv, index) ile mesh. Büyük, dokulu ve her karede
   *  betikle deforme edilen ağlar içindir (ör. lib/gercek.js). opt.maps: {map, normalMap, roughnessMap,
   *  clearcoatNormalMap, normalScale, …} (THREE.Texture). Düzenleme kipi ve düzenleyiciler bu ağlarda çalışmaz;
   *  geometriyi değiştirince api.touch(obj) çağırın. Işın izleyici dokuları değil, temel rengi kullanır. */
  raw(geo, opt = {}) {
    warnUnknown('raw', opt, MESH_KEYS);
    const mat = {}; for (const k of MAT_KEYS) if (opt[k] != null) mat[k] = opt[k];
    const o = createObject({ kind: 'mesh', name: uniqueName(opt.name || 'Ağ'), mesh: new PM.PolyMesh([], []), raw: geo, maps: opt.maps, smooth: true, mat, castShadow: opt.castShadow });
    // shaderHook(shader): deri gölgelendiricisine ek GLSL (skin malzemesiyle); shaderKey: program önbellek anahtarı
    if (opt.shaderHook) { o.userData.shaderHook = opt.shaderHook; o.userData.shaderKey = opt.shaderKey || String(Math.random()); applyMaterial(o); }
    return applyCommon(o, opt);
  },
  /** Ham ağın doku haritalarını ve/veya malzemesini değiştirir: setMaps(obj, {map, normalMap…}, {rough…}) */
  setMaps(obj, maps = {}, mat = {}) {
    const o = findObj(obj); o.userData.maps = { ...(o.userData.maps || {}), ...maps };
    for (const k of MAT_KEYS) if (mat[k] != null) o.userData.mat[k] = mat[k];
    applyMaterial(o); return api;
  },
  /** Ham ağın geometrisi değişti (konum/normal güncellendi). */
  touch(obj) {
    const g = findObj(obj).geometry;
    for (const a of ['position', 'normal']) if (g.attributes[a]) g.attributes[a].needsUpdate = true;
    g.computeBoundingSphere(); g.computeBoundingBox();
    return api;
  },
  /** Torna yüzeyi: profile [[r, z], …] Z çevresinde döner; sıra önemsiz, yüzler dışa bakar.
   *  opt: segments, caps, flip, angle + mesh seçenekleri. İnce kabuk (abajur) için side: 'double' ya da
   *  mods: [{type: 'solidify', thickness}]. */
  lathe(profile, opt = {}) {
    const { segments, caps, flip, angle, ...rest } = opt;
    return api.meshFrom(PM.lathe(profile, { segments, caps, flip, angle }), { name: 'Torna', smooth: 40, ...rest });
  },
  /** Boru: points [[x,y,z], …] boyunca; radius sayı, dizi ya da t → r işlevi. opt: segments, closed, caps */
  tube(points, radius = 0.005, opt = {}) {
    const { segments, closed, caps, ...rest } = opt;
    return api.meshFrom(PM.tube(points, radius, { segments, closed, caps }), { name: 'Boru', smooth: true, ...rest });
  },
  /** Helezon yay (Z ekseni boyunca, başlangıç noktasında): {radius, pitch, turns, wire (tel yarıçapı)} */
  spring(opt = {}) {
    const { radius, pitch, turns, wire = 0.0008, segments = 8, steps, ...rest } = opt;
    return api.meshFrom(PM.tube(PM.helixPoints({ radius, pitch, turns, steps }), wire, { segments }), { name: 'Yay', smooth: true, ...rest });
  },
  /** Yuvarlatılmış kutu: size [x, y, z] metre (merkez nesne konumunda), round (yarıçap), segments (1 = pah) */
  box(size, opt = {}) {
    const { round = 0.003, segments = 3, ...rest } = opt;
    return api.meshFrom(PM.roundedBox(size, round, segments), { name: 'Kutu', smooth: 35, ...rest });
  },
  /** İki nokta arasına oturtma: a → b doğrultusunda, uzunluk ve orta nokta. Döner {p, rot, length}: nesnenin
   *  yerel +Z ekseni a→b'ye hizalanır (silindir, boru, kol için). */
  between(a, b) {
    const A = v3(a), B = v3(b), d = B.clone().sub(A), L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    return { p: A.add(B).multiplyScalar(0.5).toArray(), rot: [e.x / DEG, e.y / DEG, e.z / DEG], length: L };
  },
  /** Nesnenin (ve çocuklarının) dünya sınır kutusu: {min, max, size} — ölçü denetimi için */
  bounds(obj) {
    const o = obj ? findObj(obj) : null, box = new THREE.Box3();
    if (o) { o.updateMatrixWorld(true); box.setFromObject(o); }
    else for (const x of S.objects) if (x.userData.kind === 'mesh' && x.visible) { x.updateMatrixWorld(true); box.expandByObject(x); }
    const sz = box.getSize(new THREE.Vector3());
    return { min: box.min.toArray(), max: box.max.toArray(), size: sz.toArray() };
  },
  /** Boş (görünmez) nesne: ebeveyn/pivot olarak kullanılır; çocukları normal görünür */
  empty(opt = {}) { return api.meshFrom(new PM.PolyMesh([], []), { name: 'Boş', castShadow: false, ...opt }); },
  /** Işık: point | sun | spot. power (W; güneşte doğrudan şiddet), color, angle, blend, shadow, target */
  light(type = 'point', opt = {}) {
    const L = { type };
    for (const k of LIGHT_KEYS) if (opt[k] != null) L[k] = opt[k];
    warnUnknown('light', opt, LIGHT_KEYS);
    if (L.power == null) L.power = type === 'sun' ? 3 : 1000;
    const o = createObject({ kind: 'light', name: uniqueName(opt.name || { point: 'Nokta Işık', sun: 'Güneş', spot: 'Spot Işık', area: 'Alan Işık' }[type]), light: L });
    return applyCommon(o, opt);
  },
  /** Kamera: p, target (bakılan nokta), fov (derece, dikey) */
  camera(opt = {}) {
    const C = {}; for (const k of ['fov', 'near', 'far', 'fstop', 'focus']) if (opt[k] != null) C[k] = opt[k];
    if (opt.dof) { C.dof = true; if (typeof opt.dof === 'object') { if (opt.dof.fstop) C.fstop = opt.dof.fstop; if (opt.dof.focus != null) { if (typeof opt.dof.focus === 'number') C.focus = opt.dof.focus; else C.focusObj = findObj(opt.dof.focus).userData.id; } } }
    const o = createObject({ kind: 'camera', name: uniqueName(opt.name || 'Kamera'), camera: C });
    if (!S.sceneCamera || opt.active) S.sceneCamera = o.userData.id;
    return applyCommon(o, opt);
  },
  find: findObj,
  parent(child, parent, keepWorld = false) { setParent(findObj(child), parent ? findObj(parent) : null, keepWorld); return child; },
  /** Nesneyi hedefe çevirir (kamera/ışık −Z ile bakar). Euler açılarını derece olarak döndürür. */
  aim(obj, target) { obj.quaternion.copy(lookQuat(obj, target)); obj.updateMatrixWorld(true); return [obj.rotation.x / DEG, obj.rotation.y / DEG, obj.rotation.z / DEG]; },
  /** Anahtar kare. ch: p, rot (derece), s, aim (hedef nokta), color, emissive, emissiveStrength, opacity,
   *  power, lightColor, fov, ease ('smooth'|'linear'|'constant'|'in'|'out'|'inout') */
  key(obj, frame, ch = {}) {
    const o = findObj(obj), ud = o.userData;
    const k = ud.keys[frame] || (ud.keys[frame] = {});
    if (ch.p) k.p = v3(ch.p).toArray();
    if (ch.s != null) k.s = typeof ch.s === 'number' ? [ch.s, ch.s, ch.s] : ch.s.slice();
    if (ch.rot) k.r = toRad(ch.rot);
    if (ch.aim) {
      // Hedefe bakış: o karedeki konumu kullanarak hesapla
      const keep = o.position.clone();
      if (k.p) o.position.fromArray(k.p);
      else { const pv = prevKeyVal(o, frame, 'p'); if (pv) o.position.fromArray(pv); }
      const e = new THREE.Euler().setFromQuaternion(lookQuat(o, ch.aim));
      o.position.copy(keep);
      k.r = unwrapEuler([e.x, e.y, e.z], prevKeyVal(o, frame, 'r'));
    }
    if (ud.kind === 'mesh' && ['color', 'emissive', 'emissiveStrength', 'opacity'].some(x => ch[x] != null)) {
      const base = k.m || prevKeyVal(o, frame, 'm') || packChannel(o, 'm');
      k.m = { ...base };
      if (ch.color != null) k.m.color = ch.color;
      if (ch.emissive != null) k.m.emissive = ch.emissive;
      if (ch.emissiveStrength != null) k.m.es = ch.emissiveStrength;
      if (ch.opacity != null) k.m.opacity = ch.opacity;
    }
    if (ud.kind === 'light' && (ch.power != null || ch.lightColor != null || ch.color != null)) {
      const base = k.l || prevKeyVal(o, frame, 'l') || packChannel(o, 'l');
      k.l = { ...base };
      if (ch.power != null) k.l.power = ch.power;
      if (ch.lightColor != null || ch.color != null) k.l.color = ch.lightColor ?? ch.color;
    }
    if (ud.kind === 'camera' && ch.fov != null) k.c = { fov: ch.fov };
    if (ch.ease) k.ease = ch.ease;
    return api;
  },
  /** Yardımcı: frames = { kare: {kanallar}, … } */
  keys(obj, frames) { for (const f in frames) api.key(obj, +f, frames[f]); return api; },
  /** Sürekli dönüş: axis 'x'|'y'|'z', derece cinsinden toplam açı, doğrusal */
  spin(obj, axis, f0, f1, degrees, base = null) {
    const o = findObj(obj), i = 'xyz'.indexOf(axis);
    const r0 = base || [o.rotation.x / DEG, o.rotation.y / DEG, o.rotation.z / DEG];
    const r1 = r0.slice(); r1[i] += degrees;
    api.key(o, f0, { rot: r0, ease: 'linear' }); api.key(o, f1, { rot: r1 });
    return api;
  },
  /** Dünya: color, strength, env (yansıma), fog (yoğunluk), fogColor */
  world(opt = {}) {
    if (opt.color != null) S.world.color = opt.color;
    if (opt.strength != null) S.world.strength = opt.strength;
    if (opt.env != null) S.world.useEnv = opt.env;
    if (opt.fog != null) S.world.fog = opt.fog;
    if (opt.sky !== undefined) S.world.sky = opt.sky;
    if (opt.fogColor !== undefined) S.world.fogColor = opt.fogColor;
    applyShading(); return api;
  },
  /** Sahne/çıktı: start, end, fps, w, h, scale (%), shadows, mbps */
  scene(opt = {}) {
    for (const k of ['start', 'end', 'fps']) if (opt[k] != null) S[k] = opt[k];
    for (const k of ['w', 'h', 'scale', 'shadows', 'mbps', 'engine', 'spp', 'bounces', 'denoise', 'clamp', 'outFps']) if (opt[k] != null) S.render[k] = opt[k];
    applyShading(); return api;
  },
  /** Sinematik son işleme: motionBlur (alt kare), shutter, bloom, bloomThreshold, bloomRadius, exposure (EV),
   *  contrast, saturation, temperature, tint, lift, gain, vignette, grain, samples, enabled */
  post(opt = {}) { Object.assign(S.post, opt); return api; },
  /** Yürüme kipi ayarları: start [x,y,z] (ayak), yaw/pitch (derece; yaw 0 = +x), eye, radius, step, speed, fov,
   *  points [{name, p, yaw, pitch}] (1…9 tuşları), ignore [ad kalıpları] (çarpışmasız ağlar). Bkz. BETIK.md › Yürüme kipi */
  walk(opt = {}) { S.walk = { ...(S.walk || {}), ...opt }; return api; },
  /** Hata ayıklama özeti (render.mjs --info): ışıkların gerçek dünya konumu/yönü/gücü ve küçük nesnelerin
   *  (en büyük boyutu < 1,5 m) toplam sınır kutusu. */
  info() {
    const lines = [], P = new THREE.Vector3(), T = new THREE.Vector3(), f = v => v.toArray().map(x => x.toFixed(3)).join(', ');
    for (const o of S.objects) {
      if (o.userData.kind !== 'light') continue;
      const L = o.userData.lightData, l = o.userData.light; o.updateMatrixWorld(true);
      l.getWorldPosition(P);
      let t = `ışık '${o.name}' (${L.type}, ${L.power} W): konum [${f(P)}]`;
      if (l.target) { l.target.getWorldPosition(T); t += ` yön [${f(T.sub(P).normalize())}]`; }
      if (L.type === 'spot') t += ` koni ${L.angle}° (tam açı), blend ${L.blend}, gölge ${L.shadow ? 'açık' : 'kapalı'}`;
      lines.push(t);
    }
    const box = new THREE.Box3(), b = new THREE.Box3(), sz = new THREE.Vector3();
    for (const o of S.objects) if (o.userData.kind === 'mesh' && o.visible) {
      o.updateMatrixWorld(true); b.setFromObject(o); if (b.isEmpty()) continue;
      if (b.getSize(sz).length() < 1.5 * 1.732 && Math.max(sz.x, sz.y, sz.z) < 1.5) box.union(b);
    }
    if (!box.isEmpty()) lines.push(`nesneler (< 1,5 m) sınır kutusu: min [${f(box.min)}] max [${f(box.max)}] boyut [${f(box.getSize(sz))}]`);
    return lines.join('\n');
  },
  /** Kamera alan derinliği: focus = mesafe (m) ya da takip edilecek nesne, fstop = açıklık */
  dof(cam, opt = {}) {
    const C = findObj(cam).userData.camData;
    C.dof = opt.enabled !== false;
    if (opt.fstop) C.fstop = opt.fstop;
    if (opt.focus != null) { if (typeof opt.focus === 'number') { C.focus = opt.focus; C.focusObj = null; } else C.focusObj = findObj(opt.focus).userData.id; }
    return api;
  },
  /** El kamerası / titreşim (F-eğrisi Noise düzenleyicisi): pos [x,y,z] m, rot [x,y,z] derece, freq (kare başına), seed, start, end, fade */
  shake(obj, opt = {}) {
    const o = findObj(obj), ud = o.userData;
    ud.noise = ud.noise || [];
    if (!Object.keys(ud.keys).length) ud.rest = { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: o.scale.toArray() };
    const base = { freq: opt.freq ?? 0.04, seed: opt.seed ?? ud.id, start: opt.start, end: opt.end, fade: opt.fade };
    if (opt.pos) ud.noise.push({ ...base, ch: 'p', amp: opt.pos });
    if (opt.rot) ud.noise.push({ ...base, ch: 'r', amp: opt.rot, seed: base.seed + 0.5 });
    return api;
  },
  /** Yol boyunca hareket: noktalar arasından geçen yumuşak (Catmull-Rom) eğri, f0→f1, her `step` karede anahtar.
   *  follow: hareket yönüne dön (yaw), bank: dönüşlerde yatma (derece/ölçek), speed: 'even' | 'ease' (yavaş başla/bitir) */
  path(obj, points, f0, f1, opt = {}) {
    const o = findObj(obj), step = opt.step ?? 2;
    const curve = new THREE.CatmullRomCurve3(points.map(p => v3(p)), !!opt.closed, 'centripetal');
    const ease = opt.speed === 'even' ? (t => t) : opt.speed === 'in' ? EASE_FN.in : opt.speed === 'out' ? (t => 1 - (1 - t) ** 2) : EASE_FN.inout2 || (t => t * t * (3 - 2 * t));
    let prevYaw = null;
    for (let f = f0; f <= f1 + 1e-6; f += step) {
      const fr = Math.min(f, f1), u = ease((fr - f0) / Math.max(1, f1 - f0));
      const ch = { p: curve.getPointAt(Math.min(1, u)).toArray(), ease: 'auto' };
      if (opt.follow) {
        const tg = curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
        let yaw = Math.atan2(tg.y, tg.x) / DEG + (opt.yawOffset ?? 0);
        if (prevYaw !== null) { while (yaw - prevYaw > 180) yaw -= 360; while (yaw - prevYaw < -180) yaw += 360; }
        const pitch = opt.pitch ? -Math.asin(Math.max(-1, Math.min(1, tg.z))) / DEG : 0;
        let bank = 0;
        if (opt.bank && prevYaw !== null) bank = -(yaw - prevYaw) / step * opt.bank * 10;
        prevYaw = yaw;
        ch.rot = [bank, pitch, yaw];
      }
      api.key(o, fr, ch);
      if (fr === f1) break;
    }
    return api;
  },
  cut(frame, cam) { const c = findObj(cam); S.markers = S.markers.filter(m => m.f !== frame); S.markers.push({ f: frame, cam: c.userData.id }); return api; },
  /** Yazı kartı: { start, end, text, sub, card, color, size (yükseklik oranı), y (0–1), fade (kare), align } */
  title(t) { S.titles.push({ start: S.start, end: S.end, ...t }); return api; },
  /** Mesh geometrisini düzenle: fn(pm) içinde köşe/yüz listelerini değiştirin */
  edit(obj, fn) { const o = findObj(obj); fn(o.userData.pm); rebuildMesh(o); return api; },
  frame(f) { setFrame(f); return api; },
  /** Kurulum bitti: görünümü ve arayüzü günceller, geri alma geçmişine ekler */
  done(opt = {}) {
    applyShading(); setFrame(opt.frame ?? S.start);
    S.selected.clear(); S.active = null;
    changed({ outliner: true }); pushUndo(opt.label || 'Betik');
    if (opt.view !== false && !HEADLESS) { setShading('rendered'); const c = getSceneCamera(); if (c) { nav.lookThrough = c; nav.update(); syncCameras(); } }
    return api;
  },
  async run(fn) { const r = await fn(api); api.done(); return r; },
  renderPNG(frame = S.frame, size) { return renderPNG(frame, size).url; },
  renderVideo(opt = {}) { return renderAnimation(opt); },
  renderFrames(opt) { return renderFrames(opt); },
  videoSupported,
  serialize, deserialize,
};

// Film/betik dosyası yükle: varsayılan dışa aktarımı async (api) => {} olmalı
async function loadFilm(url) {
  try {
    toast('Film sahnesi kuruluyor…');
    const mod = await import(new URL(url, location.href).href + '?t=' + Date.now());
    await (mod.default || mod.build)(api);
    api.done({ label: 'Film yükle' });
    toast('Film hazır — Ctrl+F12 ile videoyu işleyin, Boşluk ile önizleyin');
    return true;
  } catch (err) { console.error(err); toast('Film yüklenemedi: ' + err.message); return false; }
}

const SCRIPT_EXAMPLE = `// api: Biçim betik arayüzü (bkz. BETIK.md). Açılar derece cinsindendir.
api.clear();
api.scene({ start: 1, end: 96, fps: 24, w: 1280, h: 720, scale: 100 });
api.world({ color: '#1b2233', strength: 0.6, env: true });
const zemin = api.mesh('plane', { params: { size: 30 }, color: '#4c5a4a', rough: 0.9 });
const top = api.mesh('uvsphere', { p: [0, 0, 1], smooth: true, color: '#e0442e', rough: 0.3 });
api.key(top, 1, { p: [-4, 0, 1] }).key(top, 48, { p: [0, 0, 3], ease: 'out' }).key(top, 96, { p: [4, 0, 1] });
api.light('sun', { rot: [40, 0, 30], power: 3 });
api.camera({ p: [0, -12, 4], target: [0, 0, 1.5], fov: 40 });
api.title({ start: 1, end: 40, text: 'MERHABA', sub: 'Biçim ile ilk animasyon' });
`;
let lastScript = null;
function scriptUI() {
  const body = el('div');
  const ta = el('textarea', 'script'); ta.spellcheck = false;
  try { ta.value = lastScript ?? localStorage.getItem('bicim.script') ?? SCRIPT_EXAMPLE; } catch { ta.value = SCRIPT_EXAMPLE; }
  ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run.click(); if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); } });
  const out = el('div', 'dim');
  const r = el('div', 'btnrow');
  const run = el('button', null, '▶ Çalıştır (Ctrl+Enter)');
  run.onclick = async () => {
    lastScript = ta.value; try { localStorage.setItem('bicim.script', ta.value); } catch { /* */ }
    try {
      const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
      await new AsyncFunction('api', 'THREE', ta.value)(api, THREE);
      api.done({ label: 'Betik çalıştır' });
      closeModal(); toast('Betik çalıştırıldı');
    } catch (err) { console.error(err); out.textContent = 'Hata: ' + err.message; }
  };
  const ex = el('button', null, 'Örneği yükle'); ex.onclick = () => { ta.value = SCRIPT_EXAMPLE; };
  r.append(run, ex);
  body.append(el('div', 'note', 'JavaScript ile sahne kurun, anahtar kare ekleyin, kamera kesmeleri ve yazılar tanımlayın. Ayrıntılar: BETIK.md'), ta, out, r);
  openModal('Betik Çalıştır', body);
  setTimeout(() => ta.focus(), 0);
}

// Test ve hata ayıklama için
window.bicim = { api, walk, walkMode, renderAnimation, renderFrames, renderPNG, loadFilm, HEADLESS, S, nav, scene, PM, addPrimitive, setMode, beginTransform, confirmTransform, renderImage, serialize, deserialize, newScene, setShading, editExtrude, selectAll, insertKey, setFrame, pushUndo, doUndo, doRedo, rebuildMesh, changed, getPT, renderer };
