// Oyun döngüsü: durumlar, girdiler, kamera, gösterge
{
const $ = i => document.getElementById(i);
const RENKLER = [['Mercan', '#ef4a32'], ['Turkuaz', '#12a7b5'], ['Hardal', '#f0b01e'], ['Kobalt', '#2a52cf'], ['Beyaz', '#f1ede2'], ['Erik', '#7b2a63']];
const ZOR = [['Rahat', .84], ['Dengeli', .92], ['Çetin', 1.0]];
const RAKIP = ['Poyraz', 'Tilki', 'Şimşek', 'Karaca', 'Lodos'];
const oku = (k, v) => { try { return JSON.parse(localStorage.getItem('ralli-' + k)) ?? v; } catch { return v; } }, yaz = (k, v) => { try { localStorage.setItem('ralli-' + k, JSON.stringify(v)); } catch {} };
const ayar = Object.assign({ pist: 0, zor: 1, renk: 0, kam: 0, kab: 1, par: 1, ao: 1, gol: 1, sss: 1, ayn: 1, kos: 1, kon: 1, sis: 1, bol: 1, ton: 1 }, oku('ayar', {}));
ayar.pist = kis(ayar.pist | 0, 0, PISTLER.length - 1); ayar.zor = kis(ayar.zor | 0, 0, 2); ayar.renk = kis(ayar.renk | 0, 0, 5); ayar.kam = kis(ayar.kam | 0, 0, 2);
kabartmaAcik = !!ayar.kab; puruzAcik = !!ayar.par; aoAcik = !!ayar.ao; golgeYumusak = !!ayar.gol; sssAcik = !!ayar.sss; kostikAcik = !!ayar.kos; konturAcik = !!ayar.kon;
const pistler = PISTLER.map(pistKur), sureYaz = t => { const h = Math.round(t * 100); return `${h / 6000 | 0}:${String((h / 100 | 0) % 60).padStart(2, '0')}.${String(h % 100).padStart(2, '0')}`; };
const azHareket = matchMedia('(prefers-reduced-motion:reduce)').matches;

let ciz;
try { ciz = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('yuk').textContent = 'Bu oyun WebGL gerektiriyor. Tarayıcında donanım hızlandırmayı aç.'; throw e; }
ciz.shadowMap.enabled = true; ciz.shadowMap.type = THREE.PCFSoftShadowMap; ciz.toneMapping = THREE.ACESFilmicToneMapping;
const kam = new THREE.PerspectiveCamera(62, 1, .3, 3200), efekt = efektKur();
const ortulme = ortulmeKur(ciz); const kostikler = kostikKur(), ayna = aynaKur(ciz); let bolAskida = false, sisAskida = false, aynaAskida = false, aoAskida = false; // yavaş cihazda ekran AO'su geçici kapanır
let oran = Math.min(devicePixelRatio || 1, 1.75);
function boyut() { ciz.setPixelRatio(oran); ciz.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; efekt.m.uniforms.olc.value = innerHeight * oran * .8; menuKay(); }
function menuKay() { // menü açıkken yarışı panelin dışındaki alana ortala
  const W = innerWidth, H = innerHeight; if (durum !== 'menu') kam.clearViewOffset(); else if (W <= 640) kam.setViewOffset(W, H, 0, H * .3, W, H); else kam.setViewOffset(W, H, -Math.min(440, W * .56) / 2, 0, W, H);
  kam.updateProjectionMatrix();
}

let durum = 'menu', T, dunya, dunyaNo = -1, A = [], ben, sure = 0, geri = 0, dura = false, zaman = 0, turBas = 0, enTur = 0, sarsinti = 0, izle = 0, tersSure = 0, eskiSira = 0;
const camP = new THREE.Vector3(), camB = new THREE.Vector3(); let camYon = 0, camIlk = true;

function pistYukle(no) {
  if (dunyaNo === no) return;
  A.forEach(c => dunya.sahne.remove(c.m.g)); if (dunya) { dunya.sahne.remove(efekt.nokta, efekt.izler); dunya.yokEt(); }
  T = pistler[no]; dunyaNo = no; dunya = dunyaKur(T, ciz); ciz.toneMappingExposure = dunya.S.poz; dunya.sahne.add(efekt.nokta, efekt.izler);
  if (dunya.gece) { const f = dunya.far = new THREE.SpotLight(0xfff0cc, 420, 75, .5, .7, 1.6); dunya.sahne.add(f, f.target); }
  haritaHazirla();
}
function yarisKur(menu) {
  pistYukle(ayar.pist); A.forEach(c => { dunya.sahne.remove(c.m.g); c.m.g.traverse(q => { if (q.material) { q.material.map && q.material.map !== _temas && q.material.map.dispose(); q.material.dispose(); } }); }); efekt.sil();
  const z = ZOR[ayar.zor][1], renkler = RENKLER.filter((_, i) => i !== ayar.renk);
  A = []; for (let i = 0; i < 6; i++) {
    const b = i === 5, g = menu ? i * 11 : 9 + i * 8;
    A.push(aracYap(T, g, i % 2 ? 3.4 : -3.4, b ? { ad: 'Sen', ben: true, renk: RENKLER[ayar.renk][1], evSerit: 0, beceri: .95 }
      : { ad: RAKIP[i], renk: renkler[i][1], vmaxT: 62 * (z + .05 - i * .022), beceri: z + .02 - i * .02, evSerit: (i - 2) * 1.5 }));
  }
  ben = A[5]; A.forEach((c, i) => { c.m = aracModeli(c.renk, c.ben ? '34' : ['61', '50', '06', '35', '53'][i]); c.gy = c.y; c.nitro = c.ben ? .35 : .2 + i * .1; if (c.vmaxT) c.vmax = c.vmaxT; dunya.sahne.add(c.m.g); });
  sure = 0; enTur = 0; turBas = 0; camIlk = true; sarsinti = 0; tersSure = 0; eskiSira = 0; sirala();
}
function sirala() { const s = [...A].sort((a, b) => a.bitis && b.bitis ? a.bitis - b.bitis : a.bitis ? -1 : b.bitis ? 1 : b.toplam - a.toplam); s.forEach((c, i) => c.sira = i + 1); return s; }

/* ---------- Girdi ---------- */
const tus = {}, dok = {}, HARITA = { ArrowUp: 'ileri', KeyW: 'ileri', ArrowDown: 'geri', KeyS: 'geri', ArrowLeft: 'sol', KeyA: 'sol', ArrowRight: 'sag', KeyD: 'sag', Space: 'drift', KeyN: 'nitro', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
let kolOnce = false;
addEventListener('keydown', e => {
  if (durum === 'menu') { if (e.code === 'Enter' && !e.target.closest('button')) basla(); return; }
  if (durum === 'bitti' || dura) { if (dura && (e.code === 'KeyP' || e.code === 'Escape')) duraklat(false); return; }
  const h = HARITA[e.code]; if (h) { tus[h] = 1; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyC') { ayar.kam = (ayar.kam + 1) % 3; yaz('ayar', ayar); } if (e.code === 'KeyR') yolaDon(); if (e.code === 'KeyB') { yuzey('kab'); not(ayar.kab ? 'Kabartma açık' : 'Kabartma kapalı', 900); } if (e.code === 'KeyO') { yuzey('ao'); not(ayar.ao ? 'Ortam gölgesi açık' : 'Ortam gölgesi kapalı', 900); } if (e.code === 'KeyG') { yuzey('gol'); not(ayar.gol ? 'Yumuşak gölge açık' : 'Yumuşak gölge kapalı', 900); } if (e.code === 'KeyH') { yuzey('sss'); not(ayar.sss ? 'Işık geçirgenliği açık' : 'Işık geçirgenliği kapalı', 900); } if (e.code === 'KeyY') { yuzey('ayn'); not(ayar.ayn ? 'Su yansıması açık' : 'Su yansıması kapalı', 900); } if (e.code === 'KeyU') { yuzey('kos'); not(ayar.kos ? 'Su kostiği açık' : 'Su kostiği kapalı', 900); } if (e.code === 'KeyJ') { yuzey('kon'); not(ayar.kon ? 'Kontur ışığı açık' : 'Kontur ışığı kapalı', 900); } if (e.code === 'KeyK') { yuzey('sis'); not(ayar.sis ? 'Hacimsel sis açık' : 'Hacimsel sis kapalı', 900); } if (e.code === 'KeyL') { yuzey('bol'); not(ayar.bol ? 'Işık parlaması açık' : 'Işık parlaması kapalı', 900); } if (e.code === 'KeyT') { yuzey('ton'); not(ayar.ton ? 'Film tonu (ACES) açık' : 'Film tonu kapalı', 900); } if (e.code === 'KeyV') { yuzey('par'); not(ayar.par ? 'Parlaklık haritası açık' : 'Parlaklık haritası kapalı', 900); } if (e.code === 'KeyP' || e.code === 'Escape') duraklat(true);
});
addEventListener('keyup', e => { const h = HARITA[e.code]; if (h) tus[h] = 0; });
const birak = () => { for (const k in tus) tus[k] = 0; for (const k in dok) dok[k] = 0; document.querySelectorAll('.bas').forEach(b => b.classList.remove('bas')); };
addEventListener('blur', () => { birak(); if (durum === 'yaris' && !dura) duraklat(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { birak(); if (durum === 'yaris' && !dura) duraklat(true); } });
document.addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('#dok button')) {
  const t = b.dataset.t; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); dok[t] = 1; b.classList.add('bas'); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { dok[t] = 0; b.classList.remove('bas'); });
}
let dokunmatik = matchMedia('(pointer:coarse)').matches;
const dokAyar = () => { $('dok').hidden = !dokunmatik; document.body.classList.toggle('dokun', dokunmatik); }; dokAyar();
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !dokunmatik) { dokunmatik = true; dokAyar(); } });
function girdi() {
  const g = { gaz: !!tus.ileri || (dokunmatik && !dok.geri && !tus.geri), fren: !!(tus.geri || dok.geri), don: (tus.sag || dok.sag ? 1 : 0) - (tus.sol || dok.sol ? 1 : 0), drift: !!(tus.drift || dok.drift), nitro: !!(tus.nitro || dok.nitro) };
  for (const k of navigator.getGamepads ? navigator.getGamepads() : []) if (k && k.connected) {
    const b = i => k.buttons[i] && (k.buttons[i].pressed || k.buttons[i].value > .2), x = k.axes[0] || 0; if (Math.abs(x) > .12) g.don = x; if (b(14)) g.don = -1; if (b(15)) g.don = 1;
    if (b(7)) g.gaz = true; if (b(6)) g.fren = true; if (b(0) || b(5)) g.drift = true; if (b(1) || b(4)) g.nitro = true; if (b(9) && !kolOnce) duraklat(true); kolOnce = !!b(9); break;
  }
  return g;
}
function yolaDon() { if (durum !== 'yaris' || ben.bitis) return; const c = ben; c.x = T.x[c.i]; c.z = T.z[c.i]; c.h = c.yon = Math.atan2(T.tx[c.i], T.tz[c.i]); c.sp = 0; c.drift = 0; yerBul(T, c); camIlk = true; }

