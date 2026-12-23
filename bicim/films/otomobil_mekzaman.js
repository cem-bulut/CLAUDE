// Mekanizma bölümlerinin zaman çizelgesi: krank açıları, hızlar, olay anları. Hem görüntü (otomobil_mekanizma.js)
// hem ses (otomobil_ses.mjs) bunu kullanır, böylece her piston vuruşu ve ateşleme sesle aynı anda olur.
// t: bölümün yerel zamanı (sn), 0 = anlatımın başı. cs(sözcük, n): o sözcüğün anlatımdaki başlangıcı (sn).
import { ZAMAN } from './otomobil_zaman.js';

export const D2R = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mj = t => { t = clamp(t); return t * t * t * (10 - 15 * t + 6 * t * t); };
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const sm = (t, a, b) => mj(ramp(t, a, b));
/** Hız eğrisinin (birim/sn) integrali: anahtarlar [[t, ω], …] arası doğrusal → açı. Kapalı biçim, durumsuz. */
export const integ = (keys) => t => {
  let a = keys[0][1] * Math.min(0, t - keys[0][0]);
  for (let k = 0; k < keys.length; k++) {
    const [t0, w0] = keys[k], [t1, w1] = keys[k + 1] || [Infinity, w0];
    if (t <= t0) break;
    const te = Math.min(t, t1);
    const we = t1 === Infinity ? w0 : w0 + (w1 - w0) * (te - t0) / (t1 - t0);
    a += (w0 + we) / 2 * (te - t0);
    if (t < t1) break;
  }
  return a;
};
/** Sözcük ipucu: i. bölüm anlatımında sözcüğün n. geçişinin başlangıcı */
export const cueOf = i => (w, n = 0) => {
  const m = ZAMAN['mek' + i].words.filter(x => x[0].toLocaleLowerCase('tr').startsWith(w.toLocaleLowerCase('tr')));
  if (!m[n]) throw new Error(`mek${i}: "${w}"`);
  return m[n][1];
};
const TAU = 2 * Math.PI;

