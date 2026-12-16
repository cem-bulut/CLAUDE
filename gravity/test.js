// Fizik doğrulama testleri — çalıştırma: node --test gravity/test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./physics.js');
const { PRESETS } = require('./presets.js');
const { NBody, Vec, Formulas, CONST, stateFromElements, orbitalElements } = G;

const close = (a, b, rel, msg) =>
  assert.ok(Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300), `${msg}: ${a} ≠ ${b} (göreli tolerans ${rel})`);

/** G = 1, merkez kütle M ve hafif uyduyla, kütle merkezi çerçevesinde iki cisim sistemi */
function twoBody(el, M = 1, m = 1e-3, opts = {}) {
  const sys = new NBody({ G: 1, collisions: false, ...opts });
  const s = stateFromElements(el, M + m);
  sys.addBody({ m: M, r: Vec.scale(s.r, -m / (M + m)), v: Vec.scale(s.v, -m / (M + m)) });
  sys.addBody({ m, r: Vec.scale(s.r, M / (M + m)), v: Vec.scale(s.v, M / (M + m)) });
  sys.markBaseline();
  return sys;
}
const relState = (sys) => ({
  r: Vec.sub(sys.getBody(1).r, sys.getBody(0).r),
  v: Vec.sub(sys.getBody(1).v, sys.getBody(0).v),
});

test('Newton: kuvvet ters kare yasasına uyar ve F_ij = −F_ji', () => {
  const sys = new NBody({ G: CONST.G });
  sys.addBody({ m: 5.972e24, r: [0, 0, 0] });
  sys.addBody({ m: 7.342e22, r: [3.844e8, 0, 0] });
  sys.computeAccelerations();
  const F = Formulas.gravitationalForce(CONST.G, 5.972e24, 7.342e22, 3.844e8);
  close(sys.mass[1] * -sys.acc[3], F, 1e-14, 'Ay üzerindeki kuvvet');
  close(sys.mass[0] * sys.acc[0], F, 1e-14, 'Dünya üzerindeki kuvvet');
  // Dünya yüzeyinde g ≈ 9.82 m/s²
  close(Formulas.surfaceGravity(CONST.G, CONST.M_EARTH, CONST.R_EARTH), 9.82, 2e-3, 'yüzey çekimi');
});

test('Kabuk teoremi: düzgün küresel kabuk içinde net çekim ≈ 0, dışında noktasal kütle gibi', () => {
  const sys = new NBody({ G: 1 });
  const N = 4000, golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < N; k++) {            // Fibonacci küresi: yüzeye neredeyse düzgün dağılım
    const z = 1 - (2 * k + 1) / N, r = Math.sqrt(1 - z * z), th = golden * k;
    sys.addBody({ m: 1 / N, r: [r * Math.cos(th), r * Math.sin(th), z] });
  }
  const inside = sys.fieldAt([0.3, 0.1, -0.2]);
  assert.ok(Vec.norm(inside.g) < 2e-3, `kabuk içi alan çok büyük: ${Vec.norm(inside.g)}`);
  close(inside.phi, -1, 1e-3, 'kabuk içi potansiyel sabit (−GM/R)');
  const out = sys.fieldAt([3, 0, 0]);
  close(Vec.norm(out.g), 1 / 9, 1e-4, 'kabuk dışı alan GM/r²');
});

test('Kepler 3. yasası: dairesel yörünge bir dönemde başa döner', () => {
  for (const a of [0.5, 1, 2]) {
    const sys = twoBody({ a, e: 0 });
    const T = Formulas.keplerPeriod(a, 1 + 1e-3);
    const steps = 4000, dt = T / steps;
    const r0 = relState(sys).r;
    for (let k = 0; k < steps; k++) sys.step(dt, 'yoshida4');
    const err = Vec.norm(Vec.sub(relState(sys).r, r0)) / a;
    assert.ok(err < 1e-9, `a=${a}: bir dönem sonra konum hatası ${err}`);
  }
});

test('Eksantrik yörünge analitik Kepler çözümüyle örtüşür (e = 0.7)', () => {
  const el = { a: 1, e: 0.7, i: 0.4, Omega: 1.1, omega: 2.0, M: 0.3 };
  const mu = 1 + 1e-3;
  const sys = twoBody(el);
  const T = Formulas.keplerPeriod(1, mu), dt = T / 20000, n = Formulas.meanMotion(1, mu);
  for (let k = 0; k < 20000 * 3; k++) sys.step(dt, 'yoshida4');
  const expected = stateFromElements({ ...el, M: el.M + n * sys.t }, mu);
  const err = Vec.norm(Vec.sub(relState(sys).r, expected.r));
  assert.ok(err < 1e-7, `3 dönem sonra analitik çözümden sapma ${err}`);
});