/* ---------- Durumlar ---------- */
let notZ; const not = (m, s = 1600) => { $('not').textContent = m; $('not').style.opacity = 1; clearTimeout(notZ); notZ = setTimeout(() => $('not').style.opacity = 0, s); };
const agir = f => { $('yuk').hidden = false; requestAnimationFrame(() => setTimeout(() => { f(); $('yuk').hidden = true; son = 0; }, 30)); };
function gecis(d) { durum = d; dura = false; birak(); $('menu').hidden = d !== 'menu'; $('hud').hidden = d === 'menu' || d === 'bitti'; $('sonuc').hidden = d !== 'bitti'; $('dur').hidden = true; $('bdur').hidden = !(d === 'yaris' || d === 'sayim'); menuKay(); }
function basla() { Ses.bas(); document.activeElement && document.activeElement.blur(); const f = () => { yarisKur(false); geri = 3.9; $('not').style.opacity = 0; gecis('sayim'); Ses.muzikAyar(true); }; dunyaNo === ayar.pist ? f() : agir(f); }
function menuAc() { const f = () => { yarisKur(true); gecis('menu'); menuCiz(); Ses.muzikAyar(false); }; dunyaNo === ayar.pist ? f() : agir(f); }
function duraklat(a) { if (durum !== 'yaris' && durum !== 'sayim') return; dura = a; birak(); $('dur').hidden = !a; $('bdur').hidden = a; Ses.muzikAyar(!a); if (a) $('devam').focus({ preventScroll: true }); else document.activeElement && document.activeElement.blur(); }
function bitir() {
  const s = ben.sira, an = PISTLER[ayar.pist].id, eski = oku('rekor-' + an, {}), y = { ...eski }; let rek = [];
  if (!eski.yaris || ben.bitis < eski.yaris) { y.yaris = ben.bitis; if (eski.yaris) rek.push('yeni yarış rekoru'); } if (!eski.tur || enTur < eski.tur) { y.tur = enTur; if (eski.tur) rek.push('yeni tur rekoru'); } yaz('rekor-' + an, y);
  $('sbas').textContent = s === 1 ? 'Kazandın!' : `${s}. oldun`; $('sacik').textContent = `En iyi turun ${sureYaz(enTur)}` + (rek.length ? `, ${rek.join(' ve ')}!` : `. Pist rekorun ${sureYaz(y.tur)}.`);
  if (s === 1) Ses.kazan(); else Ses.tur(); izle = 0; camIlk = true; gecis('bitti'); listeCiz(); Ses.muzikAyar(false); setTimeout(() => durum === 'bitti' && $('tekrar').focus({ preventScroll: true }), 700);
}
function listeCiz() { $('liste').innerHTML = sirala().map(c => `<li class="${c.ben ? 'ben' : ''}"><span>${c.sira}</span><i style="background:${c.renk}"></i><span>${c.ad}</span><span>${c.bitis ? sureYaz(c.bitis) : 'yolda'}</span></li>`).join(''); }

