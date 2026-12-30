# Biçim'de ışın izleme (path tracing)

Biçim'in ikinci render motoru, tarayıcıda WebGL2 üzerinde çalışan **ilerlemeli bir yol izleyicidir**
(`js/pathtracer.js`). Görünümde **✦ Işın izleme** gölgeleme kipiyle gerçek zamanlı olarak örnek
biriktirir. Render sekmesindeki **Render motoru › Işın izleme** seçiliyse PNG/video çıktısı da onunla
alınır. Komut satırında `--engine path` kullanılır.

## Mimari

```
sahne ─► update()  ─► dünya uzayında birleşik geometri (konum + normal + malzeme no)
                     ─► BVH (three-mesh-bvh, SAH, yaprak ≤ 4 üçgen), yalnız geometri değişince yeniden kurulur
                     ─► malzeme dokusu (malzeme başına 6 texel), ışık dokusu (ışık başına 4 texel)
setCamera()  ─► ince mercek kamerası (alan derinliği), değişirse birikim sıfırlanır
sample(n)    ─► piksel başına n örnek; ping-pong kayan noktalı hedeflerde ortalama
               ilk çağrıda G-buffer: normal+derinlik, albedo
output()     ─► À-Trous gürültü giderici (5×5 B3 çekirdeği, 1-2-4-8-16 adım; normal/derinlik/parlaklık kenar
               durdurma; albedo ilk adımda bölünür, son adımda geri çarpılır = doku ayrıntısı korunur)
post.finish ─► bloom, pozlama, AgX ton eşleme, renk derecelendirme, vinyet, gren (raster yoluyla ortak)
```

**Gölgelendirici (PT_FS)**: kip 0 = yol, 1 = normal+kamera derinliği, 2 = albedo.

- **BSDF**: Lambert yayılma + GGX yansıma (Heitz 2018 VNDF örnekleme, Smith G2). Metal: renkli
  Fresnel. Dielektrik: Fresnel'e göre yansıma/kırılma seçimi (cam, su, kornea). Vernik katmanı
  (clearcoat). Kumaş parlaklığı (Charlie sheen). Deri altı saçılımı için ucuz bir yaklaşım: yüzeyin
  arkasına doğru yayılan geçirgenlik (`subsurface`, `subsurfaceColor`).
- **Doğrudan ışık (NEE)**: her sıçramada rastgele **bir** ışık seçilir, gölge ışını atılır, olasılıkla
  bölünür. Nokta/spot ışıklar küçük küre (`radius`, yumuşak gölge), güneş açısal disk (`sunAngle`,
  derece). Şiddetler three.js ile aynı: renk×güç, 1/d^bozulma, spot için smoothstep. Işıyan yüzeyler
  BSDF örneklemeyle bulunur.
- **Alan ışığı** (`light('area', {size})`): dikdörtgen, tek yüzlü Lambert yayıcı. Işıma = 0,8·P / A (aynı güçteki nokta ışıkla
  aynı toplam akı). Işık örneklemesi (alan üzerinde düzgün) ile BSDF örneklemesi **çoklu önem örneklemesiyle** (MIS, güç sezgisi;
  Veach 1997) birleşir: BSDF ışını bir alan ışığını sahne isabetinden önce keserse ışıması MIS ağırlığıyla eklenir. Parlak
  yüzeylerde (vernik, metal, mermer) pencere yansıması böylece parıltı noktası yapmaz. Kameraya görünmez.
- **Yordamsal kaplamalar** (`surf`): raster `surfShader`'ın GLSL eşi. Üçgen başına nesne uzayı konumu ayrı bir öznitelik
  dokusunda (`posTex`) taşınır; renk ve pürüzlülük orada değerlendirilir, kabartı yükseklik alanının sonlu farkla eğimiyle
  (nesnenin normal matrisi kovektörü dünyaya doğru taşır). G-buffer albedosu da kaplamalı renktir, bu yüzden gürültü süzgeci
  ahşap damarını silmez. Kaplamalı malzeme nesneye özgüdür (malzeme dokusunda normal matrisi).
- **Ortam**: prosedürel gök dokusu (eşdikdörtgen, `backgroundRotation` ile aynı dönüş) ya da yarıküre ışığı.
- **Sis**: birincil ışında FogExp2 (raster ile aynı yoğunluk), sis rengi gökten.
- **Rus ruleti** 2. sıçramadan sonra. **Dolaylı ışık kırpma** (`clamp`) ateş böceği (firefly) piksellerini keser. Cycles gibi
  yalnız dolaylıya uygulanır: yüzey saçılma sayısı `nB` ile sayılır, cam kırılması sayılmaz. Camın ardındaki gök ve ilk yüzeyin
  BSDF ile gördüğü gök/alan ışığı kırpılmaz (önceden pencereden bakan gök kırpılıp kararıyordu).
- **Alan derinliği**: mercek yarıçapı = (12 / tan(fov/2)) / 1000 / (2·f) · dofScale. Odak, kameranın
  DOF ayarından (nesne ya da mesafe) gelir.
