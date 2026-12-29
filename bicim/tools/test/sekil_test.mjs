// Şekil üreteçleri: torna (her iki profil sırasıyla), boru, yay, yuvarlatılmış kutu — kapalılık ve dışa bakan normaller
import * as THREE from 'three';
import * as PM from '../../js/polymesh.js';
let fail = 0;
function check(ad, pm, { closedMesh = true, outward = true } = {}) {
  const dir = new Map(); let bad = 0;
  for (const f of pm.faces) for (let i = 0; i < f.length; i++) { const k = f[i] + '_' + f[(i + 1) % f.length]; if (dir.has(k)) bad++; dir.set(k, 1); }
  let open = 0; for (const k of dir.keys()) { const [a, b] = k.split('_'); if (!dir.has(b + '_' + a)) open++; }
  const ctr = new THREE.Vector3(); pm.verts.forEach(v => ctr.add(v)); ctr.divideScalar(pm.verts.length);
  let vol = 0; const n = new THREE.Vector3(), c = new THREE.Vector3();
  for (const f of pm.faces) { pm.faceNormal(f, n); c.set(0, 0, 0); f.forEach(i => c.add(pm.verts[i])); c.divideScalar(f.length); vol += n.dot(c.sub(ctr)); }
  const ok = bad === 0 && (!closedMesh || open === 0) && (!outward || vol > 0);
  if (!ok) fail++;
  console.log((ok ? 'TAMAM ' : 'HATA  ') + ad, { yüz: pm.faces.length, çiftYön: bad, açıkKenar: open, hacimİşareti: Math.sign(vol) });
}
const prof = [[0, 0], [0.08, 0], [0.08, 0.01], [0.02, 0.03], [0.015, 0.2], [0, 0.2]];
check('torna katı (aşağıdan yukarı)', PM.lathe(prof));
check('torna katı (yukarıdan aşağı)', PM.lathe(prof.slice().reverse()));
check('torna kabuk (abajur)', PM.lathe([[0.02, 0.1], [0.06, 0.05], [0.09, 0]]), { closedMesh: false });
check('torna kabuk ters', PM.lathe([[0.09, 0], [0.06, 0.05], [0.02, 0.1]]), { closedMesh: false });
check('torna kapaklı silindir', PM.lathe([[0.05, 0], [0.05, 0.1]], { caps: true }));
check('torna kapaklı silindir ters', PM.lathe([[0.05, 0.1], [0.05, 0]], { caps: true }));
check('boru', PM.tube([[0, 0, 0], [0.1, 0, 0.05], [0.2, 0.05, 0.1]], 0.01));
check('boru değişken yarıçap', PM.tube([[0, 0, 0], [0, 0, 0.1], [0, 0.05, 0.2]], t => 0.02 * (1 - 0.5 * t)));
check('kapalı halka boru', PM.tube(Array.from({ length: 24 }, (_, i) => [Math.cos(i / 24 * 6.283) * 0.1, Math.sin(i / 24 * 6.283) * 0.1, 0]), 0.01, { closed: true }));
check('yay', PM.tube(PM.helixPoints({ radius: 0.008, pitch: 0.003, turns: 12 }), 0.0008, { segments: 8 }));
check('yuvarlatılmış kutu', PM.roundedBox([0.2, 0.1, 0.03], 0.008, 3));
// otomatik yumuşatma: düz yüz köşesi düz kalmalı
const bx = PM.roundedBox([0.2, 0.1, 0.03], 0.008, 1), cn = PM.cornerNormals(bx, 35);
// ince yan yüz (y = −0,05): tam yumuşatmada büyük üst/alt yüzler köşe normalini çeker (yüz bükülür)
const side = bx.faces.findIndex(f => f.every(i => Math.abs(bx.verts[i].y + 0.05) < 1e-6));
let worstA = 1, worstF = 1;
for (const k of bx.faces[side]) { worstA = Math.min(worstA, -cn(side, k).y); worstF = Math.min(worstF, -PM.vertexNormals(bx)[k].y); }
const okS = worstA > 0.995 && worstF < 0.95; if (!okS) fail++;
console.log((okS ? 'TAMAM ' : 'HATA  ') + 'otomatik yumuşatma (35°): ince yan yüz en kötü köşe normali', +worstA.toFixed(4), '(tam yumuşak:', +worstF.toFixed(3) + ')');
console.log(fail ? `${fail} test başarısız` : 'Tüm testler geçti');
process.exit(fail ? 1 : 0);
