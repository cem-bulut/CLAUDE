// Node'da tarayıcı içe aktarım haritasını taklit eder: 'three' → vendor/three.module.js
// Kullanım: node --import ./tools/test/kanca.mjs tools/test/polymesh_test.mjs
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const base = ${JSON.stringify(new URL('../../vendor/', import.meta.url).href)};
export async function resolve(s, c, next) {
  if (s === 'three') return { url: base + 'three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: base + 'addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`));
