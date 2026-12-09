// Snowy hill + railway cuts + village pads, on a turned walnut plinth.
import * as THREE from 'three';
import { WORLD, hillNatural, fbm, smoothstep } from './world.js';
const SC = WORLD.scale;
import { snowify } from './snowmat.js';

// Spatial hash of route samples so each terrain vertex finds its nearest rail fast.
function makeGrid(pts, cell) {
  const map = new Map();
  pts.forEach((p, i) => {
    const k = Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell);
    let a = map.get(k); if (!a) map.set(k, (a = [])); a.push(i);
  });
  return { map, cell };
}
function nearest(grid, pts, x, z, reach, pred) {
  const { map, cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell), n = Math.ceil(reach / cell);
  let best = -1, bd = reach * reach;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const a = map.get((cx + i) + ',' + (cz + j)); if (!a) continue;
    for (const k of a) {
      const p = pts[k]; if (!pred(p)) continue;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
  }
  return best < 0 ? null : { i: best, d: Math.sqrt(bd) };
}

function forNear(grid, pts, x, z, reach, pred, fn) {
  const { map, cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell), n = Math.ceil(reach / cell);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const a = map.get((cx + i) + ',' + (cz + j)); if (!a) continue;
    for (let q = 0; q < a.length; q += 2) {
      const p = pts[a[q]]; if (!pred(p)) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < reach) fn(p, d);
    }
  }
}

export function makeHeightField(route, pads) {
  const pts = route.pts;
  const grid = makeGrid(pts, 0.5);
  const N = pts.length;
  const portalSet = new Map(); // sample index -> direction (+1 = tunnel lies forward)
  portalSet.set(route.portalIn - 1, +1);
  portalSet.set(route.portalOut + 1, -1);
  const isSurf = (p) => !p.tunnel, isTun = (p) => p.tunnel;

  let lastLock = 0;
  function height(x, z) {
    lastLock = 0;
    let bedCore = 0, surfD = 99;
    let h = hillNatural(x, z);
    // house / feature pads
    for (const pd of pads) {
      const d = Math.hypot(x - pd.x, z - pd.z);
      if (d < pd.r + 0.8) h = h + (pd.y - h) * (1 - smoothstep(pd.r, pd.r + 0.8, d));
    }
    // visible railway: cut a bed into the hill, or raise an embankment
    const s = nearest(grid, pts, x, z, 1.9, isSurf);
    if (s) {
      const p = pts[s.i];
      const bed = p.y - 0.075;
      let steep = 0.95;
      for (const [pi] of portalSet) { const k = Math.abs(s.i - pi); if (k < 40) steep = Math.min(steep, 0.4 + 0.55 * (k / 40)); }
      const bank = Math.min(1.1, 0.22 + Math.abs(h - bed) * steep);
      let w = 1 - smoothstep(0.27 * SC, 0.27 * SC + bank, s.d);
      let att = 1;
      // near a tunnel mouth, don't carve a notch into the hill behind the portal
      for (const [pi, dir] of portalSet) {
        if (Math.abs(s.i - pi) < 30) {
          const q = pts[pi], q2 = pts[(pi + dir + N) % N];
          const tx = q2.x - q.x, tz = q2.z - q.z, tl = Math.hypot(tx, tz) || 1;
          const along = ((x - q.x) * tx + (z - q.z) * tz) / tl;
          att *= 1 - smoothstep(0.06 * SC, 0.2 * SC, along);
        }
      }
      w *= att;
      h = h + (bed - h) * w;
      lastLock = smoothstep(0.6, 0.95, w);
      bedCore = (1 - smoothstep(0.27 * SC, 0.27 * SC + 0.35, s.d)) * att;
      surfD = s.d;
    }
    // tunnel roof: never let a cutting (or the hill) sag onto a buried rail,
    // except right on the bed of a track that crosses over it
    // (the helix passes under itself, so use the highest buried rail nearby, not the nearest)
    let tunD = 99, best = h;
    forNear(grid, pts, x, z, 1.6, isTun, (p, d) => {
      if (d < tunD) tunD = d;
      const roof = p.y + 0.66 * SC + 0.05;
      const w = 1 - smoothstep(0.36 * SC, 0.95 * SC, d);
      if (roof > h) best = Math.max(best, h + (roof - h) * w);
    });
    if (best > h) {
      const core = tunD < surfD - 0.1 ? 0 : bedCore;
      h = h + (best - h) * (1 - core);
      if (1 - core > 0.2) lastLock = 0;
    }
    return h;
  }
  height.lock = () => lastLock;
  return height;
}

