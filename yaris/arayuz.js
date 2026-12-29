// Arayüz: bütün ekranlar, gösterge, dokunmatik. Oyun mantığı Kariyer'de, sürüş Oyun'dadır; bu dosya ikisini DOM'a bağlar.
const Arayuz = (() => {
  const $ = (s, k = document) => k.querySelector(s), kok = document.getElementById('kok');
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, al = f => { try { return f(); } catch { return undefined; } };
  // Bir motor dosyası yüklenemediyse const hiç tanımlanmaz; typeof bile hata verebilir
  const motor = al(() => Oyun), girdi = al(() => Girdi), kalite = al(() => Kalite), garaj = al(() => Garaj), ses = al(() => Ses), pistveri = al(() => PISTVERI) || {};
  const iller = ILLER, harita = HARITAYOL, bolgeler = BOLGELER.slice().sort((a, b) => a.sira - b.sira), araclar = garaj ? garaj.ARACLAR : [];
  const K = Kariyer.kur({ iller, bolgeler, araclar, harita });
  const kopru = window.Kopru, dokunmatikVar = matchMedia('(pointer:coarse)').matches, azIstek = matchMedia('(prefers-reduced-motion:reduce)');
  const SURUM = al(() => kopru.surum()) || '1.0.0';

  /* ---------- Yazı ve simge ---------- */
  const sayi = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.'), kacis = m => String(m).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const sure = t => { const h = Math.round(t * 100); return `${Math.floor(h / 6000)}:${String(Math.floor(h / 100) % 60).padStart(2, '0')}.${String(h % 100).padStart(2, '0')}`; };
  const pl = p => String(p).padStart(2, '0'), plaka = p => `<span class="plaka">${pl(p)}</span>`, renkKodu = r => typeof r === 'number' ? '#' + r.toString(16).padStart(6, '0') : r;
  const duzle = m => m.toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i' })[c]);
  const YOL = {
    geri: 'M15 5l-7 7 7 7', ileri: 'M9 5l7 7-7 7', kapat: 'M6 6l12 12M18 6L6 18', ara: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20', harita: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
    garaj: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10', gun: 'M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.500 3v5M12 13v4M10 15h4', damga: 'M5 3h14v18H5zM12 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM9 18h6',
    ayar: 'M4 7h9M18 7h2M4 17h3M12 17h8M15.500 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM9.500 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', kilit: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', dur: 'M8 5v14M16 5v14', ev: 'M4 11l8-7 8 7M6.500 9.500V20h11V9.500',
  };
  const DOLU = { yildiz: 'M12 2.200l3 6.300 6.900.9-5 4.800 1.200 6.800-6.100-3.300L5.900 21l1.200-6.800-5-4.800L9 8.500z', akce: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3.200a6.800 6.800 0 1 1 0 13.600 6.800 6.800 0 0 1 0-13.600zm0 2.800L8.500 12l3.500 4 3.500-4z' };
  const ik = a => DOLU[a] ? `<svg class="ik dolgu" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${DOLU[a]}"/></svg>` : `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${YOL[a]}"/></svg>`;
  const yildizlar = (n, gel) => `<span class="yildiz" role="img" aria-label="3 üzerinden ${n} yıldız">${[0, 1, 2].map(i => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${i < n ? gel ? 'gel' : '' : 'bosy'}"${gel ? ` style="animation-delay:${.25 + i * .22}s"` : ''}><path fill="currentColor" d="${DOLU.yildiz}"/></svg>`).join('')}</span>`;
  const fiyat = n => `${sayi(n)}${ik('akce')}`;
  const kese = () => `<div class="kese"><span class="akce" aria-label="${K.para} akçe">${ik('akce')}${sayi(K.para)}</span><span class="yz" aria-label="${K.yildizlar()} yıldız">${ik('yildiz')}${K.yildizlar()}</span></div>`;
  const dugme = (is, ic, sinif = 'dug', ek = '') => `<button class="${sinif}" data-is="${is}" ${ek}>${ic}</button>`;
  const simge = (is, ad, i) => dugme(is, ik(i), 'simge', `aria-label="${ad}"`);
  const ust = (baslik, sag = kese()) => `<div class="ust">${simge('geri', 'Geri', 'geri')}<h2>${baslik}</h2>${sag}</div>`;
  const bolum = (is, secili, secenek, ad) => `<div class="bolum" role="group" aria-label="${ad}">${secenek.map(([v, y]) => `<button data-is="${is}:${v}" aria-pressed="${String(v) === String(secili)}">${y}</button>`).join('')}</div>`;

  const MOD = { yaris: ['Yarış', 'Altı araç, ilk sen geç'], eleme: ['Eleme', 'Her yarım turda sonuncu elenir'], zaman: ['Zaman', 'Tek başına, en iyi turun için'], drift: ['Drift', 'Süre bitmeden puan topla'] };
  const ZORLUK = ['Rahat', 'Dengeli', 'Çetin'], VAKIT = { safak: 'Şafak', gunduz: 'Gündüz', aksam: 'Akşam', gece: 'Gece' }, HAVA = { acik: 'açık', bulutlu: 'bulutlu', sis: 'sisli', yagmur: 'yağmurlu', kar: 'karlı' };
  const PARCA = { motor: ['Motor', 'Hız ve ivme'], lastik: ['Lastik', 'Virajda tutuş'], nitro: ['Nitro', 'Daha uzun itiş'] };

  /* ---------- Pist çizimi ---------- */
  const pistler = {};
  function pistBil(p) {
    if (pistler[p]) return pistler[p]; const v = pistveri[K.il(p).id] || [[0, 0], [100, 0], [100, 60], [0, 60]], n = v.length, N = []; let L = 0;
    for (let i = 0; i < n * 8; i++) { const j = Math.floor(i / 8), t = i % 8 / 8, q = [-1, 0, 1, 2].map(o => v[(j + o + n) % n]), f = o => .5 * (2 * q[1][o] + (q[2][o] - q[0][o]) * t + (2 * q[0][o] - 5 * q[1][o] + 4 * q[2][o] - q[3][o]) * t * t + (3 * q[1][o] - q[0][o] - 3 * q[2][o] + q[3][o]) * t * t * t); N.push([f(0), f(1)]); }
    N.forEach((a, i) => { const b = N[(i + 1) % N.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); });
    const xs = N.map(a => a[0]), zs = N.map(a => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), o = Math.min(108 / (x1 - x0), 80 / (z1 - z0)), dx = 60 - (x0 + x1) / 2 * o, dz = 46 - (z0 + z1) / 2 * o;
    return pistler[p] = { L, yol: 'M' + N.map(a => `${(a[0] * o + dx).toFixed(1)} ${(a[1] * o + dz).toFixed(1)}`).join('L') + 'Z', bx: (v[0][0] * o + dx).toFixed(1), bz: (v[0][1] * o + dz).toFixed(1) };
  }
  const pistSvg = p => { const b = pistBil(p); return `<svg viewBox="0 0 120 92" role="img" aria-label="Pist çizimi"><path d="${b.yol}" stroke="#0d2360" stroke-width="7"/><path d="${b.yol}" stroke="#fbf6ea" stroke-width="1.2" stroke-dasharray="4 4"/><path d="M${b.bx} ${b.bz - 6}v12" stroke="#ef4a32" stroke-width="4"/></svg>`; };

  /* ---------- Damga ---------- */
  function damga(p, y) {
    const i = K.il(p), ad = i.ad.toLocaleUpperCase('tr'), b = ad.length > 11 ? 11 : ad.length > 8 ? 13.5 : 16;
    if (!y) return `<svg class="damga yok" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" stroke-width="1.8" stroke-dasharray="4 5"/><text x="50" y="${K.ilAcik(p) ? 60 : 60}" font-size="30">${pl(p)}</text></svg>`;
    return `<svg class="damga${y === 3 ? ' altin' : ''}" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${(p * 37) % 17 - 8} 50 50)"><circle cx="50" cy="50" r="46" stroke-width="3"/><circle cx="50" cy="50" r="41" stroke-width="1.2"/><text x="50" y="45" font-size="32">${pl(p)}</text><path d="M10 51h80M10 68h80" stroke="currentColor" stroke-width="1.5"/><text x="50" y="${59.5 + b * .35}" font-size="${b}"${ad.length > 11 ? ' textLength="72" lengthAdjust="spacingAndGlyphs"' : ''}>${ad}</text>${[0, 1, 2].slice(0, y).map(q => `<path transform="translate(${50 - y * 6.500 + q * 13} 72) scale(.54)" fill="currentColor" d="${DOLU.yildiz}"/>`).join('')}</g></svg>`;
  }

  /* ---------- Ekran yönetimi ---------- */
  let yigin = [], ekranEl = null, haritaEl = null; const CIZ = {}, KAPAT = {};
  const simdi = () => yigin[yigin.length - 1] || { ad: '' };
  const tuval = v => { const c = document.getElementById('c'); if (c) c.style.visibility = v ? '' : 'hidden'; if (motor && motor.uyu) motor.uyu(!v); };
  function goster(html, ad, sinif = '') { if (ekranEl) ekranEl.remove(); ekranEl = null; haritaEl = null; if (!html) return null; const e = document.createElement('section'); e.className = 'ekran ' + sinif; e.id = 'e-' + ad; e.innerHTML = html; kok.appendChild(e); return ekranEl = e; }
  function ac(ad, v = {}, yerine = false) { const o = simdi().ad; if (KAPAT[o]) KAPAT[o](); if (yerine) yigin.pop(); yigin.push({ ad, v }); CIZ[ad](v); ustOdak(); }
  function ciz() { const s = simdi(), k = ekranEl && $('[data-kay]', ekranEl), y = k ? k.scrollTop : 0, o = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.is : 0; CIZ[s.ad](s.v); const k2 = ekranEl && $('[data-kay]', ekranEl); if (k2) k2.scrollTop = y; if (o) { const b = [...document.querySelectorAll('[data-is]')].find(q => q.dataset.is === o); if (b) b.focus({ preventScroll: true }); } }
  function don() { if (yigin.length < 2) return false; const o = yigin.pop().ad; if (KAPAT[o]) KAPAT[o](); CIZ[simdi().ad](simdi().v); ustOdak(); return true; }
  function evine() { const o = simdi().ad; if (KAPAT[o]) KAPAT[o](); yigin = [{ ad: 'ana', v: {} }]; CIZ.ana({}); ustOdak(); }
  const ustOdak = () => { if (!dokunmatikVar && ekranEl) { const b = $('.ana:not(:disabled)', ekranEl) || $('button', ekranEl); if (b) b.focus({ preventScroll: true }); } };

  // Vitrin isteği seyreltilir: hızlı araç geçişinde yalnız sonuncu yüklenir
  let vitZ = 0, vitAn = ''; const vit = (arac = K.k.arac, renk = K.renkAl(arac), kay = [0, 0]) => {
    if (!motor) return; al(() => motor.kaydir(kay[0], kay[1])); const p = K.k.son || K.k.ev || 50, g = motor.gosterge && motor.gosterge.durum, an = [arac, renk].join(); if (g === 'vitrin' && an === vitAn) return; vitAn = an; clearTimeout(vitZ);
    vitZ = setTimeout(() => { const s = Promise.resolve(motor.vitrin({ plaka: g === 'vitrin' || g === 'bitti' ? undefined : p, arac, renk, seviyeler: K.seviye(arac), no: pl(K.k.ev || 34) })); s.catch(e => console.error(e)); }, 60);
  };
  const panoKay = (q, yon) => [yon * $(q).offsetWidth / innerWidth / 2, .02]; // aracı panelden artan alanın ortasına alır
  const dikey = () => innerHeight > innerWidth && innerWidth <= 700;

  /* ---------- Ana ekran ---------- */
  CIZ.ana = () => {
    tuval(true); const p = K.siradaki(), i = K.il(p), a = araclar.find(q => q.id === K.k.arac), g = K.gunluk();
    goster(`<div class="pano"><div class="zemin"><i></i><i></i><i></i><i></i></div><h1>Anadolu<br> Rallisi</h1>
      ${dugme('hizli:' + p, `<b>Yarış</b><span>Sıradaki: ${pl(p)}<span>${i.ad}</span></span>`, 'ana yaris')}
      <div class="dortlu">${[['harita', 'Harita', 'harita'], ['garaj', 'Garaj', 'garaj'], ['gunluk', 'Günlük', 'gun', !g.yapildi], ['pasaport', 'Pasaport', 'damga']].map(([is, ad, s, n]) => dugme('ac:' + is, ik(s) + ad, n ? 'nokta' : '')).join('')}</div></div>
      <div class="sagust">${kese()}${simge('ac:ayar', 'Ayarlar', 'ayar')}</div>
      <p class="aracad"><b>${a ? a.ad : ''}</b>${K.damga()} / 81 il</p>`, 'ana');
    vit(undefined, undefined, dikey() ? [0, -.2] : panoKay('#e-ana .pano', 1));
  };

  /* ---------- Türkiye haritası ---------- */
  const M = { x: 0, y: 0, s: 1, en: 1, sec: 0, W: 0, H: 0 };
  const durumSinif = p => { const y = K.ilKaydi(p).y; return y ? 'y' + y : K.ilAcik(p) ? '' : 'k'; };
  function haritaSvg(ev) {
    const v = harita.viewBox; let s = `<svg class="tr" viewBox="${v.join(' ')}" role="img" aria-label="Türkiye haritası">`;
    for (const i of iller) { const h = harita.iller[i.plaka]; s += `<g data-p="${i.plaka}" class="${ev ? '' : durumSinif(i.plaka)}"><path d="${h.yol}"/><text x="${h.x}" y="${h.y}" dy=".35em">${pl(i.plaka)}</text><text class="ad" x="${h.x}" y="${h.y}" dy="1.35em">${i.ad}</text></g>`; }
    return s + '<path class="igne" d=""/></svg>';
  }
  CIZ.harita = v => {
    tuval(false); M.sec = 0; const ev = v.ev, d = b => K.bolgeDurumu(b.id);
    haritaEl = goster(`<div id="alan">${haritaSvg(ev)}</div>${ev ? '<div class="ust" style="grid-template-columns:minmax(0,1fr) auto"><h2 style="padding-left:.7rem">Memleketin neresi?</h2>' : `<div class="ust">${simge('geri', 'Geri', 'geri')}<h2>${v.p || v.b ? '' : 'Türkiye'}</h2>`}<div class="sagduz">${simge('ara', 'İl ara', 'ara')}${ev ? '' : kese()}</div></div>
      ${ev ? '' : '<div class="lejant"><span><i style="background:#3565da"></i>Açık</span><span><i style="background:#157f8b"></i>1 yıldız</span><span><i style="background:#25c2cf"></i>2 yıldız</span><span><i style="background:#fbf6ea"></i>3 yıldız</span><span><i style="background:#142c70;box-shadow:0 0 0 1px #8ea3e2"></i>Kilitli</span></div>'}
      <div class="serbest"><button data-is="bolge:" aria-pressed="${!v.b}">Türkiye<small>${ev ? '81 il' : K.damga() + ' / 81'}</small></button>${bolgeler.map(b => { const q = d(b); return `<button data-is="bolge:${b.id}" aria-pressed="${v.b === b.id}">${b.ad}<small>${ev ? q.il + ' il' : q.acik ? `${q.damga} / ${q.il}` : `${q.esik} yıldızda açılır`}</small></button>`; }).join('')}</div>`, 'harita');
    olcHarita(); hareket($('#alan', haritaEl)); const sr = v.ev ? 0 : K.siradaki(), h = harita.iller[sr]; if (h) { $('.igne', haritaEl).dataset.p = sr; }
    if (v.p) kart(v.p, true); else if (v.b) odakBolge(v.b, true); else odakTum(true);
  };
  KAPAT.harita = () => { M.sec = 0; };
  function olcHarita() { const v = harita.viewBox; M.W = innerWidth; M.H = innerHeight; M.en = Math.min(M.W / v[2], M.H / v[3]); const s = $('.tr', haritaEl); s.style.width = v[2] + 'px'; s.style.height = v[3] + 'px'; }
  function uygula(ucus) {
    const a = $('#alan', haritaEl), t = $('.tr', a), v = harita.viewBox; M.s = kis(M.s, M.en * .5, 9); const w = v[2] * M.s, h = v[3] * M.s, px = M.W * .45, py = M.H * .45; M.x = kis(M.x, px - w, M.W - px); M.y = kis(M.y, py - h, M.H - py);
    a.classList.toggle('ucus', !!ucus); t.style.transform = `translate(${M.x}px,${M.y}px) scale(${M.s})`; if (ucus) { clearTimeout(M.z); M.z = setTimeout(() => { a.classList.remove('ucus'); }, 420); }
    // Yazı ve çizgi ekranda sabit boyda kalır; kaydırırken yazılmaz
    if (Math.abs((M.os || 0) - M.s) > .01 || M.oe !== haritaEl) { M.os = M.s; M.oe = haritaEl; const f = parseFloat(getComputedStyle(document.documentElement).fontSize); t.style.setProperty('--f', kis(f * .62 + M.s * 3.2, 9, f * 1.35) / M.s + 'px'); t.style.setProperty('--c', kis(.7 + M.s * .3, .8, 2) / M.s); t.classList.toggle('adli', M.s > 1.75);
      const g = $('.igne', t), q = harita.iller[g.dataset.p]; if (q) { const b = 1 / M.s; g.setAttribute('d', `M${q.x} ${q.y - 9 * b}l${-7 * b} ${-13 * b}a${7.6 * b} ${7.6 * b} 0 1 1 ${14 * b} 0z`); } }
  }
  const alanSag = () => haritaEl.classList.contains('kartli') && !dikey() ? Math.min(27 * parseFloat(getComputedStyle(document.documentElement).fontSize), M.W * .6) : 0;
  function odak(x0, y0, x1, y1, en, aninda) { const v = harita.viewBox, sg = alanSag(), alt = haritaEl.classList.contains('kartli') ? dikey() ? M.H * .7 : 0 : 60, w = M.W - sg - 40, h = M.H - alt - 70; M.s = Math.min(w / (x1 - x0), h / (y1 - y0), en); M.x = 20 + w / 2 - ((x0 + x1) / 2 - v[0]) * M.s; M.y = 58 + h / 2 - ((y0 + y1) / 2 - v[1]) * M.s; uygula(!aninda); }
  const odakTum = a => { const v = harita.viewBox; odak(v[0], v[1], v[0] + v[2], v[1] + v[3], 9, a); };
  function odakBolge(b, a) { let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const i of iller) if (i.bolge === b) { const h = harita.iller[i.plaka]; x0 = Math.min(x0, h.x - h.r * 1.6); x1 = Math.max(x1, h.x + h.r * 1.6); y0 = Math.min(y0, h.y - h.r * 1.4); y1 = Math.max(y1, h.y + h.r * 1.4); } odak(x0, y0, x1, y1, 5, a); }
  const enYakin = (x, y, en) => { const v = harita.viewBox, X = (x - M.x) / M.s + v[0], Y = (y - M.y) / M.s + v[1]; let e = 0, m = en / M.s; for (const p in harita.iller) { const h = harita.iller[p], u = Math.hypot(h.x - X, h.y - Y); if (u < m) { m = u; e = +p; } } return e; };
  let haritaDok = -1e9; // parmağın altında açılan kart, aynı dokunuşun tıklamasını almasın
  function hareket(a) { // sürükle, çimdikle, tekerlek, dokun
    const pt = new Map(); let bas = null, orta = null, uz = 0, kaydi = false;
    const olc = () => { const l = [...pt.values()]; return l.length > 1 ? [(l[0].x + l[1].x) / 2, (l[0].y + l[1].y) / 2, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y)] : [l[0].x, l[0].y, 0]; };
    const buyut = (x, y, k) => { const s = kis(M.s * k, M.en * .5, 9); k = s / M.s; M.x = x - (x - M.x) * k; M.y = y - (y - M.y) * k; M.s = s; };
    let bek = 0; const iste = () => { if (!bek) bek = requestAnimationFrame(() => { bek = 0; if (haritaEl) uygula(); }); };
    a.addEventListener('pointerdown', e => { a.setPointerCapture(e.pointerId); pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pt.size === 1) { bas = { x: e.clientX, y: e.clientY, t: e.target, z: e.timeStamp }; kaydi = false; } else kaydi = true; [orta, , uz] = [olc(), 0, olc()[2]]; a.classList.add('oynar'); });
    a.addEventListener('pointermove', e => { const q = pt.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY; if (!kaydi && Math.hypot(q.x - bas.x, q.y - bas.y) < 9) return; if (!kaydi) { kaydi = true; orta = olc(); return; } const o = olc(); M.x += o[0] - orta[0]; M.y += o[1] - orta[1]; if (uz && o[2]) buyut(o[0], o[1], o[2] / uz); uz = o[2]; orta = o; iste(); });
    const birak = e => { if (!pt.delete(e.pointerId)) return; if (pt.size) { orta = olc(); uz = 0; return; } a.classList.remove('oynar'); if (kaydi || e.type !== 'pointerup') return; haritaDok = e.timeStamp; const g = bas.t.closest && bas.t.closest('g[data-p]'), p = g ? +g.dataset.p : enYakin(e.clientX, e.clientY, 34); if (p) { tik(); ilSec(p); } else if (M.sec) kartKapat(); };
    a.addEventListener('pointerup', birak); a.addEventListener('pointercancel', birak);
    a.addEventListener('wheel', e => { e.preventDefault(); buyut(e.clientX, e.clientY, Math.exp(-e.deltaY * .0016)); iste(); }, { passive: false });
  }
  function ilSec(p) { if (simdi().v.ev) return kart(p); simdi().v.p = p; kart(p); }

  /* ---------- İl kartı ---------- */
  let kMod = '', kZor = 1;
  const enIyi = (p, m) => { const r = K.ilKaydi(p)[m]; if (!r) return 'henüz yok'; if (m === 'zaman') return 'tur ' + sure(r.t); if (m === 'drift') return sayi(r.p || 0) + ' puan'; return [r.s ? r.s + '. sıra' : '', r.t ? sure(r.t) : ''].filter(Boolean).join(', '); };
  function hedefYaz(p, m, z) {
    if (m === 'yaris' || m === 'eleme') return [3, 2, 1].map((s, i) => `<span>${yildizlar(i + 1)}${s}. sıra</span>`).join(''); const h = motor && motor.hedefler && al(() => motor.hedefler(p, m, z)); if (!h) return '';
    return [2, 1, 0].map((q, i) => `<span>${yildizlar(i + 1)}${m === 'zaman' ? i ? sure(h[q]) : 'Bitir' : sayi(h[q])}</span>`).join('');
  }
  function kart(p, aninda) {
    const e = haritaEl; if (!e) return; const ev = simdi().v.ev, i = K.il(p), r = K.ilKaydi(p), acik = ev || K.ilAcik(p); if (!kMod) kMod = K.ayar.mod; kZor = K.ayar.zorluk;
    e.querySelectorAll('.sec').forEach(q => q.classList.remove('sec')); $(`[data-p="${p}"]`, e).classList.add('sec'); M.sec = p; const ilk = !e.classList.contains('kartli'); e.classList.add('kartli'); const h2 = $('.ust h2', e); if (h2 && !ev) h2.textContent = '';
    let k = $('#kart', e); const y = k ? $('.kay', k).scrollTop : 0, ayni = k && +k.dataset.il === p; if (!k) { k = document.createElement('aside'); k.id = 'kart'; k.className = 'defter'; e.appendChild(k); } k.dataset.il = p;
    k.innerHTML = `<header>${plaka(p)}<div><h2 style="${i.ad.length > 10 ? 'font-size:1.75rem' : ''}">${i.ad}</h2><p>${i.alt}</p></div>${simge('kartkapat', 'Kapat', 'kapat')}</header>
      <div class="kay"><div class="ic"><div class="pistbil">${pistSvg(p)}<dl class="kunye"><dt>Simge</dt><dd>${i.simge}</dd><dt>Pist</dt><dd>${(pistBil(p).L / 1000).toFixed(1).replace('.', ',')} km, ${i.tur} tur</dd><dt>Hava</dt><dd>${VAKIT[i.vakit]}, ${HAVA[i.hava]}</dd>${ev ? '' : `<dt>Rekor</dt><dd>${enIyi(p, kMod)}</dd>`}</dl></div>
      ${ev ? `<p>${i.bilgi}</p><p class="kilitli">Aracının kapısında ${pl(p)} yazacak. Bu ilin pisti hep açık olacak.</p>` : acik ? `${bolum('mod', kMod, Object.keys(MOD).map(m => [m, MOD[m][0]]), 'Yarış türü')}${bolum('zor', kZor, ZORLUK.map((z, n) => [n, z]), 'Rakip seviyesi')}<p class="modac">${MOD[kMod][1]}.</p><div class="hedef" id="hedef">${kMod === 'zaman' || kMod === 'drift' ? '<span>Hedefler hesaplanıyor</span>' : hedefYaz(p, kMod)}</div><p>${i.bilgi}</p>`
      : `<p class="kilitli">${Kariyer.BOLGE[i.bolge]} ${K.bolgeEsigi(i.bolge)} yıldızda açılıyor. Sende ${K.yildizlar()} yıldız var.</p><p>${i.bilgi}</p>`}</div></div>
      <footer>${ev ? `<p>Sonradan değiştirebilirsin</p>${dugme('evsec:' + p, 'Burası', 'ana')}` : acik ? `<p>${yildizlar(r.y)}<b>${fiyat(K.enOdul(p, kMod, kZor))}</b></p>${dugme('basla:' + p, 'Başla', 'ana')}` : `<p>Yıldız kazandıkça yol açılır</p>${dugme('git:' + K.siradaki(), 'Sıradaki pist', 'ana')}`}</footer>`;
    if (ayni) $('.kay', k).scrollTop = y; if (!ev && acik && (kMod === 'zaman' || kMod === 'drift')) { const m = kMod, z = kZor; setTimeout(() => { const q = $('#hedef'); if (q && M.sec === p && kMod === m && kZor === z) q.innerHTML = hedefYaz(p, m, z); }, 40); }
    if (ilk || !ayni) { const h = harita.iller[p], u = Math.max(h.r * 3.4, 62); odak(h.x - u, h.y - u, h.x + u, h.y + u, 4, aninda); }
  }
  function kartKapat() { if (!haritaEl) return; const k = $('#kart', haritaEl); if (k) k.remove(); haritaEl.classList.remove('kartli'); haritaEl.querySelectorAll('.sec').forEach(q => q.classList.remove('sec')); M.sec = 0; delete simdi().v.p; const h = $('.ust h2', haritaEl); if (h && !simdi().v.ev) h.textContent = 'Türkiye'; }
  function ara() {
    const e = document.createElement('div'); e.id = 'ara'; e.innerHTML = `<div class="kutu">${simge('arakapat', 'Aramayı kapat', 'geri')}<input type="search" placeholder="İl adı ya da plaka" aria-label="İl ara" autocomplete="off" enterkeyhint="search"></div><div class="kay liste"></div>`; haritaEl.appendChild(e);
    const g = $('input', e), l = $('.liste', e), yaz = () => { const m = duzle(g.value.trim()); l.innerHTML = iller.filter(i => !m || duzle(i.ad).includes(m) || pl(i.plaka).startsWith(m) || String(i.plaka) === m || duzle(Kariyer.BOLGE[i.bolge]).startsWith(m)).map(i => `<button data-is="bul:${i.plaka}">${plaka(i.plaka)}<span>${i.ad}<small>${Kariyer.BOLGE[i.bolge]}</small></span>${simdi().v.ev ? '' : K.ilAcik(i.plaka) ? yildizlar(K.ilKaydi(i.plaka).y) : ik('kilit')}</button>`).join('') || '<p>Bu adla bir il yok.</p>'; };
    g.addEventListener('input', yaz); g.addEventListener('keydown', o => { if (o.key === 'Enter') { const b = $('button', l); if (b) b.click(); } }); yaz(); if (!dokunmatikVar) g.focus();
  }

  /* ---------- Garaj ---------- */
  let gz = { id: '', sekme: 'yukselt' };
  const CUBUK = [['Hız', 'vmax', 54, 71], ['İvme', 'ivme', .82, 1.31], ['Tutuş', 'tutus', .88, 1.21], ['Nitro', 'nitro', .74, 1.41]];
  CIZ.garaj = v => {
    tuval(true); gz.id = araclar.some(a => a.id === gz.id) && !v.ilk ? gz.id : K.k.arac; v.ilk = 0; const a = araclar.find(q => q.id === gz.id), n = araclar.indexOf(a), var_ = !!K.k.araclar[a.id], sv = K.seviye(a.id), f0 = garaj.fizik(a.id, {}), f1 = garaj.fizik(a.id, sv), sk = var_ ? gz.sekme : 'yukselt';
    const cubuk = `<div class="cubuklar">${CUBUK.map(([ad, k, x, y]) => { const o = q => kis((q[k] - x) / (y - x), .04, 1).toFixed(3); return `<div class="cubuk"><span>${ad}</span><div><u style="transform:scaleX(${o(f1)})"></u><i style="transform:scaleX(${o(f0)})"></i></div></div>`; }).join('')}</div>`;
    const yuk = `<ul class="yuk">${Kariyer.PARCALAR.map(p => { const f = K.yukseltmeFiyati(a.id, p); return `<li><div><b>${PARCA[p][0]}</b><small>${PARCA[p][1]}</small><div class="kademe" role="img" aria-label="5 üzerinden ${sv[p]}">${[0, 1, 2, 3, 4].map(q => `<i class="${q < sv[p] ? 'var' : ''}"></i>`).join('')}</div></div>${f ? dugme('yukselt:' + p, fiyat(f), 'fiyat', `aria-label="${PARCA[p][0]} yükselt, ${f} akçe" ${K.para < f ? 'disabled' : ''}`) : '<b>Tamam</b>'}</li>`; }).join('')}</ul>`;
    const renk = `<div class="renkler" role="group" aria-label="Araç rengi">${a.renkler.map((r, q) => `<button data-is="renk:${r}" style="--r:${renkKodu(r)}" aria-label="Renk ${q + 1}" aria-pressed="${r === K.renkAl(a.id)}"></button>`).join('')}</div>`;
    goster(`<div class="sol"><div class="ust" >${simge('geri', 'Geri', 'geri')}<h2>Garaj</h2>${kese()}</div>${dugme('arac:-1', ik('geri'), 'ok o1', 'aria-label="Önceki araç"')}${dugme('arac:1', ik('ileri'), 'ok o2', 'aria-label="Sonraki araç"')}
      <div class="kim"><h3><span class="sinif">${a.sinif}</span>${a.ad} <small>${n + 1}/${araclar.length}</small></h3>${dikey() ? '' : `<p>${a.aciklama}</p>`}</div></div>
      <div class="pano">${var_ ? bolum('sekme', sk, [['yukselt', 'Yükselt'], ['ozellik', 'Özellik'], ['renk', 'Renk']], 'Garaj bölümü') : '<div></div>'}<div class="kay" data-kay>${var_ ? sk === 'renk' ? renk : sk === 'ozellik' ? cubuk : yuk : cubuk}</div>
      ${!var_ ? K.para >= a.fiyat ? dugme('al:' + a.id, `Satın al ${sayi(a.fiyat)}`, 'ana') : dugme('', `${sayi(a.fiyat - K.para)} akçe daha gerek`, 'ana', 'disabled') : K.k.arac === a.id ? dugme('geri', 'Bu araçla devam', 'ana') : dugme('sec:' + a.id, 'Bu aracı seç', 'ana')}</div>`, 'garaj');
    vit(a.id, K.renkAl(a.id), dikey() ? [0, -.24] : panoKay('#e-garaj .pano', -1));
  };

  /* ---------- Günlük yarış ---------- */
  CIZ.gunluk = () => {
    tuval(false); const g = K.gunluk(), i = K.il(g.plaka), n = g.seri % 7 + (g.yapildi && g.seri % 7 === 0 && g.seri ? 7 : 0), D = Kariyer.DENGE;
    goster(`${ust('Günlük yarış')}<div class="ikili"><div class="gun-sol kay">${plaka(g.plaka)}<div><h3>${i.ad}</h3><p>${i.alt}</p></div><p><b>${MOD[g.mod][0]}</b>, ${ZORLUK[g.zorluk].toLocaleLowerCase('tr')} rakipler. ${g.mod === 'zaman' ? 'Bitirmen yeter.' : 'En az bir yıldız al.'} Her gece yarısı yeni il gelir.</p></div>
      <div class="gun-sag"><ol class="haftalik" aria-label="Seri ödülleri">${[1, 2, 3, 4, 5, 6, 7].map(q => `<li class="${q <= n ? 'oldu' : q === n + 1 && !g.yapildi ? 'bugun' : ''}"><small>${q}. gün</small>${sayi(D.gunluk + D.seri * (Math.min(D.enSeri, q + Math.max(0, g.seri - n)) - 1))}</li>`).join('')}</ol>
      <p>${g.yapildi ? `Bugünkü ödülü aldın. Serin ${g.seri} gün.` : g.seri ? `Serin ${g.seri} gün. Bugün de tamamla, sürsün.` : 'Üst üste her gün ödül büyür.'}</p>${dugme('gunbasla', g.yapildi ? 'Yeniden yarış' : 'Yarış', 'ana')}</div></div>`, 'gunluk', 'dolu');
  };

  /* ---------- Pasaport ve başarımlar ---------- */
  CIZ.pasaport = v => {
    tuval(false); const s = v.s || 'damga', b = K.basarimlar(), t = b.filter(q => q.tamam).length;
    goster(`${ust('Pasaport')}<div class="sekmeli">${bolum('pas', s, [['damga', `İl damgaları ${K.damga()} / 81`], ['basarim', `Başarımlar ${t} / ${b.length}`]], 'Pasaport bölümü')}${s === 'damga'
      ? `<div class="damgalar kay defter" data-kay>${bolgeler.map(q => { const d = K.bolgeDurumu(q.id); return `<h3>${q.ad}<span>${d.damga} / ${d.il}</span></h3><div class="izgara">${iller.filter(i => i.bolge === q.id).map(i => `<button data-is="git:${i.plaka}" aria-label="${i.ad}, ${K.ilKaydi(i.plaka).y} yıldız">${damga(i.plaka, K.ilKaydi(i.plaka).y)}</button>`).join('')}</div>`; }).join('')}</div>`
      : `<ul class="basarimlar kay" data-kay>${b.sort((x, y) => y.tamam - x.tamam || y.deger / y.hedef - x.deger / x.hedef).map(q => `<li class="${q.tamam ? 'tamam' : ''}"><div><b>${q.ad}</b><p>${q.ac}</p></div>${q.tamam ? '<b>Tamam</b>' : `<span class="odul">${fiyat(q.odul)}</span><div class="iler" role="img" aria-label="${q.deger} / ${q.hedef}"><i style="transform:scaleX(${(q.deger / q.hedef).toFixed(3)})"></i></div>`}</li>`).join('')}</ul>`}</div>`, 'pasaport', 'dolu');
  };

  /* ---------- Ayarlar ---------- */
  const AYAR_SEKME = { goruntu: 'Görüntü', surus: 'Sürüş', ses: 'Ses', kayit: 'Kayıt', hakkinda: 'Hakkında' };
  const satir = (ad, ic, ac = '') => `<div class="ay"><div class="et">${ad}${ac ? `<small>${ac}</small>` : ''}</div>${ic}</div>`, anahtar = (k, ad) => `<button class="anah" role="switch" data-is="cevir:${k}" aria-checked="${K.ayar[k]}" aria-label="${ad}"></button>`;
  const surgu = (k, ad, a, b) => `<div class="surgu"><input type="range" min="${a}" max="${b}" step=".05" value="${K.ayar[k]}" data-ayar="${k}" aria-label="${ad}" style="--o:${(K.ayar[k] - a) / (b - a) * 100}%"><output>%${Math.round(K.ayar[k] * 100)}</output></div>`;
  CIZ.ayar = v => {
    if (!v.yarista) tuval(false); const s = v.s || 'goruntu', a = K.ayar, ic = {
      goruntu: () => satir('Görüntü kalitesi', bolum('ayar:kalite', a.kalite, [['oto', 'Oto'], ...((kalite && kalite.ADLAR) || ['Çok düşük', 'Düşük', 'Orta', 'Yüksek', 'Ultra']).map((q, i) => [i, q])], 'Görüntü kalitesi'), a.kalite === 'oto' && kalite ? `Cihazına göre seçildi: ${kalite.ADLAR[kalite.kademe]}` : 'Oto, cihazına en uygun olanı seçer') + satir('Kare hızı sınırı', bolum('ayar:kareSiniri', a.kareSiniri, [30, 60, 90, 120].map(q => [q, q]), 'Kare hızı sınırı'), '30 pili korur') + satir('Kare hızını göster', anahtar('fps', 'Kare hızını göster')) + satir('Hareketi azalt', bolum('ayar:azHareket', a.azHareket, [['oto', 'Cihaza uy'], ['acik', 'Azalt'], ['kapali', 'Normal']], 'Hareketi azalt'), 'Sarsıntı ve geçişleri kapatır'),
      surus: () => satir('Direksiyon', bolum('ayar:kontrol', a.kontrol, [['dugme', 'Düğme'], ['kaydirma', 'Kaydırma'], ['egim', 'Eğim']], 'Direksiyon'), 'Eğimde telefonu direksiyon gibi çevir') + satir('Hassasiyet', surgu('hassas', 'Hassasiyet', .5, 1.5)) + satir('Solak düzeni', anahtar('solak', 'Solak düzeni'), 'Direksiyonu sağa alır') + satir('Hız birimi', bolum('ayar:birim', a.birim, [['km', 'km/sa'], ['mil', 'mil/sa']], 'Hız birimi')) + satir('Titreşim', anahtar('titresim', 'Titreşim')) + (dokunmatikVar ? '' : '<dl class="tuslar"><dt>Yön tuşları, WASD</dt><dd>gaz, fren, direksiyon</dd><dt>Boşluk</dt><dd>virajda drift, nitro doldurur</dd><dt>N, Shift</dt><dd>nitro</dd><dt>C, R, P</dt><dd>kamera, yola dön, duraklat</dd></dl>'),
      ses: () => satir('Müzik', surgu('muzik', 'Müzik', 0, 1)) + satir('Efektler', surgu('efekt', 'Efektler', 0, 1), 'Motor, lastik, çarpma'),
      kayit: () => `<p class="metin">Kaydın yalnız bu cihazda durur. Başka cihaza taşımak için metni kopyala, orada yapıştır. Hayalet turlar taşınmaz.</p><textarea id="aktar" spellcheck="false" aria-label="Kayıt metni" placeholder="Kayıt metnini buraya yapıştır"></textarea><div class="dugler">${dugme('disa', 'Kaydımı kopyala')}${dugme('ice', 'Metni yükle')}${kopru && kopru.paylas ? dugme('paylas', 'Paylaş') : ''}</div>${satir('Memleket', dugme('evdegis', K.k.ev ? `${pl(K.k.ev)} ${K.il(K.k.ev).ad}` : 'Seç'), 'Kapı numaran ve hep açık pistin')}${satir('Sürüş öğretimi', dugme('ogret', 'Yeniden göster'))}${satir('Kaydı sıfırla', dugme('sifirla', 'Her şeyi sil', 'dug cizgi'), 'Para, araçlar, yıldızlar ve rekorlar silinir')}`,
      hakkinda: () => `<div class="metin"><h3>Anadolu Rallisi ${kacis(SURUM)}</h3><p>81 ilin yollarında geçen, çevrimdışı bir yarış oyunu. Araçlar, sürücüler ve pistler kurgudur.</p><p>Yapımcı: Topaç Oyun</p>${kopru && kopru.yildizla ? `<div class="dugler">${dugme('puan', 'Mağazada puan ver')}</div>` : ''}<h3>Gizlilik</h3><p>Oyun kişisel veri toplamaz, internete bağlanmaz, reklam göstermez. İlerlemen cihazında saklanır; kaydı sıfırlayınca ya da uygulamayı kaldırınca cihazdan silinir. Android yedeklemesi açıksa sistem kaydı kendi Google hesabına yedekleyebilir.</p><h3>Lisanslar</h3><p>three.js, MIT lisansı. Türkiye il sınırları turkey-map-react paketinden, MIT lisansı. Saira yazı ailesi, SIL Open Font License 1.1.</p><p class="lisans">three.js: Copyright © 2010-2023 three.js authors
turkey-map-react: Copyright (c) 2020 Erdi Gökçe

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Saira: Copyright 2016 The Saira Project Authors (omnibus.type@gmail.com), with reserved font name "Saira". SIL Open Font License 1.1: https://openfontlicense.org</p></div>`,
    };
    goster(`${ust('Ayarlar', '')}<div class="ayarlar"><nav role="tablist" class="kay">${Object.keys(AYAR_SEKME).map(q => `<button role="tab" data-is="ays:${q}" aria-selected="${q === s}">${AYAR_SEKME[q]}</button>`).join('')}</nav><div class="icerik kay" data-kay>${ic[s]()}</div></div>`, 'ayar', 'dolu');
  };
  let ayarZ = 0;
  function ayarla(k, v, geciktir) { K.ayar[k] = v; if (!geciktir) { ayarUygula(k); K.kaydet(); } else { ayarUygula(k); clearTimeout(ayarZ); ayarZ = setTimeout(() => K.kaydet(), 400); } }
  function ayarUygula(k) {
    const a = K.ayar, h = q => !k || k === q;
    if (kalite && (k === 'kalite' || !k && a.kalite !== 'oto')) al(() => kalite.sec(a.kalite)); if (kalite && h('kareSiniri')) al(() => kalite.kareSiniri(a.kareSiniri));
    if (girdi && (h('kontrol') || h('hassas'))) al(() => girdi.ayar({ kontrol: a.kontrol, hassas: a.hassas, otoGaz: true })); if (ses && ses.duzey && (h('muzik') || h('efekt'))) al(() => ses.duzey(a.muzik, a.efekt));
    const az = a.azHareket === 'acik' || a.azHareket === 'oto' && azIstek.matches; document.body.classList.toggle('sakin', az); document.body.classList.toggle('solak', a.solak); if (motor && motor.azHareket && h('azHareket')) motor.azHareket(az);
  }

  /* ---------- Bildirim, onay ---------- */
  const kuyruk = []; let bilZ = 0;
  function bildir(baslik, metin = '') { kuyruk.push([baslik, metin]); if (!bilZ) sonraki(); }
  function sonraki() { const b = $('#bildirim'), q = kuyruk.shift(); if (!q) { bilZ = 0; b.classList.remove('ac'); return; } b.innerHTML = `<b>${kacis(q[0])}</b>${kacis(q[1])}`; b.classList.add('ac'); bilZ = setTimeout(() => { b.classList.remove('ac'); bilZ = setTimeout(sonraki, 320); }, 2600); }
  let onayEl = null, onayF = null;
  function onay(baslik, metin, evet, f) { onayKapat(); onayF = f; onayEl = document.createElement('div'); onayEl.className = 'perde'; onayEl.style.zIndex = 25; onayEl.innerHTML = `<div class="kutu2" role="alertdialog" aria-label="${baslik}"><h2>${baslik}</h2><p>${metin}</p><div class="ikis">${dugme('vazgec', 'Vazgeç')}${dugme('onayla', evet, 'ana')}</div></div>`; kok.appendChild(onayEl); if (!dokunmatikVar) $('button', onayEl).focus(); }
  function onayKapat() { if (onayEl) onayEl.remove(); onayEl = null; onayF = null; }
  const tik = () => { if (ses && ses.tik) al(() => ses.tik()); };
  const titre = (ms, g = 120) => { if (!K.ayar.titresim) return; if (kopru && kopru.titre) al(() => kopru.titre(ms, g)); else if (navigator.vibrate && dokunur) al(() => navigator.vibrate(ms)); };

  /* ---------- Yarış ---------- */
  let sonIstek = null, gunlukMu = false, dokunur = dokunmatikVar, isaret = 0, G = null, kare = 0;
  async function yarisBasla(p, mod, zorluk, gun = false) {
    if (!motor) return bildir('Yarış açılamadı', 'Bu cihaz WebGL desteklemiyor.'); const no = ++isaret; gunlukMu = gun; sonIstek = { p, mod, zorluk }; al(() => ses.bas()); clearTimeout(vitZ); vitAn = '';
    const i = K.il(p); if (document.activeElement) document.activeElement.blur(); if (simdi().ad === 'yukleme' || simdi().ad === 'yaris' || simdi().ad === 'sonuc') yigin.pop(); yigin.push({ ad: 'yukleme', v: {} }); tuval(true); duraklatKapat();
    goster(`<div class="serit"></div><div class="icy"><div class="bas">${plaka(p)}<h2 class="${i.ad.length > 9 ? 'uzun' : ''}">${i.ad}</h2></div><p>${i.bilgi}</p><div class="yolu"><i></i></div><p style="font-size:1rem">${MOD[mod][0]}. ${MOD[mod][1]}.</p></div>`, 'yuk');
    try { al(() => motor.kaydir(0, 0)); const s = await motor.basla({ plaka: p, mod, zorluk, arac: K.k.arac, renk: K.renkAl(), seviyeler: K.seviye(K.k.arac), no: pl(K.k.ev || 34), hayalet: mod === 'zaman' ? K.hayalet(p) : null }); if (no !== isaret || s === false) return; gostergeKur(i, mod); }
    catch (e) { console.error(e); if (no !== isaret) return; evine(); bildir('Pist açılamadı', 'Ayarlardan görüntü kalitesini düşürüp yeniden dene.'); }
  }
  function gostergeKur(i, mod) {
    yigin.pop(); yigin.push({ ad: 'yaris', v: {} }); const tek = mod === 'zaman' || mod === 'drift', h = tek && motor.hedefler ? al(() => motor.hedefler(i.plaka, mod, sonIstek.zorluk)) : null;
    const e = goster(`<div id="g-sira">${tek ? '<b id="gs" hidden></b>' : '<b id="gs">1</b><span id="ga"></span>'}<p id="gf"></p></div><div id="g-zaman"><b id="gt">0:00.00</b><p id="gu"></p></div><div id="g-fps" ${K.ayar.fps ? '' : 'hidden'}></div>
      <canvas id="g-harita" width="240" height="240" aria-hidden="true"></canvas><div id="g-hiz"><b id="gh">0</b> ${K.ayar.birim === 'mil' ? 'mil/sa' : 'km/sa'}<div class="nit"><i></i></div></div>
      <div id="g-drift" hidden></div><div id="g-not" role="status"></div><div id="g-msj"></div><div id="g-ogret" hidden></div>
      <div id="dok">${K.ayar.kontrol === 'dugme' ? '<div id="g-ped" aria-hidden="true"><i><svg viewBox="0 0 24 24"><path d="M17 3v18L4 12z"/></svg></i><i><svg viewBox="0 0 24 24"><path d="M7 3v18l13-9z"/></svg></i></div>' : K.ayar.kontrol === 'kaydirma' ? '<div id="g-kay" aria-hidden="true"><i></i></div>' : ''}<button id="d-fren" data-t="geri">Fren</button><button id="d-nitro" data-t="nitro">Nitro</button><button id="d-drift" data-t="drift">Drift</button></div>
      <button id="g-dur" data-is="durdur" aria-label="Duraklat">${ik('dur')}</button>`, 'yaris');
    G = { e, mod, h, o: {}, sr: $('#gs', e), ar: $('#ga', e), fk: $('#gf', e), t: $('#gt', e), u: $('#gu', e), hz: $('#gh', e), n: $('.nit', e), ni: $('.nit i', e), d: $('#g-drift', e), m: $('#g-msj', e), nt: $('#g-not', e), fp: $('#g-fps', e), og: $('#g-ogret', e), carpan: K.ayar.birim === 'mil' ? .621371 : 1, basZ: 0, ogr: K.k.ogretim ? null : { n: -1, t: 0 } };
    document.body.classList.toggle('dokunur', dokunur); $('#dok', e).hidden = !dokunur; kucukHarita(); dokunmatikKur(e); kare = 0; cancelAnimationFrame(G.r); G.r = requestAnimationFrame(gostergeDongu);
    if (arkada) motor.duraklat(true); // pist, uygulama durmuşken hazır oldu
  }
  KAPAT.yaris = () => { if (G) cancelAnimationFrame(G.r); G = null; document.body.classList.remove('dokunur'); if (girdi && girdi.birak) girdi.birak(); };
  function kucukHarita() { // yol bir kez çizilir, her karede yalnız noktalar
    const P = motor.pist, c = $('#g-harita', G.e), a = document.createElement('canvas'); a.width = a.height = 240; G.c = c.getContext('2d'); G.a = a; if (!P || !P.n) return; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.n; i++) { x0 = Math.min(x0, P.x[i]); x1 = Math.max(x1, P.x[i]); z0 = Math.min(z0, P.z[i]); z1 = Math.max(z1, P.z[i]); }
    const s = G.hs = 206 / Math.max(x1 - x0, z1 - z0), ox = G.hx = 120 - (x0 + x1) / 2 * s, oz = G.hy = 120 - (z0 + z1) / 2 * s, g = a.getContext('2d'); g.lineJoin = 'round'; for (const [r, w] of [['#0d2360', 17], ['#fbf6ea', 8]]) { g.strokeStyle = r; g.lineWidth = w; g.beginPath(); for (let i = 0; i < P.n; i += 2) g.lineTo(P.x[i] * s + ox, P.z[i] * s + oz); g.closePath(); g.stroke(); }
    const q = Math.min(3, P.n - 1); g.save(); g.translate(P.x[0] * s + ox, P.z[0] * s + oz); g.rotate(Math.atan2(P.z[q] - P.z[0], P.x[q] - P.x[0])); g.fillStyle = '#ef4a32'; g.fillRect(-3, -11, 6, 22); g.restore();
  }
  const yaz = (k, el, m) => { if (G.o[k] !== m) { G.o[k] = m; el.textContent = m; } };
  function gostergeDongu(t) {
    if (!G) return; G.r = requestAnimationFrame(gostergeDongu); const q = motor.gosterge, m = G.mod; kare++;
    if (kare % 3 === 0) {
      yaz('h', G.hz, Math.round(q.hiz * G.carpan)); const n = Math.round(kis(q.nitro, 0, 1) * 100); if (G.o.n !== n) { G.o.n = n; G.ni.style.transform = `scaleX(${n / 100})`; } if (G.o.y !== q.nos) { G.o.y = q.nos; G.n.classList.toggle('yan', !!q.nos); }
    }
    if (kare % 4 === 1) {
      if (m === 'drift') { yaz('t', G.t, sure(Math.max(0, q.kalan == null ? 0 : q.kalan))); yaz('u', G.u, 'kalan süre'); } else { yaz('t', G.t, sure(m === 'zaman' ? q.tur_sure : q.sure)); yaz('u', G.u, m === 'eleme' ? `Eleme çizgisi ${Math.ceil((q.eleme || 0) / 10) * 10} m` : `Tur ${kis(q.tur, 1, q.turlar)} / ${q.turlar}`); }
      if (m === 'yaris' || m === 'eleme') { yaz('s', G.sr, q.sira); yaz('a', G.ar, '/' + q.arac); const f = Math.abs(q.fark); yaz('f', G.fk, q.durum === 'yaris' && f > .05 && f < 60 ? `${q.sira === 1 ? 'Arkadaki' : 'Öndeki'} ${f.toFixed(1).replace('.', ',')} sn` : ''); }
      else if (m === 'zaman') yaz('f', G.fk, [G.h ? 'Altın ' + sure(G.h[0]) : '', q.enTur ? 'En iyi ' + sure(q.enTur) : ''].filter(Boolean).join('\n'));
      else yaz('f', G.fk, G.h ? `Altın ${sayi(G.h[0])}` : '');
      const d = m === 'drift' ? `${sayi(q.driftPuan)}|${q.drift > 0 ? `+${sayi(q.drift)} × ${q.driftCarpan || 1}` : 'puan'}` : ''; if (G.o.d !== d) { G.o.d = d; G.d.hidden = !d; const [a, b] = d.split('|'); G.d.innerHTML = `${a}<small>${b}</small>`; }
      haritaNokta(q); if (G.ogr) ogretim(q, t);
    }
    if (K.ayar.fps && kare % 30 === 0) yaz('p', G.fp, Math.round(q.kare));
    const g = Math.ceil(q.geri), y = q.durum === 'sayim' ? g > 0 && g <= 3 ? String(g) : '' : q.durum === 'yaris' && q.sure < .9 ? 'Başla!' : q.durum === 'yaris' && q.ters ? 'Ters yön' : G.bit || ''; if (G.o.m !== y) { G.o.m = y; G.m.textContent = y; if (y) { G.m.classList.remove('vur'); G.basZ = 1; } } else if (G.basZ) { G.basZ = 0; G.m.classList.add('vur'); }
  }
  function haritaNokta(q) {
    const c = G.c; if (!G.hs) return; c.clearRect(0, 0, 240, 240); c.drawImage(G.a, 0, 0); const l = q.araclar; for (let tur = 0; tur < 2; tur++) for (let i = 0; i < l.length; i++) { const a = l[i]; if (!!a.ben !== !!tur) continue; c.fillStyle = typeof a.renk === 'number' ? renkKodu(a.renk) : a.renk; c.strokeStyle = tur ? '#fff' : '#0d2360'; c.lineWidth = tur ? 5 : 3; c.beginPath(); c.arc(a.x * G.hs + G.hx, a.z * G.hs + G.hy, tur ? 11 : 8, 0, 7); c.fill(); c.stroke(); }
  }
  let notZ = 0; const notYaz = (m, tur) => { if (!G) return; G.nt.textContent = m; G.nt.className = 'ac ' + (tur || ''); clearTimeout(notZ); notZ = setTimeout(() => { if (G) G.nt.className = ''; }, 1500); };

  // İlk yarışta üç kısa ipucu; yapılınca ya da süresi dolunca geçer
  function ogretim(q, t) {
    const o = G.ogr; if (q.durum !== 'yaris' || q.dura) return; const IP = dokunur ? [[K.ayar.kontrol === 'egim' ? 'Telefonu çevir' : K.ayar.kontrol === 'kaydirma' ? 'Topu kaydır' : 'Oklara bas', 'Araç kendi gaz verir, sen yönünü ver.', '#g-ped,#g-kay'], ['Virajda Drift', 'Dönerken basılı tut: araç kayar, nitro dolar.', '#d-drift'], ['Düzlükte Nitro', 'Mavi çubuk doluyken bas, fırla.', '#d-nitro']]
      : [['Yön tuşlarıyla sür', 'Yukarı gaz, aşağı fren, yanlar direksiyon.', ''], ['Virajda boşluk tuşu', 'Dönerken basılı tut: araç kayar, nitro dolar.', ''], ['Düzlükte N ya da Shift', 'Mavi çubuk doluyken bas, fırla.', '']];
    if (o.n >= 0 && o.n < 3) { if (o.n === 1 && q.drift > 0) o.ok = 1; if (o.n === 2 && q.nos) o.ok = 1; if (t - o.t < (o.ok ? 1600 : [5200, 9000, 8000][o.n])) return; } else if (o.n < 0 && q.sure < 1.2) return;
    G.e.querySelectorAll('.isaret').forEach(b => b.classList.remove('isaret')); o.n++; o.t = t; o.ok = 0; if (o.n > 2) { G.og.hidden = true; G.ogr = null; K.k.ogretim = true; K.kaydet(); return; }
    G.og.hidden = false; G.og.innerHTML = `<b>${IP[o.n][0]}</b>${IP[o.n][1]}`; if (IP[o.n][2]) { const b = $(IP[o.n][2], G.e); if (b) b.classList.add('isaret'); }
  }

  function dokunmatikKur(e) {
    if (!girdi) return; const D = (a, v) => girdi.dokun(a, v);
    e.querySelectorAll('#dok button').forEach(b => { const t = b.dataset.t; b.addEventListener('pointerdown', o => { o.preventDefault(); al(() => b.setPointerCapture(o.pointerId)); D(t, 1); b.classList.add('bas'); titre(8, 40); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { D(t, 0); b.classList.remove('bas'); }); });
    const p = $('#g-ped', e); if (p) { // tek yüzey: parmak kalkmadan soldan sağa geçilir
      let orta = 0, kim = null, son = 0; const [a, b] = p.children, kur = y => { if (y === son) return; son = y; D('sol', y < 0 ? 1 : 0); D('sag', y > 0 ? 1 : 0); a.classList.toggle('bas', y < 0); b.classList.toggle('bas', y > 0); };
      p.addEventListener('pointerdown', o => { o.preventDefault(); al(() => p.setPointerCapture(o.pointerId)); const r = p.getBoundingClientRect(); orta = r.left + r.width / 2; kim = o.pointerId; kur(o.clientX < orta ? -1 : 1); }); p.addEventListener('pointermove', o => { if (o.pointerId === kim) kur(o.clientX < orta ? -1 : 1); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(n, o => { if (o.pointerId === kim) { kim = null; kur(0); } });
    }
    const k = $('#g-kay', e); if (k) { let x0 = 0, w = 1, kim = null; const i = k.firstElementChild, kur = v => { girdi.eksen(v); i.style.transform = `translateX(${v * w}px)`; };
      k.addEventListener('pointerdown', o => { o.preventDefault(); al(() => k.setPointerCapture(o.pointerId)); const r = k.getBoundingClientRect(); w = r.width * .36; x0 = o.clientX; kim = o.pointerId; }); k.addEventListener('pointermove', o => { if (o.pointerId === kim) kur(kis((o.clientX - x0) / w, -1, 1)); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) k.addEventListener(n, o => { if (o.pointerId === kim) { kim = null; kur(0); } }); }
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !dokunur) { dokunur = true; if (G) { document.body.classList.add('dokunur'); $('#dok', G.e).hidden = false; } } }, true);

  /* ---------- Duraklatma ---------- */
  let arkada = document.hidden; for (const [o, f] of [['uygulama-durdu', () => true], ['uygulama-surdu', () => false]]) addEventListener(o, () => { arkada = f(); }); document.addEventListener('visibilitychange', () => { arkada = document.hidden; });
  let durEl = null, durAn = 0;
  function duraklatAc() { if (durEl || !G) return; durAn = performance.now(); document.querySelectorAll('#dok .bas').forEach(b => b.classList.remove('bas')); const i = K.il(sonIstek.p); durEl = document.createElement('div'); durEl.className = 'perde'; durEl.innerHTML = `<div class="kutu2 kay" role="dialog" aria-label="Duraklatıldı"><h2>Duraklatıldı</h2><p>${pl(i.plaka)} ${i.ad}, ${MOD[sonIstek.mod][0].toLocaleLowerCase('tr')}</p>${dugme('devam', 'Devam et', 'ana')}<div class="uclu">${dugme('yoladon', 'Yola dön')}${dugme('kamera', 'Kamera')}${dugme('sessiz', K.ayar.muzik || K.ayar.efekt ? 'Sesi kapat' : 'Sesi aç')}</div><div class="ikis">${dugme('bastan', 'Baştan başla')}${dugme('birak', 'Yarışı bırak')}</div></div>`; kok.appendChild(durEl); if (!dokunmatikVar) $('.ana', durEl).focus(); }
  function duraklatKapat() { if (durEl) durEl.remove(); durEl = null; }
  function devam() { duraklatKapat(); if (motor) motor.duraklat(false); }

  /* ---------- Sonuç ---------- */
  let bitZ = 0;
  function bitti(r) {
    if (!G) return; const no = isaret, s = K.sonucIsle(r, { gunluk: gunlukMu }); G.bit = 'Bitiş!'; titre(60, 160); clearTimeout(bitZ);
    bitZ = setTimeout(() => { if (no !== isaret) return; duraklatKapat(); if (KAPAT.yaris) KAPAT.yaris(); yigin.pop(); yigin.push({ ad: 'sonuc', v: { r, s, ilk: 1 } }); CIZ.sonuc(simdi().v); ustOdak(); }, 1300);
  }
  function hedefListe(r) { const h = motor.hedefler && al(() => motor.hedefler(r.plaka, r.mod, r.zorluk)); return h ? `<ol class="siralama">${h.map((q, i) => `<li class="${r.sira === i + 1 ? 'ben' : ''}"><span></span><i style="background:${['#f3c64a', '#c9d0da', '#c98350'][i]}"></i><span>${['Altın', 'Gümüş', 'Bronz'][i]}</span><span>${r.mod === 'zaman' ? sure(q) : sayi(q)}</span></li>`).join('')}</ol>` : ''; }
  CIZ.sonuc = v => {
    const { r, s } = v, i = K.il(r.plaka), g = v.ilk; v.ilk = 0; tuval(true); const tek = r.mod === 'zaman' || r.mod === 'drift', y = s.yildiz, kayit = K.ilKaydi(r.plaka), n = s.siradaki;
    const bas = r.mod === 'zaman' ? sure(r.enTur) : r.mod === 'drift' ? sayi(r.driftPuan) + ' puan' : r.sira === 1 ? 'Kazandın!' : `${r.sira}. oldun`;
    const alt = [r.enTur ? `En iyi tur ${sure(r.enTur)}` : '', s.rekor.length ? 'Yeni rekor!' : '', `En hızlı ${Math.round(r.enHiz * (K.ayar.birim === 'mil' ? .621371 : 1))} ${K.ayar.birim === 'mil' ? 'mil/sa' : 'km/sa'}`, r.carpma ? `${r.carpma} çarpma` : 'Çarpmadan'].filter(Boolean);
    goster(`<div class="sayfa defter"><h2>${bas}</h2>${yildizlar(y, g)}<p class="altbil">${pl(i.plaka)} ${i.ad}, ${MOD[r.mod][0].toLocaleLowerCase('tr')}<br>${alt.join('<br>')}</p>${kayit.y ? `<div class="muhur ${g && (s.damga || s.altin) ? 'gel' : ''}">${damga(i.plaka, kayit.y)}</div>` : ''}</div>
      <div class="sag kay" data-kay>${s.acilan.map(b => `<p class="haber">Yeni bölge açıldı: ${Kariyer.BOLGE[b]}</p>`).join('')}${s.altin ? `<p class="haber">Altın damga: ${i.ad} tamamlandı</p>` : ''}
      <ul class="kalem">${s.kalem.map(k => `<li><span>${k.ad}</span><span>+${sayi(k.miktar)}</span></li>`).join('')}<li class="top"><span>${s.para ? 'Kazanç' : 'Bu kez kazanç yok'}</span><span>${s.para ? fiyat(s.para) : ''}</span></li></ul>${s.basarim.map(b => `<p class="haber basari"><b>${b.ad}</b><span>${b.ac}</span><span class="akce">+${sayi(b.odul)}</span></p>`).join('')}
      ${tek ? hedefListe(r) : `<ol class="siralama">${r.siralama.map((q, j) => `<li class="${q.ben ? 'ben' : ''}"><span>${j + 1}</span><i style="background:${renkKodu(q.renk)}"></i><span>${kacis(q.ad)}</span><span>${r.mod === 'yaris' && q.sure ? sure(q.sure) : ''}</span></li>`).join('')}</ol>`}</div>
      <footer>${dugme('evine', 'Ana ekran')}${dugme('ac:garaj', 'Garaj')}${dugme('tekrar', 'Tekrar')}${y || r.mod !== 'yaris' ? dugme('basla2:' + n, `Sıradaki: ${pl(n)} ${K.il(n).ad}`, 'ana') : dugme('tekrar', 'Yeniden dene', 'ana')}</footer>`, 'sonuc');
  };

  /* ---------- Tıklamalar ---------- */
  let alimAn = 0, sesOnce = null; // alimAn: çift dokunuş iki yükseltme almasın, onaydan sonra alttaki düğmeye geçmesin
  const IS = {
    geri, ac: a => ac(a, a === 'garaj' ? { ilk: 1 } : {}), evine, hizli: p => yarisBasla(+p, 'yaris', K.ayar.zorluk),
    ara, arakapat: () => { const a = $('#ara'); if (a) a.remove(); }, bul: p => { IS.arakapat(); ilSec(+p); }, bolge: b => { kartKapat(); simdi().v.b = b; haritaEl.querySelectorAll('.serbest button').forEach(q => q.setAttribute('aria-pressed', q.dataset.is === 'bolge:' + b)); b ? odakBolge(b) : odakTum(); }, kartkapat: () => kartKapat(),
    mod: m => { kMod = K.ayar.mod = m; K.kaydet(); kart(M.sec); }, zor: z => { K.ayar.zorluk = +z; K.kaydet(); kart(M.sec); }, basla: p => yarisBasla(+p, kMod, K.ayar.zorluk), basla2: p => yarisBasla(+p, 'yaris', K.ayar.zorluk),
    git: p => { if (simdi().ad === 'harita') ilSec(+p); else ac('harita', { p: +p }); }, evsec: p => { K.evSec(+p); const d = simdi().v.don; if (d) { don(); bildir('Memleketin ' + K.il(+p).ad, `Kapı numaran ${pl(+p)}.`); } else evine(); vitAn = ''; }, evdegis: () => ac('harita', { ev: 1, don: 1 }),
    arac: n => { gz.id = araclar[(araclar.findIndex(a => a.id === gz.id) + +n + araclar.length) % araclar.length].id; ciz(); }, sekme: s => { gz.sekme = s; ciz(); }, sec: id => { K.aracSec(id); ciz(); }, al: id => { const a = araclar.find(q => q.id === id); onay(a.ad, `${sayi(a.fiyat)} akçe karşılığında garajına girsin mi?`, 'Satın al', () => basarimBil(K.satinAl(id))); }, yukselt: p => { const t = performance.now(); if (t - alimAn < 350) return; alimAn = t; const s = K.yukselt(gz.id, p); if (s) { titre(20, 90); basarimBil(s); } }, renk: r => { K.renkSec(gz.id, +r); ciz(); },
    gunbasla: () => { const g = K.gunluk(); yarisBasla(g.plaka, g.mod, g.zorluk, g.gun); }, pas: s => { simdi().v.s = s; CIZ.pasaport(simdi().v); },
    ays: s => { simdi().v.s = s; CIZ.ayar(simdi().v); }, ayar: (k, v) => { ayarla(k, /^\d+$/.test(v) ? +v : v); if (k === 'kalite') vitAn = ''; ciz(); }, cevir: k => { ayarla(k, !K.ayar[k]); ciz(); if (k === 'titresim') titre(30); },
    disa: () => { const m = K.disaAktar(), t = $('#aktar'); t.value = m; const ok = () => bildir('Kopyalandı', 'Metni güvenli bir yerde sakla.'), el = () => { t.select(); al(() => document.execCommand('copy')) ? ok() : bildir('Metin hazır', 'Kutudaki metni seçip kopyala.'); }; navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(m).then(ok, el) : el(); },
    ice: () => { const m = $('#aktar').value.trim(); if (!m) return bildir('Kutu boş', 'Önce kayıt metnini yapıştır.'); onay('Kayıt yüklensin mi?', 'Bu cihazdaki ilerlemenin yerine geçer.', 'Yükle', () => { const h = K.iceAktar(m); if (h) bildir('Kayıt yüklenemedi', { bicim: 'Metin bu oyuna ait görünmüyor.', eksik: 'Metin eksik ya da bozuk. Tamamını kopyaladığından emin ol.', yeni: 'Bu kayıt daha yeni bir sürümden. Oyunu güncelle.' }[h]); else { ayarUygula(); vitAn = ''; evine(); bildir('Kayıt yüklendi', `${K.damga()} il damgası, ${sayi(K.para)} akçe.`); } }); },
    paylas: () => kopru.paylas(K.disaAktar()), puan: () => kopru.yildizla(), ogret: () => { K.k.ogretim = false; K.kaydet(); bildir('Sürüş öğretimi', 'Sıradaki yarışta gösterilecek.'); },
    sifirla: () => onay('Her şey silinsin mi?', 'Para, araçlar, yıldızlar ve rekorlar geri gelmez. Emin değilsen önce kaydını kopyala.', 'Sil', () => { K.sifirla(); vitAn = ''; yigin = []; ac('harita', { ev: 1 }); }),
    vazgec: onayKapat, onayla: () => { const f = onayF; alimAn = performance.now(); onayKapat(); f(); },
    durdur: () => { if (G && G.bit) return; motor.duraklat(true); duraklatAc(); }, devam, yoladon: () => { devam(); motor.yolaDon(); }, kamera: () => { motor.kamera(); devam(); }, sessiz: () => { const a = K.ayar, kapat = a.muzik || a.efekt, [m, e] = sesOnce || [.6, .8]; if (kapat) sesOnce = [a.muzik, a.efekt]; ayarla('muzik', kapat ? 0 : m); ayarla('efekt', kapat ? 0 : e); duraklatKapat(); duraklatAc(); }, bastan: () => tekrar(), tekrar: () => tekrar(), birak: birakYaris,
  };
  function basarimBil(s) { if (!s) return; s.basarim.forEach(b => bildir(b.ad, `Başarım: ${b.ac}. +${sayi(b.odul)} akçe`)); ciz(); }
  function tekrar() { if (KAPAT.yaris) KAPAT.yaris(); clearTimeout(bitZ); yarisBasla(sonIstek.p, sonIstek.mod, sonIstek.zorluk, gunlukMu); }
  function birakYaris() { isaret++; clearTimeout(bitZ); duraklatKapat(); al(() => motor.birak()); if (KAPAT.yaris) KAPAT.yaris(); vitAn = ''; yigin.pop(); if (!yigin.length) return evine(); CIZ[simdi().ad](simdi().v); ustOdak(); }
  function geri() { // true: arayüz olayı karşıladı
    if (onayEl) { onayKapat(); return true; } if ($('#ara')) { IS.arakapat(); return true; } const a = simdi().ad;
    if (durEl) { devam(); return true; } if (a === 'yaris') { if (G && G.bit) return true; motor.duraklat(true); duraklatAc(); return true; } if (a === 'yukleme') return true; if (a === 'sonuc') { evine(); return true; }
    if (a === 'harita' && M.sec) { kartKapat(); return true; } return don();
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-is]'); if (!b || b.disabled || !b.dataset.is || e.isTrusted && e.timeStamp - haritaDok < 300) return; const [a, ...p] = b.dataset.is.split(':'); tik(); if (IS[a]) IS[a](...p); });
  document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.ayar; if (!k) return; const t = e.target, v = +t.value; ayarla(k, v, true); t.style.setProperty('--o', (v - t.min) / (t.max - t.min) * 100 + '%'); t.nextElementSibling.textContent = '%' + Math.round(v * 100); });
  document.addEventListener('contextmenu', e => { if (!/TEXTAREA|INPUT/.test(e.target.tagName)) e.preventDefault(); });
  addEventListener('geri', e => { if (geri()) e.preventDefault(); });
  addEventListener('keydown', e => {
    const a = simdi().ad, surus = a === 'yaris' && !durEl && !onayEl; if (e.key === 'Escape' || durEl && e.code === 'KeyP') { if (!surus && performance.now() - durAn > 80) { geri(); e.preventDefault(); } return; }
    if (surus || !/^Arrow/.test(e.key) || /INPUT|TEXTAREA/.test(e.target.tagName)) return; // menüde yön tuşları en yakın düğmeye gider
    const k = onayEl || durEl || $('#ara') || ekranEl; if (!k) return; const l = [...k.querySelectorAll('button:not(:disabled),input')].map(b => [b, b.getBoundingClientRect()]).filter(q => q[1].width), o = k.contains(document.activeElement) ? document.activeElement.getBoundingClientRect() : null; e.preventDefault(); if (!o) { if (l[0]) l[0][0].focus(); return; }
    const yx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, yy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0, cx = o.left + o.width / 2, cy = o.top + o.height / 2; let en = null, m = 1e9; for (const [b, r] of l) { const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, il = dx * yx + dy * yy, yn = Math.abs(dx * yy) + Math.abs(dy * yx); if (il > 4 && il + yn * 2 < m) { m = il + yn * 2; en = b; } } if (en) { en.focus(); en.scrollIntoView({ block: 'nearest' }); }
  });
  let boyZ = 0, boyO = 0; addEventListener('resize', () => { clearTimeout(boyZ); boyZ = setTimeout(() => { const w = innerWidth; if (w === boyO && /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) return; boyO = w; const a = simdi().ad; if (a === 'yaris' || a === 'yukleme' || !a || $('#ara')) return; ciz(); }, 140); }); // klavye açılınca yeniden çizme

  /* ---------- Başlangıç ---------- */
  function basla() {
    const b = document.createElement('div'); b.id = 'bildirim'; b.setAttribute('role', 'status'); document.body.appendChild(b); boyO = innerWidth; ayarUygula(); if (azIstek.addEventListener) azIstek.addEventListener('change', () => ayarUygula('azHareket'));
    if (motor) {
      motor.dinle('yukleme', o => { const y = $('#e-yuk .yolu i'); if (y) y.style.transform = `scaleX(${kis(o.oran, .03, 1)})`; }); motor.dinle('bitti', bitti); motor.dinle('not', o => notYaz(o.yazi, o.tur)); motor.dinle('duraklat', o => o.acik ? duraklatAc() : duraklatKapat());
      motor.dinle('tur', o => { if (G && o.no < motor.gosterge.turlar && G.mod !== 'drift') notYaz(`${o.rekor ? 'En iyi tur ' : 'Tur '}${sure(o.sure)}`, 'iyi'); }); motor.dinle('carp', o => titre(14 + o.guc * 56, 90 + o.guc * 160)); motor.dinle('nitro', () => titre(25, 90)); motor.dinle('sayim', o => titre(o.n ? 15 : 45, 110));
    } else $('#acilis-yazi').textContent = 'Bu oyun için WebGL gerekiyor. Tarayıcında donanım hızlandırmayı aç ya da sistem WebView bileşenini güncelle.';
    if (!motor) return; const a = $('#acilis'); if (K.k.ev) { yigin = [{ ad: 'ana', v: {} }]; CIZ.ana({}); } else { yigin = []; ac('harita', { ev: 1 }); } if (a) { // afiş en az bu kadar görünür; dokununca geçilir
      let gitti = 0; const kapat = () => { if (gitti) return; gitti = 1; a.classList.add('git'); setTimeout(() => a.remove(), 460); ustOdak(); }, tus = e => { if (!gitti) { e.preventDefault(); e.stopPropagation(); } removeEventListener('keydown', tus, true); kapat(); };
      a.addEventListener('click', kapat); addEventListener('keydown', tus, true); setTimeout(() => { removeEventListener('keydown', tus, true); kapat(); }, Math.max(500, 3200 - performance.now()));
    }
    if (K.durum === 'yedek') bildir('Kaydın onarıldı', 'Son kayıt bozuktu, yedeğinden dönüldü.'); else if (K.durum === 'bozuk') bildir('Kayıt okunamadı', 'Yeni bir kariyer başlatıldı.');
  }
  basla();
  return { K, get ekran() { return simdi().ad; }, geri, harita: M };
})();
