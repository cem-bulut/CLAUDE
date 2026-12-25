// Sentezlenmiş sesler: motor, lastik, nitro, çarpma ve 9/8'lik müzik
const Ses = (() => {
  let c, ana, mot, m2, mf, mg, kg, ng, gur, acik = true, muzikAc = false, sonraki = 0, vurus = 0;
  try { acik = localStorage.getItem('ralli-ses') !== '0'; } catch {}
  function bas() {
    if (c) { c.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    c = new A(); ana = c.createGain(); ana.gain.value = acik ? .7 : 0; const k = c.createDynamicsCompressor(); ana.connect(k); k.connect(c.destination);
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; gur = b;
    mg = c.createGain(); mg.gain.value = 0; mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 500; mf.connect(mg); mg.connect(ana);
    mot = c.createOscillator(); mot.type = 'sawtooth'; m2 = c.createOscillator(); m2.type = 'square'; const g2 = c.createGain(); g2.gain.value = .5; mot.connect(mf); m2.connect(g2); g2.connect(mf); mot.start(); m2.start();
    const g = (tip, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = tip; fl.frequency.value = f; fl.Q.value = q; const h = c.createGain(); h.gain.value = 0; s.connect(fl); fl.connect(h); h.connect(ana); s.start(); return h; };
    kg = g('bandpass', 1500, 5); ng = g('bandpass', 700, .6);
  }
  const ton = (f, t, s, v, tip = 'triangle', son = f) => { if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = tip; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(son, t + s); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + s); o.connect(g); g.connect(ana); o.start(t); o.stop(t + s + .02); };
  const vur = (t, s, v, f) => { const o = c.createBufferSource(), g = c.createGain(), h = c.createBiquadFilter(); o.buffer = gur; h.type = 'bandpass'; h.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + s); o.connect(h); h.connect(g); g.connect(ana); o.start(t, Math.random() * .5, s + .02); };
  // Hicaz dizisi, 2+2+2+3
  const DZ = [0, 1, 4, 5, 7, 8, 10, 12], EZ = [[4, , 3, 2, 3, , 2, 1, 0], [0, 2, 3, , 4, , 5, 4, 3], [7, , 6, 5, 4, , 5, 4, 3], [2, , 3, 2, 1, , 0, , ,]], BS = [0, 0, 5, 0];
  function muzik() {
    if (!c || !muzikAc || c.state !== 'running') return; if (sonraki < c.currentTime) sonraki = c.currentTime + .05;
    while (sonraki < c.currentTime + .15) {
      const a = vurus % 9, o = (vurus / 9 | 0) % 8, t = sonraki, n = EZ[o % 4][a];
      if (a === 0 || a === 4 || a === 6) ton(110, t, .16, .22, 'sine', 48); if (a === 2 || a === 5 || a === 8) vur(t, .06, .16, 2600); vur(t, .025, .05, 7500);
      if (a % 2 === 0 && a < 8) ton(73.4 * 2 ** (BS[o % 4] / 12), t, .2, .13, 'sawtooth');
      if (n != null && o > 1) { const f = 293.7 * 2 ** (DZ[n] / 12); ton(f, t, .24, .075, 'triangle'); ton(f * 2.003, t, .12, .025, 'square'); }
      vurus++; sonraki += .148;
    }
  }
  return {
    bas, muzik, get acik() { return acik; }, muzikAyar(a) { muzikAc = a; if (a) vurus = 0; },
    degistir() { bas(); acik = !acik; if (ana) ana.gain.setTargetAtTime(acik ? .7 : 0, c.currentTime, .03); try { localStorage.setItem('ralli-ses', acik ? '1' : '0'); } catch {} return acik; },
    motor(sp, gaz, kay, nos, calis) {
      if (!c) return; const t = c.currentTime, v = Math.abs(sp), vt = [0, 14, 26, 39, 52, 90]; let i = 0; while (i < 4 && v > vt[i + 1]) i++; const r = (v - vt[i]) / (vt[i + 1] - vt[i]), f = 48 + (i ? 34 : 0) + r * (i ? 62 : 90) + i * 5;
      mot.frequency.setTargetAtTime(f, t, .05); m2.frequency.setTargetAtTime(f / 2, t, .05); mf.frequency.setTargetAtTime(gaz ? 900 + r * 900 : 420, t, .08); mg.gain.setTargetAtTime(calis ? (gaz ? .1 : .055) : 0, t, .08);
      kg.gain.setTargetAtTime(calis ? Math.min(.3, kay) : 0, t, .05); ng.gain.setTargetAtTime(calis ? (nos ? .3 : v * .0011) : 0, t, .1);
    },
    bip(s) { if (c) ton(s ? 880 : 440, c.currentTime, s ? .6 : .22, .25, 'square'); },
    carp(v) { if (c) { vur(c.currentTime, .22, Math.min(.7, v * .04), 380); ton(120, c.currentTime, .18, Math.min(.4, v * .025), 'sine', 40); } },
    ped() { if (c) ton(330, c.currentTime, .35, .16, 'sawtooth', 1200); }, tur() { if (c) [0, 4, 7].forEach((n, i) => ton(587 * 2 ** (n / 12), c.currentTime + i * .08, .25, .14)); },
    kazan() { if (c) [0, 4, 7, 12, 7, 12].forEach((n, i) => ton(440 * 2 ** (n / 12), c.currentTime + i * .13, .35, .16, 'square')); },
  };
})();