/** i. bölümün çizelgesi. theta(t): krank açısı (derece, ateşleme = theta ≡ fire (mod 720)) */
export function sched(i) {
  const cs = cueOf(i);
  switch (i) {
    case 0: {                                             // Cugnot: vuruş sayısı, sonda yavaşlayıp durur
      const T = 1.15, tStart = cs('buhar') + 0.2, tStop = cs('basınç') + 0.6;
      const strokes = t => {
        if (t < tStart) return 0;
        const n = (Math.min(t, tStop) - tStart) / T;
        if (t <= tStop) return n;
        const k = Math.min(1, (t - tStop) / 1.6);
        return n + 0.5 * (1 - (1 - k) ** 2);
      };
      const pres = t => t < tStop - 0.5 ? 1 : 1 - 0.75 * sm(t, tStop - 0.5, tStop + 1.2);
      return { T, tStart, tStop, strokes, pres };
    }
    case 1: {                                             // Benz: anlatımla eşlenmiş yavaş tek çevrim, sonra çalışma
      const tI = cs('piston'), tIe = cs('yukarı') - 0.05, tCe = cs('bir') - 0.1, tSp = cs('ateşler') + 0.15, tPe = cs('son') - 0.1, tE0 = cs('egzoz') - 0.4, tEe = cs('yatay') - 0.2;
      const keys = [[0, 360], [tI, 360], [tIe, 540], [tCe, 715], [tSp, 720], [tPe, 900], [tE0, 900], [tEe, 1080]];
      const run = integ([[tEe, 0], [tEe + 1.2, TAU * 1.6], [99, TAU * 1.6]]);
      const theta = t => {
        if (t >= tEe) return 1080 + run(t) / D2R;
        for (let k = 0; k < keys.length - 1; k++) if (t < keys[k + 1][0]) return lerp(keys[k][1], keys[k + 1][1], mj((t - keys[k][0]) / (keys[k + 1][0] - keys[k][0])));
        return keys[keys.length - 1][1];
      };
      return { theta, tI, tIe, tCe, tSp, tPe, tE0, tEe, fire: [720] };
    }
    case 2: {                                             // Model T: rölanti → hızlanma, planet bandı
      const k0 = cs('krank'), tB = cs('frenlenince');
      const w = t => (t < 0.4 ? 0 : t < k0 - 0.2 ? 0.55 : t < k0 + 0.6 ? lerp(0.55, 1.6, (t - k0 + 0.2) / 0.8) : 1.6) * TAU;
      const ws = integ([[0, 0], [0.4, TAU * 0.55], [k0 - 0.2, TAU * 0.55], [k0 + 0.6, TAU * 1.6], [99, TAU * 1.6]]);
      return { ws, w, theta: t => ws(t) / D2R, tB, fire: [0, 180, 540, 360] };
    }
    case 3: {                                             // Akım çizgisi: hava akışı, sonra hidrolik fren
      const tA = cs('fren') - 0.4, tStop = cs('basınca') + 0.2, tPedal = cs('pedalına');
      const v = t => t < tStop ? 12 : Math.max(0, 12 * (1 - (t - tStop) / 2.5));
      return { tA, tStop, tPedal, tLine: cs('hidrolik'), tDrum: cs('dört'), v, vel: integ([[0, 12], [tStop, 12], [tStop + 2.5, 0], [99, 0]]) };
    }
    case 4: {                                             // V8: ağır çekim ateşleme sayımı
      const tS = cs('her') - 0.2, tF = cs('güç') + 0.4;
      const om = integ([[0, TAU * 1.4], [tS - 0.3, TAU * 1.4], [tS + 0.3, TAU * 0.32], [tF, TAU * 0.32], [tF + 0.8, TAU * 2.2], [99, TAU * 2.2]]);
      const order = [1, 8, 4, 3, 6, 5, 7, 2];
      return { om, theta: t => om(t) / D2R, tS, tF, order, fire: order.map((_, k) => k * 90), bank: order.map(n => n % 2), tEx: cs('homurtu'), tCarb: cs('karbüratör') };
    }
    case 5: {                                             // Önden çekiş: sabit devir, virajda diferansiyel
      const om = integ([[0, TAU * 1.2], [99, TAU * 1.2]]);
      return { om, theta: t => om(t) / D2R, fire: [0, 180, 540, 360], tTurn: cs('virajda'), tFlat: cs('kardan') };
    }
    case 6: {                                             // ABS: kilitlenme, 2,5 Hz basınç çevrimi (ağır çekim); enjeksiyon
      const tB = cs('kilitlenmek') - 0.3, tA0 = cs('valf') - 0.2, tA1 = cs('böylece') + 1.0, tFuel = cs('yakıt');
      const vCar = t => t < tB ? 10 : Math.max(2.5, 10 - (t - tB) * 0.9);
      const abs = t => {
        let slip = 0, press = 0, phase = -1;
        if (t >= tB && t < tA0) { const k = ramp(t, tB, tA0); slip = 0.85 * k; press = k; }
        else if (t >= tA0 && t < tA1) { const ph = ((t - tA0) * 2.5) % 1; phase = ph; press = ph < 0.5 ? 1 : 0.15; slip = ph < 0.5 ? 0.55 * (ph / 0.5) + 0.1 : 0.65 * (1 - (ph - 0.5) / 0.5) + 0.1; }
        else if (t >= tA1) { press = 0.35; slip = 0.08; }
        return { slip, press, phase };
      };
      const om = integ([[0, TAU * 0.6], [99, TAU * 0.6]]);
      return { tB, tA0, tA1, tFuel, vCar, abs, om, theta: t => om(t) / D2R, fire: [0, 180, 540, 360], tSteer: cs('direksiyon'), tSense: cs('frenlemede') };
    }
    case 7: {                                             // Hibrit: elektrikle kalkış, motor devreye, rejeneratif fren
      const t1 = cs('kalkışta') - 0.3, t2 = cs('devreye') - 0.4, t3 = cs('frenlemede') - 0.1;
      const vCar = t => t < t1 ? 0 : t < t3 ? Math.min(14, (t - t1) * 2.6) : Math.max(0, Math.min(14, (t3 - t1) * 2.6) - (t - t3) * 2.4);
      const eOn = t => sm(t, t2, t2 + 0.6) * (1 - sm(t, t3, t3 + 0.5));
      // motor (taşıyıcı) açısı: ω = eOn · 2,2 dev/sn; tümlev sayısal (önceden tablo)
      const dt = 1 / 240, tab = [0]; for (let t = 0; t < 40; t += dt) tab.push(tab[tab.length - 1] + eOn(t + dt / 2) * TAU * 2.2 * dt);
      const carrier = t => { if (t <= 0) return 0; const x = t / dt, k = Math.min(tab.length - 2, Math.floor(x)); return lerp(tab[k], tab[k + 1], x - k); };
      return { t1, t2, t3, vCar, eOn, carrier, theta: t => carrier(t) / D2R, fire: [0, 180, 540, 360] };
    }
    case 8: {                                             // Elektrikli: alan dönmeye başlar, sonra hızlanır
      const tS = cs('statordaki'), tG = cs('tek');
      const om = integ([[0, 0], [tS, 0], [tS + 0.6, TAU * 0.4], [tG - 0.3, TAU * 0.4], [tG + 1.2, TAU * 3], [99, TAU * 3]]);
      const w = t => (t < tS ? 0 : t < tS + 0.6 ? lerp(0, 0.4, (t - tS) / 0.6) : t < tG - 0.3 ? 0.4 : t < tG + 1.2 ? lerp(0.4, 3, (t - tG + 0.3) / 1.5) : 3);
      return { om, w, tS, tG, tInv: cs('evirici'), tAC: cs('alternatif') };
    }
    case 9: {                                             // Otonom: algılayıcılar sırayla
      return { tL: cs('tavandaki') - 0.3, tRadar: cs('radar'), tCam: cs('kameralar'), tAI: cs('yapay'), tPath: cs('sonraki'), lidarHz: 0.9, pulseHz: 0.8 };
    }
  }
}
