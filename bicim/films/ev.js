// "Zeytinli Ev": çağdaş Ege evi. Taş kaplı zemin kat, beyaz sıvalı üst kat kütlesi, doğuda 2,5 m konsol, güneyde
// 1,2 m saçak ve gömme balkon (loggia), batıda tik pergola, sonsuzluk kenarlı havuz, zeytin, selvi, lavanta.
// Işın izlemeli mimari görselleştirme (ISIN.md › Mimari görselleştirme gerçekçiliği). Akşam sürümü: films/ev_aksam.js.
//
// Ölçüler (m): zemin kat x −7…7, y 0…8, tavan 3,0; döşeme 3,0–3,35; üst kat x −5…9,5, y −1,2…8, tavan 6,25,
// çatı döşemesi 6,55, parapet 6,8. Havuz 12 × 3,3 m (x −11…1, y −6,9…−3,6), su yüzü −0,05.
import { kit } from './lib/ev.js';

export const SUN = { set: null };
export const PLAN = { H1: 3.0, F1: 3.35, H2: 6.25, RT: 6.55, PT: 6.8 };

export function ev(api, { aksam = false } = {}) {
  api.clear();
  const K = kit(api), { M, def, bx, rbx, frame, wall, glazing } = K;
  const { H1, F1, H2, RT, PT } = PLAN;
  const L = aksam ? 1 : 0;           // iç ışıklar
  def('sea', { color: '#294b68', rough: 0.05, specular: 1 });
  def('island', { color: aksam ? '#3b4560' : '#a3b0c6', rough: 1 });
  def('ledW', { color: '#fff4e0', emissive: '#ffd6a0', emissiveStrength: aksam ? 6 : 0, rough: 0.4 });
  def('poolLed', { color: '#dff6ff', emissive: '#7fe4ff', emissiveStrength: aksam ? 5 : 0, rough: 0.3 });
  def('oakZ', { color: '#a77e55', rough: 0.45, clearcoat: 0.2, surf: { type: 'wood', axis: 'z', scale: 1.4, offset: [0.25, 0.31, 0] } });
  def('lawn', { color: '#55703a', rough: 1, sheen: 0.4, sheenColor: '#b8d080' });
  def('earth', { color: '#6b5a44', rough: 1 });
  def('mulch', { color: '#5a4835', rough: 1, surf: { type: 'concrete', scale: 6 } });

  // ======================= ZEMİN KAT =======================
  // Duvarlar: dışta 24 cm taş, içte 6 cm sıva (aynı boşluklarla)
  const twoLayer = (dir, a0, a1, outA, outB, inA, inB, holes) => {
    // doğu/batı taş duvarı köşede güney/kuzey taşına değmeli (0,24…7,76), sıva içte 0,3…7,7
    if (dir === 'y') wall(dir, 0.24, 7.76, outA, outB, -0.35, H1, holes, 'stone');
    else wall(dir, a0, a1, outA, outB, -0.35, H1, holes, 'stone');
    wall(dir, dir === 'x' ? a0 + 0.24 : a0, dir === 'x' ? a1 - 0.24 : a1, inA, inB, 0, H1, holes.map(h => ({ ...h, z0: Math.max(0, h.z0) })), 'plasterIn');
  };
  const hS = [{ a0: -6.5, a1: 2.9, z0: 0, z1: 2.75 }, { a0: 3.6, a1: 6.4, z0: 1.0, z1: 2.4 }];
  const hN = [{ a0: -2.9, a1: -1.6, z0: 0.9, z1: 2.4 }, { a0: 3.6, a1: 5.6, z0: 1.1, z1: 2.2 }];
  const hW = [{ a0: 1.0, a1: 5.0, z0: 0, z1: 2.75 }];
  const hE = [{ a0: 3.0, a1: 4.3, z0: 0, z1: 2.6 }, { a0: 5.4, a1: 6.9, z0: 1.1, z1: 2.3 }];
  twoLayer('x', -7, 7, 0, 0.24, 0.24, 0.3, hS);
  twoLayer('x', -7, 7, 7.76, 8, 7.7, 7.76, hN);
  twoLayer('y', 0.3, 7.7, -7, -6.76, -6.76, -6.7, hW);
  twoLayer('y', 0.3, 7.7, 6.76, 7, 6.7, 6.76, hE);
  // doğramalar
  glazing('x', 0.09, -6.5, 2.9, 0, 2.75, { panels: 4, slide: true, door: true, out: -1, face: 0, inFace: 0.3 });
  glazing('x', 0.09, 3.6, 6.4, 1.0, 2.4, { panels: 2, out: -1, face: 0, inFace: 0.3 });
  glazing('x', 7.91, -2.9, -1.6, 0.9, 2.4, { panels: 1, out: 1, face: 8, inFace: 7.7 });
  glazing('x', 7.91, 3.6, 5.6, 1.1, 2.2, { panels: 2, out: 1, face: 8, inFace: 7.7 });
  glazing('y', -6.91, 1.0, 5.0, 0, 2.75, { panels: 2, slide: true, door: true, out: -1, face: -7, inFace: -6.7 });
  glazing('y', 6.91, 5.4, 6.9, 1.1, 2.3, { panels: 1, out: 1, face: 7, inFace: 6.7 });
  // giriş kapısı (doğu): meşe pivot kanat, çelik kasa, uzun pirinç çekme kolu
  bx(6.78, 6.96, 3.0, 3.05, 0, 2.6, 'frame'); bx(6.78, 6.96, 4.25, 4.3, 0, 2.6, 'frame'); bx(6.78, 6.96, 3.0, 4.3, 2.55, 2.6, 'frame');
  bx(6.82, 6.89, 3.06, 4.24, 0.01, 2.545, 'oakZ', { round: 0.004 });
  def('doorGroove', M.black);  // ayrı ad: yürüme kipinde kapı kanadıyla birlikte geçilebilir
  for (let k = 1; k < 6; k++) bx(6.888, 6.893, 3.06 + k * 0.197 - 0.003, 3.06 + k * 0.197 + 0.003, 0.01, 2.545, 'doorGroove', { round: 0 });  // oluklar
  bx(6.935, 6.955, 4.07, 4.09, 0.75, 1.85, 'brass', { round: 0.009, seg: 3 });
  bx(6.89, 6.935, 4.073, 4.087, 0.85, 0.87, 'brass', { round: 0.004 }); bx(6.89, 6.935, 4.073, 4.087, 1.73, 1.75, 'brass', { round: 0.004 });
  // kapı numarası ve aplik
  bx(7.0, 7.012, 4.55, 4.85, 1.55, 1.7, 'brass', { round: 0.003 });
  bx(7.0, 7.09, 2.6, 2.72, 1.9, 2.15, 'steel', { round: 0.01, seg: 2 });
  bx(7.06, 7.085, 2.615, 2.705, 1.88, 1.9, 'ledW', { round: 0 });

  // zemin döşemesi
  bx(-7, 7, 0, 8, -0.6, -0.02, 'concrete', { round: 0 });
  bx(-6.7, 6.7, 0.3, 7.7, -0.02, 0, 'oakFloor', { round: 0 });

  // ======================= KAT DÖŞEMESİ, SAÇAK, BATI ÇATISI =======================
  // döşeme (merdiven boşluğu x −1,3…3,0, y 6,85…7,7)
  bx(-5, 9.5, -1.2, 6.85, H1, F1, 'plaster', { round: 0 });
  bx(-5, -1.3, 6.85, 8, H1, F1, 'plaster', { round: 0 }); bx(3.0, 9.5, 6.85, 8, H1, F1, 'plaster', { round: 0 });
  bx(-1.3, 3.0, 7.7, 8, H1, F1, 'plaster', { round: 0 });
  // batı tek katlı bölüm çatısı + parapet + çakıl + alüminyum harpuşta
  bx(-7, -5, 0, 8, H1, F1, 'plaster', { round: 0 });
  bx(-7, -6.8, 0, 8, F1, 3.62, 'plaster', { round: 0 }); bx(-6.8, -5, 0, 0.2, F1, 3.62, 'plaster', { round: 0 }); bx(-6.8, -5, 7.8, 8, F1, 3.62, 'plaster', { round: 0 });
  bx(-6.8, -5, 0.2, 7.8, F1, F1 + 0.05, 'gravel', { round: 0 });
  bx(-7.02, -6.78, -0.02, 8.02, 3.62, 3.64, 'alu', { round: 0.002 }); bx(-6.78, -5, -0.02, 0.22, 3.62, 3.64, 'alu', { round: 0.002 }); bx(-6.78, -5, 7.78, 8.02, 3.62, 3.64, 'alu', { round: 0.002 });
  // saçak ve konsol altı: tik çıtalar (8 mm ara) + koyu arka yüzey + gömme spotlar
  const soffitRect = (x0, x1, y0, y1) => {
    bx(x0, x1, y0, y1, H1 - 0.004, H1, 'black', { round: 0 });
    let k = 0;
    for (let y = y0; y < y1 - 0.02; y += 0.128, k++) bx(x0, x1, y + 0.004, Math.min(y + 0.124, y1), H1 - 0.03, H1 - 0.004, ['soffit', 'soffit2', 'soffit3'][(k * 7 + (k >> 1)) % 3], { round: 0.002 });
  };
  soffitRect(-5, 7, -1.2, 0); soffitRect(7, 9.5, -1.2, 8);
  const downlights = [[-4, -0.6], [-1, -0.6], [2, -0.6], [5, -0.6], [8.25, -0.6], [8.25, 1.6], [8.25, 3.65], [8.25, 5.7], [8.25, 7.4]];
  for (const [x, y] of downlights) { bx(x - 0.05, x + 0.05, y - 0.05, y + 0.05, H1 - 0.036, H1 - 0.03, 'alu', { round: 0.004 }); bx(x - 0.035, x + 0.035, y - 0.035, y + 0.035, H1 - 0.04, H1 - 0.036, 'ledW', { round: 0 }); }

  // ======================= ÜST KAT =======================
  // gömme balkon (loggia) x −4,7…1,5; arka cam duvar y 0,3…0,6
  wall('y', -1.2, 8, -5, -4.7, F1, PT, [{ a0: 3.0, a1: 4.0, z0: 3.65, z1: 5.95 }], 'plaster');               // batı kanat
  wall('x', -4.7, 1.5, 0.3, 0.6, F1, H2, [{ a0: -4.4, a1: 1.2, z0: F1, z1: 6.0 }], 'plaster');               // balkon arka duvarı
  wall('y', -0.9, 0.6, 1.5, 1.8, F1, PT, [], 'plaster');                                                     // dönüş duvarı
  wall('x', 1.5, 9.5, -1.2, -0.9, F1, PT, [{ a0: 2.6, a1: 4.4, z0: F1, z1: 5.95 }, { a0: 5.6, a1: 7.4, z0: F1, z1: 5.95 }, { a0: 8.3, a1: 9.0, z0: 3.95, z1: 5.95 }], 'plaster');
  wall('x', -5, 9.5, 7.7, 8, F1, PT, [{ a0: -3.0, a1: -1.6, z0: 4.25, z1: 5.75 }, { a0: 4.0, a1: 5.4, z0: 4.25, z1: 5.75 }, { a0: 6.6, a1: 8.0, z0: 4.25, z1: 5.75 }], 'plaster');
  wall('y', -0.9, 7.7, 9.2, 9.5, F1, PT, [{ a0: 2.8, a1: 4.8, z0: 3.95, z1: 5.95 }], 'plaster');
  bx(-5, 9.5, -1.2, 8, H2, RT, 'plaster', { round: 0 });                                                      // çatı döşemesi
  bx(-5, 1.5, -1.2, -0.9, RT, PT, 'plaster', { round: 0 });                                                  // balkon üstü parapet
  bx(-4.7, 9.2, -0.9, 7.7, RT, RT + 0.05, 'gravel', { round: 0 });
  for (const [x0, x1, y0, y1] of [[-5.02, 9.52, -1.22, -0.88], [-5.02, 9.52, 7.68, 8.02], [-5.02, -4.68, -1.22, 8.02], [9.18, 9.52, -1.22, 8.02]])
    bx(x0, x1, y0, y1, PT, PT + 0.02, 'alu', { round: 0.002 });
  // yağmur suyu: gizli iç iniş (cephede boru yok)
  // üst kat döşeme kaplamaları
  bx(-4.7, 1.5, -1.2, 0.3, F1, F1 + 0.025, 'trav', { round: 0 });
  bx(-4.7, 9.2, 0.6, 6.85, F1, F1 + 0.02, 'oakFloor', { round: 0 }); bx(1.8, 9.2, -0.9, 0.6, F1, F1 + 0.02, 'oakFloor', { round: 0 });
  bx(-4.7, -1.3, 6.85, 7.7, F1, F1 + 0.02, 'oakFloor', { round: 0 }); bx(3.0, 9.2, 6.85, 7.7, F1, F1 + 0.02, 'oakFloor', { round: 0 });
  // iç bölmeler
  bx(-4.7, 1.5, 5.2, 5.32, F1, H2, 'plasterIn', { round: 0 });
  bx(1.5, 1.62, 0.6, 5.2, F1, H2, 'plasterIn', { round: 0 });
  bx(5.0, 5.12, -0.9, 5.2, F1, H2, 'plasterIn', { round: 0 });
  bx(1.5, 9.2, 5.2, 5.32, F1, H2, 'plasterIn', { round: 0 });
  // doğramalar
  glazing('x', 0.45, -4.4, 1.2, F1, 6.0, { panels: 3, slide: true, door: true, out: -1, face: 0.3, inFace: 0.6 });
  glazing('x', -1.11, 2.6, 4.4, F1, 5.95, { panels: 2, door: true, out: -1, face: -1.2, inFace: -0.9 });
  glazing('x', -1.11, 5.6, 7.4, F1, 5.95, { panels: 2, door: true, out: -1, face: -1.2, inFace: -0.9 });
  glazing('x', -1.11, 8.3, 9.0, 3.95, 5.95, { panels: 1, out: -1, face: -1.2, inFace: -0.9 });
  glazing('y', -4.89, 3.0, 4.0, 3.65, 5.95, { panels: 1, out: -1, face: -5, inFace: -4.7 });
  for (const [a0, a1] of [[-3.0, -1.6], [4.0, 5.4], [6.6, 8.0]]) glazing('x', 7.89, a0, a1, 4.25, 5.75, { panels: 1, out: 1, face: 8, inFace: 7.7 });
  glazing('y', 9.31, 2.8, 4.8, 3.95, 5.95, { panels: 2, out: 1, face: 9.5, inFace: 9.2 });
  // Fransız balkonu camları (boy pencerelerin önünde)
  for (const [a0, a1] of [[2.6, 4.4], [5.6, 7.4]]) {
    bx(a0 + 0.05, a1 - 0.05, -1.24, -1.228, F1 + 0.08, F1 + 1.02, 'glass', { round: 0.002 });
    for (const a of [a0 + 0.15, a1 - 0.2]) for (const z of [F1 + 0.15, F1 + 0.95]) bx(a, a + 0.05, -1.25, -1.2, z - 0.03, z + 0.03, 'alu', { round: 0.006, seg: 2 });
  }
  // tik sürme panjur (ikinci boy pencerenin önünde, yarı açık) ve rayı
  bx(5.45, 9.1, -1.36, -1.2, 5.98, 6.04, 'alu', { round: 0.004 });
  { const x0 = 6.55, x1 = 8.15; bx(x0, x1, -1.33, -1.29, 5.92, 5.98, 'teakX'); bx(x0, x1, -1.33, -1.29, F1 + 0.02, F1 + 0.08, 'teakX');
    bx(x0, x0 + 0.05, -1.33, -1.29, F1 + 0.02, 5.98, 'teakZ'); bx(x1 - 0.05, x1, -1.33, -1.29, F1 + 0.02, 5.98, 'teakZ');
    for (let x = x0 + 0.07; x < x1 - 0.06; x += 0.07) bx(x, x + 0.035, -1.335, -1.285, F1 + 0.08, 5.92, 'teakZ', { round: 0.003 }); }
  // balkon cam korkuluğu (alüminyum alt kanal, üst kapak)
  bx(-4.7, 1.5, -1.19, -1.13, F1 + 0.025, F1 + 0.11, 'alu', { round: 0.004 });
  bx(-4.7, 1.5, -1.168, -1.155, F1 + 0.11, F1 + 1.08, 'glass', { round: 0.002 });
  bx(-4.7, 1.5, -1.175, -1.148, F1 + 1.08, F1 + 1.1, 'alu', { round: 0.004 });
  // merdiven boşluğu korkuluğu
  bx(-1.3, 3.0, 6.83, 6.845, F1 + 0.02, F1 + 1.05, 'glass', { round: 0.002 });

  // ======================= İÇ MEKÂN: ZEMİN KAT =======================
  // salon
  bx(-6.3, -2.2, 1.0, 4.75, 0, 0.012, 'rug', { round: 0.006 });
  K.sofa(frame(-3.2, 4.5, 180), 2.8, 0.98, { pillows: [[0.3, 'terra'], [0.75, 'olive'], [2.05, 'terra']] });
  K.table(frame(-5.4, 2.35, 0), 1.5, 0.8, 0.36, 'walnut', 'walnut', { inset: 0.05, leg: 0.05, apron: false });
  for (const [x, w, k] of [[-5.0, 0.28, 'book2'], [-4.98, 0.24, 'book3'], [-4.99, 0.26, 'book1']]) bx(x, x + w, 2.55, 2.75, 0.36 + (k === 'book2' ? 0 : k === 'book3' ? 0.03 : 0.055), 0.36 + (k === 'book2' ? 0.03 : k === 'book3' ? 0.055 : 0.08), k, { round: 0.003 });
  api.lathe([[0.0, 0], [0.09, 0.005], [0.13, 0.06], [0.125, 0.065], [0.085, 0.012]], { name: 'Kâse', p: [-4.35, 2.75, 0.36], segments: 40, ...M.ceramic });
  K.armchair(frame(-1.75, 2.15, 90));
  K.floorLamp(-6.3, 1.35, { glow: L * 3 });
  K.shelf(frame(-3.5, 7.7, 180), 3.0, 2.4, 0.36, 11);
  K.pot(-6.25, 0.75, 0, 0.24, 0.5, 'terracotta', (x, y, z) => K.broadPlant(x, y, z, 1.3, 5));
  // yemek
  K.table(frame(-0.4, 2.7, 0), 2.6, 1.0, 0.75, 'oak', 'oak', { inset: 0.12 });
  for (const x of [-0.15, 0.67, 1.49]) { K.chair(frame(x, 2.42, 0)); K.chair(frame(x + 0.46, 3.98, 180)); }
  for (const x of [0.1, 0.9, 1.7]) K.pendant(x, 3.2, H1, 1.62, { r: 0.17, glow: L * 8 });
  api.lathe([[0, 0], [0.06, 0.003], [0.07, 0.11], [0.05, 0.2], [0.018, 0.27], [0.022, 0.3]], { name: 'Vazo', p: [0.95, 3.2, 0.75], segments: 32, ...M.ceramic });
  // mutfak: tezgâh (kuzey), uzun dolap, ada
  bx(3.3, 5.9, 7.08, 7.66, 0, 0.1, 'black', { round: 0 });
  for (let x = 3.3; x < 5.89; x += 0.65) bx(x + 0.003, Math.min(x + 0.647, 5.9), 7.04, 7.08, 0.1, 0.86, 'sage', { round: 0.003 });
  bx(3.3, 5.9, 7.08, 7.7, 0.1, 0.86, 'sage', { round: 0 });
  bx(3.28, 5.92, 7.02, 7.7, 0.86, 0.9, 'marble', { round: 0.003 });
  bx(3.3, 5.9, 7.68, 7.7, 0.9, 1.1, 'marble', { round: 0 });
  bx(5.92, 6.7, 7.04, 7.7, 0, 2.4, 'sage', { round: 0.003 });
  bx(6.0, 6.62, 7.03, 7.04, 0.95, 1.55, 'black', { round: 0.003 });       // fırın camı
  bx(6.02, 6.6, 7.02, 7.03, 1.5, 1.52, 'alu', { round: 0.003 });
  bx(4.6, 4.62, 7.25, 7.45, 0.9, 1.25, 'alu', { round: 0.008, seg: 2 });     // batarya
  bx(4.45, 4.75, 7.3, 7.6, 0.88, 0.9, 'alu', { round: 0.005 });            // eviye kenarı
  bx(3.6, 6.0, 4.1, 4.9, 0, 0.1, 'black', { round: 0 });
  bx(3.6, 6.0, 4.1, 4.9, 0.1, 0.88, 'walnut', { round: 0.004 });
  bx(3.55, 6.05, 3.65, 4.95, 0.88, 0.93, 'marble', { round: 0.004 });
  for (const x of [3.85, 4.6, 5.35]) K.stool(frame(x - 0.18, 3.18, 0), { seat: 'leather' });
  for (const x of [4.2, 5.4]) K.pendant(x, 4.3, H1, 1.75, { r: 0.12, color: '#2b2d2f', metal: 0.2, glow: L * 8 });
  api.lathe([[0, 0], [0.11, 0.004], [0.15, 0.05], [0.16, 0.08]], { name: 'Meyve kâsesi', p: [5.2, 4.35, 0.93], segments: 40, ...M.walnut });
  for (let i = 0; i < 5; i++) api.mesh('uvsphere', { name: 'Limon', params: { radius: 0.038 }, p: [5.2 + Math.cos(i * 1.3) * 0.06, 4.35 + Math.sin(i * 1.3) * 0.06, 0.98 + (i > 3 ? 0.03 : 0)], s: [1, 1, 0.85], color: '#e8c040', rough: 0.55, smooth: true });
  // merdiven: kuzey duvara gömülü, havada asılı meşe basamaklar (17 rıht × 19,7 cm)
  for (let i = 1; i <= 16; i++) {
    const x1 = 3.0 - (i - 1) * 0.262, z = i * F1 / 17;
    bx(x1 - 0.29, x1, 6.82, 7.7, z - 0.06, z, 'oak', { round: 0.004, seg: 2 });
  }
  bx(-1.3, 3.0, 7.68, 7.7, 0.0, F1, 'plasterIn', { round: 0 });
  // tavan spotları
  for (const [x, y] of [[-5.5, 1.6], [-3.5, 1.6], [-5.5, 4], [-3.5, 4], [-1.5, 1.5], [3.3, 1.5], [5.5, 1.5], [3.3, 6.2], [5.5, 6.2], [-5.5, 6.2]])
    { bx(x - 0.045, x + 0.045, y - 0.045, y + 0.045, H1 - 0.006, H1, 'alu', { round: 0.003 }); bx(x - 0.03, x + 0.03, y - 0.03, y + 0.03, H1 - 0.008, H1 - 0.006, 'ledW', { round: 0 }); }

  // ======================= İÇ MEKÂN: ÜST KAT =======================
  K.bed(frame(-0.7, 5.14, 180, F1 + 0.02), 1.8, 2.1, { cover: 'linen', throw: 'olive' });
  for (const x of [-3.05, -0.1]) {
    bx(x, x + 0.5, 4.7, 5.15, F1 + 0.02, F1 + 0.5, 'walnut', { round: 0.006, seg: 2 });
    api.lathe([[0.0, 0], [0.07, 0.01], [0.05, 0.22], [0.012, 0.3]], { name: 'Komodin lambası', p: [x + 0.25, 4.92, F1 + 0.5], segments: 32, ...M.ceramic });
    api.lathe([[0.11, 0], [0.13, 0.16]], { name: 'Abajur', p: [x + 0.25, 4.92, F1 + 0.78], segments: 32, side: 'double', color: '#ece4d4', rough: 0.9, emissive: '#ffcf8a', emissiveStrength: L * 2.5 });
  }
  K.artwork(-2.55, -0.65, 5.2, F1 + 1.35, F1 + 2.35, -1, 1);
  bx(-3.6, 0.4, 1.2, 3.9, F1 + 0.02, F1 + 0.032, 'rug', { round: 0.006 });
  // balkon: iki tik koltuk + yan sehpa + saksıda zeytin
  for (const x of [-4.2, -2.9]) K.armchair(frame(x, -1.05, 0, F1 + 0.025), { fabric: 'cushion' });
  K.table(frame(-3.45, -0.85, 0, F1 + 0.025), 0.4, 0.4, 0.45, 'teakX', 'teakZ', { apron: false, leg: 0.035, inset: 0.03 });
  K.pot(0.8, -0.6, F1 + 0.025, 0.28, 0.55, 'concrete', (x, y, z) => K.olive(x, y, z, { seed: 41, h: 1.6, spread: 0.7, leaves: 4000, trunkR: 0.035, trunks: 1 }));
  // doğu yatak odaları (pencereden görünür)
  K.bed(frame(4.4, 5.14, 180, F1 + 0.02), 1.6, 2.0, { cover: 'cushion', throw: 'terra' });
  K.bed(frame(8.6, 5.14, 180, F1 + 0.02), 1.6, 2.0, { cover: 'linen', throw: 'olive' });
  K.pot(1.95, -0.6, F1 + 0.02, 0.2, 0.42, 'terracotta', (x, y, z) => K.broadPlant(x, y, z, 1.1, 8));
  // tavan spotları
  for (const [x, y] of [[-3.4, 2.5], [-0.4, 2.5], [3.3, 1.5], [7.1, 1.5], [3.3, 3.8], [7.1, 3.8]])
    { bx(x - 0.045, x + 0.045, y - 0.045, y + 0.045, H2 - 0.006, H2, 'alu', { round: 0.003 }); bx(x - 0.03, x + 0.03, y - 0.03, y + 0.03, H2 - 0.008, H2 - 0.006, 'ledW', { round: 0 }); }

  // ======================= TERAS, PERGOLA, HAVUZ =======================
  // taş döşeli platform (traverten 60 × 60); havuz çevresi ve batı teras
  bx(-13, 7.5, -3.6, 0, -1.9, 0, 'trav', { round: 0 });
  bx(-13, -7, 0, 6.5, -0.6, 0, 'trav', { round: 0 });
  bx(-13, -11, -7.2, -3.6, -1.9, 0, 'trav', { round: 0 });
  bx(1, 7.5, -7.2, -3.6, -1.9, 0, 'trav', { round: 0 });
  bx(7, 7.5, 0, 2.5, -0.6, 0, 'trav', { round: 0 });
  bx(7, 8.3, 2.5, 4.8, -0.6, 0, 'trav', { round: 0 });                  // giriş sahanlığı
  bx(8.3, 8.75, 2.5, 4.8, -0.6, -0.06, 'trav', { round: 0.004 });      // basamak
  // havuz: taban, sonsuzluk savağı (güney), mozaik kaplama, kenar taşı
  bx(-11, 1, -7.2, -6.9, -1.9, -0.07, 'trav', { round: 0 });
  bx(-11, 1, -6.9, -3.6, -1.9, -1.5, 'concrete', { round: 0 });
  bx(-11, 1, -6.9, -3.6, -1.5, -1.48, 'mosaicZ', { round: 0 });
  bx(-11, 1, -3.62, -3.6, -1.48, -0.03, 'mosaicY', { round: 0 }); bx(-11, 1, -6.9, -6.88, -1.48, -0.07, 'mosaicY', { round: 0 });
  bx(-11, -10.98, -6.88, -3.62, -1.48, -0.03, 'mosaicX', { round: 0 }); bx(0.98, 1, -6.88, -3.62, -1.48, -0.03, 'mosaicX', { round: 0 });
  bx(-11.02, 1.02, -3.62, -3.24, -0.03, 0.006, 'coping', { round: 0.006, seg: 2 });
  bx(-11.38, -10.98, -6.9, -3.62, -0.03, 0.006, 'coping', { round: 0.006, seg: 2 });
  bx(0.98, 1.38, -6.9, -3.62, -0.03, 0.006, 'coping', { round: 0.006, seg: 2 });
  // su: dalgacıklı yüzey (yalnız üst yüz; havuz içi opak olduğundan kapalı hacim gerekmez) + savaktan dökülen ince perde
  {
    const nx = 120, ny = 36, x0 = -11, x1 = 1, y0 = -7.22, y1 = -3.6, verts = [], faces = [];
    const wave = (x, y) => -0.05 + 0.0022 * Math.sin(x * 3.1 + y * 1.7) + 0.0016 * Math.sin(x * 5.3 - y * 4.1 + 1.3) + 0.001 * Math.sin(x * 11.7 + y * 9.3);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny; verts.push(new api.THREE.Vector3(x, y, wave(x, y))); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; faces.push([k, k + 1, k + nx + 2, k + nx + 1]); }
    api.meshFrom(new api.PM.PolyMesh(verts, faces), { name: 'Havuz suyu', smooth: true, ...M.water });
    bx(-11, 1, -7.235, -7.22, -0.62, -0.05, 'water', { round: 0 });
  }
  // havuz içi ışıklar (kuzey duvarı)
  for (const x of [-8, -5, -2]) bx(x - 0.12, x + 0.12, -3.64, -3.62, -0.6, -0.48, 'poolLed', { round: 0.01 });
  // istinat duvarı (taş), oturma yüksekliğinde bahçe duvarı, kenar taşı
  bx(-22, -11, -7.62, -7.2, -1.9, 0.06, 'stone', { round: 0 }); bx(-11, 1, -7.62, -7.235, -1.9, -0.62, 'stone', { round: 0 });
  bx(-11, 1, -7.62, -7.24, -0.62, -0.09, 'stone', { round: 0 });
  bx(1, 24, -7.62, -7.2, -1.9, 0.06, 'stone', { round: 0 });
  bx(-22, -11, -7.66, -7.16, 0.06, 0.1, 'coping', { round: 0.006, seg: 2 }); bx(1, 24, -7.66, -7.16, 0.06, 0.1, 'coping', { round: 0.006, seg: 2 });
  bx(-11, 1, -8.4, -7.62, -1.95, -1.72, 'concrete', { round: 0 });     // savak altı toplama kanalı
  bx(-11, 1, -8.4, -8.32, -1.72, -1.6, 'stone', { round: 0 });
  // pergola: çelik dikmeler ve kirişler, tik çıtalar (y boyunca, 20 cm ara)
  for (const y of [0.1, 3.1, 6.0]) bx(-12.42, -12.3, y - 0.06, y + 0.06, 0, 2.95, 'steel', { round: 0.004 });
  bx(-12.42, -12.3, 0.04, 6.06, 2.75, 2.95, 'steel', { round: 0.004 });
  for (const y of [0.1, 3.1, 6.0]) bx(-12.42, -7, y - 0.05, y + 0.05, 2.79, 2.95, 'steel', { round: 0.004 });
  for (let x = -12.3; x < -7.1; x += 0.2) bx(x, x + 0.05, -0.05, 6.15, 2.95, 3.07, 'teakY', { round: 0.004 });
  // dış yemek masası ve sandalyeler
  K.table(frame(-9.1, 1.9, 90), 2.4, 1.0, 0.75, 'teakY', 'teakZ', { inset: 0.1 });
  for (const c of [2.3, 3.1, 3.9]) { K.chair(frame(-10.72, c + 0.23, 270), { wood: 'teakZ', fabric: 'cushion' }); K.chair(frame(-8.48, c - 0.23, 90), { wood: 'teakZ', fabric: 'cushion' }); }
  api.lathe([[0, 0], [0.05, 0.002], [0.08, 0.06], [0.07, 0.07]], { name: 'Salata kâsesi', p: [-9.6, 3.1, 0.75], segments: 32, ...M.ceramic });
  // masa üstü: su karafı, bardaklar, keten peçeteler, ekmek tahtası, limonlu kâse
  def('glassware', { color: '#f4faf8', transmission: 1, ior: 1.5, rough: 0.02, castShadow: false, thin: true });
  api.lathe([[0.0, 0], [0.06, 0.002], [0.075, 0.08], [0.05, 0.2], [0.035, 0.26], [0.04, 0.28]], { name: 'Karaf', p: [-9.55, 2.55, 0.75], segments: 32, side: 'double', ...M.glassware });
  for (const [x, y] of [[-9.95, 2.25], [-9.95, 3.05], [-9.2, 2.65], [-9.2, 3.5], [-9.95, 3.85]]) {
    api.lathe([[0.0, 0], [0.032, 0.002], [0.036, 0.1], [0.034, 0.105]], { name: 'Bardak', p: [x, y, 0.75], segments: 24, side: 'double', ...M.glassware });
    bx(x - 0.12, x + 0.12, y - 0.16, y - 0.06, 0.75, 0.756, 'linen', { round: 0.002 });
  }
  bx(-9.75, -9.4, 3.55, 3.9, 0.75, 0.77, 'oak', { round: 0.005, seg: 2 });
  api.mesh('uvsphere', { name: 'Ekmek', params: { radius: 0.09 }, p: [-9.58, 3.72, 0.8], s: [1.3, 0.8, 0.55], color: '#b9814a', rough: 0.85, smooth: true });
  for (let i = 0; i < 4; i++) api.mesh('uvsphere', { name: 'Limon', params: { radius: 0.04 }, p: [-9.6 + Math.cos(i * 1.6) * 0.04, 3.1 + Math.sin(i * 1.6) * 0.04, 0.8 + (i > 2 ? 0.03 : 0)], s: [1, 1, 0.85], color: '#e8c040', rough: 0.55, smooth: true });
  // begonvil: pergolanın güney yarısına yayılır, güneybatı dikmesinden sarkar
  K.bougainvillea([
    [-12.36, 0.1, 1.2, 0.35, 1, 3.2], [-12.36, 0.1, 2.3, 0.45, 1, 1.5], [-11.8, 0.3, 3.1, 0.7, 1.4, 0.35], [-10.7, 0.6, 3.12, 0.8, 1.6, 0.3],
    [-9.4, 0.4, 3.12, 0.6, 1.2, 0.3], [-12.2, 1.6, 3.1, 0.6, 1.4, 0.35], [-11.2, -0.05, 2.85, 0.45, 0.4, 0.7], [-9.9, 0.0, 2.9, 0.35, 0.4, 0.5],
  ], 18000, 21);
  // havuz kenarında saksılar (havuz kamerasının sağ ön planı)
  K.pot(-12.55, -6.95, -0.15, 0.32, 0.62, 'terracotta', (x, y, z) => K.lavender(x, y, z, 1, 501, 0.5));
  K.pot(-11.95, -7.0, 0.0, 0.22, 0.42, 'terracotta', (x, y, z) => K.grassClump(x, y, z, 502, 0.55));
  // şezlonglar, yan sehpa, şemsiye
  for (const ox of [2.92, 4.12]) K.lounger(frame(ox, -4.55, 180));
  K.table(frame(3.08, -5.0, 0), 0.38, 0.38, 0.38, 'teakX', 'teakZ', { apron: false, leg: 0.03, inset: 0.02 });
  bx(5.55, 5.65, -5.85, -5.75, 0, 0.06, 'concrete', { round: 0.01 });
  api.mesh('cylinder', { name: 'Şemsiye direği', params: { radius: 0.025, depth: 2.45 }, p: [5.6, -5.8, 1.25], ...M.oakZ });
  api.lathe([[0.0, 0.32], [1.4, 0.0], [1.42, -0.06]], { name: 'Şemsiye', p: [5.6, -5.8, 2.15], segments: 8, side: 'double', smooth: false, ...M.cushion });
  // havlu (şezlongun ayak ucunda katlı), açık bırakılmış kitap, hasır şapka
  bx(2.3, 2.75, -5.6, -5.0, 0.42, 0.45, 'terra', { round: 0.012, seg: 2 });
  for (let k = 0; k < 4; k++) bx(2.3, 2.75, -5.6 + k * 0.15 + 0.05, -5.6 + k * 0.15 + 0.08, 0.448, 0.452, 'cushion', { round: 0 });
  rbx([3.05, -4.95, 0.39], [0.3, 0.21, 0.025], 18, 'book5', { round: 0.004 });
  rbx([3.05, -4.95, 0.405], [0.31, 0.22, 0.006], 18, 'book1', { round: 0.002 });
  api.lathe([[0.0, 0.07], [0.08, 0.07], [0.1, 0.03], [0.2, 0.01], [0.21, 0.0]], { name: 'Hasır şapka', p: [4.2, -5.5, 0.42], segments: 40, color: '#d2b57c', rough: 0.9, sheen: 0.4, surf: { type: 'fabric' } });

  // ======================= PEYZAJ =======================
  // çakıllı araç yolu (konsolun altı ve doğusu), giriş öbekleri
  bx(7.5, 16, 0, 9.5, -0.6, -0.1, 'gravel', { round: 0 });
  bx(7.5, 16, -0.02, 0.0, -0.6, -0.06, 'alu', { round: 0 });   // kenar profili
  for (const [x, y, s] of [[8.0, 5.4, 1], [8.1, 6.4, 2], [7.85, 7.3, 3], [8.1, 1.4, 4], [7.9, 0.6, 6]]) K.grassClump(x, y, -0.1, s, 0.75);
  // giriş kapısının yanında saksıda genç zeytin
  K.pot(9.2, 0.35, -0.1, 0.34, 0.7, 'terracotta', (x, y, z) => K.olive(x, y, z, { seed: 57, h: 1.9, spread: 0.8, leaves: 6000, trunkR: 0.04, trunks: 1 }));
  // çimenlik zeminin bitki yatakları
  bx(8.6, 15.5, -1.1, -0.15, -0.6, -0.11, 'mulch', { round: 0 });
  for (let i = 0; i < 11; i++) K.lavender(9.0 + i * 0.62, -0.62 + (i % 2) * 0.1, -0.11, 1, 30 + i);
  bx(8.0, 15.0, -7.15, -6.4, -0.6, -0.11, 'mulch', { round: 0 });
  for (let i = 0; i < 11; i++) K.lavender(8.4 + i * 0.62, -6.8 + (i % 2) * 0.1, -0.11, 1, 60 + i);
  bx(-13, -7.6, 6.5, 7.4, -0.6, -0.1, 'mulch', { round: 0 });
  for (let i = 0; i < 9; i++) K.lavender(-12.6 + i * 0.6, 6.95, -0.1, 1, 90 + i);
  // istinat duvarı dibinde lavanta ve biberiye şeridi (alt çimenlik)
  bx(-22, 24, -8.5, -7.62, -2.4, -1.78, 'mulch', { round: 0 });
  for (let i = 0; i < 64; i++) { const x = -21.4 + i * 0.7; if (x > -11.4 && x < 1.4) continue; K.lavender(x, -8.05 + (i % 2) * 0.12, -1.78, 1, 200 + i); }
  for (let i = 0; i < 18; i++) K.grassClump(-11 + i * 0.7, -8.6 + (i % 2) * 0.12, -1.82, 300 + i, 0.6);
  K.olive(9.5, -16.5, -2.75, { seed: 23, h: 4.4, spread: 2.4, leaves: 20000, trunks: 3, trunkR: 0.15 });
  K.olive(-12.5, -15.5, -2.65, { seed: 29, h: 4.0, spread: 2.2, leaves: 18000, trunks: 2, trunkR: 0.13 });
  // zeytinler
  K.olive(18.2, -1.0, -0.15, { seed: 3, h: 4.6, spread: 2.6, leaves: 26000, trunkR: 0.17, trunks: 3 });
  K.olive(-15.6, -2.0, -0.15, { seed: 7, h: 4.2, spread: 2.3, leaves: 22000, trunks: 2, trunkR: 0.14 });
  K.olive(-3.5, -12.5, -2.3, { seed: 11, h: 4.4, spread: 2.5, leaves: 22000, trunks: 2, trunkR: 0.15 });
  K.olive(15.5, 6.5, -0.15, { seed: 19, h: 4.0, spread: 2.2, leaves: 18000, trunks: 2, trunkR: 0.13 });
  // selviler (evin arkası)
  for (const [x, y, h, s] of [[-9, 10.5, 9.5, 1], [-6.8, 11.2, 11, 2], [12.5, 11.8, 10, 3], [18.5, 9.5, 8.5, 4], [-17.5, 8.5, 9, 5]]) K.cypress(x, y, -0.15, h, 0.7, s);
  // kuru taş sınır duvarı (kuzey)
  bx(-24, 24, 13.5, 14.0, -0.3, 0.8, 'stone', { round: 0 });
  bx(-24, 24, 13.46, 14.04, 0.8, 0.86, 'coping', { round: 0.01, seg: 2 });

  // arazi: üst kot (−0,15) ve istinat duvarı altındaki alt kot. Birleşim istinat duvarının içinde (y = −7,35).
  // Bakımlı çim yalnız bahçe duvarlarının içinde; dışarısı kuru Ege çayırı (sarı-boz ot), maki, zeytinlik ve selvi.
  const inR = (x, y, x0, x1, y0, y1) => x > x0 && x < x1 && y > y0 && y < y1;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const hill = y => { const q = Math.max(0, y - 16); return q < 45 ? 0.004 * q * q : 8.1 + 0.36 * (q - 45); };
  const hUp = (x, y) => {
    if (inR(x, y, -11.75, 1.75, -7.4, -2.85)) return -2.6;          // havuz çanağının altı (çevre platform gizler)
    const far = Math.max(0, Math.hypot(x, y - 2) - 22);
    return -0.15 + far * 0.02 * Math.sin(x * 0.13) * Math.sin(y * 0.11) + hill(y) + 3.2 * Math.sin(x * 0.043 + 1.2) * sm(30, 80, y)
      + 0.6 * Math.sin(x * 0.17 + y * 0.09) * sm(24, 40, Math.hypot(x, y - 2));
  };
  const hLo = (x, y) => {
    const d = Math.max(0, -7.62 - y);
    return -1.75 - 0.05 * d - 0.0036 * d * d + 0.4 * Math.sin(x * 0.05) * Math.min(1, d / 30) + 0.35 * Math.sin(x * 0.21 + y * 0.13) * Math.min(1, d / 12);
  };
  const hAt = (x, y) => (y > -7.35 ? hUp(x, y) : hLo(x, y));
  def('meadow', { color: '#a39160', rough: 1, sheen: 0.12, sheenColor: '#eadba4', surf: { type: 'meadow', scale: 0.09, vein: '#4d5634' } });
  def('rock', { color: '#b7b1a4', rough: 0.9, surf: { type: 'concrete', scale: 0.6 } });
  def('rock2', { color: '#9d968a', rough: 0.9, surf: { type: 'concrete', scale: 0.5 } });
  K.ground(-24, 24, -7.35, 13.75, 96, 42, hUp, { name: 'Çimenlik', ...M.lawn });
  K.ground(-24, 24, 13.75, 150, 24, 68, hUp, { name: 'Çayır (kuzey)', ...M.meadow });
  K.ground(-130, -24, -7.35, 150, 53, 79, hUp, { name: 'Çayır (batı)', ...M.meadow });
  K.ground(24, 130, -7.35, 150, 53, 79, hUp, { name: 'Çayır (doğu)', ...M.meadow });
  K.ground(-160, 160, -150, -7.35, 160, 110, hLo, { name: 'Alt çayır', ...M.meadow });
  {
    const R = (() => { let s = 777; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const garden = (x, y) => inR(x, y, -25, 25, -8.2, 14.6);
    // alt yamaçta zeytinlik (sıra düzeninde, sapmalı): sonsuzluk havuzunun ötesinde, göz hizasının altında
    for (let gy = -16; gy > -70; gy -= 7.5) for (let gx = -70; gx < 75; gx += 7.5) {
      const x = gx + (R() - 0.5) * 2.5 + (gy % 15 ? 3.7 : 0), y = gy + (R() - 0.5) * 2.5;
      if (R() < 0.12) continue;
      K.farOlive(x, y, hLo(x, y), 0.85 + R() * 0.4, Math.floor(R() * 1e6));
    }
    // kuzey yamaçta taraça zeytinliği ve selvi öbekleri
    for (let gy = 22; gy < 120; gy += 8) for (let gx = -110; gx < 110; gx += 8.5) {
      const x = gx + (R() - 0.5) * 3, y = gy + (R() - 0.5) * 3;
      if (garden(x, y) || R() < 0.35) continue;
      K.farOlive(x, y, hUp(x, y), 0.9 + R() * 0.4, Math.floor(R() * 1e6));
    }
    for (let i = 0; i < 16; i++) {
      const x = -100 + R() * 200, y = 24 + R() * 80; if (garden(x, y)) continue;
      const n = 2 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) K.cypress(x + k * 1.6 + R(), y + (R() - 0.5) * 2, hUp(x, y) - 0.1, 7 + R() * 5, 0.6 + R() * 0.25, 100 + i * 10 + k);
    }
    // maki çalıları: çayır boyunca dağınık, sınır duvarı ve yamaç diplerinde yoğun
    for (let i = 0; i < 700; i++) {
      const x = -130 + R() * 260, y = -90 + R() * 220;
      if (garden(x, y) || (y < -7.35 && y > -9.5 && Math.abs(x) < 25)) continue;
      const z = hAt(x, y); if (z < -44) continue;
      K.maquis(x, y, z, 0.5 + R() * 1.1, Math.floor(R() * 1e6));
    }
    for (let i = 0; i < 40; i++) { const x = -24 + R() * 48, y = 14.3 + R() * 2.5; K.maquis(x, y, hUp(x, y), 0.5 + R() * 0.6, 5000 + i); }
    // kireçtaşı kaya çıkıntıları: yassı, köşeli, yarı gömülü (Ege yamacının ayırt edici öğesi)
    for (let i = 0; i < 520; i++) {
      const x = -120 + R() * 240, y = -70 + R() * 190;
      if (garden(x, y) || (y < -7.35 && y > -9.5 && Math.abs(x) < 26)) continue;
      const z = hAt(x, y); if (z < -42) continue;
      const r = 0.25 + Math.pow(R(), 2.2) * 1.6, ph = R() * 100;
      const ico = api.PM.makePrimitive('icosphere', { radius: 1, subdivisions: 1 });
      const yaw = R() * 6.283, cy = Math.cos(yaw), sy = Math.sin(yaw), sx = r * (1 + R() * 0.8), syy = r * (0.6 + R() * 0.6), sz = r * (0.35 + R() * 0.3);
      for (const v of ico.verts) {
        const n = 1 + 0.25 * Math.sin(v.x * 3 + ph) * Math.sin(v.y * 4 - ph) + 0.12 * Math.sin(v.z * 7 + v.x * 5 + ph);
        const lx = v.x * sx * n, ly = v.y * syy * n;
        v.set(x + lx * cy - ly * sy, y + lx * sy + ly * cy, z - sz * 0.35 + Math.max(v.z, -0.3) * sz * n);
      }
      K.addPM(R() < 0.6 ? 'rock' : 'rock2', ico);
    }
    // çayır dokusu: ot tutamları ve koyu yer örtüsü lekeleri (uzakta tek renk düzlem gibi okunmasın)
    for (let i = 0; i < 6000; i++) {
      const x = -110 + R() * 220, y = -60 + R() * 150;
      if (garden(x, y) || (y < -7.35 && y > -8.8 && Math.abs(x) < 25)) continue;
      const z = hAt(x, y); if (z < -40) continue;
      K.tuft(x, y, z, 0.35 + R() * 0.7, Math.floor(R() * 1e6));
    }
  }
  // çimen telleri (yakın planda doku): doğu çimenliği; kuru ot telleri: kameraya yakın çayır şeritleri
  {
    const R = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const cols = ['grassL1', 'grassL2', 'grassL3'], dry = ['dryG1', 'dryG2', 'dryG3'];
    def('grassL1', { color: '#4f6b32', rough: 0.75, side: 'double', sheen: 0.5, sheenColor: '#d0e0a0', subsurface: 0.3, subsurfaceColor: '#a0d060', castShadow: false });
    def('grassL2', { color: '#627a3a', rough: 0.75, side: 'double', sheen: 0.5, sheenColor: '#d8e8a8', subsurface: 0.3, subsurfaceColor: '#a0d060', castShadow: false });
    def('grassL3', { color: '#7a844a', rough: 0.8, side: 'double', sheen: 0.5, sheenColor: '#e8e0b0', castShadow: false });
    def('dryG1', { color: '#b8a46c', rough: 0.8, side: 'double', sheen: 0.6, sheenColor: '#fff0c0', subsurface: 0.3, subsurfaceColor: '#e0c070', castShadow: false });
    def('dryG2', { color: '#9c8a58', rough: 0.8, side: 'double', sheen: 0.5, sheenColor: '#f0e0b0', castShadow: false });
    def('dryG3', { color: '#7c7a4c', rough: 0.85, side: 'double', sheen: 0.4, sheenColor: '#d8d8a8', castShadow: false });
    const V = api.THREE.Vector3;
    const sow = (x0, x1, y0, y1, zf, n, skip, set = cols, len = [0.05, 0.07]) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * R(), y = y0 + (y1 - y0) * R();
        if (skip && skip(x, y)) continue;
        const a = R() * 6.283, tilt = 0.15 + R() * 0.5, d = new V(Math.cos(a) * tilt, Math.sin(a) * tilt, 1).normalize();
        K.leaf(set[Math.floor(R() * 3)], new V(x, y, zf(x, y) - 0.01), d, new V(-Math.sin(a), Math.cos(a), 0), len[0] + R() * len[1], 0.0035);
      }
    };
    sow(7.5, 24, -7.2, -1.1, () => -0.15, 160000, (x, y) => (y > -7.15 && y < -6.4 && x > 8 && x < 15) || Math.hypot(x - 18.2, y + 1.0) < 0.5);
    sow(16, 24, -1.1, 9.5, () => -0.15, 40000);
    // ön cephe kamerasının önündeki alt çayır ve doğu çayırı (uzun kuru ot)
    sow(4, 30, -18, -8.6, hLo, 150000, null, dry, [0.12, 0.25]);
    sow(24, 34, -7.3, 6, hUp, 50000, null, dry, [0.12, 0.25]);
    // havuz kamerasının sağında, istinat duvarının ötesi
    sow(-4, 6, -14, -8.6, hLo, 50000, null, dry, [0.12, 0.25]);
  }

  // uzak deniz ve adalar
  bx(-6000, 6000, -9000, -95, -46, -45.5, 'sea', { round: 0 });
  for (const [x, y, sx, sz] of [[-900, -2600, 900, 120], [700, -3200, 1400, 160], [2400, -2200, 600, 70], [-2600, -3400, 1200, 140]]) {
    const o = api.mesh('icosphere', { name: 'Ada', params: { radius: 1, subdivisions: 3 }, p: [x, y, -45.5], s: [sx, sx * 0.3, sz * 0.7], smooth: true, ...M.island });
  }

  const meshes = K.flush();

  // ======================= YÜRÜME KİPİ =======================
  // Giriş kapısı kanadı ve sürme camlar geçilebilir (camlar saydam olduğu için kendiliğinden); bitki kartları ve teller çarpışmasız.
  api.walk({
    start: [9.4, 3.65, 0], yaw: 180,
    points: [
      { name: 'Giriş', p: [9.4, 3.65, 0], yaw: 180 },
      { name: 'Salon', p: [-3.2, 5.6, 0], yaw: -75 },
      { name: 'Mutfak', p: [4.8, 2.9, 0], yaw: 95 },
      { name: 'Merdiven', p: [3.25, 6.45, 0], yaw: 165, pitch: 12 },
      { name: 'Yatak odası', p: [-1.6, 1.4, F1], yaw: 90 },
      { name: 'Balkon', p: [-1.6, -0.5, F1], yaw: -90, pitch: -4 },
      { name: 'Teras', p: [-3.0, -1.6, 0], yaw: -90 },
      { name: 'Havuz başı', p: [-15.0, -6.9, 0], yaw: 25 },
      { name: 'Ön bahçe', p: [22.5, -10.0, 0], yaw: 150 },
    ],
    ignore: ['oakZ', 'doorGroove', 'grass.*', 'dryG.*', 'tuft.*', 'oliveLeaf.*', 'boug.*', '.*Sprig.*', 'lav.*', 'broadLeaf',
      'Zeytin dalı', 'Bitki gövdesi', 'Kablo', 'sea', 'Ada'],
    solid: ['Havuz suyu'],
  });

  // ======================= IŞIK =======================
  if (!aksam) {
    // altın saat. Güneş yönü her plan için ayrı kurulur (cameras › GUNES): ışık cepheyi yandan ya da arkadan sıyırmalı,
    // kameranın arkasından gelen ışık her yüzü aynı aydınlatır ve görüntüyü düzleştirir.
    const sun = api.light('sun', { name: 'Güneş', p: [-25, -50, 22], target: [0, 0, 0], power: 5.2, color: '#ffcf98', shadow: true, sunAngle: 0.5, shadowSize: 40, shadowMap: 4096 });
    SUN.set = sd => {
      const n = Math.hypot(...sd), d = sd.map(v => v / n);
      // güneşin yönü nesnenin dönüşünden gelir (yerel −Z hedefe bakar): konumla birlikte yeniden çevrilmeli
      const T = api.THREE, eye = new T.Vector3(d[0] * 60, d[1] * 60, d[2] * 60);
      sun.position.copy(eye);
      sun.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(eye, new T.Vector3(0, 0, 0), new T.Vector3(0, 0, 1)));
      sun.updateMatrixWorld(true);
      api.world({
        strength: 0.55, fog: 0.0009, fogColor: '#c9cfd6',
        sky: {
          zenith: '#3566b4', horizon: '#d3d6da', ground: '#5c5448', curve: 0.38,
          clouds: { cover: 0.38, scale: 1.4, seed: 11, color: '#fff0dc', shade: '#8a8c9c', bright: 1.15, opacity: 0.9 },
          glows: [{ dir: d, color: '#ffbd78', size: 3, power: 9, halo: 0.22 }, { dir: [d[0], d[1], 0.02], color: '#f3bf90', size: 28, power: 0.45, halo: 0 }],
        },
      });
    };
    SUN.set([-0.42, -0.84, 0.36]);
  } else {
    // mavi saat: güneş ufkun altında, batıda sıcak bant; içerde sıcak ışık
    const d = [-0.85, -0.5, 0.04];
    api.world({ strength: 0.55, fog: 0.0007, fogColor: '#4a5878', sky: { zenith: '#0e1a38', horizon: '#56688f', ground: '#15171c', curve: 0.5, clouds: { cover: 0.32, scale: 1.3, seed: 5, color: '#e9a28c', shade: '#2e3550', bright: 0.55, opacity: 0.85 }, glows: [{ dir: d, color: '#f09060', size: 12, power: 1.4, halo: 0.3 }, { dir: [d[0], d[1], 0.0], color: '#c07868', size: 35, power: 0.25, halo: 0 }] } });
    const area = (name, p, size, power, color = '#ffcf96') => api.light('area', { name, p, size, power, color, shadow: true });
    area('Salon', [-4.2, 3.0, H1 - 0.05], [3.4, 2.8], 160);
    area('Yemek', [0.9, 3.2, H1 - 0.05], [2.6, 1.4], 90);
    area('Mutfak', [4.8, 5.0, H1 - 0.05], [2.8, 3.6], 120);
    area('Yatak odası', [-1.6, 2.6, H2 - 0.05], [5.2, 4.0], 140);
    area('Doğu odaları', [5.3, 2.2, H2 - 0.05], [6.6, 4.2], 140);
    for (const [x, y] of [[8.25, 3.65], [8.25, 0.8], [-1, -0.6], [3.5, -0.6]]) api.light('spot', { name: 'Saçak spotu', p: [x, y, H1 - 0.05], target: [x, y, 0], power: 25, angle: 70, blend: 0.6, color: '#ffd09a', shadow: true, radius: 0.03 });
    api.light('area', { name: 'Havuz ışığı', p: [-5, -3.8, -0.7], rot: [-90, 0, 0], size: [9, 0.4], power: 60, color: '#7fdcff', shadow: true });
    for (const [x, y, z] of [[18.2, -2.0, -0.1], [-15.6, -3.0, -0.1]]) api.light('spot', { name: 'Ağaç aydınlatma', p: [x, y, z], target: [x, y + 1, 3.0], power: 40, angle: 50, blend: 0.5, color: '#ffe0b0', shadow: true, radius: 0.03 });
  }
  return { K, meshes };
}

