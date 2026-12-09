// Santa's sleigh and reindeer. Every so often they sweep through the sky;
// some visits end with a landing on a rooftop (a sparkle goes down the chimney).
import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
const M = {
  red: mat(0xc0101e, { roughness: 0.35 }),
  gold: mat(0xffc95a, { metalness: 1, roughness: 0.25 }),
  fur: mat(0xf8f6f0, { roughness: 1 }),
  skin: mat(0xf0c2a0),
  brown: mat(0x6b4426, { roughness: 0.8 }),
  dark: mat(0x2a1a10, { roughness: 0.8 }),
  antler: mat(0xd9c7a0, { roughness: 0.7 }),
  black: mat(0x111111),
  sack: mat(0x8a5a2c, { roughness: 0.95 }),
  harness: mat(0x8a0f18, { roughness: 0.5 }),
};
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; }

function buildSleigh() {
  const g = new THREE.Group();
  // side profile, extruded across the width
  const s = new THREE.Shape();
  s.moveTo(-0.42, 0.1);
  s.lineTo(0.3, 0.1);
  s.quadraticCurveTo(0.5, 0.1, 0.52, 0.3);
  s.quadraticCurveTo(0.54, 0.44, 0.44, 0.42);
  s.quadraticCurveTo(0.36, 0.38, 0.4, 0.3);
  s.quadraticCurveTo(0.3, 0.24, 0.1, 0.26);
  s.lineTo(-0.2, 0.26);
  s.quadraticCurveTo(-0.3, 0.27, -0.32, 0.4);
  s.quadraticCurveTo(-0.36, 0.5, -0.46, 0.46);
  s.quadraticCurveTo(-0.5, 0.3, -0.42, 0.1);
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 });
  body.translate(0, 0, -0.17); body.rotateY(-Math.PI / 2);   // profile x → +z (forward)
  g.add(mesh(body, M.red));
  // gold scroll stripe along both sides
  for (const sx of [-1, 1]) {
    const pts = [[-0.4, 0.16], [-0.1, 0.16], [0.25, 0.16], [0.45, 0.24], [0.46, 0.36]].map(([z, y]) => new THREE.Vector3(sx * 0.2, y, z));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 6), M.gold));
  }
  // runners curling up at the front
  for (const sx of [-1, 1]) {
    const pts = [[-0.45, 0.04], [-0.1, 0.0], [0.3, 0.0], [0.55, 0.06], [0.62, 0.2], [0.55, 0.26]].map(([z, y]) => new THREE.Vector3(sx * 0.16, y, z));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.016, 6), M.gold));
    for (const z of [-0.25, 0.2]) g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 6), M.gold, sx * 0.16, 0.06, z));
  }
  // Santa
  const santa = new THREE.Group(); santa.position.set(0, 0.26, -0.12);
  santa.add(mesh(new THREE.CapsuleGeometry(0.1, 0.1, 4, 10), M.red, 0, 0.13, 0));
  const belt = mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 16), M.black, 0, 0.1, 0); belt.rotation.x = Math.PI / 2; santa.add(belt);
  santa.add(mesh(new THREE.BoxGeometry(0.04, 0.035, 0.01), M.gold, 0, 0.1, 0.11));
  santa.add(mesh(new THREE.SphereGeometry(0.075, 14, 10), M.skin, 0, 0.32, 0.0));
  const beard = mesh(new THREE.SphereGeometry(0.075, 12, 10), M.fur, 0, 0.27, 0.035); beard.scale.set(1, 1.15, 0.8); santa.add(beard);
  const hat = mesh(new THREE.ConeGeometry(0.07, 0.16, 12), M.red, 0, 0.44, -0.02); hat.rotation.x = -0.5; santa.add(hat);
  const brim = mesh(new THREE.TorusGeometry(0.068, 0.02, 6, 16), M.fur, 0, 0.38, 0); brim.rotation.x = Math.PI / 2; santa.add(brim);
  santa.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), M.fur, 0, 0.47, -0.09));
  santa.add(mesh(new THREE.SphereGeometry(0.012, 6, 4), M.black, -0.025, 0.335, 0.068), mesh(new THREE.SphereGeometry(0.012, 6, 4), M.black, 0.025, 0.335, 0.068));
  // waving arm
  const arm = new THREE.Group(); arm.position.set(0.1, 0.2, 0);
  const sleeve = mesh(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), M.red, 0, 0.08, 0); arm.add(sleeve);
  arm.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M.black, 0, 0.17, 0));
  santa.add(arm);
  const arm2 = mesh(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), M.red, -0.1, 0.18, 0.06); arm2.rotation.x = -1.1; santa.add(arm2);
  g.add(santa);
  // sack of presents
  const sack = mesh(new THREE.SphereGeometry(0.15, 14, 10), M.sack, 0, 0.36, -0.33); sack.scale.set(1, 1.1, 0.9); g.add(sack);
  [[0x1d4fa8, -0.06], [0x2f8a4f, 0.05], [0xd4a017, 0.0]].forEach(([c, x], i) => {
    const b = mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), mat(c), x, 0.5 + i * 0.02, -0.33 + (i - 1) * 0.04); b.rotation.set(0.3 * i, 0.5 * i, 0.2); g.add(b);
  });
  // lantern on the dash
  const lamp = mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.8, 1.2) }), 0, 0.5, 0.42);
  g.add(lamp);
  return { g, arm };
}

