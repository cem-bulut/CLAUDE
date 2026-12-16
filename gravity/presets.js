/*
 * presets.js — hazır senaryolar
 * Her senaryo bir NBody sistemi ve görüntüleme için birim bilgisi döndürür.
 * Tarayıcıda `window.GravityPresets`, Node'da `require('./presets.js')`.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./physics.js'));
  else root.GravityPresets = factory(root.Gravity);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Gravity) {
  'use strict';
  const { CONST, NBody, Vec, stateFromElements, Formulas, rng } = Gravity;
  const D = CONST.DEG;

  // Birim sistemleri: değerler, gösterilen birimin temel birim cinsinden karşılığıdır.
  const SI_SOLAR = {
    length: { v: CONST.AU, name: 'AU' },
    time: { v: CONST.DAY, name: 'gün' },
    timeLong: { v: CONST.YEAR, name: 'yıl' },
    speed: { v: 1000, name: 'km/s' },
    mass: { v: CONST.M_EARTH, name: 'M⊕' },
    accel: { v: 1, name: 'm/s²' },
    energy: { v: 1, name: 'J' },
    angmom: { v: 1, name: 'kg·m²/s' },
    si: true,
  };
  const NBODY_UNITS = {
    length: { v: 1, name: 'L' },
    time: { v: 1, name: 'T' },
    timeLong: { v: 1, name: 'T' },
    speed: { v: 1, name: 'L/T' },
    mass: { v: 1, name: 'M' },
    accel: { v: 1, name: 'L/T²' },
    energy: { v: 1, name: 'E' },
    angmom: { v: 1, name: 'M·L²/T' },
    si: false,
  };

  // --- Güneş sistemi: JPL "Keplerian Elements for Approximate Positions" (J2000, ekliptik) ---
  // a [AU], e, i [°], L ortalama boylam [°], ϖ periapsis boylamı [°], Ω çıkış düğümü [°]
  const PLANETS = [
    { name: 'Merkür', m: 3.3011e23, R: 2.4397e6, color: '#b5b5b5', el: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593] },
    { name: 'Venüs', m: 4.8675e24, R: 6.0518e6, color: '#e8cda2', el: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255] },
    { name: 'Dünya–Ay', emb: true, el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0] },
    { name: 'Mars', m: 6.4171e23, R: 3.3895e6, color: '#d9603b', el: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891] },
    { name: 'Jüpiter', m: 1.89819e27, R: 6.9911e7, color: '#d8b48a', el: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909] },
    { name: 'Satürn', m: 5.6834e26, R: 5.8232e7, color: '#e3d29b', el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448] },
    { name: 'Uranüs', m: 8.6813e25, R: 2.5362e7, color: '#9fd8e0', el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503] },
    { name: 'Neptün', m: 1.02413e26, R: 2.4622e7, color: '#5b7fe0', el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574] },
  ];

  function jplToElements([a, e, i, L, varpi, Omega]) {
    return { a: a * CONST.AU, e, i: i * D, Omega: Omega * D, omega: (varpi - Omega) * D, M: (L - varpi) * D };
  }

  function solarSystem() {
    const G = CONST.G, Msun = CONST.M_SUN;
    const sys = new NBody({ G, softening: 0, collisions: true });
    sys.addBody({ name: 'Güneş', m: Msun, R: CONST.R_SUN, color: '#ffd34d', r: [0, 0, 0], v: [0, 0, 0] });
    const mE = CONST.M_EARTH, mM = 7.342e22;
    for (const p of PLANETS) {
      if (p.emb) {
        // Dünya–Ay kütle merkezi Güneş etrafında; Dünya ve Ay bu merkez etrafında.
        const emb = stateFromElements(jplToElements(p.el), G * (Msun + mE + mM));
        const moonRel = stateFromElements({ a: 3.844e8, e: 0.0549, i: 5.145 * D, Omega: 125.08 * D, omega: 318.15 * D, M: 135.27 * D }, G * (mE + mM));
        const fE = mM / (mE + mM), fM = mE / (mE + mM);
        sys.addBody({ name: 'Dünya', m: mE, R: CONST.R_EARTH, color: '#4f9dff', r: Vec.sub(emb.r, Vec.scale(moonRel.r, fE)), v: Vec.sub(emb.v, Vec.scale(moonRel.v, fE)) });
        sys.addBody({ name: 'Ay', m: mM, R: 1.7374e6, color: '#cfcfcf', r: Vec.add(emb.r, Vec.scale(moonRel.r, fM)), v: Vec.add(emb.v, Vec.scale(moonRel.v, fM)) });
      } else {
        const s = stateFromElements(jplToElements(p.el), G * (Msun + p.m));
        sys.addBody({ name: p.name, m: p.m, R: p.R, color: p.color, r: s.r, v: s.v });
      }
    }
    sys.moveToCenterOfMassFrame();
    return {
      system: sys, units: SI_SOLAR, dt: 0.25 * CONST.DAY, stepsPerFrame: 40, method: 'yoshida4',
      viewScale: 1 / (6 * CONST.AU), follow: 'com', newBodyMass: CONST.M_EARTH,
      info: 'Güneş, 8 gezegen ve Ay. Başlangıç konumları JPL J2000 yaklaşık yörünge elemanlarından Kepler denklemi çözülerek hesaplanır; sistem kütle merkezi çerçevesine taşınır.',
    };
  }

  function keplerOrbit() {
    const G = 1, M = 1, m = 1e-3;
    const sys = new NBody({ G, softening: 0, collisions: true });
    const el = { a: 1, e: 0.6, i: 0, Omega: 0, omega: 0, M: 0 };
    const s = stateFromElements(el, G * (M + m));
    // İki cismi kütle merkezine göre yerleştir: r_M = −m/(M+m) r,  r_m = M/(M+m) r
    sys.addBody({ name: 'Yıldız', m: M, R: 0.02, color: '#ffd34d', r: Vec.scale(s.r, -m / (M + m)), v: Vec.scale(s.v, -m / (M + m)) });
    sys.addBody({ name: 'Gezegen', m, R: 0.005, color: '#4fd1ff', r: Vec.scale(s.r, M / (M + m)), v: Vec.scale(s.v, M / (M + m)) });
    return {
      system: sys, units: NBODY_UNITS, dt: 0.002, stepsPerFrame: 5, method: 'yoshida4',
      viewScale: 1 / 1.8, follow: 'com', select: 1, newBodyMass: 1e-4,
      info: 'e = 0.6 olan tek gezegen. Kepler yasaları sınanır: elips yörünge (1.), eşit sürede eşit alan (2.), T² ∝ a³ (3.). Analitik dönem T = 2π√(a³/μ).',
    };
  }

  function binaryPlanet() {
    // Kepler-16 benzeri çevre-ikili (circumbinary) sistem
    const G = CONST.G, Ms = CONST.M_SUN;
    const m1 = 0.6897 * Ms, m2 = 0.20255 * Ms, mp = 0.333 * 1.89819e27;
    const sys = new NBody({ G, softening: 0, collisions: true });
    const bin = stateFromElements({ a: 0.22431 * CONST.AU, e: 0.15944, i: 0, Omega: 0, omega: 263.464 * D, M: 0 }, G * (m1 + m2));
    const f1 = m2 / (m1 + m2), f2 = m1 / (m1 + m2);
    sys.addBody({ name: 'Yıldız A', m: m1, R: 0.6489 * CONST.R_SUN, color: '#ffb347', r: Vec.scale(bin.r, -f1), v: Vec.scale(bin.v, -f1) });
    sys.addBody({ name: 'Yıldız B', m: m2, R: 0.22623 * CONST.R_SUN, color: '#ff6b4a', r: Vec.scale(bin.r, f2), v: Vec.scale(bin.v, f2) });
    const pl = stateFromElements({ a: 0.7048 * CONST.AU, e: 0.0069, i: 0.3 * D, Omega: 0, omega: 318 * D, M: 0 }, G * (m1 + m2 + mp));
    sys.addBody({ name: 'Gezegen b', m: mp, R: 0.7538 * 6.9911e7, color: '#7fd4ff', r: pl.r, v: pl.v });
    sys.moveToCenterOfMassFrame();
    return {
      system: sys, units: SI_SOLAR, dt: 0.02 * CONST.DAY, stepsPerFrame: 60, method: 'yoshida4',
      viewScale: 1 / (1.0 * CONST.AU), follow: 'com', select: 2, newBodyMass: CONST.M_EARTH,
      info: 'Kepler-16 benzeri ikili yıldız ve iki yıldızın birden etrafında dolanan gezegen. Gezegenin yörüngesi ikilinin değişken çekimiyle sürekli bozulur (oskülatör elemanlar salınır).',
    };
  }

  function trojans() {
    const G = CONST.G, M = CONST.M_SUN, mJ = 1.89819e27, a = 5.2 * CONST.AU;
    const sys = new NBody({ G, softening: 0, collisions: false });
    const q = mJ / (M + mJ);
    const Omega = Math.sqrt(G * (M + mJ) / (a * a * a));             // açısal hız: Kepler'in 3. yasası
    const rot = (r) => [-Omega * r[1], Omega * r[0], 0];             // v = Ω × r (birlikte dönen çerçeve)
    sys.addBody({ name: 'Güneş', m: M, R: CONST.R_SUN, color: '#ffd34d', r: [-q * a, 0, 0], v: rot([-q * a, 0, 0]) });
    sys.addBody({ name: 'Jüpiter', m: mJ, R: 6.9911e7, color: '#d8b48a', r: [(1 - q) * a, 0, 0], v: rot([(1 - q) * a, 0, 0]) });
    const L = Formulas.lagrangePoints(a, M, mJ);
    const rand = rng(7);
    const addAround = (p, label, color, count, spread) => {
      for (let k = 0; k < count; k++) {
        const ang = Math.atan2(p[1], p[0]) + (rand() - 0.5) * spread;
        const rr = Math.hypot(p[0], p[1]) * (1 + (rand() - 0.5) * 0.02);
        const r = [rr * Math.cos(ang), rr * Math.sin(ang), (rand() - 0.5) * 0.01 * a];
        sys.addBody({ name: `${label}-${k + 1}`, m: 1e15, R: 0, color, r, v: rot(r) });
      }
    };
    addAround(L.L4, 'L4', '#8cff8c', 25, 0.6);
    addAround(L.L5, 'L5', '#ff8cf0', 25, 0.6);
    for (const key of ['L1', 'L2', 'L3']) sys.addBody({ name: key, m: 1e15, R: 0, color: '#ffffff', r: L[key], v: rot(L[key]) });
    sys.moveToCenterOfMassFrame();
    return {
      system: sys, units: SI_SOLAR, dt: 2 * CONST.DAY, stepsPerFrame: 20, method: 'yoshida4',
      viewScale: 1 / (7 * CONST.AU), follow: 'com', select: 1, newBodyMass: 1e15,
      info: 'Güneş–Jüpiter sistemi ve Lagrange noktaları. L4/L5 (60°) kararlıdır: asteroitler orada "iribaş" yörüngelerinde kalır. L1, L2, L3 kararsızdır: oradaki cisimler zamanla uzaklaşır.',
    };
  }

  function figureEight() {
    // Chenciner & Montgomery (2000) sekiz şekilli periyodik çözüm, G = m = 1
    const sys = new NBody({ G: 1, softening: 0, collisions: false });
    const x1 = [0.97000436, -0.24308753, 0], v3 = [-0.93240737, -0.86473146, 0];
    const v1 = Vec.scale(v3, -0.5);
    sys.addBody({ name: 'A', m: 1, R: 0, color: '#ff6b6b', r: x1, v: v1 });
    sys.addBody({ name: 'B', m: 1, R: 0, color: '#6bff95', r: Vec.scale(x1, -1), v: v1 });
    sys.addBody({ name: 'C', m: 1, R: 0, color: '#6bb8ff', r: [0, 0, 0], v: v3 });
    return {
      system: sys, units: NBODY_UNITS, dt: 0.001, stepsPerFrame: 8, method: 'yoshida4',
      viewScale: 1 / 1.4, follow: 'com', newBodyMass: 0.01, period: 6.32591398,
      info: 'Üç eşit kütlenin aynı sekiz şeklindeki yolu izlediği periyodik çözüm (T ≈ 6.3259). Toplam açısal momentum sıfırdır.',
    };
  }

  function coldCollapse() {
    const sys = new NBody({ G: 1, softening: 0, collisions: true });
    const rand = rng(42), N = 150, Mtot = 1, Rsph = 1;
    for (let k = 0; k < N; k++) {
      // homojen küre içinde rastgele nokta (reddetme yöntemi)
      let p;
      do { p = [2 * rand() - 1, 2 * rand() - 1, 2 * rand() - 1]; } while (Vec.norm(p) > 1);
      p = Vec.scale(p, Rsph);
      const v = [0.05 * (rand() - 0.5), 0.05 * (rand() - 0.5), 0.05 * (rand() - 0.5)];
      const hue = Math.round(200 + 60 * rand());
      sys.addBody({ name: `Parçacık ${k + 1}`, m: Mtot / N, R: 0.012, color: `hsl(${hue},80%,70%)`, r: p, v: Vec.add(v, [-0.25 * p[1], 0.25 * p[0], 0]) });
    }
    sys.moveToCenterOfMassFrame();
    const rho = Formulas.density(Mtot, Rsph);
    return {
      system: sys, units: NBODY_UNITS, dt: 4e-4, stepsPerFrame: 10, method: 'yoshida4',
      viewScale: 1 / 1.5, follow: 'com', newBodyMass: 0.01,
      tff: Formulas.freeFallTimeSphere(1, rho),
      info: 'Soğuk, hafif dönen bir bulutun kütle çekimiyle çöküşü. Çarpışan parçacıklar birleşir: kütle, momentum ve açısal momentum (spin dahil) korunur; kaybolan mekanik enerji Q olarak izlenir. Çöküş süresi t_ff = √(3π/32Gρ) ≈ 1.11.',
    };
  }

  function galaxyFlyby() {
    const G = 1, eps = 0.05;
    const sys = new NBody({ G, softening: eps, collisions: false });
    const rand = rng(3);
    const makeDisk = (center, vel, Mc, nStars, rMax, color, tilt, label) => {
      sys.addBody({ name: `${label} çekirdeği`, m: Mc, R: 0, color: '#ffffff', r: center, v: vel });
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      for (let k = 0; k < nStars; k++) {
        const r = 0.2 + rMax * Math.sqrt(rand());
        const th = TAU() * rand();
        // Yumuşatılmış potansiyelde dairesel hız: v² = G M r² / (r² + ε²)^{3/2}
        const vc = Math.sqrt(G * Mc * r * r / Math.pow(r * r + eps * eps, 1.5));
        let p = [r * Math.cos(th), r * Math.sin(th), 0];
        let v = [-vc * Math.sin(th), vc * Math.cos(th), 0];
        p = [p[0], p[1] * ct, p[1] * st]; v = [v[0], v[1] * ct, v[1] * st];   // x ekseni etrafında eğ
        sys.addBody({ name: `${label} yıldız ${k + 1}`, m: 1e-7, R: 0, color, r: Vec.add(center, p), v: Vec.add(vel, v) });
      }
    };
    // Çekirdeklerin göreli yörüngesi: a = 12, e = 0.9 → periapsis q = a(1 − e) = 1.2.
    // Başlangıç r = 5'te, periapsise yaklaşırken (E = −0.866, M = E − e sin E).
    const MA = 1, MB = 0.6, Mt = MA + MB;
    const E0 = -Math.acos((1 - 5 / 12) / 0.9);
    const rel = stateFromElements({ a: 12, e: 0.9, M: E0 - 0.9 * Math.sin(E0) }, G * Mt);
    makeDisk(Vec.scale(rel.r, -MB / Mt), Vec.scale(rel.v, -MB / Mt), MA, 160, 1.0, '#8fc7ff', 0, 'Gökada A');
    makeDisk(Vec.scale(rel.r, MA / Mt), Vec.scale(rel.v, MA / Mt), MB, 110, 0.8, '#ffb38f', 0.9, 'Gökada B');
    sys.moveToCenterOfMassFrame();
    return {
      system: sys, units: NBODY_UNITS, dt: 0.004, stepsPerFrame: 4, method: 'verlet',
      viewScale: 1 / 3.5, follow: 'com', newBodyMass: 0.05,
      info: 'İki disk gökadanın yakın geçişi (Toomre tipi). Yıldızlar test parçacığıdır (çok küçük kütle). Plummer yumuşatması ε = 0.05: kuvvet ve potansiyel aynı Φ = −GM/√(r²+ε²) ifadesinden türetildiği için enerji yine korunur. Gelgit kuvvetleri kuyruklar ve köprüler oluşturur.',
    };
  }
  const TAU = () => 2 * Math.PI;

  function sandbox() {
    const G = CONST.G, M = CONST.M_SUN;
    const sys = new NBody({ G, softening: 0, collisions: true });
    sys.addBody({ name: 'Güneş', m: M, R: CONST.R_SUN, color: '#ffd34d', r: [0, 0, 0], v: [0, 0, 0] });
    const s = stateFromElements({ a: CONST.AU, e: 0.0167, i: 0, Omega: 0, omega: 0, M: 0 }, G * (M + CONST.M_EARTH));
    sys.addBody({ name: 'Dünya', m: CONST.M_EARTH, R: CONST.R_EARTH, color: '#4f9dff', r: s.r, v: s.v });
    sys.moveToCenterOfMassFrame();
    return {
      system: sys, units: SI_SOLAR, dt: 0.25 * CONST.DAY, stepsPerFrame: 4, method: 'yoshida4',
      viewScale: 1 / (2.5 * CONST.AU), follow: 'com', newBodyMass: CONST.M_EARTH,
      info: 'Yalnızca Güneş ve Dünya. Yeni gezegenler fırlatarak kendi sisteminizi kurun.',
    };
  }

  const PRESETS = {
    sandbox: { title: 'Kendi sistemini kur', build: sandbox },
    solar: { title: 'Güneş sistemi (J2000)', build: solarSystem },
    kepler: { title: 'Kepler yörüngesi (e = 0.6)', build: keplerOrbit },
    binary: { title: 'İkili yıldız + gezegen (Kepler-16 benzeri)', build: binaryPlanet },
    trojans: { title: 'Lagrange noktaları ve Truva asteroitleri', build: trojans },
    figure8: { title: 'Üç cisim: sekiz şekli', build: figureEight },
    collapse: { title: 'Soğuk çöküş (birleşmeli)', build: coldCollapse },
    galaxies: { title: 'Gökada yakın geçişi', build: galaxyFlyby },
  };

  return { PRESETS, SI_SOLAR, NBODY_UNITS };
});