export function cameras(api) {
  // 2,39:1 sinema kadrajı; fov dikey açıdır
  const c1 = api.camera({ name: 'Ön cephe', fov: 30, p: [22.5, -10.0, 1.2], target: [1.8, 2.0, 3.2] });
  api.dof(c1, { focus: 24, fstop: 5.6 });
  const c2 = api.camera({ name: 'Havuz', fov: 36, p: [-15.0, -6.9, 0.95], target: [1.5, 0.8, 3.0] });
  api.dof(c2, { focus: 15, fstop: 5.6 });
  const c3 = api.camera({ name: 'Salon', fov: 46, p: [-5.0, 7.15, 1.45], target: [1.0, -1.0, 1.0] });
  api.dof(c3, { focus: 6, fstop: 5.6 });
  const c4 = api.camera({ name: 'Giriş', fov: 34, p: [13.8, -0.4, 1.5], target: [7.0, 3.9, 1.72] });
  api.dof(c4, { focus: 7.2, fstop: 5.6 });
  api.cut(1, c1); api.cut(2, c2); api.cut(3, c3); api.cut(4, c4);
  // iç mekân karesinde pozlama +1 EV (mimari fotoğrafta iç çekim, dış pencereler biraz yanık kalır)
  // plan başına güneş (gündüz): 1 güneybatıdan (güney cephe ışıkta, doğu yüzü gölgede), 2 güneyden (pergola çıtalarının gölgesi terasta,
  // batı yüzü gölgede), 3 güneybatıdan içeri uzanan güneş lekeleri, 4 güneydoğudan (saçak gölgesi taş duvarda)
  const GUNES = { 1: [-0.32, -0.88, 0.34], 2: [0.28, -0.9, 0.42], 3: [-0.5, -0.84, 0.3], 4: [0.72, -0.5, 0.42] };
  api.onFrame(f => {
    const fr = Math.round(f), k = fr === 3 ? 1 : 0;
    api.post({ exposure: (cameras.exp ?? 0.15) + k * (cameras.inEV ?? 1.3) });
    if (SUN.set && GUNES[fr] && SUN.cur !== fr) { SUN.cur = fr; SUN.set(GUNES[fr]); }
  });
  return { c1, c2, c3, c4 };
}

export default function (api) {
  ev(api, { aksam: false });
  api.scene({ start: 1, end: 4, fps: 24, w: 1280, h: 536, engine: 'path', spp: 256, bounces: 7, clamp: 2 });
  api.post({
    toneMap: 'agx', exposure: 0.45, bloom: 0.05, bloomThreshold: 2.2, bloomRadius: 0.7, bloomTint: [1.0, 0.78, 0.62],
    contrast: 1.06, curve: 0.45, saturation: 1.12, shadowTint: [-0.015, 0.0, 0.025], highlightTint: [0.025, 0.01, -0.02],
    vignette: 0.24, grain: 0.02, chroma: 0.3, dofScale: 1,
  });
  cameras.exp = 0.45; cameras.inEV = -0.35;
  cameras(api);
}