test('Yörünge elemanları ↔ durum vektörü gidiş-dönüş tutarlı (eliptik ve hiperbolik)', () => {
  const cases = [
    { a: 2.5, e: 0.3, i: 0.7, Omega: 4.0, omega: 1.3, M: 2.2 },
    { a: 1.0, e: 0.95, i: 2.9, Omega: 0.2, omega: 5.5, M: 6.0 },
    { a: -1.5, e: 1.8, i: 0.5, Omega: 1.0, omega: 2.0, M: 1.7 },
  ];
  for (const el of cases) {
    const s = stateFromElements(el, 3.2);
    const back = orbitalElements(s.r, s.v, 3.2);
    for (const key of ['a', 'e', 'i', 'Omega', 'omega', 'M']) close(back[key], el[key], 1e-9, `${key} (e=${el.e})`);
    // Vis-viva: v² = μ(2/r − 1/a)
    close(Vec.norm(s.v), Formulas.visViva(3.2, Vec.norm(s.r), el.a), 1e-12, 'vis-viva');
  }
});

test('Kepler 2. yasası: alan hızı (h/2) sabittir', () => {
  const sys = twoBody({ a: 1, e: 0.8 });
  const h0 = Vec.norm(Vec.cross(relState(sys).r, relState(sys).v));
  for (let k = 0; k < 5000; k++) {
    sys.step(1e-3, 'verlet');
    const s = relState(sys);
    close(Vec.norm(Vec.cross(s.r, s.v)), h0, 1e-11, 'alan hızı');
  }
});

test('Korunum yasaları: rastgele 30 cisim (enerji, momentum, açısal momentum, kütle merkezi)', () => {
  const rand = G.rng(11);
  const sys = new NBody({ G: 1, collisions: false, softening: 0.05 });
  for (let k = 0; k < 30; k++) {
    sys.addBody({ m: 0.5 + rand(), r: [rand() * 4 - 2, rand() * 4 - 2, rand() * 4 - 2], v: [rand() - 0.5, rand() - 0.5, rand() - 0.5] });
  }
  sys.markBaseline();
  for (let k = 0; k < 4000; k++) sys.step(5e-4, 'yoshida4');
  const d = sys.diagnostics();
  assert.ok(Math.abs(d.dE) < 1e-8, `enerji hatası ${d.dE}`);
  assert.ok(d.dP < 1e-13, `momentum hatası ${d.dP}`);
  assert.ok(d.dL < 1e-12, `açısal momentum hatası ${d.dL}`);
  assert.ok(d.dRcm < 1e-12, `kütle merkezi sapması ${d.dRcm}`);
});

test('Integratör mertebeleri: hata dt^p ile ölçeklenir', () => {
  const el = { a: 1, e: 0.5 };
  const mu = 1 + 1e-3, T = Formulas.keplerPeriod(1, mu);
  const errAt = (method, steps) => {
    const sys = twoBody(el);
    for (let k = 0; k < steps; k++) sys.step(0.37 * T / steps, method);   // dönem ortası: hata iptali yok
    const ex = stateFromElements({ ...el, M: Formulas.meanMotion(1, mu) * sys.t }, mu);
    return Vec.norm(Vec.sub(relState(sys).r, ex.r));
  };
  const expect = { euler: 1, verlet: 2, yoshida4: 4, rk4: 4 };
  for (const [method, p] of Object.entries(expect)) {
    const base = method === 'euler' ? 20000 : 1000;
    const ratio = errAt(method, base) / errAt(method, 2 * base);
    const order = Math.log2(ratio);
    assert.ok(Math.abs(order - p) < 0.35, `${method}: ölçülen mertebe ${order.toFixed(2)}, beklenen ${p}`);
  }
});

test('Simplektik yöntemlerde enerji hatası sınırlı kalır, RK4\'te doğrusal büyür', () => {
  // Her dönemde 200 adım, e = 0.6. Maksimum |ΔE/E₀| 50. ve 200. dönemde karşılaştırılır.
  const run = (method) => {
    const sys = twoBody({ a: 1, e: 0.6 });
    let max = 0, at50 = 0;
    for (let orbit = 1; orbit <= 200; orbit++) {
      for (let k = 0; k < 200; k++) { sys.step(2 * Math.PI / 200, method); max = Math.max(max, Math.abs(sys.diagnostics().dE)); }
      if (orbit === 50) at50 = max;
    }
    return { growth: max / at50, max };
  };
  for (const m of ['verlet', 'yoshida4']) {
    const r = run(m);
    assert.ok(r.growth < 1.05, `${m}: enerji hatası büyümemeli (oran ${r.growth})`);
  }
  const rk = run('rk4');
  assert.ok(rk.growth > 3, `RK4 sürüklenmesi zamanla büyümeli (oran ${rk.growth})`);
});

