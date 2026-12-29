// Görüntü kalitesi: cihazı tanır, kademeyi seçer, yarış sırasında çözünürlüğü ve pahalı geçişleri kare süresine göre ayarlar.
// Kademe değişince dünya yeniden kurulur (malzemeler farklıdır); anlık ayar yalnızca çözünürlük ve ekran geçişlerini oynatır.
const Kalite = (() => {
  const ADLAR = ['Çok düşük', 'Düşük', 'Orta', 'Yüksek', 'Ultra'];
  // pbr: fiziksel malzeme; golge: aracı izleyen gölge haritası boyu (0 yok); uzakG: bütün pistin durağan gölgesi; pcss: yumuşak gölge
  // hdr: HDR hedef + birleştirme; satir: [en çok, en az] görüntü satırı; dekor: örnek oranı; arazi: ızgara; gorus: görüş çarpanı
  const K = [
    { pbr: 0, golge: 0, uzakG: 0, pcss: 0, hdr: 0, ao: 0, sis: 0, parla: 0, ayna: 0, kostik: 0, kabartma: 0, puruz: 0, kontur: 0, sss: 0, kenar: 0, satir: [480, 330], dekor: .3, arazi: 84, gorus: .55, gokHazir: 1, parca: 160, rakip: 0, ben: 0, far: 0, yagis: 260, doku: 256 },
    { pbr: 0, golge: 1024, uzakG: 0, pcss: 0, hdr: 0, ao: 0, sis: 0, parla: 0, ayna: 0, kostik: 0, kabartma: 0, puruz: 0, kontur: 0, sss: 0, kenar: 1, satir: [660, 400], dekor: .5, arazi: 112, gorus: .75, gokHazir: 1, parca: 260, rakip: 0, ben: 1, far: 0, yagis: 500, doku: 512 },
    { pbr: 1, golge: 1536, uzakG: 0, pcss: 0, hdr: 0, ao: 0, sis: 0, parla: 0, ayna: 0, kostik: 0, kabartma: 0, puruz: 1, kontur: 0, sss: 0, kenar: 1, satir: [860, 500], dekor: .7, arazi: 140, gorus: .9, gokHazir: 1, parca: 420, rakip: 0, ben: 1, far: 1, yagis: 900, doku: 512 },
    { pbr: 1, golge: 2048, uzakG: 2048, pcss: 0, hdr: 1, ao: 0, sis: 0, parla: 1, ayna: 0, kostik: 1, kabartma: 1, puruz: 1, kontur: 1, sss: 1, kenar: 0, satir: [1080, 600], dekor: 1, arazi: 175, gorus: 1, gokHazir: 0, parca: 600, rakip: 1, ben: 1, far: 1, yagis: 1500, doku: 1024 },
    { pbr: 1, golge: 2048, uzakG: 4096, pcss: 1, hdr: 1, ao: 1, sis: 1, parla: 1, ayna: 1, kostik: 1, kabartma: 1, puruz: 1, kontur: 1, sss: 1, kenar: 0, satir: [1440, 700], dekor: 1.25, arazi: 210, gorus: 1.1, gokHazir: 0, parca: 700, rakip: 1, ben: 1, far: 1, yagis: 2200, doku: 1024 },
  ];
  // Ekran kartı adından başlangıç kademesi; ram (GB) ve çekirdek üst sınır koyar. Saf işlev: sinama.js dener.
  function tahmin(ad = '', ram = 8, cekirdek = 8, dokunmatik = true) {
    const a = ad.toLowerCase(), s = r => { const m = a.match(r); return m ? +m[1] : 0; }; let k = dokunmatik ? 1 : 3, n;
    if (/swiftshader|llvmpipe|software|basic render/.test(a)) k = 0;
    else if ((n = s(/adreno.*?(\d{3})/))) k = n >= 800 || n >= 740 && n < 800 ? 4 : n >= 730 ? 3 : n >= 700 ? 2 : n >= 650 ? 3 : n >= 618 ? 2 : n >= 600 ? 1 : n >= 530 ? 2 : n >= 508 ? 1 : 0;
    else if (/immortalis/.test(a)) k = 4;
    else if ((n = s(/mali-g(\d+)/))) k = n >= 700 ? (n === 710 || n === 715 || n === 720 || n === 725 ? 4 : n >= 600 ? 3 : 2) : n >= 600 ? 2 : n >= 78 ? 3 : n >= 76 ? 3 : n >= 68 ? 2 : n >= 57 ? 1 : n >= 51 ? 1 : 0;
    else if (/mali/.test(a)) k = 0;
    else if ((n = s(/xclipse (\d+)/))) k = n >= 940 ? 4 : n >= 900 ? 3 : 2;
    else if (/powervr/.test(a)) k = /bxm|bxs|dxt|9446/.test(a) ? 1 : 0;
    else if (/apple/.test(a)) k = dokunmatik ? 3 : 4;
    else if (/nvidia|geforce|radeon|rtx|arc\b/.test(a)) k = 4;
    else if (/intel/.test(a)) k = 2;
    if (ram && ram <= 2) k = Math.min(k, 0); else if (ram && ram <= 3) k = Math.min(k, 1); else if (ram && ram <= 4) k = Math.min(k, dokunmatik ? 2 : 3);
    if (cekirdek && cekirdek <= 4 && dokunmatik) k = Math.min(k, 1);
    return k;
  }
  let tavan = null;
  const D = { ADLAR, K, tahmin, secim: 'oto', kademe: 2, sinir: 60, bilgi: '', hdrVar: true, enCok: 4, degisti: null,
    get k() { return K[D.kademe]; },
    belirle(gl) {
      if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); D.bilgi = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); const iki = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext, yari = gl.getExtension('EXT_color_buffer_half_float');
        D.hdrVar = iki ? !!(gl.getExtension('EXT_color_buffer_float') || yari) : !!(yari && gl.getExtension('OES_texture_half_float') && gl.getExtension('OES_texture_half_float_linear'));
        D.enCok = !D.hdrVar ? 1 : iki ? 4 : 2; } // fiziksel malzemenin ortam haritası yarım kayan hedef, 3 ve 4 WebGL2 ister
      let c = {}; try { c = window.Kopru ? JSON.parse(window.Kopru.cihaz()) : {}; } catch (e) { c = {}; }
      const oto = tahmin(D.bilgi, c.ram || navigator.deviceMemory || 0, c.cekirdek || navigator.hardwareConcurrency || 0, matchMedia('(pointer:coarse)').matches);
      let duz = 0; try { duz = +localStorage.getItem('ralli-kalite-duzelt') || 0; } catch (e) { duz = 0; }
      // Android kabuğu çizim süreci çökünce sayfayı ?kurtarma ile açar: kademe kalıcı olarak bir düşer, elle seçim de tavanı aşamaz
      if (tavan === null && new URLSearchParams(location.search).has('kurtarma')) { duz = kis(oto + duz - 1, 0, 4) - oto; tavan = oto + duz; D.duzelt(duz); }
      const zorla = new URLSearchParams(location.search).get('kademe');
      D.kademe = zorla !== null ? +zorla : D.secim === 'oto' ? kis(oto + duz, 0, 4) : D.secim; if (tavan !== null && zorla === null) D.kademe = Math.min(D.kademe, tavan); D.kademe = Math.min(D.kademe, D.enCok); D.oto = oto; return D.kademe;
    },
    sec(v) { const e = D.kademe; D.secim = v === 'oto' ? 'oto' : kis(+v | 0, 0, 4); if (v === 'oto') D.duzelt(0); D.belirle(); if (e !== D.kademe && D.degisti) D.degisti(); },
    kareSiniri(n) { D.sinir = n; Ayarci.sifirla(); },
    // Otomatikte kademe bu cihaz için kalıcı olarak düzeltilir (sonraki dünyada geçerli olur)
    duzelt(d) { try { localStorage.setItem('ralli-kalite-duzelt', d); } catch (e) { D.gecici = d; } },
  };
  // Kare süresi denetçisi. olc(ms) her karede çağrılır; oran (görüntü satırı) ve askı bayraklarını değiştirir, değişince true döner.
  const Ayarci = D.ayarci = { satir: 0, ask: { ao: 0, sis: 0, ayna: 0, parla: 0, pcss: 0 }, kare: 60, zor: 0,
    sifirla() { this.t = []; this.iyi = 0; this.bekle = 40; this.engel = 0; this.engelSure = 12; },
    kur() { this.satir = 0; this.ask = { ao: 0, sis: 0, ayna: 0, parla: 0, pcss: 0 }; this.zor = 0; this.sifirla(); },
    hedef(hz) { return 1000 / (hz || Math.min(D.sinir, 60)); }, // hz: oyunun ulaşabileceği gerçek kare hızı
    olc(ms, hz) {
      if (ms > 250) { this.bekle = 20; return false; } if (this.bekle > 0) { this.bekle--; return false; }
      this.t.push(ms); if (this.t.length < 45) return false;
      const s = this.t.sort((a, b) => a - b), ort = s.reduce((a, b) => a + b, 0) / s.length, gec = s[Math.floor(s.length * .8)], h = this.hedef(hz); this.t = []; this.kare = 1000 / ort; this.engel = Math.max(0, this.engel - ort * .045);
      const en = D.k.satir[0], akici = ort < 18.7, az = akici /* 60 karenin üstü için görüntü fazla feda edilmez */ ? Math.max(D.k.satir[1], Math.round(en * .75)) : D.k.satir[1], bas = this.satir || en, a = this.ask, k = D.k;
      if (ort > h * 1.12 || gec > h * 1.45) {
        if (this.iyi < 0) { this.engel = this.engelSure; this.engelSure = Math.min(240, this.engelSure * 2); } // yükseltme tutmadı: uzun süre deneme
        this.iyi = 0; this.bekle = 12;
        const y = bas * kis(Math.sqrt(h / ort), .72, .93);
        if (k.ao && !a.ao && bas < en * .86) { a.ao = 1; return true; } if (k.sis && !a.sis && bas < en * .8) { a.sis = 1; return true; } if (k.ayna && !a.ayna && bas < en * .74) { a.ayna = 1; return true; } if (k.pcss && !a.pcss && bas < en * .68) { a.pcss = 1; return true; } if (k.parla && !a.parla && bas < en * .62) { a.parla = 1; return true; }
        if (bas > az) { this.satir = Math.max(az, Math.round(y)); return true; }
        if (!akici && ++this.zor === 5 && D.secim === 'oto' && D.kademe > 0) { D.duzelt(D.kademe - 1 - D.oto); this.dusur = true; } // tabanda da yetişmiyor: sonraki pistte bir alt kademe
        return false;
      }
      this.iyi = Math.max(0, this.iyi) + ort * .045; this.zor = 0; // saniye
      if (this.iyi > 6 && this.engel <= 0 && (bas < en || a.ao || a.sis || a.ayna || a.pcss || a.parla)) {
        this.iyi = -1e-3; this.bekle = 12;
        if (a.parla) a.parla = 0; else if (a.pcss) a.pcss = 0; else if (a.ayna) a.ayna = 0; else if (bas < en) this.satir = Math.min(en, Math.round(bas * 1.12)); else if (a.sis) a.sis = 0; else a.ao = 0;
        return true;
      }
      return false;
    } };
  Ayarci.kur();
  return D;
})();
if (typeof module !== 'undefined') module.exports = { Kalite };
