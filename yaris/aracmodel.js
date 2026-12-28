// Araç modeli: garaj.js geometrisini malzeme, tekerlek, far, temas gölgesi ve nitro aleviyle birleştirir.
const _aracGeo = {};
function aracGeosu(id, ayr) {
  const ad = id + ayr; let G = _aracGeo[ad]; if (G) return G;
  G = _aracGeo[ad] = Garaj.geometri(id, ayr); for (const a of ['govde', 'ek']) if (G[a]) yumusakNormal(G[a]);
  for (const a in G) if (G[a] && G[a].isBufferGeometry) G[a].kalici = true; return G;
}
const _plaka = {}; function plakaDoku(no) { return _plaka[no] || (_plaka[no] = Object.assign(tuval(64, 64, c => { c.fillStyle = '#f6f2ea'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#1b1720'; c.font = '900 52px "Saira Extra Condensed", Arial'; c.textAlign = 'center'; c.fillText(no, 32, 51); }), { kalici: true })); }
// id: araç kimliği; secenek: { ayr: 0|1, ortam: küp doku (ucuz yansıma), golge, hayalet }
function aracModeli(id, renk, no, { ayr = 1, ortam = null, golge = true, hayalet = false } = {}) {
  const G = aracGeosu(id, ayr), g = new THREE.Group(), kasa = new THREE.Group(), pbr = Kalite.k.pbr; g.rotation.order = 'YXZ';
  const ucuz = (p, y) => new THREE.MeshLambertMaterial({ ...p, envMap: ortam, reflectivity: ortam ? y : 0, combine: THREE.MixOperation }), say = hayalet ? { transparent: true, opacity: .38, depthWrite: false } : {};
  const boya = pbr ? konturla(kaporta(new THREE.MeshStandardMaterial({ color: renk, metalness: .25, roughness: .28, envMapIntensity: 1.1, ...say })), 2.2, 4, true) : ucuz({ color: renk, ...say }, .16);
  if (!boya._kir) boya._kir = { value: 0 };
  const m2 = pbr ? konturla(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .2, roughness: .32, ...say }), 1.6, 4, true) : ucuz({ vertexColors: true, ...say }, .1);
  const cam = pbr ? new THREE.MeshStandardMaterial({ color: 0x0c131c, metalness: .35, roughness: .07, envMapIntensity: 1.6, ...say }) : ucuz({ color: 0x0c131c, ...say }, .32);
  const stop = malzeme({ color: 0x660808, emissive: 0xff0804, emissiveIntensity: .8, ...say }), far = malzeme({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1, ...say });
  const mlz = [boya, m2, cam, stop, far];
  for (const [a, b] of [[G.govde, boya], [G.ek, m2], [G.cam, cam], [G.far, far], [G.stop, stop]]) if (a) { const m = new THREE.Mesh(a, b); m.castShadow = golge && a !== G.far && a !== G.stop; kasa.add(m); }
  if (!hayalet && no && G.no) { const m = malzeme({ map: plakaDoku(no), roughness: .5 }); mlz.push(m); for (const y of [1, -1]) { const p = new THREE.Mesh(_kapiNo(), m); p.position.set(G.no[0] * y, G.no[1], G.no[2]); p.rotation.y = y * Math.PI / 2; kasa.add(p); } }
  g.add(kasa);
  const tm = pbr ? konturla(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, ...say }), .5, 4) : malzeme({ vertexColors: true, ...say }), tek = []; mlz.push(tm);
  for (const [x, z] of [[G.iz, G.on], [-G.iz, G.on], [G.iz, G.arka], [-G.iz, G.arka]]) { const h = new THREE.Group(), t = new THREE.Mesh(G.teker, tm); t.castShadow = golge; h.position.set(x, G.yari, z); if (x < 0) t.scale.x = -1; h.add(t); g.add(h); tek.push(h); }
  const am = isiyan(new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: .8, depthWrite: false })), alev = new THREE.Mesh(_alevGeo(), am), e = G.egzoz || [.46, .32, -2.2]; mlz.push(am);
  alev.position.set(e[0], e[1], e[2]); alev.visible = false; if (!hayalet) g.add(alev);
  // temas gölgesi: aracın altındaki yumuşak karartı; harita gölgesi yoksa daha koyu
  const te = new THREE.MeshBasicMaterial({ map: temasDoku(), color: 0x000000, transparent: true, opacity: Kalite.k.golge ? .72 : .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }), temas = new THREE.Mesh(_temasGeo(), te); mlz.push(te); temas.position.y = .045; if (!hayalet) g.add(temas);
  return { g, kasa, tek, stop, alev, boya, temas, yari: G.yari, on: G.on, arka: G.arka, iz: G.iz, sil() { mlz.forEach(m => m.dispose()); g.parent && g.parent.remove(g); } };
}
const _tekGeo = {}, _tek = (a, f) => _tekGeo[a] || (_tekGeo[a] = Object.assign(f(), { kalici: true }));
const _kapiNo = () => _tek('no', () => new THREE.PlaneGeometry(.58, .4)), _alevGeo = () => _tek('alev', () => new THREE.ConeGeometry(.14, 1.3, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.65)), _temasGeo = () => _tek('temas', () => new THREE.PlaneGeometry(3.1, 5.6).rotateX(-Math.PI / 2));
