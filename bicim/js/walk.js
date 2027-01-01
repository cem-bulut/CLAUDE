// Yürüme kipi: birinci şahıs gezinme (WASD + fare bakışı), çarpışma, yerçekimi, basamak çıkma, uçma.
// Çarpışma, sahnedeki ağlara three-mesh-bvh ile kurulan sınır hacmi ağaçlarına atılan ışınlarla yapılır.
// Sahne betiği ayarları api.walk({...}) ile verir (bkz. BETIK.md › Yürüme kipi).
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from '../vendor/three-mesh-bvh.module.js';

const DEG = Math.PI / 180;

export const WALK_DEFAULTS = {
  eye: 1.62,        // göz yüksekliği (m)
  radius: 0.22,     // gövde yarıçapı
  step: 0.42,       // çıkılabilen en yüksek basamak
  speed: 1.5,       // yürüme hızı (m/sn); Shift ile koşma ×2,6
  fov: 62,
  start: null,      // [x, y, z] ayak konumu
  yaw: 0,           // bakış yönü (derece; 0 = +x, 90 = +y)
  pitch: 0,
  points: [],       // [{name, p: [x, y, z], yaw, pitch}] 1…9 tuşları
  ignore: [],       // çarpışmaya katılmayan ağ adları (düzenli ifade kaynağı ya da tam ad)
  solid: [],        // saydam olsa da çarpışan ağlar (ör. havuz suyu: üstünde yürünür, içine düşülmez)
};