function rockAndEarthColor(x, z, slope, h) {
  const n = fbm(x * 1.3, z * 1.3, 3) * 0.5 + 0.5;
  const n2 = fbm(x * 5.1 + 7, z * 5.1 - 3, 2) * 0.5 + 0.5;
  // earth / frosty grass on gentle ground, grey-brown rock on steep faces
  const grass = [0.10 + 0.05 * n, 0.14 + 0.06 * n, 0.08 + 0.03 * n2];
  const earth = [0.20 + 0.06 * n2, 0.15 + 0.04 * n2, 0.11 + 0.03 * n];
  const rock = [0.30 + 0.12 * n2, 0.29 + 0.10 * n2, 0.30 + 0.09 * n2];
  const g = smoothstep(0.25, 0.75, n);
  let c = [grass[0] * g + earth[0] * (1 - g), grass[1] * g + earth[1] * (1 - g), grass[2] * g + earth[2] * (1 - g)];
  const r = smoothstep(0.35, 0.6, slope + (n2 - 0.5) * 0.25);
  return [c[0] * (1 - r) + rock[0] * r, c[1] * (1 - r) + rock[1] * r, c[2] * (1 - r) + rock[2] * r];
}

export function buildTerrain(height, quality, portals = []) {
  const RINGS = quality === 'low' ? 110 : 160;
  const SEG = quality === 'low' ? 380 : 560;
  const R = WORLD.radius;
  const pos = [], idx = [], lock = [];
  pos.push(0, height(0, 0), 0); lock.push(1);
  for (let i = 1; i <= RINGS; i++) {
    // denser rings near the middle where the tree loop and knoll live
    const f = i / RINGS;
    const r = R * (0.55 * f + 0.45 * f * f) / 1.0;
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2 + (i % 2) * (Math.PI / SEG);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, height(x, z), z);
      lock.push(i === RINGS ? 1 : height.lock());
    }
  }
  // relax the jagged sawtooth where steep cut walls cross the grid,
  // leaving the railway bed itself untouched
  const V = (i, j) => 1 + (i - 1) * SEG + ((j % SEG) + SEG) % SEG;
  for (let pass = 0; pass < 3; pass++) {
    const hy = new Float32Array(pos.length / 3);
    for (let v = 0; v < hy.length; v++) hy[v] = pos[v * 3 + 1];
    for (let i = 2; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      const v = V(i, j);
      const avg = (hy[V(i, j - 1)] + hy[V(i, j + 1)] + hy[V(i - 1, j)] + hy[V(i + 1, j)] + hy[V(i - 1, j + (i % 2 ? 1 : -1))] + hy[V(i + 1, j + (i % 2 ? 1 : -1))]) / 6;
      pos[v * 3 + 1] = hy[v] + (avg - hy[v]) * 0.55 * (1 - lock[v]);
    }
  }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
  for (let i = 1; i < RINGS; i++) {
    const a0 = 1 + (i - 1) * SEG, a1 = 1 + i * SEG;
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      idx.push(a0 + j, a0 + j1, a1 + j);
      idx.push(a0 + j1, a1 + j1, a1 + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const col = new Float32Array(pos.length);
  for (let v = 0; v < pos.length / 3; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const c = rockAndEarthColor(x, z, 1 - nrm.getY(v), y);
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // punch the tunnel mouths out of the heightfield (it can't do overhangs)
  const extra = {
    key: 'portal',
    uniforms: { uPortP: { value: portals.map((p) => p.p) }, uPortT: { value: portals.map((p) => p.t) } },
    head: 'uniform vec3 uPortP[2]; uniform vec3 uPortT[2];\n',
    body: `for (int k = 0; k < 2; k++) {
        vec3 d = vSnowWPos - uPortP[k]; vec3 T = uPortT[k];
        vec3 S = normalize(cross(T, vec3(0.0, 1.0, 0.0)));
        float al = dot(d, T), sd = abs(dot(d, S));
        if (al > -0.09 && al < 0.9 && sd < ${(0.245 * SC).toFixed(3)} && d.y < ${(0.585 * SC).toFixed(3)} && d.y > -0.2) discard;
      }
      `,
    rock: true,
  };
  const mat = snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { amount: 1, bias: 0.02, extra: portals.length ? extra : null });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = true;
  mesh.name = 'terrain';

  // the cut edge of the snow layer, like a slice of cake
  const edgeY = [];
  for (let j = 0; j <= SEG; j++) {
    const a = (j / SEG) * Math.PI * 2 + (RINGS % 2) * (Math.PI / SEG);
    edgeY.push(height(Math.cos(a) * R, Math.sin(a) * R));
  }
  const skirt = new THREE.CylinderGeometry(R, R, 1, SEG, 6, true);
  const sp = skirt.attributes.position;
  for (let v = 0; v < sp.count; v++) {
    const x = sp.getX(v), z = sp.getZ(v);
    let a = Math.atan2(z, x); if (a < 0) a += Math.PI * 2;
    const top = edgeY[Math.round((a / (Math.PI * 2)) * SEG) % SEG];
    const t = sp.getY(v) + 0.5;                 // 0 bottom .. 1 top
    sp.setY(v, -0.32 + (top + 0.32) * t);
  }
  skirt.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(skirt, new THREE.MeshStandardMaterial({ map: snowEdgeTexture(), roughness: 0.8, color: 0xe8eefc }));
  skirtMesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh, skirtMesh, buildPlinth());
  return { group, mesh };
}

function snowEdgeTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.55, '#e3ebfa'); grd.addColorStop(1, '#b9c6e2');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 64);
  // faint compacted layers
  for (let k = 0; k < 7; k++) {
    g.strokeStyle = `rgba(150,170,210,${0.12 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random() * 1.5;
    g.beginPath(); const y0 = 14 + k * 7;
    for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.013 + k) * 2.5 + Math.sin(x * 0.05 + k * 3) * 1.2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1);
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a1f12'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 256, w = 0.6 + Math.random() * 2.2;
    g.strokeStyle = Math.random() < 0.5 ? `rgba(20,8,3,${0.25 + Math.random() * 0.35})` : `rgba(120,64,30,${0.12 + Math.random() * 0.2})`;
    g.lineWidth = w; g.beginPath();
    const ph = Math.random() * 10, amp = 1 + Math.random() * 5;
    for (let x = 0; x <= 2048; x += 24) g.lineTo(x, y + Math.sin(x * 0.004 + ph) * amp + Math.sin(x * 0.017 + ph * 2) * amp * 0.3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  t.anisotropy = 8;
  return t;
}

function buildPlinth() {
  const R = WORLD.radius;
  // ogee-moulded turned base, profile from the top lip down
  const prof = [
    [R + 0.02, -0.30], [R + 0.16, -0.32], [R + 0.2, -0.38], [R + 0.16, -0.44], [R + 0.2, -0.5],
    [R + 0.34, -0.56], [R + 0.44, -0.7], [R + 0.46, -1.35], [R + 0.56, -1.42], [R + 0.66, -1.55],
    [R + 0.7, -1.75], [R + 0.62, -1.82], [R + 0.4, -1.86], [0, -1.86],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof.reverse(), 220);
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture(), roughness: 0.38, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  const mesh = new THREE.Mesh(geo, wood);
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  // brass trim ring
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.2, 0.035, 10, 240), brass);
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.5;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(R + 0.565, 0.03, 10, 240), brass);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = -1.42;
  g.add(ring, ring2);
  return g;
}

// Brass nameplate on the front of the plinth.
export function buildPlaque(angle) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 192);
  grd.addColorStop(0, '#f6d27a'); grd.addColorStop(0.5, '#c8923a'); grd.addColorStop(1, '#8e5f1d');
  g.fillStyle = grd; g.beginPath(); g.roundRect(4, 4, 1016, 184, 30); g.fill();
  g.strokeStyle = '#5a3a0c'; g.lineWidth = 6; g.beginPath(); g.roundRect(22, 22, 980, 148, 20); g.stroke();
  g.font = "700 104px 'Mountains of Christmas', 'Andika', serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,240,200,.55)'; g.fillText('Sight Word Village', 513, 101);
  g.fillStyle = '#4a2c06'; g.fillText('Sight Word Village', 512, 98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64),
    new THREE.MeshStandardMaterial({ map: t, metalness: 0.85, roughness: 0.32, transparent: true }));
  const r = WORLD.radius + 0.47;
  m.position.set(Math.cos(angle) * r, -1.02, -Math.sin(angle) * r);
  m.rotation.y = angle + Math.PI / 2;
  return m;
}
