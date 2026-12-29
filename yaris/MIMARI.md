# Mimari ve sözleşmeler

Hedef: Google Play'de yayımlanacak, çevrimdışı çalışan, 81 il pistli arcade yarış oyunu. Aynı kod tarayıcıda da çalışır.

## Kurallar

- Klasik `<script>` dosyaları; derleme adımı, modül, ağ isteği ve çalışma anı bağımlılığı YOK (three.js r160 `vendor/` içinde).
  `index.html` çift tıklanınca da çalışmalı (`file://`): `fetch` kullanmayın, veri `.js` dosyasında durur.
- Bütün dosyalar aynı küresel kapsamı paylaşır. Yeni dosya kendini IIFE ile sarar ve **yalnızca sözleşmedeki adı** dışa verir
  (`const Ad = (() => {...})();`). Node'da da çalışabilen dosyalar sonda `if (typeof module !== 'undefined') module.exports = ...` içerir.
- Tanımlayıcılar, yorumlar ve arayüz metni Türkçe. Yorum az ve gerekçeli. Uzun tire kullanmayın.
- Eski telefonlarda da çalışmalı: Android System WebView 80+ sözdizimi (`?.` ve `??` serbest; `??=`, `||=`, `at()`, `structuredClone`,
  `replaceAll`, CSS `:has`, iç içe CSS, `inset` ve flex `gap` için yedek düşünün).
- Kare döngüsünde nesne/dizi ayırmaktan ve DOM okumaktan kaçının.
- Gerçek marka, logo, gerçek araç modeli, gerçek kişi, siyasi içerik yok. Şehitlik, anıt mezar ve ibadet yerleri yarış nesnesi
  yapılmaz (uzak siluette tarihî cami/kale olabilir). Her il saygılı ve olumlu tanıtılır; olgusal hata yapmayın.
- Dosya sahipliği aşağıdadır. Başkasının dosyasını değiştirmeyin; gereksiniminizi raporunuza yazın.
- `git commit/push/checkout/stash` yapmayın; birleştirmeyi ana oturum yapar. Deneme dosyaları scratchpad altında kendi klasörünüzde durur.
- Makinede 4 çekirdek var ve WebGL yazılımla çiziliyor (SwiftShader, yavaş). Aynı anda en çok BİR Chromium açın, betiklerinizi
  yaklaşık bir dakikada bitirin, açtığınız süreci kapatın.

## Dosyalar ve sahipleri

| Dosya | Sahip | Dışa verdiği |
|---|---|---|
| `pist.js`, `dunya.js`, `temalar.js`, `kalite.js`, `oyun.js`, `girdi.js`, ışık/etki dosyaları | motor (ana oturum) | `Oyun`, `Kalite`, `temaKur`, `pistKur` ... |
| `iller.js`, `pistveri.js`, `araclar/pist-uret.js`, `sinama/iller.js` | iller | `ILLER`, `BOLGELER`, `PISTVERI` |
| `simgeler1.js` (plaka 1-41), `simgeler2.js` (42-81) | simge1, simge2 | `SIMGELER1`, `SIMGELER2` |
| `dekorlar.js` | dekor | `DEKORLAR` |
| `garaj.js` | araç | `Garaj` |
| `kariyer.js`, `sinama/kariyer.js` | arayüz | `Kariyer` |
| `index.html`, `stil.css`, `arayuz.js`, `haritayol.js`, `yazi/` | arayüz | `Arayuz`, `HARITAYOL` |
| `ses.js` | ses | `Ses` |
| `android/`, `../.github/workflows/yaris.yml` | android | |
| `magaza/` | android | mağaza metni, gizlilik, görseller |

## İl kaydı (`iller.js`)

```js
{ plaka: 1, id: 'adana', ad: 'Adana', bolge: 'akdeniz', biyom: 'ova', vakit: 'aksam', hava: 'acik',
  alt: 'Taşköprü ve pamuk tarlaları',       // en çok 34 karakter
  bilgi: 'Kısa, doğru, ilgi çekici bir cümle.', // yükleme ekranı, en çok 110 karakter
  simge: 'Taşköprü',                          // pistte görülen simge yapının adı
  kiyi: false,                                // denize ya da büyük göle bakan pist (Van, Isparta, Bitlis vb. de olur)
  zorluk: 1..5, w: 7.5..10.5, tur: 2..4, dere: 0..1 (isteğe bağlı) }
```

`id`: küçük harf, Türkçe karaktersiz (`sanliurfa`, `kahramanmaras`, `agri`). `bolge`: marmara, ege, akdeniz, icanadolu, karadeniz, doguanadolu, guneydogu.
`biyom`: kapadokya, bozkir, yayla, orman, ege, akdeniz, sehir, kar, mezopotamya, kanyon, gol, ova.
`vakit`: safak, gunduz, aksam, gece. `hava`: acik, bulutlu, sis, yagmur, kar.
`PISTVERI[id] = [[x, z, y], ...]`: `pistKur` için kapalı Catmull-Rom kontrol noktaları (x ve z tam sayı, y tek ondalık). Başlangıç noktası [0,0,·], ilk parça +x yönünde düz.
Var olan üç pist korunur: nevsehir = eski kapadokya, rize = eski yayla (dere .52), istanbul = eski istanbul.

