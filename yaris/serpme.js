// Dekor örnekleri: her tür tek InstancedMesh. Örnekler ızgara hücrelerine göre sıralıdır; kamera oynadıkça yalnız
// görünen hücrelerin matrisleri öne kopyalanır. Böylece çizim çağrısı tür sayısı kadar kalır, görünmeyen köşe işlenmez.
function serpmeKur(sahne, x0, z0, boy, golgeYari) {
  const H = 52, N = Math.ceil(boy / H), hx = new Float32Array(N * N), hz = new Float32Array(N * N), uz = new Float32Array(N * N), gor = new Uint8Array(N * N), liste = [], o = new THREE.Object3D(), r = new THREE.Color();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { hx[j * N + i] = x0 + (i + .5) * H; hz[j * N + i] = z0 + (j + .5) * H; }
  const hucre = (x, z) => kis(Math.floor((z - z0) / H), 0, N - 1) * N + kis(Math.floor((x - x0) / H), 0, N - 1);
  let sonX = 1e9, sonZ = 0, sonA = 0, sonF = 0;
  const S = { liste,
    // l: [x, y, z, dönüş, ölçek (sayı ya da [x,y,z]), renk?, öne eğim?]; uzak: bu türün görüş uzaklığı
    ekle(geo, mat, l, { golge = true, uzak = 1e9 } = {}) {
      if (!l.length) return null; const n = l.length, M = new THREE.InstancedMesh(geo, mat, n), K = l.map((q, i) => [hucre(q[0], q[2]), i]).sort((a, b) => a[0] - b[0]), renkli = l.some(q => q[5] != null), tum = new Float32Array(n * 16), tr = renkli ? new Float32Array(n * 3) : null, g = [];
      K.forEach(([h, k], i) => { const q = l[k]; o.position.set(q[0], q[1], q[2]); o.rotation.set(q[6] || 0, q[3] || 0, 0, 'YXZ'); const s = q[4] || 1; if (Array.isArray(s)) o.scale.set(s[0], s[1], s[2]); else o.scale.setScalar(s); o.updateMatrix(); o.matrix.toArray(tum, i * 16); if (renkli) r.set(q[5] == null ? 0xffffff : q[5]).toArray(tr, i * 3); if (!g.length || g[g.length - 1].h !== h) g.push({ h, a: i, b: i }); g[g.length - 1].b = i + 1; });
      M.instanceMatrix.array.set(tum); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (renkli) { M.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tr), 3); M.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      M.castShadow = golge; M.receiveShadow = true; M.frustumCulled = false; sahne.add(M); const t = { M, tum, tr, g, n, yk: n, uzak2: uzak * uzak, imza: -1 }; liste.push(t);
      let c = 0; M.onBeforeShadow = () => { c = M.count; M.count = t.yk; }; M.onAfterShadow = () => { M.count = c; }; return M; },
    hepsi() { for (const t of liste) { t.M.instanceMatrix.array.set(t.tum); if (t.tr) t.M.instanceColor.array.set(t.tr); t.M.count = t.yk = t.n; t.M.visible = true; t.imza = -1; bildir(t, t.n); } sonX = 1e9; },
    guncelle(kam, gorus) {
      const e = kam.matrixWorld.elements, x = e[12], z = e[14], fx = -e[8], fz = -e[10], u = Math.hypot(fx, fz) || 1, a = Math.atan2(fx, fz);
      if (Math.abs(x - sonX) + Math.abs(z - sonZ) < 2.5 && Math.abs(sar(a - sonA)) < .025 && Math.abs(kam.fov - sonF) < 1.5) return; sonX = x; sonZ = z; sonA = a; sonF = kam.fov;
      // yatay görüş kaması (bakış yere yatıksa genişler); hücre yarıçapı kadar pay
      const dik = Math.abs(e[9]), yari = Math.min(3.1, Math.atan(Math.tan(kam.fov * Math.PI / 360) * Math.max(kam.aspect, .5)) / Math.max(.25, u) + .06 + dik * .3), nx = fx / u, nz = fz / u, s = Math.sin(yari), c = Math.cos(yari), pay = H * .75 + 14, y2 = (golgeYari + pay) ** 2, g2 = (gorus + pay) ** 2;
      for (let i = 0; i < hx.length; i++) { const dx = hx[i] - x, dz = hz[i] - z, d = uz[i] = dx * dx + dz * dz; if (d > g2) { gor[i] = 0; continue; } if (d < y2) { gor[i] = 1; continue; } const il = dx * nx + dz * nz, yn = Math.abs(dx * nz - dz * nx); gor[i] = yari > 1.5 ? 1 : yn * c - il * s < pay ? 1 : 0; }
      for (const t of liste) {
        let im = 17, n = 0; const g = t.g; for (let i = 0; i < g.length; i++) { const q = g[i]; q.v = gor[q.h] && uz[q.h] < t.uzak2 + 4000; if (q.v) { im = Math.imul(im, 31) + q.h * 2 + (uz[q.h] < y2 ? 1 : 2) | 0; n += q.b - q.a; } }
        if (im === t.imza) continue; t.imza = im; t.M.visible = n > 0; if (!n) continue;
        // önce gölge alanındaki hücreler: gölge geçişi yalnız ilk t.yk örneği çizer
        const A = t.M.instanceMatrix.array, C = t.tr && t.M.instanceColor.array; let y = 0; for (let k = 0; k < 2; k++) { for (let i = 0; i < g.length; i++) { const q = g[i]; if (!q.v || (uz[q.h] < y2) === !!k) continue; A.set(t.tum.subarray(q.a * 16, q.b * 16), y * 16); if (C) C.set(t.tr.subarray(q.a * 3, q.b * 3), y * 3); y += q.b - q.a; } if (!k) t.yk = y; }
        t.M.count = n; bildir(t, n);
      }
    } };
  function bildir(t, n) { for (const [a, k] of [[t.M.instanceMatrix, 16], [t.M.instanceColor, 3]]) if (a) { if (a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); } a.needsUpdate = true; } }
  return S;
}
