// Sinematik son işleme: HDR (yarım kayan nokta) sahne, hareket bulanıklığı (alt kare birikimi),
// alan derinliği, bloom (çift filtreleme), pozlama, renk düzeltme, ton eşleme, vinyet ve film greni.
import * as THREE from 'three';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function rt(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, ...opts });
}

export const POST_DEFAULTS = {
  enabled: true,
  samples: 4,          // ÇÖB (MSAA) örnek sayısı
  motionBlur: 0,       // alt kare sayısı (0/1 = kapalı)
  shutter: 0.5,        // kare süresinin açık kalan oranı (180° deklanşör)
  bloom: 0.35, bloomRadius: 0.6, bloomThreshold: 0.9,
  exposure: 0,         // EV
  contrast: 1.05, saturation: 1.05, temperature: 0, tint: 0,
  lift: [0, 0, 0], gain: [1, 1, 1],
  vignette: 0.3, grain: 0.03,
  // film görünümü: S eğrisi (0–1), gölge/ışık renk tonlaması (ekran uzayında eklenir), halasyon (bloom rengi),
  // yanal renk sapması (kenarda piksel), gren boyutu
  curve: 0, shadowTint: [0, 0, 0], highlightTint: [0, 0, 0], bloomTint: [1, 1, 1], chroma: 0, grainSize: 1,
  dof: false, focus: 10, fstop: 2.8, dofMax: 0.02, dofScale: 2,
};

