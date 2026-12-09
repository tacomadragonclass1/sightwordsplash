// Night sky dome, twinkling stars, moon, and the falling snow.
import * as THREE from 'three';

export function buildSky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uMoon: { value: new THREE.Vector3(-0.55, 0.45, -0.7).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uMoon;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.002, 0.004, 0.012), mid = vec3(0.006, 0.010, 0.028), low = vec3(0.016, 0.020, 0.042);
        vec3 c = mix(low, mid, smoothstep(-0.25, 0.15, h));
        c = mix(c, top, smoothstep(0.15, 0.9, h));
        float m = max(dot(normalize(vDir), uMoon), 0.0);
        c += vec3(0.06, 0.07, 0.11) * pow(m, 14.0) + vec3(0.012, 0.015, 0.025) * pow(m, 3.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  g.add(dome);

  // stars
  const N = 2200, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.85 + 0.12;
    const th = u * Math.PI * 2, y = v;
    const rr = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * rr * 120, y * 120, Math.sin(th) * rr * 120], i * 3);
    rnd[i] = Math.random();
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `attribute float aR; uniform float uTime; uniform float uPR; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        float tw = 0.65 + 0.35 * sin(uTime * (0.7 + aR * 2.3) + aR * 50.0);
        vA = (0.25 + 0.75 * pow(aR, 3.0)) * tw; gl_PointSize = (1.2 + 2.6 * pow(aR, 6.0)) * uPR; }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(0.85,0.9,1.0) * vA * a, 1.0); }`,
  });
  g.add(new THREE.Points(sg, starMat));

  // moon
  const mc = document.createElement('canvas'); mc.width = mc.height = 256;
  const x = mc.getContext('2d');
  const grd = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,250,235,1)'); grd.addColorStop(0.18, 'rgba(250,245,228,1)'); grd.addColorStop(0.2, 'rgba(200,210,240,.35)');
  grd.addColorStop(0.45, 'rgba(140,160,220,.08)'); grd.addColorStop(1, 'rgba(120,140,220,0)');
  x.fillStyle = grd; x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(190,190,200,.25)'; x.beginPath(); x.arc(108 + Math.random() * 40, 108 + Math.random() * 40, 3 + Math.random() * 7, 0, 7); x.fill(); }
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, depthWrite: false, transparent: true, color: new THREE.Color(1.6, 1.6, 1.6), fog: false }));
  moon.position.copy(new THREE.Vector3(-0.55, 0.45, -0.7).normalize().multiplyScalar(110));
  moon.scale.setScalar(26);
  g.add(moon);
  return { group: g, update: (t, pr) => { starMat.uniforms.uTime.value = t; starMat.uniforms.uPR.value = pr; } };
}

// Falling snow. Flakes inside the train's headlight beam light up.
export function buildSnowfall(count = 5000) {
  const R = 17, H = 15;
  const pos = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
    pos.set([Math.cos(a) * r, Math.random() * H, Math.sin(a) * r], i * 3);
    rnd.set([0.25 + Math.random() * 0.35, Math.random() * 100, 0.6 + Math.random() * 1.0, Math.random()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(rnd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H / 2, 0), 20);
  const uniforms = {
    uTime: { value: 0 }, uH: { value: H }, uScale: { value: 300 },
    uHead: { value: new THREE.Vector3(0, -100, 0) }, uHeadDir: { value: new THREE.Vector3(1, 0, 0) }, uHeadOn: { value: 0 },
    uWind: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aR; uniform float uTime, uH, uScale, uHeadOn, uWind; uniform vec3 uHead, uHeadDir;
      varying float vA; varying float vLit;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uTime * aR.x, uH) - 0.4;
        p.x += sin(uTime * 0.6 * aR.z + aR.y) * 0.28 + uWind * p.y * 0.02;
        p.z += cos(uTime * 0.5 * aR.z + aR.y * 1.3) * 0.28;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, aR.z * 0.06 * uScale / -mv.z);
        // headlight beam
        vec3 d = p - uHead; float along = dot(d, uHeadDir);
        float perp = length(d - uHeadDir * along);
        float cone = smoothstep(0.0, 0.2, along) * (1.0 - smoothstep(0.0, 3.2, along)) * (1.0 - smoothstep(along * 0.28, along * 0.28 + 0.12, perp));
        vLit = cone * uHeadOn;
        vA = (0.35 + 0.4 * aR.w) * smoothstep(-0.4, 0.4, p.y) * smoothstep(uH - 0.4, uH - 4.0, p.y) * smoothstep(17.0, 9.0, length(p.xz));
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying float vLit;
      void main(){
        vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float a = smoothstep(0.5, 0.1, r) * vA;
        vec3 c = mix(vec3(0.82, 0.88, 1.0), vec3(3.0, 2.6, 1.9), vLit);
        gl_FragColor = vec4(c, a * (0.85 + vLit));
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 5;
  return { points: pts, uniforms };
}
