// Geometri ve tuval yardımcıları: dekor, simge ve araç dosyaları bunları kullanır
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

