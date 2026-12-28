// Yağmur ve kar: tek çizim çağrısı, bütün hareket köşe gölgelendiricisinde. Parçalar kamerayı saran bir kutuda döner.
function havaKur(tur, adet, gece) {
  const yag = tur === 'yagmur', R = rastgele(5), n = adet, P = new Float32Array(n * (yag ? 6 : 3)), U = new Float32Array(n * (yag ? 2 : 1)), B = [34, 22, 34];
  for (let i = 0; i < n; i++) { const p = [R() * B[0], R() * B[1], R() * B[2]], k = yag ? 2 : 1; for (let j = 0; j < k; j++) { P.set(p, (i * k + j) * 3); U[i * k + j] = yag ? j : R(); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uc', new THREE.BufferAttribute(U, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: new THREE.Vector3() }, hiz: { value: new THREE.Vector3() }, renk: { value: new THREE.Color(yag ? (gece ? 0x9fb0e0 : 0xdfeaf2) : (gece ? 0xc8d4ff : 0xffffff)) }, olc: { value: 600 } },
    vertexShader: `attribute float uc;varying float a;uniform float t,olc;uniform vec3 k,hiz;const vec3 B=vec3(${B.map(v => v.toFixed(1))});
      void main(){vec3 d=${yag ? 'vec3(1.5,-24.,.8)' : 'vec3(1.2+sin(uc*40.+t)*1.2,-2.6-uc*1.6,cos(uc*31.+t*.8)*1.2)'};
      vec3 p=mod(position+vec3(${yag ? 'd*t' : 'uc*3.+t*1.2,-t*(2.6+uc*1.6),sin(uc*31.+t*.8)*1.4'})-k,B)-B*.5;${yag ? 'p+=(d-hiz)*uc*.028;' : ''}
      vec4 q=viewMatrix*vec4(p+k,1.);gl_Position=projectionMatrix*q;a=${yag ? '.34*(1.-uc)' : '.85'}*smoothstep(17.,9.,length(p.xz))*smoothstep(.4,2.,-q.z);${yag ? '' : 'gl_PointSize=clamp((.05+uc*.05)*olc/-q.z,1.,18.);'}}`,
    fragmentShader: `varying float a;uniform vec3 renk;void main(){float f=a;${yag ? '' : 'f*=1.-smoothstep(.5,1.,length(gl_PointCoord-.5)*2.);'}if(f<.01)discard;gl_FragColor=vec4(renk,f);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const M = yag ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); M.frustumCulled = false; M.renderOrder = 5; const e = new THREE.Vector3(); let son = 0;
  return { M, guncelle(t, kam, olc) { const dt = Math.max(.001, t - son); son = t; m.uniforms.t.value = t; m.uniforms.hiz.value.copy(kam.position).sub(e).multiplyScalar(dt < .2 ? 1 / dt : 0); e.copy(kam.position); m.uniforms.k.value.copy(kam.position); m.uniforms.olc.value = olc; } };
}
