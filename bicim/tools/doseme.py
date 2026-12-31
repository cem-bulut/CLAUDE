#!/usr/bin/env python3
"""Döşemeli (tile) render için plan ve birleştirme.

Büyük ışın izlenmiş kareler arka plan iş süresini aşar. Kare, kenarları örtüşen dikdörtgenlere bölünür,
her biri `tools/render.mjs --tile x,y,w,h` ile ayrı işlenir ve burada yumuşak geçişle birleştirilir.
Ekran konumuna bağlı son işlem (vinyet, yanal renk sapması, gren) döşemelerde kapalıdır; tam karede uygulanır.

  python3 tools/doseme.py plan 2560 1072 2 2 64
      → her satır: x,y,w,h  (render.mjs --tile için)
  python3 tools/doseme.py birlestir cikti.png 2560 1072 --vignette 0.24 --chroma 0.3 --grain 0.02 \\
      d0.png@0,0 d1.png@1248,0 ...
"""
import sys, math
import numpy as np
from PIL import Image


def plan(W, H, nx, ny, ov):
    xs = [round(i * W / nx) for i in range(nx + 1)]
    ys = [round(j * H / ny) for j in range(ny + 1)]
    out = []
    for j in range(ny):
        for i in range(nx):
            x0 = max(0, xs[i] - ov); x1 = min(W, xs[i + 1] + ov)
            y0 = max(0, ys[j] - ov); y1 = min(H, ys[j + 1] + ov)
            out.append((x0, y0, x1 - x0, y1 - y0))
    return out


def feather(w, h, x, y, W, H, ov):
    """Örtüşme bölgesinde doğrusal ağırlık; kare kenarında tam ağırlık."""
    def ramp(n, a0, a1, N):
        r = np.ones(n, np.float32)
        if a0 > 0:
            k = min(2 * ov, n)
            r[:k] = np.minimum(r[:k], (np.arange(k) + 0.5) / k)
        if a0 + n < N:
            k = min(2 * ov, n)
            r[n - k:] = np.minimum(r[n - k:], ((np.arange(k)[::-1]) + 0.5) / k)
        return r
    return np.outer(ramp(h, y, y + h, H), ramp(w, x, x + w, W))


def birlestir(out, W, H, tiles, vignette=0.0, chroma=0.0, grain=0.0, ov=64, seed=1):
    acc = np.zeros((H, W, 3), np.float64); wsum = np.zeros((H, W), np.float64)
    for path, x, y in tiles:
        im = np.asarray(Image.open(path).convert('RGB'), np.float64) / 255.0
        h, w = im.shape[:2]
        wt = feather(w, h, x, y, W, H, ov)
        acc[y:y + h, x:x + w] += im * wt[..., None]; wsum[y:y + h, x:x + w] += wt
    d = acc / np.maximum(wsum, 1e-6)[..., None]
    yy, xx = np.mgrid[0:H, 0:W]
    u = (xx + 0.5) / W - 0.5; v = 0.5 - (yy + 0.5) / H
    asp = W / H
    if chroma > 0:   # kırmızı dışa, mavi içe (render.mjs ile aynı: piksel cinsinden, kenarda büyür)
        L = np.hypot(u * asp, v)
        ox = u * chroma / H * 2.0 * L * W; oy = -v * chroma / H * 2.0 * L * H
        def samp(c, sx, sy):
            X = np.clip(xx + sx, 0, W - 1); Y = np.clip(yy + sy, 0, H - 1)
            x0 = np.floor(X).astype(int); y0 = np.floor(Y).astype(int); x1 = np.minimum(x0 + 1, W - 1); y1 = np.minimum(y0 + 1, H - 1)
            fx = X - x0; fy = Y - y0
            return (c[y0, x0] * (1 - fx) + c[y0, x1] * fx) * (1 - fy) + (c[y1, x0] * (1 - fx) + c[y1, x1] * fx) * fy
        r = samp(d[..., 0], ox, oy); b = samp(d[..., 2], -ox, -oy)
        d = np.stack([r, d[..., 1], b], -1)
    if vignette > 0:
        q = np.hypot(u * asp, v) * 1.15
        t = np.clip((q - 0.25) / 0.8, 0, 1); s = t * t * (3 - 2 * t)
        d *= (1 - vignette * s)[..., None]
    if grain > 0:
        rng = np.random.default_rng(seed)
        g = rng.random((H, W)) + rng.random((H, W)) - 1.0
        l = d @ np.array([0.2126, 0.7152, 0.0722])
        d += (g * grain * (0.35 + 1.3 * l * (1 - l) * 2))[..., None]
    Image.fromarray((np.clip(d, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] not in ('plan', 'birlestir'):
        print(__doc__); sys.exit(1)
    if a[0] == 'plan':
        W, H, nx, ny = map(int, a[1:5]); ov = int(a[5]) if len(a) > 5 else 64
        for t in plan(W, H, nx, ny, ov): print('%d,%d,%d,%d' % t)
    else:
        out, W, H = a[1], int(a[2]), int(a[3])
        opts = {'vignette': 0.0, 'chroma': 0.0, 'grain': 0.0, 'ov': 64}
        tiles, i = [], 4
        while i < len(a):
            if a[i].startswith('--'):
                opts[a[i][2:]] = float(a[i + 1]); i += 2; continue
            p, xy = a[i].rsplit('@', 1); x, y = map(int, xy.split(','))
            tiles.append((p, x, y)); i += 1
        birlestir(out, W, H, tiles, opts['vignette'], opts['chroma'], opts['grain'], int(opts['ov']))
        print('birleştirildi:', out)
