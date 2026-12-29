// Çokgen ağ işlemleri için birim testleri: node tools/test/polymesh_test.mjs
import * as PM from '../../js/polymesh.js';
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.error('✗ ' + m); } else console.log('✓ ' + m); };
/** Kapalı (manifold) mı: her kenar tam iki yüzde, ters yönde */
function manifold(pm) {
  const d = new Map();
  for (const f of pm.faces) for (let i = 0; i < f.length; i++) { const k = f[i] + '_' + f[(i + 1) % f.length]; d.set(k, (d.get(k) || 0) + 1); }
  for (const [k, c] of d) { const [a, b] = k.split('_'); if (c !== 1 || d.get(b + '_' + a) !== 1) return false; }
  return true;
}
const euler = pm => pm.verts.length - pm.edges().length + pm.faces.length;
const outward = pm => { const c = pm.verts.reduce((s, v) => s.add(v), new (pm.verts[0].constructor)()).divideScalar(pm.verts.length); return pm.faces.every(f => pm.faceNormal(f).dot(pm.faceCenter(f).sub(c)) > -1e-9); };

// küp: 8 köşe, 6 yüz
const cube = () => PM.makePrimitive('cube', { size: 2 });
{
  const pm = cube(); const [a, b] = pm.edges()[0];
  const r = PM.edgeRing(pm, a, b);
  ok(r && r.closed && r.edges.length === 4 && r.faces.length === 4, 'küp kenar halkası kapalı, 4 kenar');
  const sel = PM.loopCut(pm, r, 1, 0);
  ok(sel.size === 4 && pm.faces.length === 10 && pm.verts.length === 12, `halka kesim: 12 köşe, 10 yüz (${pm.verts.length}, ${pm.faces.length})`);
  ok(manifold(pm) && euler(pm) === 2 && outward(pm), 'halka kesim sonrası kapalı, χ=2, normaller dışa');
  const pm2 = cube(); const [c, d] = pm2.edges()[3];
  PM.loopCut(pm2, PM.edgeRing(pm2, c, d), 3, 0.4);
  ok(manifold(pm2) && euler(pm2) === 2 && pm2.faces.length === 6 + 4 * 3, '3 kesim + kaydırma: kapalı');
}
{
  // ızgara (açık): halka açık uçlu olmalı, komşu üçgen/çokgen yoksa sorun yok
  const g = PM.makePrimitive('grid', { xDiv: 4, yDiv: 3, size: 2 });
  const [a, b] = g.edges().find(([a, b]) => true);
  const r = PM.edgeRing(g, a, b);
  ok(r && !r.closed && r.edges.length >= 2, `ızgara halkası açık (${r && r.edges.length} kenar)`);
  const nf = g.faces.length; PM.loopCut(g, r, 1, 0);
  ok(g.faces.length === nf + r.faces.length, 'ızgarada halka kesim yüz sayısı');
  const g2 = PM.makePrimitive('grid', { xDiv: 4, yDiv: 3, size: 2 });
  const be = g2.edges().find(([a, b]) => g2.verts[a].y < -0.99 && g2.verts[b].y < -0.99);
  ok(PM.edgeLoop(g2, be[0], be[1]).size === 5, 'ızgara sınır döngüsü 5 köşe');
}
{
  // silindir: kenar döngüsü, üst kapak n-gen ise halka orada durur
  const c = PM.makePrimitive('cylinder', { vertices: 12, radius: 1, depth: 2 });
  const side = c.edges().find(([a, b]) => Math.abs(c.verts[a].z - c.verts[b].z) > 1);
  const r = PM.edgeRing(c, side[0], side[1]);
  ok(r.closed && r.edges.length === 12, 'silindir yan halkası 12 kenar');
  PM.loopCut(c, r, 2, 0);
  ok(manifold(c) && euler(c) === 2, 'silindir halka kesimi kapalı');
  const top = c.edges().find(([a, b]) => c.verts[a].z > 0.99 && c.verts[b].z > 0.99);
  const L = PM.edgeLoop(c, top[0], top[1]);
  ok(L.size === 12, `silindir üst kenar döngüsü n-gen boyunca 12 köşe (${L.size})`);
  const s2 = PM.makePrimitive('uvsphere', { segments: 16, rings: 8, radius: 1 });
  const eq = s2.edges().find(([a, b]) => Math.abs(s2.verts[a].z) < 0.2 && Math.abs(s2.verts[b].z) < 0.2 && Math.abs(s2.verts[a].z - s2.verts[b].z) < 1e-6);
  ok(eq && PM.edgeLoop(s2, eq[0], eq[1]).size === 16, 'küre ekvator döngüsü 16 köşe');
}
{
  // pah
  const pm = cube(); const [a, b] = pm.edges()[0];
  const sel = PM.bevelEdges(pm, new Set([a, b]), 0.2, 1);
  ok(sel && manifold(pm) && euler(pm) === 2 && pm.faces.length === 7, `tek kenar pahı: 7 yüz, kapalı (${pm.faces.length})`);
  ok(outward(pm), 'tek kenar pahı normaller dışa');
  const all = cube(); const s = PM.bevelEdges(all, new Set(all.verts.keys()), 0.2, 1);
  ok(manifold(all) && euler(all) === 2 && all.faces.length === 26, `tüm kenarlar pahı: 26 yüz (${all.faces.length})`);
  ok(outward(all), 'tüm kenar pahı normaller dışa');
  const r3 = cube(); PM.bevelEdges(r3, new Set(r3.verts.keys()), 0.3, 3);
  ok(manifold(r3) && euler(r3) === 2 && outward(r3), 'yuvarlatılmış (3 segment) tüm kenar pahı kapalı');
  const one3 = cube(); const [c, d] = one3.edges()[2]; PM.bevelEdges(one3, new Set([c, d]), 0.3, 4);
  ok(manifold(one3) && euler(one3) === 2 && outward(one3), 'yuvarlatılmış tek kenar pahı kapalı');
  // yüz seçimi (üst yüzün 4 kenarı)
  const tf = cube(); const top = tf.faces.find(f => f.every(i => tf.verts[i].z > 0.5));
  PM.bevelEdges(tf, new Set(top), 0.25, 2);
  ok(manifold(tf) && euler(tf) === 2 && outward(tf), 'üst yüz çevresi pahı kapalı');
  const cy = PM.makePrimitive('cylinder', { vertices: 16, radius: 1, depth: 2 });
  const rim = new Set([...cy.verts.keys()].filter(i => cy.verts[i].z > 0.99));
  PM.bevelEdges(cy, rim, 0.15, 3);
  ok(manifold(cy) && euler(cy) === 2 && outward(cy), 'silindir üst kenarı yuvarlatma kapalı');
}
{
  // aşırı genişlik sınırlanmalı: kesilmiş küpte tüm kenarlar, genişlik 5
  const pm = cube(); const [a, b] = pm.edges()[0]; PM.loopCut(pm, PM.edgeRing(pm, a, b), 2, 0);
  PM.bevelEdges(pm, new Set(pm.verts.keys()), 5, 2);
  const inside = pm.verts.every(v => Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) <= 1 + 1e-6);
  ok(manifold(pm) && euler(pm) === 2 && inside && outward(pm), 'aşırı genişlik sınırlanır (kapalı, küp içinde, normaller dışa)');
}
console.log(fail ? `\n${fail} test başarısız` : '\nTüm testler geçti');
process.exit(fail ? 1 : 0);
