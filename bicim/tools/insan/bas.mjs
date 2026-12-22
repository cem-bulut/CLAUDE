// tools/insan/bas.mjs: baş ve boyun heykeli (SDF). Anatomik katmanlar: kafatası (beyin kutusu, alın kemiği, kaş
// çıkıntısı, elmacık kemiği, çene kemiği), yumuşak doku (yanak yağ yastığı, çiğneme kası, ağız çevresi kası),
// yüz ayrıntıları (göz kapakları, burun, dudaklar, kulak). Koordinatlar: Z yukarı, metre, yüz +X, sol +Y.
// Ölçüler: yetişkin erkek yüz antropometrisi (Farkas 1994 normları; göz bebekleri arası 62 mm, ağız genişliği
// 52 mm, burun boyu 50 mm, yüz yüksekliği 122 mm). Yüz simetriktir; asimetri ifade şekillerinden gelir.
import { buildFaceHF } from './yuz.mjs';
import { smin, smax, ssub, sm, mix, clamp, sphere, ellipsoid, ellipsoidR, frame, capsule, roundCone, tube, cr1, vnoise3 } from './sdf.mjs';

const D2R = Math.PI / 180;

export const HEAD = {
  eye: [0.1286, 0.0310, 1.6268], eyeR: 0.0120,
  nasion: [0.1520, 0, 1.6390], noseTip: [0.1730, 0, 1.5880], subnasale: [0.1555, 0, 1.5735],
  mouthZ: 1.5545, lipUp: 1.5625, lipLo: 1.5445, mouthW: 0.0262,
  chin: [0.1530, 0, 1.5170], menton: [0.1330, 0, 1.5020],
  vertex: [0.030, 0, 1.733],
  ear: [0.0300, 0.0700, 1.6200],      // kulak yolu girişi (tragus önü)
  jawPivot: [0.0420, 0.0560, 1.6050],  // çene eklemi (TMJ)
};

/** Göz yarığı (palpebral açıklık) açısal biçimi: α yatay (°, + yana), β dikey (°). */
const AP = { am: -74, al: 72, bm: -3.5, bl: 5.5, aUp: 12.5, pUp: 0.87, aLo: 21.0, pLo: 1.25 };   // üst kapak irisin tepesini ≈1,5 mm örter (Catmull–Clark ince kenarı geri çektiği için tasarım açısı küçük: 17° gözü faltaşı gibi açıyordu)
function apertureD(alpha, beta) {
  const s = (alpha - AP.am) / (AP.al - AP.am);
  const sc = clamp(s, 0, 1);
  const base = AP.bm + (AP.bl - AP.bm) * sc;
  const up = base + AP.aUp * Math.sin(Math.PI * Math.pow(sc, AP.pUp));
  const lo = base - AP.aLo * Math.sin(Math.PI * Math.pow(sc, AP.pLo));
  return { s, up, lo, d: Math.max(beta - up, lo - beta, AP.am - alpha, alpha - AP.al) };
}
export { apertureD };

