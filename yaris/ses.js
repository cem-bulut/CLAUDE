// Sentezlenmiş sesler. Ses dosyası yoktur: çalgılar, motor ve efektler açılışta küçük tamponlara işlenir,
// çalarken yalnızca tampon + kazanç düğümü kullanılır (işlemci dostu). Ezgiler bu oyun için yazılmıştır.
//
// Oyun:  bas() motor(hız m/s, gaz, kayma, nitro, çalışıyor) bip(son) carp(güç) ped() tur() kazan()
//        aracAyar({tip}) rakip(uzaklık m, yan -1..1, hızFarkı m/s) zemin('asfalt'|'toprak'|'cakil'|'kar') su(güç 0..1)
//        hava('acik'|'yagmur'|'ruzgar'|'kar') seyirci(güç 0..1)
// Müzik: muzikAyar(açık) bolge(id|'menu') yogunluk(0..1) muzik() (isteğe bağlı; planlayıcı kendi zamanlayıcısıyla da yürür)
// Arayüz: tik() para() yildiz(1..3) kilit(açıldı = true)   Genel: duzey(müzik, efekt) durdur() surdur() hafif(a) degistir() acik
const Ses = (() => {
  const SR = 24000, TAU = Math.PI * 2;
  let c = null, ana, efkG, muzG, parcaG, solG, yankiG, acik = true, dur = false, gizli = false, hafifMi = false, muzD = 1, efkD = 1;
  try { acik = localStorage.getItem('ralli-ses') !== '0'; } catch (e) { /* gizli sekme */ }

  // ---------- Tampon üretimi ----------
  let tohum = 7;
  const rs = () => { tohum = (tohum * 1664525 + 1013904223) >>> 0; return tohum / 4294967296; };
  const tohumla = ad => { tohum = 2166136261; for (let i = 0; i < ad.length; i++) tohum = Math.imul(tohum ^ ad.charCodeAt(i), 16777619) >>> 0; };
  const dizi = sn => new Float32Array(Math.round(sn * SR));
  const gurultuDizi = sn => { const d = dizi(sn); for (let i = 0; i < d.length; i++) d[i] = rs() * 2 - 1; return d; };
  // İkinci dereceden süzgeç. dongu: veri çember sayılır (ilk tur yalnız durumu ısıtır), böylece dikiş oluşmaz.
  function suz(d, tip, f, q = .7, dongu = false) {
    const w = TAU * Math.min(f, SR * .48) / SR, k = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
    let b0, b1, b2; if (tip === 'alcak') { b1 = 1 - k; b0 = b2 = b1 / 2; } else if (tip === 'yuksek') { b1 = -1 - k; b0 = b2 = (1 + k) / 2; } else { b0 = a; b1 = 0; b2 = -a; }
    b0 /= a0; b1 /= a0; b2 /= a0; const a1 = -2 * k / a0, a2 = (1 - a) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let tur = dongu ? 0 : 1; tur < 2; tur++) for (let i = 0; i < d.length; i++) {
      const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; if (tur) d[i] = y;
    }
    return d;
  }
  const kat = (h, k, g) => { const n = Math.min(h.length, k.length); for (let i = 0; i < n; i++) h[i] += k[i] * g; return h; };
  const sekil = (d, f) => { for (let i = 0; i < d.length; i++) d[i] *= f(i / SR, i / d.length); return d; };
  function tepele(d, v = .9) { let m = 1e-9; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); m = v / m; for (let i = 0; i < d.length; i++) d[i] *= m; return d; }
  function guclu(d, rms, tepe = .95) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; s = rms / Math.sqrt(s / d.length + 1e-12); for (let i = 0; i < d.length; i++) { const x = d[i] * s; d[i] = tepe * Math.tanh(x / tepe); } return d; }
  // Çalgıları kulağın duyduğu güce göre eşitler (ilk .35 sn, 500 Hz üstü ağırlıklı)
  function esitle(d) { const k = suz(d.slice(0, .35 * SR | 0), 'yuksek', 500, .5); let s = 0; for (let i = 0; i < k.length; i++) s += k[i] * k[i]; s = .1 / Math.sqrt(s / k.length + 1e-9); for (let i = 0; i < d.length; i++) d[i] = .8 * Math.tanh(d[i] * s / .8); return d; }
  const uclar = (d, bas = .002, son = .02) => { const a = bas * SR | 0, b = son * SR | 0, n = d.length; for (let i = 0; i < a; i++) d[i] *= i / a; for (let i = 0; i < b; i++) d[n - 1 - i] *= i / b; return d; };
  const nf = m => 440 * Math.pow(2, (m - 69) / 12);

  // Tel: Karplus-Strong, hafif akortsuz çift tel
  function tel(f, sn, parlak, t60, teller, gorgu = .13) {
    const cik = dizi(sn);
    for (const [akort, guc] of teller) {
      const p = SR / (f * Math.pow(2, akort / 1200)), s = parlak > .6 ? .22 : .32; let N = Math.floor(p - s - .1); const kes = p - s - N, a = (1 - kes) / (1 + kes);
      const h = new Float32Array(N); let o = 0; for (let i = 0; i < N; i++) { o += (rs() * 2 - 1 - o) * parlak; h[i] = o; }
      const m = Math.max(1, N * gorgu | 0), kaynak = h.slice(); let ort = 0; for (let i = 0; i < N; i++) { h[i] = kaynak[i] - kaynak[(i - m + N) % N] * .9; ort += h[i]; } ort /= N; for (let i = 0; i < N; i++) h[i] -= ort;
      const g = Math.pow(10, -3 / (f * t60)); let j = 0, xo = 0, ax = 0, ay = 0;
      for (let i = 0; i < cik.length; i++) { const x = h[j]; cik[i] += x * guc; const l = g * ((1 - s) * x + s * xo); xo = x; const y = a * l + ax - a * ay; ax = l; ay = y; h[j] = y; if (++j === N) j = 0; }
    }
    return cik;
  }
  const govdeli = (d, f1, f2) => { const g1 = suz(d.slice(), 'bant', f1, 1.2), g2 = suz(d.slice(), 'bant', f2, 1.5); kat(d, g1, .8); return kat(d, g2, .5); };
  // Sürekli çalgı: yumuşak ve parlak iki dalga tablosu, atak boyunca karışır
  function tablo(f, genlik) { const T = new Float32Array(1025), kmax = Math.min(40, Math.floor(9500 / f)); for (let k = 1; k <= kmax; k++) { const a = genlik(k, k * f), fz = k * k * .7; if (a > .001) for (let i = 0; i <= 1024; i++) T[i] += a * Math.sin(TAU * k * i / 1024 + fz); } return tepele(T, 1); }
  function surekli(f, sn, yumusak, parlak, o) {
    const A = tablo(f, yumusak), B = tablo(f, parlak), d = dizi(sn), nef = suz(gurultuDizi(sn), 'bant', Math.min(5000, f * 4), .8); let faz = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR, vb = Math.min(1, Math.max(0, (t - .16) / .3)), vib = Math.sin(TAU * o.hz * t); faz += f * (1 + o.vib * vb * vib - .018 * Math.exp(-t * 45)) / SR; faz -= Math.floor(faz);
      const u = faz * 1024, j = u | 0, r = u - j, kr = (1 - Math.exp(-t * o.ac)) * (.88 + .12 * vb * vib), atak = 1 - Math.exp(-t / o.atak);
      d[i] = atak * ((A[j] + (A[j + 1] - A[j]) * r) * (1 - kr) + (B[j] + (B[j + 1] - B[j]) * r) * kr + nef[i] * (o.nefes + o.vurus * Math.exp(-t * 30)));
    }
    return uclar(d, .001, .05);
  }
  const tumsek = (f, m, g) => Math.exp(-Math.pow((f - m) / g, 2));

  const CALGI = {
    // [taban notalar, işleyici, karışım kazancı, sürekli mi]
    baglama: [[50, 59, 68, 77], m => govdeli(tel(nf(m), 1.5, .72, 1.5, [[-3, .6], [4, .55]]), 340, 1500), 1, 0],
    kanun: [[55, 64, 73, 82], m => govdeli(tel(nf(m), 1.5, .92, 1.7, [[-4, .4], [0, .4], [5, .4]], .09), 520, 2600), 1, 0],
    tezene: [[43, 51], m => govdeli(tel(nf(m), .8, .6, .7, [[-4, .6], [3, .5]]), 300, 1300), .5, 0],
    kemence: [[62, 70, 78], m => surekli(nf(m), 1.3, (k, f) => 1 / k * (.4 + tumsek(f, 700, 350)), (k, f) => Math.pow(k, -.85) * (.35 + tumsek(f, 1100, 500) + .8 * tumsek(f, 2700, 800)), { hz: 6.1, vib: .006, ac: 18, atak: .012, nefes: .05, vurus: .35 }), .8, 1],
    zurna: [[62, 70, 78], m => surekli(nf(m), 1.3, (k, f) => Math.pow(k, -.8) * (.5 + tumsek(f, 1000, 500)), (k, f) => Math.pow(k, -.6) * (.25 + tumsek(f, 1250, 500) + .55 * tumsek(f, 2700, 700)) * (f > 5000 ? .3 : 1), { hz: 5.6, vib: .009, ac: 25, atak: .009, nefes: .03, vurus: .12 }), .8, 1],
    mey: [[57, 66, 75], m => surekli(nf(m), 1.6, k => (k % 2 ? 1 : .25) * Math.pow(k, -1.9), (k, f) => (k % 2 ? 1 : .45) * Math.pow(k, -1.25) * (f > 2600 ? .35 : 1), { hz: 5, vib: .008, ac: 6, atak: .035, nefes: .07, vurus: .08 }), .5, 1],
    bas: [[31, 40], m => { const f = nf(m), d = surekli(f, 1, k => Math.pow(k, -1.6), k => (k > 14 ? 0 : 1) * Math.pow(k, -.95), { hz: 1, vib: 0, ac: 200, atak: .003, nefes: 0, vurus: .15 }); const k = suz(d.slice(), 'alcak', 420, .8); return sekil(kat(k, d, .22), t => .35 + .65 * Math.exp(-t * 4)); }, .3, 1],
    dem: [[50], m => { // dem sesi: tonik + beşli, tam döngü
      const d = dizi(4); for (const [oran, g] of [[1, 1], [1.5, .6], [2, .5]]) for (const ak of [-.5, 0, .75]) { const n = Math.round(nf(m) * oran * 4 + ak * 2); for (let k = 1; k < 7; k++) for (let i = 0, fz = rs() * TAU, a = g / Math.pow(k, 1.5); i < d.length; i++) d[i] += a * Math.sin(TAU * n * k * i / d.length + fz); } return guclu(d, .28); }, .26, 2],
  };
  // Vurmalılar ve tek seferlik efektler
  const zar = (f0, f1, sn, hizli, y, gr) => { const d = dizi(sn), g = suz(gurultuDizi(sn), 'bant', gr[0], .8); let z = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; z += (f1 + (f0 - f1) * Math.exp(-t * hizli)) / SR; d[i] = Math.sin(TAU * z) * Math.exp(-t * y) + .35 * Math.sin(TAU * z * 1.59 + 1) * Math.exp(-t * y * 1.8) + g[i] * gr[1] * Math.exp(-t * gr[2]); } return uclar(tepele(d), .0005, .03); };
  const hisirti = (sn, tip, f, q, y, gec = 0) => uclar(tepele(sekil(suz(gurultuDizi(sn), tip, f, q), t => (gec ? Math.min(1, t / gec) : 1) * Math.exp(-Math.max(0, t - gec) * y))), .0005, .02);
  const metal = (sn, fler, y) => { const d = dizi(sn); fler.forEach((f, k) => { const fz = rs() * 6; for (let i = 0; i < d.length; i++) d[i] += Math.sin(TAU * f * i / SR + fz) * Math.exp(-i / SR * y * (1 + k * .35)) / (1 + k * .3); }); return d; };
  const VURUS = {
    davul: () => zar(130, 62, .55, 28, 9, [1700, .55, 70]), cubuk: () => zar(420, 330, .12, 60, 45, [3600, 1.6, 50]),
    dum: () => zar(170, 88, .4, 35, 11, [900, .5, 60]), tek: () => zar(620, 540, .16, 60, 34, [4200, 1.1, 42]), ka: () => zar(760, 700, .1, 60, 55, [3300, .9, 60]),
    kik: () => zar(210, 50, .32, 42, 12, [2500, .4, 160]), alk: () => { const d = hisirti(.26, 'bant', 1500, .9, 20); for (let i = 0; i < .03 * SR; i++) d[i] *= .35 + .65 * Math.pow(1 - (i / SR % .01) / .01, 2); return d; },
    zil: () => hisirti(.07, 'yuksek', 7500, .8, 60), cat: () => { const d = hisirti(1.3, 'yuksek', 4200, .7, 3.6); return tepele(kat(d, metal(1.3, [3170, 4430, 5210, 6890], 4), .06)); },
    // efekt
    gum: () => zar(150, 42, .5, 22, 9, [320, 1.5, 16]),
    ezik: () => { const d = hisirti(.45, 'bant', 1100, .6, 11); kat(d, metal(.45, [311, 523, 870, 1430, 2210], 12), .16); return uclar(tepele(d), .0005); },
    cam: () => { const d = dizi(.8); for (let k = 0; k < 26; k++) { const b = (rs() * rs() * .5 * SR) | 0, f = 2400 + rs() * 5000, a = .3 + rs(); for (let i = 0; i < .12 * SR; i++) if (b + i < d.length) d[b + i] += a * Math.sin(TAU * f * i / SR) * Math.exp(-i / SR * 55); } return uclar(tepele(d)); },
    pat: () => zar(260, 90, .16, 50, 32, [900, 2.2, 38]),
    vites: () => uclar(tepele(kat(hisirti(.14, 'bant', 700, 1, 40), metal(.14, [190, 460], 45), .6))),
    ufle: () => hisirti(.4, 'bant', 2600, 1.3, 9, .03),
    nitroBas: () => { const d = hisirti(.9, 'bant', 1500, .5, 5, .05); return uclar(tepele(kat(d, zar(110, 45, .9, 14, 6, [300, .6, 12]), .8))); },
    gecis: () => hisirti(.7, 'bant', 700, .7, 7, .22),
    sicra: () => { const d = hisirti(.8, 'bant', 1300, .5, 6, .04); return uclar(tepele(kat(d, hisirti(.8, 'yuksek', 4500, .7, 9, .1), .5))); },
    tik: () => zar(1150, 900, .06, 90, 75, [3000, .4, 160]),
    para: () => { const d = dizi(.5); [[1568, 0], [2349, .07]].forEach(([f, b]) => { const m = metal(.4, [f, f * 2.01, f * 3.02], 11); const n = b * SR | 0; for (let i = 0; i < m.length && i + n < d.length; i++) d[i + n] += m[i]; }); return uclar(tepele(d)); },
    kilit: () => { const d = dizi(.3); [0, .09].forEach((b, k) => { const m = zar(k ? 900 : 640, k ? 820 : 560, .12, 60, 42, [2600, 1, 70]), n = b * SR | 0; for (let i = 0; i < m.length; i++) d[i + n] += m[i]; }); return tepele(d); },
    ret: () => zar(170, 120, .2, 20, 20, [500, .5, 40]),
    cosku: () => { const n = kalabalik(2.6); return uclar(guclu(sekil(n, (t, u) => Math.min(1, t / .25) * Math.pow(1 - u, 1.2)), .16), .01, .2); },
  };
  // Kalabalık: ünlü bölgelerinde dalgalanan gürültü + seyrek alkış
  function kalabalik(sn) {
    const g = gurultuDizi(sn), d = dizi(sn), N = d.length;
    [[480, 1], [820, .9], [1250, .6], [2500, .25]].forEach(([f, a]) => { const b = suz(g.slice(), 'bant', f, 2.2, true), m1 = 2 + (rs() * 4 | 0), m2 = 7 + (rs() * 8 | 0), z = rs() * 6; for (let i = 0; i < N; i++) d[i] += b[i] * a * (1 + .4 * Math.sin(TAU * m1 * i / N + z) + .3 * Math.sin(TAU * m2 * i / N)); });
    const al = dizi(sn); for (let k = 0; k < sn * 45; k++) { const b = rs() * N | 0, a = .3 + rs() * .7; for (let i = 0; i < 260; i++) al[(b + i) % N] += a * (rs() * 2 - 1) * Math.exp(-i / 60); }
    return kat(d, suz(al, 'bant', 1700, .8, true), .35);
  }
  const TIPLER = { // ates: devir çevrimindeki ateşleme anları ve güçleri; ses: egzoz çınlamaları [Hz, sönüm, güç]
    kucuk: { fmin: 46, fmax: 190, ates: [[0, 1], [.25, .88], [.5, .96], [.75, .84]], ses: [[170, 60, 1], [430, 95, .55], [980, 170, .3]], hirs: .25, titre: .012, pat: 0, g: 1 },
    klasik: { fmin: 38, fmax: 155, ates: [[0, 1], [.255, .7], [.5, .92], [.745, .62]], ses: [[118, 45, 1], [270, 80, .7], [690, 150, .35]], hirs: .4, titre: .03, pat: .6, g: 1 },
    v8: { fmin: 44, fmax: 175, ates: [[0, 1], [.11, .62], [.25, .9], [.375, .7], [.5, 1], [.64, .55], [.75, .85], [.875, .75]], ses: [[78, 32, 1], [165, 50, .9], [360, 85, .5], [900, 170, .22]], hirs: .35, titre: .02, pat: .8, g: 1.02 },
    dizel: { fmin: 30, fmax: 108, ates: [[0, 1], [.25, .93], [.5, .97], [.75, .9]], ses: [[95, 40, 1], [240, 80, .6], [1500, 260, .3], [2400, 380, .2]], hirs: .7, titre: .02, pat: 0, g: .95 },
    yaris: { fmin: 66, fmax: 290, ates: [[0, 1], [.166, .9], [.334, .97], [.5, .92], [.666, .98], [.834, .88]], ses: [[230, 70, 1], [620, 120, .7], [1400, 230, .4]], hirs: .3, titre: .008, pat: 1, g: .88 },
    elektrik: { fmin: 80, fmax: 640, pat: 0, g: .6 },
  };
  function motorDongu(tip, ust) {
    const M = TIPLER[tip], f = ust ? M.fmin * Math.pow(M.fmax / M.fmin, .72) : M.fmin * Math.pow(M.fmax / M.fmin, .22);
    if (!M.ates) { // elektrik: dişli ıslığı ve evirici tınısı
      const d = dizi(1.5), N = d.length; for (const [o, a] of [[1, 1], [2, .5], [3.02, .28], [6.05, ust ? .16 : .1], [8.1, .07]]) { const n = Math.round(f * o * 1.5), z = rs() * 6; for (let i = 0; i < N; i++) d[i] += a * Math.sin(TAU * n * i / N + z + .25 * Math.sin(TAU * 7 * i / N)); }
      kat(d, suz(gurultuDizi(1.5), 'bant', 900, .6, true), .35); return [guclu(d, .24), f];
    }
    const ns = M.ates.length, tur = Math.round(1.5 * f / ns), N = Math.round(tur * ns / f * SR), d = new Float32Array(N), L = Math.min(N, .09 * SR | 0), tane = new Float32Array(L);
    for (let i = 0; i < L; i++) { const t = i / SR; tane[i] = 1.1 * Math.exp(-t * 420) * Math.sin(TAU * 60 * t + .4); for (const [h, s, a] of M.ses) tane[i] += a * Math.sin(TAU * h * (ust ? 1.12 : 1) * t) * Math.exp(-t * s); }
    for (let k = 0; k < tur; k++) for (const [an, gc] of M.ates) {
      const b = (k + an + (rs() - .5) * M.titre) * N / tur, a = gc * (1 + (rs() - .5) * M.titre * 9); let j = ((Math.round(b) % N) + N) % N; const G = 900 / (ust ? 1.6 : 1) | 0;
      for (let i = 0; i < L; i++) { let x = tane[i]; if (i < G) x += (rs() * 2 - 1) * M.hirs * (1 - i / G) * (1 - i / G); d[j] += x * a; if (++j === N) j = 0; }
    }
    suz(d, 'yuksek', 45, .7, true); return [guclu(d, .24), tur * ns / (N / SR)];
  }
  const DONGU = {
    lastik: () => { const N = 2 * SR, g = gurultuDizi(2), d = new Float32Array(N); kat(d, suz(g.slice(), 'bant', 940, 9, true), 1); kat(d, suz(g.slice(), 'bant', 1370, 11, true), .8); kat(d, suz(g, 'bant', 2600, 1.2, true), .14); return sekil(d, (t, u) => 1 + .25 * Math.sin(TAU * 5 * u) + .15 * Math.sin(TAU * 17 * u)); },
    toprak: () => { const g = gurultuDizi(2), d = suz(g.slice(), 'bant', 260, .7, true), tas = new Float32Array(g.length), N = g.length; for (let k = 0; k < 170; k++) { const b = rs() * N | 0, a = rs() * rs() * 5, m = 40 + rs() * 90; for (let i = 0; i < 300; i++) tas[(b + i) % N] += a * (rs() * 2 - 1) * Math.exp(-i / m); } return kat(d, suz(tas, 'bant', 1900, .6, true), .35); },
    kar: () => { const g = gurultuDizi(2); return kat(suz(g.slice(), 'bant', 420, .6, true), suz(g, 'bant', 3400, 1, true), .12); },
    yagmur: () => { const g = gurultuDizi(3), d = suz(suz(g, 'yuksek', 1100, .6, true), 'alcak', 6500, .6, true), N = d.length; for (let k = 0; k < 420; k++) { const b = rs() * N | 0, f = 1800 + rs() * 3200, a = rs() * rs() * 1.3; for (let i = 0; i < 260; i++) d[(b + i) % N] += a * Math.sin(TAU * f * i / SR) * Math.exp(-i / 50); } return d; },
    ruzgar: () => { const g = gurultuDizi(4), d = suz(g.slice(), 'bant', 380, .5, true); kat(d, suz(g, 'bant', 900, 2.5, true), .5); return sekil(d, (t, u) => 1 + .28 * Math.sin(TAU * 3 * u) + .18 * Math.sin(TAU * 7 * u + 1)); },
    nitro: () => { const g = gurultuDizi(1.5), d = suz(g.slice(), 'bant', 620, .6, true); kat(d, suz(g, 'bant', 2300, 1, true), .5); return sekil(d, (t, u) => 1 + .22 * Math.sin(TAU * 33 * u) + .12 * Math.sin(TAU * 51 * u)); },
    seyirci: () => kalabalik(3),
  };

  // Üretim kuyruğu: her tampon ayrı görevde işlenir, ana iş parçacığı uzun süre tıkanmaz
  const depo = Object.create(null), sirada = Object.create(null); let kuyruk = [], isliyor = false;
  function tampon(d) { const b = c.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; }
  function isle(ad) {
    if (depo[ad]) return; tohumla(ad); const [t, a, x] = ad.split(':');
    if (t === 'c') { const d = CALGI[a][1](+x); depo[ad] = tampon(CALGI[a][3] === 2 ? d : a === 'bas' ? tepele(d) : esitle(d)); } else if (t === 'v') depo[ad] = tampon(VURUS[a]());
    else if (t === 'd') depo[ad] = tampon(guclu(DONGU[a](), .2)); else { const [d, f] = motorDongu(a, x === '1'); depo[ad] = tampon(d); depo[ad].hz = f; }
  }
  function iste(ad) { if (!depo[ad] && !sirada[ad]) { sirada[ad] = 1; kuyruk.push(ad); if (!isliyor) { isliyor = true; setTimeout(isci, 0); } } }
  function isci() { const ad = kuyruk.shift(); if (ad) { isle(ad); setTimeout(isci, 4); } else isliyor = false; }
  const TEMEL = ['v:tik', 'v:davul', 'v:cubuk', 'v:cat', 'c:kanun:73', 'c:kanun:82', 'v:gum', 'v:ezik', 'v:vites', 'v:pat', 'v:nitroBas', 'd:nitro', 'd:lastik', 'd:ruzgar', 'v:para', 'v:kilit', 'v:ret', 'v:cosku', 'v:cam', 'v:ufle', 'v:gecis', 'v:sicra', 'd:toprak'];

  // ---------- Çalma ----------
  // Ses yuvaları: bitiş anları tutulur; boş yuva yoksa nota atlanır, düğüm sayısı böylece sınırlı kalır
  const yuva = new Float64Array(30); let enCok = 0;
  function yer(t, bitis, onemli) { const n = hafifMi ? 14 : 30, son = onemli ? n : n - 3; for (let i = 0; i < son; i++) if (yuva[i] <= t) { yuva[i] = bitis; if (i >= enCok) enCok = i + 1; return true; } return false; }
  function cal(ad, t, v, hiz, hedef, onemli, yan) {
    const b = depo[ad]; if (!b || v < .002) return; const s = b.duration / hiz; if (!yer(t, t + s, onemli)) return;
    const o = c.createBufferSource(), g = c.createGain(); o.buffer = b; o.playbackRate.value = hiz; g.gain.value = v; o.connect(g);
    if (yan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = yan; g.connect(p); p.connect(hedef); } else g.connect(hedef); o.start(t);
  }
  const efk = (ad, v, hiz = 1, gec = 0, yan = 0) => { if (c && !susuk()) cal('v:' + ad, c.currentTime + gec, v, hiz, efkG, true, yan); };
  // Nota: süs (çarpma) ve kaydırma playbackRate ile yapılır, ek düğüm gerekmez
  function nota(calgi, midi, t, sn, v, hedef, sus = 0, onceki = 0) {
    const K = CALGI[calgi]; let tb = K[0][0]; for (const x of K[0]) if (Math.abs(x - midi) < Math.abs(tb - midi)) tb = x;
    const b = depo['c:' + calgi + ':' + tb]; if (!b) return; const hiz = Math.pow(2, (midi - tb) / 12); let boy = b.duration / hiz; const tut = K[3] === 1, sonum = tut ? .05 : .09;
    if (K[3] === 2) boy = sn + 1.2; else if (tut) boy = Math.min(boy, sn + sonum * 4); else boy = Math.min(boy, Math.max(sn * 1.7, .3) + sonum * 4);
    if (!yer(t, t + boy, false)) return;
    const o = c.createBufferSource(), g = c.createGain(), p = g.gain, w = v * K[2]; o.buffer = b; o.playbackRate.value = hiz;
    if (sus) { o.playbackRate.setValueAtTime(hiz * Math.pow(2, sus / 12), t); o.playbackRate.setValueAtTime(hiz, t + .05); } else if (onceki) { o.playbackRate.setValueAtTime(hiz * Math.pow(2, Math.max(-2, Math.min(2, onceki)) / 12), t); o.playbackRate.setTargetAtTime(hiz, t, .014); }
    if (K[3] === 2) { o.loop = true; p.setValueAtTime(0, t); p.linearRampToValueAtTime(w, t + .7); p.setTargetAtTime(0, t + sn - .1, .25); } else { p.setValueAtTime(w, t); p.setTargetAtTime(0, t + Math.max(.03, boy - sonum * 4), sonum * .8); }
    o.connect(g); g.connect(hedef); o.start(t); o.stop(t + boy);
  }
  const efkNota = (calgi, m, gec, sn, v) => { if (c && !susuk()) nota(calgi, m, c.currentTime + gec, sn, v * .6, efkG); };
  const osil = (f, gec, sn, v, tip = 'triangle', son = f) => { if (!c || susuk()) return; const t = c.currentTime + gec; if (!yer(t, t + sn, true)) return; const o = c.createOscillator(), g = c.createGain(); o.type = tip; o.frequency.setValueAtTime(f, t); if (son !== f) o.frequency.exponentialRampToValueAtTime(son, t + sn); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.setTargetAtTime(0, t + sn * .35, sn * .13); o.connect(g); g.connect(efkG); o.start(t); o.stop(t + sn); };

  // Sürekli kanal: susunca kaynağı durdurur, gerekince yeniden başlatır
  class Kanal {
    constructor(ad, yanli) { this.ad = ad; this.yanli = yanli; this.o = this.g = this.p = null; this.v = 0; this.hiz = 1; this.sus = 0; }
    ayar(v, hiz = 1, tc = .06, yan = 0) {
      const t = c.currentTime; if (v < .003) v = 0;
      if (!this.o) { if (!v || !depo[this.ad]) return; const o = this.o = c.createBufferSource(); o.buffer = depo[this.ad]; o.loop = true; this.g = c.createGain(); this.g.gain.value = 0; o.connect(this.g); if (this.yanli && c.createStereoPanner) { this.p = c.createStereoPanner(); this.g.connect(this.p); this.p.connect(this.hedef || efkG); } else this.g.connect(this.hedef || efkG); o.playbackRate.value = this.hiz = hiz; o.start(t, (t * .37) % o.buffer.duration); this.v = 0; }
      if (v) this.sus = 0; else if (!this.sus) this.sus = t; else if (t - this.sus > 1) { this.kapat(); return; }
      if (Math.abs(v - this.v) > .004 + this.v * .015 || (!v && this.v)) { this.g.gain.setTargetAtTime(v, t, tc); this.v = v; }
      if (Math.abs(hiz - this.hiz) > this.hiz * .0015) { this.o.playbackRate.setTargetAtTime(hiz, t, .03); this.hiz = hiz; }
      if (this.p && v) this.p.pan.setTargetAtTime(yan, t, .06);
    }
    kapat() { if (!this.o) return; this.o.stop(); this.o.disconnect(); this.g.disconnect(); if (this.p) this.p.disconnect(); this.o = this.g = this.p = null; this.v = this.sus = 0; }
  }
  const K = { nitro: new Kanal('d:nitro'), lastik: new Kanal('d:lastik'), ruzgar: new Kanal('d:ruzgar'), yagmur: new Kanal('d:yagmur'), toprak: new Kanal('d:toprak'), kar: new Kanal('d:kar'), rakip: new Kanal('m:kucuk:1', true), alt: new Kanal('m:kucuk:0'), ust: new Kanal('m:kucuk:1') };
  const KL = Object.keys(K).map(a => K[a]);

  // ---------- Motor ----------
  let tip = 'kucuk', motF, motG, devir = .1, vitesNo = 0, degisim = 0, sonMotor = -9, sonAyar = -9, eskiGaz = false, eskiNos = false, patSon = -9, durgun = 0, havaT = 'acik', zeminT = 'asfalt', kesim = 0, calisti = false;
  const ESIK = [0, 13, 25, 37, 50, 200];
  function aracAyar(o) { const y = o && TIPLER[o.tip] ? o.tip : 'kucuk'; tip = y; if (!c) return; iste('m:' + y + ':0'); iste('m:' + y + ':1'); const r = y === 'kucuk' ? 'klasik' : 'kucuk'; iste('m:' + r + ':1'); K.alt.kapat(); K.ust.kapat(); K.rakip.kapat(); K.alt.ad = 'm:' + y + ':0'; K.ust.ad = 'm:' + y + ':1'; K.rakip.ad = 'm:' + r + ':1'; }
  function sustur() { for (const k of KL) k.ayar(0, k.hiz, .05); calisti = false; eskiNos = false; }
  function motor(sp, gaz, kay, nos, calis) {
    if (!c) return; const t = c.currentTime; sonMotor = t; if (t - sonAyar < (hafifMi ? .045 : .022)) return; const dt = Math.min(.1, Math.max(.001, t - sonAyar)); sonAyar = t;
    if (!calis || susuk()) { sustur(); return; }
    const M = TIPLER[tip], v = Math.min(100, Math.abs(+sp || 0)), elektrik = tip === 'elektrik'; gaz = !!gaz; nos = !!nos; kay = +kay || 0;
    if (!calisti) { calisti = true; eskiGaz = gaz; vitesNo = 0; while (vitesNo < 4 && v > ESIK[vitesNo + 1]) vitesNo++; durgun = 0; }
    // vites: iniş eşiği biraz aşağıda, sınırda gidip gelmez
    let yeni = vitesNo; if (yeni < 4 && v > ESIK[yeni + 1]) yeni++; else if (yeni > 0 && v < ESIK[yeni] - 2.5) yeni--;
    if (yeni !== vitesNo && !elektrik) { if (yeni > vitesNo) { degisim = .13; efk('vites', .13, .9 + rs() * .2); if (tip === 'yaris' || tip === 'dizel') efk('ufle', .07, tip === 'dizel' ? .8 : 1.2); if (M.pat === 1 && gaz) efk('pat', .16, 1.1, .05); } durgun = 0; } vitesNo = yeni;
    degisim = Math.max(0, degisim - dt); const kesik = degisim > 0 && !elektrik;
    const alt = ESIK[vitesNo], r = Math.min(1.08, (v - alt) / ((vitesNo === 4 ? 68 : ESIK[vitesNo + 1]) - alt));
    let hd = elektrik ? .05 + v / 70 * .9 : vitesNo ? .4 + r * .5 : .06 + r * .84; if (v < 3 && gaz && !elektrik) hd = .55 + .05 * Math.sin(t * 9); if (nos) hd += .05; if (!gaz) hd -= .04;
    const od = devir; devir += (Math.max(0, hd) - devir) * (1 - Math.exp(-dt / (kesik ? .05 : hd > devir ? .07 : .11)));
    // uzun süre aynı devirde kalınca ses geri çekilir
    durgun = Math.abs(devir - od) / dt < .05 && v > 20 ? Math.min(6, durgun + dt) : Math.max(0, durgun - dt * 3);
    const f = M.fmin * Math.pow(M.fmax / M.fmin, devir) * (1 + .006 * Math.sin(t * 5.3) + .004 * Math.sin(t * 13.7)), x = Math.min(1, Math.max(0, (devir - .28) / .38)), ga = Math.cos(x * Math.PI / 2), gu = Math.sin(x * Math.PI / 2);
    const bA = depo[K.alt.ad], bU = depo[K.ust.ad]; if (bA && bU) { K.alt.ayar(ga, f / bA.hz, .04); K.ust.ayar(gu, f / bU.hz, .04); }
    const yuk = gaz && !kesik, ses = (yuk ? .30 : .17) * (1 - .09 * Math.min(4, durgun)) * M.g * (kesik ? .7 : 1), ky = (yuk ? 1100 + devir * 2100 : 480 + devir * 520) * (elektrik ? 1.3 : 1); motG.gain.setTargetAtTime(ses, t, .035); if (Math.abs(ky - kesim) > 25) { motF.frequency.setTargetAtTime(ky, t, .05); kesim = ky; }
    if (eskiGaz && !gaz && M.pat && devir > .5 && t - patSon > 1.4) { patSon = t; const n = 2 + (rs() * 3 * M.pat | 0); for (let i = 0, g = .06; i < n; i++, g += .05 + rs() * .1) efk('pat', M.pat * (.14 + rs() * .16), .8 + rs() * .5, g); } eskiGaz = gaz;
    if (nos && !eskiNos) efk('nitroBas', .5); eskiNos = nos;
    const islak = havaT === 'yagmur', yol = zeminT === 'asfalt', h = v / 60;
    K.nitro.ayar(nos ? .4 : 0, .95 + h * .15, nos ? .05 : .16);
    K.lastik.ayar(yol && v > 3 ? Math.min(.36, Math.abs(kay) * .8) * (islak ? .45 : 1) : 0, .88 + Math.min(.3, Math.abs(kay) * .3) + h * .06, .05);
    const zg = yol ? 0 : Math.min(.4, v * .018); K.toprak.ayar(zeminT === 'kar' ? 0 : zg, (zeminT === 'cakil' ? 1.15 : .85) + h * .35, .07); K.kar.ayar(zeminT === 'kar' ? zg * .8 : 0, .85 + h * .4, .07);
    K.ruzgar.ayar(Math.min(.3, h * h * .15 + (havaT === 'ruzgar' ? .16 : havaT === 'kar' ? .09 : 0)), .8 + h * .5, .15);
    K.yagmur.ayar(islak ? .24 + h * .1 : 0, 1 + h * .08, .3);
    if (t - rakipT > .3) K.rakip.ayar(0, K.rakip.hiz, .1);
  }
  let rakipT = -9, rakipU = 0, yakl = 0, gectiT = -9;
  function rakip(u, yan, fark) {
    if (!c) return; const t = c.currentTime, dt = t - rakipT; if (dt < (hafifMi ? .045 : .022)) return; u = Math.abs(+u); yan = Math.max(-1, Math.min(1, +yan || 0)); fark = +fark || 0;
    if (!(u < 60) || susuk() || !calisti) { K.rakip.ayar(0, K.rakip.hiz, .1); rakipT = u < 60 ? t : -9; rakipU = u || 0; yakl = 0; return; }
    const o = yakl; if (dt < .3) yakl += (Math.max(-40, Math.min(40, (rakipU - u) / dt)) - yakl) * Math.min(1, dt * 9); else yakl = 0; rakipT = t; rakipU = u;
    if (o > 3 && yakl < o && u < 9 && Math.abs(fark) > 5 && t - gectiT > 1.2) { gectiT = t; efk('gecis', Math.min(.4, .12 + Math.abs(fark) * .012), 1 + Math.min(.4, Math.abs(fark) * .012), 0, yan * .8); }
    const yk = 1 - u / 60; K.rakip.ayar(.21 * yk * yk * (8 / (8 + u) + .25), Math.max(.5, .95 + .1 * Math.sin(t * .8) + fark * .004) * (1 + yakl * .006), .08, yan * Math.min(1, .35 + 6 / (6 + u)));
  }

  // ---------- Müzik ----------
  const DIZI = { hicaz: [0, 1.1, 3.9, 5, 7, 8, 10], huseyni: [0, 1.7, 3, 5, 7, 8.8, 10], ussak: [0, 1.5, 3, 5, 7, 8, 10], kurdi: [0, 1, 3, 5, 7, 8, 10], nihavent: [0, 2, 3, 5, 7, 8, 11], rast: [0, 2, 3.75, 5, 7, 9, 10.7], nikriz: [0, 2, 3.1, 6, 7, 9, 10] };
  // Ezgi yazımı: derece[:adım], r = es, ölçüler | ile ayrılır; 7 = üst oktav tonik. Biçim: bölüm harfi + enerji (0..3), '-' yalnız ritim.
  // Vuruş yazımı: her adım için 0-9 güç, '.' boş. bs: 0 kök, 5 beşli, 8 oktav.
  const PARCA = {
    marmara: { dizi: 'nihavent', ton: 62, n: 10, s: .142, vurgu: [0, 3, 5, 7], sol: 'kanun', iki: 'mey', kok: [0, 0, 5, 0], kokB: [0, 5, 5, 7], bicim: '-1 A1 a1 A2 B2 b2 -2 C1 A2 a2 B3 b3 a3 D3',
      dm: 'dum', dum: '9....7....', tek: '...7...8.6', ka: '.4..3.4.3.', kik: '9....8....', alk: '...7...8..', zil: '7557575755', bs: '0..5.0.0.8', esl: '7..5.5.6..',
      A: '4:3 3 2 3:2 4:3|5:3 4 3 2:2 1:3|2:3 1 0 1:2 2:3|1 0 -1 0:2 -1:2 0:3', a: '4 5 4 3 2 3 4 5:3|5 6 5 4 3 2 3 1:3|2 3 2 1 0 1 2 3 2 1|0:3 -1 1 0:2 0:3',
      B: '7:3 8 7 6:2 7:3|6:3 7 6 5:2 4:3|5:3 6 5 4:2 3:3|4 3 2 3:2 2:2 4:3', b: '9:3 8 7 8:2 7:3|7 6 5 6 5 4 5 4:3|3 4 5 4 3 2 1 2:3|1 2 1 0 -1 0:2 0:3', C: '0:3 r:2 2:2 4:3|5:7 4:3|3:3 r:2 2:2 1:3|0:7 r:3', D: '0 2 4 7 4 5 4 7:3|0 2 5 7 5 6 5 7:3|4 5 4 3 2 1 2 3 2 1|0 1 2 1 -1 0:2 0:3' },
    ege: { dizi: 'rast', ton: 60, n: 9, s: .162, vurgu: [0, 2, 4, 6], sol: 'baglama', iki: 'zurna', kok: [0, 0, 5, 0], kokB: [0, 7, 5, 0], bicim: '-1 A1 a1 A2 a2 B2 b2 C1 -2 A2 a2 B3 b3 D3',
      dm: 'davul', dum: '9...7....', tek: '..6...7.5', ka: '.3.4.3.3.', kik: '9...7....', alk: '..6...8..', zil: '757575755', bs: '0.5.0.0.5', esl: '7.5.6.5.4',
      A: '4:2 4 5 4 3 2:3|3:2 3 4 3 2 1:3|2:2 3 4 5:2 4 3 2|1 2 1 0 -1:2 0:3', a: '4 5 6 5 4 3 2:3|3 4 5 4 3 2 1:3|2 1 2 3 4 3 2 1 0|-1 0 1 2 1:2 0:3',
      B: '7:2 7 8 7 6 4:3|6:2 6 7 6 5 4:3|5:2 6 7 6 5 4 3 4|5 4 3 2 3:2 4:3', b: '7 8 9 8 7 6 7:3|6 7 8 7 6 5 4:3|4 5 4 3 2 3 4 3 2|1 2 1 -1 0:2 0:3', C: '4:4 r:2 5 4 3|2:6 r:3|3:4 r:2 4 3 2|0:6 r:3', D: '0 r 0 r 2 r 4 3 2|0 r 0 r 2 r 3 2 1|4 r 4 r 5 r 6 5 4|5 4 3 2 1:2 0:3' },
    akdeniz: { dizi: 'nikriz', ton: 57, n: 5, s: .168, vurgu: [0, 2], sol: 'baglama', iki: 'kanun', kok: [0, 0, 7, 0, 0, 0, 10, 0], kokB: [0, 7, 7, 0, 0, 0, 10, 0], bicim: '-1 A1 a1 A2 a2 B2 b2 C1 A2 a2 B3 b3 a3',
      dm: 'dum', dum: '9..7.', tek: '..8.6', ka: '.4..3', kik: '9..6.', alk: '..8..', zil: '75755', bs: '0.0.5', esl: '6.7.5',
      A: '4:2 3 2 3|4:2 5 4 3|2 3 2 1 2|0:5|2:2 3 4 5|4:2 3 2 1|2 1 0 -1 1|0:5', a: '7:2 6 5 4|5:2 4 3 2|3 4 3 2 1|2:5|4 5 4 3 2|3 4 3 2 1|2 1 0 1 -1|0:5',
      B: '7:2 8 7 6|7:2 6 5 4|5 6 5 4 3|4:5|5:2 6 5 4|4:2 5 4 3|2 3 4 3 2|4:5', b: '9:2 8 7 8|7:2 6 5 6|5 4 5 6 5|4:5|4:2 3 2 3|2:2 1 0 1|2 1 0 -1 1|0:5', C: '0:2 4:3|5:2 4:3|3:2 2:3|0:5|0:2 4:3|7:2 5:3|4:2 3:3|4:5' },
    icanadolu: { dizi: 'huseyni', ton: 57, n: 16, s: .117, vurgu: [0, 4, 8, 12], sol: 'baglama', iki: 'kemence', kok: [0, 10, 5, 0], kokB: [0, 10, 5, 7], bicim: '-1 A1 a1 B2 b2 C1 -2 D2 A2 a2 B3 b3 D3',
      dm: 'dum', dum: '9..5..7...8.....', tek: '....8.......8..5', ka: '..3..3.3.3.3..3.', kik: '9...8...9...8...', alk: '....8.......8...', zil: '5373537353735373', bs: '0..00.5.0..00.8.', esl: '7..5..6.7..5..6.',
      A: '4:2 4 5 4:2 3:2 2:2 3 4 3:2 2:2|3:2 3 4 3:2 2:2 1:2 2 3 2:4|2:2 4:2 3 2 1 2 3:2 2:2 1 0 1 2|1:2 0:2 -1 0 1:2 0:4 r:4', a: '7:2 6 5 4:2 5:2 4 3 4 5 4:4|5:2 4 3 2:2 3:2 2 1 2 3 2:4|2 3 4 3 2:2 3:2 2 1 0 1 2:2 1:2|0:2 1 -1 0:4 0:4 r:4',
      B: '7:4 7 8 7 6 7:4 6:2 5:2|6:4 6 7 6 5 4:6 r:2|5:4 5 6 5 4 5:2 4:2 3:2 2:2|3 4 3 2 1:2 2:2 4:6 r:2', b: '9:2 8 7 8:2 7:2 7 6 5 6 7:4|6:2 5 4 5:2 4:2 4 3 2 3 4:4|4 5 4 3 3 4 3 2 2 3 2 1 1 2 1 0|1:2 0:2 -1:2 1:2 0:6 r:2',
      C: '4:8 5:4 4:4|3:12 r:4|2:8 3:4 1:4|0:12 r:4', D: '0 0 r 0 2 r 3 r 0 0 r 0 4 r 3 2|0 0 r 0 2 r 3 r 4 3 2 1 2:4|0 0 r 0 2 r 3 r 0 0 r 0 4 r 3 2|7 6 5 4 5 4 3 2 3 2 1 -1 0:4' },
    karadeniz: { dizi: 'ussak', ton: 64, n: 7, s: .118, vurgu: [0, 2, 4], sol: 'kemence', iki: 'kemence', kok: [0, 0, 10, 0], kokB: [0, 10, 5, 0], paralel: -5, bicim: '-1 A1 a1 A2 a2 B2 b2 C2 C2 A2 a2 D1 D1 B3 b3 a3 C3 b3',
      dm: 'davul', dum: '9...8..', tek: '..6...6', ka: '.3.3.4.', kik: '9...8..', alk: '..7...6', zil: '7575755', bs: '0.0.0.5', esl: '7.5.6..',
      A: '4 4 3 4 5 4 3|4 4 3 2 3 2 1|2 2 1 2 3 2 1|0 1 2 1 0:3', a: '4 5 4 3 4 3 2|3 4 3 2 3 2 1|2 3 2 1 2 1 0|1 0 -1 1 0:3', B: '7:2 6 7 6 5 4|6:2 5 6 5 4 3|5 5 4 5 6 5 4|3 4 3 2 4:3', b: '7 7 8 7 6 5 4|6 6 7 6 5 4 3|4 5 4 3 2 3 2|1 2 1 -1 0:3',
      C: '0:2 0:2 2 1 0|0:2 0:2 3 2 1|2:2 2:2 4 3 2|1:2 1:2 0:3', D: '4:4 5 4 3|4:7|3:4 4 3 2|0:7' },
    doguanadolu: { dizi: 'kurdi', ton: 59, n: 10, s: .155, vurgu: [0, 2, 5, 7], sol: 'mey', iki: 'zurna', kok: [0, 0, 10, 0], kokB: [0, 5, 10, 0], bicim: '-1 A1 a1 A2 a2 C1 B2 b2 -2 A2 a2 B3 b3 a3',
      dm: 'davul', dum: '9....8....', tek: '..7....7.6', ka: '.3.4..3.4.', kik: '9....9....', alk: '..7....8..', zil: '7575575755', bs: '0.5..0.5.8', esl: '7.6..7.6.4',
      A: '0:2 4:3 4:2 3 4 5|4:2 3:3 2:2 3:3|4:2 3 2 1 2:2 1 0 1|1:2 0:3 0:2 r:3', a: '4:2 5 4 3 4:2 3 2 3|2:2 3 2 1 2:2 1 0 1|2:2 1:3 0:2 -1:3|1:2 0:3 0:2 r:3',
      B: '7:2 7:3 6:2 7 8 7|6:2 5:3 4:2 5:3|6:2 5 4 5 4:2 3 2 3|4:2 4:3 4:2 r:3', b: '7:2 8 7 6 7:2 6 5 4|5:2 6 5 4 5:2 4 3 2|3:2 2:3 1:2 2 1 -1|1:2 0:3 0:2 r:3', C: '4:10|3:5 2:5|1:5 2 1 0:3|0:10' },
    guneydogu: { dizi: 'hicaz', ton: 62, n: 16, s: .124, vurgu: [0, 4, 8, 12], sol: 'zurna', iki: 'baglama', kok: [0, 0, 10, 0], kokB: [0, 5, 10, 0], bicim: '-1 A1 a1 -2 B2 b2 C1 D2 A2 a2 B3 b3 D3',
      dm: 'davul', dum: '9.....8.9.......', tek: '...7..5....78...', ka: '..3.3..3.3..3.33', kik: '9...8...9...8...', alk: '....8.......8...', zil: '..8...8...8...8.', bs: '0.0..0580.0..058', esl: '7..6..5.7..6..5.',
      A: '0:3 1 2:2 3:2 4:4 3 2 3:2|2:3 3 4:2 3:2 2 1 2:2 1:4|2:2 3:2 4 5 4 3 2:2 3:2 2:2 1:2|0:2 1 2 1:2 1 0 0:6 r:2', a: '4:2 5 4 3:2 4:2 5:2 4 3 4:4|3:2 4 3 2:2 3:2 4:2 3 2 3:4|2 3 4 3 2 1 2 3 2:2 1:2 2 1 0 1|0:2 -1:2 0 1 2 1 0:6 r:2',
      B: '7:4 7 8 7 6 7:2 6:2 5:4|6:4 6 7 6 5 4:8|5:2 6 5 4:2 5:2 4 3 2 3 4:4|5 4 3 2 3:2 2:2 4:6 r:2', b: '8:2 9 8 7:2 8:2 7 6 5 6 7:4|6:2 7 6 5:2 6:2 5 4 3 4 5:4|4 4 5 4 3 3 4 3 2 2 3 2 1 2 1 0|1:2 0:2 2 1 1:2 0:6 r:2',
      C: '4:6 5:2 4:8|3:6 4:2 2:8|2:6 3:2 1:8|0:12 r:4', D: '0 r 0 1 2:2 1 0 0 r 0 1 2:2 3 2|0 r 0 1 2:2 1 0 4 3 2 1 2 1 0:2|0 r 0 1 2:2 1 0 0 r 0 1 2:2 3 2|4 5 4 3 2 3 2 1 0:4 r:4' },
    menu: { dizi: 'huseyni', ton: 57, n: 8, s: .33, vurgu: [0, 4], sol: 'baglama', iki: 'mey', kok: [0, 10, 5, 0], kokB: [0, 5, 10, 0], sakin: true, bicim: '-0 A0 a0 B1 b1 -1 A1 B1 b1 a0',
      dm: 'dum', dum: '7.......', tek: '....3...', ka: '..2...22', kik: '........', alk: '........', zil: '........', bs: '0.....5.', esl: '50808050',
      A: '4:3 3 2:2 3:2|4:6 r:2|3:3 2 1:2 2:2|0:6 r:2', a: '2:2 3:2 4:3 5|4:4 3:2 2:2|3 2 1:2 2 1 -1:2|0:6 r:2', B: '7:4 6:2 5:2|4:6 r:2|5:3 4 3:2 2:2|4:6 r:2', b: '7:3 8 7:2 6:2|5:2 6:2 4:4|3:2 2 1 2:2 1:2|0:8' },
  };
  const YOK = 99;
  function derle(id) {
    const P = PARCA[id]; if (P.hazir) return P; P.id = id; const Z = {}, n = P.n;
    for (const h of 'AaBbCD') if (P[h]) { const o = P[h].split('|'), D = new Int8Array(o.length * n).fill(YOK), U = new Uint8Array(o.length * n); o.forEach((s, i) => { let k = 0; s.trim().split(/\s+/).forEach(x => { const [d, l] = x.split(':'), u = +(l || 1); if (d !== 'r') { D[i * n + k] = +d; U[i * n + k] = u; } k += u; }); if (k !== n) throw new Error('ses: ölçü uzunluğu ' + id + ' ' + h + (i + 1) + ' = ' + k); }); Z[h] = { D, U, olcu: o.length }; }
    const boy = Z.A.olcu; P.bolum = P.bicim.split(' ').map(x => ({ ad: x[0], g: +x[1], z: Z[x[0]] || null, olcu: Z[x[0]] ? Z[x[0]].olcu : boy }));
    for (const v of ['dum', 'tek', 'ka', 'kik', 'alk', 'zil', 'esl', 'bs']) { if (P[v].length !== n) throw new Error('ses: vuruş uzunluğu ' + id + ' ' + v); P['_' + v] = Int8Array.from(P[v], x => x === '.' ? (v === 'bs' ? -1 : 0) : +x); }
    P.vur = new Uint8Array(n); P.vurgu.forEach(i => P.vur[i] = 1); P.toplam = P.bolum.reduce((a, b) => a + b.olcu, 0); P.hazir = true; return P;
  }
  function gerekli(P) { const l = P.dm === 'davul' ? ['v:davul', 'v:cubuk'] : ['v:dum', 'v:tek']; l.push('v:ka'); if (!P.sakin) l.push('v:kik', 'v:alk', 'v:zil', 'v:cat'); else l.push('c:dem:50'); for (const k of new Set([P.sol, P.iki, 'bas', 'tezene'])) for (const m of CALGI[k][0]) l.push('c:' + k + ':' + m); return l; }
  let muzikAc = false, bolgeId = 'icanadolu', parca = null, sonraki = 0, adim = 0, olcu = 0, bol = 0, tekrar = 0, yog = .5, kaydir = 0, oncekiM = 0, tamam = false, gecikme = 0;
  const sesDer = (P, d) => { const s = DIZI[P.dizi], o = Math.floor(d / 7); return s[d - o * 7] + o * 12; };
  function bastan() { adim = olcu = bol = tekrar = kaydir = 0; oncekiM = 0; }
  function planla() {
    if (!c || !muzikAc || susuk()) return; const t0 = c.currentTime; if (t0 < gecikme) return;
    if (!parca || parca.id !== bolgeId) { parca = derle(bolgeId); gerekli(parca).forEach(iste); tamam = false; bastan(); sonraki = 0; }
    if (!tamam) { if (!gerekli(parca).every(a => depo[a])) return; tamam = true; parcaG.gain.cancelScheduledValues(t0); parcaG.gain.setTargetAtTime(1, t0, .03); }
    if (sonraki < t0) { if (!sonraki || t0 - sonraki > 1) sonraki = t0 + .06; else while (sonraki < t0) ilerle(); } // takılmada notalar yığılmaz, vuruş yerini korur
    while (sonraki < t0 + .34) { adimCal(sonraki); ilerle(); }
  }
  function ilerle() { const P = parca; sonraki += P.s * (P.sakin ? 1 : 1 - .07 * Math.max(0, yog - .5) * 2); if (++adim === P.n) { adim = 0; if (++olcu === P.bolum[bol].olcu) { olcu = 0; if (++bol === P.bolum.length) { bol = 0; tekrar++; } kaydir = yog > .85 && !P.sakin ? 2 : 0; } } }
  function adimCal(t) {
    const P = parca, B = P.bolum[bol], a = adim, vg = P.vur[a], gc = P.sakin ? .3 + B.g * .1 : B.g / 3 * .55 + yog * .6, son = olcu === B.olcu - 1, ins = .92 + rs() * .16, kok = (/[Bb]/.test(B.ad) ? P.kokB : P.kok)[olcu % P.kok.length], ton = P.ton + kaydir, cok = !hafifMi;
    // ritim
    let v = P._dum[a]; if (v) cal('v:' + P.dm, t, v * .036 * ins, 1, parcaG); v = P._tek[a]; if (v && gc > .15) cal(P.dm === 'davul' ? 'v:cubuk' : 'v:tek', t, v * .033 * ins, 1, parcaG); v = P._ka[a]; if (v && gc > .3) cal('v:ka', t, v * .03 * ins, 1 + rs() * .04, parcaG);
    if (!P.sakin) {
      if (gc > .42) { v = P._kik[a]; if (v) cal('v:kik', t, v * .036, 1, parcaG, true); } if (gc > .55) { v = P._alk[a]; if (v) cal('v:alk', t, v * .027 * ins, 1, parcaG); }
      if (gc > .38) { v = P._zil[a]; if (v) cal('v:zil', t, v * .024 * ins, vg ? .9 : 1.08, parcaG); if (gc > .95 && cok) cal('v:zil', t + P.s * .47, .1, 1.2, parcaG); }
      if (son && gc > .5 && a >= P.n - 3) { cal(P.dm === 'davul' ? 'v:cubuk' : 'v:tek', t, .13 + .05 * (a - P.n + 3), 1.05, parcaG); if (cok) cal('v:ka', t + P.s / 2, .12, 1, parcaG); }
      if (!a && !olcu && gc > .55) cal('v:cat', t, .14, 1, parcaG);
    } else if (!a && !(olcu % 2) && cok) nota('dem', ton - 12 + (kok === 5 ? 5 : 0), t, P.n * P.s * 2, .5, parcaG);
    // bas ve eşlik
    v = P._bs[a]; if (v >= 0 && (gc > .3 || P.sakin)) { let u = 1; while (a + u < P.n && P._bs[a + u] < 0) u++; let m = ton - 24 + kok + (v === 5 ? 7 : v === 8 ? 12 : 0); while (m > 47) m -= 12; nota('bas', m, t, u * P.s * .85, (vg ? 1 : .8) * (P.sakin ? .6 : .85), parcaG); }
    v = P._esl[a]; if (P.sakin) { if (v || a % 2 === 0) nota('baglama', ton - 12 + kok + (v === 8 ? 12 : v === 5 ? 0 : 7), t, P.s * 2, .3 * ins, parcaG); } else if (v && cok && gc > .25) { const m = ton - 12 + (kok > 6 ? kok - 12 : kok); nota('tezene', m, t, P.s * 1.2, v * .06, parcaG); if (vg && gc > .6) nota('tezene', m + 7, t + .008, P.s * 1.2, v * .05, parcaG); }
    // ezgi
    const Z = B.z; if (!Z) return; const i = olcu * P.n + a, d = Z.D[i]; if (d === YOK) return;
    const ikinci = /[BbC]/.test(B.ad) !== (tekrar % 2 === 1 && P.sol !== P.iki), alet = ikinci ? P.iki : P.sol, m = ton + sesDer(P, d), sn = Z.U[i] * P.s, sus = Z.U[i] > 1 && rs() < .4 ? sesDer(P, d + 1) - sesDer(P, d) : 0, ses = (vg ? 1 : .84) * ins * (P.sakin ? .7 : 1);
    nota(alet, m, t, sn * .93, ses, solG, sus, sus || !oncekiM || !CALGI[alet][3] ? 0 : oncekiM - m); oncekiM = m;
    if (!cok) return;
    if (P.paralel && (vg || Z.U[i] > 1)) nota(alet, m + P.paralel, t, sn * .93, ses * .45, solG); // kemençede dörtlü paralel
    else if (gc > .8 && P.sol !== P.iki) { const es = ikinci ? P.sol : P.iki; nota(es, m + (CALGI[es][3] ? 0 : m < 70 ? 12 : 0), t, sn * .9, ses * .42, solG); }
  }
  function bolge(id) { if (!PARCA[id]) id = 'icanadolu'; if (id === bolgeId) return; bolgeId = id; if (!c) return; gerekli(derle(id)).forEach(iste); const t = c.currentTime; if (parca) { parca = null; tamam = false; parcaG.gain.cancelScheduledValues(t); parcaG.gain.setTargetAtTime(0, t, .1); gecikme = t + .5; } }
  function muzikAyar(a) { muzikAc = !!a; if (!c) return; const t = c.currentTime; parcaG.gain.cancelScheduledValues(t); parcaG.gain.setTargetAtTime(a && tamam && t >= gecikme ? 1 : 0, t, a ? .05 : .12); if (a) { gecikme = Math.max(gecikme, t + .02); if (sonraki < t) sonraki = 0; planla(); } }

  // ---------- Genel ----------
  const susuk = () => !acik || dur || gizli;
  let susZ = 0;
  function durumla() { // sessizken ses donanımı da uyutulur
    if (!c) return; clearTimeout(susZ); const t = c.currentTime, s = susuk(); ana.gain.cancelScheduledValues(t); ana.gain.setTargetAtTime(s ? 0 : 1, t, .015);
    const soz = p => p && p.catch && p.catch(() => {}); if (s) { sustur(); susZ = setTimeout(() => { if (!susuk()) return; for (const k of KL) k.kapat(); soz(c.suspend()); }, 120); } else if (c.state !== 'running') soz(c.resume());
  }
  function bas() {
    if (c) { if (!susuk() && c.state !== 'running') durumla(); return; }
    const A = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!A) return;
    try { c = new A({ latencyHint: hafifMi ? 'playback' : 'interactive' }); } catch (e) { try { c = new A(); } catch (e2) { c = null; return; } }
    ana = c.createGain(); ana.gain.value = susuk() ? 0 : 1; const sik = c.createDynamicsCompressor(); sik.threshold.value = -10; sik.knee.value = 6; sik.ratio.value = 6; sik.attack.value = .004; sik.release.value = .16;
    // Son güvenlik: .8 altı doğrusal, üstü yumuşakça .97'ye yaklaşır
    const sin = c.createWaveShaper(), E = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, y = Math.abs(x); E[i] = Math.sign(x) * (y < .8 ? y : .8 + .17 * Math.tanh((y - .8) / .17)); } sin.curve = E; const yari = c.createGain(); yari.gain.value = .5;
    ana.connect(sik); sik.connect(yari); yari.connect(sin); sin.connect(c.destination);
    efkG = c.createGain(); muzG = c.createGain(); parcaG = c.createGain(); parcaG.gain.value = 0; solG = c.createGain(); efkG.connect(ana); solG.connect(parcaG); parcaG.connect(muzG); muzG.connect(ana); duzey(muzD, efkD);
    const gec = c.createDelay(.5), geri = c.createGain(), yum = c.createBiquadFilter(); gec.delayTime.value = .23; geri.gain.value = .28; yum.type = 'lowpass'; yum.frequency.value = 2200; yankiG = c.createGain(); yankiG.gain.value = .2; yankiG.connect(gec); gec.connect(yum); yum.connect(geri); geri.connect(gec); yum.connect(parcaG); if (!hafifMi) solG.connect(yankiG);
    motF = c.createBiquadFilter(); motF.type = 'lowpass'; motF.frequency.value = 900; motF.Q.value = .5; motG = c.createGain(); motG.gain.value = 0; motF.connect(motG); motG.connect(efkG); K.alt.hedef = K.ust.hedef = motF;
    TEMEL.slice(0, 4).forEach(iste); aracAyar({ tip }); TEMEL.forEach(iste); hava(havaT); zemin(zeminT); gerekli(derle(bolgeId)).forEach(iste);
    setInterval(() => { if (susuk()) return; if (!calisti || c.currentTime - sonMotor > .35) sustur(); planla(); }, 90);
    durumla();
  }
  const sinir = x => Math.max(0, Math.min(1, +x || 0));
  function duzey(m, e) { muzD = sinir(m); efkD = sinir(e); if (c) { muzG.gain.setTargetAtTime(muzD * muzD * .4 * (.85 + .3 * yog), c.currentTime, .03); efkG.gain.setTargetAtTime(efkD * efkD * .8, c.currentTime, .03); } }
  function hava(h) { havaT = h === 'yagmur' || h === 'ruzgar' || h === 'kar' ? h : 'acik'; if (c && havaT === 'yagmur') iste('d:yagmur'); }
  function zemin(z) { zeminT = z === 'toprak' || z === 'cakil' || z === 'kar' ? z : 'asfalt'; if (c && z === 'kar') iste('d:kar'); }
  function hafif(a) { a = !!a; if (a === hafifMi) return; hafifMi = a; if (c) { if (a) solG.disconnect(yankiG); else solG.connect(yankiG); } }
  function seyirci(g = 1) { efk('cosku', .55 * sinir(g), .94 + rs() * .12); }
  let carpT = -9, suT = -9;
  if (typeof document !== 'undefined') { // ilk dokunuşta bağlam açılır, kesintiden sonra dokunuş geri getirir
    const el = () => { if (!c || (!susuk() && c.state !== 'running')) bas(); }; for (const o of ['pointerup', 'touchend', 'keydown', 'click']) document.addEventListener(o, el, { passive: true, capture: true });
    const gz = a => { if (a === gizli) return; gizli = a; durumla(); }; document.addEventListener('visibilitychange', () => gz(document.hidden)); window.addEventListener('uygulama-durdu', () => gz(true)); window.addEventListener('uygulama-surdu', () => gz(false)); window.addEventListener('pagehide', () => gz(true)); window.addEventListener('pageshow', () => gz(document.hidden));
  }
  return {
    bas, motor, rakip, aracAyar, hava, zemin, bolge, muzikAyar, duzey, hafif, seyirci,
    get acik() { return acik; }, muzik: planla,
    yogunluk(y) { y = sinir(y); if (Math.abs(y - yog) < .01) return; yog = y; if (c) duzey(muzD, efkD); },
    degistir() { acik = !acik; try { localStorage.setItem('ralli-ses', acik ? '1' : '0'); } catch (e) { /* gizli sekme */ } if (c) durumla(); else bas(); return acik; },
    durdur() { dur = true; durumla(); }, surdur() { dur = false; durumla(); },
    tik() { osil(1250, 0, .045, .05, 'sine'); },
    bip(s) { osil(s ? 880 : 440, 0, s ? .6 : .24, .22); osil(s ? 1760 : 880, 0, s ? .4 : .16, .07, 'sine'); if (s) efk('davul', .5); },
    carp(v) { if (!c || c.currentTime - carpT < .07) return; carpT = c.currentTime; const g = Math.min(1, Math.abs(+v || 0) / 16), h = .92 + rs() * .16; if (g < .04) return; efk('gum', .25 + g * .65, h); if (g > .15) efk('ezik', g * .7, h * (1.15 - g * .25)); if (g > .6) efk('cam', g * .3, h, .03); },
    su(g = 1) { if (!c || c.currentTime - suT < .25) return; suT = c.currentTime; efk('sicra', .2 + .4 * sinir(g), 1.15 - .25 * sinir(g)); },
    ped() { osil(300, 0, .38, .13, 'triangle', 1200); efk('gecis', .22, 1.3); },
    tur() { [74, 78, 81].forEach((n, i) => efkNota('kanun', n, i * .09, .4, 1.1)); efk('davul', .35); },
    kazan() { [[74, 0], [78, .15], [81, .3], [86, .45], [81, .68], [86, .83]].forEach(([n, g]) => { efkNota('kanun', n, g, .5, 1.1); osil(nf(n - 12), g, .3, .09); }); [0, .3, .45, .83].forEach(g => efk('davul', .45, 1, g)); efk('cat', .2, 1, .83); seyirci(1); },
    tik() { efk('tik', .28); }, para() { efk('para', .3); },
    yildiz(n) { const k = Math.max(1, Math.min(3, n | 0 || 1)); efkNota('kanun', [74, 78, 81][k - 1], 0, .6, 1.1); efkNota('kanun', [86, 90, 93][k - 1], .05, .5, .5); if (k === 3) efk('cat', .1); },
    kilit(a = true) { if (a) { efk('kilit', .4); efkNota('kanun', 81, .16, .5, .8); efkNota('kanun', 86, .24, .6, .8); } else efk('ret', .4); },
    get durum() { return { hazir: !!c && !isliyor, durum: c ? c.state : 'yok', enCokSes: enCok, tampon: Object.keys(depo).length, parca: parca ? parca.id : '' }; }, // sınama için
  };
})();
if (typeof module !== 'undefined') module.exports = Ses;
