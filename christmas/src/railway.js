// Track, tunnel portals and the Christmas train.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowify } from './snowmat.js';
import { WORLD } from './world.js';
const S = WORLD.scale;

const UP = new THREE.Vector3(0, 1, 0);

export function makeRouteSampler(route) {
  const pts = route.pts, N = pts.length, L = route.length, step = L / N;
  const P = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const T = P.map((_, i) => new THREE.Vector3().subVectors(P[(i + 1) % N], P[(i - 1 + N) % N]).normalize());
  const wrap = (s) => ((s % L) + L) % L;
  function at(s, out = new THREE.Vector3()) {
    s = wrap(s);
    const f = s / step, i = Math.floor(f) % N, k = f - Math.floor(f);
    return out.copy(P[i]).lerp(P[(i + 1) % N], k);
  }
  const idx = (s) => Math.floor(wrap(s) / step) % N;
  return { P, T, N, L, step, at, idx, wrap, tunnel: (s) => pts[idx(s)].tunnel };
}

function frameAt(R, i) {
  const t = R.T[i];
  const side = new THREE.Vector3().crossVectors(t, UP).normalize();
  const up = new THREE.Vector3().crossVectors(side, t).normalize();
  return { t, side, up };
}

// sweep a 2D profile (in side/up coords) along a run of samples
function sweep(R, from, to, profile, closed = false) {
  const pos = [], idx = [];
  const n = profile.length;
  let rows = 0;
  for (let k = from; k <= to; k++) {
    const i = ((k % R.N) + R.N) % R.N;
    const { side, up } = frameAt(R, i);
    const p = R.P[i];
    for (const [sx, sy] of profile) pos.push(p.x + side.x * sx + up.x * sy, p.y + side.y * sx + up.y * sy, p.z + side.z * sx + up.z * sy);
    rows++;
  }
  const seg = closed ? n : n - 1;
  for (let r = 0; r < rows - 1; r++) for (let j = 0; j < seg; j++) {
    const a = r * n + j, b = r * n + ((j + 1) % n), c = (r + 1) * n + j, d = (r + 1) * n + ((j + 1) % n);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// contiguous visible runs, each extended a little way into the tunnels
function visibleRuns(route, extend) {
  const pts = route.pts, N = pts.length;
  const runs = [];
  // rotate start to a tunnel sample so runs don't wrap
  let start = pts.findIndex((p) => p.tunnel);
  let cur = null;
  for (let k = 0; k < N; k++) {
    const i = (start + k) % N;
    if (!pts[i].tunnel) { if (!cur) cur = { from: start + k }; cur.to = start + k; }
    else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  return runs.map((r) => ({ from: r.from - extend, to: r.to + extend }));
}

function stoneTexture(rows = 6, cols = 5, base = '#6d6862') {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2724'; g.fillRect(0, 0, 256, 256);
  const h = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const w = 256 / cols, off = (r % 2) * w / 2;
    for (let k = -1; k <= cols; k++) {
      const x = k * w + off;
      const l = 0.75 + Math.random() * 0.4;
      const col = new THREE.Color(base).multiplyScalar(l);
      g.fillStyle = '#' + col.getHexString();
      g.beginPath(); g.roundRect(x + 3, r * h + 3, w - 6, h - 6, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 5, r * h + 5, w - 12, 4);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function wreath(scale = 1) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09 * scale, 0.035 * scale, 8, 20), new THREE.MeshStandardMaterial({ color: 0x0f4a22, roughness: 0.9 }));
  g.add(ring);
  const berryMat = new THREE.MeshStandardMaterial({ color: 0xd0101c, emissive: 0x400000, roughness: 0.4 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.013 * scale, 6, 4), berryMat);
    b.position.set(Math.cos(a) * 0.09 * scale, Math.sin(a) * 0.09 * scale, 0.03 * scale); g.add(b);
  }
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.03 * scale, 8, 6), new THREE.MeshStandardMaterial({ color: 0xc00818, roughness: 0.5 }));
  bow.scale.set(1.6, 0.8, 0.6); bow.position.set(0, -0.09 * scale, 0.035 * scale); g.add(bow);
  return g;
}

