// tools/insan/iskelet.mjs: iskelet (eklem merkezleri). Kemik adları ve dinlenme duruşu (A-pozu: kollar ≈40° aşağı,
// ön kollar hafif öne, bacaklar ≈7° açık) mevcut film betikleriyle uyumludur; eklem konumları antropometrik
// segment oranlarından (Drillis & Contini 1966: uyluk 0,245 H, baldır 0,246 H, üst kol 0,186 H …) seçildi.
// Elin kemikleri el.mjs'deki el modelinden türetilir.

export const BONES0 = [
  // ad, ebeveyn, baş, kuyruk
  ['root', null, [0.000, 0, 0.930], [0.000, 0, 0.960]],
  ['spine05', 'root', [0.000, 0, 0.930], [-0.025, 0, 1.015]],
  ['spine04', 'spine05', [-0.025, 0, 1.015], [-0.020, 0, 1.085]],
  ['spine03', 'spine04', [-0.020, 0, 1.085], [-0.026, 0, 1.150]],
  ['spine02', 'spine03', [-0.026, 0, 1.150], [-0.046, 0, 1.285]],
  ['spine01', 'spine02', [-0.046, 0, 1.285], [0.012, 0, 1.490]],
  ['neck01', 'spine01', [0.012, 0, 1.490], [0.018, 0, 1.515]],
  ['neck02', 'neck01', [0.018, 0, 1.515], [0.028, 0, 1.550]],
  ['neck03', 'neck02', [0.028, 0, 1.550], [0.046, 0, 1.588]],
  ['head', 'neck03', [0.046, 0, 1.588], [0.045, 0, 1.740]],
  ['jaw', 'head', [0.060, 0, 1.596], [0.122, 0, 1.506]],
  ['eye.L', 'head', [0.1292, 0.031, 1.6268], [0.1692, 0.031, 1.6268]],
  ['eye.R', 'head', [0.1292, -0.031, 1.6268], [0.1692, -0.031, 1.6268]],
];
const SIDE = [
  ['clavicle', 'spine01', [0.025, 0.023, 1.416], [0.024, 0.109, 1.430]],
  ['shoulder01', 'clavicle', [0.024, 0.109, 1.430], [0.020, 0.187, 1.386]],
  ['upperarm01', 'shoulder01', [0.020, 0.187, 1.386], [0.017, 0.226, 1.336]],
  ['upperarm02', 'upperarm01', [0.017, 0.226, 1.336], [0.018, 0.353, 1.196]],
  ['lowerarm01', 'upperarm02', [0.018, 0.353, 1.196], [0.111, 0.419, 1.133]],
  ['lowerarm02', 'lowerarm01', [0.111, 0.419, 1.133], [0.205, 0.486, 1.070]],
  ['pelvis', 'root', [0.000, 0, 0.930], [-0.005, 0.100, 0.924]],
  ['upperleg01', 'pelvis', [-0.005, 0.100, 0.924], [0.021, 0.104, 0.843]],
  ['upperleg02', 'upperleg01', [0.021, 0.104, 0.843], [0.029, 0.151, 0.502]],
  ['lowerleg01', 'upperleg02', [0.029, 0.151, 0.502], [0.023, 0.173, 0.287]],
  ['lowerleg02', 'lowerleg01', [0.023, 0.173, 0.287], [0.017, 0.195, 0.072]],
  ['foot', 'lowerleg02', [0.017, 0.195, 0.072], [0.085, 0.199, 0.032]],
  ['toes', 'foot', [0.140, 0.205, 0.016], [0.190, 0.207, 0.012]],
];
export const mirror = p => [p[0], -p[1], p[2]];
export function sideBones() {
  const out = [];
  for (const [n, par, h, t] of SIDE) {
    out.push([n + '.L', par.includes('spine') || par === 'root' ? par : par + '.L', h, t]);
    out.push([n + '.R', par.includes('spine') || par === 'root' ? par : par + '.R', mirror(h), mirror(t)]);
  }
  return out;
}
export const J = Object.fromEntries([...BONES0, ...sideBones()].map(b => [b[0], { head: b[2], tail: b[3] }]));