export function buildHead() {
  const H = HEAD, E = H.eye, R = H.eyeR;
  const parts = [];
  const P = (name, bone, f, bb, k) => parts.push({ name, bone, f, bb, k });

  // ---------------- Kafatası ----------------
  const brain = ellipsoid([0.046, 0, 1.646], [0.090, 0.0745, 0.088]);
  const parietal = ellipsoid([0.018, 0, 1.668], [0.072, 0.0760, 0.062]);         // arka-üst genişlik (yan tümsekler)
  const frontal = ellipsoid([0.092, 0, 1.676], [0.060, 0.064, 0.058]);           // alın
  const occip = ellipsoid([-0.012, 0, 1.628], [0.040, 0.050, 0.040]);            // ense tümseği
  // temporal (şakak) düzlüğü: kafatasının yanları alın-şakak çizgisinin altında düzleşir
  const cranium = (x, y, z) => {
    let d = smin(brain(x, y, z), parietal(x, y, z), 0.03);
    d = smin(d, frontal(x, y, z), 0.03);
    d = smin(d, occip(x, y, z), 0.02);
    // şakak çukuru: elmacık kemerinin üstünde, alının yanında hafif içe
    const ay = Math.abs(y);
    d += 0.0060 * Math.exp(-(((x - 0.090) / 0.026) ** 2) - (((z - 1.655) / 0.022) ** 2)) * sm(0.050, 0.068, ay);
    return d;
  };
  P('kafatası', ['head'], cranium, [[-0.06, -0.085, 1.55], [0.16, 0.085, 1.745]], 0);

  // ---------------- Yüz: derinlik haritası (yuz.mjs) + zarf ----------------
  // Yükseklik alanı katısı (x < Fx) arkaya sonsuz uzar: arkadan (kulak önü) ve alttan (çene kemiği alt kenarı) kesilir.
  const HF = buildFaceHF();
  const faceSolid = (x, y, z) => {
    const ay = Math.abs(y);
    let d = HF.sdf(x, y, z);
    const back = -0.004 - x;                                                    // ramus arka kenarı
    const zlb = 1.5040 + 0.33 * Math.max(0, 0.133 - x) + 0.9 * ay * ay;        // mandibula alt kenarı
    const under = (zlb - z) * 0.95;
    d = smax(d, back, 0.034);
    d = smax(d, under, 0.010);
    d = smax(d, z - 1.725, 0.02);
    return d;
  };
  P('yüz', ['head'], faceSolid, [[0.0, -0.10, 1.47], [0.19, 0.10, 1.74]], 0.014);

  // ---------------- Göz kapakları (kabuk) ----------------
  const RL = 0.0152;   // kapak dış yarıçapı (kenar kalınlığı ≈ 2,5 mm)
  const lids = (x, y, z) => {
    const ay = Math.abs(y);
    const dx = x - E[0], dy = ay - E[1], dz = z - E[2];
    const r = Math.hypot(dx, dy, dz);
    let d = r - RL;
    // kapak bölgesi: gözün önü; arkaya taşmasın
    d = smax(d, -(dx + 0.004), 0.004);
    return d;
  };
  P('kapaklar', ['head'], lids, [[0.105, -0.055, 1.60], [0.15, 0.055, 1.65]], 0.0045);

  // ---------------- Boyun ----------------
  const neckC = roundCone([0.018, 0, 1.430], [0.028, 0, 1.600], 0.0590, 0.0515);
  const scm = roundCone([0.072, 0.0130, 1.4400], [0.012, 0.0580, 1.6000], 0.0110, 0.0095);     // göğüs-köprücük-meme kası
  const larynx = ellipsoidR([0.0720, 0, 1.4870], frame([0.4, 0, 1]), [0.0140, 0.0115, 0.0090]); // gırtlak (Adem elması)
  const trapN = roundCone([-0.026, 0.000, 1.560], [-0.034, 0.0700, 1.452], 0.022, 0.030);   // trapez: üst lifler ince, yan çizgi C6'ya dek dik
  const neck = (x, y, z) => {
    const ay = Math.abs(y);
    let d = neckC(x, y, z);
    d = smin(d, scm(x, ay, z), 0.016);
    d = smin(d, larynx(x, y, z), 0.012);
    d = smin(d, trapN(x, ay, z), 0.035);
    return d;
  };
  P('boyun', ['neck01', 'neck02', 'neck03'], neck, [[-0.07, -0.1, 1.40], [0.10, 0.1, 1.62]], 0.022);

  // ---------------- Kulak ----------------
  const ear = buildEar();
  P('kulak', ['head'], (x, y, z) => ear(x, Math.abs(y), z), [[-0.02, -0.095, 1.575], [0.045, 0.095, 1.67]], 0.004);

  // ---------------- Oyuklar ve kesikler (sonradan) ----------------
  const cup = (x, y, z) => {   // göz küresi yuvası: önde kâse
    const ay = Math.abs(y);
    const d = Math.hypot(x - E[0], ay - E[1], z - E[2]) - (R + 0.0006);
    return smax(d, -(x - E[0] + 0.007), 0.002);
  };
  const aperture = (x, y, z) => {   // göz yarığı: kapak kabuğunu kesen koni
    const ay = Math.abs(y);
    const dx = x - E[0], dy = ay - E[1], dz = z - E[2];
    const r = Math.hypot(dx, dy, dz), rh = Math.hypot(dx, dy);
    const al = Math.atan2(dy, dx) / D2R, be = Math.atan2(dz, rh) / D2R;
    const a = apertureD(al, be);
    let d = a.d * D2R * r;
    d = smax(d, r - (RL + 0.0035), 0.001);
    d = smax(d, -(dx + 0.006), 0.001);
    return d;
  };
  const nostril = ellipsoidR([0.1590, 0.0068, 1.5752], frame([1, -0.30, 0.35]), [0.0058, 0.0030, 0.0024]);
  const nostrils = (x, y, z) => smax(nostril(x, Math.abs(y), z), z - 1.5790, 0.001);
  // ağız yarığı: dudaklar arasında (ağ için 3 mm; dinlenmede kapatılır), içeride ağız boşluğu
  const slit = (x, y, z) => {
    const ay = Math.abs(y);
    const zc = H.mouthZ - 0.0008 * (1 - (ay / 0.026) ** 2);
    let d = Math.abs(z - zc) - 0.0013;
    d = smax(d, ay - 0.0245, 0.003);
    d = smax(d, 0.118 - x, 0.002);
    return d;
  };
  const cavity = ellipsoid([0.1130, 0, 1.5520], [0.0320, 0.0270, 0.0120]);   // x ≥ 0,081 (post bölgesi x > 0,072)
  const mouth = (x, y, z) => smin(slit(x, y, z), cavity(x, y, z), 0.004);
  // ince ayrıntılar (yer değiştirme): üst kapak kıvrımı, burun kanadı oluğu, nazolabiyal geçiş, alt kapak-yanak çizgisi
  const detail = (x, y, z) => {
    const ay = Math.abs(y);
    let dd = 0;
    // üst kapak kıvrımı (tarsal kıvrım): kenarın ≈7 mm üstünde, yay biçiminde
    {
      const dx = x - E[0], dy = ay - E[1], dz = z - E[2];
      const r = Math.hypot(dx, dy, dz);
      if (r < 0.022 && dx > -0.008) {
        const al = Math.atan2(dy, dx) / D2R, be = Math.atan2(dz, Math.hypot(dx, dy)) / D2R;
        const a = apertureD(al, be);
        const crease = a.up + 15 + 6 * Math.sin(Math.PI * clamp(a.s, 0, 1));
        const w = Math.exp(-(((be - crease) / 4.5) ** 2)) * sm(-0.1, 0.15, a.s) * (1 - sm(0.85, 1.05, a.s));
        dd += 0.0016 * w * sm(0.019, 0.015, r);
        // alt kapak – yanak geçişi (göz altı oluğu, hafif)
        const tt = a.lo - 13;
        dd += 0.0006 * Math.exp(-(((be - tt) / 5) ** 2)) * sm(-0.1, 0.3, a.s) * (1 - sm(0.8, 1.0, a.s)) * sm(0.021, 0.016, r);
      }
    }
    // burun kanadı oluğu (alar kıvrım): kanadın arka-üst sınırı
    {
      const u = (x - 0.1420) / 0.0060, v = (ay - 0.0205) / 0.0050, w = (z - 1.5800) / 0.0090;
      const q = Math.hypot(u, v, w);
      dd += 0.0006 * Math.exp(-(((q - 1) / 0.50) ** 2)) * sm(0.006, 0.015, ay) * sm(0.153, 0.140, x);
    }
    // nazolabiyal geçiş (genç yüzde yumuşak): burun kanadından ağız köşesine
    {
      const t = clamp((1.5800 - z) / 0.028, 0, 1);
      const cy = mix(0.0215, 0.0300, t), cx = mix(0.1395, 0.1360, t);
      const dist = Math.hypot((ay - cy) / 0.0060, (x - cx) / 0.012);
      dd += 0.0004 * Math.exp(-dist * dist) * sm(1.586, 1.578, z) * sm(1.548, 1.556, z);
    }
    return dd;
  };

  // konka çanağı ve kulak yolu: kafa yüzeyinin içine doğru (kulak levhası kafayla birleştiği için ayrıca oyulur)
  const conchaE = ellipsoidR([0.0205, 0.0700, 1.6195], frame([1, 0, 0.25]), [0.0090, 0.0075, 0.0110]);
  const canalC = capsule([0.0255, 0.0700, 1.6190], [0.0200, 0.0560, 1.6230], 0.0034);
  const concha = (x, y, z) => { const ay = Math.abs(y); return smin(conchaE(x, ay, z), canalC(x, ay, z), 0.003); };
  return { parts, post: { cup, aperture, nostrils, mouth, detail, concha }, H };
}