function buildReindeer() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 10), M.brown, 0, 0.26, 0); body.rotation.x = Math.PI / 2; g.add(body);
  const belly = mesh(new THREE.SphereGeometry(0.06, 8, 6), M.fur, 0, 0.21, 0.02); belly.scale.set(0.9, 0.6, 1.8); g.add(belly);
  const neck = new THREE.Group(); neck.position.set(0, 0.3, 0.14); g.add(neck);
  const n = mesh(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), M.brown, 0, 0.06, 0.02); n.rotation.x = 0.5; neck.add(n);
  const head = mesh(new THREE.CapsuleGeometry(0.035, 0.07, 4, 8), M.brown, 0, 0.13, 0.08); head.rotation.x = 1.3; neck.add(head);
  neck.add(mesh(new THREE.SphereGeometry(0.018, 6, 4), M.dark, 0, 0.115, 0.14));
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.015, 0.05, 5), M.brown, sx * 0.035, 0.17, 0.05); ear.rotation.z = -sx * 1.0; neck.add(ear);
    // antlers: a main beam with three tines
    const beam = new THREE.Group(); beam.position.set(sx * 0.02, 0.17, 0.06); beam.rotation.set(-0.4, 0, -sx * 0.5); neck.add(beam);
    beam.add(mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.14, 5), M.antler, 0, 0.07, 0));
    for (const [h, a] of [[0.05, 0.9], [0.09, -0.8], [0.12, 0.7]]) { const t = mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.05, 4), M.antler, 0, h, 0); t.rotation.x = a; t.position.z = 0.015 * Math.sign(a); beam.add(t); }
  }
  // harness + bell
  const collar = mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), M.harness, 0, 0.32, 0.12); collar.rotation.x = 1.2; g.add(collar);
  g.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), M.gold, 0, 0.27, 0.15));
  const strap = mesh(new THREE.TorusGeometry(0.075, 0.01, 6, 16), M.harness, 0, 0.26, -0.03); strap.rotation.y = Math.PI / 2; g.add(strap);
  // legs (hinged at the hip)
  const legs = [];
  for (const [x, z, ph] of [[-0.04, 0.1, 0], [0.04, 0.1, Math.PI], [-0.04, -0.1, Math.PI * 0.5], [0.04, -0.1, Math.PI * 1.5]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.24, z); g.add(hip);
    hip.add(mesh(new THREE.CylinderGeometry(0.013, 0.01, 0.22, 6), M.brown, 0, -0.11, 0));
    hip.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), M.dark, 0, -0.225, 0));
    legs.push({ hip, ph });
  }
  const tail = mesh(new THREE.SphereGeometry(0.025, 6, 4), M.fur, 0, 0.3, -0.18); g.add(tail);
  return { g, legs, neck };
}

