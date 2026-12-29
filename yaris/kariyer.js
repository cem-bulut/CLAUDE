// Kariyer: kayıt, para, yıldız, bölge açma, garaj alışverişi, günlük yarış, başarım, hayalet. DOM yok; Node'da sınanır.
const Kariyer = (() => {
  const ANAHTAR = 'ralli-kayit', YEDEK = 'ralli-kayit-yedek', HAYALET = 'ralli-hayalet', EN_COK_HAYALET = 20;
  const MODLAR = ['yaris', 'eleme', 'zaman', 'drift'], PARCALAR = ['motor', 'lastik', 'nitro'], EN_SEVIYE = 5;
  const BOLGE = { marmara: 'Marmara', ege: 'Ege', akdeniz: 'Akdeniz', icanadolu: 'İç Anadolu', karadeniz: 'Karadeniz', doguanadolu: 'Doğu Anadolu', guneydogu: 'Güneydoğu Anadolu' };
  // Açık illerin her birinden tek yıldız almak bir sonraki bölgeye yeter; oyuncu hiç kürsüye çıkamasa bile zaman turunu bitirerek ilerler (sinama/kariyer.js denetler).
  const ESIK = [0, 8, 18, 30, 40, 54, 66];
  const DENGE = {
    sira: [800, 600, 450, 300, 220, 160], sure: [0, 300, 450, 600], zorluk: [.8, 1, 1.3], ilZorluk: .15, eleme: 1.1, yildiz: 150, temiz: .1, rekor: 200, bolge: 1000,
    yukseltme: [2000, 2800, 3900, 5400, 7500], sinif: { C: 1, B: 1.4, A: 1.9, S: 2.6 },
    gunluk: 1500, seri: 250, enSeri: 7,
  };
  const kis = (v, a, b) => v < a ? a : v > b ? b : v;
  const say = (v, y, a = 0, b = 1e12) => typeof v === 'number' && isFinite(v) ? kis(v, a, b) : y;
  const tam = (v, a, b) => Math.floor(say(v, 0, a, b)); // tam sayı; | 0 büyük sayıda taşar
  const nesne = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const ozet = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const gunAdi = t => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const oncekiGun = g => { const [y, a, d] = g.split('-').map(Number); return gunAdi(new Date(y, a - 1, d - 1, 12)); };

  const AYAR = { kalite: 'oto', kareSiniri: 60, fps: false, kontrol: 'dugme', solak: false, hassas: 1, muzik: .6, efekt: .8, titresim: true, birim: 'km', azHareket: 'oto', zorluk: 1, mod: 'yaris' };
  const AYAR_SINIR = { kalite: ['oto', 0, 1, 2, 3, 4], kareSiniri: [30, 60, 90, 120], kontrol: ['dugme', 'kaydirma', 'egim'], hassas: [.5, 1.5], muzik: [0, 1], efekt: [0, 1], birim: ['km', 'mil'], azHareket: ['oto', 'acik', 'kapali'], zorluk: [0, 1, 2], mod: MODLAR };
  const ISTATISTIK = ['yaris', 'galibiyet', 'podyum', 'temiz', 'cetin', 'eleme', 'rekor', 'nitro', 'enHiz', 'driftPuan', 'drift3', 'gunluk', 'kazanilan', 'sure'];

  const bos = () => ({ surum: SURUM, para: 0, ev: 0, bolgeler: [], iller: {}, araclar: {}, arac: '', renk: null, gunluk: { gun: '', seri: 0, enSeri: 0 }, basarim: {}, ist: {}, ayar: { ...AYAR }, ogretim: false, son: 0 });

  // GOC[n]: n sürümlü kaydı n+1 yapar. Yeni alan eklemek için göç gerekmez (temizle varsayılanı koyar); anlam değişince ekleyin.
  const GOC = [
    (k, depo) => { // 0: üç pistli ilk oyunun ayrı anahtarları
      const oku = a => { try { return JSON.parse(depo.getItem('ralli-' + a)); } catch { return null; } };
      const e = nesne(oku('ayar')); k.ayar = { ...nesne(k.ayar) }; k.iller = { ...nesne(k.iller) };
      if ([0, 1, 2].includes(e.zor)) k.ayar.zorluk = e.zor; if (oku('ses') === 0) { k.ayar.muzik = 0; k.ayar.efekt = 0; }
      for (const [ad, p] of [['kapadokya', 50], ['yayla', 53], ['istanbul', 34]]) { const r = nesne(oku('rekor-' + ad)); if (r.yaris > 0) k.iller[p] = { y: 1, n: 1, yaris: { t: r.yaris }, tur: r.tur }; }
      return k;
    },
  ];
  const SURUM = GOC.length;

  function gocEt(k, depo, zincir = GOC) {
    k = { ...nesne(k) }; let s = tam(k.surum);
    while (s < zincir.length) { k = zincir[s](k, depo) || k; k.surum = ++s; }
    return k;
  }
  // Her alanı türüne ve sınırına çeker; bozuk parça yalnız kendini yitirir
  function temizle(h, araclar) {
    h = nesne(h); const k = bos(), id = araclar.map(a => a.id);
    k.surum = Math.max(SURUM, tam(h.surum)); k.para = tam(h.para); k.ev = tam(h.ev, 0, 81); k.son = tam(h.son, 0, 81); k.ogretim = h.ogretim === true;
    k.bolgeler = (Array.isArray(h.bolgeler) ? h.bolgeler : []).filter((b, i, d) => BOLGE[b] && d.indexOf(b) === i);
    for (const p in nesne(h.iller)) {
      const e = nesne(h.iller[p]); if (!(+p >= 1 && +p <= 81 && Number.isInteger(+p))) continue;
      const y = { y: tam(e.y, 0, 3), n: tam(e.n) }; if (say(e.tur, 0) > 0) y.tur = e.tur;
      for (const m of MODLAR) { const r = nesne(e[m]), c = {}; if (say(r.s, 0) >= 1) c.s = kis(r.s | 0, 1, 6); if (say(r.t, 0) > 0) c.t = r.t; if (say(r.p, 0) > 0) c.p = Math.round(r.p); if (say(r.y, 0) > 0) c.y = kis(r.y | 0, 1, 3); if (Object.keys(c).length) y[m] = c; }
      if (y.n || y.y) k.iller[p] = y;
    }
    for (const a in nesne(h.araclar)) { const e = nesne(h.araclar[a]), c = {}; for (const q of PARCALAR) c[q] = tam(e[q], 0, EN_SEVIYE); if (Number.isInteger(e.renk)) c.renk = kis(e.renk, 0, 0xffffff); k.araclar[a] = c; }
    if (id.length && !k.araclar[id[0]]) k.araclar[id[0]] = { motor: 0, lastik: 0, nitro: 0 };
    k.arac = k.araclar[h.arac] && (!id.length || id.includes(h.arac)) ? h.arac : id[0] || '';
    const g = nesne(h.gunluk); k.gunluk = { gun: /^\d{4}-\d\d-\d\d$/.test(g.gun) ? g.gun : '', seri: tam(g.seri), enSeri: tam(g.enSeri) };
    for (const b of BASARIMLAR) if (nesne(h.basarim)[b.id]) k.basarim[b.id] = 1;
    for (const a of ISTATISTIK) k.ist[a] = say(nesne(h.ist)[a], 0);
    const ay = nesne(h.ayar); for (const a in AYAR) { const v = ay[a], s = AYAR_SINIR[a]; if (typeof AYAR[a] === 'boolean') { if (typeof v === 'boolean') k.ayar[a] = v; } else if (typeof AYAR[a] === 'number' && s.length === 2) k.ayar[a] = say(v, AYAR[a], s[0], s[1]); else if (s.includes(v)) k.ayar[a] = v; }
    return k;
  }

  const damgaSay = (k, en = 1) => { let n = 0; for (const p in k.iller) if (k.iller[p].y >= en) n++; return n; };
  const BASARIMLAR = [
    ['kontak', 'Kontak', 'İlk yarışını bitir', 1, k => k.ist.yaris, 200],
    ['kupa', 'İlk kupa', 'Bir yarış kazan', 1, k => k.ist.galibiyet, 300],
    ['kupa10', 'Raf doluyor', '10 yarış kazan', 10, k => k.ist.galibiyet, 1500],
    ['kupa50', 'Kupa dolabı', '50 yarış kazan', 50, k => k.ist.galibiyet, 6000],
    ['podyum25', 'Kürsü müdavimi', '25 kez ilk üçe gir', 25, k => k.ist.podyum, 2500],
    ['yaris100', 'Yolların tozu', '100 yarış bitir', 100, k => k.ist.yaris, 5000],
    ['temiz', 'Çiziksiz', 'Hiç çarpmadan bitir', 1, k => k.ist.temiz, 500],
    ['temiz15', 'Cilası üstünde', '15 yarışı çarpmadan bitir', 15, k => k.ist.temiz, 3000],
    ['cetin', 'Çetin ceviz', 'Çetin rakiplere karşı kazan', 1, k => k.ist.cetin, 1000],
    ['cetin20', 'Rakip tanımaz', 'Çetin rakiplere karşı 20 kez kazan', 20, k => k.ist.cetin, 6000],
    ['eleme', 'Son kalan', 'Bir eleme yarışı kazan', 1, k => k.ist.eleme, 800],
    ['eleme10', 'Elenmez', '10 eleme yarışı kazan', 10, k => k.ist.eleme, 3500],
    ['hayalet', 'Kendini geç', 'Zaman turunda kendi rekorunu kır', 1, k => k.ist.rekor, 600],
    ['hayalet10', 'Saatle yarışan', '10 kez kendi rekorunu kır', 10, k => k.ist.rekor, 3000],
    ['yanyan', 'Yan yan', 'Drift modunda 3 yıldız al', 1, k => k.ist.drift3, 800],
    ['yanyan10', 'Lastik düşmanı', '10 ilde drift 3 yıldızı al', 10, k => k.ist.drift3, 4000],
    ['nitro', 'Mavi alev', 'Toplam 2 dakika nitro kullan', 120, k => Math.floor(k.ist.nitro), 1000],
    ['hiz250', 'Rüzgâr gibi', 'Saatte 250 km hıza ulaş', 250, k => Math.floor(k.ist.enHiz), 700],
    ['hiz300', 'Ses getiren', 'Saatte 300 km hıza ulaş', 300, k => Math.floor(k.ist.enHiz), 3000],
    ['garaj2', 'İkinci anahtar', 'Yeni bir araç satın al', 2, k => Object.keys(k.araclar).length, 700],
    ['garaj5', 'Koleksiyoncu', '5 araca sahip ol', 5, k => Object.keys(k.araclar).length, 3000],
    ['tamguc', 'Tam güç', 'Bir aracın bütün yükseltmelerini tamamla', 15, k => Object.values(k.araclar).reduce((m, a) => Math.max(m, a.motor + a.lastik + a.nitro), 0), 3000],
    ['damga10', 'Yola çıktık', '10 ilin damgasını al', 10, k => damgaSay(k), 1500],
    ['damga40', 'Yarı yol', '40 ilin damgasını al', 40, k => damgaSay(k), 6000],
    ['damga81', '81 ilin yolcusu', 'Bütün illerin damgasını al', 81, k => damgaSay(k), 25000],
    ['altin10', 'Altın damga', '10 ilde 3 yıldıza ulaş', 10, k => damgaSay(k, 3), 3000],
    ['altin81', 'Anadolu efsanesi', '81 ilde 3 yıldıza ulaş', 81, k => damgaSay(k, 3), 50000],
    ['bolge7', 'Yedi bölge', 'Bütün bölgeleri aç', 7, k => k.bolgeler.length, 5000],
    ['memleket', 'Memleket yolu', 'Ana ilinde 3 yıldıza ulaş', 3, k => (k.iller[k.ev] || {}).y || 0, 500],
    ['seri7', 'Her gün yolda', '7 gün üst üste günlük yarışı tamamla', 7, k => k.gunluk.enSeri, 4000],
  ].map(([id, ad, ac, hedef, deger, odul]) => ({ id, ad, ac, hedef, deger, odul }));

  /* ---------- Hayalet sıkıştırma: sütun farkları, değişken uzunluklu, yazdırılabilir karakter ---------- */
  const HARF = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function sikistir(d) {
    if (!Array.isArray(d) || !d.length) return null;
    const ic = Array.isArray(d[0]) ? d[0].length : 0, duz = ic ? [].concat(...d) : d; if (!duz.every(v => typeof v === 'number' && isFinite(v)) || ic && duz.length !== d.length * ic) return null;
    const olcek = duz.every(Number.isInteger) ? 1 : 100, q = duz.map(v => Math.round(v * olcek)); let en = null, enA = 0;
    for (const a of ic ? [ic] : [1, 2, 3, 4, 5, 6, 7, 8]) {
      let s = ''; for (let i = 0; i < q.length; i++) { const f = q[i] - (i >= a ? q[i - a] : 0); let z = f < 0 ? -f * 2 - 1 : f * 2; do { const b = z % 32; z = Math.floor(z / 32); s += HARF[b + (z ? 32 : 0)]; } while (z); }
      if (!en || s.length < en.length - 4) { en = s; enA = a; }
    }
    return `${ic ? 'i' : 'd'}${enA}${olcek === 1 ? '' : 'y'}:${en}`;
  }
  function ac(s) {
    const e = /^([id])(\d+)(y?):([\w-]+)$/.exec(s || ''); if (!e) return null;
    const a = +e[2], o = []; let z = 0, c = 1;
    for (const h of e[4]) { const b = HARF.indexOf(h); z += (b % 32) * c; if (b >= 32) { c *= 32; continue; } o.push((z % 2 ? -(z + 1) / 2 : z / 2) + (o.length >= a ? o[o.length - a] : 0)); z = 0; c = 1; }
    const d = e[3] ? o.map(v => v / 100) : o; if (e[1] === 'd') return d;
    const r = []; for (let i = 0; i < d.length; i += a) r.push(d.slice(i, i + a)); return r;
  }

  const bellek = () => { const m = {}; return { getItem: a => a in m ? m[a] : null, setItem: (a, v) => { m[a] = String(v); }, removeItem: a => { delete m[a]; } }; };

  /* kur({ depo, iller, bolgeler, araclar, harita, saat }) */
  function kur(s = {}) {
    let depo = s.depo; if (!depo) { try { depo = localStorage; depo.getItem(ANAHTAR); } catch { depo = bellek(); } }
    const iller = s.iller || [], araclar = s.araclar || [], harita = s.harita || null, saat = s.saat || (() => new Date());
    const SIRA = (s.bolgeler || Object.keys(BOLGE).map((id, i) => ({ id, sira: i }))).slice().sort((a, b) => a.sira - b.sira).map(b => b.id);
    const ilP = {}; iller.forEach(i => { ilP[i.plaka] = i; }); const bolgeIlleri = {}; iller.forEach(i => (bolgeIlleri[i.bolge] = bolgeIlleri[i.bolge] || []).push(i));
    const aracP = {}; araclar.forEach(a => { aracP[a.id] = a; });
    let k, hy, durum = 'yeni', yedeklendi = false;
    const oku = a => { try { const h = depo.getItem(a); if (!h) return null; const v = JSON.parse(h); return v && typeof v === 'object' && !Array.isArray(v) ? v : false; } catch { return false; } };

    function yukle() {
      const ana = oku(ANAHTAR), yed = ana ? null : oku(YEDEK), h = ana || yed;
      durum = ana ? 'tamam' : yed ? 'yedek' : ana === false ? 'bozuk' : 'yeni';
      if (durum === 'bozuk') try { depo.setItem(ANAHTAR + '-bozuk', depo.getItem(ANAHTAR)); } catch {}
      k = temizle(gocEt(h || {}, depo), araclar); hy = {}; { const h = nesne(oku(HAYALET)); for (const p in h) if (ilP[p] && h[p] && typeof h[p].v === 'string') hy[p] = h[p]; } bolgeAc(); basarimTara(false);
      return k;
    }
    function yaz(a, v) {
      for (;;) { try { depo.setItem(a, v); return true; } catch { if (!hayaletAt()) return false; } } // kota doldu: en eski hayaleti feda et
    }
    function kaydet() {
      if (!yedeklendi) { yedeklendi = true; const e = oku(ANAHTAR); if (e) yaz(YEDEK, JSON.stringify(e)); } // oturum başındaki sağlam kayıt yedektir
      return yaz(ANAHTAR, JSON.stringify(k));
    }

    /* ---------- Bölge ve il ---------- */
    const yildizlar = () => { let n = 0; for (const p in k.iller) n += k.iller[p].y; return n; };
    const bolgeOf = p => (ilP[p] || {}).bolge || 'icanadolu';
    // Bir kez açılan bölge kapanmaz; sıra iller.js içindeki BOLGELER sırasıdır
    function bolgeAc() {
      const y = yildizlar(), yeni = [];
      while (k.bolgeler.length < SIRA.length && y >= ESIK[k.bolgeler.length]) { const b = SIRA.find(q => !k.bolgeler.includes(q)); k.bolgeler.push(b); yeni.push(b); }
      return yeni;
    }
    function evSec(p) { if (!ilP[p]) return false; k.ev = p; basarimTara(); kaydet(); return true; }
    const bolgeAcik = b => k.bolgeler.includes(b), ilAcik = p => p === k.ev || bolgeAcik(bolgeOf(p));
    const bolgeEsigi = b => bolgeAcik(b) ? 0 : ESIK[Math.max(k.bolgeler.length, SIRA.indexOf(b))];
    const ilKaydi = p => k.iller[p] || { y: 0, n: 0 };
    const bolgeDurumu = b => { const l = bolgeIlleri[b] || []; return { il: l.length, damga: l.filter(i => ilKaydi(i.plaka).y).length, yildiz: l.reduce((n, i) => n + ilKaydi(i.plaka).y, 0), acik: bolgeAcik(b), esik: bolgeEsigi(b) }; };
    function siradaki(p = k.son || k.ev || 50) {
      const a = harita && harita.iller, uz = q => a && a[p] && a[q] ? Math.hypot(a[p].x - a[q].x, a[p].y - a[q].y) - (a[p].komsu.includes(q) ? 1000 : 0) : Math.abs(q - p);
      if (k.ev && !ilKaydi(k.ev).n) return k.ev;
      for (const en of [0, 1, 2]) { let e = 0, m = 1e9; for (const i of iller) if (i.plaka !== p && ilAcik(i.plaka) && ilKaydi(i.plaka).y <= en) { const u = uz(i.plaka); if (u < m) { m = u; e = i.plaka; } } if (e) return e; }
      const h = iller.filter(i => i.plaka !== p && ilAcik(i.plaka)); return h.length ? h[k.ist.yaris % h.length].plaka : k.ev || 50;
    }

    /* ---------- Yıldız ve ödül ---------- */
    // Sıra her modda motordan gelir; zaman ve drift'te 1/2/3 altın/gümüş/bronz hedefidir, 4 hedefin altında. Zaman turunu bitirmek
    // her durumda bir yıldızdır: yarış kazanamayan oyuncu da ilerler.
    const yildizHesap = r => r.mod === 'zaman' ? (r.enTur > 0 || r.sure > 0 ? kis(4 - (r.sira || 4), 1, 3) : 0) : kis(4 - (r.sira || 6), 0, 3);
    const carpan = (p, z) => DENGE.zorluk[z == null ? 1 : z] * (1 + DENGE.ilZorluk * (((ilP[p] || {}).zorluk || 1) - 1)), yuv = v => Math.round(v / 10) * 10;
    const tabanOdul = (p, mod, z, yildiz, sira) => yuv((mod === 'zaman' || mod === 'drift' ? DENGE.sure[yildiz] * carpan(p, z) : DENGE.sira[kis((sira || 6) - 1, 0, 5)] * (mod === 'eleme' ? DENGE.eleme : 1) * carpan(p, z)));
    const enOdul = (p, mod, z) => tabanOdul(p, mod, z, 3, 1);

    /* ---------- Yarış sonucu ---------- */
    function sonucIsle(r, { gunluk = false } = {}) {
      const p = r.plaka, mod = MODLAR.includes(r.mod) ? r.mod : 'yaris', e = k.iller[p] = { ...ilKaydi(p) }, m = e[mod] = { ...(e[mod] || {}) }, kalem = [], rekor = [], sureli = mod === 'zaman' || mod === 'drift';
      const yildiz = yildizHesap({ ...r, mod }), eskiY = e.y, kazandi = !sureli && r.sira === 1, st = k.ist; r = { sure: 0, enTur: 0, enHiz: 0, nitroSure: 0, driftPuan: 0, ...r };
      const ekle = (ad, miktar) => { if (miktar > 0) kalem.push({ ad, miktar }); };
      e.n++; k.son = p; st.yaris++; st.sure += say(r.sure, 0); st.nitro += say(r.nitroSure, 0); st.enHiz = Math.max(st.enHiz, say(r.enHiz, 0)); st.driftPuan += say(r.driftPuan, 0);
      if (!sureli) { if (r.sira <= 3) st.podyum++; if (kazandi) { st.galibiyet++; if (r.zorluk === 2) st.cetin++; if (mod === 'eleme') st.eleme++; } if (!m.s || r.sira < m.s) m.s = r.sira; }
      ekle(sureli ? 'Yıldız ödülü' : `${r.sira}. sıra`, tabanOdul(p, mod, r.zorluk, yildiz, r.sira));
      if (r.temiz && (sureli ? yildiz : r.sira <= 3)) { st.temiz++; ekle('Çarpmadan', yuv((kalem[0] ? kalem[0].miktar : 0) * DENGE.temiz)); }
      const t = mod === 'zaman' ? r.enTur : mod === 'yaris' ? r.sure : 0; // zaman modunda rekor en iyi turdur
      if (t > 0 && (!m.t || t < m.t)) { if (m.t) { rekor.push('sure'); if (mod === 'zaman') { st.rekor++; ekle('Yeni rekor', DENGE.rekor); } } m.t = t; }
      if (r.enTur > 0 && (!e.tur || r.enTur < e.tur)) { if (e.tur && mod !== 'zaman') rekor.push('tur'); e.tur = r.enTur; }
      if (mod === 'drift' && r.driftPuan > (m.p || 0)) { if (m.p) rekor.push('drift'); m.p = Math.round(r.driftPuan); }
      if (mod === 'drift' && yildiz === 3 && (m.y || 0) < 3) st.drift3++; if (yildiz > (m.y || 0)) m.y = yildiz;
      const yeniYildiz = Math.max(0, yildiz - eskiY); if (yeniYildiz) { e.y = yildiz; ekle(yeniYildiz > 1 ? `${yeniYildiz} yeni yıldız` : 'Yeni yıldız', yeniYildiz * DENGE.yildiz); }
      let gun = null; if (gunluk && yildiz > 0) { gun = gunlukTamamla(gunluk); if (gun) ekle(`Günlük yarış, ${gun.seri}. gün`, gun.odul); }
      const acilan = bolgeAc(); ekle(acilan.length > 1 ? 'Yeni bölgeler' : 'Yeni bölge', acilan.length * DENGE.bolge);
      const para = kalem.reduce((n, q) => n + q.miktar, 0); k.para += para; st.kazanilan += para;
      if (mod === 'zaman' && r.hayalet && t > 0 && m.t === t) hayaletYaz(p, r.hayalet, t);
      const basarim = basarimTara(); kaydet();
      return { yildiz, yeniYildiz, eskiYildiz: eskiY, damga: !eskiY && e.y > 0, altin: eskiY < 3 && e.y === 3, kalem, para, rekor, acilan, basarim, gunluk: gun, siradaki: siradaki(p) };
    }
    function basarimTara(odulle = true) {
      const y = []; for (const b of BASARIMLAR) if (!k.basarim[b.id] && b.deger(k) >= b.hedef) { k.basarim[b.id] = 1; if (odulle) { k.para += b.odul; k.ist.kazanilan += b.odul; } y.push(b); } return y;
    }
    const basarimlar = () => BASARIMLAR.map(b => ({ id: b.id, ad: b.ad, ac: b.ac, hedef: b.hedef, odul: b.odul, deger: Math.min(b.hedef, b.deger(k)), tamam: !!k.basarim[b.id] }));

    /* ---------- Garaj ---------- */
    const seviye = id => { const a = k.araclar[id] || {}; return { motor: a.motor || 0, lastik: a.lastik || 0, nitro: a.nitro || 0 }; };
    const yukseltmeFiyati = (id, q) => { const n = seviye(id)[q]; return n >= EN_SEVIYE ? 0 : yuv(DENGE.yukseltme[n] * (DENGE.sinif[(aracP[id] || {}).sinif] || 1)); };
    function satinAl(id) { const a = aracP[id]; if (!a || k.araclar[id] || k.para < a.fiyat) return null; k.para -= a.fiyat; k.araclar[id] = { motor: 0, lastik: 0, nitro: 0 }; k.arac = id; const basarim = basarimTara(); kaydet(); return { basarim }; }
    function yukselt(id, q) { const f = yukseltmeFiyati(id, q); if (!k.araclar[id] || !PARCALAR.includes(q) || !f || k.para < f) return null; k.para -= f; k.araclar[id][q]++; const basarim = basarimTara(); kaydet(); return { basarim }; }
    function aracSec(id) { if (!k.araclar[id] || !aracP[id]) return false; k.arac = id; kaydet(); return true; }
    const renkAl = (id = k.arac) => { const a = k.araclar[id]; return a && a.renk != null ? a.renk : ((aracP[id] || {}).renkler || [0xef4a32])[0]; };
    function renkSec(id, r) { if (!k.araclar[id]) return false; k.araclar[id].renk = r; kaydet(); return true; }

    /* ---------- Günlük yarış ---------- */
    function gunluk(gun = gunAdi(saat())) {
      const h = ozet('ralli ' + gun), i = iller.length ? iller[h % iller.length] : { plaka: 1 }, dun = k.gunluk.gun === oncekiGun(gun), ileri = Date.parse(k.gunluk.gun) - Date.parse(gun) > 30 * 864e5, // saat yanlışlıkla çok ileri gittiyse günlük yarış yıllarca kapalı kalmasın
        yapildi = k.gunluk.gun >= gun && !ileri;
      const seri = yapildi ? k.gunluk.seri : dun ? k.gunluk.seri : 0;
      return { gun, plaka: i.plaka, mod: ['yaris', 'yaris', 'eleme', 'zaman', 'drift'][(h >>> 8) % 5], zorluk: 1, seri, yapildi, odul: DENGE.gunluk + DENGE.seri * Math.min(DENGE.enSeri, seri + (yapildi ? 0 : 1)) - DENGE.seri };
    }
    // bas: yarışın başladığı gün. Gece yarısını aşan yarış başladığı güne yazılır, seri kopmaz
    function gunlukTamamla(bas) { const bugun = gunAdi(saat()), g = gunluk(bas === oncekiGun(bugun) ? bas : bugun); if (g.yapildi) return null; k.gunluk = { gun: g.gun, seri: g.seri + 1, enSeri: Math.max(k.gunluk.enSeri, g.seri + 1) }; k.ist.gunluk++; return { seri: g.seri + 1, odul: g.odul }; }

    /* ---------- Hayalet ---------- */
    const enEski = () => { let e = null; for (const p in hy) if (!e || (hy[p].z || 0) < (hy[e].z || 0)) e = p; return e; };
    function hayaletAt() { const e = enEski(); if (!e) return false; delete hy[e]; try { Object.keys(hy).length ? depo.setItem(HAYALET, JSON.stringify(hy)) : depo.removeItem(HAYALET); } catch {} return true; }
    function hayaletYaz(p, d, t) { const v = sikistir(d); if (!v) return false; let z = 0; for (const q in hy) z = Math.max(z, hy[q].z || 0); hy[p] = { v, t, z: z + 1 }; while (Object.keys(hy).length > EN_COK_HAYALET) delete hy[enEski()]; return yaz2(); }
    function yaz2() { for (;;) { try { depo.setItem(HAYALET, JSON.stringify(hy)); return true; } catch { const e = enEski(); if (!e) return false; delete hy[e]; } } }
    const hayalet = p => hy[p] ? ac(hy[p].v) : null;

    /* ---------- Dışa ve içe aktarma ---------- */
    const kodla = m => btoa(unescape(encodeURIComponent(m))), coz = m => decodeURIComponent(escape(atob(m)));
    function disaAktar() { const g = kodla(JSON.stringify(k)); return `RALLI-${ozet(g).toString(36)}-${g}`; }
    function iceAktar(m) {
      const e = /^RALLI-([0-9a-z]+)-([A-Za-z0-9+/=]+)$/.exec(String(m).replace(/\s+/g, '')); if (!e) return 'bicim'; if (ozet(e[2]).toString(36) !== e[1]) return 'eksik';
      let h; try { h = nesne(JSON.parse(coz(e[2]))); } catch { return 'eksik'; } if (say(h.surum, 0) > SURUM) return 'yeni';
      yedeklendi = false; kaydet(); k = temizle(gocEt(h, depo), araclar); bolgeAc(); basarimTara(false); kaydet(); return '';
    }
    function sifirla() { const a = k.ayar; for (const q of [ANAHTAR, YEDEK, HAYALET, ANAHTAR + '-bozuk', 'ralli-ayar', 'ralli-ses', 'ralli-rekor-kapadokya', 'ralli-rekor-yayla', 'ralli-rekor-istanbul']) try { depo.removeItem(q); } catch {} hy = {}; k = temizle({ surum: SURUM, ayar: a }, araclar); bolgeAc(); yedeklendi = true; kaydet(); }

    yukle();
    return { get k() { return k; }, get durum() { return durum; }, get para() { return k.para; }, get ayar() { return k.ayar; }, yukle, kaydet, evSec, il: p => ilP[p], ilKaydi, ilAcik, bolgeAcik, bolgeEsigi, bolgeDurumu, bolgeSirasi: SIRA, siradaki, yildizlar, damga: n => damgaSay(k, n),
      yildizHesap, enOdul, tabanOdul, sonucIsle, basarimlar, seviye, yukseltmeFiyati, satinAl, yukselt, aracSec, renkAl, renkSec, gunluk, hayalet, hayaletYaz, hayaletSayisi: () => Object.keys(hy).length, disaAktar, iceAktar, sifirla };
  }
  return { kur, gocEt, sikistir, ac, bellek, BOLGE, ESIK, DENGE, MODLAR, PARCALAR, EN_SEVIYE, SURUM, ANAHTAR, YEDEK, HAYALET, AYAR, BASARIMLAR };
})();
if (typeof module !== 'undefined') module.exports = { Kariyer };