export class PostFX {
  constructor(renderer) {
    this.r = renderer;
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadScene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.size = [0, 0];
    this.mats = {
      copy: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
        uniforms: { t: { value: null }, k: { value: 1 } },
        fragmentShader: `uniform sampler2D t; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb * k, 1.0); }`,
      }),
      dof: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
        uniforms: { t: { value: null }, tDepth: { value: null }, near: { value: 0.1 }, far: { value: 100 }, focus: { value: 10 }, aperture: { value: 0.1 }, maxR: { value: 10 }, res: { value: new THREE.Vector2() } },
        fragmentShader: `uniform sampler2D t; uniform sampler2D tDepth; uniform float near, far, focus, aperture, maxR; uniform vec2 res; varying vec2 vUv;
          float lin(float d){ return near * far / (far - d * (far - near)); }
          float coc(vec2 uv){ float z = lin(texture2D(tDepth, uv).x); return min(aperture * abs(z - focus) / max(z, 1e-3), maxR); }
          void main(){
            float c0 = coc(vUv);
            vec3 acc = texture2D(t, vUv).rgb; float wsum = 1.0;
            if (c0 > 0.5) {
              for (int i = 1; i < 48; i++) {
                float fi = float(i);
                float r = sqrt(fi / 48.0) * c0;
                float a = fi * 2.39996323;
                vec2 uv = vUv + vec2(cos(a), sin(a)) * r / res;
                float cs = coc(uv);
                // Odak dışındaki örnek kendi bulanıklık yarıçapı kadar etkiler (keskin nesnelerin sızmasını azaltır)
                float w = smoothstep(r - 1.0, r + 1.0, max(cs, c0 * 0.35));
                acc += texture2D(t, uv).rgb * w; wsum += w;
              }
            }
            gl_FragColor = vec4(acc / wsum, 1.0);
          }`,
      }),
      bright: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
        uniforms: { t: { value: null }, threshold: { value: 1 }, exposure: { value: 1 } },
        fragmentShader: `uniform sampler2D t; uniform float threshold, exposure; varying vec2 vUv;
          void main(){ vec3 c = texture2D(t, vUv).rgb * exposure; float l = max(c.r, max(c.g, c.b));
            float k = smoothstep(threshold * 0.6, threshold * 1.4, l); gl_FragColor = vec4(min(c * k, vec3(60.0)), 1.0); }`,
      }),
      down: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
        uniforms: { t: { value: null }, texel: { value: new THREE.Vector2() } },
        fragmentShader: `uniform sampler2D t; uniform vec2 texel; varying vec2 vUv;
          void main(){ vec3 s = texture2D(t, vUv).rgb * 4.0;
            s += texture2D(t, vUv + texel * vec2(-1.0, -1.0)).rgb; s += texture2D(t, vUv + texel * vec2(1.0, -1.0)).rgb;
            s += texture2D(t, vUv + texel * vec2(-1.0, 1.0)).rgb; s += texture2D(t, vUv + texel * vec2(1.0, 1.0)).rgb;
            gl_FragColor = vec4(s / 8.0, 1.0); }`,
      }),
      up: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true,
        uniforms: { t: { value: null }, texel: { value: new THREE.Vector2() }, k: { value: 1 } },
        fragmentShader: `uniform sampler2D t; uniform vec2 texel; uniform float k; varying vec2 vUv;
          void main(){ vec2 h = texel * 0.5; vec3 s = vec3(0.0);
            s += texture2D(t, vUv + vec2(-h.x * 2.0, 0.0)).rgb; s += texture2D(t, vUv + vec2(h.x * 2.0, 0.0)).rgb;
            s += texture2D(t, vUv + vec2(0.0, -h.y * 2.0)).rgb; s += texture2D(t, vUv + vec2(0.0, h.y * 2.0)).rgb;
            s += texture2D(t, vUv + vec2(-h.x, h.y)).rgb * 2.0; s += texture2D(t, vUv + vec2(h.x, h.y)).rgb * 2.0;
            s += texture2D(t, vUv + vec2(-h.x, -h.y)).rgb * 2.0; s += texture2D(t, vUv + vec2(h.x, -h.y)).rgb * 2.0;
            gl_FragColor = vec4(s / 12.0 * k, 1.0); }`,
      }),
      final: new THREE.ShaderMaterial({
        vertexShader: QUAD_VS, depthTest: false, depthWrite: false, toneMapped: true,
        uniforms: {
          t: { value: null }, tBloom: { value: null }, bloom: { value: 0 }, exposure: { value: 1 },
          wb: { value: new THREE.Vector3(1, 1, 1) }, contrast: { value: 1 }, saturation: { value: 1 },
          lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) },
          vignette: { value: 0 }, grain: { value: 0 }, seed: { value: 0 }, aspect: { value: 1 },
          curve: { value: 0 }, shTint: { value: new THREE.Vector3() }, hiTint: { value: new THREE.Vector3() },
          bTint: { value: new THREE.Vector3(1, 1, 1) }, chroma: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, gSize: { value: 1 },
        },
        fragmentShader: `uniform sampler2D t; uniform sampler2D tBloom; uniform float bloom, exposure, contrast, saturation, vignette, grain, seed, aspect;
          uniform float curve, chroma, gSize; uniform vec2 res; uniform vec3 wb, lift, gain, shTint, hiTint, bTint; varying vec2 vUv;
          float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423) + seed); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
          void main(){
            vec3 c = texture2D(t, vUv).rgb;
            if (chroma > 0.0) {                                             // yanal renk sapması: kırmızı dışa, mavi içe
              vec2 o = (vUv - 0.5) * chroma / res.y * 2.0 * length((vUv - 0.5) * vec2(aspect, 1.0));
              c.r = texture2D(t, vUv + o).r; c.b = texture2D(t, vUv - o).b;
            }
            c += texture2D(tBloom, vUv).rgb * bloom * bTint;
            c *= exposure * wb;
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            vec3 d = gl_FragColor.rgb;
            d = lift + (gain - lift) * d;                                  // kaldır / kazanç
            d = (d - 0.5) * contrast + 0.5;                                 // kontrast
            d = clamp(d, 0.0, 1.0);
            d = mix(d, d * d * (3.0 - 2.0 * d), curve);                     // film S eğrisi (uçları yumuşak)
            float l = dot(d, vec3(0.2126, 0.7152, 0.0722));
            d += shTint * (1.0 - l) * (1.0 - l) + hiTint * l * l;           // gölge/ışık tonlaması
            d = mix(vec3(l), d, saturation);                                // doygunluk
            vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
            d *= 1.0 - vignette * smoothstep(0.25, 1.05, length(q) * 1.15); // vinyet
            vec2 gp = floor(vUv * res / gSize);
            float g = hash(gp * 0.001) + hash(gp * 0.001 + 0.37) - 1.0;     // üçgen dağılımlı gren
            d += g * grain * (0.35 + 1.3 * l * (1.0 - l) * 2.0);            // orta tonlarda daha belirgin
            gl_FragColor = vec4(clamp(d, 0.0, 1.0), 1.0);
          }`,
      }),
    };
  }

  ensure(w, h, samples, dof) {
    const key = `${w}x${h}x${samples}x${dof}`;
    if (this.key === key) return;
    this.dispose();
    this.key = key;
    this.scene = rt(w, h, { depthBuffer: true, samples, depthTexture: dof ? new THREE.DepthTexture(w, h) : null });
    this.focused = rt(w, h);
    this.accum = rt(w, h);
    this.mips = [];
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < 6 && mw > 4 && mh > 4; i++) { this.mips.push(rt(mw, mh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); mw >>= 1; mh >>= 1; }
  }
  dispose() {
    for (const t of [this.scene, this.focused, this.accum, ...(this.mips || [])]) t?.dispose();
    this.key = null;
  }
  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.quadScene, this.quadCam);
  }

  // prepare(i, n): i. alt karenin sahne durumunu kurar ve kullanılacak kamerayı döndürür.
  render(scene, prepare, o, w, h, seed = 0) {
    const r = this.r, P = { ...POST_DEFAULTS, ...o };
    const n = Math.max(1, P.motionBlur | 0);
    this.ensure(w, h, P.samples, !!P.dof);
    const prevAuto = r.autoClear;
    r.autoClear = true;
    for (let i = 0; i < n; i++) {
      const cam = prepare(i, n);
      if (o.drawScene) o.drawScene(cam, this.scene, i, n);   // ör. ışın izleyici sonucu
      else {
        r.setRenderTarget(this.scene);
        r.clear();
        r.render(scene, cam);
      }
      let src = this.scene.texture;
      if (P.dof) {
        const m = this.mats.dof.uniforms;
        m.t.value = src; m.tDepth.value = this.scene.depthTexture;
        m.near.value = cam.near; m.far.value = cam.far; m.focus.value = o.focusDist ?? P.focus;
        // İnce mercek: sonsuzdaki bulanıklık çemberi (piksel) = f² / (N·S) / sensör yüksekliği · görüntü yüksekliği
        const fl = 0.5 * 24 / Math.tan(cam.fov * Math.PI / 360), S = Math.max(0.1, o.focusDist ?? P.focus);
        m.aperture.value = (fl * fl) / (P.fstop * S * 1000) / 24 * h * (P.dofScale ?? 2);
        m.maxR.value = P.dofMax * h; m.res.value.set(w, h);
        this.pass(this.mats.dof, this.focused);
        src = this.focused.texture;
      }
      const c = this.mats.copy;
      c.uniforms.t.value = src; c.uniforms.k.value = 1 / n;
      c.blending = i === 0 ? THREE.NoBlending : THREE.AdditiveBlending; c.transparent = i > 0;
      this.pass(c, this.accum);
    }
    this.finish(this.accum.texture, P, w, h, seed);
    r.autoClear = prevAuto;
  }

  // Doğrusal HDR dokudan ekrana: bloom + pozlama + ton eşleme + renk düzenleme
  finish(src, o, w, h, seed = 0) {
    const r = this.r, P = { ...POST_DEFAULTS, ...o };
    this.ensure(w, h, P.samples, !!P.dof);
    const prevAuto = r.autoClear;
    r.autoClear = true;
    const exposure = Math.pow(2, P.exposure);
    // Bloom
    let bloomTex = this.mips[0].texture;
    if (P.bloom > 0 && this.mips.length) {
      const b = this.mats.bright;
      b.uniforms.t.value = src; b.uniforms.threshold.value = P.bloomThreshold; b.uniforms.exposure.value = exposure;
      this.pass(b, this.mips[0]);
      const d = this.mats.down;
      for (let i = 1; i < this.mips.length; i++) {
        d.uniforms.t.value = this.mips[i - 1].texture;
        d.uniforms.texel.value.set(1 / this.mips[i - 1].width, 1 / this.mips[i - 1].height);
        this.pass(d, this.mips[i]);
      }
      const u = this.mats.up;
      for (let i = this.mips.length - 1; i > 0; i--) {
        u.uniforms.t.value = this.mips[i].texture;
        u.uniforms.texel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
        u.uniforms.k.value = 0.4 + P.bloomRadius;
        r.autoClear = false;
        this.pass(u, this.mips[i - 1]);
        r.autoClear = true;
      }
      bloomTex = this.mips[0].texture;
    }
    // Son birleştirme ekrana (ton eşleme + renk uzayı burada uygulanır)
    const f = this.mats.final.uniforms;
    f.t.value = src; f.tBloom.value = bloomTex; f.bloom.value = P.bloom > 0 ? P.bloom : 0;
    f.exposure.value = exposure;
    const tK = P.temperature, tt = P.tint;
    f.wb.value.set(1 + tK * 0.25, 1 - tt * 0.15, 1 - tK * 0.25);
    f.contrast.value = P.contrast; f.saturation.value = P.saturation;
    f.lift.value.fromArray(P.lift); f.gain.value.fromArray(P.gain);
    f.curve.value = P.curve; f.shTint.value.fromArray(P.shadowTint); f.hiTint.value.fromArray(P.highlightTint);
    f.bTint.value.fromArray(P.bloomTint); f.chroma.value = P.chroma; f.res.value.set(w, h); f.gSize.value = P.grainSize;
    f.vignette.value = P.vignette; f.grain.value = P.grain; f.seed.value = (seed * 0.6180339) % 1; f.aspect.value = w / h;
    this.pass(this.mats.final, null);
    r.autoClear = prevAuto;
  }
}
