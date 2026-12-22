// tools/insan/ifade.mjs: yüz ifade şekilleri (dinlenme uzayında seyrek yer değiştirme alanları).
// Adlar ve anlamlar mevcut kütüphaneyle (mimik.js, gercek.js) uyumludur: FACS eylem birimlerine karşılık gelen
// 34 birim. Her şekil kas çekme yönü + yumuşak etki alanı (Gauss/smoothstep) olarak yazıldı:
//   - Göz kapağı: kapak dokusu göz merkezi çevresinde döner (kapak göz küresinin üzerinden kayar, içine girmez).
//   - Çene açılması: alt yüz, çene ekleminde (kulak önü) dönüş; ağırlık ağız çizgisinden aşağı 1'e çıkar.
//   - Ağız köşesi kasları (zigomatik, risorius, depresör) modiolus noktasını çeker, dudak ve yanak onu izler.
// Taraf: "left" karakterin solu (+Y). Taraf belirtmeyenler kütüphanede @L/@R olarak ikiye bölünür.
import { HEAD, apertureD } from './bas.mjs';
import { sm, clamp, mix } from './sdf.mjs';

const D2R = Math.PI / 180;
const G = (v, s) => Math.exp(-(v / s) * (v / s));

/**
 * P: dinlenme konumları (Float64Array), mask(v): şekil uygulanabilir mi (yalnız gövde/baş köşeleri),
 * extra: {teethLo:[köşeler], tongue:[köşeler]} (çene ile dönen yardımcılar)
 * Dönüş: { ad: {idx: Uint32Array, d: Float32Array} }
 */