export function buildSanta({ rooftops, onLand, onBells }) {
  const rig = new THREE.Group();
  rig.scale.setScalar(1.1);
  const { g: sleigh, arm } = buildSleigh();
  rig.add(sleigh);
  const deer = [];
  for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) {
    const d = buildReindeer();
    d.g.position.set(sx * 0.14, 0, 0.95 + k * 0.42);
    rig.add(d.g); deer.push({ ...d, k, sx });
  }
  // reins
  const reinMat = new THREE.LineBasicMaterial({ color: 0x5a0a10 });
  for (const sx of [-1, 1]) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sx * 0.1, 0.45, 0.42), new THREE.Vector3(sx * 0.14, 0.3, 0.95), new THREE.Vector3(sx * 0.14, 0.3, 1.37), new THREE.Vector3(sx * 0.14, 0.3, 1.79)]);
    rig.add(new THREE.Line(geo, reinMat));
  }
  const lanternLight = new THREE.PointLight(0xffc070, 1.6, 2.5, 1.6); lanternLight.position.set(0, 0.6, 0.5); rig.add(lanternLight);
  // never toggle rig.visible: the lantern light would leave/enter the scene and force
  // every material in the diorama to recompile (a big stall + memory spike)
  const setShown = (v) => { for (const ch of rig.children) if (!ch.isLight) ch.visible = v; lanternLight.intensity = v ? 1.6 : 0; };
  setShown(false);

  // sparkle trail
  const N = 360;
  const pos = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  const trailMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aLife; uniform float uScale; varying float vL; void main(){ vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aLife <= 0.0 ? 0.0 : (0.015 + 0.035 * aLife) * uScale / -mv.z; }`,
    fragmentShader: `varying float vL; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r) + 0.5 * smoothstep(0.06, 0.0, abs(d.x)) * smoothstep(0.5, 0.0, abs(d.y)); gl_FragColor = vec4(vec3(1.3, 1.0, 0.5) * a * vL * vL, 1.0); }`,
  });
  const trail = new THREE.Points(geo, trailMat); trail.frustumCulled = false;
  let tNext = 0;
  const emit = (p, spread = 0.05, n = 1) => { for (let k = 0; k < n; k++) { const i = tNext; tNext = (tNext + 1) % N; pos.set([p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * spread, p.z + (Math.random() - 0.5) * spread], i * 3); life[i] = 1; } };

  const group = new THREE.Group(); group.add(rig, trail);

  // ---------- flight planning ----------
  const UP = new THREE.Vector3(0, 1, 0);
  const polar = (a, r, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  let state = 'wait', timer = 18, legs = [], leg = null, visits = 0, landedRoof = null;
  function planFlyover() {
    const a0 = Math.random() * Math.PI * 2, dir = Math.random() < 0.5 ? 1 : -1;
    const pts = [polar(a0, 22, 11), polar(a0 + dir * 0.7, 9, 8.6), polar(a0 + dir * 1.6, 5.6, 9.4), polar(a0 + dir * 2.5, 6.5, 7.8), polar(a0 + dir * 3.3, 10, 8.8), polar(a0 + dir * 3.9, 22, 12)];
    return [{ curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), speed: 3.2, ease: 'none' }];
  }
  function planLanding(roof) {
    const D = roof.dir.clone();
    // arrive from the outside of the diorama
    if (D.dot(roof.pos.clone().setY(0)) < 0) D.negate();
    const back = D.clone().negate();
    const out = roof.pos.clone().setY(0).normalize();
    const R0 = roof.pos.clone().addScaledVector(D, -0.35);
    const a = [R0.clone().addScaledVector(out, 16).add(new THREE.Vector3(0, 9, 0)).addScaledVector(back, 6),
      R0.clone().addScaledVector(back, 6).add(new THREE.Vector3(0, 3.2, 0)),
      R0.clone().addScaledVector(back, 2.2).add(new THREE.Vector3(0, 0.7, 0)),
      R0.clone().addScaledVector(back, 0.6).add(new THREE.Vector3(0, 0.08, 0)),
      R0.clone()];
    const b = [R0.clone(), R0.clone().addScaledVector(D, 1.2).add(new THREE.Vector3(0, 0.25, 0)),
      R0.clone().addScaledVector(D, 4).add(new THREE.Vector3(0, 2.6, 0)),
      R0.clone().addScaledVector(D, 9).add(new THREE.Vector3(0, 7, 0)).addScaledVector(out, 4),
      R0.clone().addScaledVector(out, 20).add(new THREE.Vector3(0, 12, 0))];
    return [
      { curve: new THREE.CatmullRomCurve3(a, false, 'centripetal'), speed: 3.0, ease: 'land' },
      { hold: 7.5, dir: D, at: R0, roof },
      { curve: new THREE.CatmullRomCurve3(b, false, 'centripetal'), speed: 2.6, ease: 'takeoff' },
    ];
  }
  function startLeg() {
    leg = legs.shift();
    if (!leg) { state = 'wait'; timer = 40 + Math.random() * 55; setShown(false); return; }
    leg.t = 0;
    if (leg.curve) leg.dur = leg.curve.getLength() / leg.speed * (leg.ease === 'none' ? 1 : 1.35);
    if (leg.hold) { landedRoof = leg.roof; onLand?.(leg.roof); }
  }
  const tan = new THREE.Vector3(), prevTan = new THREE.Vector3(0, 0, 1), look = new THREE.Vector3(), p = new THREE.Vector3();
  let bank = 0, bellT = 0, time = 0;
  function update(dt) {
    time += dt;
    if (state === 'wait') {
      timer -= dt;
      if (timer <= 0) {
        visits++;
        const land = rooftops.length && (visits % 3 === 2);
        legs = land ? planLanding(rooftops[Math.floor(Math.random() * rooftops.length)]) : planFlyover();
        state = 'fly'; setShown(true); startLeg();
        onBells?.();
      }
    }
    if (state === 'fly' && leg) {
      leg.t += dt;
      let flying = true;
      if (leg.curve) {
        let k = Math.min(1, leg.t / leg.dur);
        if (leg.ease === 'land') k = 1 - Math.pow(1 - k, 2.2);
        if (leg.ease === 'takeoff') k = Math.pow(k, 1.8);
        leg.curve.getPointAt(k, p);
        leg.curve.getTangentAt(Math.min(0.999, Math.max(0.001, k)), tan);
        rig.position.copy(p);
        // keep the sleigh level-ish: blend tangent toward horizontal
        const flat = tan.clone(); flat.y *= 0.45; flat.normalize();
        look.copy(p).add(flat);
        rig.up.copy(UP);
        rig.lookAt(look);
        // bank into turns
        const turn = prevTan.x * tan.z - prevTan.z * tan.x;
        bank += (THREE.MathUtils.clamp(-turn / Math.max(dt, 1e-3) * 0.35, -0.6, 0.6) - bank) * Math.min(1, dt * 3);
        prevTan.copy(tan);
        rig.rotateZ(bank);
        if (leg.ease === 'land' && k > 0.97) flying = false;
        if (Math.random() < 0.7) emit(rig.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.05, -0.45)), 0.08, 1);
        if (leg.t >= leg.dur) startLeg();
      } else if (leg.hold) {
        flying = false;
        bank *= 0.9;
        if (leg.t > 1.2 && leg.t < 1.25 && leg.roof.chimney) for (let i = 0; i < 30; i++) emit(leg.roof.chimney.clone().add(new THREE.Vector3(0, Math.random() * 0.8, 0)), 0.15, 1);
        if (leg.t >= leg.hold) { onBells?.(); startLeg(); }
      }
      // animate the team
      for (const d of deer) {
        for (const l of d.legs) l.hip.rotation.x = flying ? Math.sin(time * 11 + l.ph + d.k) * 0.7 : Math.sin(time * 1.5 + l.ph) * 0.05;
        d.g.position.y = flying ? Math.sin(time * 11 + d.k * 1.3) * 0.03 + (d.k + 1) * 0.04 : 0;
        d.neck.rotation.x = flying ? -0.2 + Math.sin(time * 11 + d.k) * 0.08 : 0.25 + Math.max(0, Math.sin(time * 0.7 + d.k * 2 + d.sx)) * 0.5;
      }
      arm.rotation.z = -0.4 - Math.abs(Math.sin(time * 5)) * (flying ? 0.5 : 1.1);
      bellT -= dt;
      if (flying && bellT <= 0) { bellT = 2.2; onBells?.(true); }
    }
    for (let i = 0; i < N; i++) if (life[i] > 0) { life[i] -= dt * 0.55; pos[i * 3 + 1] -= dt * 0.15; }
    geo.attributes.position.needsUpdate = true; geo.attributes.aLife.needsUpdate = true;
  }
  return {
    group, update,
    setScale: (k) => { trailMat.uniforms.uScale.value = k; },
    summon: (landing = false) => { timer = 0; visits = landing ? 1 : 0; state = 'wait'; },
    get state() { return state; }, rig,
    setShown,
  };
}
