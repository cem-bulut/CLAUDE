# Biçim: asistan için bilgi tabanı

Biçim, tamamen tarayıcıda çalışan, Blender benzeri bir 3B modelleme, animasyon ve render uygulamasıdır.
Kullanıcı Türkçe konuşur. Arayüz, belgeler ve kod yorumları Türkçedir. Amaç: bu programla, en
güncel hâliyle **olağanüstü kısa filmler** yapmak ve programı her oturumda biraz daha geliştirmek.

## Önce bunları okuyun

| Belge | İçerik |
|---|---|
| [ANIMASYON.md](ANIMASYON.md) | Animasyon zanaatı: eğriler, 12 ilke, kamera dili, ışık, son işlem. Karakter canlılığı (gözler, kırpma, bakış, ifadeler, yürüyüş, yay fiziği), çevre ayrıntısı, 60 fps/4K. Kalite listesi. Kaynaklar |
| [ISIN.md](ISIN.md) | Işın izleme motoru: mimari, BSDF, NEE, gürültü giderme, kullanım, llvmpipe/SwiftShader bulgusu, sınırlamalar, yol haritası |
| [BETIK.md](BETIK.md) | Betik API'si başvurusu, komut satırı render, `films/lib` kütüphaneleri, ses üretimi (`tools/ses/`) |
| [README.md](README.md) | Özellik listesi ve kod yapısı |
| [YARISMA.md](YARISMA.md) | 20 ajanlı masa lambası tasarım yarışması: sonuç, raporlardan çıkan uygulama düzeltmeleri, açık kalanlar |

Örnek filmler (betik + işlenmiş çıktı):

- `films/fener.js`: ortam ve kamera.
- `films/atesbocegi.js`: 24 fps karakter animasyonu, elle yapılmış.
- `films/filiz.js`: 60 fps. Kütüphanelerle yapılmış, en güncel yöntem. **Yeni filme bundan başlayın.**
- `films/deniz.js`: gerçekçi insan (`lib/insan.js`), deri bağlama, sayısal kol çözümü.
- `films/bakis.js`: **en gerçekçi insan** (`lib/gercek.js` + `lib/deri.js`, MakeHuman CC0 tabanı): pişirilmiş deri,
  saç telleri, giysi, kırpma/sakkad/göz-baş eşgüdümü, ifade şekilleri. Test: `films/gercek_test.js` (12 kare).
- `films/otomobil.js`: **belgesel**. 1769–2030 arası 10 otomobil (`tools/araba/` SDF araç üretimi, `lib/araba.js`
  sürüş). Zaman yolu, dönem donatıları, yandan kayan bilgi paneli (`title({panel: true, year, lines})`).
  Her bölümün ardından `films/otomobil_mekanizma.js`: aracın nasıl çalıştığı (röntgen gövde, `lib/mekanizma.js`, 3B etiketler,
  Türkçe anlatım). Kurgu `otomobil_kurgu.js`, ses `otomobil_ses.mjs`, birleştirme `tools/ses/kurgu.mjs` (BETIK.md › Ses).
- `films/kazan_vitrin.js`: **mimari görselleştirme gerçekçiliğinde ürün karesi** (yarışma birincisi lamba, mavi saat çalışma odası,
  ışın izleme). Gerçekçi durağan kare için buradan başlayın.
- `films/ev.js` / `films/ev_aksam.js`: **mimari dış/iç mekân** (Zeytinli Ev: taş + sıva iki katlı Ege evi, havuz, pergola, zeytin,
  dört kamera, 2,39:1; plan başına güneş yönü, altın saat ve mavi saat, film son işlemi). Mimari kit `lib/ev.js` (toplu ağ, duvar/doğrama,
  mobilya, bitki, uzak plan peyzajı). Bina sahnesine buradan başlayın. İçinde gezinme: **yürüme kipi** (`js/walk.js`,
  `api.walk`, Render › Zeytinli Ev — içinde gez; BETIK.md › Yürüme kipi).