- **Hareket bulanıklığı**: video render'ında örnekler hareket bulanıklığı alt karelerine bölünür
  (`post.motionBlur` = n alt kare → kare başına spp/n örnek).

## Kullanım

| Yer | Ayar |
|---|---|
| Görünüm | Gölgeleme menüsü › ✦ (ya da üst çubuktaki ✦ düğmesi). Kamera durunca örnekler birikir; sayaç bilgi satırında |
| Render sekmesi | Render motoru: Rasterleştirme / Işın izleme; Örnek (spp), Sıçrama, Kırpma, Gürültü giderme |
| Malzeme | Gelişmiş katmanlar: vernik, kumaş parlaklığı, geçirgenlik + kırılma indisi + kalınlık, deri altı saçılımı. Hazırlar: Cam, Cilt, Kadife, Araba boyası, Su |
| Işık | Yarıçap (yumuşak gölge), güneş açısal çapı |
| Betik | `api.scene({ engine: 'path', spp: 128, bounces: 5, denoise: true, clamp: 8 })` |
| Komut satırı | `node tools/render.mjs films/filiz.js --engine path --spp 256 --frame 900 -o kare.png` |

**Önerilen değerler**: önizleme 32–64 spp; durağan son kare 256–1024 spp; video karesi 64–128 spp
(+ gürültü giderme). Dış mekân 4–5 sıçrama, iç mekân/cam 6–8 sıçrama.

## Komut satırı ve grafik sürücüsü

`tools/render.mjs --gl auto` (varsayılan) Linux'ta **Xvfb + Mesa llvmpipe** kullanır
(`--use-angle=gl`, başlıklı tarayıcı). Gerekirse Xvfb'yi kendisi başlatır.

**Önemli bulgu**: Chromium'un yazılım yedeği SwiftShader (Subzero JIT), yol izleyicinin büyük
gölgelendiricisini **yanlış derliyor**: çıktı ya düz beyaz ya da çöp oluyor. Mantık doğru. Hata,
gölgelendirici boyutu bir eşiği aşınca ortaya çıkıyor. llvmpipe doğru çalışıyor. Gerçek GPU'lu bir
makinede `--gl gpu` en hızlısıdır (ışın izleme ve 4K için önerilir).

Ölçümler (4 çekirdekli sanal makine, llvmpipe):

- Cornell kutusu, 640×480: 64 spp ≈ 36 sn.
- `filiz.js`, 1080p raster, 2 alt kare hareket bulanıklığı: ≈ 3,7 sn/kare.
- `filiz.js`, 4K (3840×2160) raster: ≈ 17–20 sn/kare.
- `filiz.js`, 1280×720 ışın izleme, 64 spp (≈735 bin üçgen): ≈ 470 sn. Çıktı: `films/filiz_isin_1070.png`.

