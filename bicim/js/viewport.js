// Görünüm kamerası: Blender tarzı turntable yörünge (Z yukarı), kaydırma, yakınlaştırma, ortografik geçiş.
import * as THREE from 'three';

const DEG = Math.PI / 180;

export class ViewNav {
  constructor() {
    this.target = new THREE.Vector3(0, 0, 0);
    this.dist = 14;
    this.yaw = -62 * DEG;
    this.pitch = 26 * DEG;
    this.ortho = false;
    this.autoPersp = true; // Hazır görünümden yörüngeye geçince perspektife dön
    this.viewName = 'Kullanıcı';
    this.persp = new THREE.PerspectiveCamera(50, 1, 0.01, 2000);
    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
    for (const c of [this.persp, this.orthoCam]) { c.up.set(0, 0, 1); c.layers.enable(1); }
    this.lookThrough = null; // sahne kamerası nesnesi (Numpad 0)
    this.camView = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    this.camView.layers.enable(1);
    this.aspect = 1;
    this.update();
  }
  get camera() {
    if (this.lookThrough) return this.camView;
    return this.ortho ? this.orthoCam : this.persp;
  }
  forward() {
    return new THREE.Vector3(-Math.cos(this.pitch) * Math.cos(this.yaw), -Math.cos(this.pitch) * Math.sin(this.yaw), -Math.sin(this.pitch));
  }
  update() {
    const f = this.forward();
    const pos = this.target.clone().addScaledVector(f, -this.dist);
    for (const c of [this.persp, this.orthoCam]) {
      c.position.copy(pos);
      if (Math.abs(Math.sin(this.pitch)) > 0.9999) {
        // Tam üstten/alttan bakışta yukarı vektörü yaw'dan türet
        c.up.set(-Math.cos(this.yaw), -Math.sin(this.yaw), 0).multiplyScalar(Math.sign(this.pitch));
      } else c.up.set(0, 0, 1);
      c.lookAt(this.target);
    }
    const h = this.dist * Math.tan((this.persp.fov * DEG) / 2);
    Object.assign(this.orthoCam, { left: -h * this.aspect, right: h * this.aspect, top: h, bottom: -h });
    this.orthoCam.updateProjectionMatrix();
    this.persp.aspect = this.aspect;
    this.persp.near = Math.max(0.001, this.dist / 2000);
    this.persp.far = Math.max(1000, this.dist * 100);
    this.persp.updateProjectionMatrix();
  }
  // Kamera görünümü: render karesi görünümün %92'sine sığacak şekilde biraz uzaklaşır. Kare oranını döndürür.
  syncCamView(renderAspect) {
    const src = this.lookThrough.userData.cam, v = this.camView;
    this.lookThrough.updateMatrixWorld(true);
    src.matrixWorld.decompose(v.position, v.quaternion, v.scale);
    const fill = 0.92, frac = this.aspect >= renderAspect ? fill : fill * this.aspect / renderAspect;
    const t = Math.tan((src.fov * DEG) / 2) / frac;
    v.fov = (2 * Math.atan(t)) / DEG; v.aspect = this.aspect; v.near = src.near; v.far = src.far;
    v.updateProjectionMatrix(); v.updateMatrixWorld(true);
    return frac;
  }
  resize(w, h) { this.aspect = w / Math.max(1, h); this.update(); }
  exitCameraView() {
    if (!this.lookThrough) return;
    const c = this.lookThrough.userData.cam;
    c.updateMatrixWorld();
    const pos = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld);
    this.lookThrough = null;
    this.dist = Math.max(1, pos.length() * 0.8);
    this.target.copy(pos).addScaledVector(fwd, this.dist);
    this.pitch = Math.asin(THREE.MathUtils.clamp(-fwd.z, -1, 1));
    this.yaw = Math.atan2(-fwd.y, -fwd.x);
    this.viewName = 'Kullanıcı';
    this.update();
  }
  orbit(dx, dy) {
    this.exitCameraView();
    this.yaw -= dx * 0.008;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.008, -89.9 * DEG, 89.9 * DEG);
    if (this.viewName !== 'Kullanıcı' && this.autoPersp && this._autoOrtho) { this.ortho = false; this._autoOrtho = false; }
    this.viewName = 'Kullanıcı';
    this.update();
  }
  pan(dx, dy, height) {
    this.exitCameraView();
    const s = (2 * this.dist * Math.tan((this.persp.fov * DEG) / 2)) / Math.max(1, height);
    const cam = this.camera;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    this.target.addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
    this.update();
  }
  zoom(factor) {
    this.exitCameraView();
    this.dist = THREE.MathUtils.clamp(this.dist * factor, 0.05, 5000);
    this.update();
  }
  setView(name) {
    this.exitCameraView();
    const views = {
      front: ['Ön', -90, 0], back: ['Arka', 90, 0], right: ['Sağ', 0, 0], left: ['Sol', 180, 0],
      top: ['Üst', -90, 90], bottom: ['Alt', -90, -90],
    };
    const v = views[name];
    if (!v) return;
    this.viewName = v[0];
    this.yaw = v[1] * DEG;
    this.pitch = THREE.MathUtils.clamp(v[2] * DEG, -89.999 * DEG, 89.999 * DEG);
    if (this.autoPersp && !this.ortho) { this.ortho = true; this._autoOrtho = true; }
    this.update();
  }
  frameSphere(sphere) {
    this.exitCameraView();
    this.target.copy(sphere.center);
    const r = Math.max(0.1, sphere.radius);
    this.dist = r / Math.sin((this.persp.fov * DEG) / 2) * 1.15;
    this.update();
  }
  label() {
    if (this.lookThrough) return 'Kamera Perspektif';
    return this.viewName + (this.ortho ? ' Ortografik' : ' Perspektif');
  }
}

