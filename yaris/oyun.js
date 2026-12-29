// Motor: dünya yükleme, yarış durumları, benzetim, kamera, çizim ve uyarlanır kalite. DOM'a yalnız <canvas id="c"> için dokunur;
// ekranlar arayuz.js'tedir. Sözleşme: MIMARI.md
const Oyun = (() => {
const RAKIPLER = ['Poyraz', 'Tilki', 'Şimşek', 'Karaca', 'Lodos', 'Kartal', 'Fırtına', 'Çakır', 'Yıldırım', 'Doruk', 'Ateş', 'Bora'], RENKLER = [0x12a7b5, 0xf0b01e, 0x2a52cf, 0xf1ede2, 0x7b2a63, 0xef4a32, 0x3f9a5c];
const PLAKALAR = ['61', '50', '06', '35', '53'], sorgu = new URLSearchParams(location.search), oto = sorgu.has('oto');
const dinleyen = {}, bildir = (ad, v) => { const l = dinleyen[ad]; if (l) for (const f of l) f(v); }, not = (yazi, tur = 'bilgi') => bildir('not', { yazi, tur });
const sesle = (ad, ...a) => { if (Ses[ad]) Ses[ad](...a); }, ilBul = p => ILLER[p - 1];
let azHareket = matchMedia('(prefers-reduced-motion:reduce)').matches;
let ciz, kam, efekt, ortulme, kostikler, ayna, tuvalE = document.getElementById('c'), kayX = 0, kayY = 0, hz = 60, kayip = false;
let durum = 'bos', il = null, T = null, dunya = null, dunyaAnahtar = '', A = [], elenen = [], ben = null, istek = null, yukNo = 0, yukluyor = 0;
let sure = 0, geri = 0, dura = false, zaman = 0, turBas = 0, enTur = 0, sarsinti = 0, izle = 0, tersSure = 0, eskiSira = 0, kamNo = 0, elemeNo = 0, carpma = 0, enHiz = 0, nitroSure = 0, tanitim = 0;
let drift = { banka: 0, anlik: 0, carpan: 1, bos: 0 }, kalan = 0, kayit = null, enKayit = null, hayalet = null, hayM = null;
const camP = new THREE.Vector3(), camB = new THREE.Vector3(), HD = new THREE.Vector3(), tanP = new THREE.Vector3(), tanB = new THREE.Vector3(); let camYon = 0, camIlk = true;
const gosterge = { durum: 'bos', geri: 0, sira: 1, arac: 1, tur: 1, turlar: 3, sure: 0, tur_sure: 0, enTur: 0, hiz: 0, nitro: 0, nos: false, drift: 0, driftPuan: 0, driftCarpan: 1, kalan: 0, eleme: 0, ters: false, dura: false, kare: 60, ilerleme: 0, fark: 0, araclar: [] };
const pist = { x: [], z: [], n: 0 };

/* ---------- Çizici ---------- */
function ciziciKur() {
  if (ciz) { dunyaBirak(); efekt.yokEt(); ortulme.birak(); ciz.dispose(); ciz.forceContextLoss(); const y = tuvalE.cloneNode(false); tuvalE.replaceWith(y); tuvalE = y; }
  tazeGerek = false; if (!ciz) { const t = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'); if (!t) throw new Error('WebGL yok'); Kalite.belirle(t); const e = t.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  const k = Kalite.k; ciz = new THREE.WebGLRenderer({ canvas: tuvalE, antialias: !!k.kenar, powerPreference: 'high-performance', stencil: false, alpha: false });
  ciz.shadowMap.enabled = !!k.golge; ciz.shadowMap.type = THREE.PCFShadowMap; ciz.toneMapping = THREE.ACESFilmicToneMapping; ciz.info.autoReset = false;
  kabartmaAcik = !!k.kabartma; puruzAcik = !!k.puruz; aoAcik = !!k.kabartma; sssAcik = !!k.sss; konturAcik = !!k.kontur; kostikAcik = !!k.kostik;
  kam = new THREE.PerspectiveCamera(62, 1, .3, 3200); efekt = efektKur(k.parca); ortulme = ortulmeKur(ciz); kostikler = k.kostik ? kostikKur() : null; ayna = aynaKur(ciz);
  tuvalE.addEventListener('webglcontextlost', e => { e.preventDefault(); if (e.target !== tuvalE) return; kayip = true; if (durum === 'yaris') duraklat(true); });
  tuvalE.addEventListener('webglcontextrestored', e => { if (e.target !== tuvalE) return; kayip = false; tazeGerek = true; kareS = 0; yenidenKur(); });
  Kalite.ayarci.kur(); sesle('hafif', Kalite.kademe < 2); boyut();
}
function boyut() {
  const W = innerWidth, H = innerHeight, kisa = Math.min(W, H) || 1, satir = Kalite.ayarci.satir || Kalite.k.satir[0], oran = Math.max(.3, Math.min(devicePixelRatio || 1, satir / kisa));
  ciz.setPixelRatio(oran); ciz.setSize(W, H, false); kam.aspect = W / H; efekt.m.uniforms.olc.value = H * oran * .8; kaydirUygula();
}
function kaydirUygula() { const W = innerWidth, H = innerHeight; if (durum !== 'vitrin' || !kayX && !kayY) kam.clearViewOffset(); else kam.setViewOffset(W, H, -kayX * W, -kayY * H, W, H); kam.updateProjectionMatrix(); }
// Kademe değişti ya da bağlam geri geldi: aynı yeri yeniden kur. Yarış sürerken kademe değişikliği sonraki yüklemede uygulanır.
let kademeKirli = false, tazeGerek = false;
// Bağlam geri gelince three köşeleri ve dokuları yeniden yükler; hedefe çizilmiş gök, ortam ve uzak gölge burada yeniden çizilir
function tazele() { tazeGerek = false; const l = hayM ? [...A, { m: hayM }] : A, v = l.map(c => c.m.g.visible); l.forEach(c => { c.m.g.visible = false; }); dunya.tazele(); l.forEach((c, i) => { c.m.g.visible = v[i]; }); dunya.guncelle(zaman, kam, innerHeight * ciz.getPixelRatio()); }
function yenidenKur() { if (durum === 'yaris' || durum === 'sayim') { kademeKirli = true; if (kayip === false && !dunyaSaglam()) { duraklat(false); return basla(istek); } return; } kademeKirli = true; const i = istek; if (!i) return; return i.mod ? null : vitrin(i); }
const dunyaSaglam = () => dunya && !ciz.getContext().isContextLost();
Kalite.degisti = () => { yenidenKur(); };

/* ---------- Dünya ---------- */
const _pist = {};
function pistAl(i) { if (!_pist[i.id]) _pist[i.id] = pistKur({ id: i.id, ad: i.ad, k: PISTVERI[i.id], w: i.w, tur: i.tur, dere: i.dere }); return _pist[i.id]; }
function araclariSil() { for (const c of [...A, ...elenen]) c.m.sil(); A = []; elenen = []; if (hayM) { hayM.sil(); hayM = null; } }
function dunyaBirak() { araclariSil(); ben = null; if (dunya) { dunya.sahne.remove(efekt.nokta, efekt.izler); if (dunya.farl) dunya.farl.dispose(); dunya.yokEt(); dunya = null; dunyaAnahtar = ''; } }
const nefes = () => new Promise(r => setTimeout(r, 0));
async function yukle(plaka) {
  const no = ++yukNo, i = ilBul(plaka); while (yukluyor) await new Promise(r => setTimeout(r, 15)); if (no !== yukNo) return false;
  if (Kalite.ayarci.dusur) { Kalite.ayarci.dusur = false; const e = Kalite.kademe; Kalite.belirle(); if (e !== Kalite.kademe) kademeKirli = true; } // denetçi kademeyi düşürdü
  const anahtar = plaka + '/' + Kalite.kademe; if (dunya && anahtar === dunyaAnahtar && !kademeKirli) return true;
  yukluyor = 1; let tamam = false;
  try {
    bildir('yukleme', { oran: .02, yazi: i.ad }); await nefes(); await nefes();
    if (kademeKirli) { kademeKirli = false; ciziciKur(); }
    dunyaBirak(); il = i; T = pistAl(i); const g = dunyaUret(T, i, ciz); let s = performance.now();
    for (;;) { const r = g.next(); if (r.done) { dunya = r.value; break; } if (performance.now() - s > 24) { bildir('yukleme', { oran: r.value, yazi: i.ad }); await nefes(); s = performance.now(); } }
    T.tutus = dunya.S.tutus; ciz.toneMappingExposure = dunya.S.poz; dunya.sahne.add(efekt.nokta, efekt.izler); efekt.sil(); kam.far = Math.max(1600, dunya.gorus + 200);
    if (dunya.gece && Kalite.k.far) { const f = dunya.farl = new THREE.SpotLight(0xfff0cc, 420, 75, .5, .7, 1.6); dunya.sahne.add(f, f.target); }
    if (dunya.gece && !Kalite.k.far) { const h = dunya.farYer = new THREE.Mesh(new THREE.PlaneGeometry(9, 22).rotateX(-Math.PI / 2).translate(0, 0, 13), isiyan(new THREE.MeshBasicMaterial({ map: isikDoku(), color: 0x7a704e, transparent: true, depthWrite: false }), false)); h.renderOrder = 2; dunya.sahne.add(h); }
    dunyaAnahtar = i.plaka + '/' + Kalite.kademe; pist.x = T.x; pist.z = T.z; pist.n = T.n; tamam = true;
  } finally { yukluyor = 0; }
  return tamam && no === yukNo;
}
// Bütün gölgelendiricileri ve dokuları yarış başlamadan yükle: ilk karelerde takılma olmasın
// yukluyor açık kalır: bu sırada döngü araçları yürütmesin, yeni yükleme dünyayı altından çekmesin
async function isit() {
  yukluyor = 1; try {
  for (const c of A) c.m.alev.visible = true; const e = kam.far; dunya.guncelle(zaman, kam, 600); ciz.compile(dunya.sahne, kam); await nefes(); bildir('yukleme', { oran: .97, yazi: il.ad });
  dunya.kapsar.hepsi(); sahneCiz(); await nefes(); kam.far = e; for (const c of A) c.m.alev.visible = false; bildir('yukleme', { oran: 1, yazi: il.ad });
  } finally { yukluyor = 0; }
}
function aracEkle(c, id, renk, no, ayr) { c.m = aracModeli(id, renk, no, { ayr, ortam: dunya.ortam, golge: !!Kalite.k.golge }); c.gy = c.y; dunya.sahne.add(c.m.g); }
const fizik = (id, sv) => { const f = Garaj.fizik(id, sv || {}); return { vmax: f.vmax, ivme: f.ivme, tutus: f.tutus, nitroK: f.nitro }; };
const cssRenk = r => typeof r === 'number' ? '#' + r.toString(16).padStart(6, '0') : r;

async function vitrin(o) {
  const eski = istek; istek = { arac: Garaj.ARACLAR[0].id, renk: Garaj.ARACLAR[0].renkler[0], ...o }; delete istek.mod; const p = o.plaka || (dunya && il ? il.plaka : eski && eski.plaka) || 50; istek.plaka = p; Girdi.etkin(false);
  if (!await yukle(p)) return false; const no = yukNo;
  araclariSil(); efekt.sil(); const c = ben = aracYap(T, T.L - 6, 0, { ad: 'Sen', ben: true, renk: cssRenk(istek.renk) }); A = [c]; aracEkle(c, istek.arac, istek.renk, istek.no || '34', Kalite.k.ben);
  dura = false; const yeni = durum !== 'vitrin'; durum = 'vitrin'; camIlk = yeni; kaydirUygula(); gosterge.durum = durum; if (!dunya.isindi) { gorsel(.01); kamera(.01); await isit(); dunya.isindi = true; if (no !== yukNo) return false; } sonT = 0; return true;
}
async function basla(o) { uykuda = false;
  istek = { mod: 'yaris', zorluk: 1, arac: Garaj.ARACLAR[0].id, renk: Garaj.ARACLAR[0].renkler[0], no: '34', ...o }; const ilk = !dunya || il.plaka !== istek.plaka; durum = durum === 'vitrin' ? 'vitrin' : 'yukleme'; if (!await yukle(istek.plaka)) return false; const no = yukNo;
  const m = istek.mod, tek = m === 'zaman' || m === 'drift', n = tek ? 1 : 6, f = fizik(istek.arac, istek.seviyeler), R = rastgele(istek.plaka * 13 + istek.zorluk + (Date.now() / 6e4 | 0)); araclariSil(); efekt.sil();
  const adlar = [...RAKIPLER].sort(() => R() - .5), rkl = RENKLER.filter(r => r !== istek.renk), siniflar = il.zorluk < 3 ? 'CB' : il.zorluk < 5 ? 'BA' : 'AS', uygun = Garaj.ARACLAR.filter(a => siniflar.includes(a.sinif)), rakipler = uygun.length ? uygun : Garaj.ARACLAR;
  for (let i = 0; i < n; i++) {
    const b = i === n - 1, g = 9 + i * 8, d = tek ? 0 : i % 2 ? 3.2 : -3.2;
    const c = aracYap(T, g, d, b ? { ad: 'Sen', ben: true, renk: cssRenk(istek.renk), evSerit: 0, beceri: .95, ...f, yardim: YARDIM[istek.zorluk] } : { ad: adlar[i], renk: cssRenk(rkl[i % rkl.length]), ...rakipAyar(il.zorluk, istek.zorluk, i) });
    aracEkle(c, b ? istek.arac : rakipler[(i * 7 + istek.plaka) % rakipler.length].id, b ? istek.renk : rkl[i % rkl.length], b ? istek.no : PLAKALAR[i], b ? Kalite.k.ben : Kalite.k.rakip); A.push(c); if (b) ben = c;
  }
  const kn = Garaj.ARACLAR.find(a => a.id === istek.arac); sesle('aracAyar', { tip: kn && kn.ses || 'kucuk' }); sesle('hava', dunya.S.yagis === 'yagmur' ? 'yagmur' : dunya.S.yagis === 'kar' ? 'ruzgar' : 'acik'); sesle('bolge', il.bolge); sesle('yogunluk', .4);
  sure = enTur = turBas = sarsinti = tersSure = eskiSira = izle = elemeNo = carpma = enHiz = nitroSure = 0; drift = { banka: 0, anlik: 0, carpan: 1, bos: 0 }; kalan = m === 'drift' ? DRIFT_SURE : 0; camIlk = true; dura = false;
  kayit = m === 'zaman' ? [] : null; enKayit = null; hayalet = m === 'zaman' && istek.hayalet && istek.hayalet.length > 20 ? istek.hayalet : null; hayaletKur(); sirala();
  if (!dunya.isindi) { durum = 'sayim'; geri = 9; gorsel(.01); kamera(.01); await isit(); dunya.isindi = true; if (no !== yukNo) return false; }
  tanitim = ilk && dunya.simge && !azHareket && !oto ? 2.6 : 0; geri = 3.6 + tanitim; durum = 'sayim'; kaydirUygula(); camIlk = true; Kalite.ayarci.sifirla(); sesle('bas'); sesle('muzikAyar', true); Girdi.etkin(true); gosterge.durum = durum; gostergeYaz(); sonT = 0; return true;
}
function hayaletKur() { if (hayM) { hayM.sil(); hayM = null; } if (hayalet) { hayM = aracModeli(istek.arac, 0xcfe4ff, null, { ayr: 0, ortam: dunya.ortam, golge: false, hayalet: true }); hayM.g.visible = false; dunya.sahne.add(hayM.g); } }

/* ---------- Hedefler ---------- */
const DRIFT_SURE = 75, _hedef = {};
function hedefler(plaka, mod, zorluk) {
  if (mod !== 'zaman' && mod !== 'drift') return null; const an = plaka + mod + zorluk; if (_hedef[an]) return _hedef[an]; const i = ilBul(plaka), t = pistAl(i), eski = t.tutus; t.tutus = temaKur(i).tutus;
  if (mod === 'zaman') { // aynı fizikle sürülen örnek turun süresi
    const c = aracYap(t, 5, 0, { beceri: .95, vmax: 57.5 + i.zorluk * 1.7 }), Y = [c]; let s = 0, b = 0; for (; s < 240 && c.toplam < t.L * 2; s += 1 / 45) { if (!b && c.toplam >= t.L) b = s; aracAdim(c, surucu(c, t, Y, 1 / 45), 1 / 45, t); }
    const u = s - b, z = [1.1, 1.03, .985][zorluk]; t.tutus = eski; return _hedef[an] = [u * z, u * z * 1.06, u * z * 1.14].map(v => Math.round(v * 100) / 100); }
  let k = 0; for (let q = 0; q < t.n; q++) k += Math.abs(t.k[q]) > .008 ? 1 : 0; t.tutus = eski; const a = (k / t.n * 6000 + 2200) * [.7, 1, 1.35][zorluk]; return _hedef[an] = [a, a * .65, a * .4].map(v => Math.round(v / 100) * 100);
}

/* ---------- Benzetim ---------- */
const _sira = [], siraKars = (a, b) => a.bitis && b.bitis ? a.bitis - b.bitis : a.bitis ? -1 : b.bitis ? 1 : b.toplam - a.toplam;
function sirala() { const s = _sira; s.length = 0; for (const c of A) s.push(c); s.sort(siraKars); for (let i = 0; i < s.length; i++) s[i].sira = i + 1; return s; }
function adim(dt) {
  if (durum === 'sayim') { const o = Math.ceil(geri); geri -= dt; const s = Math.ceil(geri); if (s !== o && s <= 3 && s >= 0) { sesle('bip', s <= 0); bildir('sayim', { n: Math.max(0, s) }); } if (geri <= 0) durum = 'yaris'; return; }
  if (durum === 'vitrin') return;
  sure += dt; const g = durum === 'yaris' ? Girdi.oku() : null, m = istek.mod;
  for (const c of A) {
    if (!c.ben && durum === 'yaris') { rakipDenge(c, ben.toplam - c.toplam, istek.zorluk); } // fark açılınca hafif denge
    const y = c.ben && durum === 'yaris' && !oto; if (c.ben && !y) c.yardim = 0; aracAdim(c, y ? g : surucu(c, T, A, dt), dt, T);
    if (m !== 'eleme' && m !== 'drift' && !c.bitis && c.toplam >= T.L * T.def.tur) c.bitis = sure;
    if (c.ben && durum === 'yaris') benimAdim(c, dt);
  }
  carpismalar(A, dt); for (const c of A) yerBul(T, c); sirala(); if (durum !== 'yaris') return;
  if (m === 'eleme') elemeAdim(); else if (m === 'drift') { kalan -= dt; if (kalan <= 0) { drift.banka += drift.anlik * drift.carpan; drift.anlik = 0; return bitir(); } }
  if (ben.bitis) return bitir();
  if (A.length > 1) { if (eskiSira && ben.sira !== eskiSira && sure > 4) not(`${ben.sira}. sıradasın`, ben.sira < eskiSira ? 'iyi' : 'uyari'); eskiSira = ben.sira; }
}
function benimAdim(c, dt) {
  const v = Math.abs(c.sp); if (v > enHiz) enHiz = v; if (c.nos) { nitroSure += dt; if (!c.nosO) { bildir('nitro'); } } c.nosO = c.nos;
  const t = Math.floor(c.toplam / T.L); if (t >= 1 && t > (c.turlar || 0)) {
    c.turlar = t; const s = sure - turBas, rekor = !enTur || s < enTur; turBas = sure; if (rekor) { enTur = s; if (kayit) enKayit = [Math.round(s * 1000), ...kayit]; } if (kayit) { if (rekor && (!hayalet || s * 1000 < hayalet[0])) { hayalet = enKayit; if (!hayM) hayaletKur(); } kayit = []; }
    bildir('tur', { no: t, sure: s, rekor: rekor && t > 1 }); if (istek.mod === 'drift' || t < T.def.tur) { sesle('tur'); if (istek.mod === 'yaris' && t === T.def.tur - 1) { not('Son tur!', 'iyi'); sesle('yogunluk', 1); } } }
  if (kayit && t >= 0) { const i = Math.floor((sure - turBas) * 8); while (kayit.length < (i + 1) * 4 && kayit.length < 4000) kayit.push(Math.round(c.x * 20), Math.round(c.gy * 20), Math.round(c.z * 20), Math.round(sar(c.h) * 1000)); }
  const yon = Math.cos(c.h) * c.tz + Math.sin(c.h) * c.tx; tersSure = yon < -.35 && c.sp > 3 ? tersSure + dt : 0;
  if (v < 2.5 && sure > 4) { c.takili = (c.takili || 0) + dt; if (c.takili > 4 && !oto) { yolaDon(); not('Yola alındın'); } } else c.takili = 0;
  // kayma puanı: açı ve hız; ara vermeden sürerse çarpan büyür, çarpınca yanar
  const ac = Math.abs(c.kayma); if (ac > .14 && v > 14 && !c.disari && yon > 0) { drift.anlik += Math.min(ac, .8) * v * dt * 9; drift.bos = 0; drift.sure = (drift.sure || 0) + dt; drift.carpan = Math.min(5, 1 + Math.floor(drift.sure / 1.6)); }
  else if (drift.anlik) { drift.bos += dt; if (drift.bos > .9) { const p = Math.round(drift.anlik * drift.carpan); drift.banka += p; if (istek.mod === 'drift' && p > 400) not(`+${p} kayma`, 'iyi'); drift.anlik = 0; drift.sure = 0; drift.carpan = 1; } }
  if (c.carp > 3 && sure - (c.carpAn || -9) > .5) { c.carpAn = sure; carpma++; // tek darbe birkaç adım sürebilir
    if (drift.anlik) { if (istek.mod === 'drift') not('Kayma yandı', 'uyari'); drift.anlik = 0; drift.sure = 0; drift.carpan = 1; } }
}
// Eleme: öndeki araç her yarım turda bir eşik geçer, o anda sonuncu yarış dışı kalır
function elemeAdim() {
  let on = 0; for (const c of A) if (c.toplam > on) on = c.toplam; const e = (elemeNo + 1) * T.L / 2 + 60; gosterge.eleme = Math.max(0, e - on); if (on < e) return; elemeNo++;
  const s = sirala(), c = s[s.length - 1]; c.elendi = A.length; if (c.ben) { c.sira = A.length; return bitir(); }
  A.splice(A.indexOf(c), 1); elenen.push(c); c.m.g.visible = false; for (let i = 0; i < 18; i++) efekt.at(c.x + (Math.random() - .5) * 2, c.gy + .6, c.z + (Math.random() - .5) * 2, (Math.random() - .5) * 5, 2, (Math.random() - .5) * 5, 0xe8e2d8, 1.2, .9, 2.4, .5);
  not(`${c.ad} elendi`, 'bilgi'); sesle('tur'); if (A.length === 1) { ben.sira = 1; bitir(); }
}
function bitir() {
  const m = istek.mod, s = sirala(), puan = Math.round(drift.banka + drift.anlik * drift.carpan); let sira = ben.sira; const h = hedefler(il.plaka, m, istek.zorluk);
  if (m === 'eleme' && ben.elendi) sira = ben.elendi; if (m === 'zaman') sira = enTur <= h[0] ? 1 : enTur <= h[1] ? 2 : enTur <= h[2] ? 3 : 4; if (m === 'drift') sira = puan >= h[0] ? 1 : puan >= h[1] ? 2 : puan >= h[2] ? 3 : 4;
  const tahmin = c => c.bitis || (m === 'eleme' ? sure : sure + Math.max(0, T.L * T.def.tur - c.toplam) / Math.max(25, c.toplam / Math.max(1, sure))), l = s.concat([...elenen].reverse()).map(c => ({ ad: c.ad, renk: c.renk, sure: tahmin(c), ben: !!c.ben }));
  if (m === 'eleme' && ben.elendi) l.sort((a, b) => 0); durum = 'bitti'; izle = 0; camIlk = true; Girdi.etkin(false); sesle(sira === 1 ? 'kazan' : 'tur'); sesle('yogunluk', .3); gostergeYaz(); if (oto && sorgu.get('oto') !== 'tam') return; // ?oto=tam: arayüzle birlikte uçtan uca sınama
  bildir('bitti', { plaka: il.plaka, mod: m, zorluk: istek.zorluk, sira, sure: ben.bitis || sure, enTur, carpma, driftPuan: puan, enHiz: enHiz * 3.6, nitroSure, temiz: carpma === 0, siralama: l, hayalet: enKayit });
}
function yolaDon() { if (durum !== 'yaris' || !ben) return; const c = ben; c.x = T.x[c.i]; c.z = T.z[c.i]; c.h = c.yon = Math.atan2(T.tx[c.i], T.tz[c.i]); c.sp = 8; c.drift = 0; c.takili = 0; yerBul(T, c); camIlk = true; }
function duraklat(a) { if (yukluyor || durum !== 'yaris' && durum !== 'sayim' || dura === a) return; dura = a; Girdi.birak(); Girdi.etkin(!a); sesle('muzikAyar', !a); gosterge.dura = a; sonT = 0; bildir('duraklat', { acik: a }); }

/* ---------- Görsel güncelleme ---------- */
const rk = n => (Math.random() - .5) * n;
function gorsel(dt) {
  const S = dunya.S, tz = S.toz, yogun = Kalite.k.parca / 700, kirBoy = S.kar || S.yagis === 'kar', oyunda = durum !== 'vitrin';
  for (const c of A) {
    const m = c.m, s = Math.sin(c.h), k = Math.cos(c.h), v = Math.abs(c.sp), ile = s * c.tx + k * c.tz, tume = Math.abs(c.d) > T.w ? -.04 : .06 * (1 - Math.abs(c.d) / T.w);
    c.gy += (c.y + tume - c.gy) * Math.min(1, dt * 25); const rahat = c.disari ? Math.sin(zaman * 47 + c.i) * .03 * Math.min(1, v / 20) : 0;
    m.g.position.set(c.x, c.gy + rahat, c.z); m.g.rotation.set(-Math.atan(c.egim) * ile, c.h, 0);
    c.yat = (c.yat || 0) + (kis(c.don * v * .0022 + c.kayma * -.12, -.12, .12) - (c.yat || 0)) * Math.min(1, dt * 7); c.dal = (c.dal || 0) + ((c.fren ? .045 : c.nos || c.itis > 0 ? -.05 : -.012) - (c.dal || 0)) * Math.min(1, dt * 6); m.kasa.rotation.set(c.dal, 0, c.yat);
    for (let i = 0; i < 4; i++) { const t = m.tek[i]; t.rotation.y = i < 2 ? -c.don * .42 - (c.drift ? c.kayma * .9 : 0) : 0; t.children[0].rotation.x += c.sp / m.yari * dt; }
    if (c.disari && v > 8 && !dura) m.boya._kir.value = Math.min(.75, m.boya._kir.value + dt * .09); // yol dışında kirlenir
    m.stop.emissiveIntensity = c.fren ? 2.4 : .7; const al = (c.nos || c.itis > 0) && oyunda && durum !== 'sayim'; m.alev.visible = al; if (al) m.alev.scale.set(1, 1, .7 + Math.random() * .7);
    if (dura || !oyunda || durum === 'sayim') { c.izVar = false; continue; }
    const ku = c.ben || Math.abs(c.x - ben.x) + Math.abs(c.z - ben.z) < 90; if (!ku) { c.carp = 0; c.pedSes = 0; c.izVar = false; continue; } // uzaktakilere parçacık harcama
    const u = m.arka, q = m.iz, lx = c.x + s * u + k * q, lz = c.z + k * u - s * q, rx = c.x + s * u - k * q, rz = c.z + k * u + s * q;
    const kayiyor = Math.abs(c.kayma) > .2 && v > 12 || (c.fren && v > 25);
    if (kayiyor && !c.disari) {
      const y = c.gy + .05, nx = k * .12, nz = -s * .12, L = c.izA || (c.izA = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]), e = c.izB || (c.izB = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]); yaz5(e[0], lx - nx, y, lz - nz, lx + nx, lz + nz); yaz5(e[1], rx - nx, y, rz - nz, rx + nx, rz + nz);
      if (c.izVar && Math.hypot(L[0][0] - e[0][0], L[0][2] - e[0][2]) < 6) { efekt.iz(L[0], e[0]); efekt.iz(L[1], e[1]); } c.izA = e; c.izB = L; c.izVar = true;
      if (Math.random() < dt * 45 * yogun) { const r = kirBoy ? 0xf4f8fc : dunya.gece ? 0xa9a4bc : 0xf4eee6; efekt.at(lx, y + .15, lz, rk(2), .8, rk(2), r, .9, .8, 2.6, .34); efekt.at(rx, y + .15, rz, rk(2), .8, rk(2), r, .9, .8, 2.6, .34); }
    } else c.izVar = false;
    if (T.su && Math.abs(c.s - T.su.s) < T.su.yari && v > 5) { // dere: su sıçrar, çamur yıkanır
      m.boya._kir.value = Math.max(.02, m.boya._kir.value - dt * 1.2); if (c.ben && !c.suda) sesle('su', Math.min(1, v / 35)); c.suda = 1;
      for (let i = -1; i < 2; i += 2) if (Math.random() < dt * 80 * yogun) efekt.at(i > 0 ? lx : rx, T.su.y + .1, i > 0 ? lz : rz, k * i * (2 + Math.random() * 3) + s * v * .35, 2 + Math.random() * v * .07, -s * i * (2 + Math.random() * 3) + k * v * .35, 0xe4f3f2, .5, .65, 1.8, .5, 9);
    } else c.suda = 0;
    if ((dunya.S.yagis || dunya.S.kar) && !c.disari && v > 18 && Math.random() < dt * 34 * yogun) efekt.at(Math.random() > .5 ? lx : rx, c.gy + .2, Math.random() > .5 ? lz : rz, rk(1.5) + s * v * .25, 1.2, rk(1.5) + k * v * .25, dunya.gece ? 0x8d93b0 : 0xe6eef4, .8, .55, 2.6, .2);
    if (c.disari && v > 8 && Math.random() < dt * 60 * yogun) { const i = Math.random() > .5; efekt.at(i ? lx : rx, c.gy + .2, i ? lz : rz, rk(3), 1.6, rk(3), tz, 1.1, .9, 2.4, .5); }
    if (c.carp > 0) { if (c.ben) { sesle('carp', c.carp); bildir('carp', { guc: Math.min(1, c.carp / 25) }); if (!azHareket) sarsinti = Math.min(1, sarsinti + c.carp * .03); }
      for (let i = 0; i < Math.min(14, c.carp) * yogun; i++) efekt.at(c.x + rk(2), c.gy + .6, c.z + rk(2), rk(12) + s * c.sp * .6, Math.random() * 6, rk(12) + k * c.sp * .6, 0xffc85a, .16, .5, 0, 1, 16); c.carp = 0; }
    if (c.pedSes) { if (c.ben) { sesle('ped'); not('Hız şeridi!', 'iyi'); bildir('nitro'); } c.pedSes = 0; }
  }
  if (hayM) hayaletAdim(); if (!dura) efekt.adim(dt);
}
const yaz5 = (a, b, c, d, e, f) => { a[0] = b; a[1] = c; a[2] = d; a[3] = e; a[4] = f; };
function hayaletAdim() { const h = hayalet, t = (sure - turBas) * 8, i = Math.floor(t), f = t - i, a = 1 + i * 4, b = a + 4; const v = durum === 'yaris' && ben.toplam >= 0 && b + 3 < h.length; hayM.g.visible = v; if (!v) return;
  const g = hayM.g, y = h[a + 3] / 1000; g.position.set((h[a] + (h[b] - h[a]) * f) / 20, (h[a + 1] + (h[b + 1] - h[a + 1]) * f) / 20, (h[a + 2] + (h[b + 2] - h[a + 2]) * f) / 20); g.rotation.y = y + sar(h[b + 3] / 1000 - y) * f; }
const KAMERA = [[6.6, 2.7, 7, 1.0], [10, 4.4, 8, 1.0], [-.35, 1.32, 20, 1.1]];
function kamera(dt) {
  const c = ben, v = Math.abs(c.sp), taban = 62; let fov = taban;
  if (durum === 'vitrin' || durum === 'bitti') {
    izle += dt; const a = izle * (azHareket ? 0 : .17) + 2.4 + c.h, r = durum === 'vitrin' ? 7.4 : 9.5; HD.set(c.x + Math.sin(a) * r, c.gy + (durum === 'vitrin' ? 1.9 : 2.5) + Math.sin(izle * .21) * .7, c.z + Math.cos(a) * r); // araç çevresinde süzülür
    const p = _yer; p.i = c.i; p.x = HD.x; p.z = HD.z; p.s = 0; p.toplam = 0; yerBul(T, p); const M = T.w + 4; if (Math.abs(p.d) > M) { const f = Math.sign(p.d) * (Math.abs(p.d) - M); HD.x += p.tz * f; HD.z -= p.tx * f; }
    HD.y = Math.max(HD.y, p.y + 1.1); camP.copy(HD); camB.set(c.x, c.gy + .7, c.z); fov = durum === 'vitrin' ? 42 : 50;
  } else {
    const q = KAMERA[kamNo], b = q[2], hedef = kamNo === 2 ? c.h : c.h - c.kayma * .55, hiz = c.nos || c.itis > 0;
    camYon = camIlk || kamNo === 2 ? hedef : camYon + sar(hedef - camYon) * (1 - Math.exp(-dt * 7)); const u = q[0] + (kamNo === 2 ? 0 : (hiz ? 1.1 : 0) + v * .012); c.uz = camIlk ? u : c.uz + (u - c.uz) * Math.min(1, dt * 4);
    const s = Math.sin(camYon), k = Math.cos(camYon), e = c.egim * (s * c.tx + k * c.tz); camP.set(c.x - s * c.uz, c.gy + q[1] - e * c.uz * .75, c.z - k * c.uz); camB.set(c.x + s * b, c.gy + q[3] + e * b * .8, c.z + k * b);
    fov = taban + v * .16 + (hiz ? 9 : 0);
    if (durum === 'sayim' && geri > 3.4 && tanitim) { const m = dunya.simge, f = kis((geri - 3.4) / tanitim, 0, 1), t = f * f * (3 - 2 * f), r = Math.max(m.r * 1.2 + 8, m.s.h * 1.7, 26), a = m.a + (f - .5) * .5, h = Math.min(m.s.h * .55, 60) + 5; tanB.set(m.x, m.y + Math.min(m.s.h * .42, 45), m.z); tanP.set(m.x + Math.sin(a) * r, m.y + h, m.z + Math.cos(a) * r); tanP.y = Math.max(tanP.y, dunya.zemin(tanP.x, tanP.z) + 4); camP.lerp(tanP, t); camB.lerp(tanB, Math.min(1, t * 1.6)); } // önce ilin simgesi gösterilir
    if (!azHareket) { const w = sarsinti * .35 + (c.nos ? .025 : 0) + (c.disari ? v * .0009 : 0); camP.x += rk(w); camP.y += rk(w); }
  }
  if (kam.aspect < .8) fov += 12; sarsinti *= Math.exp(-dt * 5); const yf = camIlk ? fov : kam.fov + (fov - kam.fov) * Math.min(1, dt * 4); if (Math.abs(yf - kam.fov) > .01 || camIlk) { kam.fov = yf; kam.updateProjectionMatrix(); } kam.position.copy(camP); kam.lookAt(camB); kam.updateMatrixWorld(); camIlk = false;
  // kamerayla aracımızın arasına giren rakip görüşü kapatmasın
  for (const o of A) if (o !== c && !o.elendi) { const dx = o.x - camP.x, dz = o.z - camP.z; o.m.g.visible = !(kamNo !== 2 && durum === 'yaris' && dx * dx + dz * dz < 24); }
  c.m.g.visible = !(kamNo === 2 && (durum === 'yaris' || durum === 'sayim'));
  const s = Math.sin(c.h), k = Math.cos(c.h);
  if (Kalite.k.golge) { const g = dunya.gunes, f = durum === 'vitrin' ? 0 : 32, sx = c.x + Math.sin(camYon) * f, sz = c.z + Math.cos(camYon) * f; g.target.position.set(Math.round(sx * 4) / 4, Math.round(c.gy), Math.round(sz * 4) / 4); g.position.copy(g.target.position).addScaledVector(dunya.gyon, 160); }
  if (dunya.farl) { dunya.farl.position.set(c.x + s * 1.9, c.gy + 1, c.z + k * 1.9); dunya.farl.target.position.set(c.x + s * 26, c.gy - .4, c.z + k * 26); }
  if (dunya.farYer) { dunya.farYer.position.set(c.x, c.gy + .16, c.z); dunya.farYer.rotation.set(-Math.atan(c.egim) * (s * c.tx + k * c.tz), c.h, 0, 'YXZ'); }
}
const _yer = {};
function gostergeYaz() {
  const g = gosterge, c = ben; g.durum = durum; g.geri = Math.max(0, geri); g.sira = c.sira || 1; g.arac = A.length; g.turlar = T.def.tur; g.tur = kis(Math.floor(c.toplam / T.L) + 1, 1, T.def.tur); g.sure = sure; g.tur_sure = sure - turBas; g.enTur = enTur; g.hiz = Math.abs(c.sp) * 3.6; g.nitro = c.nitro; g.nos = c.nos || c.itis > 0; g.drift = Math.round(drift.anlik); g.driftCarpan = drift.carpan; g.driftPuan = Math.round(drift.banka + drift.anlik * drift.carpan); g.kalan = Math.max(0, kalan); g.ters = tersSure > .8; g.dura = dura; g.ilerleme = kis(c.toplam / (T.L * T.def.tur), 0, 1);
  let on = null; for (const a of A) if (a.sira === c.sira - 1) on = a; else if (c.sira === 1 && a.sira === 2) on = a; g.fark = on ? (on.toplam - c.toplam) / Math.max(12, Math.abs(c.sp)) : 0;
  g.araclar.length = A.length; for (let i = 0; i < A.length; i++) { const a = A[i], o = g.araclar[i] || (g.araclar[i] = {}); o.x = a.x; o.z = a.z; o.ben = !!a.ben; o.renk = a.renk; }
}

/* ---------- Çizim döngüsü ---------- */
const gizle = [];
function sahneCiz() {
  const k = Kalite.k, a = Kalite.ayarci.ask; if (dunya.su && kostikler) kostikler.ciz(ciz, zaman);
  if (k.ayna && dunya.islak && !a.ayna) { const c = ben; gizle.length = 0; gizle.push(...dunya.aynasiz, efekt.izler, efekt.nokta); if (dunya.hava) gizle.push(dunya.hava.M); for (const q of A) gizle.push(q.m.temas); ayna.ciz(dunya.sahne, kam, c.x, c.gy, c.z, -c.egim * c.tx, 1, -c.egim * c.tz, gizle); } else ayna.kapat();
  if (k.hdr) ortulme.ciz(dunya.sahne, kam, Math.min(170, dunya.S.sis[2] * .3), !!k.ao && !a.ao, k.sis && !a.sis && dunya.sisYer ? sisIslev : null, k.parla && !a.parla ? dunya.S.parla : 0); else ciz.render(dunya.sahne, kam);
}
const sisIslev = U => sisGuncelle(U, dunya, kam, zaman, A);
let uykuda = false, sonT = 0, hzO = [], kareS = 0;
function dongu(t) {
  requestAnimationFrame(dongu); if (!dunya || yukluyor || uykuda || kayip || !ben || durum === 'bos' || durum === 'yukleme') { sonT = 0; return; }
  if (sonT) { const h = t - sonH; if (h > 3 && h < 40) { hzO.push(h); if (hzO.length > 60) { hzO.sort((a, b) => a - b); hz = Math.max(dura || durum === 'vitrin' ? 60 : hz, Math.round(1000 / hzO[20])); hzO.length = 0; } } } sonH = t;
  const sn = durum === 'vitrin' ? Math.min(60, Kalite.sinir) : Kalite.sinir; if (sonT && t - sonT < (kareBolen(sn) - .4) * 1000 / hz) return; // kare sınırı
  const ham = sonT ? (t - sonT) / 1000 : .016; sonT = t; const dt = Math.min(.05, ham);
  if (tazeGerek) tazele(); if (dura) { if (!kareS++) sahneCiz(); return; } kareS = 0;
  zaman += dt; const n = Math.ceil(dt * 91); for (let i = 0; i < n; i++) adim(dt / n);
  if (Kalite.ayarci.olc(ham * 1000, etkinHz(sn))) { boyut(); dunya.gunes.golgeKur(Kalite.k.pcss && !Kalite.ayarci.ask.pcss); }
  gorsel(dt); kamera(dt); dunya.guncelle(zaman, kam, innerHeight * ciz.getPixelRatio()); if (durum !== 'vitrin') gostergeYaz(); gosterge.kare = Kalite.ayarci.kare;
  const c = ben, ya = durum === 'yaris' || durum === 'sayim'; Ses.motor(c.sp, durum === 'sayim' ? 0 : !c.fren, Math.abs(c.kayma) > .2 && !c.disari ? Math.abs(c.kayma) * .5 : 0, c.nos || c.itis > 0, ya); Ses.muzik(); if (ya) { const z = !c.disari ? 'asfalt' : dunya.S.kar ? 'kar' : 'toprak'; if (z !== zeminS) sesle('zemin', zeminS = z); } if (ya && A.length > 1 && Ses.rakip) rakipSes();
  ciz.info.reset(); sahneCiz();
}
// Sınırlayıcı ekran karelerini tam sayı atlar; sınıra en yakın bölen seçilir: 60 sınırı 90 Hz'de 90, 120 Hz'de 60, 144 Hz'de 72 verir
const kareBolen = sn => Math.max(1, Math.ceil(hz / sn - .51)), etkinHz = sn => hz / kareBolen(sn);
let sonH = 0, zeminS = '';
function rakipSes() { let en = 1e9, r = null; for (const c of A) if (!c.ben) { const u = (c.x - ben.x) ** 2 + (c.z - ben.z) ** 2; if (u < en) { en = u; r = c; } } if (r) { const dx = r.x - ben.x, dz = r.z - ben.z, u = Math.sqrt(en) || 1; Ses.rakip(u, -(dx * Math.cos(camYon) - dz * Math.sin(camYon)) / u, r.sp - ben.sp); } }

/* ---------- Bağlantılar ---------- */
Girdi.olay('kamera', () => O.kamera()); Girdi.olay('yolaDon', yolaDon); Girdi.olay('duraklat', () => duraklat(true));
addEventListener('resize', () => { if (ciz) { boyut(); kareS = 0; } });
const arka = () => { Girdi.birak(); if (durum === 'yaris' || durum === 'sayim') duraklat(true); sesle('durdur'); }, on = () => { sonT = 0; sesle('surdur'); };
document.addEventListener('visibilitychange', () => document.hidden ? arka() : on()); addEventListener('uygulama-durdu', arka); addEventListener('uygulama-surdu', on); addEventListener('blur', () => { if (!oto && (durum === 'yaris' || durum === 'sayim')) duraklat(true); });
try { if (window.Kopru) hz = Math.max(60, JSON.parse(window.Kopru.cihaz()).hz || 60); } catch (e) { hz = 60; }
const O = { gosterge, uyu(v) { uykuda = !!v; if (!v) { kareS = 0; Kalite.ayarci.sifirla(); } }, // tuvalin görünmediği ekranlarda çizimi durdurur
   pist, basla, vitrin, duraklat, yolaDon, hedefler, dinle(ad, f) { (dinleyen[ad] = dinleyen[ad] || []).push(f); },
  kaydir(x, y) { kayX = x; kayY = y; if (kam) kaydirUygula(); }, birak() { if (durum === 'bos') return; yukNo++; durum = 'bitti'; dura = false; Girdi.etkin(false); sesle('muzikAyar', false); gosterge.durum = durum; istek = { ...istek, mod: undefined }; },
  kamera() { kamNo = (kamNo + 1) % 3; camIlk = true; return kamNo; }, kameraSec(n) { kamNo = n; camIlk = true; }, azHareket(v) { azHareket = v; }, pistAl: p => pistAl(ilBul(p)), get hz() { return hz; } };
ciziciKur(); requestAnimationFrame(dongu);
if (oto) window.__o = { get ben() { return ben; }, get A() { return A; }, get durum() { return durum; }, get dunya() { return dunya; }, get ciz() { return ciz; }, get T() { return T; }, adim, gorsel, kamera, sahneCiz, kam, boyut, bilgi: () => ciz.info.render, bellek: () => ciz.info.memory,
  kare(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { zaman += dt; adim(dt); gorsel(dt); kamera(dt); } gostergeYaz(); dunya.guncelle(zaman, kam, innerHeight); ciz.info.reset(); sahneCiz(); }, duruver() { yukluyor = 1; }, koyul(x) { yukluyor = x; }, tanit(v) { tanitim = v; if (v) geri = 3.5 + v; } };
return O;
})();