// ---------------------------------------------------------------------------------------------
// Kulak kepçesi: yerel çerçevede (u: geriye, v: yukarı, w: dışa) kabartma levhası. Sarmal kenar (heliks),
// karşı sarmal (antiheliks) ve iki kolu, skafa oluğu, kavum/simba konka, tragus, antitragus, lob.
function buildEar() {
  const O = [0.0300, 0.0680, 1.6200];             // kulak yolu girişi
  const tilt = 14 * D2R;                           // üst kısım geriye yatık
  // kepçenin dış konturu (u, v) — saat yönünde: tragus üstünden heliks köküne, üst, arka, lob, antitragus
  const outline = [[-0.0015, 0.0120], [0.0030, 0.0270], [0.0120, 0.0335], [0.0220, 0.0320], [0.0300, 0.0240], [0.0335, 0.0120],
    [0.0320, 0.0000], [0.0270, -0.0120], [0.0200, -0.0230], [0.0130, -0.0305], [0.0055, -0.0320], [0.0000, -0.0275], [0.0010, -0.0190]];
  const N = outline.length;
  // 2B kapalı çokgene işaretli uzaklık
  const poly2 = (u, v, pts) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[j], b = pts[i];
      const ex = b[0] - a[0], ey = b[1] - a[1], wx = u - a[0], wy = v - a[1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
      const dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy);
      const c1 = v >= a[1], c2 = v < b[1], c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
  // yumuşatılmış kontur (Catmull–Rom örnekleme)
  const sm_out = []; {
    for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) {
      const p0 = outline[(i - 1 + N) % N], p1 = outline[i], p2 = outline[(i + 1) % N], p3 = outline[(i + 2) % N], t = k / 6;
      sm_out.push([0, 1].map(c => 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
  }
  const antihelix = tube([[0.0085, -0.0170], [0.0190, -0.0060], [0.0235, 0.0060], [0.0215, 0.0160], [0.0150, 0.0230]].map(p => [p[0], p[1], 0]), [[0, 0.0022], [0.5, 0.0028], [1, 0.0018]]);
  const crusInf = tube([[0.0200, 0.0090], [0.0130, 0.0130], [0.0060, 0.0150]].map(p => [p[0], p[1], 0]), 0.0016);
  return (x, y, z) => {
    // yerel koordinatlar
    const px = x - O[0], py = y - O[1], pz = z - O[2];
    const uL = -px * Math.cos(tilt) + pz * Math.sin(tilt), vL = pz * Math.cos(tilt) + px * Math.sin(tilt);
    const w = py;                                   // dışa (yan)
    if (uL < -0.012 || uL > 0.045 || vL < -0.045 || vL > 0.045 || w < -0.03 || w > 0.03) return 0.02;
    const s2 = poly2(uL, vL, sm_out);                // <0 içeride
    // kepçe yüzeyi: arkaya doğru dışa açılır (≈ 22°), konka çanağı içe
    const open = 0.56 * Math.max(0, uL) + 0.0045;
    const inset = -s2;                               // kenardan içeri uzaklık
    // ön (yan) yüz yüksekliği
    let wf = open;
    // heliks kenarı: kıvrık, kalın (kenardan 0–4 mm)
    wf += 0.0022 * Math.exp(-(((inset - 0.0022) / 0.0018) ** 2));
    // skafa oluğu
    wf -= 0.0018 * Math.exp(-(((inset - 0.0058) / 0.0020) ** 2)) * sm(-0.015, 0.0, vL);
    // antiheliks sırtı ve alt kolu
    const ah = antihelix(uL, vL, 0), ci = crusInf(uL, vL, 0);
    wf += 0.0030 * Math.exp(-(Math.max(0, ah + 0.0022) ** 2) / (0.0016 ** 2)) + 0.0018 * Math.exp(-(Math.max(0, ci + 0.0016) ** 2) / (0.0013 ** 2));
    // konka çanağı: kulak yoluna doğru derin
    const cq = Math.hypot((uL - 0.0095) / 0.0100, (vL + 0.0015) / 0.0125);
    wf -= 0.0110 * Math.exp(-cq * cq * 1.6) ;
    // simba konka (üst küçük çukur)
    wf -= 0.0035 * Math.exp(-(((uL - 0.0130) / 0.0060) ** 2) - (((vL - 0.0120) / 0.0030) ** 2));
    // lob: kalın ve yumuşak
    const lob = sm(-0.018, -0.028, vL);
    // arka yüz: düzgün, kalınlık 3–6 mm (lobda 6)
    const thick = mix(0.0032, 0.0060, lob) + 0.0010 * Math.exp(-(((inset - 0.0022) / 0.0020) ** 2));
    const wb = open - thick + 0.0008;
    // levha mesafesi
    const dPlate = Math.max(w - wf, wb - w);
    let d = Math.max(s2, dPlate * 0.8);
    // tragus: kulak yolunun önünde, geriye bakan küçük kapak
    const tr = Math.hypot((uL - 0.0005) / 0.0045, (vL + 0.0010) / 0.0060, (w - 0.0045) / 0.0035) - 1;
    d = smin(d, tr * 0.0035, 0.0015);
    // antitragus
    const at = Math.hypot((uL - 0.0120) / 0.0045, (vL + 0.0145) / 0.0035, (w - 0.0070) / 0.0030) - 1;
    d = smin(d, at * 0.003, 0.0015);
    return d;
  };
}