export class WalkNav {
  /** ctx: { nav, scene, S, canvas, host, toast, onChange, getMeshes } */
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.fly = false;
    this.keys = new Set();
    this.P = new THREE.Vector3();     // ayak konumu
    this.vz = 0;
    this.yaw = 0; this.pitch = 0;     // radyan
    this.eyeZ = 0;                    // yumuşatılmış göz yüksekliği (basamakta sarsıntısız)
    this.ray = new THREE.Raycaster(); this.ray.firstHitOnly = true;
    this.colliders = [];
    this.touch = new Map();
    this.speedMul = 1;
    this._bind();
  }

  cfg() { return { ...WALK_DEFAULTS, ...(this.ctx.S.walk || {}) }; }

  /* ---------------- çarpışma kümesi ---------------- */
  buildColliders() {
    const c = this.cfg();
    const re = a => (a || []).map(s => s instanceof RegExp ? s : new RegExp('^(' + s + ')$'));
    const pats = re(c.ignore), sol = re(c.solid);
    const skip = name => pats.some(r => r.test(name)), solid = name => sol.some(r => r.test(name));
    this.colliders = [];
    let tris = 0;
    for (const o of this.ctx.getMeshes()) {
      if (!o.visible || !o.isMesh || o.isInstancedMesh) continue;
      const m = o.material, md = o.userData.mat || {};
      // cam ve yarı saydam yüzeylerden geçilir (sürme kapılar, küpeşte camı)
      if (!solid(o.name) && ((md.transmission || 0) > 0.5 || (md.opacity ?? 1) < 0.6 || m?.transmission > 0.5)) continue;
      if (skip(o.name)) continue;
      const g = o.geometry;
      if (!g?.attributes?.position) continue;
      if (!g.boundsTree) { g.computeBoundsTree = computeBoundsTree; g.computeBoundsTree({ maxLeafSize: 12 }); }
      o.raycast = acceleratedRaycast;
      o.updateMatrixWorld(true);
      this.colliders.push(o);
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    this.tris = tris;
  }
  releaseColliders() {
    for (const o of this.colliders) {
      delete o.raycast; // prototip yöntemine dön
      const g = o.geometry; if (g?.boundsTree) { g.disposeBoundsTree = disposeBoundsTree; g.disposeBoundsTree(); }
    }
    this.colliders = [];
  }
  cast(origin, dir, far) {
    this.ray.set(origin, dir); this.ray.far = far; this.ray.near = 0;
    const h = this.ray.intersectObjects(this.colliders, false);
    return h.length ? h[0] : null;
  }
  /** Ayağın altındaki zemin yüksekliği (yoksa null). from: ışının başladığı yükseklik. */
  floorAt(x, y, from, far = 60) {
    const h = this.cast(new THREE.Vector3(x, y, from), new THREE.Vector3(0, 0, -1), far);
    return h ? h.point.z : null;
  }

  /* ---------------- aç/kapat ---------------- */
  start(point) {
    if (this.active) return;
    const { nav, toast } = this.ctx;
    const c = this.cfg();
    nav.exitCameraView?.(); nav.ortho = false;
    this.saved = { target: nav.target.clone(), dist: nav.dist, yaw: nav.yaw, pitch: nav.pitch, fov: nav.persp.fov };
    const t0 = performance.now();
    this.buildColliders();
    const ms = Math.round(performance.now() - t0);
    this.active = true; this.fly = false; this.vz = 0; this.keys.clear();
    if (point) this.teleport(point);
    else if (c.start) this.teleport({ p: c.start, yaw: c.yaw, pitch: c.pitch });
    else {
      // görünüm kamerasının bulunduğu yerden başla
      const cam = nav.persp, d = cam.getWorldDirection(new THREE.Vector3());
      this.yaw = Math.atan2(d.y, d.x); this.pitch = 0;
      const p = cam.position.clone(), fz = this.floorAt(p.x, p.y, p.z + 0.5);
      this.P.set(p.x, p.y, fz ?? p.z - c.eye); this.fly = fz == null;
    }
    this.eyeZ = this.P.z + c.eye;
    nav.persp.fov = c.fov;
    nav.persp.layers.disable(1); // yardımcılar (ışık çizgileri, seçim kenarları, kamera simgeleri) gizli
    this.hud(true);
    this.apply();
    toast(`Yürüme kipi: ${this.colliders.length} çarpışma ağı (${Math.round(this.tris / 1000)} bin üçgen, ${ms} ms). Görünüme tıklayıp fareyle bakın; Esc çıkış`);
    this.ctx.onChange?.();
  }
  stop() {
    if (!this.active) return;
    const { nav } = this.ctx;
    this.active = false; this.keys.clear(); this.touch.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    this.releaseColliders();
    // yörünge görünümünü bulunduğunuz yerden sürdürün
    const e = this.eyePos(), f = this.dir();
    nav.dist = 3; nav.target.copy(e).addScaledVector(f, nav.dist);
    nav.yaw = this.yaw + Math.PI; nav.pitch = -this.pitch;
    nav.persp.fov = this.saved?.fov ?? 50;
    nav.persp.layers.enable(1);
    nav.update();
    this.hud(false);
    this.ctx.onChange?.();
  }
  toggle() { this.active ? this.stop() : this.start(); }

  teleport(pt) {
    const c = this.cfg(), [x, y, z] = pt.p;
    this.yaw = (pt.yaw ?? 0) * DEG; this.pitch = (pt.pitch ?? 0) * DEG;
    const fz = this.floorAt(x, y, z + c.eye, c.eye + 3);
    this.P.set(x, y, fz ?? z); this.vz = 0; this.eyeZ = this.P.z + c.eye;
    if (pt.name) this.ctx.toast(pt.name);
  }

  dir() { return new THREE.Vector3(Math.cos(this.pitch) * Math.cos(this.yaw), Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch)); }
  eyePos() { return new THREE.Vector3(this.P.x, this.P.y, this.eyeZ); }

  /** Kamerayı güncelle: ViewNav'ın yörünge kamerası gözün 1 m önüne hedef alarak kurulur. */
  apply() {
    const { nav } = this.ctx;
    nav.lookThrough = null; nav.ortho = false;
    nav.yaw = this.yaw + Math.PI; nav.pitch = -this.pitch; nav.dist = 1;
    nav.target.copy(this.eyePos()).addScaledVector(this.dir(), 1);
    nav.viewName = this.fly ? 'Uçma' : 'Yürüme';
    nav.update();
    nav.persp.near = 0.04; nav.persp.far = 20000; nav.persp.updateProjectionMatrix();
  }

  /* ---------------- hareket ---------------- */
  /** Yatay hareketi çarpışmaya göre kırp: dizden başa üç yükseklikte, merkez ve iki yandan ışın. */
  blocked(from, d) {
    const c = this.cfg(), len = d.length();
    if (len < 1e-6) return false;
    const u = d.clone().divideScalar(len), side = new THREE.Vector3(-u.y, u.x, 0);
    const top = this.eyeZ - this.P.z + 0.08;
    for (const h of [c.step + 0.06, 0.95, top]) {
      for (const s of [0, c.radius * 0.8, -c.radius * 0.8]) {
        const o = new THREE.Vector3(from.x + side.x * s, from.y + side.y * s, from.z + h);
        const hit = this.cast(o, u, len + c.radius);
        if (hit) {
          // neredeyse yatay yüzeyler (rampa, yamaç) duvar sayılmaz
          const n = hit.face?.normal?.clone().transformDirection(hit.object.matrixWorld);
          if (n && Math.abs(n.z) > 0.7) continue;
          return true;
        }
      }
    }
    return false;
  }
  tick(dt) {
    if (!this.active) return;
    dt = Math.min(dt, 0.05);
    const c = this.cfg(), K = this.keys;
    const run = K.has('ShiftLeft') || K.has('ShiftRight') ? 2.6 : 1;
    const sp = c.speed * run * this.speedMul * (this.fly ? 2.2 : 1);
    let fw = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    let st = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    let up = (K.has('KeyE') || K.has('Space') ? 1 : 0) - (K.has('KeyQ') || K.has('KeyC') ? 1 : 0);
    // dokunmatik çubuk
    if (this.stick) { fw += -this.stick.dy; st += this.stick.dx; }
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const mv = new THREE.Vector3(cy * fw + sy * st, sy * fw - cy * st, 0);
    if (mv.lengthSq() > 1) mv.normalize();
    mv.multiplyScalar(sp * dt);

    if (this.fly) {
      // uçma: çarpışmasız, bakış yönünde
      const f = this.dir();
      this.P.x += mv.x; this.P.y += mv.y; this.P.z += f.z * fw * sp * dt + up * sp * dt;
      this.eyeZ = this.P.z + c.eye;
    } else {
      // yatay: tam hareket, olmazsa eksenler boyunca kayma
      if (mv.lengthSq() > 0) {
        const tryMove = d => { if (this.blocked(this.P, d)) return false; const fz = this.floorAt(this.P.x + d.x, this.P.y + d.y, this.P.z + c.step); if (fz == null && this.floorAt(this.P.x + d.x, this.P.y + d.y, this.P.z + c.step, 200) == null) return false; this.P.x += d.x; this.P.y += d.y; return true; };
        if (!tryMove(mv)) { if (!tryMove(new THREE.Vector3(mv.x, 0, 0))) tryMove(new THREE.Vector3(0, mv.y, 0)); }
      }
      // dikey: basamak çık, düş
      const fz = this.floorAt(this.P.x, this.P.y, this.P.z + c.step, 200);
      if (up > 0 && this.grounded) this.vz = 3.6; // zıpla
      this.vz -= 9.81 * dt;
      let z = this.P.z + this.vz * dt;
      if (fz != null && z <= fz) { z = fz; this.vz = 0; this.grounded = true; } else this.grounded = fz != null && z - fz < 0.02;
      this.P.z = z;
      // göz yüksekliği basamakta yumuşak (≈0,1 sn)
      const tgt = this.P.z + c.eye, k = 1 - Math.pow(0.0005, dt);
      this.eyeZ = Math.abs(tgt - this.eyeZ) > 0.6 ? tgt : this.eyeZ + (tgt - this.eyeZ) * k;
    }
    this.apply();
    this.updateHud();
  }

  /* ---------------- girdi ---------------- */
  _bind() {
    const { canvas, host } = this.ctx;
    const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    window.addEventListener('keydown', e => {
      if (!this.active) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const code = e.code;
      if (code === 'Escape') { if (document.pointerLockElement) document.exitPointerLock(); else this.stop(); return stop(e); }
      if (code === 'KeyF' || code === 'KeyG') { this.fly = !this.fly; this.vz = 0; this.ctx.toast(this.fly ? 'Uçma: çarpışma ve yerçekimi kapalı (E/Q yukarı/aşağı)' : 'Yürüme: çarpışma ve yerçekimi açık'); return stop(e); }
      if (/^Digit[1-9]$/.test(code)) { const p = this.cfg().points?.[+code.slice(5) - 1]; if (p) this.teleport(p); return stop(e); }
      if (code === 'KeyH') { this.hudEl?.classList.toggle('mini'); return stop(e); }
      if (code === 'Equal' || code === 'NumpadAdd') { this.speedMul = Math.min(4, this.speedMul * 1.25); return stop(e); }
      if (code === 'Minus' || code === 'NumpadSubtract') { this.speedMul = Math.max(0.25, this.speedMul / 1.25); return stop(e); }
      if (e.ctrlKey || e.metaKey) return; // Ctrl+S vb. uygulamaya kalsın
      this.keys.add(code); stop(e);
    }, true);
    window.addEventListener('keyup', e => { if (this.active) { this.keys.delete(e.code); if (e.key === 'Shift') { this.keys.delete('ShiftLeft'); this.keys.delete('ShiftRight'); } } }, true);
    window.addEventListener('blur', () => this.keys.clear());
    // fare: tıkla → imleç kilidi; kilitliyken hareket bakışı çevirir. Kilit yoksa sol tuşla sürükleyerek bakılır.
    let drag = null;
    host.addEventListener('pointerdown', e => {
      if (!this.active) return;
      if (e.target !== canvas) return;
      stop(e);
      if (e.pointerType === 'touch') {
        const r = canvas.getBoundingClientRect(), left = e.clientX - r.left < r.width * 0.4;
        this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, move: left });
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }
      if (e.button === 2) { this.stop(); return; }
      if (!document.pointerLockElement && canvas.requestPointerLock) {
        try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* yok */ }
      }
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    }, true);
    host.addEventListener('pointermove', e => {
      if (!this.active) return;
      const t = this.touch.get(e.pointerId);
      if (t) {
        stop(e);
        if (t.move) this.stick = { dx: THREE.MathUtils.clamp((e.clientX - t.x0) / 60, -1, 1), dy: THREE.MathUtils.clamp((e.clientY - t.y0) / 60, -1, 1) };
        else { this.look(e.clientX - t.x, e.clientY - t.y, 0.005); }
        t.x = e.clientX; t.y = e.clientY;
        return;
      }
      if (document.pointerLockElement === canvas) { stop(e); this.look(e.movementX, e.movementY, 0.0022); return; }
      if (drag) { stop(e); this.look(e.clientX - drag.x, e.clientY - drag.y, 0.004); drag = { x: e.clientX, y: e.clientY }; }
    }, true);
    const up = e => {
      if (!this.active) return;
      const t = this.touch.get(e.pointerId);
      if (t) { if (t.move) this.stick = null; this.touch.delete(e.pointerId); }
      drag = null; stop(e);
    };
    host.addEventListener('pointerup', up, true);
    host.addEventListener('pointercancel', up, true);
    host.addEventListener('wheel', e => { if (!this.active) return; stop(e); this.speedMul = THREE.MathUtils.clamp(this.speedMul * (e.deltaY > 0 ? 0.85 : 1.18), 0.25, 4); this.updateHud(true); }, { capture: true, passive: false });
    host.addEventListener('contextmenu', e => { if (this.active) stop(e); }, true);
  }
  look(dx, dy, k) {
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -85 * DEG, 85 * DEG);
  }

  /* ---------------- bilgi kutusu ---------------- */
  hud(on) {
    if (!on) { this.hudEl?.remove(); this.hudEl = null; return; }
    const el = document.createElement('div');
    el.id = 'walk-hud';
    const pts = (this.cfg().points || []).map((p, i) => `<b>${i + 1}</b> ${p.name}`).join(' · ');
    el.innerHTML = `<div class="wh-t">🚶 Yürüme kipi <span class="wh-s"></span></div>
      <div class="wh-b">Tıkla: fareyle bak · <b>W A S D</b>/oklar: yürü · <b>Shift</b>: koş · <b>Boşluk</b>: zıpla ·
      <b>F</b>: uç (E/Q yukarı/aşağı) · tekerlek / <b>+ −</b>: hız · <b>H</b>: kutuyu küçült · <b>Esc</b>: çık${pts ? '<br>Noktalar: ' + pts : ''}
      <br><span class="dim">Dokunmatik: sol bölgede sürükle = yürü, sağda sürükle = bak</span></div>`;
    this.ctx.host.append(el);
    this.hudEl = el;
  }
  updateHud(force) {
    const s = this.hudEl?.querySelector('.wh-s'); if (!s) return;
    const now = performance.now(); if (!force && now - (this._hudT || 0) < 200) return; this._hudT = now;
    s.textContent = `${this.fly ? 'uçuyor' : 'yürüyor'} · hız ×${this.speedMul.toFixed(2)} · (${this.P.x.toFixed(1)}, ${this.P.y.toFixed(1)}, ${this.P.z.toFixed(2)}) · yön ${Math.round(((this.yaw / DEG) % 360 + 360) % 360)}°`;
  }
}
