// Fireworks over the diorama for a finished round.
import * as THREE from 'three';

export function buildFireworks() {
  const N = 2400;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), life = new Float32Array(N);
  const vel = Array.from({ length: N }, () => new THREE.Vector3());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aLife; uniform float uScale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = aLife <= 0.0 ? 0.0 : (0.06 + 0.1 * aLife) * uScale / -mv.z; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.0, r) * vL * 3.0, 1.0); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const rockets = [];
  let next = 0;
  const PAL = [[1, 0.3, 0.25], [0.3, 1, 0.45], [0.4, 0.6, 1], [1, 0.85, 0.35], [1, 0.45, 0.9], [0.9, 0.95, 1]];
  function explode(p) {
    const c = PAL[Math.floor(Math.random() * PAL.length)], c2 = PAL[Math.floor(Math.random() * PAL.length)];
    const n = 150, sp = 2.4 + Math.random() * 1.2;
    for (let k = 0; k < n; k++) {
      const i = next; next = (next + 1) % N;
      pos.set([p.x, p.y, p.z], i * 3);
      const cc = k % 3 ? c : c2; col.set(cc, i * 3);
      vel[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(sp * (0.85 + Math.random() * 0.3));
      life[i] = 1 + Math.random() * 0.4;
    }
  }
  function launch(count = 7) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 5;
      rockets.push({ p: new THREE.Vector3(Math.cos(a) * r, 0.3, Math.sin(a) * r), v: new THREE.Vector3((Math.random() - 0.5) * 0.8, 7.5 + Math.random() * 2.5, (Math.random() - 0.5) * 0.8), delay: k * 0.35 + Math.random() * 0.2, fuse: 1.05 + Math.random() * 0.35 });
    }
  }
  function update(dt) {
    for (let r = rockets.length - 1; r >= 0; r--) {
      const q = rockets[r];
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.fuse -= dt; q.v.y -= 4 * dt; q.p.addScaledVector(q.v, dt);
      // trail
      const i = next; next = (next + 1) % N; pos.set([q.p.x, q.p.y, q.p.z], i * 3); col.set([1, 0.75, 0.4], i * 3); vel[i].set(0, -0.3, 0); life[i] = 0.45;
      if (q.fuse <= 0) { explode(q.p); rockets.splice(r, 1); }
    }
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt * 0.75;
      const v = vel[i]; v.y -= 1.6 * dt; v.multiplyScalar(1 - dt * 1.1);
      pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.aLife.needsUpdate = true;
  }
  return { points: pts, launch, update, setScale: (k) => { mat.uniforms.uScale.value = k; } };
}