function buildPortal(R, i, dir) {
  // dir +1: tunnel lies ahead (+t), facade faces -t
  const { t } = frameAt(R, i);
  const p = R.P[i];
  const g = new THREE.Group();
  const face = t.clone().multiplyScalar(-dir);
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.3); shape.lineTo(0.5, -0.3); shape.lineTo(0.4, 0.8); shape.lineTo(-0.4, 0.8); shape.lineTo(-0.5, -0.3);
  const hole = new THREE.Path();
  hole.moveTo(-0.23, -0.05); hole.lineTo(0.23, -0.05); hole.lineTo(0.23, 0.33); hole.absarc(0, 0.33, 0.23, 0, Math.PI, false); hole.lineTo(-0.23, -0.05);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
  geo.translate(0, 0, -0.34);
  const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 1.2, uv.getY(k) * 1.2);
  const stone = snowify(new THREE.MeshStandardMaterial({ map: stoneTexture(6, 5, '#7a746c'), roughness: 0.9 }), { amount: 0.9 });
  const wall = new THREE.Mesh(geo, stone); wall.castShadow = true; wall.receiveShadow = true;
  g.add(wall);
  // voussoir ring + keystone
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.045, 4, 11, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8f897f, roughness: 0.9, flatShading: true }));
  ring.position.set(0, 0.33, 0.03); ring.scale.z = 0.6; g.add(ring);
  const key = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.09), ring.material); key.position.set(0, 0.6, 0.04); g.add(key);
  // snow cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.44, 4, 1, 2), new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.7 }));
  const cp = cap.geometry.attributes.position;
  for (let k = 0; k < cp.count; k++) if (cp.getY(k) > 0) cp.setY(k, cp.getY(k) + 0.03 * Math.cos(cp.getX(k) * 2));
  cap.geometry.computeVertexNormals();
  cap.position.set(0, 0.83, -0.15); g.add(cap);
  const w = wreath(1.1); w.position.set(0, 0.68, 0.05); g.add(w);
  // dark interior mouth so you never see out the back
  g.scale.setScalar(S);
  g.position.copy(p).addScaledVector(face, 0.04 * S);
  g.lookAt(g.position.clone().add(face));
  return g;
}

function tunnelLining(R, from, to, capAt) {
  const prof = [];
  for (let k = 0; k <= 12; k++) { const a = Math.PI * (k / 12); prof.push([Math.cos(a) * 0.235 * S, (0.33 + Math.sin(a) * 0.235) * S]); }
  prof.unshift([0.235 * S, -0.04]); prof.push([-0.235 * S, -0.04]);
  const g = sweep(R, from, to, prof.reverse());
  const uv = g.attributes.uv || new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2);
  const n = prof.length;
  for (let k = 0; k < g.attributes.position.count; k++) uv.setXY(k, (k % n) / (n - 1) * 2.5, Math.floor(k / n) * 0.05 * 2.2);
  g.setAttribute('uv', uv);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: stoneTexture(6, 5, '#3a3631'), color: 0x8a8580, roughness: 1, side: THREE.DoubleSide }));
  // black cap at the far end so you never see daylight through the hill
  const i = ((capAt % R.N) + R.N) % R.N;
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.27 * S, 16), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
  cap.position.copy(R.P[i]).add(new THREE.Vector3(0, 0.31 * S, 0));
  cap.lookAt(cap.position.clone().add(R.T[i]));
  const g2 = new THREE.Group(); g2.add(m, cap);
  return g2;
}

