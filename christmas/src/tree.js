// The great tree on the hilltop: needle fronds, beaded garland, mirror baubles,
// a few hundred animated bulbs and a star.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowify } from './snowmat.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function frondTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = rng(7);
  g.lineCap = 'round';
  const stem = (x0, y0, len, ang, depth, wid) => {
    const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
    g.strokeStyle = '#3b2a17'; g.lineWidth = wid; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    // needles along the stem
    const n = Math.floor(len / 3.2);
    for (let i = 0; i < n; i++) {
      const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      const nl = (depth === 0 ? 30 : 20) * (1 - t * 0.55) * (0.75 + r() * 0.5);
      for (const side of [-1, 1]) {
        const a = ang + side * (0.75 + r() * 0.35);
        const gr = 60 + r() * 60 | 0, gg = 110 + r() * 70 | 0, gb = 55 + r() * 40 | 0;
        g.strokeStyle = `rgb(${gr * 0.35 | 0},${gg * 0.62 | 0},${gb * 0.45 | 0})`;
        g.lineWidth = 2.2 + r() * 1.4;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * nl, py + Math.sin(a) * nl); g.stroke();
      }
    }
    if (depth < 1) {
      for (let k = 1; k < 5; k++) {
        const t = k / 5.2;
        const bx = x0 + (x1 - x0) * t, by = y0 + (y1 - y0) * t;
        for (const side of [-1, 1]) stem(bx, by, len * (0.42 - t * 0.22) * (0.8 + r() * 0.3), ang + side * (0.55 + r() * 0.2), depth + 1, wid * 0.55);
      }
    }
  };
  stem(6, H / 2, W - 30, 0, 0, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// One branch = three frond cards fanned around its axis (+x), drooping, with
// normals bent upward so the whole tree shades softly and catches snow on top.
function branchGeometry() {
  const parts = [];
  for (const roll of [0, 0.9, -0.9]) {
    const p = new THREE.PlaneGeometry(1, 0.5, 6, 1);
    p.rotateX(-Math.PI / 2);
    p.translate(0.5, 0, 0);
    // droop: y falls off quadratically along x
    const pos = p.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setY(i, pos.getY(i) - 0.16 * x * x); }
    p.rotateX(roll);
    const n = p.attributes.normal;
    for (let i = 0; i < n.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const v = new THREE.Vector3(x * 0.45, 1, z * 1.2).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    parts.push(p);
  }
  return mergeGeometries(parts);
}

export function buildTree(baseY, opts = {}) {
  const H = 7.2, RB = 1.85;
  const group = new THREE.Group();
  group.position.y = baseY;
  const r = rng(42);
  const radiusAt = (f) => RB * Math.pow(1 - f, 1.02) + 0.06;

  // dark core so you never see through the fronds
  const core = new THREE.Mesh(new THREE.ConeGeometry(RB * 0.78, H * 0.98, 40, 12),
    snowify(new THREE.MeshStandardMaterial({ color: 0x0b2412, roughness: 1 }), { amount: 0.35 }));
  core.position.y = 0.45 + H * 0.49; core.castShadow = true; core.receiveShadow = true;
  group.add(core);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.8, 14), new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.9 }));
  trunk.position.y = 0.4; trunk.castShadow = true;
  group.add(trunk);
  // tree skirt: red velvet with white fur trim
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.05, 48), new THREE.MeshStandardMaterial({ color: 0x8a0f1a, roughness: 0.85 }));
  skirt.position.y = 0.03; skirt.receiveShadow = true;
  const fur = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.06, 10, 64), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1 }));
  fur.rotation.x = Math.PI / 2; fur.position.y = 0.05;
  group.add(skirt, fur);

  // ----- branches -----
  const frondMat = snowify(new THREE.MeshStandardMaterial({
    map: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, color: 0xffffff,
    alphaToCoverage: !!opts.msaa,
  }), { amount: 0.75, bias: -0.04, glitter: true });
  const bgeo = branchGeometry();
  const mats = [];
  const tips = [];
  const LEVELS = 44;
  for (let k = 0; k < LEVELS; k++) {
    const f = k / LEVELS;
    const y = 0.55 + f * (H - 0.75);
    const rad = radiusAt(f);
    const n = Math.max(5, Math.round(7 + 22 * (1 - f)));
    const off = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.25;
      const len = rad * (1.02 + r() * 0.18);
      const droop = 0.18 + 0.28 * (1 - f) + r() * 0.1;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.4 - 0.2, a, -droop, 'YXZ'));
      const sc = new THREE.Vector3(len, 1, len * (0.75 + r() * 0.35) * 0.9);
      m.compose(new THREE.Vector3(0, y, 0), q, sc);
      mats.push(m);
      tips.push({ a, y: y - 0.16 * len - Math.sin(droop) * len, rad: len * Math.cos(droop) * 0.98, f });
    }
  }
  // a second, shorter layer to fill the interior
  for (let k = 0; k < 34; k++) {
    const f = (k + 0.5) / 34;
    const y = 0.6 + f * (H - 0.9);
    const rad = radiusAt(f) * 0.72;
    const n = Math.round(5 + 12 * (1 - f));
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, -0.25 - r() * 0.2, 'YXZ'));
      m.compose(new THREE.Vector3(0, y, 0), q, new THREE.Vector3(rad, 1, rad * 0.8));
      mats.push(m);
    }
  }
  const branches = new THREE.InstancedMesh(bgeo, frondMat, mats.length);
  const tint = new THREE.Color();
  mats.forEach((m, i) => {
    branches.setMatrixAt(i, m);
    tint.setHSL(0.30 + r() * 0.06, 0.35 + r() * 0.2, 0.42 + r() * 0.22);
    branches.setColorAt(i, tint);
  });
  branches.castShadow = true; branches.receiveShadow = true;
  group.add(branches);

  // ----- beaded garland: gold beads draped between swags -----
  const beadPts = [];
  const turns = 4.3;
  const swags = 46;
  for (let s = 0; s < swags; s++) {
    const t0 = s / swags, t1 = (s + 1) / swags;
    for (let b = 0; b < 16; b++) {
      const u = b / 16, t = t0 + (t1 - t0) * u;
      const f = 0.06 + t * 0.86;
      const a = t * turns * Math.PI * 2;
      const rad = radiusAt(f) * 0.93 + 0.03;
      const sag = Math.sin(u * Math.PI) * 0.16 * (1 - f * 0.5);
      beadPts.push(new THREE.Vector3(Math.cos(a) * rad, 0.5 + f * (H - 0.75) - sag - 0.12, Math.sin(a) * rad));
    }
  }
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc95a, metalness: 1, roughness: 0.18 });
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 8, 6), gold, beadPts.length);
  beadPts.forEach((p, i) => beads.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  group.add(beads);

  // ----- ornaments -----
  const ornCols = [0xc8102e, 0xd4a017, 0xb8c4d6, 0x1d4fa8, 0x0f7a3a, 0xb0166a];
  const orn = [];
  for (let i = 0; i < 120; i++) {
    const tip = tips[Math.floor(r() * tips.length)];
    if (tip.f > 0.92) continue;
    const a = tip.a + (r() - 0.5) * 0.1;
    const rad = tip.rad * (0.8 + r() * 0.1);
    orn.push({ p: new THREE.Vector3(Math.cos(a) * rad, tip.y - 0.02, -Math.sin(a) * rad), s: 0.06 + r() * 0.05 * (1 - tip.f * 0.6), c: ornCols[Math.floor(r() * ornCols.length)] });
  }
  const ornMat = new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.12, color: 0xffffff });
  const ornaments = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), ornMat, orn.length);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd8c08a, metalness: 1, roughness: 0.3 });
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.25, 0.35, 8), capMat, orn.length);
  orn.forEach((o, i) => {
    ornaments.setMatrixAt(i, new THREE.Matrix4().compose(o.p, new THREE.Quaternion(), new THREE.Vector3(o.s, o.s, o.s)));
    ornaments.setColorAt(i, new THREE.Color(o.c));
    caps.setMatrixAt(i, new THREE.Matrix4().compose(o.p.clone().add(new THREE.Vector3(0, o.s * 1.05, 0)), new THREE.Quaternion(), new THREE.Vector3(o.s, o.s, o.s)));
  });
  ornaments.castShadow = true;
  group.add(ornaments, caps);

  // ----- bulbs -----
  const bulbs = [];
  const BULB_TURNS = 6.5, NB = 300;
  for (let i = 0; i < NB; i++) {
    const t = i / NB;
    const f = 0.03 + t * 0.9;
    const a = -t * BULB_TURNS * Math.PI * 2;
    const rad = radiusAt(f) * 0.97 + 0.02;
    bulbs.push({ p: new THREE.Vector3(Math.cos(a) * rad, 0.48 + f * (H - 0.75) - 0.1, Math.sin(a) * rad), t, f, k: i % 5, ph: r() });
  }
  // extra lights tucked on branch tips
  for (let i = 0; i < 80; i++) {
    const tip = tips[Math.floor(r() * tips.length)];
    bulbs.push({ p: new THREE.Vector3(Math.cos(tip.a) * tip.rad * 0.96, tip.y + 0.02, -Math.sin(tip.a) * tip.rad * 0.96), t: tip.f, f: tip.f, k: Math.floor(r() * 5), ph: r() });
  }
  const palette = [new THREE.Color(1.0, 0.18, 0.12), new THREE.Color(0.15, 1.0, 0.3), new THREE.Color(0.2, 0.45, 1.0), new THREE.Color(1.0, 0.72, 0.18), new THREE.Color(1.0, 0.85, 0.6)];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
  const bulbGeo = new THREE.SphereGeometry(0.036, 10, 8); bulbGeo.scale(1, 1.35, 1);
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  bulbs.forEach((b, i) => { bulbMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(b.p.x, b.p.y, b.p.z)); bulbMesh.setColorAt(i, palette[b.k]); });
  group.add(bulbMesh);

  // ----- star -----
  const star = buildStar();
  star.position.y = 0.45 + H + 0.22;
  group.add(star);
  const starLight = new THREE.PointLight(0xffd58a, 6, 7, 1.6);
  starLight.position.y = 0.45 + H;
  group.add(starLight);
  // warm spill from the lights onto the snowy hilltop
  const glow = new THREE.PointLight(0xffb070, 10, 7.5, 1.4);
  glow.position.set(0, 1.6, 0);
  group.add(glow);

  // ----- light show -----
  const col = new THREE.Color();
  const gold2 = new THREE.Color(1.0, 0.75, 0.3);
  const MODES = ['twinkle', 'chase', 'rainbow', 'sparkle', 'gold'];
  let modeIdx = 0, modeT = 0, prevMode = 'twinkle', blend = 1;
  let celebrate = 0;
  function bulbColor(mode, b, t, out) {
    let base = palette[b.k], v = 1;
    switch (mode) {
      case 'twinkle': v = 0.55 + 0.45 * Math.sin(t * (1.3 + b.ph * 2.5) + b.ph * 40); v = v * v; break;
      case 'chase': {
        const w = (b.t * 22 - t * 2.2) % 1; const x = w < 0 ? w + 1 : w;
        v = 0.12 + Math.pow(Math.max(0, 1 - x * 2.2), 2) * 1.3; break;
      }
      case 'rainbow': {
        out.setHSL(((b.f * 1.2 - t * 0.12) % 1 + 1) % 1, 1, 0.55); out.multiplyScalar(1.15); return out;
      }
      case 'sparkle': v = 0.25 + (Math.sin(t * 9 + b.ph * 900) > 0.93 ? 2.2 : 0); base = palette[4]; break;
      case 'gold': v = 0.6 + 0.4 * Math.sin(t * 2.2 - b.f * 7); base = gold2; break;
    }
    return out.copy(base).multiplyScalar(v);
  }
  const ca = new THREE.Color(), cb = new THREE.Color();
  function update(dt, t) {
    modeT += dt;
    if (modeT > 14) { modeT = 0; prevMode = MODES[modeIdx]; modeIdx = (modeIdx + 1) % MODES.length; blend = 0; }
    blend = Math.min(1, blend + dt / 1.5);
    const mode = MODES[modeIdx];
    celebrate = Math.max(0, celebrate - dt);
    const boost = 3.2 + Math.min(celebrate, 1) * 1.2;
    let sum = 0;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      if (celebrate > 0) {
        ca.setHSL(((b.f * 3 + t * 1.5 + b.ph) % 1), 1, 0.6);
      } else {
        bulbColor(mode, b, t, ca);
        if (blend < 1) { bulbColor(prevMode, b, t, cb); ca.lerp(cb, 1 - blend); }
      }
      sum += ca.r + ca.g + ca.b;
      col.copy(ca).multiplyScalar(boost);
      bulbMesh.setColorAt(i, col);
    }
    bulbMesh.instanceColor.needsUpdate = true;
    glow.intensity = 4 + 9 * (sum / bulbs.length / 1.6) + Math.min(celebrate, 1) * 4;
    star.rotation.y = t * 0.5;
    const rays = star.userData.raysSprite;
    rays.material.rotation = t * 0.12;
    rays.material.opacity = Math.min(1, 0.75 + 0.25 * Math.sin(t * 1.7) + Math.min(celebrate, 1) * 0.2);
    const s = 1 + Math.min(celebrate, 1) * 0.2 + 0.04 * Math.sin(t * 2.3);
    star.scale.setScalar(s);
    starLight.intensity = 5 + 2 * Math.sin(t * 1.7) + Math.min(celebrate, 1) * 5;
  }
  return { group, update, celebrate: (d = 4) => { celebrate = d; }, height: H, radiusAt };
}

function buildStar() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? 0.17 : 0.42;
    i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 3 });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffb43a, emissiveIntensity: 2.6, metalness: 0.6, roughness: 0.25 });
  const m = new THREE.Mesh(geo, mat);
  const g = new THREE.Group();
  g.add(m);
  // light rays: a camera-facing sprite
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  grd.addColorStop(0, 'rgba(255,240,200,1)'); grd.addColorStop(0.12, 'rgba(255,210,120,.65)'); grd.addColorStop(0.4, 'rgba(255,170,60,.12)'); grd.addColorStop(1, 'rgba(255,150,40,0)');
  x.fillStyle = grd; x.fillRect(0, 0, 512, 512);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, L = i % 2 ? 150 : 250;
    const gr = x.createLinearGradient(256, 256, 256 + Math.cos(a) * L, 256 + Math.sin(a) * L);
    gr.addColorStop(0, 'rgba(255,230,170,.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    x.strokeStyle = gr; x.lineWidth = i % 2 ? 3 : 6;
    x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + Math.cos(a) * L, 256 + Math.sin(a) * L); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffe2a8 }));
  rays.scale.set(2.6, 2.6, 1);
  g.add(rays);
  g.userData.raysSprite = rays;
  return g;
}
