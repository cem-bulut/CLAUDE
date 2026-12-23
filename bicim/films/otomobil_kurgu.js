// Otomobil belgeseli kurgusu: yol filmi (otomobil.js) ile mekanizma filmi (otomobil_mekanizma.js) sırayla birleşir.
//   giriş + 1. yol bölümü → 1. mekanizma → 2. yol bölümü → 2. mekanizma … → 10. mekanizma → kapanış
// Mekanizma bölümünün süresi anlatım kaydının süresinden gelir. Ses betiği (otomobil_ses.mjs) ve birleştirme
// (tools/ses/kurgu.mjs) aynı çizelgeyi kullanır.
import { FPS, INTRO, CH, OUTRO, CHAPTERS } from './otomobil.js';
import { ZAMAN } from './otomobil_zaman.js';

export { FPS, ZAMAN };
const F = t => Math.round(t * FPS) + 1;
export const N = CHAPTERS.length;
export const MEK_PRE = 1.0, MEK_POST = 1.6;            // anlatım öncesi/sonrası boşluk (sn)
/** i. mekanizma bölümünün kare sayısı */
export const mekLen = i => Math.round((MEK_PRE + ZAMAN['mek' + i].dur + MEK_POST) * FPS);
/** Mekanizma filminde i. bölümün ilk karesi */
export const mekStart = i => { let f = 1; for (let k = 0; k < i; k++) f += mekLen(k); return f; };
export const MEK_END = mekStart(N) - 1;
/** Yol filminde bölüm başlangıç karesi ve son kare */
export const roadC0 = i => F(INTRO + i * CH);
export const ROAD_END = F(INTRO + N * CH + OUTRO);

/** Kurgu listesi: {src: 'yol'|'mek', a, b (kaynak kareleri, dahil), at (kurgudaki ilk kare, 0 tabanlı), i} */
export const EDIT = (() => {
  const L = []; let at = 0;
  const push = (src, a, b, i) => { L.push({ src, a, b, at, i }); at += b - a + 1; };
  for (let i = 0; i < N; i++) {
    push('yol', i === 0 ? 1 : roadC0(i), roadC0(i + 1) - 1, i);
    push('mek', mekStart(i), mekStart(i) + mekLen(i) - 1, i);
  }
  push('yol', roadC0(N), ROAD_END, N);
  return L;
})();
export const TOTAL = EDIT.reduce((s, e) => s + e.b - e.a + 1, 0);
/** Kaynak karesini kurgu zamanına (sn) çevir */
export const editTime = (src, f) => { for (const e of EDIT) if (e.src === src && f >= e.a && f <= e.b) return (e.at + f - e.a) / FPS; return null; };

/** Anlatım yerleşimi: {id, t (kurgu zamanı sn)} */
export const NARRATION = (() => {
  const L = [{ id: 'giris', t: 0.4 }];
  for (let i = 0; i < N; i++) {
    L.push({ id: 'yol' + i, t: editTime('yol', roadC0(i)) + 1.3 });
    L.push({ id: 'mek' + i, t: editTime('mek', mekStart(i)) + MEK_PRE });
  }
  L.push({ id: 'cikis', t: editTime('yol', roadC0(N)) + 1.2 });
  return L;
})();
/** Mekanizma bölümünde bir sözcüğün başlangıç karesi (mekanizma filmi karesi). n: aynı sözcüğün kaçıncısı */
export const cue = (i, word, n = 0, off = 0) => {
  const w = ZAMAN['mek' + i].words.filter(x => x[0].toLocaleLowerCase('tr').startsWith(word.toLocaleLowerCase('tr')));
  if (!w[n]) throw new Error(`cue: mek${i} "${word}" yok`);
  return mekStart(i) + Math.round((MEK_PRE + w[n][1] + off) * FPS);
};