test('Zamanda tersinirlik: ileri N adım + v → −v + N adım = başlangıç', () => {
  const sys = PRESETS.figure8.build().system;
  const start = Array.from(sys.pos);
  for (let k = 0; k < 3000; k++) sys.step(1e-3, 'verlet');
  sys.reverseTime();
  for (let k = 0; k < 3000; k++) sys.step(1e-3, 'verlet');
  const err = Math.max(...start.map((x, k) => Math.abs(x - sys.pos[k])));
  assert.ok(err < 1e-11, `geri dönüş hatası ${err}`);
});

test('Sekiz şekli çözümü bir dönem sonra başlangıca döner', () => {
  const p = PRESETS.figure8.build();
  const sys = p.system, start = Array.from(sys.pos);
  const steps = 63259, dt = p.period / steps;
  for (let k = 0; k < steps; k++) sys.step(dt, 'yoshida4');
  const err = Math.max(...start.map((x, k) => Math.abs(x - sys.pos[k])));
  assert.ok(err < 1e-5, `periyodiklik hatası ${err}`);
  assert.ok(Vec.norm(sys.angularMomentum()) < 1e-7, 'toplam açısal momentum sıfır olmalı');
});

test('Virial teoremi: Kepler yörüngesinde ⟨2K⟩ = −⟨U⟩', () => {
  const sys = twoBody({ a: 1, e: 0.7 }, 1, 1);           // eşit kütleler
  const mu = 2, T = Formulas.keplerPeriod(1, mu), steps = 20000, dt = T / steps;
  let sK = 0, sU = 0;
  for (let k = 0; k < steps; k++) { sys.step(dt, 'yoshida4'); sK += sys.kineticEnergy(); sU += sys.potentialEnergy(); }
  close(2 * sK / -sU, 1, 1e-6, 'virial oranı');
});

test('Çarpışma/birleşme: kütle, momentum, açısal momentum ve K + U + Q korunur', () => {
  const sys = new NBody({ G: 1, collisions: true });
  sys.addBody({ m: 2, R: 0.1, r: [-1, 0.05, 0], v: [0.8, 0, 0.1] });
  sys.addBody({ m: 1, R: 0.1, r: [1, -0.05, 0], v: [-0.9, 0.05, 0] });
  sys.addBody({ m: 0.5, R: 0.01, r: [0, 3, 0], v: [0.4, 0, 0] });
  sys.markBaseline();
  for (let k = 0; k < 4000 && sys.n === 3; k++) sys.step(1e-3, 'yoshida4');
  assert.equal(sys.n, 2, 'iki cisim birleşmeliydi');
  const ev = sys.mergeLog[0];
  assert.ok(ev.heat > 0, 'esnek olmayan çarpışmada ısıya enerji geçmeli');
  close(ev.Q, sys.dissipated, 1e-15, 'Q kaydı');
  close(ev.heat + ev.binding, ev.Q, 1e-12, 'Q = ısı + bağlanma');
  for (let k = 0; k < 2000; k++) sys.step(1e-3, 'yoshida4');
  const d = sys.diagnostics();
  assert.ok(Math.abs(d.dM) < 1e-15, 'kütle');
  assert.ok(d.dP < 1e-13, `momentum ${d.dP}`);
  assert.ok(d.dL < 1e-12, `açısal momentum (spin dahil) ${d.dL}`);
  assert.ok(Math.abs(d.dE) < 1e-6, `K + U + Q ${d.dE}`);
  close(sys.radius[0], Math.cbrt(0.1 ** 3 + 0.1 ** 3), 1e-14, 'hacim korunumu');
});

