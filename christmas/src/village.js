// The village: cottages, church, station, bandstand, skating pond, lamps,
// snowmen and a pine forest. Static parts are batched per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowify } from './snowmat.js';

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Batch {
  constructor() { this.lists = new Map(); }
  add(key, geo, matrix, color) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const c = new THREE.Color(color ?? 0xffffff);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    let l = this.lists.get(key); if (!l) this.lists.set(key, (l = [])); l.push(g);
  }
  build(materials, group) {
    for (const [key, list] of this.lists) {
      const m = new THREE.Mesh(mergeGeometries(list), materials[key]);
      m.castShadow = key !== 'glow' && key !== 'glass';
      m.receiveShadow = key !== 'glow';
      group.add(m);
    }
  }
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
function mtx(parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  tmpQ.setFromEuler(new THREE.Euler(rx, ry, rz));
  return new THREE.Matrix4().multiplyMatrices(parent, tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(sx, sy, sz)));
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CONE4 = new THREE.ConeGeometry(0.7071, 1, 4, 1); CONE4.rotateY(Math.PI / 4);
const CONE = new THREE.ConeGeometry(0.5, 1, 14);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const PLANE = new THREE.PlaneGeometry(1, 1);

function gablePrism() {
  // unit triangular prism: base width 1 along x, height 1, length 1 along z
  const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5);
  return g;
}
const GABLE = gablePrism();

function windowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 96); grd.addColorStop(0, '#fff1c4'); grd.addColorStop(1, '#ffad4a');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 96);
  g.fillStyle = '#3a2412'; g.fillRect(29, 0, 6, 96); g.fillRect(0, 44, 64, 6);
  g.strokeStyle = '#3a2412'; g.lineWidth = 8; g.strokeRect(0, 0, 64, 96);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function stainedTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const cols = ['#ff3b3b', '#3b7bff', '#ffd23b', '#3bff7b', '#c23bff', '#ff8a3b'];
  for (let y = 0; y < 128; y += 16) for (let x = 0; x < 64; x += 16) { g.fillStyle = cols[(x / 16 + y / 16 * 3) % cols.length]; g.fillRect(x, y, 16, 16); }
  g.strokeStyle = '#1a1010'; g.lineWidth = 3;
  for (let y = 0; y <= 128; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
  for (let x = 0; x <= 64; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildVillage(layout, height) {
  const group = new THREE.Group();
  const B = new Batch();
  const rnd = mulberry(99);
  const bulbs = [];        // eave lights {p, k}
  const chimneys = [];     // smoke sources
  const glowSpots = [];    // lamp light pools
  const animated = [];     // per-frame callbacks
  const rooftops = [];     // where Santa can land: ridge centre, ridge direction, chimney
  const ICICLE = new THREE.ConeGeometry(0.012, 1, 5); ICICLE.rotateX(Math.PI);

  const eaveLights = (M, x0, x1, y, z, n) => {
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * (i / n);
      const sag = Math.sin((i / n) * Math.PI * 4) * 0.008;
      bulbs.push({ p: new THREE.Vector3(x, y - 0.012 - Math.abs(sag), z).applyMatrix4(M), k: i % 4 });
    }
  };
  const icicles = (M, x0, x1, y, z, n) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * ((i + rnd()) / n), L = 0.025 + rnd() * 0.05;
      B.add('ice', ICICLE, mtx(M, x, y - L / 2, z, 0, 0, 0, 1, L, 1), 0xdfeaff);
    }
  };
  const windowAt = (M, x, y, z, ry, w, h, lit) => {
    B.add(lit ? 'glass' : 'dark', PLANE, mtx(M, x, y, z, 0, ry, 0, w, h, 1), lit ? new THREE.Color(1.0 + rnd() * 0.5, 0.8 + rnd() * 0.3, 0.55) : 0x223044);
    // sill + snow
    const sx = Math.abs(Math.sin(ry)) > 0.5 ? 0.03 : w + 0.03, sz = Math.abs(Math.sin(ry)) > 0.5 ? w + 0.03 : 0.03;
    B.add('trim', BOX, mtx(M, x, y - h / 2 - 0.008, z, 0, 0, 0, sx, 0.015, sz), 0xf3efe4);
    B.add('snow', BOX, mtx(M, x, y - h / 2 + 0.003, z, 0, 0, 0, sx * 0.95, 0.012, sz * 0.95), 0xffffff);
  };

  for (const b of layout.buildings) {
    const BS = { church: 1.3, station: 1.45, bandstand: 1.35 }[b.type] ?? 1;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rot), new THREE.Vector3(BS, BS, BS));
    if (b.type === 'house') {
      const r2 = mulberry(b.seed);
      const { w, d, h } = b;
      const rh = w * (0.45 + r2() * 0.2);
      const trimC = r2() < 0.7 ? 0xf6f1e6 : 0x3a2414;
      const shutterC = [0x1e4d2b, 0x7a1e1e, 0x23395e, 0x2b2b2b, 0x8a6a2a][Math.floor(r2() * 5)];
      // walls + front/back gables (ridge runs front-to-back along z)
      B.add('wall', BOX, mtx(M, 0, h / 2 - 0.05, 0, 0, 0, 0, w, h + 0.1, d), b.wall);
      B.add('wall', GABLE, mtx(M, 0, h, 0, 0, 0, 0, w * 0.999, rh, d), b.wall);
      // corner boards + belt course
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('trim', BOX, mtx(M, sx * (w / 2), h / 2 - 0.05, sz * (d / 2), 0, 0, 0, 0.04, h + 0.1, 0.04), trimC);
      B.add('trim', BOX, mtx(M, 0, 0.03, 0, 0, 0, 0, w + 0.03, 0.06, d + 0.03), 0x6f6a64);
      if (h > 0.8) B.add('trim', BOX, mtx(M, 0, h * 0.5, 0, 0, 0, 0, w + 0.02, 0.025, d + 0.02), trimC);
      // roof slabs with deep snow
      const slope = Math.atan2(rh, w / 2), len = Math.hypot(w / 2, rh) + 0.12;
      for (const s of [-1, 1]) {
        B.add('roof', BOX, mtx(M, s * (w / 4 + 0.015), h + rh / 2 + 0.02, 0, 0, 0, -s * slope, len, 0.045, d + 0.2), b.roof);
        B.add('snow', BOX, mtx(M, s * (w / 4 + 0.03), h + rh / 2 + 0.06, 0, 0, 0, -s * slope, len * 0.98, 0.05, d + 0.21), 0xffffff);
        // bargeboards on both gable ends
        for (const sz of [-1, 1]) B.add('trim', BOX, mtx(M, s * (w / 4), h + rh / 2 + 0.0, sz * (d / 2 + 0.1), 0, 0, -s * slope, len * 0.98, 0.06, 0.025), trimC);
      }
      B.add('snow', CYL, mtx(M, 0, h + rh + 0.07, 0, Math.PI / 2, 0, 0, 0.09, d + 0.21, 0.07), 0xffffff);
      B.add('gold', SPHERE, mtx(M, 0, h + rh + 0.14, d / 2 + 0.1, 0, 0, 0, 0.04, 0.04, 0.04), 0xffffff);
      // icicles + lights along both eaves (eaves run along z at x = ±w/2)
      const eaveX = w / 2 + 0.08, eaveY = h - 0.01;
      for (const s of [-1, 1]) {
        const Me = mtx(M, s * eaveX, 0, 0, 0, Math.PI / 2, 0);
        icicles(Me, -d / 2 - 0.08, d / 2 + 0.08, eaveY, 0, Math.round(d * 16));
        eaveLights(Me, -d / 2 - 0.08, d / 2 + 0.08, eaveY, 0, Math.round(d * 14));
      }
      // lights up the front gable edges too
      for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        bulbs.push({ p: new THREE.Vector3(s * (w / 2 + 0.05) * (1 - t), h + rh * t + 0.02, d / 2 + 0.13).applyMatrix4(M), k: (i + (s > 0 ? 2 : 0)) % 4 });
      }
      // chimney
      let myChimney = null;
      if (r2() < 0.85) {
        const cx = (r2() < 0.5 ? -1 : 1) * w * 0.24, cz = (r2() - 0.5) * d * 0.5;
        const ch = rh * 0.85 + 0.2;
        B.add('brick', BOX, mtx(M, cx, h + ch / 2 + 0.02, cz, 0, 0, 0, 0.13, ch, 0.13), 0x8a3b2a);
        B.add('trim', BOX, mtx(M, cx, h + ch + 0.02, cz, 0, 0, 0, 0.16, 0.03, 0.16), 0x5a2a1e);
        B.add('snow', BOX, mtx(M, cx, h + ch + 0.05, cz, 0, 0, 0, 0.15, 0.03, 0.15), 0xffffff);
        chimneys.push(new THREE.Vector3(cx, h + ch + 0.08, cz).applyMatrix4(M));
        myChimney = chimneys[chimneys.length - 1].clone();
      }
      if (d > 0.78) rooftops.push({ pos: new THREE.Vector3(0, h + rh + 0.15, 0).applyMatrix4(M), dir: new THREE.Vector3(0, 0, 1).transformDirection(M), chimney: myChimney });
      // porch: deck, posts, little gable roof, swag of garland and lanterns
      const doorC = [0x7a1e1e, 0x1e4d2b, 0x23395e, 0x5b3a1e][Math.floor(r2() * 4)];
      const pz = d / 2;
      B.add('trim', BOX, mtx(M, 0, 0.025, pz + 0.13, 0, 0, 0, 0.42, 0.05, 0.26), 0x8d8780);
      for (const sx of [-1, 1]) B.add('trim', CYL, mtx(M, sx * 0.17, 0.2, pz + 0.23, 0, 0, 0, 0.025, 0.36, 0.025), trimC);
      for (const s of [-1, 1]) {
        B.add('roof', BOX, mtx(M, s * 0.105, 0.42, pz + 0.15, 0, 0, -s * 0.55, 0.26, 0.025, 0.32), b.roof);
        B.add('snow', BOX, mtx(M, s * 0.11, 0.445, pz + 0.15, 0, 0, -s * 0.55, 0.25, 0.03, 0.33), 0xffffff);
      }
      B.add('trim', BOX, mtx(M, 0, 0.17, pz + 0.006, 0, 0, 0, 0.18, 0.33, 0.01), trimC);
      B.add('wall', BOX, mtx(M, 0, 0.16, pz + 0.012, 0, 0, 0, 0.14, 0.3, 0.01), doorC);
      B.add('gold', SPHERE, mtx(M, 0.045, 0.16, pz + 0.02, 0, 0, 0, 0.015, 0.015, 0.015), 0xffffff);
      B.add('green', new THREE.TorusGeometry(0.045, 0.016, 6, 14), mtx(M, 0, 0.25, pz + 0.025), 0x175a2c);
      B.add('glow', SPHERE, mtx(M, 0, 0.21, pz + 0.035, 0, 0, 0, 0.028, 0.02, 0.012), new THREE.Color(1.4, 0.08, 0.08));
      // garland swag along porch beam
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, x = -0.17 + 0.34 * t, y = 0.37 - Math.sin(t * Math.PI) * 0.04;
        B.add('green', SPHERE, mtx(M, x, y, pz + 0.24, 0, 0, 0, 0.035, 0.03, 0.035), 0x1b5e30);
        if (i % 2) bulbs.push({ p: new THREE.Vector3(x, y - 0.02, pz + 0.26).applyMatrix4(M), k: i % 4 });
      }
      for (const sx of [-1, 1]) {
        B.add('iron', BOX, mtx(M, sx * 0.13, 0.3, pz + 0.015, 0, 0, 0, 0.04, 0.06, 0.03), 0x1c1c1c);
        B.add('glow', BOX, mtx(M, sx * 0.13, 0.3, pz + 0.02, 0, 0, 0, 0.028, 0.045, 0.03), new THREE.Color(3, 2.1, 1.0));
      }
      // windows with shutters and snowy flower boxes
      const floors = h > 0.8 ? 2 : 1;
      const WW = 0.13, WH = 0.17;
      const frontWin = (x, y) => {
        windowAt(M, x, y, pz + 0.004, 0, WW, WH, r2() < 0.88);
        for (const s of [-1, 1]) B.add('wall', BOX, mtx(M, x + s * (WW / 2 + 0.035), y, pz + 0.008, 0, 0, 0, 0.055, WH + 0.01, 0.01), shutterC);
        B.add('wood', BOX, mtx(M, x, y - WH / 2 - 0.03, pz + 0.025, 0, 0, 0, WW + 0.04, 0.035, 0.045), 0x5a3a1e);
        B.add('snow', BOX, mtx(M, x, y - WH / 2 - 0.008, pz + 0.025, 0, 0, 0, WW + 0.035, 0.015, 0.04), 0xffffff);
        for (let k = 0; k < 3; k++) B.add('glow', SPHERE, mtx(M, x - 0.04 + k * 0.04, y - WH / 2 - 0.005, pz + 0.045, 0, 0, 0, 0.014, 0.014, 0.014), new THREE.Color(1.5, 0.1, 0.1));
      };
      for (let f = 0; f < floors; f++) {
        const wy = floors === 1 ? h * 0.56 : 0.26 + f * (h * 0.47);
        const xs = f === 0 ? [-w * 0.3, w * 0.3] : (w > 1.0 ? [-w * 0.28, 0, w * 0.28] : [-w * 0.22, w * 0.22]);
        for (const x of xs) frontWin(x, wy);
        for (const x of (w > 0.95 ? [-w * 0.28, w * 0.28] : [0])) windowAt(M, x, wy, -pz - 0.004, Math.PI, WW, WH, r2() < 0.6);
        for (const s of [-1, 1]) for (const z of (d > 0.85 ? [-d * 0.25, d * 0.25] : [0])) windowAt(M, s * (w / 2 + 0.004), wy, z, s * Math.PI / 2, WW, WH, r2() < 0.75);
      }
      // round attic window in the gable
      B.add('trim', new THREE.CircleGeometry(0.08, 18), mtx(M, 0, h + rh * 0.4, pz + 0.004), trimC);
      B.add('glass', new THREE.CircleGeometry(0.06, 18), mtx(M, 0, h + rh * 0.4, pz + 0.008), new THREE.Color(1.3, 1.0, 0.6));
    } else if (b.type === 'church') {
      const w = 0.95, d = 1.45, h = 0.78, rh = 0.55;
      const stone = 0xd8d2c4;
      B.add('wall', BOX, mtx(M, 0, h / 2 - 0.05, -0.15, 0, 0, 0, w, h + 0.1, d), stone);
      B.add('wall', GABLE, mtx(M, 0, h, -0.15, 0, 0, 0, w, rh, d), stone);
      const slope = Math.atan2(rh, w / 2), len = Math.hypot(w / 2, rh) + 0.1;
      for (const s of [-1, 1]) {
        B.add('roof', BOX, mtx(M, s * (w / 4 + 0.012), h + rh / 2 + 0.02, -0.15, 0, 0, -s * slope, len, 0.04, d + 0.12), 0x2c3e55);
        B.add('snow', BOX, mtx(M, s * (w / 4 + 0.024), h + rh / 2 + 0.055, -0.15, 0, 0, -s * slope, len * 0.97, 0.035, d + 0.13), 0xffffff);
        const Me = mtx(M, s * (w / 2 + 0.05), 0, -0.15, 0, Math.PI / 2, 0);
        icicles(Me, -d / 2, d / 2, h - 0.005, 0, 22);
        for (let i = 0; i < 4; i++) B.add('stained', PLANE, mtx(M, s * (w / 2 + 0.005), 0.4, -0.65 + i * 0.32, 0, s * Math.PI / 2, 0, 0.12, 0.34, 1), new THREE.Color(1.5, 1.5, 1.5));
      }
      rooftops.push({ pos: new THREE.Vector3(0, h + rh + 0.13, -0.15).applyMatrix4(M), dir: new THREE.Vector3(0, 0, 1).transformDirection(M), chimney: null });
      // tower
      const tw = 0.42, th = 1.55;
      B.add('wall', BOX, mtx(M, 0, th / 2 - 0.05, d / 2 - 0.05, 0, 0, 0, tw, th + 0.1, tw), stone);
      B.add('trim', BOX, mtx(M, 0, th + 0.02, d / 2 - 0.05, 0, 0, 0, tw + 0.06, 0.05, tw + 0.06), 0xbdb6a8);
      B.add('roof', CONE4, mtx(M, 0, th + 0.62, d / 2 - 0.05, 0, 0, 0, tw + 0.04, 1.2, tw + 0.04), 0x2c3e55);
      B.add('gold', BOX, mtx(M, 0, th + 1.36, d / 2 - 0.05, 0, 0, 0, 0.02, 0.2, 0.02), 0xffffff);
      B.add('gold', BOX, mtx(M, 0, th + 1.39, d / 2 - 0.05, 0, 0, 0, 0.12, 0.02, 0.02), 0xffffff);
      // belfry glow + clock
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const ox = Math.sin(a) * (tw / 2 + 0.004), oz = Math.cos(a) * (tw / 2 + 0.004);
        B.add('glass', PLANE, mtx(M, ox, th - 0.2, d / 2 - 0.05 + oz, 0, a, 0, 0.13, 0.2, 1), new THREE.Color(1.6, 1.15, 0.55));
        B.add('trim', new THREE.CircleGeometry(0.085, 20), mtx(M, ox * 1.01, th - 0.5, d / 2 - 0.05 + oz * 1.01, 0, a, 0), 0xf7f0dc);
      }
      B.add('stained', new THREE.CircleGeometry(0.1, 20), mtx(M, 0, 0.95, d / 2 + tw / 2 - 0.045), new THREE.Color(1.6, 1.6, 1.6));
      B.add('wall', BOX, mtx(M, 0, 0.17, d / 2 + tw / 2 - 0.04, 0, 0, 0, 0.18, 0.34, 0.02), 0x5a2a16);
      B.add('green', new THREE.TorusGeometry(0.05, 0.016, 6, 14), mtx(M, 0, 0.42, d / 2 + tw / 2 - 0.02), 0x175a2c);
      // light strings from tower top to the nave corners
      const top = new THREE.Vector3(0, th + 0.05, d / 2 - 0.05).applyMatrix4(M);
      for (const corner of [[-w / 2, -0.15 - d / 2], [w / 2, -0.15 - d / 2], [-w / 2 - 0.4, d / 2 + 0.4], [w / 2 + 0.4, d / 2 + 0.4]]) {
        const end = new THREE.Vector3(corner[0], corner[1] > 0 ? 0.25 : h, corner[1]).applyMatrix4(M);
        for (let i = 1; i < 14; i++) { const t = i / 14; const p = top.clone().lerp(end, t); p.y -= Math.sin(t * Math.PI) * 0.12; bulbs.push({ p, k: i % 4 }); }
      }
    } else if (b.type === 'station') {
      // platform along the track, small depot with a clock
      B.add('trim', BOX, mtx(M, 0, 0.06, 0.3, 0, 0, 0, 1.5, 0.12, 0.3), 0x8d8780);
      B.add('wall', BOX, mtx(M, 0, 0.22, -0.08, 0, 0, 0, 0.75, 0.42, 0.42), 0xb03a2e);
      B.add('wall', GABLE, mtx(M, 0, 0.43, -0.08, 0, Math.PI / 2, 0, 0.42, 0.22, 0.75), 0xb03a2e);
      const slope = Math.atan2(0.22, 0.21), len = Math.hypot(0.21, 0.22) + 0.25;
      for (const s of [-1, 1]) {
        B.add('roof', BOX, mtx(M, 0, 0.53 + 0.0, -0.08 + s * 0.17, s * slope, 0, 0, 0.95, 0.03, len), 0x3b3f4a);
        B.add('snow', BOX, mtx(M, 0, 0.56, -0.08 + s * 0.175, s * slope, 0, 0, 0.94, 0.03, len * 0.97), 0xffffff);
      }
      // canopy over platform
      for (const x of [-0.6, -0.2, 0.2, 0.6]) B.add('iron', CYL, mtx(M, x, 0.3, 0.36, 0, 0, 0, 0.025, 0.4, 0.025), 0x1f3a2a);
      B.add('roof', BOX, mtx(M, 0, 0.51, 0.33, -0.15, 0, 0, 1.45, 0.025, 0.36), 0x1f3a2a);
      B.add('snow', BOX, mtx(M, 0, 0.53, 0.33, -0.15, 0, 0, 1.43, 0.025, 0.35), 0xffffff);
      eaveLights(M, -0.72, 0.72, 0.48, 0.5, 18);
      for (const x of [-0.22, 0.22]) windowAt(M, x, 0.25, 0.135, 0, 0.12, 0.15, true);
      B.add('wall', BOX, mtx(M, 0, 0.15, 0.137, 0, 0, 0, 0.12, 0.25, 0.01), 0x1e4d2b);
      B.add('trim', new THREE.CircleGeometry(0.05, 18), mtx(M, 0, 0.5, 0.14), 0xf7f0dc);
      for (const x of [-0.45, 0.45]) {   // benches
        B.add('wood', BOX, mtx(M, x, 0.16, 0.25, 0, 0, 0, 0.22, 0.02, 0.06), 0x6a4426);
        B.add('snow', BOX, mtx(M, x, 0.175, 0.25, 0, 0, 0, 0.21, 0.01, 0.055), 0xffffff);
      }
    } else if (b.type === 'bandstand') {
      B.add('trim', CYL, mtx(M, 0, 0.04, 0, 0, 0, 0, 0.9, 0.1, 0.9), 0xd8d2c4);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; B.add('iron', CYL, mtx(M, Math.cos(a) * 0.38, 0.28, Math.sin(a) * 0.38, 0, 0, 0, 0.025, 0.45, 0.025), 0xf3efe4); }
      B.add('roof', new THREE.ConeGeometry(0.55, 0.32, 8), mtx(M, 0, 0.66, 0), 0x2f6b4f);
      B.add('snow', new THREE.ConeGeometry(0.52, 0.3, 8), mtx(M, 0, 0.69, 0), 0xffffff);
      B.add('gold', SPHERE, mtx(M, 0, 0.86, 0, 0, 0, 0, 0.05, 0.05, 0.05), 0xffffff);
      for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; bulbs.push({ p: new THREE.Vector3(Math.cos(a) * 0.55, 0.5, Math.sin(a) * 0.55).applyMatrix4(M), k: k % 4 }); }
      // a little lit tree in the bandstand
      B.add('pine', CONE, mtx(M, 0, 0.3, 0, 0, 0, 0, 0.24, 0.38, 0.24), 0x1d5a33);
      for (let k = 0; k < 12; k++) { const a = k * 2.3, hh = 0.14 + (k / 12) * 0.28; bulbs.push({ p: new THREE.Vector3(Math.cos(a) * 0.12 * (1 - k / 14), hh, Math.sin(a) * 0.12 * (1 - k / 14)).applyMatrix4(M), k: (k + 1) % 4 }); }
    } else if (b.type === 'pond') {
      const ice = new THREE.Mesh(new THREE.CircleGeometry(0.85, 48), new THREE.MeshPhysicalMaterial({ color: 0x9fc4e8, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5 }));
      ice.rotation.x = -Math.PI / 2; ice.position.set(b.x, b.y + 0.012, b.z); ice.receiveShadow = true;
      group.add(ice);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.05, 6, 48), snowify(new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.8 }), { amount: 1 }));
      rim.rotation.x = Math.PI / 2; rim.position.set(b.x, b.y + 0.01, b.z); rim.scale.z = 0.6;
      group.add(rim);
      // skaters
      const coats = [0xc0182a, 0x1d4fa8, 0x2f8a4f, 0xe0a020, 0x8a1a8a];
      for (let k = 0; k < 4; k++) {
        const sk = new THREE.Group();
        const coat = new THREE.MeshStandardMaterial({ color: coats[k], roughness: 0.7 });
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 3, 8), coat); body.position.y = 0.085; sk.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.6 })); head.position.y = 0.155; sk.add(head);
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.05, 8), new THREE.MeshStandardMaterial({ color: coats[(k + 2) % 5] })); hat.position.y = 0.19; sk.add(hat);
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff })); pom.position.y = 0.217; sk.add(pom);
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 5, 10), new THREE.MeshStandardMaterial({ color: 0xffffff })); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.128; sk.add(scarf);
        for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 5), new THREE.MeshStandardMaterial({ color: 0x222222 })); leg.position.set(s * 0.013, 0.03, 0); sk.add(leg); }
        sk.traverse((o) => { o.castShadow = true; });
        group.add(sk);
        const rr = 0.25 + k * 0.13, sp = (0.5 + k * 0.12) * (k % 2 ? -1 : 1), ph = k * 1.7;
        animated.push((dt, t) => {
          const a = ph + t * sp;
          const wob = 1 + 0.18 * Math.sin(t * 0.7 + k);
          sk.position.set(b.x + Math.cos(a) * rr * wob, b.y + 0.012, b.z + Math.sin(a) * rr);
          sk.rotation.set(0, -a + (sp > 0 ? Math.PI : 0), (sp > 0 ? 1 : -1) * 0.18);
          body.rotation.x = Math.sin(t * 4 + k) * 0.08;
        });
      }
    }
  }

  // ---- lamps ----
  const lampTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,220,160,1)'); gr.addColorStop(0.3, 'rgba(255,190,110,.35)'); gr.addColorStop(1, 'rgba(255,160,80,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const poolMat = new THREE.MeshBasicMaterial({ map: lampTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0.55, 0.42, 0.28), polygonOffset: true, polygonOffsetFactor: -4 });
  for (const l of layout.lamps) {
    const y = height(l.x, l.z);
    const M = new THREE.Matrix4().makeTranslation(l.x, y, l.z);
    B.add('iron', CYL, mtx(M, 0, 0.3, 0, 0, 0, 0, 0.028, 0.6, 0.028), 0x1c2a22);
    B.add('iron', BOX, mtx(M, 0, 0.62, 0, 0, 0, 0, 0.07, 0.015, 0.07), 0x1c2a22);
    B.add('glow', BOX, mtx(M, 0, 0.67, 0, 0, 0, 0, 0.05, 0.08, 0.05), new THREE.Color(3.2, 2.3, 1.2));
    B.add('iron', new THREE.ConeGeometry(0.055, 0.05, 4), mtx(M, 0, 0.735, 0, 0, Math.PI / 4, 0), 0x1c2a22);
    B.add('snow', new THREE.ConeGeometry(0.05, 0.025, 4), mtx(M, 0, 0.755, 0, 0, Math.PI / 4, 0), 0xffffff);
    B.add('green', new THREE.TorusGeometry(0.03, 0.01, 5, 10), mtx(M, 0, 0.45, 0.02, 0, 0, 0), 0x175a2c);
    // light pool conformed to the ground
    const pool = new THREE.CircleGeometry(0.7, 20, 0, Math.PI * 2);
    pool.rotateX(-Math.PI / 2);
    const pp = pool.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setY(i, height(l.x + pp.getX(i), l.z + pp.getZ(i)) - y + 0.02);
    const pm = new THREE.Mesh(pool, poolMat); pm.position.set(l.x, y, l.z); pm.renderOrder = 2;
    group.add(pm);
    glowSpots.push(new THREE.Vector3(l.x, y + 0.67, l.z));
  }
  const haloMat = new THREE.SpriteMaterial({ map: lampTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(1.3, 1.0, 0.7) });
  for (const p of glowSpots) { const s = new THREE.Sprite(haloMat); s.position.copy(p); s.scale.set(0.42, 0.42, 1); group.add(s); }

  // ---- snowmen ----
  for (const s of layout.snowmen) {
    const y = height(s.x, s.z);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(s.x, y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rot), new THREE.Vector3(1.3, 1.3, 1.3));
    B.add('snowball', SPHERE, mtx(M, 0, 0.07, 0, 0, 0, 0, 0.16, 0.15, 0.16), 0xffffff);
    B.add('snowball', SPHERE, mtx(M, 0, 0.18, 0, 0, 0, 0, 0.12, 0.11, 0.12), 0xffffff);
    B.add('snowball', SPHERE, mtx(M, 0, 0.27, 0, 0, 0, 0, 0.085, 0.085, 0.085), 0xffffff);
    B.add('iron', CYL, mtx(M, 0, 0.325, 0, 0, 0, 0, 0.07, 0.008, 0.07), 0x111111);
    B.add('iron', CYL, mtx(M, 0, 0.35, 0, 0, 0, 0, 0.05, 0.05, 0.05), 0x111111);
    B.add('brick', new THREE.ConeGeometry(0.008, 0.05, 6), mtx(M, 0, 0.27, 0.06, Math.PI / 2, 0, 0), 0xff7a1a);
    B.add('wall', new THREE.TorusGeometry(0.045, 0.012, 5, 12), mtx(M, 0, 0.225, 0, Math.PI / 2, 0, 0), 0xc0182a);
    for (const e of [-1, 1]) B.add('iron', SPHERE, mtx(M, e * 0.016, 0.285, 0.038, 0, 0, 0, 0.008, 0.008, 0.008), 0x111111);
    for (const e of [-1, 1]) B.add('wood', CYL, mtx(M, e * 0.09, 0.2, 0, 0, 0, e * 1.0, 0.006, 0.1, 0.006), 0x4a2c16);
  }

  // ---- materials + build ----
  const winTex = windowTexture();
  const materials = {
    wall: snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { amount: 0.6, glitter: false }),
    roof: snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { amount: 1, bias: 0.12 }),
    snow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, color: 0xf2f6ff }),
    snowball: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: 0xf6f8ff }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    brick: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    green: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    iron: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffc95a, metalness: 1, roughness: 0.25 }),
    ice: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }),
    glass: new THREE.MeshBasicMaterial({ vertexColors: true, map: winTex }),
    dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.5 }),
    stained: new THREE.MeshBasicMaterial({ vertexColors: true, map: stainedTexture() }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    pine: snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { amount: 0.85 }),
  };
  B.build(materials, group);

  // ---- pines (instanced) ----
  const tiers = [];
  for (let k = 0; k < 4; k++) {
    const g = new THREE.ConeGeometry(0.17 - k * 0.032, 0.24, 9, 1);
    // jag the hem so the tiers read as boughs
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.1) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) - 0.025 * (0.5 + 0.5 * Math.sin(a * 9))); }
    g.translate(0, 0.17 + k * 0.13, 0);
    g.computeVertexNormals();
    tiers.push(g);
  }
  const trunk = new THREE.CylinderGeometry(0.018, 0.024, 0.14, 6); trunk.translate(0, 0.07, 0);
  const pineGeo = mergeGeometries([...tiers.map((g) => g.toNonIndexed()), trunk.toNonIndexed()]);
  const pc = new Float32Array(pineGeo.attributes.position.count * 3);
  for (let i = 0; i < pineGeo.attributes.position.count; i++) {
    const isTrunk = pineGeo.attributes.position.getY(i) < 0.12 && Math.hypot(pineGeo.attributes.position.getX(i), pineGeo.attributes.position.getZ(i)) < 0.03;
    const c = isTrunk ? [0.25, 0.15, 0.08] : [0.07, 0.24, 0.13];
    pc.set(c, i * 3);
  }
  pineGeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const pines = new THREE.InstancedMesh(pineGeo, materials.pine, layout.pines.length);
  const tint = new THREE.Color();
  layout.pines.forEach((p, i) => {
    const y = height(p.x, p.z) - 0.02;
    pines.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(p.s, p.s * (0.9 + p.tint * 0.35), p.s)));
    tint.setHSL(0.36 + p.tint * 0.06, 0.5, 0.35 + p.tint * 0.3); pines.setColorAt(i, tint);
  });
  pines.castShadow = true; pines.receiveShadow = true;
  group.add(pines);

  // ---- eave bulbs (instanced, twinkling) ----
  const pal = [new THREE.Color(3, 0.4, 0.3), new THREE.Color(0.4, 2.6, 0.6), new THREE.Color(0.6, 1.0, 3.2), new THREE.Color(3, 2.2, 0.6)];
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.013, 6, 4), new THREE.MeshBasicMaterial(), bulbs.length);
  bulbs.forEach((b, i) => { bm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(b.p.x, b.p.y, b.p.z)); bm.setColorAt(i, pal[b.k]); b.ph = Math.random() * 100; });
  group.add(bm);
  const col = new THREE.Color();
  let blinkAcc = 0;
  animated.push((dt, t) => {
    blinkAcc += dt; if (blinkAcc < 0.05) return; blinkAcc = 0;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      const v = 0.55 + 0.45 * Math.sin(t * 1.6 + b.ph);
      bm.setColorAt(i, col.copy(pal[b.k]).multiplyScalar(0.4 + v * 0.8));
    }
    bm.instanceColor.needsUpdate = true;
  });

  // ---- chimney smoke ----
  const S = chimneys.length * 9;
  const sp = new Float32Array(S * 3), sa = new Float32Array(S);
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sgeo.setAttribute('aT', new THREE.BufferAttribute(sa, 1));
  for (let i = 0; i < S; i++) { const c = chimneys[i % chimneys.length]; sp.set([c.x, c.y, c.z], i * 3); sa[i] = Math.random(); }
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 300 } },
    vertexShader: `attribute float aT; uniform float uTime, uScale; varying float vA;
      void main(){ float t = fract(aT + uTime * 0.12); vec3 p = position + vec3(t * 0.35 + sin(t * 6.0 + aT * 30.0) * 0.04, t * 0.9, sin(aT * 40.0) * 0.05 * t);
        vA = smoothstep(0.0, 0.12, t) * (1.0 - t); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.05 + t * 0.22) * uScale / -mv.z; }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.62, 0.65, 0.72), smoothstep(0.5, 0.1, r) * vA * 0.35); }`,
  });
  const smoke = new THREE.Points(sgeo, smokeMat); smoke.frustumCulled = false;
  group.add(smoke);
  animated.push((dt, t) => { smokeMat.uniforms.uTime.value = t; });

  return {
    group,
    update: (dt, t) => { for (const a of animated) a(dt, t); },
    setScale: (k) => { smokeMat.uniforms.uScale.value = k; },
    counts: { bulbs: bulbs.length, chimneys: chimneys.length },
    rooftops,
  };
}
