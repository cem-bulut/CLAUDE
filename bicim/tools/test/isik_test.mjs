// Işık konumu regresyon testi: render.mjs --info ile ışıkların dünya konumunu okur ve verilen p ile karşılaştırır.
// (three.js SpotLight kurucusu konumu DEFAULT_UP = (0,0,1) yapar; Biçim bunu sıfırlamazsa ışık 1 m geride kalır.)
import { execFileSync } from 'node:child_process';
const out = execFileSync('node', ['tools/render.mjs', 'films/test/isik_test.js', '--frame', '1', '--info', '-o', '/tmp/isik_test.png'], { encoding: 'utf8' });
const want = { Spot: [0.1, -0.2, 0.3], Nokta: [-0.3, 0.2, 0.4] };
let fail = 0;
for (const [ad, p] of Object.entries(want)) {
  const m = out.match(new RegExp(`ışık '${ad}'[^\\[]*konum \\[([^\\]]+)\\]`));
  const got = m ? m[1].split(',').map(Number) : null;
  const ok = got && got.every((v, i) => Math.abs(v - p[i]) < 1e-3);
  if (!ok) fail++;
  console.log((ok ? 'TAMAM ' : 'HATA  ') + ad, 'beklenen', p, 'bulunan', got);
}
const spot = out.match(/ışık 'Spot'.*yön \[([^\]]+)\]/);
const d = spot && spot[1].split(',').map(Number), e = [-0.1, 0.2, -0.3], n = Math.hypot(...e);
const okD = d && d.every((v, i) => Math.abs(v - e[i] / n) < 1e-3); if (!okD) fail++;
console.log((okD ? 'TAMAM ' : 'HATA  ') + 'Spot yönü', d);
console.log(fail ? `${fail} test başarısız` : 'Tüm testler geçti');
process.exit(fail ? 1 : 0);
