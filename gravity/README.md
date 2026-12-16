# Kütle Çekimi Simülasyonu (Newton N-cisim)

Newton'un evrensel çekim yasasıyla çalışan, 3B, doğrudan toplamalı bir N-cisim simülasyonu. Bütün korunum yasaları her karede ölçülür ve fizik 17 otomatik testle sınanır. Harici kütüphane kullanmaz.

| Dosya | İçerik |
|---|---|
| [`physics.js`](physics.js) | Fizik çekirdeği: sabitler, kuvvetler, integratörler, çarpışmalar, korunum ölçümleri, Kepler/yörünge elemanları, formül kütüphanesi |
| [`presets.js`](presets.js) | 7 hazır senaryo (gerçek Güneş sistemi verileri dahil) |
| [`index.html`](index.html) | Herkes için arayüz: büyük düğmeler, sade bilgi kartı, önceden çizilen yolla gezegen fırlatma; ayrıca formüller ve korunum tablolarını gösteren "Uzman modu" |
| [`test.js`](test.js) | Fizik doğrulama testleri |

## Çalıştırma

`index.html` dosyasını doğrudan tarayıcıda açın. Sunucu gerekmez (internet yalnızca yazı tipi için kullanılır).

Kullanım: oynat/duraklat ve hız çubuğuyla zamanı yönetin, bir gezegene dokunarak bilgisini görün, "Gezegen fırlat"a basıp boş bir yere dokunarak sürükleyin (kesik çizgi gideceği yolu gösterir). İlk açılışta kısa bir anlatım gelir; "Nasıl?" düğmesiyle tekrar açılır.

Testler (Node 18+):

```bash
node --test gravity/test.js
```

## Fiziksel model

Simülasyon saf Newton mekaniğidir. Kullanılan birim sistemi SI ya da tutarlı herhangi bir sistem olabilir (G = 1 olan N-cisim birimleri gibi).

| Yasa / büyüklük | Formül | Kodda |
|---|---|---|
| Evrensel çekim | F⃗ᵢⱼ = G mᵢ mⱼ (r⃗ⱼ − r⃗ᵢ) / \|r⃗ⱼ − r⃗ᵢ\|³ | `NBody.computeAccelerations` |
| Newton 2. ve 3. yasa | a⃗ᵢ = F⃗ᵢ/mᵢ , F⃗ᵢⱼ = −F⃗ⱼᵢ (her çift bir kez hesaplanır) | `NBody.computeAccelerations` |
| Çekim alanı ve potansiyel | g⃗ = −∇Φ , Φ = −Σ G mⱼ / √(r² + ε²) | `NBody.fieldAt` |
| Kinetik / potansiyel enerji | K = Σ ½mv² , U = −Σᵢ<ⱼ G mᵢmⱼ / √(rᵢⱼ² + ε²) | `kineticEnergy`, `potentialEnergy` |
| Momentum, açısal momentum | P⃗ = Σ mv⃗ , L⃗ = Σ m r⃗×v⃗ + Σ S⃗ | `momentum`, `angularMomentum` |
| Kütle merkezi | R⃗ = Σ mr⃗ / M , R⃗(t) = R⃗₀ + V⃗t | `centerOfMass`, `diagnostics` |
| Virial teoremi | ⟨2K⟩ = −⟨U⟩ | `diagnostics().virial` |
| İki cisim indirgemesi | μ = G(M + m) , m_r = Mm/(M+m) | `relativeOrbit`, `Formulas.mu` |
| Yörünge enerjisi | ε = v²/2 − μ/r = −μ/2a | `orbitalElements` |
| Eksantriklik vektörü | e⃗ = (v⃗ × h⃗)/μ − r̂ | `orbitalElements` |
| Kepler I, II, III | r = p/(1 + e cos ν) , dA/dt = h/2 , T = 2π√(a³/μ) | `orbitalElements`, `Formulas` |
| Kepler denklemi | M = E − e sin E , M = e sinh F − F | `solveKeplerElliptic`, `solveKeplerHyperbolic` |
| Vis-viva | v² = μ(2/r − 1/a) | `Formulas.visViva` |
| Dairesel ve kaçış hızı | v_c = √(μ/r) , v_e = √(2μ/r) | `Formulas` |
| Hill küresi, etki küresi | r_H = a(1−e)∛(m/3M) , r_SOI = a(m/M)^{2/5} | `Formulas` |
| Lagrange noktaları | L₁,₂ ≈ a(1 ∓ ∛(q/3)) , L₃ ≈ −a(1 + 5q/12) , L₄,₅ : 60° | `Formulas.lagrangePoints` |
| Roche sınırı | d = R_M∛(2ρ_M/ρ_m) (katı) , 2.44 R_M∛(ρ_M/ρ_m) (akışkan) | `Formulas` |
| Yüzey çekimi, yoğunluk, bağlanma enerjisi | g = GM/R² , ρ = 3M/4πR³ , U = −3GM²/5R | `Formulas` |
| Gelgit ivmesi | Δa ≈ 2GMd/r³ | `Formulas.tidalAcceleration` |
| Serbest düşüş süresi | t = (π/2)√(r³/2μ) , t_ff = √(3π/32Gρ) | `Formulas` |
| Sinodik dönem | 1/S = \|1/T₁ − 1/T₂\| | `Formulas.synodicPeriod` |
| Newton yaklaşımının geçerliliği | v ≪ c , r ≫ r_s = 2GM/c² | `relativisticCheck` |

### Tutarlılık güvenceleri