const yuzey = a => { ayar[a] = ayar[a] ? 0 : 1; yaz('ayar', ayar); if (a === 'ao') aoAskida = false; if (a === 'ton') return; if (a === 'bol') { bolAskida = false; return; } if (a === 'sis') { sisAskida = false; return; } if (a === 'kos') { kostikAcik = !!ayar.kos; return; } if (a === 'ayn') { aynaAskida = false; return; } if (a === 'gol') { dunya.gunes.golgeKur(!!ayar.gol); return; } konturAcik = !!ayar.kon; yuzeyAyar(!!ayar.kab, !!ayar.par, dunya.sahne, !!ayar.ao, !!ayar.sss); };
/* ---------- Menü ---------- */
const yolSvg = T => { const a = Math.min(...T.x), b = Math.max(...T.x), c = Math.min(...T.z), d = Math.max(...T.z), s = Math.min(58 / (b - a), 44 / (d - c)), ox = (66 - (b - a) * s) / 2, oz = (52 - (d - c) * s) / 2; let p = ''; for (let i = 0; i < T.n; i += 5) p += `${p ? 'L' : 'M'}${(ox + (T.x[i] - a) * s).toFixed(1)} ${(oz + (T.z[i] - c) * s).toFixed(1)}`; return `<svg viewBox="0 0 66 52" aria-hidden="true"><path d="${p}Z"/></svg>`; };
function menuCiz() {
  $('pistler').innerHTML = PISTLER.map((p, i) => { const r = oku('rekor-' + p.id, {}); return `<button data-i="${i}" aria-pressed="${i === ayar.pist}">${yolSvg(pistler[i])}<span><b>${p.ad}</b><small>${p.alt}</small><small>${(pistler[i].L / 1000).toFixed(1).replace('.', ',')} km${r.tur ? `, tur rekorun ${sureYaz(r.tur)}` : ''}</small></span></button>`; }).join('');
  $('zor').innerHTML = ZOR.map((z, i) => `<button data-i="${i}" aria-pressed="${i === ayar.zor}">${z[0]}</button>`).join('');
  $('kab').innerHTML = [['kab', 'Kabartma'], ['par', 'Parlaklık, kir'], ['ao', 'Ortam gölgesi'], ['gol', 'Yumuşak gölge'], ['sss', 'Işık geçirgenliği'], ['ayn', 'Su yansıması'], ['kos', 'Su kostiği'], ['kon', 'Kontur ışığı'], ['sis', 'Hacimsel sis'], ['bol', 'Işık parlaması'], ['ton', 'Film tonu (ACES)']].map(([k, z]) => `<button data-k="${k}" aria-pressed="${!!ayar[k]}">${z}</button>`).join('');
  $('renk').innerHTML = RENKLER.map((r, i) => `<button data-i="${i}" aria-pressed="${i === ayar.renk}" style="--r:${r[1]}" aria-label="${r[0]}"></button>`).join('');
}
for (const k of ['pistler', 'zor', 'renk']) $(k).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = k === 'pistler' ? 'pist' : k, i = +b.dataset.i; if (ayar[a] === i) return; ayar[a] = i; yaz('ayar', ayar); menuCiz(); $(k).children[i].focus({ preventScroll: true });
  if (a === 'renk') { ben.renk = RENKLER[i][1]; ben.m.boya.color.set(ben.renk); } if (a === 'pist') menuAc(); });
