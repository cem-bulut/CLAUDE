// Yarışma 08 — "Tezgâh Lambası": yıllarca atölyede kullanılmış eklemli lamba.
// Aşınmış makine yeşili boya (kenarlarda çelik görünür), yağlı çelik eklemler, mengene kıskaçlı döküm taban,
// gergi yayları, tırtıllı bakalit sıkma topuzları, kumaş kaplı kablo ve kablo üstünde döner anahtar.
import { sahne } from './lib/yarisma.js';
import * as PM from '../js/polymesh.js';   // eslint-disable-line no-unused-vars

export default function (api) {
  sahne(api, { eskiIsik: true });
  const { THREE } = api;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // ---------------- dokular (aşınmış boya) ----------------
  let seed = 8;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function paintMaps(base, opt = {}) {
    const N = 1024;
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d');
    const rc = document.createElement('canvas'); rc.width = rc.height = N;
    const r = rc.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, N, N);
    r.fillStyle = 'rgb(105,105,105)'; r.fillRect(0, 0, N, N);   // boya pürüzü ≈0,41
    // boya bulutlanması ve kir lekeleri
    for (let i = 0; i < 260; i++) {
      const x = rnd() * N, y = rnd() * N, s = 20 + rnd() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, s);
      const dark = rnd() < 0.6;
      gr.addColorStop(0, dark ? `rgba(25,22,14,${0.05 + rnd() * 0.1})` : `rgba(160,175,140,${0.03 + rnd() * 0.05})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s);
      if (dark) { const rg = r.createRadialGradient(x, y, 0, x, y, s); rg.addColorStop(0, `rgba(170,170,170,${0.2 * rnd()})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); r.fillStyle = rg; r.fillRect(x - s, y - s, 2 * s, 2 * s); }
    }
    // kalkmış boya: düzensiz lekeler, koyu astar halkası + parlak çelik
    const chips = opt.chips ?? 45;
    for (let i = 0; i < chips; i++) {
      const cx = rnd() * N, cy = rnd() * N, R = 2 + Math.pow(rnd(), 2.6) * 30;
      const pts = []; const n = 9 + (rnd() * 6 | 0);
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, q = R * (0.45 + rnd() * 0.8); pts.push([cx + Math.cos(a) * q * 1.3, cy + Math.sin(a) * q * 0.8]); }
      const path = (ctx, sc) => { ctx.beginPath(); pts.forEach(([x, y], k) => { const X = cx + (x - cx) * sc, Y = cy + (y - cy) * sc; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); };
      path(g, 1.18); g.fillStyle = 'rgba(30,34,26,0.75)'; g.fill();               // boya kenarı/astar
      path(g, 1.0); g.fillStyle = rnd() < 0.25 ? '#5d4a3a' : `rgb(${92 + rnd() * 25 | 0},${90 + rnd() * 22 | 0},${84 + rnd() * 20 | 0})`; g.fill();
      path(r, 1.0); r.fillStyle = 'rgb(70,70,70)'; r.fill();                       // çelik daha parlak
    }
    // çizikler
    for (let i = 0; i < (opt.scratches ?? 90); i++) {
      const x = rnd() * N, y = rnd() * N, a = (rnd() - 0.5) * 0.9 + (opt.scratchDir ?? 0), L = 10 + rnd() * 90;
      g.strokeStyle = `rgba(${150 + rnd() * 50 | 0},${150 + rnd() * 50 | 0},${140 + rnd() * 40 | 0},${0.25 + rnd() * 0.4})`;
      g.lineWidth = 0.6 + rnd() * 1.3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      r.strokeStyle = 'rgba(80,80,80,0.6)'; r.lineWidth = g.lineWidth;
      r.beginPath(); r.moveTo(x, y); r.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); r.stroke();
    }
    const mk = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    return { map: mk(cv), roughnessMap: mk(rc) };
  }
  const GREEN = paintMaps('#22402a');
  // şapka dokusu: torna UV'si (u çevre, v profil); aşınma ağız kenarında ve boyunda yoğun
  function shadeMaps(base) {
    const W = 2048, H = 512;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const rc = document.createElement('canvas'); rc.width = W; rc.height = H; const r = rc.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, W, H); r.fillStyle = 'rgb(140,140,140)'; r.fillRect(0, 0, W, H);
    for (let i = 0; i < 300; i++) {
      const x = rnd() * W, y = rnd() * H, s = 20 + rnd() * 90, dark = rnd() < 0.65;
      const gr = g.createRadialGradient(x, y, 0, x, y, s);
      gr.addColorStop(0, dark ? `rgba(20,18,10,${0.06 + rnd() * 0.12})` : `rgba(150,170,130,${0.03 + rnd() * 0.05})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s);
    }
    // ısıdan kararmış boyun (v küçük → canvas altı) ve ağız kenarında kir bandı
    let lg = g.createLinearGradient(0, H, 0, H * 0.55); lg.addColorStop(0, 'rgba(25,20,10,0.45)'); lg.addColorStop(1, 'rgba(25,20,10,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    lg = g.createLinearGradient(0, 0, 0, H * 0.12); lg.addColorStop(0, 'rgba(30,26,18,0.5)'); lg.addColorStop(1, 'rgba(30,26,18,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // kalkmış boya: ağız kenarına (canvas üstü) yakın yoğun, yatay uzamış
    for (let i = 0; i < 260; i++) {
      const v = Math.pow(rnd(), 3.2);                  // 0 = ağız kenarı
      const cx = rnd() * W, cy = v * H, R = (2 + Math.pow(rnd(), 2) * 22) * (1.2 - v);
      if (v > 0.6 && rnd() < 0.7) continue;
      const pts = []; const n = 8 + (rnd() * 6 | 0);
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, q = R * (0.4 + rnd() * 0.8); pts.push([cx + Math.cos(a) * q * 1.8, cy + Math.sin(a) * q * 0.7]); }
      const path = (ctx, sc) => { ctx.beginPath(); pts.forEach(([x, y], k) => { const X = cx + (x - cx) * sc, Y = cy + (y - cy) * sc; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); };
      path(g, 1.2); g.fillStyle = 'rgba(28,30,22,0.7)'; g.fill();
      path(g, 1.0); g.fillStyle = rnd() < 0.35 ? `rgb(${88 + rnd() * 20 | 0},${62 + rnd() * 12 | 0},${44 + rnd() * 10 | 0})` : `rgb(${84 + rnd() * 25 | 0},${84 + rnd() * 22 | 0},${80 + rnd() * 20 | 0})`; g.fill();
      path(r, 1.0); r.fillStyle = 'rgb(80,80,80)'; r.fill();
    }
    // ağız kenarı boyunca sürekli aşınma şeridi (en dış 1–2 px)
    for (let x = 0; x < W; x += 3) { const h = rnd() < 0.5 ? 1 + rnd() * 5 : 0; if (h) { g.fillStyle = `rgba(110,108,100,${0.5 + rnd() * 0.4})`; g.fillRect(x, 0, 3, h); } }
    // çizikler (profil yönünde, el ile tutulup çevrilmekten)
    for (let i = 0; i < 160; i++) {
      const x = rnd() * W, y = rnd() * H, a = Math.PI / 2 + (rnd() - 0.5) * 0.8, L = 8 + rnd() * 60;
      g.strokeStyle = `rgba(${150 + rnd() * 50 | 0},${150 + rnd() * 40 | 0},${140 + rnd() * 30 | 0},${0.2 + rnd() * 0.35})`; g.lineWidth = 0.6 + rnd() * 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    const mk = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    return { map: mk(cv), roughnessMap: mk(rc) };
  }
  const GREEN3 = shadeMaps('#173322');
  const GREEN2 = paintMaps('#213d28', { chips: 40, scratches: 60, scratchDir: 1.4 });

  // Üç düzlemli UV (metre → doku tekrarı); dikiş görünmez çünkü desen gürültü
  function triUV(geo, k = 5) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i += 3) {
      // yüz başına baskın eksen (üçgen bütünüyle aynı izdüşümde kalsın)
      const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
      for (let j = i; j < i + 3; j++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
        let u, v; if (az >= ax && az >= ay) { u = x; v = y; } else if (ax >= ay) { u = y + 0.37; v = z; } else { u = x + 0.71; v = z; }
        uv[j * 2] = u * k; uv[j * 2 + 1] = v * k;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }

  // ---------------- malzemeler ----------------
  const M = {
    paint: { color: '#ffffff', rough: 1, metal: 0.1, specular: 0.5, emissive: '#000000', emissiveStrength: 0, maps: GREEN },
    paint3: { color: '#ffffff', rough: 1, metal: 0.1, specular: 0.5, emissive: '#000000', emissiveStrength: 0, maps: GREEN3 },
    paint2: { color: '#ffffff', rough: 1, metal: 0.1, specular: 0.5, emissive: '#000000', emissiveStrength: 0, maps: GREEN2 },
    steel: { color: '#8d9196', metal: 0.75, rough: 0.3, clearcoat: 0.35, clearcoatRough: 0.2, surf: { type: 'metal', scale: 3 } },
    oily: { color: '#5d6166', metal: 0.7, rough: 0.24, clearcoat: 0.6, clearcoatRough: 0.12, surf: { type: 'iron', scale: 2 } },
    dark: { color: '#2e3134', metal: 0.6, rough: 0.35, clearcoat: 0.4, clearcoatRough: 0.2, surf: { type: 'iron', scale: 2 } },
    brass: { color: '#b08a45', metal: 0.75, rough: 0.32, surf: { type: 'metal', scale: 3 } },
    bakelite: { color: '#1e1512', metal: 0, rough: 0.3, clearcoat: 0.5, clearcoatRough: 0.25 },
    spring: { color: '#6c7075', metal: 0.75, rough: 0.38, clearcoat: 0.2, clearcoatRough: 0.3 },
    cable: { color: '#3b2a1d', rough: 0.85, specular: 0.3, surf: { type: 'fabric' } },
    enamel: { color: '#efe8d8', rough: 0.3, clearcoat: 0.6, clearcoatRough: 0.15, emissive: '#ffcc88', emissiveStrength: 0.12 },
    bulb: { color: '#fff4dc', rough: 0.2, emissive: '#ffd79e', emissiveStrength: 3.2, specular: 0.3 },
  };

  // ---------------- yerleşim çerçevesi ----------------
  // Yerel çerçeve: x = kolun uzandığı yön, y = yanal (eklem eksenleri), z = yukarı.
  const dYaw = Math.atan2(-1, 0.22);
  const FRAME = new THREE.Matrix4().makeRotationZ(dYaw);
  let nid = 0;
  function add(geo, mat, name, o = {}) {
    const m = { ...mat }; const maps = m.maps; delete m.maps;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (maps && !o.keepUV) geo = triUV(geo, o.uvk ?? 5);
    geo.applyMatrix4(FRAME);
    return api.raw(geo, { name: name || `Parça ${nid++}`, castShadow: o.cast ?? true, ...m, ...(maps ? { maps } : {}) });
  }
  // z ekseni boyunca kurulmuş geometriyi a→b doğrultusuna yerleştir
  const Z = V(0, 0, 1);
  function along(geo, a, b) {
    const d = b.clone().sub(a), L = d.length();
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, d.normalize()));
    geo.translate(a.x, a.y, a.z);
    return L;
  }
  const cylZ = (r, len, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, len, seg, 1).rotateX(Math.PI / 2).translate(0, 0, len / 2);
  const cylBetween = (a, b, r, seg = 24) => { const L = a.distanceTo(b); const g = cylZ(r, L, seg); along(g, a, b); return g; };
  // yuvarlatılmış kutu: ExtrudeGeometry ile (taban köşe yarıçapı + kenar pahı)
  function rbox(sx, sy, sz, rad, bev, cx, cy, cz) {
    const s = new THREE.Shape(), x0 = -sx / 2 + bev, y0 = -sy / 2 + bev, x1 = sx / 2 - bev, y1 = sy / 2 - bev, R = Math.min(rad, (x1 - x0) / 2, (y1 - y0) / 2);
    s.moveTo(x0 + R, y0); s.lineTo(x1 - R, y0); s.quadraticCurveTo(x1, y0, x1, y0 + R); s.lineTo(x1, y1 - R); s.quadraticCurveTo(x1, y1, x1 - R, y1);
    s.lineTo(x0 + R, y1); s.quadraticCurveTo(x0, y1, x0, y1 - R); s.lineTo(x0, y0 + R); s.quadraticCurveTo(x0, y0, x0 + R, y0);
    const g = new THREE.ExtrudeGeometry(s, { depth: sz - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 });
    g.translate(cx, cy, cz - sz / 2 + bev);
    return g;
  }
  const merge = gs => {
    const parts = gs.map(g => (g.index ? g.toNonIndexed() : g));
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  };

  // ---------------- döküm taban ----------------
  const BX = 0.0;
  add(rbox(0.25, 0.18, 0.022, 0.03, 0.005, BX, 0, 0.011), M.paint, 'Döküm taban', { uvk: 4 });
  // taban yan nervürü (dökümde ince basamak)
  add(rbox(0.16, 0.115, 0.012, 0.02, 0.003, -0.06, 0, 0.026), M.paint, 'Mengene yatağı', { uvk: 4 });
  // köşe cıvataları + pullar
  for (const [x, y] of [[BX - 0.1, -0.065], [BX - 0.1, 0.065], [BX + 0.1, -0.065], [BX + 0.1, 0.065]]) {
    const w = cylZ(0.0085, 0.0015, 28); w.translate(x, y, 0.022); add(w, M.steel, 'Pul');
    const h = cylZ(0.0065, 0.004, 6); h.translate(x, y, 0.0235); add(h, M.oily, 'Altı köşe cıvata');
    const c = new THREE.SphereGeometry(0.0062, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1, 0.35).translate(x, y, 0.0275); add(c, M.oily, 'Cıvata başı');
  }

  // ---------------- mengene kıskacı ----------------
  const CX = -0.025, CR = 0.0125, JZ = 0.032;   // kolon merkezi, kolon yarıçapı, çene tabanı
  // sabit çene
  add(rbox(0.05, 0.02, 0.045, 0.006, 0.003, CX, -0.026, JZ + 0.0225), M.paint, 'Sabit çene', { uvk: 6 });
  // hareketli çene
  add(rbox(0.05, 0.02, 0.040, 0.006, 0.003, CX, 0.026, JZ + 0.020), M.paint2, 'Hareketli çene', { uvk: 6 });
  // çelik çene ağızları (V oluklu) + vidaları
  for (const sg of [-1, 1]) {
    const yy = sg * (CR + 0.0017);
    add(rbox(0.046, 0.0034, 0.03, 0.002, 0.0008, CX, yy, JZ + 0.02), M.oily, 'Çene ağzı');
    for (const dx of [-0.016, 0.016]) {
      const s = cylZ(0.0026, 0.001, 16); s.rotateX(Math.PI / 2); s.translate(CX + dx, yy + sg * -0.0018, JZ + 0.024);
      add(s, M.dark, 'Çene vidası');
    }
    // tırtıl: ağız yüzünde yatay ince oluklar
    for (let k = 0; k < 6; k++) add(rbox(0.046, 0.0008, 0.0012, 0.0003, 0, CX, yy - sg * 0.0017, JZ + 0.009 + k * 0.0045), M.dark, 'Ağız oluğu');
  }
  // kılavuz miller
  for (const x of [CX - 0.018, CX + 0.018]) add(cylBetween(V(x, -0.016, JZ + 0.008), V(x, 0.072, JZ + 0.008), 0.0032), M.oily, 'Kılavuz mil');
  // arka destek (somun) bloğu
  add(rbox(0.05, 0.014, 0.034, 0.005, 0.003, CX, 0.07, JZ + 0.017), M.paint, 'Somun bloğu', { uvk: 6 });
  // mengene vidası (diş halkaları)
  const SZ = JZ + 0.026;
  add(cylBetween(V(CX, 0.034, SZ), V(CX, 0.1, SZ), 0.0042), M.oily, 'Mengene vidası');
  for (let k = 0; k < 15; k++) {
    const t = new THREE.TorusGeometry(0.0044, 0.0009, 6, 20).rotateX(Math.PI / 2).translate(CX, 0.036 + k * 0.0026, SZ);
    if (k < 3 || k > 9) add(t, M.oily, 'Vida dişi');
  }
  // vida başı ve T kolu
  add(cylBetween(V(CX, 0.096, SZ), V(CX, 0.108, SZ), 0.0075, 28), M.oily, 'Vida başı');
  const TL = 0.034;
  add(cylBetween(V(CX - TL, 0.102, SZ), V(CX + TL * 0.6, 0.102, SZ), 0.0026, 16), M.steel, 'T kolu');
  add(new THREE.SphereGeometry(0.0055, 20, 12).translate(CX - TL, 0.102, SZ), M.steel, 'Kol topu');
  add(new THREE.SphereGeometry(0.0055, 20, 12).translate(CX + TL * 0.6, 0.102, SZ), M.steel, 'Kol topu');

  // ---------------- kolon ----------------
  const COL_TOP = 0.112;
  add(cylBetween(V(CX, 0, JZ - 0.004), V(CX, 0, COL_TOP), CR, 36), M.oily, 'Kolon');
  add(cylBetween(V(CX, 0, JZ + 0.05), V(CX, 0, JZ + 0.058), CR + 0.003, 36), M.dark, 'Kolon bileziği');
  // bilezik vidası
  add(cylBetween(V(CX + CR, 0, JZ + 0.054), V(CX + CR + 0.006, 0, JZ + 0.054), 0.0022, 6), M.dark, 'Bilezik vidası');

  // ---------------- kollar ----------------
  const J0 = V(CX, 0, COL_TOP + 0.016);
  const A1 = 83 * Math.PI / 180, L1 = 0.32;
  const J1 = V(J0.x + Math.cos(A1) * L1, 0, J0.z + Math.sin(A1) * L1);
  const A2 = 4 * Math.PI / 180, L2 = 0.19;
  const J2 = V(J1.x + Math.cos(A2) * L2, 0, J1.z + Math.sin(A2) * L2);

  // yassı kol lamı (uçları yuvarlak, cıvata delikli); y yerinde, t kalınlık
  function bar(a, b, y, w, t, mat, name) {
    const d = b.clone().sub(a); const L = d.length(); d.normalize();
    const s = new THREE.Shape(); const r = w / 2;
    s.moveTo(0, -r); s.lineTo(L, -r); s.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(0, r); s.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    for (const x of [0, L]) { const h = new THREE.Path(); h.absarc(x, 0, 0.0036, 0, Math.PI * 2, true); s.holes.push(h); }
    const bv = 0.0011;
    const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -t / 2 + bv);
    // yerel (u,v,w) → (d, (0,1,0)×d, y)
    const ex = d, ey = V(0, 1, 0).cross(d), ez = V(0, 1, 0);
    const m = new THREE.Matrix4().makeBasis(ex, ey.negate(), ez); // sağ el: ex × (−ey) = ez
    g.applyMatrix4(m); g.translate(a.x, y, a.z);
    return add(g, mat, name, { uvk: 6 });
  }
  // eklem: göbek + cıvata + somun + tırtıllı topuz
  function knurlKnob(c, y0, dir, r, h) {
    const parts = [];
    const core = cylZ(r, h, 40); parts.push(core);
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; parts.push(cylZ(0.0017, h * 0.86, 8).translate(Math.cos(a) * r, Math.sin(a) * r, h * 0.07)); }
    const cap = new THREE.SphereGeometry(r * 0.98, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.28).translate(0, 0, h);
    parts.push(cap.rotateX(-Math.PI / 2).rotateX(Math.PI / 2));
    const g = merge(parts);
    // z → ±y yönüne çevir
    g.rotateX(dir > 0 ? -Math.PI / 2 : Math.PI / 2); g.translate(c.x, y0, c.z);
    add(g, M.bakelite, 'Sıkma topuzu');
    // topuz altında pirinç pul
    const w = cylZ(r * 0.85, 0.0012, 28); w.rotateX(dir > 0 ? -Math.PI / 2 : Math.PI / 2); w.translate(c.x, y0 - dir * 0.0012, c.z); add(w, M.brass, 'Pirinç pul');
  }
  function joint(c, hubHalf, hubR, outer, name, mat = M.paint) {
    add(cylBetween(V(c.x, -hubHalf, c.z), V(c.x, hubHalf, c.z), hubR, 36), mat, name + ' göbeği', { uvk: 8 });
    add(cylBetween(V(c.x, -outer - 0.006, c.z), V(c.x, outer + 0.006, c.z), 0.0034, 16), M.oily, name + ' cıvatası');
    // somun (altı köşe) bir yanda
    const n = cylZ(0.0058, 0.0045, 6); n.rotateX(Math.PI / 2); n.translate(c.x, -outer - 0.0005, c.z); add(n, M.oily, name + ' somunu');
    knurlKnob(c, outer + 0.0012, 1, 0.0125, 0.010);
  }

  // alt kol: dış lamlar ±0.0225; üst kol: iç lamlar ±0.0155
  const YO = 0.0225, YI = 0.0155, T = 0.005;
  for (const s of [-1, 1]) bar(J0, J1, s * YO, 0.017, T, M.paint, 'Alt kol lamı');
  for (const s of [-1, 1]) bar(J1, J2, s * YI, 0.015, T, M.paint2, 'Üst kol lamı');
  // kolon başı çatalı: kolondan göbeğe
  add(rbox(0.024, 0.04, 0.02, 0.006, 0.003, CX, 0, COL_TOP + 0.004), M.paint, 'Kolon başlığı', { uvk: 8 });
  joint(J0, YO - T / 2, 0.0115, YO + T / 2, 'Alt eklem');
  joint(J1, YI - T / 2, 0.0105, YO + T / 2, 'Orta eklem', M.paint2);
  // alt/üst kol arası ara burçlar (orta eklemde lamların arasında)
  for (const s of [-1, 1]) add(cylBetween(V(J1.x, s * (YI + T / 2), J1.z), V(J1.x, s * (YO - T / 2), J1.z), 0.0072, 24), M.oily, 'Ara burç');
  // kol lamları arasında ara takozlar (sertlik)
  for (const [A, B, Y, f] of [[J0, J1, YO, 0.55], [J1, J2, YI, 0.5]]) {
    const p = A.clone().lerp(B, f);
    add(cylBetween(V(p.x, -Y, p.z), V(p.x, Y, p.z), 0.0032, 12), M.oily, 'Ara pim');
  }

  // ---------------- yaylar ----------------
  function spring(a, b, R, wire, turns, name) {
    const d = b.clone().sub(a); const L = d.length();
    const pts = [];
    const hook = 0.006;
    const n = turns * 14;
    for (let i = 0; i <= n; i++) { const t = i / n, ang = t * turns * Math.PI * 2; pts.push(V(Math.cos(ang) * R, Math.sin(ang) * R, hook + t * (L - 2 * hook))); }
    const coil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, 6, false);
    // kancalar: uçlardaki halkalar
    const h1 = new THREE.TorusGeometry(R * 0.75, wire, 6, 18).rotateY(Math.PI / 2).translate(0, 0, hook * 0.2);
    const h2 = new THREE.TorusGeometry(R * 0.75, wire, 6, 18).rotateY(Math.PI / 2).translate(0, 0, L - hook * 0.2);
    const g = merge([coil, h1, h2]);
    along(g, a, b);
    add(g, M.spring, name);
  }
  const u1 = J1.clone().sub(J0).normalize(), p1 = V(u1.z, 0, -u1.x);   // alt kola dik (öne-aşağı)
  const S0 = J0.clone().addScaledVector(u1, 0.028).addScaledVector(p1, 0.018);
  const S1 = J0.clone().addScaledVector(u1, 0.24).addScaledVector(p1, 0.018);
  for (const s of [-1, 1]) {
    spring(V(S0.x, s * 0.009, S0.z), V(S1.x, s * 0.009, S1.z), 0.0052, 0.00085, 32, 'Alt gergi yayı');
  }
  // yay pimleri (lamlar arasından geçer) + çatal kulakları
  for (const P of [S0, S1]) add(cylBetween(V(P.x, -YO, P.z), V(P.x, YO, P.z), 0.0022, 12), M.steel, 'Yay pimi');
  for (const P of [S0, S1]) for (const s of [-1, 1]) {
    const e = new THREE.Shape(); e.absarc(0, 0, 0.0055, 0, Math.PI * 2, false);
    const g = new THREE.ExtrudeGeometry(e, { depth: 0.002, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2).translate(P.x, s * (YO + T / 2) + (s > 0 ? 0.002 : 0), P.z);
    add(g, M.dark, 'Pim başı');
  }
  const u2 = J2.clone().sub(J1).normalize(), p2 = V(-u2.z, 0, u2.x);   // üst kola dik (yukarı)
  const U0 = J1.clone().addScaledVector(u2, 0.026).addScaledVector(p2, 0.016);
  const U1 = J1.clone().addScaledVector(u2, 0.135).addScaledVector(p2, 0.016);
  spring(U0, U1, 0.0058, 0.0009, 24, 'Üst gergi yayı');
  for (const P of [U0, U1]) add(cylBetween(V(P.x, -YI, P.z), V(P.x, YI, P.z), 0.0022, 12), M.steel, 'Yay pimi');

  // ---------------- başlık (şapka) ----------------
  const SA = -70 * Math.PI / 180;               // şapka ekseni: ileri-aşağı
  const sdir = V(Math.cos(SA), 0, Math.sin(SA));
  // baş eklemi: üst kol ucu + şapka kulağı
  add(cylBetween(V(J2.x, -YI + T / 2, J2.z), V(J2.x, YI - T / 2, J2.z), 0.0098, 32), M.paint2, 'Baş eklemi göbeği', { uvk: 8 });
  add(cylBetween(V(J2.x, -YI - T / 2 - 0.004, J2.z), V(J2.x, YI + T / 2 + 0.004, J2.z), 0.0033, 16), M.oily, 'Baş cıvatası');
  knurlKnob(J2, YI + T / 2 + 0.0012, 1, 0.0095, 0.008);
  { const n = cylZ(0.0055, 0.004, 6); n.rotateX(Math.PI / 2); n.translate(J2.x, -YI - T / 2 - 0.0005, J2.z); add(n, M.oily, 'Baş somunu'); }
  // şapka boynu: eklemden şapka arkasına kısa boru
  const H0 = J2.clone().addScaledVector(sdir, 0.012);
  add(cylBetween(J2, H0.clone().addScaledVector(sdir, 0.012), 0.0068, 24), M.paint2, 'Şapka boynu', { uvk: 10 });

  // şapka profili (r, h) — h şapka ekseni boyunca
  const prof = [[0.0, 0.0], [0.012, 0.0005], [0.02, 0.003], [0.0245, 0.009], [0.0252, 0.016], [0.0252, 0.044], [0.027, 0.05], [0.033, 0.058],
    [0.043, 0.072], [0.054, 0.089], [0.064, 0.106], [0.072, 0.122], [0.0775, 0.135], [0.079, 0.14]];
  const SH = 0.14;
  // LatheGeometry'nin kendi normalleri bu profil yönünde içe bakıyordu (iç ışık dış kabuğu aydınlatıyordu):
  // normalleri yüz sarımından yeniden hesapla
  const lathe = (pts, seg = 72) => { const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg); g.computeVertexNormals(); return g; };
  // Lathe Y ekseni → şapka ekseni
  function toShade(g) {
    g.rotateX(Math.PI / 2);                  // y → z
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, sdir));
    g.translate(H0.x, H0.y, H0.z);
    return g;
  }
  // dış kabuk: kendi UV'si yerine üç düzlemli (yeniden yerleştirmeden sonra)
  add(toShade(lathe(prof)), M.paint3, 'Şapka', { keepUV: true });
  const inner = prof.slice(5).map(([r, h]) => [r - 0.0014, h]).reverse();
  inner.push([0.0, 0.044]);
  // iç emaye: ters sıra → normaller içe
  add(toShade(lathe(inner)), M.enamel, 'Şapka içi emaye', { cast: false });
  // kıvrık ağız (rulo kenar)
  add(toShade(new THREE.TorusGeometry(0.0792, 0.0026, 10, 96).rotateX(Math.PI / 2).translate(0, SH, 0)), M.paint, 'Ağız rulosu', { uvk: 10 });
  // havalandırma delikleri: boyun çevresinde koyu yarıklar (kabuğun hemen üstünde ince koyu şerit)
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2;
    const g = rbox(0.0028, 0.0009, 0.012, 0.0013, 0, 0, 0, 0).translate(0, 0, 0);
    g.rotateX(Math.PI / 2);   // dikey (lathe y yönünde uzun)
    g.translate(Math.cos(a) * 0.0256, 0.03, Math.sin(a) * 0.0256);
    g.rotateY(0);
    const m = new THREE.Matrix4().makeRotationY(-a); // yüzeye teğet hizala
    const c = new THREE.Vector3(Math.cos(a) * 0.0256, 0.03, Math.sin(a) * 0.0256);
    g.translate(-c.x, -c.y, -c.z); g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2 - a)); g.translate(c.x, c.y, c.z);
    void m;
    add(toShade(g), M.bakelite, 'Havalandırma yarığı', { cast: false });
  }
  // şapka sırtında döner anahtar (pirinç gövde, bakalit kanatlı düğme)
  {
    const nb = lathe([[0, 0], [0.0065, 0], [0.0065, 0.008], [0.0045, 0.0095], [0, 0.0095]], 24);
    nb.translate(0, 0, 0); nb.rotateZ(-Math.PI / 2);          // lathe y → +x (şapka yerelinde yana)
    nb.translate(0.0245, 0.03, 0);
    add(toShade(nb), M.brass, 'Anahtar yuvası');
    const wing = rbox(0.004, 0.016, 0.009, 0.0018, 0.0012, 0, 0, 0);
    wing.rotateY(Math.PI / 2); wing.translate(0.0245 + 0.0135, 0.03, 0);
    add(toShade(wing), M.bakelite, 'Anahtar kanadı');
  }
  // duy ve ampul
  const socketG = lathe([[0, 0.046], [0.0155, 0.046], [0.016, 0.05], [0.016, 0.068], [0.0135, 0.072], [0.0, 0.072]], 40);
  add(toShade(socketG), M.bakelite, 'Duy', { cast: false });
  const bulbProf = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, h = 0.07 + t * 0.058;
    // armut: boğaz → şişkin gövde → yuvarlak uç
    const rr = t < 0.25 ? 0.009 + t * 0.03 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.62) / 0.38, 2))) * 0.0275;
    bulbProf.push([Math.max(rr, t < 0.25 ? 0.009 : 0), h]);
  }
  bulbProf[bulbProf.length - 1][0] = 0;
  add(toShade(lathe(bulbProf, 40)), M.bulb, 'Ampul', { cast: false });

  // ışık: ampulden şapka ekseni yönünde
  const LP = H0.clone().addScaledVector(sdir, 0.1).applyMatrix4(FRAME);
  const LT = H0.clone().addScaledVector(sdir, 0.6).applyMatrix4(FRAME);
  api.light('spot', { name: 'Lamba ışığı', power: 520, color: '#ffc982', p: LP.toArray(), target: LT.toArray(), angle: 24, blend: 0.6, shadow: false, radius: 0.03 });
  { const o = api.find('Lamba ışığı'); const L = o?.userData?.light; if (L?.shadow) { L.shadow.camera.near = 0.01; L.shadow.camera.far = 5; L.shadow.camera.updateProjectionMatrix(); L.shadow.normalBias = 0.002; L.shadow.bias = -0.0002; } else console.error('ışık nesnesi yok', Object.keys(o?.userData || {})); }

  // ---------------- kablo ----------------
  const back = H0.clone().addScaledVector(sdir, 0.004);
  const cablePts = [
    back.clone().add(V(-0.006, 0, 0.012)),
    J2.clone().add(V(0.004, 0, 0.022)),
    J2.clone().add(V(-0.04, 0, 0.022)),
    J1.clone().lerp(J2, 0.45).add(V(0, 0, 0.015)),
    J1.clone().add(V(0.02, 0, 0.022)),
    J1.clone().add(V(-0.006, 0, 0.03)),           // orta eklemde gevşek kavis
    J1.clone().add(V(-0.03, 0, 0.012)),
    J0.clone().lerp(J1, 0.6).add(V(-0.02, 0, 0)),
    J0.clone().lerp(J1, 0.25).add(V(-0.022, 0, 0)),
    J0.clone().add(V(-0.03, 0, -0.01)),
    V(CX - 0.026, 0, 0.07),
    V(CX - 0.04, 0.0, 0.045),
    V(CX - 0.075, 0.005, 0.034),
    V(BX - 0.115, 0.012, 0.024),
    V(BX - 0.15, 0.02, 0.006),
    V(BX - 0.19, 0.04, 0.0036),
    V(BX - 0.26, 0.09, 0.0036),
    V(BX - 0.33, 0.1, 0.0036),
    V(BX - 0.42, 0.06, 0.0036),
  ];
  const curve = new THREE.CatmullRomCurve3(cablePts, false, 'centripetal');
  add(new THREE.TubeGeometry(curve, 360, 0.0034, 10, false), M.cable, 'Kumaş kablo');
  // kablo kelepçeleri (kol üzerinde iki adet)
  for (const t of [0.3, 0.58]) {
    const pnt = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const g = new THREE.TorusGeometry(0.0046, 0.0012, 8, 20);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, tan)); g.translate(pnt.x, pnt.y, pnt.z);
    add(g, M.steel, 'Kablo kelepçesi');
  }
  // döner anahtar (kablo üzerinde, masada)
  {
    const t = 0.92, pnt = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const g = lathe([[0, -0.022], [0.006, -0.0215], [0.011, -0.016], [0.012, -0.006], [0.012, 0.006], [0.011, 0.016], [0.006, 0.0215], [0, 0.022]], 32);
    g.rotateX(Math.PI / 2).scale(1, 0.75, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(Z, V(tan.x, tan.y, 0).normalize());
    g.applyQuaternion(q); g.translate(pnt.x, pnt.y, 0.009);
    add(g, M.bakelite, 'Kablo anahtarı');
    const k = cylZ(0.0055, 0.006, 20); k.translate(0, 0, 0); k.applyQuaternion(q); k.translate(pnt.x, pnt.y, 0.0145);
    add(k, M.brass, 'Anahtar düğmesi');
  }

  // ölçü denetimi (günlüğe)
  const box = new THREE.Box3();
  api.find?.('Döküm taban');
  console.error('J0', J0.toArray().map(v => v.toFixed(3)), 'J1', J1.toArray().map(v => v.toFixed(3)), 'J2', J2.toArray().map(v => v.toFixed(3)), 'mouth', H0.clone().addScaledVector(sdir, SH).toArray().map(v => v.toFixed(3)));
  void box;
}