- `films/ani.js`: **mimik ve jest** (`lib/mimik.js`): dinleme, düşünme, fark etme, içten gülme, iç çekme, onay.
  Dişler, ifade kırışıklıkları, Kajiya-Kay saç, tüm vücut hareketi (salınım, contrapposto, kol sarkacı).
  Kol jesti (`P.gesture`, el çenede), gevşek el ve gerçek kaş. Yeni insan performansı için buradan başlayın.
  Tam boy/el testi: `films/jest_test.js`. Kendi insan tabanımız (MakeHuman'sız): `tools/insan/`, test `films/taban_test.js`. Ayrıntı laboratuvarı: `films/lab_test.js` (yüz, kaş makro, el, baş, jest). Gülüş sürümleri: `films/gulus_test.js`. Kirli sakal: `addStubble`.

## Ortam bilgileri (bulut kapsayıcısı)

- Statik sunucu: `cd bicim && python3 -m http.server 8765`. Render aracının kendi sunucusu var, onun için gerekmez.
- Playwright global kurulu: betikleri `NODE_PATH=$(npm root -g) node …` ile çalıştırın.
- Başlıklı tarayıcı gerektiren testler için `xvfb-run -a -s "-screen 0 1920x1080x24" node test.js` kullanın.
- `tools/render.mjs` varsayılan `--gl auto` ile Xvfb + **llvmpipe** kullanır. **SwiftShader yol
  izleyiciyi yanlış derler** (beyaz/çöp çıktı). Kullanıcının GPU'lu makinesinde `--gl gpu` kullanılır.
- Hız (4 çekirdek, llvmpipe):
  - 1080p raster: ≈3,5–5 sn/kare.
  - Işın izleme, 640×480, 64 spp: ≈36 sn. Filiz sahnesi, 1280×720, 64 spp: ≈470 sn.
  - 4K raster: ≈17–20 sn/kare.
  - 1441 karelik 1080p60 film ≈ 1,5–2 saat sürer.
  - Otomobil filmi (ayrıntılı araçlar, hareket bulanıklığı 2 alt kare): 1080p'de 2 süreç paralel ≈13 sn/kare/süreç;
    3001 kare ≈ 5,5 saat (4 parça). Arka plan komut sınırı 2 saattir, bu yüzden
    `--start/--end` ile parçalara bölüp `ffmpeg -f concat -c copy` ile birleştirin.
- Chromium'un www.google.com isteklerinin proxy tarafından reddedilmesi zararsızdır.

## Film yapım akışı (kanıtlanmış)

1. Tek cümlelik hikâye. Saniye cinsinden plan listesi yazın: kamera, süre, eylem.
2. `films/<ad>.js` dosyası:
   - `scene({fps: 60})` ve `F = t => Math.round(t*60)+1`.
   - Çevre `D.*` ile kurulur: arazi → çimen (patikada seyrek) → çiçek kümeleri → orman → kayalar →
     çakıl → döküntü → polen.
   - Elle yapılmış bir kahraman nesnesi ekleyin.
3. Karakter: `createCharacter`, sonra `place/walk/look/expr/reach/hop/wave`, en sonda `bake(1, END, H)`.
4. Kameralar: `camKeys` deseni (her 6–12 karede `p` + `aim` anahtarı). Takip planlarında karakterin
   yönüne göre dik konum ve yumuşatılmış yön kullanın. `dof: {focus: karakter.head}`.
5. Önizleme:
   - `node tools/render.mjs films/<ad>.js --720p --frame N -o /scratch/fN.png` ile her plandan 1–2 kare alın.
   - PIL ile kontak sayfası yapıp **görsel olarak inceleyin**.
   - Kalite listesine göre düzeltin (ANIMASYON.md §6.8).
6. Tam render arka planda alınır. Ardından kontak sayfası çıkarılır ve kullanıcıya gönderilir.
7. Işın izlenmiş vitrin kareleri: `--engine path --spp 256 --frame N`.
8. Uygulamadaki Render menüsüne "Örnek Film: …" girdisi ekleyin (`js/app.js`, `loadFilm`).

## Öğrenilen dersler (hata yapmayın)

- Göz parıltısı (emissive nokta) parlak olursa bloom onu büyük bir lekeye çevirir. ≈0,45'te tutun.
- Polen/parçacık ışıması ≈1,5 ve en az `subdivisions: 1` olmalı. Kameraya yakın olanlar büyük altıgen olur.
- Yanak gibi yüz yamaları baş yüzeyinin dışına taşarsa küpe gibi görünür. Yarıçap içinde kalsın.
- İris disk (silindir) olursa kenarı korneadan taşar. Basık elipsoit kullanın.
- Tekrarlanan Euler yaw anahtarlarında ±180° sarmalamayı açın, yoksa nesne ters döner.
- Prosedürel yaylar ve yumuşatmalar saniye tabanlı olmalı: `1 - pow(k, 24/fps)`. Kare tabanlı
  sabitler 60 fps'de farklı davranır.
- Rüzgâr deformasyonu pahalıdır. Uzak çimende `wind: null`.
- Ana kahraman nesnesine (çiçek, fener) kamera yakın plan girecekse onu elle, ayrıntılı yapın.
- Arkadan çekilen planlarda yüz görünmez. Duygu anlarında kamerayı yüzün 30–60° önüne koyun ve el
  sallama gibi jestlerde kameraya yakın kolu kullanın.
- `api.mesh('cone')` parametrelerinde radius2 yok. Daralan boru için `D.tube` kullanın.
- Denoiser: albedo yalnız ilk À-Trous adımında bölünmeli (`first`). Her adımda bölmek patlamaya yol açar.
- Büyük sahnede (≈735 bin üçgen) ışın izleme bir geçişte ≈10 sn sürer. Chromium GPU gözetimcisi bağlamı
  öldürür: çıktı **bembeyaz** olur ve günlükte `VALIDATE_STATUS false` görünür. `render.mjs` artık
  `--disable-gpu-watchdog` ile açılıyor. Beyaz kare görürseniz önce bunu kontrol edin.
- Uzun render'ı asla dönüştürme (ffmpeg) aşamasında öldürmeyin. Parçaları `.webm` olarak alıp sonra birleştirin.
- Gerçekçi insan (`films/lib/insan.js`): baş, ilkel cisimlerin üst üste konmasıyla değil, **SDF heykel + ışın
  yürütme** ile yapılır. Şekli ağa dökmeden önce yatay/dikey SDF kesitlerini PNG olarak çizip inceleyin
  (yanak çukuru, "burun ucu" gibi hatalar kesitte hemen görünür). Işın yürütme dıştan içe yapılmalı.
- Göz: iris, göz akının **önünde** olmalı. Göz akına iris için açıklık bırakın, yoksa gözler bembeyaz görünür.
- İnce şeritler (saç teli, kaş, kirpik) Fresnel yansımasıyla **beyaza** döner. Bunlarda `specular: 0–0,1`
  kullanın. Kaş ve saç şeritlerini deriye yatık yerleştirin: deriye dik şerit önden görünmez.
- Kirpikleri kapak kenarı eğrisinden köklendirin. Kapak kabuğunun yayından köklendirilirse yukarıda yüzer.
- Saç dibi katmanı yüz yüz seçilirse kenarı basamaklı olur. Yüzleri saç çizgisi boyunca kırpın.
- Ayrı parçalı parmaklar dikiş gösterir. Her parmak tek tüp olmalı ve eklem kemiklerine yumuşak ağırlıkla bağlanmalı
  (`addSkinBone`). `finish()` her `boneList` kemiğini sıfıra anahtarladığı için ek kemikler oraya eklenmez.
- El pozunu açıyla tahmin etmeyin. `h.reach()` ile hedef noktaya sayısal çözüm yapın.
- Sahne betikleri yalnız kendi klasöründen ya da kökten içe aktarabilir. `films/test/` içindeki sahne `../lib`
  kullanamaz, bu yüzden test sahnelerini `films/` altına koyun.
- Gerçekçi deri: gözenekler 4096 dokuya sığmaz (yüz ≈1580 px). Pişirilmiş haritada yalnız makro ayrıntı, gözenek
  ve ince çizgiler çizim anında (`skinHook`, `rest` özniteliği + ekran türevi kabartı). `micro` ≈3; 30 çok gürültülü.
- MakeHuman UV atlasında ağız içi adası elle çakışır: ağız içini dokuyla değil çizimde konumla koyulaştırın, yoksa
  dudak arasında beyaz çizgi görünür. Bir çizginin hangi nesneden geldiğini bulmak için şüpheli bölgeyi
  gölgelendiricide düz renge boyayın.
- İki giysi aynı yardımcı ağı paylaşıyorsa bolluğu kaba köşelere değil ince ağa (`sd.disp`) verin.
- Giysi kenarlarını yüz seçimiyle değil gölgelendiricide `discard` ile kesin (pürüzsüz kenar). Kol ağzını
  kemik ağırlığıyla kesin, konum küresiyle değil (koltuk altını da keser).
- Portrede alan derinliği odağı `eye.R` kemiğine; `dofScale: 1`. Ortam parıltıları zayıf (dünya gücü ≈0,45).
- Saç: ön teller alından yukarı/yana taranmalı, yansıma düşük. Kirpik `specular: 0,02` (0 değil, aşağıya bakın).
- **`specular: 0` kullanmayın**: three.js'te NaN/sonsuz üretip siyah kıvılcımlara (bloom ile halkalara) yol açar.
  En az 0,02. Özel saç yansımasını da `min(spec, 2)` ile sıkıştırıp NaN'ı sıfırlayın.
- Saçın birincil parlaması saf beyaz ve güçlü olursa koyu saç gri/kır görünür. Saç rengine karıştırın.
- Dil ve alt dişler çene dönüşünü izlemeli (kulak önü eklem). Şekil deltası tek başına yetmez.
- Diş kemeri U biçimli olmalı (üs ≈2,6). Parabol (üs 2) çok sivri ve dar kalır.
- Dişler eklenince temel ağın dudak aralığından beyaz çizgi görünür: dinlenmede `mouth-compression`
  + `mouth-elevation` + küçük negatif `mouth-open` (`mimik.js` `REST`).
- İfadeleri asla simetrik ve eşzamanlı anahtarlamayın; `mimik.js` zarfını ve `@L/@R` şekillerini kullanın.
- **Robotik hareket**: geçişlerde `smoothstep` değil minimum sarsıntı (10t³−15t⁴+6t⁵) kullanın. Hiçbir eklem
  tamamen durmasın (1/f gürültü). Zincirleri ayrı frekanslı yaylardan geçirin (`mimik.js`). Açı eğrilerini
  çizerek (matplotlib) düz platoları ve ivme sıçramalarını arayın.
- Parmak bükme eksenini tahmin etmeyin: her parmak için `yön × avuç normali` hesaplayın (`handPose`). Tek eksen
  (X ya da Y) yelpaze parmaklarda pençe/yana kayma yapar. Gevşek elde büküm MCP'de toplanır; PIP çoksa pençe olur.
- Ensede/arkada sert koyu bir blok görünürse önce ışığı kontrol edin: çoğu zaman başın gölgesidir. Maskeleri
  `applySkin(..., {debug: 1})` ile boyayın.
- Yakın ayrıntı (kaş, el, saç) için `films/lab_test.js` laboratuvarını kullanın: sabit duruşta 13 kamera,
  yalnız gereken kareleri render edin. Bellek sınırı yüzünden aynı anda en çok 2 render çalıştırın.
- `sd.interp(kaba)` çizim köşesi sırasıyla döner. İnce ağ (`sd.fine`, `sd.disp`) için `sd.interp(kaba, true)`
  kullanın; karıştırılırsa kumaşta kapitone kabarcıklar çıkar.
- Kumaş örgüsü gibi ince periyodik kabartılar piksel ölçüsüne yaklaşınca moiré yapar. `fwidth` ile erken söndürün.
- Yüz maskelerini kaba ağdan ölçüp alt bölümlenmiş ağda kullanmayın: Catmull–Clark kapak kenarını ≈4 mm kaydırır.
  Maskeyi renkli halkalarla boyayıp doğrulayın.
- Giysi yakasını eksene hizalı bir şeritle değil, boyun çevresinde kapalı eğriyle kesin.
- Deri: clearcoat kendi normalini kullanır. Kabartıyı `clearcoatNormal`'e de uygulamazsanız yağlı parlama pürüzsüz
  kalır (plastik). Yüz planı mesafesinde gözenek söner, ≈1 mm mezo kabartı gerekir.
- `RE_Direct` içinde `diffuseColor` tanımlı değildir; `material.diffuseColor` kullanın. Derleme hatası deriyi
  tamamen yok eder.
- Geniş kırmızı sarmalama (wrap ≥0,5) deriyi mum gibi yapar. Işık geçirgenliği maskesi yalnız kulak kepçesini
  (|y|) kapsamalı. Kontur ışığında `shadow: true` olmalı, yoksa saç altındaki deri yanar.
- Gülüşte gözü `eye-*-slit` ile kısmayın, yüz acı çeker gibi görünür. Yanak kaldırma (`cheek-raise`, AU6) kullanın.
  Kenetli iki diş sırası sırıtma gibi okunur: üst dişler görünsün, kahkahada çene açılsın.
- Kol jestinde eklem açılarını ara değerlemeyin, el yana savrulur. Elin yolunu min-jerk yayla planlayıp her karede
  IK çözün (`P.gesture` yol kipi). Yön hedefi (`palm`) verirken dirsek hedefi (`elbowRel`) de verin, yoksa dirsek gövdeye girer.
- Erkek kaşı kaş kemiğinin üzerinde, düz ve kalın durur (göz merkezinin ≈1 cm üstü). Yüksek, kemerli, ince kuyruklu kaş
  "alınmış kadın kaşı" gibi okunur. JS kök maskesi ile GLSL deri maskesi aynı `BROW` parametrelerini kullanmalı.
- Yalnız renk gölgesiyle sakal boyalı görünür. Yakın planda tek tek kısa teller gerekir (`addStubble`).
- Saçın yanları kısa olmalı. Şakaktan sarkan uzun teller kafadan ayrık, dik kenarlı bir perde oluşturur.
- Giysiyi ofsetle gövdeye sarmayın: göğüs ve sırttan sarkma zarfı (`drapeEnvelope`) kullanın. Köprüleme dar olursa göğüs
  kasları kadın göğsü gibi tümsek olur; zarf dilimlerini ara değerleyip yumuşatın, boşluğu sınırlayın.
- Kendi taban (`tools/insan/`): yükseklik alanı yüzü sert bir düzlemle kesmeyin (yanakta dikey maske bandı). Kesiği
  kulak arkasına alıp geniş (k ≈ 3 cm) harmanlayın. Limit yüzeyi uydurmada kazanç ≤0,4 olsun, yoksa kafes dama tahtası
  gibi salınır. SDF bölge koşulları (ör. `x > …` ile ağız arkası) boşlukla çakışırsa süreksizlik uydurmayı 40 mm saptırır:
  günlükteki "en büyük sapma @ konum" satırına bakın.
- Kendi tabanda deri maskeleri MakeHuman'a göre ayarlıdır. MH'ye özgü ağız adası koyulaştırması alt dudakta dikdörtgen
  koyu bant yapar: meta `mouthIsland: 0`. Göz kenarı/ıslak kapak yarıçapı meta `eyeRim` (MH 0,016, bizim 0,014: kapak kabuğu 0,0152); büyük
  kalırsa tüm alt kapak pembe halka olur. Uydurma tüm ince noktalarda Landweber olmalı (yalnız köşeler testere dişi yapar);
  ince plakalar (kulak, kapak) için eğrilik uyumlu boyut alanı, UV'de katlanan üçgenler için `untangle` ve ayrı göz haritası.
- Konuma göre pişirilen dokuda (deri.js) UV **çakışması**, ters üçgenden daha sinsidir: iki yüzey aynı pikselleri paylaşır ve
  yanlış yerde koyu/pembe yama çıkar (ağız köşesi lekesi, ağız kesesi LSCM'de katlanıyordu). Ters üçgen sayısı 0 olsa da
  çakışmayı ölçün; `uv.mjs` atlası çakışan haritayı 3B ana ekseninde bölüp yeniden düzleştirir. Kapak kenarı gibi içe
  kıvrılan yüzleri normal yönüne göre ayrı haritaya koyun. Leke normal haritası kapalıyken de duruyorsa kaynak renk dokusudur.
- SDF parçasının uzak alan kısayolu (`if (r > R) return r − c`) **sürekli** olmalı. Gövdedeki `r > 0,24 → r − 0,22` gerçek
  ≈90 mm yerine 22 mm veriyordu; `smin` bu sahte değeri omuza çekti ve deltoidde basamak oldu (kol inince keskin kıvrım).
  Kıvrımın biçimden mi ağırlıktan mı geldiğini anlamak için parça SDF'lerini yüzey boyunca tek tek yazdırın (değer
  sıçraması = hata). Ağırlık yumuşatma bölgesini kemik toplamıyla seçmeyin: `shoulder01` → `upperarm01` geçişinde toplam ≈1.
- Kapak açıklığı tasarım açısı ile görünen açıklık aynı değil: bölme ince kenarı geri çeker. `aUp` 17° gözü faltaşı gibi
  açıyordu; 12,5° irisin tepesini örter. MakeHuman ile aynı kamerada yan yana render edip karşılaştırın.
- Kendi tabanın yüz oranlarını gözle değil ölçüyle ayarlayın: göz merkezine göre her 1 cm'lik dilimde orta çizgi çıkıklığı ve
  yarı genişlik, MakeHuman ağıyla aynı tabloda. SDF'yi doğrudan örneklemek ağdan ±2 mm farkla aynı sonucu verir ve 13 dakikalık
  üretimi beklemeden saniyeler içinde dener. Burun 7 mm uzun, çene ucu 4 mm aşağıdaydı; elmacık dar, şakak genişti (uzun yüz).
- İfade şeklinde köşeyi tek yarıçaplı Gauss ile çekmeyin: hareketsiz yanağa doğru itilir ve köşenin yanında keskin kıvrım çıkar.
  Etki alanını kasın çekiş yönünde geniş, dudağa doğru dar tutun; yanak kabarığı dar olursa parlak dikey şerit olur.
- Boyun önden şişe/piramit gibiyse trapezin nereden başladığına bakın: üst lifler ince bir tabakadır, boyun yanı C6'ya
  dek dik iner. Kulağın altından başlayan kalın trapez çene hattını yutar. Yüze ayrı katı (elipsoit) kabartı eklemek de
  (elmacık kemeri gibi) dar harmanda sosis, genişte şiş yanak yapar: geri alındı.
- Giysi kesimini bir hacmin içi/dışı ile sınırlamayın (`max(kesim, silindir)`): hacim sınırında dikey basamak olur. Kesim
  yüksekliğini sınırın dışına doğru yumuşakça yükseltin.
- Araç ağı: düz levha ve kutular eğrilik uyarlamalı ağda bile çok üçgen üretir (Cugnot ahşabı 137 bin). Gövdede
  `sizeRange` ve `h` ile sınırlayın. Üçgeni ağırlık merkezine göre malzemeye ayırmak tırtıklı sınır yapar; `split.g`
  ile üçgeni sınırda bölün.
- Güneş gölge kamerası ışık nesnesinin konumunu izler. Uzun bir yol boyunca durak durak çekimde ışığı her durağa
  `ease: 'constant'` ile taşıyın; `shadowSize` ≈16 keskin kalır.
- **Birleşik SDF'nin içi güvenilmez**: `smin(alt, kabin)` iki loftun buluştuğu yerde derinliği küçük gösterir. Gövdeyi
  `d + T` ile oyunca boşlukta tüm genişlik boyunca ince yatay zar kalır (Fins'te 450 bin gereksiz üçgen). İç boşluğu
  parçaların ayrı ayrı içe kaydırılmış hâllerinin birleşimiyle kurun ve parçaları örtüştürün. Üretimden önce kesiti
  (`yz`, `xz`) PNG'ye çizip bakın. Üretim günlüğünde bir parçanın üçgen sayısı birden katlanırsa, üçgen merkezlerinin
  x–z histogramı yerini gösterir.
- Cam kubbenin kesik kenarını koyu conta şeridiyle örtün (kubbe artık `domePanel`, aşağıya bakın). Kuşaktan aşağı uzatılan kabin, belden daralan gövdeyi delip yanda
  yarık açar; uzantıyı alt gövdenin yanal sınırıyla kısın.
- **İnce kabuğu (≲ 2h) SDF olarak ağa dökmeyin**: 8 mm'lik cam kubbe 7 mm ızgarada iç ve dış katmanı kırık parçalar hâlinde
  karıştırıyordu (kumlanma sanılan şey buydu). Tek katmanlı yüzeyi doğrudan ışın izdüşümüyle kurun (`domePanel`, `panel`).
  Sorunu yakın planda (`films/araba_test.js`: sabit sahne, 12 kamera) gölgesiz/gölgeli karşılaştırarak ayırın.
- Ağ ızgarasından ince ayrıntı (4 mm yuvarlatılmış delik kenarı) malzeme sınırı olarak kullanılırsa tırtıklı çıkar. Sınırı
  2B çizgiden türetilmiş düzgün bir `split.g` ile kesin ve üstüne conta/çıta koyun. Tekerlek yuvası astarı gibi gizli
  parçaları dış yüzeyden birkaç cm içeride tutun; yüzeye yakın kesişim koyu diş yapar.
- Plaka yazısında okuma yönü: önden bakan için sağ +y, arkadan bakan için −y.
- Çok parçalı SDF'lerde pahalı alt fonksiyonları (çokgen uzaklığı, loft) sınır kutusu erken çıkışıyla koruyun.
  Delikli gövde 46 sn'den 260 sn'ye çıkmıştı.
- `api.mesh('cube')` kenarı 2 m'dir: `s` ile gerçek ölçü vermek için `params: {size: 1}` kullanın.
- Alt köşede bilgi paneli varsa kamera bakışını özneden panel tarafına kaydırın (≈0,1 × uzaklık); özne kadrajın öbür yarısına oturur.
- Var olan bir test dosyasını kopyalayıp yenisini yazarken adını değiştirin (`insan_test.js` insan.js'in testidir).
- Ses üreteçlerinde gövde darbesini rezonansın yarı frekansında üretmeyin (≈35 Hz): dinlenmeyen alt bas tepe payını yer,
  karışım boğulur. Ana karışıma 35 Hz alçak kesen koyun; sonucu bant enerjisi tablosuyla ölçün.
- Röntgen (yarı saydam) gövdeli mekanizma sahnesinde parlak gök ve ışıyan zemin her şeyi süt gibi yapar: koyu stüdyo
  (dünya gücü ≈0,4, gök parıltısı yok), gövde opaklığı ≈0,085, ışımalar ≤2. Tekerlekleri de yarı saydam yapın, yoksa düzeneği örter.
- Düz saydamlıkla (0,085) röntgen gövdede iç katmanlar buruşuk kâğıt gibi görünür ve üst üste binip süt gibi bir pus yapar.
  Fresnel kenar saydamlığı kullanın (`rim: {min: 0,06, pow: 3}`, opaklık ≈0,34, koyu mavi renk). Parlak cilalı zeminde güneşin yansıması
  bloom ile büyük beyaz leke olur: stüdyo zemini koyu ve pürüzlü (rough ≈0,55) olsun.
- Görüntü ve ses aynı zaman çizelgesini paylaşmalı (`otomobil_mekzaman.js`): olayı iki yerde ayrı ayrı yazmak kaymaya yol açar.
  Ses dinlenemediği için piston ateşlemesi krank açısından türetilir (`motor(theta)`), devirden değil.
- Etiketler anlatımdaki sözcüğe bağlanır; çok etiket aynı anda kalırsa üst üste biner: her etikete `end` verin.
- GitHub tek dosyada 100 MB sınırı koyar: 5 dakikalık 1080p crf 19 ≈ 250 MB. Depoya girecek kopyayı `-crf 25 -maxrate 2200k`
  ile (≈ 85 MB) yeniden kodlayın, yüksek kaliteli kopyayı ayrı tutun.
- Koyu stüdyoda tam metal (`metal: 1`) büyük yüzeyler yansıtacak bir şey bulamaz ve kapkara görünür (V8 hava filtresi siyah disk gibiydi).
  Motor parçalarında boyalı döküm/saten alüminyum (`metal` ≤0,6, clearcoat) kullanın; silindir başına ayrı kapak yerine sıra başına tek kapak.
- Pah profilinin (Bezier) denetim noktası köşe değil, uçların ortasının özgün kenar çizgisine izdüşümü olmalı; köşeye çekilen
  profil yuvarlatılmış küpte kırışık yapar. Yuvarlatılmış köşe kapağı düzlemsel değildir: n-gen yerine merkezden yelpaze.
  Genişliği pahlanan köşelere bağlı en kısa kenarın yarısıyla sınırlayın, yoksa ofsetler birbirini geçer.
- Betikteki `console.log`/`warn`/`error` render günlüğüne `[konsol…]` önekiyle düşer. Işıkların gerçek konumu ve sahne ölçüsü için `--info`.
- **Spot ışık 1 m geride yanıyordu** (yarışmada 17 tasarımcı yaşadı): three.js `SpotLight`/`DirectionalLight` kurucusu konumu
  `Object3D.DEFAULT_UP`'a koyar; Z-yukarı düzende bu (0,0,1) olur ve ışık nesnenin yerel +Z'sinde, yani bakış yönünün 1 m gerisinde
  kalır. `buildLight` artık sıfırlıyor. Eski filmlerde spotlar hedefe 1 m daha yakın, yani biraz daha parlak. Belirti: ışık havuzu masaya
  düşmez ya da çok geniştir, lamba başı kendi ışığını gölgeler (havuzda koyu disk), koni dışındaki parçalar aydınlanır.
- Gölge kamerası `near` (three varsayılanı 0,5 m) masa ölçeğinde yakın her şeyi gölge dışı bırakır: artık 0,02 m, `light({shadowNear})`.
- three `LatheGeometry` Y ekseni çevresinde döner ve profil yukarıdan aşağı verilirse yüzler içe döner (kapkara parça): `api.lathe` kullanın.
- Yarışma deneyimi: 20 ajandan 6'sı kuyruk dışı tek kare render'a kaçtı, çünkü teşhis için üç kare beklemek pahalıydı. Teşhis araçlarını
  (`--kare`, `--kirp`, `--info`) baştan verin; aynı hatayı her ajan ayrı ayrı 4–7 render harcayarak buldu: ortak bir "bilinen sorunlar"
  kanalı olsaydı ilk bulan haber verebilirdi.
- Işın izleyici artık `surf` kaplamalarını ve alan ışığını (`light('area')`, MIS) destekler. Gerçekçi vitrin karesi için
  ISIN.md › "Mimari görselleştirme gerçekçiliği" listesine uyun. Parıltı noktalarının kaynağını ışıkları tek tek kapatarak bulun:
  sıcak noktalar lamba içindeki büyük yarıçaplı nokta ışıktan, beyaz noktalar parlak yüzeyde alan ışığından geliyordu.
- Opaklıkla taklit edilmiş camın (ampul, `opacity` 0,13) içinde yakın bir nokta ışık varsa ışın izleyicide camda turuncu gren
  olur: opaklık yazı-tura ile örneklenir ve cam ara sıra opak parlak yüzeye dönüşür. Malzemeye `thin: true` verin (ince cam).
- `surf: {type: 'paint'}` verniksiz (clearcoat yok) malzemede raster gölgelendiriciyi derleme hatasıyla bozuyordu
  (`clearcoatNormal` tanımsız): kabartı artık `#ifdef USE_CLEARCOAT` içinde.
- Ev sahnesi dersleri: iki katmanlı duvarda (taş + iç sıva) iç katman köşeye kadar uzarsa dış cephede ince açık renkli dikey çizgi
  görünür; iç katmanı dış katman kalınlığı kadar kısaltın, dik duvarın dış katmanını köşeye değdirin. Cephede serbest düşen iniş borusu
  konsol altında kolon gibi okunur. Işın izleyicide cam buzlu, karo derzi kesik ya da gök gri-kahve görünürse ISIN.md › 11–12.
  İç mekân karesinde pozlamayı `onFrame` ile kareye göre değiştirin (`api.post({exposure})`, `films/ev.js` `cameras`).
- **Mimari kare "ruhsuz" görünüyorsa** (kullanıcı geri bildirimi, Zeytinli Ev): sırayla şunlara bakın.
  1. **Güneş kameranın arkasındaysa** görünen her yüz aynı aydınlanır, gölgeler görünmeyen yere düşer: düz, katalog görüntüsü. Güneşi her plan
     için ayrı kurun (`films/ev.js` `GUNES`, `onFrame` içinde `SUN.set`): görünen bir yüz ışıkta, öbürü gölgede; pergola/saçak gölgesi kadrajda.
  2. **Güneş yönü konumdan değil nesnenin dönüşünden gelir** (yerel −Z hedefe bakar). Kare kancasında yalnız `position` değiştirmek hiçbir
     şeyi değiştirmez; `quaternion`ı `Matrix4.lookAt(göz, hedef, Z)` ile yeniden kurun.
  3. Gök gücü güneşe göre düşük olsun (gündüz ≈0,55, güneş 5,2); AgX beyaz sıvayı omuzda sıkıştırır, kontrastı `curve` ile geri verin.
  4. Tek renkli yeşil tepe düzlemi en yapay öğedir: bakımlı çim yalnız bahçede, dışarısı kuru çayır + tutam/maki/zeytinlik/selvi (`lib/ev.js`).
  5. Bulut (`sky.clouds`), uzak sis (`world({fog: 0,0009})`), 2,39:1 kadraj, ön plan öğesi (saksı, dal), renk vurgusu (begonvil),
     yaşanmışlık (havlu, kitap, bardak, ekmek) ve film son işlemi (`curve`, `shadowTint`/`highlightTint`, `bloomTint`, `chroma` ≤0,3, gren).
- **Foto-gerçekçilik turu (Zeytinli Ev, 2560×1072)**: uzaktaki pürüzsüz gürültülü küre yaprak kütlesi "lolipop", yassı öbek ot
  tutamı "çakıl taşı" gibi okunur. Küreye `surf: {type: 'foliage'}` (yaprak kümesi hücreleri, arada koyu boşluk) ve silüeti
  parçalayan dal kartları (`blob(..., sprig)`) verin; ot tutamını tellerle kurun. Geniş arazide **sheen** sıyırma açısında bütün
  renk lekelerini sarıya boğar: çayırda `sheen` ≤0,12, lekeler `surf: {type: 'meadow'}`. Taş duvarda derzi açık renk değil
  geride ve gölgede tutun. Küçük ölçekli (%25–50) ışın izleme önizlemesinde gürültü giderici güneş şeridi gölgelerini yayar:
  "güneş kayboldu" demeden tam ölçekte bakın ya da raster ile karşılaştırın (raster gölge haritası yalnız `shadowSize`
  içinde, uzak engeller ışın izleyicide görünür). Yüksek çözünürlük için `--tile` + `tools/doseme.py` (BETIK.md). Süre: gündüz yarım kare (1328×1072, 192 spp) 53–96 dk; akşam karesi (çok ışık) yarımda 2 saat sınırını aşar, sağ yarıyı üst/alt ikiye bölün (`1232,0,1328,584` + `1232,488,1328,584`); birleştirici farklı boyutlu döşemeleri kabul eder.
- Yürüme kipini başsız tarayıcıda gerçek zamanla test etmeyin: SwiftShader'da kare hızı düşük, `dt` 0,05 sn'de kırpıldığı için
  3 sn'de 15 cm yürünür ve "duvara takıldı" sanılır. `window.bicim.walk.keys` ile tuşları verip `tick(1/60)`'ı döngüde çağırın.
  Çizgi halindeki yardımcı (ışık yönü gibi görünen) seçili nesnenin taşıma tutamacıydı (`TransformControls` AXIS): yürürken gizlenir.
- **Kullanıcının tarayıcısında ✦ ışın izleme bembeyaz** (Zeytinli Ev, 5,6 milyon üçgen): tam ekran çözünürlükte tek geçiş GPU'yu
  saniyelerce meşgul ediyor, Windows TDR / tarayıcı gözetimcisi bağlamı düşürüyordu (başsız render'da `--disable-gpu-watchdog` olduğu
  için biz görmüyorduk). Görünüm artık ≈0,5 MP iç çözünürlükte, ≈32–64 bin piksellik şeritlerle (`passStrips`, her şeritten sonra
  `gl.flush`), en çok 5 sekmeyle çiziyor; bağlam düşerse açıklama çıkar ve bütçe (`localStorage bicim.ptBudget`) yarıya iner.
  Gölgelendirici derleme hatası da artık ekranda (`renderer.debug.onShaderError`).
- Işık testinde `api.clear()` çağırmayan sahne varsayılan 1000 W nokta ışığı taşır: "dik yüz güneşte aydınlık" gibi sahte hata görürsünüz.
  Önce `--info` ile ışık listesine bakın.

## Regresyon testleri

Çokgen ağ işlemleri (halka kesim, döngü, pah): `node --import ./tools/test/kanca.mjs tools/test/polymesh_test.mjs`.
Her test ağın kapalı kaldığını (her kenar iki yüzde, ters yönde), Euler sayısını ve normallerin dışa baktığını denetler.
Yeni ağ işlemi eklerken buraya test ekleyin. Şekil üreteçleri (torna, boru, yay, yuvarlatılmış kutu, otomatik yumuşatma):
`node --import ./tools/test/kanca.mjs tools/test/sekil_test.mjs`. Işıkların gerçek konumu (spot 1 m hatası): `node tools/test/isik_test.mjs`. Yürüme kipi (kapı, merdiven, duvar, noktalar; sunucu 8765 açık olmalı): `node tools/test/yurume_test.mjs`. `kanca.mjs`, Node'da `three` içe aktarımını `vendor/`a yönlendirir.

`films/test/pt_test.js` Cornell kutusu ışın izleme testidir: cam, altın, kadife ve ışıyan panel içerir. `films/test/pt_surf_test.js`: ışın izleyicide yordamsal kaplamalar ve alan ışığı (raster ile karşılaştırın).

```bash
node tools/render.mjs films/test/pt_test.js --engine path --spp 64 --width 640 --height 480 --frame 1 -o pt.png
```

Arayüz akış testleri için Playwright betikleri yazın: menüleri açın, ✦ kipini seçin, malzeme
hazırlarını uygulayın ve konsolda hata olmadığını doğrulayın.

## Sürekli gelişim

Her oturumun sonunda:

1. Yeni öğrenilen teknikleri ANIMASYON.md ya da ISIN.md'ye kaynaklarıyla ekleyin.
2. Yeni hataları/dersleri bu dosyanın "Öğrenilen dersler" bölümüne yazın.
3. Yeniden kullanılabilir kodu `films/lib/` altına taşıyın.
4. Değişiklikleri commit edip itin.

Yol haritası:

- Doku haritaları.
- Hacimsel ışık huzmeleri.
- ReSTIR.
- Zamansal birikim + SVGF.
- TLAS/BLAS ile animasyonda hızlı BVH.
- Dudak hareketi (vizemler).
- Dudak senkronu.
- Ses: konuşma/anlatım, sahneye bağlı 3B ses (şimdilik `tools/ses/` ile elle zamanlanmış karışım).