**İkinci bulgu, GPU gözetimcisi**: Büyük sahnede tek bir tam ekran geçiş llvmpipe'ta ≈10 sn sürer.
Chromium'un GPU gözetimcisi bunu askıda sanıp bağlamı öldürür. Sonuç bembeyaz kare ve konsolda
`Shader Error … VALIDATE_STATUS false` olur. Düşük spp ile çalışıp yüksek spp ile bozulması bunun işaretidir.
Çözüm: `--disable-gpu-watchdog` (render.mjs'de varsayılan).

Gerçek bir GPU'da aynı işler 10–100 kat hızlıdır.

## Sınırlamalar ve yol haritası

- Doku haritaları yok; yordamsal `surf` kaplamaları var. Doku haritalı (`setMaps`) malzemeler düz renk görünür.
- Hacim saçılımı yok: sis yalnız birincil ışında, ışık huzmeleri raster yolunda `blend:'add'` hilesiyle yapılır.
- SSS gerçek rastgele yürüyüş değil, geçirgenlik yaklaşımıdır.
- Animasyonda geometri değişirse (rüzgâr, deform) BVH her kare yeniden kurulur. Büyük sahnelerde
  bu, kare başına saniyeler sürebilir. Sonraki adım: değişmeyen nesneler için ayrı BVH (TLAS/BLAS) ya
  da `refit`.
- Sonraki adımlar: ReSTIR DI (çok ışıklı sahneler), zamansal birikim + SVGF (gerçek zamanlı hareketli
  görüntü), çok önemli örnekleme (MIS) ile ışıyan yüzeyler, HDRI ortam önem örneklemesi.

## Mimari görselleştirme gerçekçiliği (`films/kazan_vitrin.js`)

Yarışma birincisi lambanın "fotoğraf gibi" vitrin karesinden çıkanlar:

1. **Kapalı oda**: ışık yalnız pencereden girer ve duvarlardan seker. Açık sahnede ortam her yönden doldurur ve düz görünür.
2. **Tutarlı ışık**: pencere alan ışığı gökle aynı renkte ve gücü gök parlaklığına uygun. Mavi saat (soğuk pencere) ile sıcak
   lamba havuzunun karşıtlığı. Oda karanlık, lamba baskın; pozlama lambaya göre.
3. **Her kenar yuvarlatılmış** (`api.box` round 2–6 mm): ışık kenarda parlar, keskin CG kenarı kalmaz.
4. **Fiziksel metal rengi**: metalde `color` yansıma rengidir (f0). Bakır f0 ≈ #b5683f (eskimiş); #8e3f1c gibi koyu değer
   boyalı ve pembe görünür. Pirinç ≈ #c9a050.
5. **Ahşap**: özü (pith) tablanın dışına kaydırın (`surf.offset`) — düz biçilmiş katedral damar. Öz merkezdeyse eş aralıklı zebra çizgileri çıkar.
6. **Kamera**: 35–50 mm (fov 22–31°), göz hizasının biraz altı, fiziksel alan derinliği (`post({dofScale: 1})`, f/2,8–4).
7. **Ton eşleme AgX**; `neutral` sıcak lamba ışığını turuncu-pembe ve aşırı doygun yapıyordu.
8. **Parıltı noktası avı**: (a) nokta ışık yarıçapı (varsayılan 0,1 m) yakın parçalara göre büyükse 1/d² patlar → küçük
   yarıçap; (b) parlak yüzeylerde alan ışığı → MIS; (c) alan ışığı çerçeveye değmesin; (d) gölgesiz (`shadow: false`) ışık
   abajurun dışını da aydınlatır. Kaynağı bulmak için ışıkları tek tek kapatan `films/_dbg_*.js` sahneleri yazın.
9. **İnce cam** (`thin: true`): raster için `opacity` ile taklit edilmiş cam (ampul kabuğu), ışın izleyicide opaklık
   yazı-turasıyla örneklenirse örneklerin %13'ünde opak parlak yüzeye dönüşür ve içindeki 3 cm'lik nokta ışık keskin parıltı
   noktaları (gren) yapar. `thin` malzemede ışın sapmadan geçer (`mix(1, color, opacity)` renk alır) ya da iki arayüzlü Fresnel
   olasılığıyla (`2R/(1+R)`, `ior`) pürüzlülük kadar dağılarak yansır; ışıma `emissive × opacity`. Kaynağı bulmak için camı
   gizleyen/ışımasını kapatan iki `_dbg` sahnesi yeterliydi.
11. **Albedo G-arabelleği birikimli**: tek, piksel merkezli albedo örneği ince derzleri (karo, taş) testere dişi/kesik çizgiye çevirir;
    albedo ilk 32 örnekte titreşimli ve mercekli ortalanır (`ALB_N`). **Pürüzsüz cam ve su G-arabelleğinde geçilir**: yoksa süzgeç cam
    düzlemini tek yüzey sanıp ardındaki her şeyi buzlu cam gibi bulandırır (pencereden görünen manzara, havuz tabanı).
    Geçiş düz değil **Snell kırılmasıyla** olmalı: düz geçiş pencere camında doğru, ama kalın eğri camda (Cornell küresi) renk
    ters dönmüş görüntüyü gösterirken G-arabelleği düz arkayı gösterir ve küre yine buzlu çıkar. İnce cam (`thin`) düz geçilir.
12. Yordamsal gök dokusu (`flipY` yok) ışın izleyicide baş aşağıydı: gök rengi zeminden, zemin rengi tepeden geliyordu (`envFlip`).
    Belirti: raster gökyüzü mavi, ışın izlenmiş gri-kahve. Ev sahnesi: `films/ev.js` (gündüz), `films/ev_aksam.js` (mavi saat).
10. Süre (llvmpipe): 640×360 64 spp ≈ 100 sn; 1280×720 640 spp ≈ 78 dk, 512 spp yakın plan ≈ 60 dk.

## Kaynaklar

- Veach, *Robust Monte Carlo Methods for Light Transport Simulation* (1997), bölüm 9 (MIS, güç sezgisi)

- three-gpu-pathtracer: <https://github.com/gkjohnson/three-gpu-pathtracer>
- three-mesh-bvh: <https://github.com/gkjohnson/three-mesh-bvh>
- WebGL-2-Path-Tracer: <https://github.com/saaaji/WebGL-2-Path-Tracer>
- THREE.js-PathTracing-Renderer: <https://github.com/erichlof/THREE.js-PathTracing-Renderer>
- SVGF (Schied vd. 2017): <https://cg.ivd.kit.edu/publications/2017/svgf/svgf_preprint.pdf>
- À-Trous gürültü giderme örneği: <https://github.com/HummaWhite/Project4-CUDA-Denoiser>
- Blender Cycles örnekleme ayarları: <https://docs.blender.org/manual/en/4.5/render/cycles/render_settings/sampling.html>
- Heitz 2018, GGX VNDF örnekleme: <https://jcgt.org/published/0007/04/01/paper.pdf>
- VNDF küresel başlık örneklemesi: <https://arxiv.org/pdf/2306.05044>
- GGX önem örneklemesi: <https://schuttejoe.github.io/post/ggximportancesamplingpart1>
- UCSD CSE168 ders notları (NEE, MIS): <https://visualcomp.ucsd.edu/classes/cse168/sp24/lectures/168-lecture9.pdf>
- Ray Tracing Gems II, bölüm 14 (ReSTIR): <https://developer.download.nvidia.com/ray-tracing-gems/rtg2-chapter14-preprint.pdf>