export function buildTrack(route, R, quality) {
  const group = new THREE.Group();
  const runs = visibleRuns(route, 28);
  const ballastProf = [[-0.27 * S, -0.1], [-0.16 * S, 0.0], [0.16 * S, 0.0], [0.27 * S, -0.1]];
  const railProf = [[-0.011 * S, 0.024 * S], [-0.011 * S, 0.056 * S], [0.011 * S, 0.056 * S], [0.011 * S, 0.024 * S]];
  const ballastMat = snowify(new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }), { amount: 0.7, bias: -0.02 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xb8c0cc, metalness: 0.75, roughness: 0.3 });
  const ballast = [], rails = [];
  for (const r of runs) {
    ballast.push(sweep(R, r.from, r.to, ballastProf));
    for (const off of [-0.075 * S, 0.075 * S]) rails.push(sweep(R, r.from, r.to, railProf.map(([x, y]) => [x + off, y]), true));
  }
  const bm = new THREE.Mesh(mergeGeometries(ballast), ballastMat); bm.receiveShadow = true;
  const rm = new THREE.Mesh(mergeGeometries(rails), railMat); rm.castShadow = true;
  group.add(bm, rm);
  // ties
  const ties = [];
  for (const r of runs) for (let k = r.from; k <= r.to; k += 3) ties.push(((k % R.N) + R.N) % R.N);
  const tieMat = snowify(new THREE.MeshStandardMaterial({ color: 0x3a2717, roughness: 0.9 }), { amount: 0.5, bias: -0.05 });
  const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.27 * S, 0.024 * S, 0.05 * S), tieMat, ties.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  ties.forEach((i, n) => {
    const { t, side, up } = frameAt(R, i);
    m.makeBasis(side, up, t.clone().negate());
    q.setFromRotationMatrix(m);
    m.compose(R.P[i].clone().addScaledVector(up, 0.012 * S), q, new THREE.Vector3(1, 1, 1));
    tm.setMatrixAt(n, m);
  });
  tm.receiveShadow = true;
  group.add(tm);
  // portals + linings
  group.add(buildPortal(R, route.portalIn, +1));
  group.add(buildPortal(R, route.portalOut, -1));
  group.add(tunnelLining(R, route.portalIn - 2, route.portalIn + 30, route.portalIn + 28));
  group.add(tunnelLining(R, route.portalOut - 30, route.portalOut + 2, route.portalOut - 28));
  return group;
}

// ------------------------------------------------------------------ train
function mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...o }); }
const M = {
  black: mat(0x15161a, { roughness: 0.35, metalness: 0.6 }),
  red: mat(0xb3121d, { roughness: 0.35 }),
  green: mat(0x0e5a34, { roughness: 0.4 }),
  gold: mat(0xffc65a, { metalness: 1, roughness: 0.22 }),
  wheel: mat(0xa3101a, { roughness: 0.4 }),
  steel: mat(0x6f747c, { metalness: 0.9, roughness: 0.3 }),
  coal: mat(0x111111, { roughness: 1 }),
};
function windowTexture(n, color = '#ffcf7a') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64);
  const w = 256 / n;
  for (let i = 0; i < n; i++) {
    const grd = g.createLinearGradient(0, 8, 0, 56);
    grd.addColorStop(0, color); grd.addColorStop(1, '#ff9a3a');
    g.fillStyle = grd; g.beginPath(); g.roundRect(i * w + 6, 10, w - 12, 44, 8); g.fill();
    // a little silhouette in some windows
    if ((i * 7) % 3 === 0) { g.fillStyle = 'rgba(60,25,10,.55)'; g.beginPath(); g.arc(i * w + w / 2, 40, 9, 0, 7); g.fill(); g.fillRect(i * w + w / 2 - 12, 44, 24, 12); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function box(w, h, l, m, x = 0, y = 0, z = 0) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); b.castShadow = true; return b; }
function cyl(r1, r2, h, m, seg = 16) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); c.castShadow = true; return c; }

function wheelMesh(r, m = M.wheel) {
  const g = new THREE.Group();
  const w = cyl(r, r, 0.022, m, 18); w.rotation.z = Math.PI / 2; g.add(w);
  const hub = cyl(r * 0.3, r * 0.3, 0.03, M.gold, 8); hub.rotation.z = Math.PI / 2; g.add(hub);
  const spoke = box(0.024, r * 1.8, 0.012, M.gold); g.add(spoke);
  const spoke2 = spoke.clone(); spoke2.rotation.x = Math.PI / 2; g.add(spoke2);
  return g;
}
function bogie(z, wheels) {
  const g = new THREE.Group();
  g.add(box(0.2, 0.03, 0.18, M.black, 0, 0.06, z));
  for (const dz of [-0.06, 0.06]) for (const x of [-0.085, 0.085]) {
    const w = wheelMesh(0.045); w.position.set(x, 0.045, z + dz); g.add(w); wheels.push({ m: w, r: 0.045 });
  }
  return g;
}
function snowRoof(w, l, y, z = 0) {
  const g = new THREE.Group();
  const r = w * 0.75;
  const geo = new THREE.CylinderGeometry(r, r, l, 16, 1, true, -0.74, 1.48);
  geo.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }));
  roof.position.set(0, y - r, z); roof.castShadow = true;
  g.add(roof);
  const snow = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.2, l * 0.84, 4, 10), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.75 }));
  snow.rotation.x = Math.PI / 2; snow.scale.set(1.7, 1, 0.42); snow.position.set(0, y + 0.004, z); g.add(snow);
  return g;
}