$('kab').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; yuzey(k); menuCiz(); $('kab').querySelector(`[data-k=${k}]`).focus({ preventScroll: true }); });
$('basla').onclick = $('tekrar').onclick = $('bastan').onclick = basla; $('menuye').onclick = $('cik').onclick = menuAc; $('devam').onclick = () => duraklat(false); $('bdur').onclick = () => duraklat(true);
$('sonraki').onclick = () => { ayar.pist = (ayar.pist + 1) % PISTLER.length; yaz('ayar', ayar); basla(); };
const sesYaz = () => $('bses').textContent = Ses.acik ? 'Ses açık' : 'Ses kapalı'; $('bses').onclick = e => { Ses.degistir(); sesYaz(); e.currentTarget.blur(); }; sesYaz();

/* ---------- Gösterge ---------- */
const hc = $('harita').getContext('2d'); let hs, hx, hz; const altlik = document.createElement('canvas'); altlik.width = altlik.height = 360;
function haritaHazirla() {
  const a = Math.min(...T.x), b = Math.max(...T.x), c = Math.min(...T.z), d = Math.max(...T.z); hs = 316 / Math.max(b - a, d - c); hx = 180 - (a + b) / 2 * hs; hz = 180 - (c + d) / 2 * hs;
  const g = altlik.getContext('2d'); g.clearRect(0, 0, 360, 360); g.lineJoin = 'round'; for (const [k, w] of [['#0d2360', 24], ['#fbf6ea', 11]]) { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); for (let i = 0; i < T.n; i++) g.lineTo(T.x[i] * hs + hx, T.z[i] * hs + hz); g.closePath(); g.stroke(); }
  g.fillStyle = '#ef4a32'; g.save(); g.translate(T.x[0] * hs + hx, T.z[0] * hs + hz); g.rotate(Math.atan2(T.tz[0], T.tx[0])); g.fillRect(-4, -14, 8, 28); g.restore();
}
function gosterge() {
  $('sr').textContent = ben.sira; $('sure').textContent = sureYaz(sure); $('turno').textContent = `Tur ${kis(Math.floor(ben.toplam / T.L) + 1, 1, T.def.tur)}/${T.def.tur}`; $('kmh').textContent = Math.round(Math.abs(ben.sp) * 3.6);
  $('nit').firstChild.style.transform = `scaleX(${ben.nitro})`; $('nit').className = ben.nos ? 'yan' : '';
  hc.clearRect(0, 0, 360, 360); hc.drawImage(altlik, 0, 0); for (const c of [...A].sort((a, b) => !!a.ben - !!b.ben)) { hc.fillStyle = c.renk; hc.strokeStyle = c.ben ? '#fff' : '#0d2360'; hc.lineWidth = c.ben ? 6 : 4; hc.beginPath(); hc.arc(c.x * hs + hx, c.z * hs + hz, c.ben ? 14 : 10, 0, 7); hc.fill(); hc.stroke(); }
  const m = durum === 'sayim' ? (geri > 3 ? '' : String(Math.ceil(geri))) : sure < .9 ? 'Başla!' : tersSure > .8 ? 'Ters yön' : ''; if ($('msj').textContent !== m) $('msj').textContent = m;
}