- **Yumuşatma (ε):** Varsayılan değeri 0'dır, yani saf Newton çekimi kullanılır. ε > 0 seçilirse kuvvet ve enerji aynı Plummer potansiyelinden türetilir. Böylece F = −∇U ilişkisi bozulmaz (sayısal türevle test edildi).
- **Çarpışmalar:** Tamamen esnek olmayan birleşme olarak modellenir. Kütle, momentum, yörünge + spin açısal momentumu ve hacim korunur. Dış mekanik enerjiden çıkan miktar Q iç enerjiye yazılır ve iki parçaya ayrılır:
  - ısı: ½μv²ᵣₑₗ (her zaman ≥ 0)
  - öz-çekim bağlanma enerjisi: ≈ −Gm₁m₂/d

  Böylece K + U + Q korunur.
- **Başlangıç koşulları:** Her senaryo, yörünge elemanlarından Kepler denklemi çözülerek kurulur. Sistem kütle merkezi çerçevesine taşınır, dolayısıyla P = 0 olur.
- **İntegratörler:**

  | Yöntem | Mertebe | Simplektik |
  |---|---|---|
  | Yarı örtük Euler | 1 | evet |
  | Hız-Verlet | 2 | evet |
  | Yoshida | 4 | evet |
  | RK4 | 4 | hayır (karşılaştırma için) |

  Simplektik yöntemler zamanda tersinirdir ve enerji hataları sınırlı kalır. "v → −v" düğmesiyle sistem başlangıç durumuna geri döndürülebilir.

## Testler neyi kanıtlıyor?

1. Ters kare yasası ve F⃗ᵢⱼ = −F⃗ⱼᵢ. Dünya yüzeyinde g ≈ 9.82 m/s².
2. **Kabuk teoremi:** 4000 noktalı küresel kabuğun içinde net çekim ≈ 0, dışında GM/r².
3. **Kepler III:** Dairesel yörünge, T = 2π√(a³/μ) sonra başlangıç noktasına döner (hata < 10⁻⁹).
4. Eksantrik ve eğik yörüngede (e = 0.7) sayısal çözüm, analitik Kepler çözümüyle 3 dönem boyunca örtüşür.
5. Yörünge elemanları ile durum vektörü arasındaki dönüşüm iki yönde de tutarlıdır (eliptik ve hiperbolik). Vis-viva sağlanır.
6. **Kepler II:** Alan hızı sabittir.
7. Rastgele 30 cisimde enerji, momentum, açısal momentum ve kütle merkezi hareketi korunur.
8. Integratör mertebeleri ölçülür: hata ∝ Δt¹, Δt², Δt⁴, Δt⁴.
9. Simplektik yöntemlerde enerji hatası 200 dönem boyunca büyümez, RK4'te doğrusal büyür.
10. **Zamanda tersinirlik:** ileri git, v → −v yap, aynı sayıda adım at; başlangıca 10⁻¹¹ hassasiyetle dönülür.
11. Sekiz şekli üç cisim çözümü bir dönem sonra kendini tekrarlar.
12. **Virial teoremi:** Kepler yörüngesinde ⟨2K⟩/⟨−U⟩ = 1.
13. Birleşmede kütle, momentum, açısal momentum (spin dahil), K + U + Q ve hacim korunur.
14. **Güneş sistemi:**
    - Dünya yılı 365.256 gün, Ay'ın yıldızıl dönemi 27.32 gün.
    - Ay'ın merkez cismi Dünya, Dünya'nınki Güneş olarak bulunur.
    - 1 yılda |ΔE/E| < 10⁻⁸.
15. **Lagrange L4:** Truva asteroitleri 20 Jüpiter yılı boyunca 60° bölgesinde kalır.
16. Yumuşatılmış potansiyelde kuvvet = −∇U.
17. Formül kütüphanesi bilinen değerleri verir: 29.78 km/s, 11.19 km/s, r_s(Güneş) = 2.95 km, Hill(Dünya) = 1.5 milyon km, Mars sinodik dönemi 780 gün.

## Senaryolar

- **Güneş sistemi (J2000):** Güneş, 8 gezegen ve Ay. JPL'nin yaklaşık yörünge elemanları kullanılır.
- **Kepler yörüngesi (e = 0.6):** Kepler yasalarını gözlemlemek için.
- **İkili yıldız + gezegen:** Kepler-16 benzeri, iki yıldızın birden etrafında dolanan bir gezegen.
- **Lagrange noktaları:** Güneş–Jüpiter sistemi. L4/L5 kararlı, L1/L2/L3 kararsız.
- **Sekiz şekli:** Chenciner–Montgomery periyodik üç cisim çözümü.
- **Soğuk çöküş:** 150 parçacık. Çarpışan parçacıklar birleşir ve Q izlenir.
- **Gökada yakın geçişi:** 270 cisim, ε = 0.05. Gelgit kuyrukları oluşur.

## Sınırlar

- **Görelilik yok.** Model Newton mekaniğidir, bu yüzden Merkür'ün günberi kayması gibi genel görelilik etkileri yoktur. `relativisticCheck` modelin geçerli olup olmadığını gösterir (v/c ve r/r_s).
- **Sabit zaman adımı.** Uyarlamalı adım simplektikliği bozacağı için kullanılmadı. Arayüzdeki "Δt / t_min" göstergesi adımın yeterince küçük olup olmadığını gösterir.
- **Hesap maliyeti O(N²).** Bu yüzden birkaç yüz cisme kadar akıcı çalışır.
- **Cisimler noktasal kütledir.** Basıklık (J₂), gelgit deformasyonu ve ışınım basıncı modellenmez.