function buildLoco(wheels, rods) {
  const g = new THREE.Group();
  g.add(box(0.2, 0.05, 0.74, M.black, 0, 0.105, 0.02));
  // drivers
  for (const z of [-0.17, -0.02, 0.13]) for (const x of [-0.095, 0.095]) {
    const w = wheelMesh(0.075); w.position.set(x, 0.075, z); g.add(w); wheels.push({ m: w, r: 0.075 });
  }
  for (const x of [-0.095, 0.095]) { const w = wheelMesh(0.045); w.position.set(x, 0.045, 0.3); g.add(w); wheels.push({ m: w, r: 0.045 }); }
  for (const x of [-0.118, 0.118]) { const rod = box(0.012, 0.016, 0.32, M.steel, x, 0.075, -0.02); g.add(rod); rods.push(rod); }
  // boiler
  const boiler = cyl(0.1, 0.1, 0.5, M.black, 24); boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 0.235, 0.1); g.add(boiler);
  for (const z of [-0.08, 0.08, 0.24]) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.008, 6, 24), M.gold); band.position.set(0, 0.235, z); g.add(band); }
  const smokebox = cyl(0.105, 0.105, 0.08, M.steel, 24); smokebox.rotation.x = Math.PI / 2; smokebox.position.set(0, 0.235, 0.38); g.add(smokebox);
  const door = cyl(0.085, 0.085, 0.02, M.black, 24); door.rotation.x = Math.PI / 2; door.position.set(0, 0.235, 0.425); g.add(door);
  const doorRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.007, 6, 24), M.gold); doorRing.position.set(0, 0.235, 0.436); g.add(doorRing);
  const wr = wreath(0.62); wr.position.set(0, 0.235, 0.445); g.add(wr);
  const stack = cyl(0.06, 0.032, 0.13, M.black, 14); stack.position.set(0, 0.39, 0.32); g.add(stack);
  const stackTop = cyl(0.068, 0.06, 0.025, M.gold, 14); stackTop.position.set(0, 0.46, 0.32); g.add(stackTop);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.gold); dome.position.set(0, 0.33, 0.1); g.add(dome);
  const dome2 = dome.clone(); dome2.scale.setScalar(0.75); dome2.position.z = -0.03; g.add(dome2);
  const bell = cyl(0.016, 0.03, 0.04, M.gold, 10); bell.position.set(0, 0.355, 0.2); g.add(bell);
  // cab
  const cab = box(0.27, 0.26, 0.24, M.red, 0, 0.3, -0.24); g.add(cab);
  const cabWin = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc070, emissiveIntensity: 1.4, roughness: 0.4 });
  for (const x of [-0.137, 0.137]) { const wn = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.09), cabWin); wn.position.set(x, 0.35, -0.24); wn.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(wn); }
  for (const x of [-0.07, 0.07]) { const wn = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), cabWin); wn.position.set(x, 0.37, -0.118); g.add(wn); }
  g.add(snowRoof(0.3, 0.3, 0.44, -0.24));
  g.add(box(0.29, 0.02, 0.3, M.gold, 0, 0.175, -0.24));
  // cowcatcher
  const cc = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.14, 4, 1), M.red);
  cc.rotation.set(-Math.PI / 2 - 0.5, Math.PI / 4, 0); cc.scale.set(1, 1, 0.5); cc.position.set(0, 0.05, 0.43); g.add(cc);
  // headlight
  const lampBox = box(0.08, 0.075, 0.08, M.gold, 0, 0.375, 0.39); g.add(lampBox);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.5, 4.5) }));
  lens.position.set(0, 0.375, 0.431); g.add(lens);
  return g;
}