test('Güneş sistemi: Dünya yılı ≈ 365.256 gün, Ay ayı ≈ 27.32 gün, momentum sıfır', () => {
  const p = PRESETS.solar.build();
  const sys = p.system;
  const iE = sys.meta.findIndex((m) => m.name === 'Dünya');
  const iM = sys.meta.findIndex((m) => m.name === 'Ay');
  assert.equal(sys.primaryOf(iM), iE, 'Ay\'ın merkez cismi Dünya olmalı');
  assert.equal(sys.primaryOf(iE), 0, 'Dünya\'nın merkez cismi Güneş olmalı');
  close(sys.relativeOrbit(iM).T / CONST.DAY, 27.32, 0.01, 'Ay\'ın yıldızıl dönemi');
  assert.ok(Vec.norm(sys.momentum()) / (CONST.M_SUN * 1) < 1e-12, 'kütle merkezi çerçevesi');
  // Dünya–Ay kütle merkezinin Güneş etrafındaki dönemi
  const mE = sys.mass[iE], mM = sys.mass[iM];
  const embR = Vec.scale(Vec.add(Vec.scale(sys.getBody(iE).r, mE), Vec.scale(sys.getBody(iM).r, mM)), 1 / (mE + mM));
  const embV = Vec.scale(Vec.add(Vec.scale(sys.getBody(iE).v, mE), Vec.scale(sys.getBody(iM).v, mM)), 1 / (mE + mM));
  const el = orbitalElements(Vec.sub(embR, sys.getBody(0).r), Vec.sub(embV, sys.getBody(0).v), CONST.G * (sys.mass[0] + mE + mM));
  close(el.T / CONST.DAY, 365.256, 2e-3, 'Dünya yılı');
  sys.markBaseline();
  for (let k = 0; k < 4 * 365; k++) sys.step(p.dt, p.method);                 // 1 yıl
  assert.ok(Math.abs(sys.diagnostics().dE) < 1e-8, `1 yılda enerji hatası ${sys.diagnostics().dE}`);
  const rel = sys.relativisticCheck();
  assert.ok(rel.betaMax < 1e-3 && rel.minDistanceOverRs > 1e4, 'Newton yaklaşımı geçerli olmalı');
});

test('Lagrange L4: Truva asteroitleri 20 Jüpiter yılı boyunca 60° bölgesinde kalır', () => {
  const p = PRESETS.trojans.build();
  const sys = p.system;
  const iJ = sys.meta.findIndex((m) => m.name === 'Jüpiter');
  const ids = sys.meta.map((m, k) => (m.name.startsWith('L4-') ? k : -1)).filter((k) => k >= 0);
  const TJ = Formulas.keplerPeriod(5.2 * CONST.AU, CONST.G * (sys.mass[0] + sys.mass[iJ]));
  const steps = Math.round(20 * TJ / p.dt);
  for (let k = 0; k < steps; k++) sys.step(p.dt, p.method);
  const angJ = Math.atan2(sys.pos[3 * iJ + 1] - sys.pos[1], sys.pos[3 * iJ] - sys.pos[0]);
  for (const k of ids) {
    const ang = Math.atan2(sys.pos[3 * k + 1] - sys.pos[1], sys.pos[3 * k] - sys.pos[0]);
    let diff = ((ang - angJ) * 180 / Math.PI + 540) % 360 - 180;
    assert.ok(diff > 20 && diff < 120, `${sys.meta[k].name} L4 bölgesinden çıktı: ${diff.toFixed(1)}°`);
  }
});

test('Yumuşatılmış potansiyelde kuvvet = −∇U (sayısal türev)', () => {
  const sys = new NBody({ G: 1.3, softening: 0.2 });
  sys.addBody({ m: 1.5, r: [0.1, 0.2, -0.3] });
  sys.addBody({ m: 0.7, r: [0.4, -0.1, 0.25] });
  sys.addBody({ m: 2.2, r: [-0.3, 0.05, 0.1] });
  sys.computeAccelerations();
  const h = 1e-6;
  for (let c = 0; c < 3; c++) {
    sys.pos[c] += h; const Up = sys.potentialEnergy();
    sys.pos[c] -= 2 * h; const Um = sys.potentialEnergy();
    sys.pos[c] += h;
    close(-(Up - Um) / (2 * h), sys.mass[0] * sys.acc[c], 1e-7, `F_${'xyz'[c]}`);
  }
});

test('Formül kütüphanesi bilinen değerleri verir', () => {
  const muSun = CONST.G * CONST.M_SUN;
  close(Formulas.circularVelocity(muSun, CONST.AU) / 1000, 29.78, 1e-3, 'Dünya yörünge hızı (km/s)');
  close(Formulas.escapeVelocity(CONST.G * CONST.M_EARTH, CONST.R_EARTH) / 1000, 11.186, 1e-3, 'Dünya kaçış hızı (km/s)');
  close(Formulas.schwarzschildRadius(CONST.G, CONST.M_SUN), 2953, 1e-3, 'Güneş Schwarzschild yarıçapı (m)');
  close(Formulas.hillRadius(CONST.AU, 0, CONST.M_EARTH, CONST.M_SUN) / 1e9, 1.4966, 2e-3, 'Dünya Hill küresi (milyon km)');
  close(Formulas.synodicPeriod(365.256, 686.98), 779.9, 1e-3, 'Mars sinodik dönemi (gün)');
  close(Formulas.freeFallTime(1, 1), Math.PI / (2 * Math.sqrt(2)), 1e-15, 'serbest düşüş süresi');
  const L = Formulas.lagrangePoints(1, 1, 0);
  close(L.L4[0], 0.5, 1e-15, 'L4 x'); close(L.L4[1], Math.sqrt(3) / 2, 1e-15, 'L4 y');
});