/* ---------- Benzetim adımı ---------- */
const oto = new URLSearchParams(location.search).has('oto'); // sınama: aracı yapay zekâ sürer
function adim(dt) {
  if (durum === 'sayim') { const o = Math.ceil(geri); geri -= dt; const s = Math.ceil(geri); if (s !== o && s <= 3) Ses.bip(s <= 0); if (geri <= 0) { durum = 'yaris'; } return; }
  sure += dt; const g = durum === 'yaris' ? girdi() : null;
  for (const c of A) {
    if (!c.ben && durum === 'yaris') c.vmax = c.vmaxT * (1 + kis((ben.toplam - c.toplam) / 1400, -.07, .06)); // fark açılınca hafif denge
    const o = c.toplam; aracAdim(c, c.ben && durum === 'yaris' && !oto ? g : surucu(c, T, A, dt), dt, T);
    if (durum === 'menu') continue;
    if (!c.bitis && c.toplam >= T.L * T.def.tur) { c.bitis = sure; if (!c.ben && durum === 'bitti') listeCiz(); }
    if (c.ben && durum === 'yaris') {
      const t = Math.floor(c.toplam / T.L); if (t >= 1 && t > (c.turlar || 0)) { c.turlar = t; const s = sure - turBas; turBas = sure; if (!enTur || s < enTur) enTur = s; if (t < T.def.tur) { Ses.tur(); not(t === T.def.tur - 1 ? `Son tur! ${sureYaz(s)}` : sureYaz(s), 2200); } }
      tersSure = Math.cos(c.h) * c.tz + Math.sin(c.h) * c.tx < -.35 && c.sp > 3 ? tersSure + dt : 0;
    }
  }
  carpismalar(A, dt);
  for (const c of A) yerBul(T, c);
  sirala(); if (durum === 'yaris') { if (ben.bitis) bitir(); else { if (eskiSira && ben.sira < eskiSira && sure > 4) not(`${ben.sira}. sıradasın`, 1100); eskiSira = ben.sira; } }
}
function gorsel(dt) {
  const tz = { kapadokya: 0xe3b48e, yayla: 0x8d9a62, istanbul: 0x6d6a80 }[T.def.id];
  for (const c of A) {
    const m = c.m, s = Math.sin(c.h), k = Math.cos(c.h), v = Math.abs(c.sp), yon = Math.sign(s * c.tx + k * c.tz) || 1, tume = Math.abs(c.d) > T.w ? -.04 : .06 * (1 - Math.abs(c.d) / T.w);
    c.gy += (c.y + tume - c.gy) * Math.min(1, dt * 25); const rahat = c.disari ? Math.sin(zaman * 47 + c.i) * .03 * Math.min(1, v / 20) : 0;
    m.g.position.set(c.x, c.gy + rahat, c.z); m.g.rotation.set(-Math.atan(c.egim) * (s * c.tx + k * c.tz), c.h, 0);
    c.yat = (c.yat || 0) + (kis(c.don * v * .0022 + c.kayma * -.12, -.12, .12) - (c.yat || 0)) * Math.min(1, dt * 7); c.dal = (c.dal || 0) + ((c.fren ? .045 : c.nos || c.itis > 0 ? -.05 : -.012) - (c.dal || 0)) * Math.min(1, dt * 6); m.kasa.rotation.set(c.dal, 0, c.yat);
    m.tek.forEach((t, i) => { t.rotation.y = i < 2 ? -c.don * .42 - (c.drift ? c.kayma * .9 : 0) : 0; t.children[0].rotation.x += c.sp / .36 * dt; });
    if (c.disari && v > 8 && !dura) m.boya._kir.value = Math.min(.75, m.boya._kir.value + dt * .09); // yol dışında kirlenir
    m.temas.visible = !!ayar.ao;
    m.stop.emissiveIntensity = c.fren ? 2.4 : .7; m.alev.visible = (c.nos || c.itis > 0) && durum !== 'sayim'; if (m.alev.visible) { m.alev.scale.set(1, 1, .7 + Math.random() * .7); }
    if (dura || durum === 'sayim') { c.izL = null; continue; }
    // arka tekerlekler: iz, duman, toz
    const kayiyor = Math.abs(c.kayma) > .2 && v > 12 || (c.fren && v > 25), l = [c.x - s * 1.28 + k * .84, c.z - k * 1.28 - s * .84], r = [c.x - s * 1.28 - k * .84, c.z - k * 1.28 + s * .84];
    if (kayiyor && !c.disari) {
      const y = c.gy + .05, nx = k * .12, nz = -s * .12, L = [l[0] - nx, y, l[1] - nz, l[0] + nx, l[1] + nz], Rr = [r[0] - nx, y, r[1] - nz, r[0] + nx, r[1] + nz]; if (c.izL && Math.hypot(L[0] - c.izL[0], L[2] - c.izL[2]) < 6) { efekt.iz(c.izL, L); efekt.iz(c.izR, Rr); } c.izL = L; c.izR = Rr;
      if (Math.random() < dt * 45) for (const p of [l, r]) efekt.at(p[0], y + .15, p[1], (Math.random() - .5) * 2, .8, (Math.random() - .5) * 2, dunya.gece ? 0xa9a4bc : 0xf4eee6, .9, .8, 2.6, .34);
    } else c.izL = null;
    if (T.su && Math.abs(c.s - T.su.s) < T.su.yari && v > 5) { // dere: su sıçrar, çamur yıkanır
      m.boya._kir.value = Math.max(.02, m.boya._kir.value - dt * 1.2);
      for (const [p, y] of [[l, 1], [r, -1]]) if (Math.random() < dt * 80) efekt.at(p[0], T.su.y + .1, p[1], k * y * (2 + Math.random() * 3) + s * v * .35, 2 + Math.random() * v * .07, -s * y * (2 + Math.random() * 3) + k * v * .35, 0xe4f3f2, .5, .65, 1.8, .5, 9);
    }
    if (c.disari && v > 8 && Math.random() < dt * 60) efekt.at(...(Math.random() > .5 ? [l[0], c.gy + .2, l[1]] : [r[0], c.gy + .2, r[1]]), (Math.random() - .5) * 3, 1.6, (Math.random() - .5) * 3, tz, 1.1, .9, 2.4, .5);
    if (c.carp > 0) { if (c.ben && durum !== 'menu') { Ses.carp(c.carp); if (!azHareket) sarsinti = Math.min(1, sarsinti + c.carp * .03); }
      for (let i = 0; i < Math.min(14, c.carp); i++) efekt.at(c.x + (Math.random() - .5) * 2, c.gy + .6, c.z + (Math.random() - .5) * 2, (Math.random() - .5) * 12 + s * c.sp * .6, Math.random() * 6, (Math.random() - .5) * 12 + k * c.sp * .6, 0xffc85a, .16, .5, 0, 1, 16); c.carp = 0; }
    if (c.pedSes) { if (c.ben && durum !== 'menu') { Ses.ped(); not('Hız şeridi!', 700); } c.pedSes = 0; }
  }
  if (!dura) efekt.adim(dt);
}
const HD = new THREE.Vector3();
function kamera(dt) {
  const c = ben, v = Math.abs(c.sp), taban = 62; let fov = taban;
  if (durum === 'menu' || durum === 'bitti') {
    izle += dt; const a = izle * (azHareket ? 0 : .17) + 2.4 + c.h * .0, r = durum === 'menu' ? 8.2 : 9.5; HD.set(c.x + Math.sin(a) * r, c.gy + 2.5 + Math.sin(izle * .21) * .8, c.z + Math.cos(a) * r); // araç çevresinde süzülür
    const p = { i: c.i, x: HD.x, z: HD.z, s: 0, toplam: 0 }; yerBul(T, p); const M = T.w + 4; if (Math.abs(p.d) > M) { const f = Math.sign(p.d) * (Math.abs(p.d) - M); HD.x += p.tz * f; HD.z -= p.tx * f; }
    HD.y = Math.max(HD.y, p.y + 1.1); camP.copy(HD); camB.set(c.x, c.gy + .9, c.z); fov = 50;
  } else {
    const [g, y, b, by] = [[6.6, 2.7, 7, 1.0], [10, 4.4, 8, 1.0], [-.35, 1.32, 20, 1.1]][ayar.kam], hedef = ayar.kam === 2 ? c.h : c.h - c.kayma * .55;
    camYon = camIlk || ayar.kam === 2 ? hedef : camYon + sar(hedef - camYon) * (1 - Math.exp(-dt * 7)); const u = g + (ayar.kam === 2 ? 0 : (c.nos || c.itis > 0 ? 1.1 : 0) + v * .012); c.uz = camIlk ? u : c.uz + (u - c.uz) * Math.min(1, dt * 4);
    const s = Math.sin(camYon), k = Math.cos(camYon); camP.set(c.x - s * c.uz, c.gy + y - c.egim * c.uz * (s * c.tx + k * c.tz) * .75, c.z - k * c.uz); camB.set(c.x + s * b, c.gy + by + c.egim * b * (s * c.tx + k * c.tz) * .8, c.z + k * b);
    fov = taban + v * .16 + (c.nos || c.itis > 0 ? 9 : 0);
    if (!azHareket) { const q = sarsinti * .35 + (c.nos ? .025 : 0) + (c.disari ? v * .0009 : 0); camP.x += (Math.random() - .5) * q; camP.y += (Math.random() - .5) * q; }
  }
  if (kam.aspect < .8) fov += 12; sarsinti *= Math.exp(-dt * 5); kam.fov = camIlk ? fov : kam.fov + (fov - kam.fov) * Math.min(1, dt * 4); kam.updateProjectionMatrix(); kam.position.copy(camP); kam.lookAt(camB); camIlk = false;
  c.m.g.visible = !(ayar.kam === 2 && (durum === 'yaris' || durum === 'sayim'));
  const g = dunya.gunes, f = 32, sx = c.x + Math.sin(camYon) * (durum === 'menu' ? 0 : f), sz = c.z + Math.cos(camYon) * (durum === 'menu' ? 0 : f); g.target.position.set(Math.round(sx * 4) / 4, c.gy, Math.round(sz * 4) / 4); g.position.copy(g.target.position).addScaledVector(dunya.gyon, 160);
  if (dunya.far) { const s = Math.sin(c.h), k = Math.cos(c.h); dunya.far.position.set(c.x + s * 1.9, c.gy + 1, c.z + k * 1.9); dunya.far.target.position.set(c.x + s * 26, c.gy - .4, c.z + k * 26); }
}
const sahneCiz = () => {
  if (dunya.su) kostikler.ciz(ciz, zaman);
  if (dunya.gece && ayar.ayn && ayar.par && !aynaAskida) { const c = ben; ayna.ciz(dunya.sahne, kam, c.x, c.gy, c.z, -c.egim * c.tx, 1, -c.egim * c.tz, [...dunya.aynasiz, efekt.izler, efekt.nokta, ...A.map(q => q.m.temas)]); } else ayna.kapat();
  const ao = ayar.ao && !aoAskida, sis = ayar.sis && !sisAskida, bol = ayar.bol && !bolAskida;
  ortulme.U.ton.value = ayar.ton; // kapalıyken karşılaştırma için düz kırpma; onu yalnızca birleştirme geçişi yapabilir
  if (ao || sis || bol || !ayar.ton) ortulme.ciz(dunya.sahne, kam, Math.min(170, dunya.S.sis[2] * .3), ao, sis ? U => sisGuncelle(U, dunya, kam, zaman, A) : null, bol ? dunya.S.parla : 0); else ciz.render(dunya.sahne, kam); };