function buildTender(wheels) {
  const g = new THREE.Group();
  g.add(bogie(-0.12, wheels), bogie(0.12, wheels));
  g.add(box(0.24, 0.16, 0.42, M.black, 0, 0.17, 0));
  g.add(box(0.245, 0.025, 0.425, M.red, 0, 0.2, 0));
  const coal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), snowify(new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }), { amount: 1, bias: 0.1 }));
  coal.scale.set(1, 0.38, 1.7); coal.position.set(0, 0.26, 0.02); g.add(coal);
  return g;
}

function buildCoach(wheels, body, nWin, hasTree) {
  const g = new THREE.Group();
  const L = 0.6;
  g.add(bogie(-0.19, wheels), bogie(0.19, wheels));
  g.add(box(0.25, 0.2, L, body, 0, 0.2, 0));
  g.add(box(0.255, 0.02, L + 0.005, M.gold, 0, 0.13, 0));
  const winMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: windowTexture(nWin), emissiveIntensity: 1.25 });
  for (const x of [-0.1265, 0.1265]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.86, 0.1), winMat);
    p.position.set(x, 0.24, 0); p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p);
  }
  g.add(snowRoof(0.27, L + 0.04, 0.315));
  return g;
}

function buildFlatcar(wheels) {
  const g = new THREE.Group();
  g.add(bogie(-0.15, wheels), bogie(0.15, wheels));
  g.add(box(0.25, 0.04, 0.5, M.red, 0, 0.12, 0));
  const tree = cyl(0.0, 0.1, 0.28, new THREE.MeshStandardMaterial({ color: 0x14532a, roughness: 0.9 }), 10);
  tree.position.set(0, 0.28, 0.06); g.add(tree);
  const t2 = cyl(0.0, 0.07, 0.18, tree.material, 10); t2.position.set(0, 0.38, 0.06); g.add(t2);
  const blink = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, h = 0.16 + (i / 14) * 0.25, r = 0.09 * (1 - (i / 14) * 0.85);
    const c = [new THREE.Color(5, 0.6, 0.4), new THREE.Color(0.6, 4, 0.8), new THREE.Color(5, 4, 1.2), new THREE.Color(1, 1.6, 5)][i % 4];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), new THREE.MeshBasicMaterial({ color: c }));
    b.position.set(Math.cos(a) * r, h + 0.02, 0.06 + Math.sin(a) * r); g.add(b); blink.push({ m: b, c, ph: i * 1.7 });
  }
  const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.025), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.5, 1.5) }));
  st.position.set(0, 0.49, 0.06); g.add(st);
  const giftCols = [0x1d4fa8, 0xd4a017, 0x8a1a8a];
  [[-0.07, -0.15, 0.07], [0.06, -0.16, 0.06], [0, -0.06, 0.05]].forEach(([x, z, s], i) => {
    g.add(box(s, s, s, mat(giftCols[i], { roughness: 0.5 }), x, 0.14 + s / 2, z));
    g.add(box(s * 1.02, s * 1.02, 0.012, M.gold, x, 0.14 + s / 2, z));
  });
  g.userData.blink = blink;
  return g;
}

function buildCaboose(wheels) {
  const g = new THREE.Group();
  g.add(bogie(-0.14, wheels), bogie(0.14, wheels));
  g.add(box(0.25, 0.2, 0.46, M.red, 0, 0.2, 0));
  const winMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: windowTexture(3), emissiveIntensity: 1.25 });
  for (const x of [-0.1265, 0.1265]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.09), winMat); p.position.set(x, 0.24, 0); p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p); }
  g.add(box(0.15, 0.09, 0.18, M.red, 0, 0.345, 0));
  for (const x of [-0.076, 0.076]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.05), winMat); p.position.set(x, 0.35, 0); p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p); }
  g.add(snowRoof(0.27, 0.5, 0.31));
  g.add(snowRoof(0.17, 0.2, 0.4));
  for (const x of [-0.09, 0.09]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.4, 0.3) }));
    lamp.position.set(x, 0.3, -0.235); g.add(lamp);
  }
  return g;
}

