// Girdi: klavye, oyun kolu, dokunmatik düğme, kaydırma ve telefon eğimi. Motor her adımda Girdi.oku() çağırır.
const Girdi = (() => {
  const tus = {}, dok = {}, a = { kontrol: 'dugme', hassas: 1, otoGaz: true }, cikti = { gaz: false, fren: false, don: 0, drift: false, nitro: false };
  const HARITA = { ArrowUp: 'ileri', KeyW: 'ileri', ArrowDown: 'geri', KeyS: 'geri', ArrowLeft: 'sol', KeyA: 'sol', ArrowRight: 'sag', KeyD: 'sag', Space: 'drift', KeyN: 'nitro', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
  let eks = 0, egim = 0, egim0 = null, dinliyor = false, kolOnce = 0, dokunmatik = matchMedia('(pointer:coarse)').matches, etkin = false; const dinle = {};
  const ol = (ad) => dinle[ad] && dinle[ad]();
  addEventListener('keydown', e => {
    if (!etkin) return; const h = HARITA[e.code]; if (h) { tus[h] = 1; e.preventDefault(); } if (e.repeat) return;
    if (e.code === 'KeyC') ol('kamera'); else if (e.code === 'KeyR') ol('yolaDon'); else if (e.code === 'KeyP' || e.code === 'Escape') ol('duraklat');
  });
  addEventListener('keyup', e => { const h = HARITA[e.code]; if (h) tus[h] = 0; });
  addEventListener('blur', () => G.birak());
  function egimOku(e) { // yatay tutuşta direksiyon açısı: ekran yönüne göre
    const y = (screen.orientation && screen.orientation.angle) || window.orientation || 0; let v = y === 90 ? e.beta : y === -90 || y === 270 ? -e.beta : e.gamma; if (v == null) return; if (egim0 === null) egim0 = kis(v, -12, 12); v -= egim0;
    const o = 2.2, u = Math.abs(v) < o ? 0 : (Math.abs(v) - o) / (24 / a.hassas); egim = kis(u, 0, 1) * Math.sign(v);
  }
  const G = {
    olay(ad, f) { dinle[ad] = f; }, ayarlar: a,
    etkin(v) { etkin = v; if (!v) G.birak(); if (v) egim0 = null; },
    dokun(ad, v) { dok[ad] = v; dokunmatik = true; }, eksen(v) { eks = kis(v * a.hassas, -1, 1); dokunmatik = true; },
    ayar(o) { Object.assign(a, o); const ist = a.kontrol === 'egim'; if (ist && !dinliyor) { const ac = () => addEventListener('deviceorientation', egimOku); if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(s => s === 'granted' && ac()).catch(() => {}); else ac(); dinliyor = true; } else if (!ist && dinliyor) { removeEventListener('deviceorientation', egimOku); dinliyor = false; egim = 0; } egim0 = null; },
    birak() { for (const k in tus) tus[k] = 0; for (const k in dok) dok[k] = 0; eks = 0; },
    get dijital() { return Math.abs(eks) < .01 && !dinliyor; }, // yumuşatma yalnız düğmelerde gerekir
    oku() {
      const g = cikti; g.gaz = !!tus.ileri || (dokunmatik && a.otoGaz && !dok.geri && !tus.geri) || !!dok.gaz; g.fren = !!(tus.geri || dok.geri); g.don = (tus.sag || dok.sag ? 1 : 0) - (tus.sol || dok.sol ? 1 : 0); g.drift = !!(tus.drift || dok.drift); g.nitro = !!(tus.nitro || dok.nitro);
      if (!g.don) g.don = a.kontrol === 'kaydirma' ? eks : a.kontrol === 'egim' ? egim : 0;
      const kl = navigator.getGamepads ? navigator.getGamepads() : []; for (let i = 0; i < kl.length; i++) { const k = kl[i]; if (!k || !k.connected || k.buttons.length < 10) continue; const b = n => k.buttons[n] && (k.buttons[n].pressed || k.buttons[n].value > .2), x = k.axes[0] || 0;
        if (Math.abs(x) > .12) g.don = kis(x * 1.05, -1, 1); if (b(14)) g.don = -1; if (b(15)) g.don = 1; if (b(7)) g.gaz = true; if (b(6)) { g.fren = true; g.gaz = false; } if (b(0) || b(5)) g.drift = true; if (b(1) || b(4)) g.nitro = true; if (b(9) && !kolOnce) ol('duraklat'); if (b(3) && !(kolOnce & 2)) ol('kamera'); kolOnce = (b(9) ? 1 : 0) | (b(3) ? 2 : 0); break; }
      return g;
    } };
  return G;
})();