## Simge (`simgelerN.js`)

`SIMGELERN[ilId] = { r: ayak izi yarıçapı (m), h: yükseklik (m), yer: 'yakin' | 'orta' | 'ufuk', kur() { return BufferGeometry }, isik: [[x,y,z,0xrenk], ...] }`
`geo.js` yardımcılarıyla (`parca, birlestir, kutu, sil`) tek birleşik geometri: position + normal + color, dizinsiz. y=0 zemin, ön yüz +z yola bakar,
temel zeminin 2 m altına iner (arazi eğimli). `yakin`: r<=14, `orta`: r<=40, `ufuk`: dağ/kale gibi uzak kütle, r<=140. En çok 5000 üçgen (`ufuk` 3000).
Uzaktan bir bakışta tanınmalı; oranlar ve renk doğru, ayrıntı köşe rengiyle. Doku ve ayrı malzeme yok. `kur` deterministik olsun (`rastgele(tohum)`).

## Dekor (`dekorlar.js`)

`DEKORLAR[biyom] = [{ ad, kur(R) -> BufferGeometry, n: adet (kalite 1.0 için), pay: yola en az uzaklık (yol kenarından m), maks: en çok uzaklık, ara: aralık (0 = serbest),
  olcek: [enaz, ençok], kume: 1 (kümedeki adet), yayil: küme yarıçapı, tip: 'canli' | 'kati' | 'isikli', sss: 0xrenk (canli), yonlu: false (true ise yola döner), gece: false (true ise yalnız gece), golge: true, renkler: [0x..] (isteğe bağlı örnek rengi, geometri beyazken) }]`
Geometri kuralı simgelerle aynı; en çok 260 üçgen (ev vb. seyrek nesneler 700). İsteğe bağlı: `kiyi: true` (yalnız deniz/göl kıyısına dizilir), geometride `isik` (vec3 öznitelik: gece yanan pencere rengi).
`ek`: `DEKORLAR.ortak` = her biyomda kullanılabilen tabela, seyirci, balya vb.

## Garaj (`garaj.js`)

`Garaj.ARACLAR = [{ id, ad, sinif: 'C'|'B'|'A'|'S', aciklama, fiyat, hiz, ivme, tutus, nitro (hepsi 0..1), renkler: [0x..x6] }]` (10 özgün araç; ilki ücretsiz; `ses`: kucuk, klasik, dizel, v8, yaris, elektrik)
`Garaj.geometri(id, ayrinti)` → `{ govde, ek, far, stop, teker, cam?, on: ön dingil z, arka: arka dingil z, iz: yarım iz genişliği, yari: teker yarıçapı, egzoz: [x,y,z], no: [x,y,z] | null (kapı numarası levhası) }`; `ayrinti` 0 (<=900 üçgen toplam) | 1 (<=5000).
`govde` beyaz köşe rengi (boya rengi malzemeden), `ek` renkli sabit parçalar. Boyutlar: uzunluk 4.0-4.7, genişlik 1.8-2.0, +z ön, y=0 zemin.
`Garaj.fizik(id, seviyeler)` → `{ vmax: 54..70, ivme: .85...1.3, tutus: .9..1.2, nitro: .8..1.4 }`; `seviyeler = { motor, lastik, nitro }` 0..5.

## Oyun ↔ Arayüz

`Oyun` (oyun.js) DOM'a dokunmaz; yalnızca `<canvas id="c">` kullanır. Arayüz bütün ekranları, göstergeyi ve dokunmatik düğmeleri kurar.