export function buildTrain(R, opts = {}) {
  const group = new THREE.Group();
  const wheels = [], rods = [];
  const cars = [];
  const add = (obj, len) => { obj.scale.setScalar(S); group.add(obj); cars.push({ obj, len: len * S }); };
  const loco = buildLoco(wheels, rods); add(loco, 0.82);
  add(buildTender(wheels), 0.44);
  add(buildCoach(wheels, M.green, 5), 0.62);
  add(buildCoach(wheels, M.red, 5), 0.62);
  const flat = buildFlatcar(wheels); add(flat, 0.52);
  add(buildCoach(wheels, M.green, 5), 0.62);
  add(buildCaboose(wheels), 0.48);

  // headlight: real spot + a soft volumetric beam
  const spot = new THREE.SpotLight(0xffe2b0, 7, 6.5, 0.4, 0.6, 1.3);
  spot.position.set(0, 0.375, 0.44);
  spot.target.position.set(0, -0.1, 3);
  if (opts.shadow) { spot.castShadow = true; spot.shadow.mapSize.set(512, 512); spot.shadow.bias = -0.002; }
  loco.add(spot, spot.target);
  const beamGeo = new THREE.CylinderGeometry(0.03, 0.85, 3.4, 28, 8, true);
  beamGeo.translate(0, -1.7, 0); beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOn: { value: 1 } },
    vertexShader: `varying float vZ; varying vec3 vN; varying vec3 vV;
      void main(){ vZ = position.z / 3.4; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vZ; varying vec3 vN; varying vec3 vV; uniform float uOn;
      void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float fall = pow(1.0 - clamp(vZ, 0.0, 1.0), 2.2);
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * edge * fall * 0.2 * uOn, 1.0); }`,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 0.375, 0.44); beam.rotation.x = 0.06;
  loco.add(beam);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.25, 'rgba(255,210,150,.45)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(1.6, 1.4, 1.1) }));
  flare.scale.set(0.42, 0.42, 1); flare.position.set(0, 0.375, 0.45);
  loco.add(flare);
  // warm light that rides along with the coaches
  const coachGlow = new THREE.PointLight(0xffb060, 1.0, 1.4, 1.5);
  coachGlow.position.set(0, 0.25, 0);
  cars[3].obj.add(coachGlow);

  // ---- steam ----
  const PUFFS = 70;
  const pp = new Float32Array(PUFFS * 3), pa = new Float32Array(PUFFS * 2);
  const puffs = Array.from({ length: PUFFS }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), p: new THREE.Vector3() }));
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  pg.setAttribute('aLife', new THREE.BufferAttribute(pa, 2));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 300 } },
    vertexShader: `attribute vec2 aLife; uniform float uScale; varying float vL; varying float vSeed;
      void main(){ vL = aLife.x; vSeed = aLife.y; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (aLife.x <= 0.0) ? 0.0 : (0.07 + 0.32 * (1.0 - aLife.x)) * uScale / -mv.z; }`,
    fragmentShader: `varying float vL; varying float vSeed;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float n = sin(d.x * 18.0 + vSeed * 10.0) * sin(d.y * 15.0 - vSeed * 7.0) * 0.08;
        float a = smoothstep(0.5, 0.15, r + n) * vL * 0.55;
        gl_FragColor = vec4(mix(vec3(0.55,0.58,0.66), vec3(0.92,0.92,0.95), vL), a); }`,
  });
  const steam = new THREE.Points(pg, pm);
  steam.frustumCulled = false;
  const scene = new THREE.Group(); scene.add(group, steam);

  // ---- motion ----
  let s = opts.startS ?? 3, v = 1.0, puffT = 0, chug = 0;
  const STATION_S = opts.stationS ?? null;
  let dwell = 0, stoppedFor = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3(), fwd = new THREE.Vector3();
  const world = new THREE.Vector3();
  const headDir = new THREE.Vector3();
  function update(dt, t, snowUniforms) {
    const inT = R.tunnel(s + 0.6) && R.tunnel(s - 5.6);
    let vt = inT ? 3.0 : 1.0;
    if (STATION_S != null) {
      const d = R.wrap(STATION_S - s);
      if (dwell > 0) { vt = 0; dwell -= dt; if (dwell <= 0) stoppedFor = 6; }
      else if (stoppedFor <= 0 && d < 1.6) { vt = Math.max(0.0, 1.05 * (d / 1.6)); if (d < 0.03 || v < 0.03) { dwell = 3.2; v = 0; } }
      stoppedFor -= dt;
    }
    v += (vt - v) * Math.min(1, dt * (vt < v ? 2.2 : 0.8));
    s = R.wrap(s + v * dt);
    let cursor = s;
    for (const c of cars) {
      const half = c.len / 2;
      const sc = cursor - half;
      R.at(sc + half * 0.68, a); R.at(sc - half * 0.68, b);
      mid.addVectors(a, b).multiplyScalar(0.5);
      fwd.subVectors(a, b).normalize();
      c.obj.position.copy(mid);
      c.obj.lookAt(mid.x + fwd.x, mid.y + fwd.y, mid.z + fwd.z);
      // hide the car's meshes (never its lights: changing the light count recompiles every shader)
      const show = !(R.tunnel(sc + half) && R.tunnel(sc - half) && R.tunnel(sc + half + 0.6) && R.tunnel(sc - half - 0.6));
      if (c.shown !== show) { c.shown = show; for (const ch of c.obj.children) if (!ch.isLight) ch.visible = show; }
      cursor -= c.len + 0.05 * S;
    }
    for (const w of wheels) w.m.rotation.x += (v * dt) / (w.r * S);
    const ang = wheels[0].m.rotation.x;
    rods.forEach((r) => { r.position.y = 0.075 + Math.sin(ang) * 0.04; r.position.z = -0.02 + Math.cos(ang) * 0.04; });
    const blink = flat.userData.blink;
    for (const bl of blink) bl.m.material.color.copy(bl.c).multiplyScalar(0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4 + bl.ph)));
    // headlight dims deep in the tunnel so it can't glow through the hill
    const nearMouth = !R.tunnel(s + 2.2) || !R.tunnel(s - 1.0);
    const on = nearMouth ? 1 : 0;
    spot.intensity += (on * 7 - spot.intensity) * Math.min(1, dt * 6);
    beamMat.uniforms.uOn.value = spot.intensity / 7 * (R.tunnel(s + 0.3) ? 0 : 1);
    flare.visible = !R.tunnel(s + 0.1);
    loco.localToWorld(world.set(0, 0.375, 0.44));
    headDir.set(0, -0.06, 1).transformDirection(loco.matrixWorld);
    if (snowUniforms) { snowUniforms.uHead.value.copy(world); snowUniforms.uHeadDir.value.copy(headDir); snowUniforms.uHeadOn.value = beamMat.uniforms.uOn.value; }
    // steam
    puffT -= dt;
    const emit = !R.tunnel(s + 0.1) && !R.tunnel(s - 0.1);
    if (puffT <= 0 && emit) {
      puffT = v < 0.1 ? 0.35 : 0.11 / Math.max(0.4, v);
      const p = puffs.find((q) => q.life <= 0);
      if (p) {
        loco.localToWorld(p.p.set(0, 0.48, 0.32));
        p.v.set((Math.random() - 0.5) * 0.08, 0.32 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08).addScaledVector(fwd, -v * 0.35);
        p.max = 2.2 + Math.random() * 0.8; p.life = 1;
      }
    }
    puffs.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt / p.max;
        p.p.addScaledVector(p.v, dt); p.v.y *= 1 - dt * 0.4; p.v.x += 0.03 * dt;
      }
      pp[i * 3] = p.p.x; pp[i * 3 + 1] = p.p.y; pp[i * 3 + 2] = p.p.z;
      pa[i * 2] = Math.max(0, p.life); pa[i * 2 + 1] = i * 0.37;
    });
    pg.attributes.position.needsUpdate = true; pg.attributes.aLife.needsUpdate = true;
    chug += v * dt;
  }
  return {
    group: scene, update, loco, cars,
    get s() { return s; }, get speed() { return v; }, setScale: (k) => { pm.uniforms.uScale.value = k; },
    get stopped() { return dwell > 0; },
  };
}