export function buildShapes(P, nBody, extra = {}) {
  const E = HEAD.eye, MZ = HEAD.mouthZ, MW = HEAD.mouthW;
  const shapes = {};
  const add = (name, fn, list = null) => {
    const idx = [], d = [];
    const vs = list || Array.from({ length: nBody }, (_, i) => i);
    for (const v of vs) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (z < 1.40) continue;
      const r = fn(x, y, z, v); if (!r) continue;
      if (Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]) < 2e-6) continue;
      idx.push(v); d.push(r[0], r[1], r[2]);
    }
    shapes[name] = { idx: Uint32Array.from(idx), d: Float32Array.from(d) };
  };
  const both = (fn) => (x, y, z, v) => fn(x, Math.abs(y), z, Math.sign(y) || 1, v);

  // ---------------- Göz kapakları ----------------
  // kapak dokusu: göz merkezine uzaklık r < 2,2 cm, gözün önü. Yükseklik açısı β'yı δ kadar değiştir.
  const lidRot = (x, y, z, sg, delta) => {
    const dx = x - E[0], dy = y * sg - E[1], dz = z - E[2];
    const r = Math.hypot(dx, dy, dz), rh = Math.hypot(dx, dy);
    if (r > 0.026 || dx < -0.008) return null;
    const al = Math.atan2(dy, dx), be = Math.atan2(dz, rh);
    const db = delta(al / D2R, be / D2R) * D2R;
    if (!db) return null;
    // uzak bölgede (r > 1,8 cm) dönüş yerine sönümlenmiş öteleme (alın, yanak bağlantısı)
    const rf = sm(0.026, 0.017, r);
    const b2 = be + db * rf, rh2 = r * Math.cos(b2);
    const nx = E[0] + rh2 * Math.cos(al), ny = (E[1] + rh2 * Math.sin(al)) * sg, nz = E[2] + r * Math.sin(b2);
    return [nx - x, ny - y, nz - z];
  };
  // üst kapak ağırlığı: kenardan kıvrıma (≈ +18°) tam, kaşa doğru söner; iç yüzey (kenarın altı) de tam
  const upW = (al, be) => { const a = apertureD(al, be); return be > a.lo + 2 ? sm(a.up + 40, a.up + 12, be) : 0; };
  const loW = (al, be) => { const a = apertureD(al, be); return be < a.up - 2 ? sm(a.lo - 30, a.lo - 6, be) : 0; };
  const close = (al, f) => { const a = apertureD(al, 0); const meet = mix(a.lo, a.up, 0.22); return { a, meet }; };
  const lidDelta = {};
  for (const [side, sg] of [['left', 1], ['right', -1]]) {
    const pick = fn => (x, y, z) => (y * sg > 0.004 ? fn(x, y, z) : null);
    lidDelta[`eye-${side}-closure`] = [sg, (al, be) => {
      const { a, meet } = close(al); const sAl = sm(AP0, AP0 + 6, al) * sm(AP1, AP1 - 6, al);
      return -(a.up - meet) * upW(al, be) * sAl + (meet - a.lo) * loW(al, be) * sAl;
    }];
    lidDelta[`eye-${side}-opened-up`] = [sg, (al, be) => {
      const sAl = sm(AP0, AP0 + 10, al) * sm(AP1, AP1 - 10, al);
      return 9 * upW(al, be) * sAl - 3 * loW(al, be) * sAl;
    }];
    lidDelta[`eye-${side}-slit`] = [sg, (al, be) => {
      const { a } = close(al); const sAl = sm(AP0, AP0 + 8, al) * sm(AP1, AP1 - 8, al);
      return -0.38 * (a.up - a.lo) * upW(al, be) * sAl + 0.16 * (a.up - a.lo) * loW(al, be) * sAl;
    }];
  }
  for (const [name, [sg, fn]] of Object.entries(lidDelta)) {
    add(name, (x, y, z) => (y * sg > 0.004 ? lidRot(x, y, z, sg, fn) : null));
    // kirpikler: her sütun kökündeki açıyla katı döner (uçlar kapakla birlikte gelir)
    if (extra.lashes) {
      const S = shapes[name], idx = [...S.idx], d = [...S.d];
      for (const L of extra.lashes) {
        if (L.sg !== sg) continue;
        for (const col of L.cols) {
          const r0 = col[0], x0 = P[r0 * 3], y0 = P[r0 * 3 + 1] * sg, z0 = P[r0 * 3 + 2];
          const dx = x0 - E[0], dy = y0 - E[1], dz = z0 - E[2];
          const al = Math.atan2(dy, dx), be = Math.atan2(dz, Math.hypot(dx, dy));
          const db = fn(al / D2R, be / D2R) * D2R; if (!db) continue;
          const c = Math.cos(db), sn = Math.sin(db);
          for (const v of col) {
            // dönüş ekseni: göz merkezinden geçen, α yönüne dik yatay eksen
            const px = P[v * 3] - E[0], py = P[v * 3 + 1] * sg - E[1], pz = P[v * 3 + 2] - E[2];
            const h = px * Math.cos(al) + py * Math.sin(al), q = -px * Math.sin(al) + py * Math.cos(al);
            const h2 = h * c - pz * sn, z2 = h * sn + pz * c;
            const nx = E[0] + h2 * Math.cos(al) - q * Math.sin(al), ny = (E[1] + h2 * Math.sin(al) + q * Math.cos(al)) * sg;
            idx.push(v); d.push(nx - P[v * 3], ny - P[v * 3 + 1], E[2] + z2 - P[v * 3 + 2]);
          }
        }
      }
      shapes[name] = { idx: Uint32Array.from(idx), d: Float32Array.from(d) };
    }
  }

  // ---------------- Kaşlar (frontalis, korrugatör, procerus) ----------------
  // kaş bölgesi: göz merkezinin 0,5–4 cm üstü; alın yukarı doğru, kapak kıvrımına doğru söner
  const browField = (x, y, z, sg, yc, sy, up, med, fwd) => {
    const ay = y * sg;
    if (x < E[0] - 0.045 || z < E[2] - 0.004) return null;
    const dz = z - (E[2] + 0.012);
    const wz = dz > 0 ? G(dz, 0.030) : G(dz, 0.008);
    const wy = G(ay - yc, sy) * sm(-0.004, 0.004, ay + 0.002);
    const wx = sm(E[0] - 0.045, E[0] - 0.020, x);
    const w = wz * wy * wx;
    // kapak kıvrımının üstündeki deri de biraz izler (kapak kenarına ulaşmaz)
    return [fwd * w, -sg * med * w, up * w];
  };
  for (const [side, sg] of [['left', 1], ['right', -1]]) {
    const pick = fn => (x, y, z) => (y * sg > -0.004 ? fn(x, y, z) : null);
    add(`eyebrows-${side}-up`, pick((x, y, z) => browField(x, y, z, sg, 0.031, 0.030, 0.0075, 0, 0.0004)));
    add(`eyebrows-${side}-inner-up`, pick((x, y, z) => browField(x, y, z, sg, 0.012, 0.016, 0.0070, -0.0008, 0.0005)));
    add(`eyebrows-${side}-extern-up`, pick((x, y, z) => browField(x, y, z, sg, 0.052, 0.016, 0.0055, 0, 0)));
    add(`eyebrows-${side}-down`, pick((x, y, z) => {
      const a = browField(x, y, z, sg, 0.022, 0.024, -0.0042, 0.0030, 0.0010);
      if (!a) return null;
      // glabella: kaşlar arasında dikey kırışık kitlesi öne-aşağı
      const g = G(y, 0.008) * G(z - (E[2] + 0.010), 0.010) * sm(E[0] - 0.01, E[0] + 0.01, x) * 0.5;
      return [a[0] + 0.0012 * g, a[1], a[2] - 0.0015 * g];
    }));
  }

  // ---------------- Ağız ----------------
  const JP = HEAD.jawPivot;
  const lipLine = ay => MZ - 0.0008 * (1 - Math.min(1, (ay / 0.026) ** 2));
  // çene bölgesi ağırlığı: ağız çizgisinin altı (köşelerde yumuşak), kulak önüne doğru söner, boyunda azalır
  const jawW = (x, y, z) => {
    const ay = Math.abs(y);
    const below = sm(lipLine(ay) + 0.0015, lipLine(ay) - 0.0035, z);
    const corner = sm(MW + 0.012, MW - 0.004, ay);                  // köşelerin dışında yanak: kısmi
    const w0 = below * (0.35 + 0.65 * corner);
    const front = sm(0.035, 0.085, x);
    const neck = sm(1.43, 1.50, z);
    // yanak: dudak çizgisinin üstünde ama köşenin yanında hafif (çiğneme kası gerilir)
    const cheek = 0.25 * sm(MW + 0.03, MW, ay) * G(z - MZ, 0.012) * (1 - below);
    return clamp((w0 + cheek) * front * (0.5 + 0.5 * neck), 0, 1);
  };
  const OPEN = 18 * D2R;                       // MakeHuman birimiyle aynı genlik (çene ucu ≈ 4 cm)
  const rotJaw = (x, z, a) => { const px = x - JP[0], pz = z - JP[2], c = Math.cos(a), s = Math.sin(a); return [JP[0] + c * px + s * pz - x, JP[2] - s * px + c * pz - z]; };
  const mouthOpen = (x, y, z) => {
    const w = jawW(x, y, z); if (w < 1e-3) return null;
    const [dx, dz] = rotJaw(x, z, -OPEN * w);
    // ağız açılınca dudak köşeleri hafif içe toplanır
    const ay = Math.abs(y), cw = G(ay - MW, 0.008) * G(z - MZ, 0.008);
    return [dx, -Math.sign(y) * 0.002 * cw, dz];
  };
  add('mouth-open', mouthOpen);
  // dişler ve dil: tam dönüş
  if (extra.jawVerts) {
    const s = shapes['mouth-open'], idx = [...s.idx], d = [...s.d];
    for (const v of extra.jawVerts) { const [dx, dz] = rotJaw(P[v * 3], P[v * 3 + 2], -OPEN * (extra.jawScale?.(v) ?? 1)); idx.push(v); d.push(dx, 0, dz); }
    shapes['mouth-open'] = { idx: Uint32Array.from(idx), d: Float32Array.from(d) };
  }
  // dudak bölgesi ağırlıkları
  const upLip = (x, y, z) => { const ay = Math.abs(y); return sm(lipLine(ay) - 0.0015, lipLine(ay) + 0.0010, z) * G(z - (MZ + 0.006), 0.009) * sm(MW + 0.008, MW - 0.004, ay) * sm(0.120, 0.140, x); };
  const loLip = (x, y, z) => { const ay = Math.abs(y); return sm(lipLine(ay) + 0.0015, lipLine(ay) - 0.0010, z) * G(z - (MZ - 0.007), 0.010) * sm(MW + 0.008, MW - 0.004, ay) * sm(0.120, 0.140, x); };
  const verm = (x, y, z) => G(z - MZ, 0.0075) * sm(MW + 0.004, MW - 0.004, Math.abs(y)) * sm(0.135, 0.150, x);   // kırmızı dudak
  // modiolus (ağız köşesi) çekişi: köşe noktası etrafında Gauss, çevre dokuda daha geniş ve zayıf
  const pull = (x, y, z, dir, amp, rad = 0.016) => {
    const ay = Math.abs(y), sg = Math.sign(y) || 1;
    const c = [0.136, MW, MZ];
    const dist = Math.hypot((x - c[0]) * 0.8, ay - c[1], z - c[2]);
    const w = G(dist, rad) * sm(0.07, 0.11, x);
    // karşı tarafa geçmesin: orta çizgide sönümle
    const mid = sm(0.0, 0.012, ay);
    return [dir[0] * amp * w * mid, sg * dir[1] * amp * w * mid, dir[2] * amp * w * mid];
  };
  const sum = (...a) => { const o = [0, 0, 0]; for (const r of a) if (r) { o[0] += r[0]; o[1] += r[1]; o[2] += r[2]; } return o; };
  add('mouth-corner-puller', (x, y, z) => {
    const ay = Math.abs(y);
    // zigomatik büyük kas: köşe yukarı-yana-arkaya; yanak elması yukarı-öne kabarır; nazolabiyal kıvrım derinleşir
    // Köşe, yarıçapı her yönde 18 mm olan bir Gauss ile çekilince hareketsiz yanağa doğru itiliyor ve hemen yanında
    // keskin bir kıvrım çıkıyordu. Zigomatik kas yanak kütlesini de taşır: etki alanı yana (kasın çekiş yönü) ve
    // yukarı doğru geniş, dudağa doğru dar.
    const sg = Math.sign(y) || 1, dy = ay - MW, dz = z - MZ;
    const ry = dy > 0 ? 0.030 : 0.017, rz = dz > 0 ? 0.026 : 0.016;
    const wq = Math.exp(-(((x - 0.136) * 0.8 / 0.020) ** 2) - (dy / ry) ** 2 - (dz / rz) ** 2) * sm(0.07, 0.11, x) * sm(0.0, 0.012, ay);
    const dir = [-0.25, 0.55, 0.80], amp = 0.0115;
    const a = [dir[0] * amp * wq, sg * dir[1] * amp * wq, dir[2] * amp * wq];
    const ch = G(ay - 0.043, 0.021) * G(z - 1.588, 0.020) * sm(0.08, 0.11, x);
    const lipUp = upLip(x, y, z) * sm(0.004, 0.022, ay);
    return sum(a, [0.0015 * ch, Math.sign(y) * 0.0006 * ch, 0.0028 * ch], [0, 0, 0.0012 * lipUp]);
  });
  add('mouth-depression', (x, y, z) => pull(x, y, z, [-0.1, 0.25, -0.95], 0.0045, 0.015));
  add('mouth-depression-retraction', (x, y, z) => {
    const w = loLip(x, y, z) * G(y, 0.026);
    const chin = G(z - 1.528, 0.012) * G(y, 0.025) * sm(0.11, 0.14, x);
    return [0.0015 * w, 0, -0.0095 * w - 0.0015 * chin];
  });
  add('mouth-elevation', (x, y, z) => {
    // üst dudak kaldırıcı (levator labii superioris): üst dudak, köpek dişi hizasında en çok
    const ay = Math.abs(y), u = upLip(x, y, z) * (0.55 + 0.45 * G(ay - 0.017, 0.010));
    const naso = G(ay - 0.026, 0.010) * G(z - 1.574, 0.010) * sm(0.11, 0.14, x);
    return [-0.0005 * u + 0.0008 * naso, 0, 0.0065 * u + 0.0012 * naso];
  });
  add('mouth-compression', (x, y, z) => {
    const ay = Math.abs(y), u = upLip(x, y, z), l = loLip(x, y, z), vm = verm(x, y, z);
    // dudaklar birbirine bastırılır ve içe kıvrılır; köşeler hafif içe-arkaya
    const cor = pull(x, y, z, [-0.6, -0.5, 0.25], 0.0035, 0.012);
    return [-0.0012 * vm + cor[0], cor[1], -0.0010 * u + 0.0012 * l + cor[2]];
  });
  add('mouth-eversion', (x, y, z) => {
    const ay = Math.abs(y), vm = verm(x, y, z), side = z > lipLine(ay) ? 1 : -1;
    return [0.0016 * vm, 0, side * 0.0010 * vm];
  });
  add('mouth-parling', (x, y, z) => [0, 0, 0.0030 * upLip(x, y, z) * G(y, 0.022) - 0.0012 * loLip(x, y, z) * G(y, 0.022)]);
  add('mouth-part-later', (x, y, z) => {
    // alt dudak ortadan aşağı-geri (alt dişler görünür)
    const l = loLip(x, y, z) * G(y, 0.020), chin = G(z - 1.53, 0.012) * G(y, 0.02) * sm(0.11, 0.14, x);
    return [-0.0035 * l, 0, -0.0110 * l - 0.0015 * chin];
  });
  add('mouth-protusion', (x, y, z) => {
    const ay = Math.abs(y), w = G(z - MZ, 0.012) * sm(MW + 0.014, MW - 0.004, ay) * sm(0.10, 0.135, x);
    return [0.0050 * w, -Math.sign(y) * 0.0012 * w * sm(0.0, 0.02, ay), 0];
  });
  add('mouth-pursing', (x, y, z) => {
    const ay = Math.abs(y), w = G(z - MZ, 0.012) * sm(MW + 0.016, MW - 0.004, ay) * sm(0.10, 0.135, x);
    const vm = verm(x, y, z);
    return [0.0055 * w + 0.0015 * vm, -Math.sign(y) * 0.0065 * w * sm(0.0, 0.024, ay), 0];
  });
  add('mouth-retraction', (x, y, z) => sum(pull(x, y, z, [-0.55, 0.83, 0.05], 0.0060, 0.017), [-0.0006 * verm(x, y, z), 0, 0]));
  add('mouth-upward-retraction', (x, y, z) => {
    const ay = Math.abs(y);
    const a = pull(x, y, z, [-0.45, 0.45, 0.75], 0.0040, 0.016);
    const u = upLip(x, y, z) * (0.5 + 0.5 * sm(0.0, 0.016, ay));
    const naso = G(ay - 0.030, 0.010) * G(z - 1.572, 0.012) * sm(0.11, 0.14, x);
    return sum(a, [0.0004 * u, 0, 0.0030 * u], [0.0010 * naso, 0, 0.0012 * naso]);
  });
  add('neck-platysma', (x, y, z) => {
    const ay = Math.abs(y);
    const corner = pull(x, y, z, [-0.2, 0.40, -0.90], 0.0045, 0.022);
    // boyun önünde iki dikey kas bandı
    const band = G(ay - 0.032, 0.006) * sm(1.43, 1.46, z) * sm(1.52, 1.49, z) * sm(0.03, 0.06, x);
    return sum(corner, [0.0022 * band, 0, 0]);
  });

  // ---------------- Burun ----------------
  const NT = HEAD.noseTip;
  const alaW = (x, ay, z) => G(ay - 0.018, 0.006) * G(z - 1.578, 0.007) * G(x - 0.150, 0.012);
  add('nose-compression', (x, y, z) => {
    const ay = Math.abs(y);
    const dors = G(ay, 0.010) * G(z - 1.612, 0.014) * sm(0.135, 0.150, x);
    return [-0.0012 * dors, -Math.sign(y) * 0.0008 * alaW(x, ay, z), -0.0010 * dors];
  });
  add('nose-depression', (x, y, z) => {
    const w = G(Math.hypot(x - NT[0], y, z - NT[2]), 0.010) * sm(0.15, 0.165, x);
    const ay = Math.abs(y);
    return [-0.0004 * w, 0, -0.0022 * w - 0.0006 * G(ay, 0.010) * G(z - 1.570, 0.005)];
  });
  for (const [side, sg] of [['left', 1], ['right', -1]]) {
    const pick = fn => (x, y, z) => (y * sg > -0.002 ? fn(x, y, z) * sm(-0.002, 0.004, y * sg) : null);
    add(`nose-${side}-dilatation`, (x, y, z) => {
      if (y * sg < -0.002) return null;
      const ay = y * sg, w = alaW(x, ay, z) * sm(-0.002, 0.004, ay);
      return [0, sg * 0.0016 * w, 0.0003 * w];
    });
    add(`nose-${side}-elevation`, (x, y, z) => {
      if (y * sg < -0.002) return null;
      const ay = y * sg, w = alaW(x, ay, z) * sm(-0.002, 0.004, ay);
      const lip = upLip(x, y, z) * G(ay - 0.016, 0.010) * sm(-0.002, 0.004, ay);
      const naso = G(ay - 0.026, 0.008) * G(z - 1.578, 0.012) * sm(0.12, 0.145, x);
      return [0.0005 * w + 0.0008 * naso, sg * 0.0004 * w, 0.0028 * w + 0.0016 * lip + 0.0014 * naso];
    });
  }
  return shapes;
}
const AP0 = -74, AP1 = 72;