// Sağ üstteki eksen gizmosu (2B tuval). Tıklayınca hizalar, sürükleyince döndürür.
export class NavGizmo {
  constructor(canvas, nav, onChange) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.nav = nav; this.onChange = onChange;
    this.size = 96; this.hover = null; this.circles = [];
    const dpr = window.devicePixelRatio || 1;
    canvas.width = this.size * dpr; canvas.height = this.size * dpr;
    canvas.style.width = canvas.style.height = this.size + 'px';
    this.ctx.scale(dpr, dpr);
    let drag = null;
    canvas.addEventListener('pointerdown', e => {
      e.stopPropagation(); canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: false };
    });
    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      this.hover = this.hit(e.clientX - r.left, e.clientY - r.top);
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
        if (drag.moved) { nav.orbit(dx * 1.4, dy * 1.4); drag.x = e.clientX; drag.y = e.clientY; onChange(); }
      }
    });
    canvas.addEventListener('pointerup', e => {
      if (drag && !drag.moved) {
        const r = canvas.getBoundingClientRect();
        const h = this.hit(e.clientX - r.left, e.clientY - r.top);
        if (h) { nav.setView(h); onChange(); }
      }
      drag = null;
    });
    canvas.addEventListener('pointerleave', () => { this.hover = null; });
  }
  hit(x, y) {
    for (let i = this.circles.length - 1; i >= 0; i--) {
      const c = this.circles[i];
      if ((x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r) return c.view;
    }
    return null;
  }
  draw() {
    const { ctx, size } = this, cx = size / 2, cy = size / 2, R = size / 2 - 12;
    ctx.clearRect(0, 0, size, size);
    if (this.hover !== null || this._bg) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(cx, cy, size / 2 - 1, 0, Math.PI * 2); ctx.fill();
    }
    const cam = this.nav.camera;
    const inv = new THREE.Matrix4().copy(cam.matrixWorld).invert();
    const axes = [
      { d: [1, 0, 0], col: '#ff3352', label: 'X', view: 'right' },
      { d: [0, 1, 0], col: '#8bdc00', label: 'Y', view: 'back' },
      { d: [0, 0, 1], col: '#2890ff', label: 'Z', view: 'top' },
      { d: [-1, 0, 0], col: '#ff3352', label: '', view: 'left' },
      { d: [0, -1, 0], col: '#8bdc00', label: '', view: 'front' },
      { d: [0, 0, -1], col: '#2890ff', label: '', view: 'bottom' },
    ].map(a => {
      const v = new THREE.Vector3(...a.d).transformDirection(inv);
      return { ...a, x: cx + v.x * R, y: cy - v.y * R, z: v.z };
    }).sort((a, b) => a.z - b.z);
    this.circles = [];
    for (const a of axes) {
      if (a.label) {
        ctx.strokeStyle = a.col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(a.x, a.y); ctx.stroke();
      }
      const r = a.label ? 8 : 7;
      ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      if (a.label) { ctx.fillStyle = a.col; ctx.fill(); }
      else { ctx.fillStyle = a.col + '55'; ctx.fill(); ctx.strokeStyle = a.col; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (this.hover === a.view) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (a.label) {
        ctx.fillStyle = '#111'; ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.label, a.x, a.y + 0.5);
      }
      this.circles.push({ x: a.x, y: a.y, r, view: a.view });
    }
  }
}