```js
Oyun.basla({ plaka, mod, zorluk: 0..2, arac, renk: 0xrenk, seviyeler, no: '34', hayalet: Array|null })  // Promise; yükler, sayımı başlatır
Oyun.vitrin({ plaka?, arac, renk, seviyeler })  // menü ve garaj arkasında dönen araç; Promise
Oyun.kaydir(x, y)       // vitrin görüntüsünü ekranda ortala: -0.5..0.5 (panel yer kaplarken)
Oyun.duraklat(true|false); Oyun.birak(); Oyun.kamera(); Oyun.yolaDon();
Oyun.gosterge           // her kare güncellenen TEK nesne: { durum:'vitrin'|'sayim'|'yaris'|'bitti', geri, sira, arac: 6, tur, turlar, sure, tur_sure, enTur, hiz (km/sa), nitro 0..1, nos, drift, driftPuan, ters, dura, kare (fps), ilerleme 0..1, fark (öndekiyle sn), araclar:[{x,z,ben,renk}] }
Oyun.gosterge ayrıca    // kalan (drift: kalan sn), eleme (eleme çizgisine m), driftCarpan 1..5
Oyun.hedefler(plaka, mod, zorluk) // zaman: [altın, gümüş, bronz] sn; drift: puan; öbür kiplerde null. 'bitti'.sira 1..3 = madalya, 4 = yok
Oyun.kameraSec(0..2), Oyun.azHareket(true) // azHareket: tanıtım uçuşu ve sarsıntı kapalı
Oyun.uyu(true|false)    // tuval görünmezken çizimi durdurur
Oyun.pist               // { x:[], z:[], n } küçük harita için
Oyun.ses olayları kendisi çalar.
Oyun.dinle(ad, f)       // 'yukleme' {oran, yazi}, 'bitti' sonuç, 'not' {yazi, tur:'iyi'|'bilgi'|'uyari'}, 'tur' {no, sure, rekor}, 'duraklat' {acik}, 'carp' {guc}, 'nitro', 'sayim' {n}
sonuç = { plaka, mod, zorluk, sira, sure, enTur, carpma, driftPuan, enHiz, nitroSure, temiz, siralama:[{ad, renk, sure, ben}], hayalet: Array|null }
Girdi.dokun(ad, 0|1), Girdi.eksen(-1..1), Girdi.ayar({ kontrol: 'dugme'|'egim'|'kaydirma', hassas: .5..1.5, otoGaz: true })
Kalite.kademe 0..4, Kalite.secim 'oto'|0..4, Kalite.sec(v), Kalite.ADLAR = ['Çok düşük','Düşük','Orta','Yüksek','Ultra'], Kalite.kareSiniri(30|60|90|120)
```

`mod`: `yaris` (6 araç, tur), `eleme` (öndeki araç her yarım turu geçtiğinde sonuncu elenir), `zaman` (tek başına, hayalete karşı), `drift` (tek başına, süre içinde puan).

## Android köprüsü

`window.Kopru` (yalnız uygulamada vardır): `titre(ms, guc 0..255)`, `cik()`, `surum()`, `cihaz()` → JSON `{ram, cekirdek, api, hz}`, `yildizla()`, `paylas(yazi)`.
Uygulama web tarafına `window.dispatchEvent(new Event('geri', { cancelable: true }))` (geri tuşu; arayüz `preventDefault` etmezse uygulama arka plana gider), `'uygulama-durdu'`, `'uygulama-surdu'` olaylarını yollar.

## Kayıt

`localStorage['ralli-kayit']` = `{ surum: N, ... }`; `Kariyer` sürüm yükseltme (göç) işlevlerini sırayla uygular, bozuk kayıtta yedeğe (`ralli-kayit-yedek`) döner.

Kalite düzeltmesi `localStorage['ralli-kalite-duzelt']` içindedir (cihaza özel, kayda girmez).

## Motor

- **Kademe** (`kalite.js`): 0-1 Lambert, 2 fiziksel malzeme, 3 HDR + parlama + uzak gölge, 4 hepsi (SSAO, hacimsel sis, düzlemsel yansıma, PCSS).
  `Kalite.tahmin()` ekran kartı adından başlangıç kademesini seçer; bilinmeyen kart orta-alt sayılır. Yarışta `Kalite.ayarci` yalnız
  çözünürlüğü ve ekran geçişlerini oynatır; tabanda da yetişmezse kademe kalıcı olarak bir düşer ve sonraki pistte geçerli olur.
  Kare sınırı ekran hızının tam bölenlerine oturur (`kareBolen`, oyun.js): 60 sınırı 90 Hz ekranda 90, 120 Hz'de 60 verir; 60 kareyi tutan cihaz kademe düşürmez.
  WebGL1'de üst sınır kademe 2, yarım kayan hedef yoksa 1'dir.
  Android kabuğu çizim süreci çökünce sayfayı `?kurtarma` ile açar, kademe yine bir düşer.
- **Tema** (`temalar.js`): vakit + biyom + hava birleşir; ile özel fark `TEMA_OZEL[id]` içine yazılır.
- **Dünya** (`dunya.js`): `dunyaUret` bir üreteçtir, her `yield` yükleme çubuğunu ilerletir ve kareyi bırakır. Dekor örneklenir ve hücre hücre elenir (`serpme.js`).
  Dünya bırakılınca `kalici` işaretli olmayan her doku ve geometri silinir; yeni paylaşılan doku `dokuBellek` ile alınır.
- **Denge** (`pist.js` sonu): `rakipAyar`, `ZOR`, `YARDIM`. Değiştirince `node sinama/denge.js` çalıştırın.
- **Adres ekleri**: `?kademe=0..4`, `?oto` (aracı yapay zekâ sürer, `window.__o` sınama kancası), `?oto=tam` (sonuç ekranı da açılır).
- **Açılış afişi**: `gorsel/acilis.jpg` oyunun motorundan çekildi. En az 3,2 sn görünür, dokununca ya da tuşa basınca geçilir (`arayuz.js` `basla`). Firma adı `index.html` `.studyo` ile Hakkında metnindedir.