let son = 0, yavas = 0, hizliK = 0;
function dongu(t) {
  requestAnimationFrame(dongu); if (!$('yuk').hidden) return;
  const ham = son ? (t - son) / 1000 : .016; son = t; const dt = Math.min(.05, ham);
  if (!dura) { zaman += dt; const n = Math.ceil(dt * 90); for (let i = 0; i < n; i++) adim(dt / n); }
  if (ham < .2) { yavas = ham > .023 ? yavas + 1 : Math.max(0, yavas - .5); if (yavas > 45 && ayar.ao && !aoAskida && oran <= 1) { aoAskida = true; yavas = 0; } else if (yavas > 45 && ayar.sis && !sisAskida && oran <= 1) { sisAskida = true; yavas = 0; } else if (yavas > 45 && ayar.bol && !bolAskida && oran <= .85) { bolAskida = true; yavas = 0; } else if (yavas > 45 && dunya.gece && ayar.ayn && !aynaAskida && oran <= 1) { aynaAskida = true; yavas = 0; } else if (yavas > 45 && golgeYumusak && oran <= .85) { dunya.gunes.golgeKur(false); yavas = 0; } else if (yavas > 45 && oran > .7) { oran = Math.max(.7, oran * .82); yavas = 0; boyut(); if (oran < 1 && dunya.gunes.shadow.mapSize.x > 1024) { dunya.gunes.shadow.mapSize.set(1024, 1024); dunya.gunes.shadow.map && dunya.gunes.shadow.map.dispose(); dunya.gunes.shadow.map = null; } } }
  gorsel(dt); kamera(dt); dunya.guncelle(zaman, kam); if (!$('hud').hidden) gosterge();
  const c = ben; Ses.motor(c.sp, durum === 'sayim' ? tus.ileri : !c.fren, Math.abs(c.kayma) > .2 && !c.disari ? Math.abs(c.kayma) * .5 : 0, c.nos || c.itis > 0, !dura && (durum === 'yaris' || durum === 'sayim')); Ses.muzik();
  sahneCiz();
}
if (oto) window.__o = { get ben() { return ben; }, get A() { return A; }, get durum() { return durum; }, adim, basla, ayar, kam, sahne: () => dunya.sahne, kostikler, cizici: ciz, ciz: sahneCiz, ortulme, askidan: () => { bolAskida = sisAskida = aoAskida = aynaAskida = false; }, askida: () => aoAskida, bilgi: () => ciz.info.render };
addEventListener('resize', boyut);
requestAnimationFrame(() => setTimeout(() => { yarisKur(true); menuCiz(); boyut(); $('yuk').hidden = true; requestAnimationFrame(dongu); }, 30));
}
