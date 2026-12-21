// tools/insan/onizleme.mjs: tarayıcısız hızlı önizleme. Üçgen ağını yazılım rasterleştiricisiyle PNG'ye çizer
// (z-tamponu, köşe normali ara değerli Lambert + dolgu + kenar ışığı). Heykel yinelemesi için.
import fs from 'node:fs';
import zlib from 'node:zlib';

export function writePNG(file, W, H, rgb) {
  const crcT = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c; }
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; for (let x = 0; x < W * 3; x++) raw[y * (W * 3 + 1) + 1 + x] = rgb[y * W * 3 + x]; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/**
 * views: [{eye:[x,y,z], at:[x,y,z], fov (derece) | ortho (yarı yükseklik m), up?}], her biri W×H; yan yana döşenir.
 * opt.color(v) → [r,g,b] 0..1 köşe rengi (isteğe bağlı), opt.wire: kenarları çiz.
 */
export function render(file, P, T, views, W = 512, H = 512, opt = {}) {
  const cols = opt.cols || views.length, rows = Math.ceil(views.length / cols);
  const IW = W * cols, IH = H * rows, img = new Uint8Array(IW * IH * 3);
  // köşe normalleri
  const N = new Float64Array(P.length);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  const nv = P.length / 3;
  views.forEach((V, vi) => {
    const ox = (vi % cols) * W, oy = Math.floor(vi / cols) * H;
    const e = V.eye, at = V.at, up = V.up || [0, 0, 1];
    let f = [at[0] - e[0], at[1] - e[1], at[2] - e[2]]; let l = Math.hypot(...f); f = f.map(x => x / l);
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; l = Math.hypot(...r); r = r.map(x => x / l);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const foc = V.ortho ? 0 : (H / 2) / Math.tan((V.fov || 30) * Math.PI / 360);
    const sx = new Float64Array(nv), sy = new Float64Array(nv), sz = new Float64Array(nv);
    for (let v = 0; v < nv; v++) {
      const dx = P[v * 3] - e[0], dy = P[v * 3 + 1] - e[1], dz = P[v * 3 + 2] - e[2];
      const cx = dx * r[0] + dy * r[1] + dz * r[2], cy = dx * u[0] + dy * u[1] + dz * u[2], cz = dx * f[0] + dy * f[1] + dz * f[2];
      if (V.ortho) { const s = (H / 2) / V.ortho; sx[v] = W / 2 + cx * s; sy[v] = H / 2 - cy * s; sz[v] = cz; }
      else { sx[v] = W / 2 + cx / cz * foc; sy[v] = H / 2 - cy / cz * foc; sz[v] = cz; }
    }
    const zb = new Float64Array(W * H).fill(1e9), nb = new Float32Array(W * H * 3), cb = opt.color ? new Float32Array(W * H * 3) : null;
    const cv = opt.color ? Array.from({ length: nv }, (_, v) => opt.color(v)) : null;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      if (sz[a] <= 0.01 || sz[b] <= 0.01 || sz[c] <= 0.01) continue;
      const x0 = Math.max(0, Math.floor(Math.min(sx[a], sx[b], sx[c]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sx[a], sx[b], sx[c])));
      const y0 = Math.max(0, Math.floor(Math.min(sy[a], sy[b], sy[c]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sy[a], sy[b], sy[c])));
      const den = (sy[b] - sy[c]) * (sx[a] - sx[c]) + (sx[c] - sx[b]) * (sy[a] - sy[c]); if (Math.abs(den) < 1e-12) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((sy[b] - sy[c]) * (px - sx[c]) + (sx[c] - sx[b]) * (py - sy[c])) / den, w1 = ((sy[c] - sy[a]) * (px - sx[c]) + (sx[a] - sx[c]) * (py - sy[c])) / den, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * sz[a] + w1 * sz[b] + w2 * sz[c];
        const i = y * W + x; if (z >= zb[i]) continue; zb[i] = z;
        for (let k = 0; k < 3; k++) nb[i * 3 + k] = w0 * N[a * 3 + k] + w1 * N[b * 3 + k] + w2 * N[c * 3 + k];
        if (cb) for (let k = 0; k < 3; k++) cb[i * 3 + k] = w0 * cv[a][k] + w1 * cv[b][k] + w2 * cv[c][k];
      }
    }
    // ışıklar (kamera uzayına göre): anahtar sol üst önden, dolgu sağdan, kenar arkadan
    const L1 = norm(add3(add3(scale3(r, -0.6), scale3(u, 0.7)), scale3(f, -0.8))), L2 = norm(add3(scale3(r, 0.8), scale3(f, -0.4))), L3 = norm(add3(scale3(f, 0.6), scale3(u, 0.5)));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, o = ((oy + y) * IW + ox + x) * 3;
      if (zb[i] >= 1e9) { const g = 40 + 25 * y / H; img[o] = g; img[o + 1] = g; img[o + 2] = g + 6; continue; }
      let nx = nb[i * 3], ny = nb[i * 3 + 1], nz = nb[i * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const d1 = Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]), d2 = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]), d3 = Math.max(0, nx * L3[0] + ny * L3[1] + nz * L3[2]);
      // yarım küre ortam: yukarı bakan daha aydınlık
      const amb = 0.18 + 0.10 * (nz * 0.5 + 0.5);
      const base = cb ? [cb[i * 3], cb[i * 3 + 1], cb[i * 3 + 2]] : (opt.base || [0.80, 0.66, 0.58]);
      const vdn = -(nx * f[0] + ny * f[1] + nz * f[2]);
      const hx = L1[0] - f[0], hy = L1[1] - f[1], hz = L1[2] - f[2], hl = Math.hypot(hx, hy, hz) || 1;
      const spec = 0.18 * Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 30);
      for (let k = 0; k < 3; k++) { const c = base[k] * (amb + 0.85 * d1 + 0.25 * d2 + 0.35 * d3 * (1 - vdn)) + spec; img[o + k] = Math.round(255 * Math.min(1, Math.pow(Math.max(0, c), 1 / 2.2))); }
    }
  });
  writePNG(file, IW, IH, img);
}
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
