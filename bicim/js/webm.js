// Kare-doğru video çıktısı: WebCodecs VideoEncoder (VP9/VP8) + küçük bir WebM (Matroska) yazıcı.
// Gerçek zamanlı kayıt değildir; her kare kendi zaman damgasıyla kodlanır, böylece yavaş render'da da video doğru hızda oynar.

// Yüksek düzey (5.x) 4K/60 fps içindir; desteklenmezse alt düzeylere inilir
const CODECS = ['vp09.00.52.08', 'vp09.00.51.08', 'vp09.00.50.08', 'vp09.00.41.08', 'vp09.00.40.08', 'vp09.00.10.08', 'vp8'];

export function videoSupported() { return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'; }

async function pickCodec(width, height, fps, bitrate) {
  for (const codec of CODECS) {
    const cfg = { codec, width, height, bitrate, framerate: fps, latencyMode: 'quality' };
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch { /* sonraki */ }
  }
  throw new Error('Bu tarayıcı VP9/VP8 video kodlamayı desteklemiyor');
}

// draw(i): i. kareyi source tuvaline çizer. onProgress(i+1, n). signal: AbortSignal.
export async function encodeWebM({ width, height, fps, frames, source, draw, mbps = 8, onProgress, signal }) {
  if (!videoSupported()) throw new Error('Tarayıcınız WebCodecs (VideoEncoder) desteklemiyor. Güncel Chrome, Edge ya da Firefox kullanın.');
  const cfg = await pickCodec(width, height, fps, Math.round(mbps * 1e6));
  const chunks = [];
  let failure = null;
  const enc = new VideoEncoder({
    output: chunk => {
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
      chunks.push({ ms: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key', data });
    },
    error: e => { failure = e; },
  });
  enc.configure(cfg);
  const gop = Math.max(1, Math.round(fps * 2));
  try {
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
      if (failure) throw failure;
      await draw(i);
      const vf = new VideoFrame(source, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(vf, { keyFrame: i % gop === 0 });
      vf.close();
      while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2));
      onProgress?.(i + 1, frames);
      await new Promise(r => setTimeout(r, 0)); // arayüz nefes alsın
    }
    await enc.flush();
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
  if (failure) throw failure;
  return muxWebM({ codec: cfg.codec, width, height, fps, durationMs: (frames * 1000) / fps, chunks });
}

/* ---------- EBML / WebM yazıcı ---------- */
const te = new TextEncoder();
function sizeBytes(n) { // 8 baytlık vint boyutu
  const b = new Uint8Array(8); b[0] = 0x01;
  for (let i = 7; i >= 1; i--) { b[i] = n % 256; n = Math.floor(n / 256); }
  return b;
}
function uintBytes(n) {
  const out = [];
  do { out.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0);
  return new Uint8Array(out);
}
function floatBytes(n) { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, n); return b; }
function concat(parts) {
  const len = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(len);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function el(id, ...children) {
  const body = concat(children.map(c => (typeof c === 'string' ? te.encode(c) : c)));
  return concat([new Uint8Array(id), sizeBytes(body.length), body]);
}
const u = (id, n) => el(id, uintBytes(n));

export function muxWebM({ codec, width, height, fps, durationMs, chunks }) {
  const header = el([0x1a, 0x45, 0xdf, 0xa3],
    u([0x42, 0x86], 1), u([0x42, 0xf7], 1), u([0x42, 0xf2], 4), u([0x42, 0xf3], 8),
    el([0x42, 0x82], 'webm'), u([0x42, 0x87], 2), u([0x42, 0x85], 2));
  const info = el([0x15, 0x49, 0xa9, 0x66],
    u([0x2a, 0xd7, 0xb1], 1000000),
    el([0x44, 0x89], floatBytes(durationMs)),
    el([0x4d, 0x80], 'Biçim'), el([0x57, 0x41], 'Biçim'));
  const tracks = el([0x16, 0x54, 0xae, 0x6b],
    el([0xae],
      u([0xd7], 1), u([0x73, 0xc5], 1), u([0x83], 1),
      el([0x86], codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8'),
      u([0x23, 0xe3, 0x83], Math.round(1e9 / fps)),
      el([0xe0], u([0xb0], width), u([0xba], height))));
  // Her anahtar karede (ya da 30 sn'de bir) yeni küme
  const clusters = [];
  let cur = null;
  const flush = () => { if (cur) clusters.push(el([0x1f, 0x43, 0xb6, 0x75], u([0xe7], cur.ms), ...cur.blocks)); };
  chunks.sort((a, b) => a.ms - b.ms);
  for (const c of chunks) {
    if (!cur || c.key || c.ms - cur.ms > 30000) { flush(); cur = { ms: c.ms, blocks: [] }; }
    const rel = c.ms - cur.ms;
    const head = new Uint8Array([0x81, (rel >> 8) & 0xff, rel & 0xff, c.key ? 0x80 : 0x00]);
    cur.blocks.push(el([0xa3], head, c.data));
  }
  flush();
  const body = [info, tracks, ...clusters];
  const segLen = body.reduce((s, p) => s + p.length, 0);
  const segHead = concat([new Uint8Array([0x18, 0x53, 0x80, 0x67]), sizeBytes(segLen)]);
  return new Blob([header, segHead, ...body], { type: 'video/webm' });
}
