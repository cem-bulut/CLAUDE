/*
 * physics.js — Newton kütle çekimiyle N-cisim simülasyon çekirdeği
 * ------------------------------------------------------------------
 * Tarayıcıda `window.Gravity`, Node'da `require('./physics.js')` olarak yüklenir.
 *
 * Fiziksel model (tamamen Newton mekaniği, SI ya da tutarlı herhangi bir birim sistemi):
 *
 *   Evrensel çekim yasası     F_ij = G m_i m_j (r_j − r_i) / |r_j − r_i|³
 *   Newton'un 2. yasası       a_i  = F_i / m_i = Σ_j G m_j (r_j − r_i) / |r_j − r_i|³
 *   Newton'un 3. yasası       F_ij = −F_ji   (kuvvet çiftleri simetrik toplanır)
 *   Potansiyel enerji         U    = −Σ_{i<j} G m_i m_j / |r_ij|
 *   Kinetik enerji            K    = Σ ½ m_i v_i²
 *   Momentum                  P    = Σ m_i v_i                     (korunur)
 *   Açısal momentum           L    = Σ m_i r_i × v_i + Σ S_i       (korunur, S: spin)
 *   Kütle merkezi             R    = Σ m_i r_i / M,  R(t) = R₀ + V t
 *   Virial teoremi            ⟨2K⟩ = −⟨U⟩  (bağlı sistemlerde zaman ortalaması)
 *
 * Yumuşatma (softening, ε) isteğe bağlıdır ve varsayılanı 0'dır. ε > 0 seçilirse hem kuvvet
 * hem potansiyel aynı Plummer potansiyelinden türetilir: Φ = −G m / √(r² + ε²). Böylece
 * kuvvet = −∇U ilişkisi bozulmaz ve enerji korunumu yine geçerlidir.
 *
 * Çarpışmalar tamamen esnek olmayan birleşme olarak modellenir: kütle, momentum ve
 * (yörünge + spin) açısal momentum tam korunur. Dış mekanik enerjiden çıkan miktar
 * iç enerjiye (ısı + dönme + öz-çekim bağlanma enerjisi) aktarılır ve `dissipated` içinde tutulur, böylece K + U + Q sabit kalır.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Gravity = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ------------------------------------------------------------------ sabitler
  const CONST = Object.freeze({
    G: 6.67430e-11,           // Evrensel çekim sabiti (CODATA 2018) [m³ kg⁻¹ s⁻²]
    c: 299792458,             // Işık hızı [m/s] (yalnız geçerlilik kontrolü için)
    AU: 1.495978707e11,       // Astronomik birim [m] (IAU 2012, tam değer)
    DAY: 86400,               // [s]
    YEAR: 365.25 * 86400,     // Jülyen yılı [s]
    M_SUN: 1.98847e30,        // [kg]
    R_SUN: 6.957e8,           // [m]
    M_EARTH: 5.9722e24,       // [kg]
    R_EARTH: 6.371e6,         // [m]
    DEG: Math.PI / 180,
  });

  // ------------------------------------------------------------------ vektörler
  const Vec = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    norm: (a) => Math.hypot(a[0], a[1], a[2]),
    unit: (a) => { const n = Math.hypot(a[0], a[1], a[2]); return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0]; },
  };

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const TAU = 2 * Math.PI;
  const wrap2pi = (x) => ((x % TAU) + TAU) % TAU;

  // ------------------------------------------------------------------ formüller
  /**
   * Tek başına kullanılabilen klasik kütle çekimi bağıntıları.
   * μ = G(M + m) "standart çekim parametresi"dir (iki cisim problemi için indirgenmiş).
   */
  const Formulas = {
    /** Newton çekim kuvveti büyüklüğü: F = G m₁ m₂ / r² */
    gravitationalForce: (G, m1, m2, r) => G * m1 * m2 / (r * r),
    /** Çekim alanı (ivme) büyüklüğü: g = G M / r² */
    fieldStrength: (G, M, r) => G * M / (r * r),
    /** Çekim potansiyeli: Φ = −G M / r */
    potential: (G, M, r) => -G * M / r,
    /** İki noktasal kütlenin potansiyel enerjisi: U = −G m₁ m₂ / r */
    potentialEnergy: (G, m1, m2, r) => -G * m1 * m2 / r,
    /** Standart çekim parametresi: μ = G (M + m) */
    mu: (G, M, m = 0) => G * (M + m),
    /** İndirgenmiş kütle: m_r = m₁ m₂ / (m₁ + m₂) */
    reducedMass: (m1, m2) => m1 * m2 / (m1 + m2),
    /** Dairesel yörünge hızı: v_c = √(μ / r) */
    circularVelocity: (mu, r) => Math.sqrt(mu / r),
    /** Kaçış hızı: v_e = √(2μ / r) */
    escapeVelocity: (mu, r) => Math.sqrt(2 * mu / r),
    /** Vis-viva denklemi: v² = μ (2/r − 1/a) */
    visViva: (mu, r, a) => Math.sqrt(mu * (2 / r - 1 / a)),
    /** Kepler'in 3. yasası: T = 2π √(a³ / μ) */
    keplerPeriod: (a, mu) => TAU * Math.sqrt(a * a * a / mu),
    /** Kepler'in 3. yasası (ters): a = ∛(μ T² / 4π²) */
    semiMajorAxisFromPeriod: (T, mu) => Math.cbrt(mu * T * T / (4 * Math.PI * Math.PI)),
    /** Ortalama hareket: n = √(μ / a³) */
    meanMotion: (a, mu) => Math.sqrt(mu / Math.abs(a * a * a)),
    /** Özgül yörünge enerjisi: ε = v²/2 − μ/r = −μ / 2a */
    specificOrbitalEnergy: (mu, r, v) => 0.5 * v * v - mu / r,
    /** Kepler'in 2. yasası — alan hızı: dA/dt = h / 2 (sabit) */
    arealVelocity: (h) => h / 2,
    /** Hill küresi yarıçapı: r_H ≈ a (1 − e) ∛(m / 3M) */
    hillRadius: (a, e, m, M) => a * (1 - e) * Math.cbrt(m / (3 * M)),
    /** Laplace etki küresi: r_SOI = a (m / M)^(2/5) */
    sphereOfInfluence: (a, m, M) => a * Math.pow(m / M, 0.4),
    /** Roche sınırı, katı uydu: d = R_M ∛(2 ρ_M / ρ_m) */
    rocheLimitRigid: (R_M, rho_M, rho_m) => R_M * Math.cbrt(2 * rho_M / rho_m),
    /** Roche sınırı, akışkan uydu: d ≈ 2.44 R_M ∛(ρ_M / ρ_m) */
    rocheLimitFluid: (R_M, rho_M, rho_m) => 2.44 * R_M * Math.cbrt(rho_M / rho_m),
    /** Yüzey çekim ivmesi: g = G M / R² */
    surfaceGravity: (G, M, R) => G * M / (R * R),
    /** Ortalama yoğunluk: ρ = M / (4/3 π R³) */
    density: (M, R) => M / (4 / 3 * Math.PI * R * R * R),
    /** Düzgün kürenin bağlanma enerjisi: U = −3 G M² / 5R */
    bindingEnergySphere: (G, M, R) => -3 * G * M * M / (5 * R),
    /** Gelgit ivmesi (boyu d olan cisim, r uzaklıkta): Δa ≈ 2 G M d / r³ */
    tidalAcceleration: (G, M, r, d) => 2 * G * M * d / (r * r * r),
    /** Duraksız serbest düşüş süresi (iki nokta kütle, r₀'dan çarpışmaya): t = π/2 √(r₀³ / 2μ) */
    freeFallTime: (r0, mu) => Math.PI / 2 * Math.sqrt(r0 * r0 * r0 / (2 * mu)),
    /** Homojen kürenin çöküş süresi: t_ff = √(3π / 32 G ρ) */
    freeFallTimeSphere: (G, rho) => Math.sqrt(3 * Math.PI / (32 * G * rho)),
    /** Sinodik dönem: 1/S = |1/T₁ − 1/T₂| */
    synodicPeriod: (T1, T2) => 1 / Math.abs(1 / T1 - 1 / T2),
    /** Schwarzschild yarıçapı (bilgi amaçlı): r_s = 2 G M / c² */
    schwarzschildRadius: (G, M, c = CONST.c) => 2 * G * M / (c * c),
    /**
     * Kısıtlı üç cisim probleminin Lagrange noktaları (M ≫ m, uzaklık a, kütle merkezine göre,
     * M −x yönünde, m +x yönünde). L1–L3 için birinci mertebe Hill yaklaşımı, L4/L5 tam.
     */
    lagrangePoints: (a, M, m) => {
      const q = m / (M + m), h = Math.cbrt(q / 3);
      const xm = (1 - q) * a;               // küçük kütlenin konumu
      return {
        L1: [xm - a * h, 0, 0],
        L2: [xm + a * h, 0, 0],
        L3: [-a * (1 + 5 / 12 * q), 0, 0],
        L4: [a / 2 - q * a, a * Math.sqrt(3) / 2, 0],
        L5: [a / 2 - q * a, -a * Math.sqrt(3) / 2, 0],
      };
    },
  };

  // ------------------------------------------------------------------ Kepler
  /** Eliptik Kepler denklemi M = E − e sin E'yi Newton–Raphson ile çözer. */
  function solveKeplerElliptic(M, e, tol = 1e-15) {
    M = wrap2pi(M);
    let E = e < 0.8 ? M : Math.PI;
    for (let k = 0; k < 100; k++) {
      const f = E - e * Math.sin(E) - M;
      const d = f / (1 - e * Math.cos(E));
      E -= d;
      if (Math.abs(d) < tol) break;
    }
    return E;
  }

  /** Hiperbolik Kepler denklemi M = e sinh F − F'yi çözer. */
  function solveKeplerHyperbolic(M, e, tol = 1e-15) {
    let F = Math.asinh(M / e);
    for (let k = 0; k < 200; k++) {
      const f = e * Math.sinh(F) - F - M;
      const d = f / (e * Math.cosh(F) - 1);
      F -= d;
      if (Math.abs(d) < tol * Math.max(1, Math.abs(F))) break;
    }
    return F;
  }

  /** Yörünge düzleminden (perifokal) eylemsiz çerçeveye dönüşüm: R₃(−Ω) R₁(−i) R₃(−ω). */
  function perifocalBasis(i, Omega, omega) {
    const cO = Math.cos(Omega), sO = Math.sin(Omega);
    const co = Math.cos(omega), so = Math.sin(omega);
    const ci = Math.cos(i), si = Math.sin(i);
    const P = [cO * co - sO * so * ci, sO * co + cO * so * ci, so * si];
    const Q = [-cO * so - sO * co * ci, -sO * so + cO * co * ci, co * si];
    return { P, Q };
  }

  /**
   * Klasik yörünge elemanlarından konum/hız (merkez cisme göre).
   * el = { a, e, i, Omega, omega, M }   (açılar radyan; hiperbolik yörüngede a < 0)
   */
  function stateFromElements(el, mu) {
    const { a, e } = el;
    const i = el.i || 0, Omega = el.Omega || 0, omega = el.omega || 0, M = el.M || 0;
    const { P, Q } = perifocalBasis(i, Omega, omega);
    let x, y, vx, vy;
    if (e < 1) {
      const E = solveKeplerElliptic(M, e);
      const cE = Math.cos(E), sE = Math.sin(E), b = Math.sqrt(1 - e * e);
      const r = a * (1 - e * cE);
      x = a * (cE - e); y = a * b * sE;
      const k = Math.sqrt(mu * a) / r;
      vx = -k * sE; vy = k * b * cE;
    } else if (e > 1) {
      const F = solveKeplerHyperbolic(M, e);
      const cF = Math.cosh(F), sF = Math.sinh(F), b = Math.sqrt(e * e - 1);
      const aa = Math.abs(a);
      const r = aa * (e * cF - 1);
      x = aa * (e - cF); y = aa * b * sF;
      const k = Math.sqrt(mu * aa) / r;
      vx = -k * sF; vy = k * b * cF;
    } else {
      throw new Error('Parabolik yörünge (e = 1) için periapsis ve Barker denklemi kullanın.');
    }
    return {
      r: [x * P[0] + y * Q[0], x * P[1] + y * Q[1], x * P[2] + y * Q[2]],
      v: [vx * P[0] + vy * Q[0], vx * P[1] + vy * Q[1], vx * P[2] + vy * Q[2]],
    };
  }

  /**
   * Konum/hızdan (merkez cisme göre) klasik yörünge elemanları.
   *   h = r × v,  e⃗ = (v × h)/μ − r̂,  ε = v²/2 − μ/r,  a = −μ/2ε,  p = h²/μ
   */
  function orbitalElements(r, v, mu) {
    const EPS = 1e-11;
    const rmag = Vec.norm(r), vmag = Vec.norm(v);
    const h = Vec.cross(r, v), hmag = Vec.norm(h);
    const energy = 0.5 * vmag * vmag - mu / rmag;
    const evec = Vec.sub(Vec.scale(Vec.cross(v, h), 1 / mu), Vec.scale(r, 1 / rmag));
    const e = Vec.norm(evec);
    const a = Math.abs(energy) > 0 ? -mu / (2 * energy) : Infinity;
    const p = hmag * hmag / mu;
    const i = hmag > 0 ? Math.acos(clamp(h[2] / hmag, -1, 1)) : 0;
    const nvec = [-h[1], h[0], 0], n = Math.hypot(nvec[0], nvec[1]);
    const inclined = n > EPS * hmag;
    const Omega = inclined ? wrap2pi(Math.atan2(nvec[1], nvec[0])) : 0;

    let omega, nu;
    if (e > EPS) {
      if (inclined) {
        omega = Math.acos(clamp(Vec.dot(nvec, evec) / (n * e), -1, 1));
        if (evec[2] < 0) omega = TAU - omega;
      } else {
        omega = wrap2pi(Math.atan2(evec[1], evec[0]) * (h[2] >= 0 ? 1 : -1));
      }
      nu = Math.acos(clamp(Vec.dot(evec, r) / (e * rmag), -1, 1));
      if (Vec.dot(r, v) < 0) nu = TAU - nu;
    } else {
      // dairesel: periapsis tanımsız → ω = 0, ν = enlem argümanı (ya da gerçek boylam)
      omega = 0;
      if (inclined) {
        nu = Math.acos(clamp(Vec.dot(nvec, r) / (n * rmag), -1, 1));
        if (r[2] < 0) nu = TAU - nu;
      } else {
        nu = wrap2pi(Math.atan2(r[1], r[0]) * (h[2] >= 0 ? 1 : -1));
      }
    }

    let E = NaN, M = NaN, T = Infinity, nMotion = NaN;
    if (e < 1) {
      E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
      M = wrap2pi(E - e * Math.sin(E));
      E = wrap2pi(E);
      T = Formulas.keplerPeriod(a, mu);
      nMotion = Formulas.meanMotion(a, mu);
    } else if (e > 1) {
      E = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)); // hiperbolik anomali F
      M = e * Math.sinh(E) - E;
      nMotion = Formulas.meanMotion(a, mu);
    }
    return {
      a, e, i, Omega, omega, nu, E, M, T, n: nMotion, p,
      h: hmag, energy,
      periapsis: p / (1 + e),
      apoapsis: e < 1 ? a * (1 + e) : Infinity,
      evec, hvec: h,
    };
  }

  // ------------------------------------------------------------------ Yoshida katsayıları
  const CBRT2 = Math.cbrt(2);
  const Y_W1 = 1 / (2 - CBRT2);
  const Y_W0 = -CBRT2 / (2 - CBRT2);
  const YOSHIDA_C = [Y_W1 / 2, (Y_W0 + Y_W1) / 2, (Y_W0 + Y_W1) / 2, Y_W1 / 2];
  const YOSHIDA_D = [Y_W1, Y_W0, Y_W1];

  const INTEGRATORS = Object.freeze({
    euler: { name: 'Yarı örtük Euler', order: 1, symplectic: true, evals: 1 },
    verlet: { name: 'Hız-Verlet (leapfrog KDK)', order: 2, symplectic: true, evals: 1 },
    yoshida4: { name: 'Yoshida 4. mertebe', order: 4, symplectic: true, evals: 3 },
    rk4: { name: 'Runge–Kutta 4 (simplektik değil)', order: 4, symplectic: false, evals: 4 },
  });

  // ------------------------------------------------------------------ N-cisim sistemi
  class NBody {
    /**
     * @param {object} opts
     * @param {number} [opts.G]          çekim sabiti (seçilen birim sisteminde)
     * @param {number} [opts.softening]  Plummer yumuşatma uzunluğu ε (varsayılan 0 = saf Newton)
     * @param {boolean}[opts.collisions] çarpışmada birleşme
     */
    constructor(opts = {}) {
      this.G = opts.G ?? CONST.G;
      this.softening = opts.softening ?? 0;
      this.collisions = opts.collisions ?? true;
      this.t = 0;
      this.n = 0;
      this.mass = new Float64Array(0);
      this.radius = new Float64Array(0);
      this.pos = new Float64Array(0);
      this.vel = new Float64Array(0);
      this.acc = new Float64Array(0);
      this.spin = new Float64Array(0);   // cismin kendi açısal momentumu [kg m²/s]
      this.meta = [];                    // { name, color, id }
      this.dissipated = 0;               // çarpışmalarda iç enerjiye geçen enerji Q
      this.mergeLog = [];
      this.forceEvaluations = 0;
      this._accValid = false;
      this._nextId = 1;
      this._tmp = null;
      this.baseline = null;
    }

    // -- yönetim ----------------------------------------------------------
    _resize(n) {
      const grow = (old, k) => { const a = new Float64Array(n * k); a.set(old.subarray(0, Math.min(old.length, n * k))); return a; };
      this.mass = grow(this.mass, 1);
      this.radius = grow(this.radius, 1);
      this.pos = grow(this.pos, 3);
      this.vel = grow(this.vel, 3);
      this.acc = grow(this.acc, 3);
      this.spin = grow(this.spin, 3);
      this._tmp = null;
      this._accValid = false;
    }

    /** Cisim ekler. b = { m, r:[x,y,z], v:[vx,vy,vz], R, name, color, spin } */
    addBody(b) {
      if (!(b.m >= 0)) throw new Error('Kütle negatif olamaz.');
      const i = this.n;
      this._resize(i + 1);
      this.n = i + 1;
      this.mass[i] = b.m;
      this.radius[i] = b.R || 0;
      const r = b.r || [0, 0, 0], v = b.v || [0, 0, 0], s = b.spin || [0, 0, 0];
      for (let k = 0; k < 3; k++) { this.pos[3 * i + k] = r[k] || 0; this.vel[3 * i + k] = v[k] || 0; this.spin[3 * i + k] = s[k] || 0; }
      this.meta.push({ name: b.name || `Cisim ${this._nextId}`, color: b.color || '#ffffff', id: this._nextId++, ...(b.extra || {}) });
      return i;
    }

    removeBody(i) {
      const n = this.n, last = n - 1;
      const move = (arr, k) => { for (let c = 0; c < k; c++) arr[k * i + c] = arr[k * last + c]; };
      if (i !== last) {
        move(this.mass, 1); move(this.radius, 1); move(this.pos, 3); move(this.vel, 3); move(this.acc, 3); move(this.spin, 3);
        this.meta[i] = this.meta[last];
      }
      this.meta.pop();
      this.n = last;
      this._resize(last);
    }

    getBody(i) {
      return {
        m: this.mass[i], R: this.radius[i],
        r: [this.pos[3 * i], this.pos[3 * i + 1], this.pos[3 * i + 2]],
        v: [this.vel[3 * i], this.vel[3 * i + 1], this.vel[3 * i + 2]],
        spin: [this.spin[3 * i], this.spin[3 * i + 1], this.spin[3 * i + 2]],
        ...this.meta[i],
      };
    }

    totalMass() { let M = 0; for (let i = 0; i < this.n; i++) M += this.mass[i]; return M; }

    /** Kütle merkezini başlangıca, toplam momentumu sıfıra taşır (Galile dönüşümü — fizik değişmez). */
    moveToCenterOfMassFrame() {
      const R = this.centerOfMass(), V = this.centerOfMassVelocity();
      for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) { this.pos[3 * i + k] -= R[k]; this.vel[3 * i + k] -= V[k]; }
      this._accValid = false;
    }

    // -- kuvvetler --------------------------------------------------------
    /**
     * a_i = Σ_{j≠i} G m_j (r_j − r_i) / (|r_j − r_i|² + ε²)^{3/2}
     * Her çift bir kez hesaplanır ve Newton'un 3. yasasıyla iki cisme zıt yönde uygulanır,
     * böylece toplam momentum makine hassasiyetinde korunur.
     */
    computeAccelerations(pos = this.pos, out = this.acc) {
      const n = this.n, m = this.mass, G = this.G, eps2 = this.softening * this.softening;
      out.fill(0, 0, 3 * n);
      for (let i = 0; i < n; i++) {
        const xi = pos[3 * i], yi = pos[3 * i + 1], zi = pos[3 * i + 2];
        const Gmi = G * m[i];
        let axi = 0, ayi = 0, azi = 0;
        for (let j = i + 1; j < n; j++) {
          const dx = pos[3 * j] - xi, dy = pos[3 * j + 1] - yi, dz = pos[3 * j + 2] - zi;
          const r2 = dx * dx + dy * dy + dz * dz + eps2;
          if (r2 === 0) continue; // çakışık noktasal kütleler: tanımsız kuvvet (çarpışma ile çözülür)
          const inv3 = 1 / (r2 * Math.sqrt(r2));
          const sj = G * m[j] * inv3, si = Gmi * inv3;
          axi += sj * dx; ayi += sj * dy; azi += sj * dz;
          out[3 * j] -= si * dx; out[3 * j + 1] -= si * dy; out[3 * j + 2] -= si * dz;
        }
        out[3 * i] += axi; out[3 * i + 1] += ayi; out[3 * i + 2] += azi;
      }
      this.forceEvaluations++;
      return out;
    }

    /** Herhangi bir noktadaki çekim alanı g(r) ve potansiyel Φ(r) (tüm cisimlerden). */
    fieldAt(p, exclude = -1) {
      const G = this.G, eps2 = this.softening * this.softening;
      const g = [0, 0, 0]; let phi = 0;
      for (let j = 0; j < this.n; j++) {
        if (j === exclude) continue;
        const dx = this.pos[3 * j] - p[0], dy = this.pos[3 * j + 1] - p[1], dz = this.pos[3 * j + 2] - p[2];
        const r2 = dx * dx + dy * dy + dz * dz + eps2;
        if (r2 === 0) continue;
        const r = Math.sqrt(r2), s = G * this.mass[j] / (r2 * r);
        g[0] += s * dx; g[1] += s * dy; g[2] += s * dz;
        phi -= G * this.mass[j] / r;
      }
      return { g, phi };
    }

    _ensureAcc() { if (!this._accValid) { this.computeAccelerations(); this._accValid = true; } }

    _tmpArrays() {
      const L = 3 * this.n;
      if (!this._tmp || this._tmp.L !== L) {
        const f = () => new Float64Array(L);
        this._tmp = { L, x: f(), v: f(), k1x: f(), k1v: f(), k2x: f(), k2v: f(), k3x: f(), k3v: f(), k4x: f(), k4v: f(), a: f() };
      }
      return this._tmp;
    }

    // -- integratörler ----------------------------------------------------
    /**
     * Sistemi dt kadar ilerletir.
     *  euler    : v ← v + a dt;  x ← x + v dt                               (1. mertebe, simplektik)
     *  verlet   : v ← v + a dt/2;  x ← x + v dt;  v ← v + a(x) dt/2          (2. mertebe, simplektik, zamanda tersinir)
     *  yoshida4 : üç Verlet adımının w₁, w₀, w₁ ağırlıklı bileşimi           (4. mertebe, simplektik, zamanda tersinir)
     *  rk4      : klasik Runge–Kutta                                         (4. mertebe, enerji sürüklenir)
     */
    step(dt, method = 'yoshida4') {
      const n3 = 3 * this.n, x = this.pos, v = this.vel, a = this.acc;
      if (this.n === 0) { this.t += dt; return; }
      switch (method) {
        case 'euler': {
          this._ensureAcc();
          for (let k = 0; k < n3; k++) { v[k] += a[k] * dt; x[k] += v[k] * dt; }
          this._accValid = false;
          break;
        }
        case 'verlet': {
          this._ensureAcc();
          const h = 0.5 * dt;
          for (let k = 0; k < n3; k++) { v[k] += a[k] * h; x[k] += v[k] * dt; }
          this.computeAccelerations();
          for (let k = 0; k < n3; k++) v[k] += a[k] * h;
          this._accValid = true;
          break;
        }
        case 'yoshida4': {
          for (let s = 0; s < 4; s++) {
            const c = YOSHIDA_C[s] * dt;
            for (let k = 0; k < n3; k++) x[k] += v[k] * c;
            if (s < 3) {
              this.computeAccelerations();
              const d = YOSHIDA_D[s] * dt;
              for (let k = 0; k < n3; k++) v[k] += a[k] * d;
            }
          }
          this._accValid = false;
          break;
        }
        case 'rk4': {
          const T = this._tmpArrays();
          const { k1v, k2x, k2v, k3x, k3v, k4x, k4v } = T, xt = T.x;
          this.computeAccelerations(x, k1v);
          for (let k = 0; k < n3; k++) xt[k] = x[k] + 0.5 * dt * v[k];
          this.computeAccelerations(xt, k2v);
          for (let k = 0; k < n3; k++) { k2x[k] = v[k] + 0.5 * dt * k1v[k]; xt[k] = x[k] + 0.5 * dt * k2x[k]; }
          this.computeAccelerations(xt, k3v);
          for (let k = 0; k < n3; k++) { k3x[k] = v[k] + 0.5 * dt * k2v[k]; xt[k] = x[k] + dt * k3x[k]; }
          this.computeAccelerations(xt, k4v);
          for (let k = 0; k < n3; k++) {
            k4x[k] = v[k] + dt * k3v[k];
            x[k] += dt / 6 * (v[k] + 2 * k2x[k] + 2 * k3x[k] + k4x[k]);
            v[k] += dt / 6 * (k1v[k] + 2 * k2v[k] + 2 * k3v[k] + k4v[k]);
          }
          this._accValid = false;
          break;
        }
        default: throw new Error(`Bilinmeyen integratör: ${method}`);
      }
      this.t += dt;
      if (this.collisions) this.resolveCollisions(dt);
    }

    /** Zamanı tersine çevirir (v → −v). Simplektik yöntemler adım adım geri dönebilir. */
    reverseTime() {
      for (let k = 0; k < 3 * this.n; k++) this.vel[k] = -this.vel[k];
      for (let k = 0; k < 3 * this.n; k++) this.spin[k] = -this.spin[k];
      if (this.baseline) {
        this.baseline.P = Vec.scale(this.baseline.P, -1);
        this.baseline.L = Vec.scale(this.baseline.L, -1);
        this.baseline.Vcm = Vec.scale(this.baseline.Vcm, -1);
        this.baseline.Rcm = this.centerOfMass();
        this.baseline.t = this.t;
      }
    }

    // -- çarpışmalar ------------------------------------------------------
    /**
     * Adım sırasında |r_ij| < R_i + R_j olan çiftleri birleştirir. Göreli doğrusal hareketle
     * adım içindeki en yakın yaklaşma da kontrol edilir (hızlı cisimlerin birbirinin içinden
     * "tünellemesini" engellemek için).
     */
    resolveCollisions(dt = 0) {
      let merged = true;
      while (merged) {
        merged = false;
        const n = this.n;
        outer: for (let i = 0; i < n; i++) {
          const Ri = this.radius[i];
          for (let j = i + 1; j < n; j++) {
            const Rs = Ri + this.radius[j];
            if (Rs <= 0) continue;
            const dx = this.pos[3 * j] - this.pos[3 * i], dy = this.pos[3 * j + 1] - this.pos[3 * i + 1], dz = this.pos[3 * j + 2] - this.pos[3 * i + 2];
            let d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > Rs * Rs && dt > 0) {
              const vx = this.vel[3 * j] - this.vel[3 * i], vy = this.vel[3 * j + 1] - this.vel[3 * i + 1], vz = this.vel[3 * j + 2] - this.vel[3 * i + 2];
              const vv = vx * vx + vy * vy + vz * vz;
              if (vv > 0) {
                const ts = clamp(-(dx * vx + dy * vy + dz * vz) / vv, -dt, 0);
                const ex = dx + vx * ts, ey = dy + vy * ts, ez = dz + vz * ts;
                d2 = ex * ex + ey * ey + ez * ez;
              }
            }
            if (d2 <= Rs * Rs) { this.merge(i, j); merged = true; break outer; }
          }
        }
      }
    }

    /**
     * Tamamen esnek olmayan çarpışma (birleşme):
     *   M = m_i + m_j
     *   r = (m_i r_i + m_j r_j)/M,   v = (m_i v_i + m_j v_j)/M        (momentum korunumu)
     *   S = S_i + S_j + μ (r_j − r_i) × (v_j − v_i)                     (açısal momentum korunumu)
     *   R = ∛(R_i³ + R_j³)                                              (hacim korunumu)
     *   Q += E_önce − E_sonra                                           (enerji korunumu: K + U + Q sabit)
     *
     * Q birleşik cismin iç enerjisidir ve iki parçaya ayrılır:
     *   ısı      = ½ μ |v_j − v_i|²              (göreli hareketin kinetik enerjisi, her zaman ≥ 0)
     *   bağlanma = Q − ısı ≈ −G m_i m_j / d       (çift potansiyeli artık cismin öz-çekim enerjisidir, < 0)
     */
    merge(i, j) {
      const E0 = this.kineticEnergy() + this.potentialEnergy();
      const mi = this.mass[i], mj = this.mass[j], M = mi + mj;
      const mu = M > 0 ? mi * mj / M : 0;
      const rel = [0, 0, 0], vrel = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        rel[k] = this.pos[3 * j + k] - this.pos[3 * i + k];
        vrel[k] = this.vel[3 * j + k] - this.vel[3 * i + k];
      }
      const orb = Vec.cross(rel, vrel);
      const heat = 0.5 * mu * Vec.dot(vrel, vrel);
      const pairU = -this.G * mi * mj / Math.sqrt(Vec.dot(rel, rel) + this.softening * this.softening || 1e-300);
      for (let k = 0; k < 3; k++) {
        const w = M > 0 ? 1 / M : 0.5;
        this.pos[3 * i + k] = M > 0 ? (mi * this.pos[3 * i + k] + mj * this.pos[3 * j + k]) * w : 0.5 * (this.pos[3 * i + k] + this.pos[3 * j + k]);
        this.vel[3 * i + k] = M > 0 ? (mi * this.vel[3 * i + k] + mj * this.vel[3 * j + k]) * w : 0.5 * (this.vel[3 * i + k] + this.vel[3 * j + k]);
        this.spin[3 * i + k] += this.spin[3 * j + k] + mu * orb[k];
      }
      this.mass[i] = M;
      this.radius[i] = Math.cbrt(this.radius[i] ** 3 + this.radius[j] ** 3);
      const keep = mi >= mj ? this.meta[i] : this.meta[j];
      const other = mi >= mj ? this.meta[j] : this.meta[i];
      this.meta[i] = keep;
      this.removeBody(j);
      const E1 = this.kineticEnergy() + this.potentialEnergy();
      this.dissipated += E0 - E1;
      this.mergeLog.push({ t: this.t, survivor: keep.name, absorbed: other.name, Q: E0 - E1, heat, binding: E0 - E1 - heat, pairU });
      this._accValid = false;
    }

    // -- korunan büyüklükler ---------------------------------------------
    /** K = Σ ½ m v² */
    kineticEnergy() {
      let K = 0;
      for (let i = 0; i < this.n; i++) {
        const vx = this.vel[3 * i], vy = this.vel[3 * i + 1], vz = this.vel[3 * i + 2];
        K += 0.5 * this.mass[i] * (vx * vx + vy * vy + vz * vz);
      }
      return K;
    }

    /** U = −Σ_{i<j} G m_i m_j / √(r_ij² + ε²) */
    potentialEnergy() {
      const n = this.n, p = this.pos, m = this.mass, eps2 = this.softening * this.softening;
      let U = 0;
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = i + 1; j < n; j++) {
          const dx = p[3 * j] - p[3 * i], dy = p[3 * j + 1] - p[3 * i + 1], dz = p[3 * j + 2] - p[3 * i + 2];
          const r2 = dx * dx + dy * dy + dz * dz + eps2;
          if (r2 > 0) s += m[j] / Math.sqrt(r2);
        }
        U -= this.G * m[i] * s;
      }
      return U;
    }

    totalEnergy() { return this.kineticEnergy() + this.potentialEnergy(); }

    /** P = Σ m v */
    momentum() {
      const P = [0, 0, 0];
      for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) P[k] += this.mass[i] * this.vel[3 * i + k];
      return P;
    }

    /** L = Σ m r × v (+ spin): orijine göre toplam açısal momentum */
    angularMomentum(includeSpin = true) {
      const L = [0, 0, 0];
      for (let i = 0; i < this.n; i++) {
        const m = this.mass[i];
        const x = this.pos[3 * i], y = this.pos[3 * i + 1], z = this.pos[3 * i + 2];
        const vx = this.vel[3 * i], vy = this.vel[3 * i + 1], vz = this.vel[3 * i + 2];
        L[0] += m * (y * vz - z * vy);
        L[1] += m * (z * vx - x * vz);
        L[2] += m * (x * vy - y * vx);
        if (includeSpin) { L[0] += this.spin[3 * i]; L[1] += this.spin[3 * i + 1]; L[2] += this.spin[3 * i + 2]; }
      }
      return L;
    }

    centerOfMass() {
      const R = [0, 0, 0]; const M = this.totalMass();
      if (M === 0) return R;
      for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) R[k] += this.mass[i] * this.pos[3 * i + k];
      return Vec.scale(R, 1 / M);
    }

    centerOfMassVelocity() {
      const M = this.totalMass();
      return M > 0 ? Vec.scale(this.momentum(), 1 / M) : [0, 0, 0];
    }

    /** Korunan büyüklüklerin anlık değeri. */
    conservedQuantities() {
      const K = this.kineticEnergy(), U = this.potentialEnergy();
      return {
        t: this.t, K, U, E: K + U, Q: this.dissipated, Etot: K + U + this.dissipated,
        P: this.momentum(), L: this.angularMomentum(), M: this.totalMass(),
        Rcm: this.centerOfMass(), Vcm: this.centerOfMassVelocity(),
      };
    }

    /** Hata ölçümleri için başlangıç değerlerini kaydeder. */
    markBaseline() {
      const q = this.conservedQuantities();
      let pScale = 0, lenScale = 0;
      for (let i = 0; i < this.n; i++) {
        const v = Math.hypot(this.vel[3 * i], this.vel[3 * i + 1], this.vel[3 * i + 2]);
        pScale += this.mass[i] * v;
        lenScale = Math.max(lenScale, Math.hypot(this.pos[3 * i] - q.Rcm[0], this.pos[3 * i + 1] - q.Rcm[1], this.pos[3 * i + 2] - q.Rcm[2]));
      }
      this.baseline = { ...q, pScale: pScale || 1, lenScale: lenScale || 1 };
      return this.baseline;
    }

    /**
     * Fizik tutarlılığı tanılaması:
     *  dE   = (K + U + Q − E₀) / |E₀|              enerji korunumu hatası
     *  dL   = |L − L₀| / |L₀|                       açısal momentum hatası
     *  dP   = |P − P₀| / Σ m|v|                     momentum hatası
     *  dRcm = |R(t) − (R₀ + V₀ (t − t₀))| / ölçek   kütle merkezinin düzgün doğrusal hareketi
     *  virial = 2K / |U|
     */
    diagnostics() {
      const q = this.conservedQuantities();
      const b = this.baseline || this.markBaseline();
      const Lb = Vec.norm(b.L);
      const expectedR = Vec.add(b.Rcm, Vec.scale(b.Vcm, q.t - b.t));
      return {
        ...q,
        dE: (q.Etot - b.Etot) / Math.abs(b.Etot || 1),
        dL: Lb > 0 ? Vec.norm(Vec.sub(q.L, b.L)) / Lb : Vec.norm(q.L),
        dP: Vec.norm(Vec.sub(q.P, b.P)) / b.pScale,
        dM: (q.M - b.M) / (b.M || 1),
        dRcm: Vec.norm(Vec.sub(q.Rcm, expectedR)) / b.lenScale,
        virial: q.U !== 0 ? 2 * q.K / Math.abs(q.U) : NaN,
      };
    }

    /**
     * Zaman adımı uygunluğu: en kısa çift dinamik zamanı t_dyn = √(r³ / G(m_i+m_j))
     * ve en kısa çift geçiş süresi r/|v_ij|. dt bunların küçük bir kesri olmalı.
     */
    minTimescale() {
      let tmin = Infinity;
      const eps2 = this.softening * this.softening;
      for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) {
        const mu = this.G * (this.mass[i] + this.mass[j]);
        let r2 = eps2, v2 = 0;
        for (let k = 0; k < 3; k++) {
          const d = this.pos[3 * j + k] - this.pos[3 * i + k], w = this.vel[3 * j + k] - this.vel[3 * i + k];
          r2 += d * d; v2 += w * w;
        }
        const r = Math.sqrt(r2);
        if (mu > 0) tmin = Math.min(tmin, Math.sqrt(r2 * r / mu));
        if (v2 > 0) tmin = Math.min(tmin, r / Math.sqrt(v2));
      }
      return tmin;
    }

    /** Newton yaklaşımının geçerliliği: max v/c ve min r / r_s (yalnız SI birimlerinde anlamlı). */
    relativisticCheck(c = CONST.c) {
      let vmax = 0, ratio = Infinity;
      for (let i = 0; i < this.n; i++) {
        vmax = Math.max(vmax, Math.hypot(this.vel[3 * i], this.vel[3 * i + 1], this.vel[3 * i + 2]));
        const rs = Formulas.schwarzschildRadius(this.G, this.mass[i], c);
        if (rs > 0) for (let j = 0; j < this.n; j++) if (j !== i) {
          const d = Math.hypot(this.pos[3 * j] - this.pos[3 * i], this.pos[3 * j + 1] - this.pos[3 * i + 1], this.pos[3 * j + 2] - this.pos[3 * i + 2]);
          ratio = Math.min(ratio, d / rs);
        }
      }
      return { betaMax: vmax / c, minDistanceOverRs: ratio };
    }

    // -- iki cisim analizi -------------------------------------------------
    /**
     * i cisminin "baskın" merkez cismi: i'den ağır olup Hill küresi i'yi içeren en hafif
     * cisim; yoksa en ağır cisim. (Ay → Dünya, Dünya → Güneş.)
     */
    primaryOf(i) {
      if (this.n < 2) return -1;
      let heaviest = -1;
      for (let k = 0; k < this.n; k++) if (k !== i && (heaviest < 0 || this.mass[k] > this.mass[heaviest])) heaviest = k;
      let maxAll = 0, top = -1;
      for (let k = 0; k < this.n; k++) if (this.mass[k] > maxAll) { maxAll = this.mass[k]; top = k; }
      let best = -1;
      for (let k = 0; k < this.n; k++) {
        if (k === i || k === top || this.mass[k] <= this.mass[i]) continue;
        const dTop = this._dist(k, top);
        const rH = dTop * Math.cbrt(this.mass[k] / (3 * maxAll));
        if (this._dist(i, k) < rH && (best < 0 || this.mass[k] < this.mass[best])) best = k;
      }
      return best >= 0 ? best : heaviest;
    }

    _dist(i, j) {
      return Math.hypot(this.pos[3 * j] - this.pos[3 * i], this.pos[3 * j + 1] - this.pos[3 * i + 1], this.pos[3 * j + 2] - this.pos[3 * i + 2]);
    }

    /** i cisminin j merkez cismine göre oskülatör (anlık) yörünge elemanları. */
    relativeOrbit(i, j = this.primaryOf(i)) {
      if (j < 0 || j === i) return null;
      const r = [0, 0, 0], v = [0, 0, 0];
      for (let k = 0; k < 3; k++) { r[k] = this.pos[3 * i + k] - this.pos[3 * j + k]; v[k] = this.vel[3 * i + k] - this.vel[3 * j + k]; }
      const mu = this.G * (this.mass[i] + this.mass[j]);
      const el = orbitalElements(r, v, mu);
      const rmag = Vec.norm(r);
      return {
        primary: j, mu, r, v, rmag, vmag: Vec.norm(v), ...el,
        vCirc: Formulas.circularVelocity(mu, rmag),
        vEsc: Formulas.escapeVelocity(mu, rmag),
        hill: el.e < 1 ? Formulas.hillRadius(el.a, el.e, this.mass[i], this.mass[j]) : NaN,
        soi: el.e < 1 ? Formulas.sphereOfInfluence(el.a, this.mass[i], this.mass[j]) : NaN,
      };
    }
  }

  // ------------------------------------------------------------------ yardımcılar
  /** Tekrarlanabilir rastgele sayı üreteci (mulberry32). */
  function rng(seed = 1) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  return {
    CONST, Vec, Formulas, INTEGRATORS, NBody,
    solveKeplerElliptic, solveKeplerHyperbolic, stateFromElements, orbitalElements, perifocalBasis,
    rng,
  };
});
