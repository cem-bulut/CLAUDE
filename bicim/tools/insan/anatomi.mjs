// tools/insan/anatomi.mjs: parçaları (kemik etiketli SDF'ler) tek bir alana birleştirir.
import { smin, ssub } from './sdf.mjs';
import { buildHead } from './bas.mjs';
import { buildBody } from './govde.mjs';

/** Parça listesi → birleşik SDF. Kutu dışındaki parçalar atlanır (harman yarıçapı kadar pay). */
export function combine(parts, post) {
  const boxD = (bb, x, y, z) => {
    const dx = Math.max(bb[0][0] - x, 0, x - bb[1][0]), dy = Math.max(bb[0][1] - y, 0, y - bb[1][1]), dz = Math.max(bb[0][2] - z, 0, z - bb[1][2]);
    return Math.hypot(dx, dy, dz);
  };
  const make = list => (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const lb = boxD(p.bb, x, y, z);
      if (lb > d + p.k + 0.002) continue;
      const v = p.f(x, y, z);
      d = d === 1e9 ? v : smin(d, v, p.k);
    }
    if (post) d = post(d, x, y, z);
    return d;
  };
  const f = make(parts);
  /** Kutuya (mn–mx) yakın parçalarla sınırlı alan: kutu içinde f ile aynı değeri verir (pay: harman + 2 cm). */
  f.local = (mn, mx) => {
    const pad = 0.02, list = parts.filter(p => p.bb[0][0] <= mx[0] + p.k + pad && p.bb[1][0] >= mn[0] - p.k - pad && p.bb[0][1] <= mx[1] + p.k + pad && p.bb[1][1] >= mn[1] - p.k - pad && p.bb[0][2] <= mx[2] + p.k + pad && p.bb[1][2] >= mn[2] - p.k - pad);
    return list.length ? make(list) : () => 0.05;
  };
  return f;
}

export function buildAnatomy(opt = {}) {
  const head = buildHead();
  const body = buildBody();
  const parts = [...head.parts, ...(opt.headOnly ? [] : body.parts)];
  const Pp = head.post;
  const post = (d, x, y, z) => {
    if (x > 0.072 && z > 1.53 && z < 1.67) {
      d = ssub(d, Pp.cup(x, y, z), 0.0005);
      d = ssub(d, Pp.aperture(x, y, z), 0.0009);
      d = ssub(d, Pp.nostrils(x, y, z), 0.0012);
      d = ssub(d, Pp.mouth(x, y, z), 0.0016);
      d += Pp.detail(x, y, z);
    }
    if (Math.abs(y) > 0.045 && x > -0.01 && x < 0.04 && z > 1.59 && z < 1.65) d = ssub(d, Pp.concha(x, y, z), 0.0025);
    return d;
  };
  return { parts, f: combine(parts, post), head, body };
}
