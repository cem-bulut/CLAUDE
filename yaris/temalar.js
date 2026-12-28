// Görünüm temaları: il kaydındaki biyom + vakit + havadan gökyüzü, ışık, sis, zemin ve arazi biçimi üretir.
// Yeni bir biyom ya da vakit eklemek için ilgili tabloya bir satır eklemek yeterlidir.
const VAKITLER = {
  safak: { ust: 0x3f78b8, orta: 0xf3b58f, alt: 0xffd9b0, gunes: 0xffd2a0, gunesYon: [-.55, .34, -.5], gunesG: 4.3, gunesCap: .035, hemi: [0xffd9c4, 0x9a6f58, .55], sis: [0xf6c6a2, 200, 1050], bulut: .55, yildiz: 0, poz: 1, kontur: [.75, .3], hacim: [.0034, 7, 1.7, 0, .55], parla: .3 },
  gunduz: { ust: 0x2a6fc0, orta: 0x8fc4ea, alt: 0xd8ecf5, gunes: 0xfff2d6, gunesYon: [.42, .72, .3], gunesG: 4.4, gunesCap: .03, hemi: [0xd5e8fa, 0x7a6f52, .62], sis: [0xc7dfec, 260, 1250], bulut: .5, yildiz: 0, poz: .95, kontur: [.55, .25], hacim: [.0012, 9, 1, 0, 1], parla: .28 },
  aksam: { ust: 0x2c4a8c, orta: 0xe88a6a, alt: 0xffc27a, gunes: 0xffb066, gunesYon: [.62, .26, -.42], gunesG: 4.4, gunesCap: .04, hemi: [0xe6b8b4, 0x6e5048, .62], sis: [0xf0a884, 200, 1050], bulut: .7, yildiz: 0, poz: 1.02, kontur: [.9, .4], hacim: [.003, 8, 1.6, 0, .5], parla: .34 },
  gece: { ust: 0x0a1238, orta: 0x3a2d68, alt: 0xc2587a, gunes: 0xa9b8ff, gunesYon: [.5, .55, -.35], gunesG: 2.6, gunesCap: .045, hemi: [0x9aa2ec, 0x57405c, 1.5], sis: [0x573867, 210, 1150], bulut: .35, yildiz: 1, poz: 1.3, kontur: [1.3, .5], hacim: [.003, 8, .4, 150, .5], parla: .5 },
};
// toprak: üç zemin rengi; bicim: arazi biçimi (dunya.js TEPE); yamac: tepe yüksekliği; kenar: ufuktaki dağ yüksekliği; toz: yol dışı parçacık rengi
const BIYOMLAR = {
  kapadokya: { toprak: [0xd99b72, 0xeec39c, 0xc47a58], kaya: 0xe6b48d, yamac: 34, kenar: 130, bicim: 'teras', katman: [0xf2d3b3, 0xd08562], leke: .62, kabart: 1.1, olcek: 11, toz: 0xe3b48e },
  bozkir: { toprak: [0xc9b06a, 0xdcc88a, 0xa8904f], kaya: 0xb3a084, yamac: 20, kenar: 95, bicim: 'dalga', leke: .55, kabart: 1, olcek: 11, toz: 0xd6bf8c },
  yayla: { toprak: [0x5d9440, 0x86b04c, 0x41702f], kaya: 0x8a8f86, yamac: 52, kenar: 230, bicim: 'dag', leke: .62, kabart: 1.5, olcek: 6, toz: 0x8d9a62 },
  orman: { toprak: [0x4b7a38, 0x6b9446, 0x3a5c2c], kaya: 0x85867a, yamac: 40, kenar: 150, bicim: 'dag', leke: .62, kabart: 1.4, olcek: 6, toz: 0x8a8a5a },
  ege: { toprak: [0xa9a45c, 0xc8b878, 0x7f8c48], kaya: 0xc9bfa8, yamac: 28, kenar: 85, bicim: 'dalga', leke: .55, kabart: 1.1, olcek: 9, toz: 0xcdbd90 },
  akdeniz: { toprak: [0x8f9a50, 0xc2a670, 0x6d8442], kaya: 0xd3c4a8, yamac: 32, kenar: 190, bicim: 'dag', leke: .55, kabart: 1.1, olcek: 9, toz: 0xd0b487 },
  sehir: { toprak: [0x7a8a62, 0x8f9a72, 0x68754f], kaya: 0x9a958c, yamac: 14, kenar: 40, bicim: 'dalga', leke: .5, kabart: .9, olcek: 11, toz: 0xb0a890 },
  kar: { toprak: [0xe8eef4, 0xf6f9fc, 0xc9d6e4], kaya: 0x7d8794, yamac: 46, kenar: 250, bicim: 'dag', leke: .16, kabart: .7, olcek: 9, toz: 0xf2f7fc, kar: 1 },
  mezopotamya: { toprak: [0xd2b06c, 0xe2c88c, 0xb48f52], kaya: 0xd8bd8a, yamac: 14, kenar: 60, bicim: 'dalga', leke: .5, kabart: 1, olcek: 11, toz: 0xdcc08a },
  kanyon: { toprak: [0xb98a5c, 0xd0a878, 0x94694a], kaya: 0xc0906a, yamac: 44, kenar: 190, bicim: 'teras', katman: [0xdcb48c, 0xa86c4c], leke: .6, kabart: 1.2, olcek: 11, toz: 0xcfa67c },
  gol: { toprak: [0x7f9a50, 0xa8ae66, 0x5f7c40], kaya: 0x9c9a90, yamac: 26, kenar: 170, bicim: 'dag', leke: .55, kabart: 1.2, olcek: 8, toz: 0xb4aa78 },
  ova: { toprak: [0x9cae50, 0xc4bc68, 0x74913e], kaya: 0xa89c80, yamac: 9, kenar: 70, bicim: 'dalga', leke: .5, kabart: 1, olcek: 11, toz: 0xc2b27a },
};
// Elle ayarlanmış görünümler
const TEMA_OZEL = {
  rize: { ust: 0x5b93b8, orta: 0xbcd6d6, alt: 0xe6eee6, gunes: 0xfff3d8, gunesYon: [.45, .62, .3], gunesG: 3.9, gunesCap: .06, hemi: [0xe2f0f2, 0x4a6a38, .6], sis: [0xd3e2dc, 110, 760], bulut: .9, poz: .95, kontur: [.6, .25], hacim: [.0028, 9, 1.2, 0, 1.1] },
  istanbul: { toprak: [0x3f4a52, 0x4d5a5a, 0x353c4a], kaya: 0x555560, yamac: 14 },
};
function temaKur(il) {
  const v = VAKITLER[il.vakit] || VAKITLER.gunduz, b = BIYOMLAR[il.biyom] || BIYOMLAR.bozkir, S = { ...JSON.parse(JSON.stringify(v)), ...JSON.parse(JSON.stringify(b)), islak: 0, yagis: null, tutus: 1 };
  const kar = (a, c, t) => { const q = k => { const x = a >> k & 255, y = c >> k & 255; return Math.round(x + (y - x) * t) << k; }; return q(16) | q(8) | q(0); }, gece = il.vakit === 'gece';
  if (gece) { S.toprak = S.toprak.map(r => kar(r, 0x2c3350, .5)); S.kaya = kar(S.kaya, 0x2c3350, .45); S.alt = { ege: 0x5a6cb8, akdeniz: 0x5a6cb8, kar: 0x6a86c8, bozkir: 0xb0607a, mezopotamya: 0xc47a50, gol: 0x4a78a8, yayla: 0x4a7a90, orman: 0x4a7a80 }[il.biyom] || S.alt; S.sis[0] = kar(S.alt, 0x1c2048, .62); }
  const hv = il.hava || 'acik';
  if (hv === 'bulutlu') { S.bulut = 1.25; S.gunesG *= .72; S.hemi[2] *= 1.2; S.ust = kar(S.ust, 0x8a9db0, .35); S.sis[2] *= .85; }
  if (hv === 'sis') { const r = gece ? 0x39406a : kar(S.sis[0], 0xdfe6e8, .6); S.bulut = 1; S.gunesG *= .62; S.gunesCap = .07; S.hemi[2] *= 1.25; S.sis = [r, 45, 430]; S.orta = kar(S.orta, r, .6); S.alt = r; S.ust = kar(S.ust, r, .35); S.hacim[0] = .006; S.hacim[1] = 14; }
  if (hv === 'yagmur') { const r = gece ? 0x2c3458 : 0x9aa9b4; S.bulut = 1.5; S.gunesG *= .45; S.gunesCap = .08; S.hemi[2] *= 1.35; S.sis = [r, 80, 620]; S.ust = kar(S.ust, 0x5a6a7a, .7); S.orta = kar(S.orta, r, .75); S.alt = r; S.islak = 1; S.yagis = 'yagmur'; S.tutus = .9; S.toprak = S.toprak.map(q => kar(q, 0x2a2a20, .25)); S.hacim[0] = .004; }
  if (hv === 'kar') { const r = gece ? 0x46548a : 0xd8e2ec; S.bulut = 1.2; S.gunesG *= .6; S.gunesCap = .07; S.hemi[2] *= 1.2; S.sis = [r, 80, 560]; S.ust = kar(S.ust, 0x9fb2c6, .6); S.orta = kar(S.orta, r, .7); S.alt = r; S.yagis = 'kar'; S.tutus = .88; }
  if (S.kar && hv !== 'kar') S.tutus = .93;
  if (S.kar) { S.poz *= gece ? .85 : .8; S.hemi[1] = 0x9fb0c4; }
  if (gece) S.islak = Math.max(S.islak, il.biyom === 'sehir' ? 1 : 0);
  Object.assign(S, JSON.parse(JSON.stringify(TEMA_OZEL[il.id] || {}))); S.gece = gece; S.tutus = +S.tutus.toFixed(3);
  // Güneş/ay yönü ilden ile döner; gölgeler ve ışık hep aynı yandan gelmesin
  if (!TEMA_OZEL[il.id]) { const a = (il.plaka * 2.399) % 6.283, [x, y, z] = S.gunesYon, c = Math.cos(a), s = Math.sin(a); S.gunesYon = [x * c - z * s, y, x * s + z * c]; }
  return S;
}
if (typeof module !== 'undefined') module.exports = { temaKur, VAKITLER, BIYOMLAR };
