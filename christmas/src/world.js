// Pure-math description of the diorama world: terrain height and the train route.
// No three.js here, so tools/ can import it under node to check the design.

export const WORLD = {
  radius: 10.4,          // snow disc radius
  plateauY: 3.3,         // height of the hilltop the tree stands on
  plateauR: 2.6,         // flat hilltop radius
  hillFoot: 7.2,         // hill fades to village level here
  villageY: 0.1,
  trackLift: 0.04,       // ballast top above the cut
  tunnelCover: 1.4,
  scale: 1.8,           // train + track + tunnel scale     // terrain this far above the rail = inside the tunnel
};

// ---------- deterministic noise ----------
function hash2(ix, iy) {
  let h = ix * 374761393 + iy * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * (vnoise(x * f, y * f) * 2 - 1); f *= 2.03; a *= 0.5; }
  return s;
}
export const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// ---------- natural terrain (before the railway is cut in) ----------
// The hill is slightly lobed so it doesn't read as a lathe, and has a rocky
// spur reaching toward the village where the tunnel comes out.
export const SPUR_ANGLE = 0.66;   // radians, measured atan2(z, x) (route angles use -z)
export function hillNatural(x, z) {
  const r = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const warp = 1 + 0.05 * Math.sin(3 * a + 1.1) + 0.035 * Math.sin(5 * a + 2.3);
  const rw = r / warp;
  let h = WORLD.plateauY * smoothstep(WORLD.hillFoot, WORLD.plateauR, rw);
  // spur: a ridge along SPUR_ANGLE
  let da = Math.atan2(Math.sin(a - SPUR_ANGLE), Math.cos(a - SPUR_ANGLE));
  const ridge = Math.exp(-(da * da) / (2 * 0.38 * 0.38));
  h += 1.75 * ridge * smoothstep(6.9, 5.9, r) * smoothstep(2.5, 4.6, r);
  const kx = Math.cos(KNOLL.a) * KNOLL.r, kz = -Math.sin(KNOLL.a) * KNOLL.r;
  const kd2 = (x - kx) ** 2 + (z - kz) ** 2;
  h += KNOLL.h * Math.exp(-kd2 / (2 * KNOLL.s * KNOLL.s)) * (0.85 + 0.3 * fbm(x * 2.1, z * 2.1, 2));
  // rolling bumps on the slopes, calmer on the plateau and the village floor
  const slopeMask = smoothstep(WORLD.plateauR - 0.2, WORLD.plateauR + 0.8, r) * smoothstep(9.8, 6.0, r);
  h += 0.32 * fbm(x * 0.42 + 3.1, z * 0.42 - 1.7) * slopeMask;
  // village floor undulation
  h += WORLD.villageY + 0.07 * fbm(x * 0.3 - 5, z * 0.3 + 2, 3) * smoothstep(6, 8, r);
  // gentle lip toward the rim so the snow "cake" edge is level
  h = h * (1 - smoothstep(9.7, WORLD.radius, r)) + WORLD.villageY * smoothstep(9.7, WORLD.radius, r);
  return h;
}

// ---------- the railway ----------
// Route (theta grows counter-clockwise, three full turns):
//   V  village straight run past the station        (outer ring, low)
//   A  visible climb, a ledge cut spiralling up the hill
//   T  loop around the foot of the great tree       (on the plateau)
//   D  dives into a trench, then a hidden helix inside the hill,
//      bursts out of the rock spur and rejoins the village run.
// D crosses under A twice, always deep inside the hill.
const DEG = Math.PI / 180;
// knots: [thetaDeg, radius], periodic over ROUTE.total
const R_KNOTS = [
  [0, 7.85], [22, 8.3], [50, 8.4], [90, 8.4], [130, 8.2], [180, 7.6], [230, 6.6], [290, 5.3],
  [350, 4.5], [420, 3.75], [480, 3.0], [525, 2.45], [560, 2.22], [600, 2.2], [650, 2.2], [700, 2.2],
  [725, 2.22], [750, 2.24], [790, 2.3], [830, 2.48], [875, 2.8], [920, 3.15], [965, 3.55],
  [995, 3.9], [1018, 4.35], [1037, 5.0], [1053, 5.95], [1067, 6.95],
];
export const ROUTE = {
  climbStart: 90, climbEnd: 560, loopEnd: 712, diveEnd: 1040, total: 1080,
};
// A rocky knoll on the plateau rim: the top tunnel mouth is cut into it.
export const KNOLL = { a: 31 * Math.PI / 180, r: 2.7, h: 2.2, s: 0.7 };

function catmull1(knots, x) {
  const T = ROUTE.total;
  x = ((x % T) + T) % T;
  const n = knots.length;
  const K = (j) => { const q = ((j % n) + n) % n; const w = Math.floor(j / n); return [knots[q][0] + w * T, knots[q][1]]; };
  let i = 0;
  while (K(i + 1)[0] <= x) i++;
  while (K(i)[0] > x) i--;
  const p0 = K(i - 1), p1 = K(i), p2 = K(i + 1), p3 = K(i + 2);
  const t = (x - p1[0]) / (p2[0] - p1[0]);
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]);
  const m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}

function routeRadius(th) { return catmull1(R_KNOTS, th); }

// Height: village flat, climb follows the hillside (cut slightly in), loop on
// the plateau, dive drops through the trench then down the helix.
function routeHeight(th, x, z) {
  const { climbStart, climbEnd, loopEnd, diveEnd, total } = ROUTE;
  const flat = 0.16;
  if (th < climbStart) return flat;
  if (th < climbEnd) {
    const t = (th - climbStart) / (climbEnd - climbStart);
    // a smooth constant-ish grade from flat to plateau
    const g = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
    return flat + (WORLD.plateauY - flat) * g;
  }
  if (th < loopEnd) return WORLD.plateauY;
  if (th < diveEnd) {
    const t = (th - loopEnd) / (diveEnd - loopEnd);
    // gentle dip into the knoll, then (hidden) the helix drops fast early
    const dip = 0.2 * smoothstep(0, 0.14, t);
    const u = Math.min(1, Math.max(0, (t - 0.15) / 0.8));
    const helix = (WORLD.plateauY - 0.2 - flat) * (1 - Math.pow(1 - u, 3.4)) * smoothstep(0, 0.06, u);
    return WORLD.plateauY - dip - helix;
  }
  return flat;
}

// Sample the route densely: returns {pts:[{x,y,z,th}], length}
export function sampleRoute(step = 0.05) {
  const raw = [];
  const N = 6000;
  for (let i = 0; i < N; i++) {
    const thd = (i / N) * ROUTE.total;
    const r = routeRadius(thd);
    const a = thd * DEG;
    const x = Math.cos(a) * r, z = -Math.sin(a) * r;  // CCW seen from above (+y)
    raw.push({ x, z, th: thd, y: routeHeight(thd, x, z) });
  }
  // smooth heights a bit (kills knot kinks), cyclic
  for (let pass = 0; pass < 6; pass++) {
    const ys = raw.map((p) => p.y);
    for (let i = 0; i < N; i++) {
      let s = 0; for (let k = -12; k <= 12; k++) s += ys[(i + k + N) % N];
      raw[i].y = s / 25;
    }
  }
  // resample at uniform arc length
  const cum = [0];
  for (let i = 1; i <= N; i++) {
    const a = raw[i - 1], b = raw[i % N];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const length = cum[N];
  const M = Math.round(length / step);
  const pts = [];
  let j = 0;
  for (let k = 0; k < M; k++) {
    const s = (k / M) * length;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    const a = raw[j], b = raw[(j + 1) % N];
    pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, th: a.th + (((b.th - a.th + ROUTE.total) % ROUTE.total)) * f, s });
  }
  // tunnel flag: inside the dive, wherever the natural hill covers the rail
  const { loopEnd, diveEnd } = ROUTE;
  let first = -1, last = -1;
  pts.forEach((p, i) => {
    p.cover = hillNatural(p.x, p.z) - p.y;
    if (p.th > loopEnd && p.th < diveEnd + 25 && p.cover > WORLD.tunnelCover) { if (first < 0) first = i; last = i; }
  });
  pts.forEach((p, i) => { p.tunnel = i >= first && i <= last; });
  return { pts, length, portalIn: first, portalOut: last };
}

// ---------- village layout (pure data) ----------
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P = (deg, r) => ({ x: Math.cos(deg * DEG) * r, z: -Math.sin(deg * DEG) * r });
const faceOut = (x, z) => Math.atan2(x, z);   // rotation.y that points local +z away from the centre

export function villageLayout(route) {
  const rnd = mulberry(1225);
  const surf = route.pts.filter((p, i) => !p.tunnel || Math.abs(i - route.portalIn) < 12 || Math.abs(i - route.portalOut) < 12);
  const portals = [route.pts[route.portalIn], route.pts[route.portalOut]];
  const trackDist = (x, z) => { let m = 99; for (let i = 0; i < surf.length; i += 2) { const p = surf[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const portalDist = (x, z) => Math.min(...portals.map((p) => Math.hypot(p.x - x, p.z - z)));
  const items = [];   // {x,z,rad}
  const free = (x, z, rad, trackGap = 0.38) => {
    const r = Math.hypot(x, z);
    if (r + rad > WORLD.radius - 0.15) return false;
    if (trackDist(x, z) < rad + trackGap) return false;
    if (portalDist(x, z) < rad + 1.2) return false;
    for (const it of items) if (Math.hypot(it.x - x, it.z - z) < it.rad + rad) return false;
    return true;
  };
  const grade = (x, z) => { const e = 0.25; return Math.hypot(hillNatural(x + e, z) - hillNatural(x - e, z), hillNatural(x, z + e) - hillNatural(x, z - e)) / (2 * e); };

  const buildings = [];
  const place = (b, gap = 0.38) => {
    if (!free(b.x, b.z, b.rad, gap)) return false;
    items.push({ x: b.x, z: b.z, rad: b.rad });
    // pad height: the lowest corner, so nothing floats
    let y = 99; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; y = Math.min(y, hillNatural(b.x + Math.cos(a) * b.rad * 0.8, b.z + Math.sin(a) * b.rad * 0.8)); }
    b.y = Math.max(WORLD.villageY - 0.05, y);
    buildings.push(b); return true;
  };
  // landmarks
  { const p = P(222, 8.75); place({ type: 'church', ...p, rot: faceOut(p.x, p.z), rad: 1.35 }); }
  { const p = P(46, 9.45); place({ type: 'station', ...p, rot: faceOut(p.x, p.z) + Math.PI, rad: 0.62 }, 0.1); }
  { const p = P(284, 8.3); place({ type: 'pond', ...p, rot: 0, rad: 0.95 }); }
  { const p = P(258, 8.75); place({ type: 'bandstand', ...p, rot: faceOut(p.x, p.z), rad: 0.7 }); }
  // cottages
  const PALETTE = [0xf1e3c6, 0xb03a2e, 0x6d8fb0, 0x2f6b4f, 0xe0b04a, 0xf7f4ee, 0x8c5a3c, 0xc96f8a, 0x7a9a6a];
  const ROOFS = [0x3b3f4a, 0x5a2f26, 0x2c3e55, 0x4a4036, 0x263238];
  const tryHouse = (deg, r) => {
    const p = P(deg + (rnd() - 0.5) * 4, r + (rnd() - 0.5) * 0.4);
    const w = 0.85 + rnd() * 0.35, d = 0.72 + rnd() * 0.25;
    const big = rnd() < 0.45;
    const b = { type: 'house', ...p, rot: faceOut(p.x, p.z) + (rnd() - 0.5) * 0.6, w, d, h: big ? 0.88 + rnd() * 0.14 : 0.6 + rnd() * 0.12,
      wall: PALETTE[Math.floor(rnd() * PALETTE.length)], roof: ROOFS[Math.floor(rnd() * ROOFS.length)], seed: Math.floor(rnd() * 1e6), rad: Math.hypot(w, d + 0.3) * 0.6 };
    if (grade(p.x, p.z) > 0.7) return false;
    return place(b, 0.6);
  };
  // main village first (in front of the default view), then outlying cottages
  let n = 0;
  for (let k = 0; k < 900 && n < 16; k++) if (tryHouse(186 + rnd() * 134, 7.2 + rnd() * 2.5)) n++;
  for (let k = 0; k < 900 && n < 22; k++) if (tryHouse(rnd() * 180, 6.0 + rnd() * 3.6)) n++;

  // lamps along the village edge and by the station
  const lamps = [];
  for (let deg = 190; deg <= 318; deg += 13) { const p = P(deg, 7.85 + (deg % 2) * 0.1); if (free(p.x, p.z, 0.08, 0.25)) { items.push({ ...p, rad: 0.1 }); lamps.push(p); } }
  for (const deg of [32, 42, 54, 64]) { const p = P(deg, 8.82); if (free(p.x, p.z, 0.05, 0.22)) { items.push({ ...p, rad: 0.08 }); lamps.push(p); } }

  // snowmen
  const snowmen = [];
  for (const [deg, r] of [[268, 9.4], [205, 8.0], [70, 6.6], [300, 9.1], [150, 9.6], [262, 7.6], [296, 7.3], [235, 9.7], [110, 9.7], [20, 9.65], [312, 8.4], [190, 9.6]]) { const p = P(deg, r); if (free(p.x, p.z, 0.16)) { items.push({ ...p, rad: 0.18 }); snowmen.push({ ...p, rot: faceOut(p.x, p.z) + (rnd() - 0.5) }); } }

  // pines: forest on the hill slopes, scattered round the rim
  const pines = [];
  let tries = 0;
  while (pines.length < 200 && tries++ < 20000) {
    const a = rnd() * Math.PI * 2, r = 2.95 + Math.sqrt(rnd()) * 7.0;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const onHill = r < WORLD.hillFoot;
    if (!onHill && rnd() < 0.55) continue;
    const s = 0.8 + rnd() * 0.75 * (onHill ? 1 : 1.3);
    const rad = 0.13 * s;
    if (grade(x, z) > 1.1) continue;
    if (!free(x, z, rad + 0.05, 0.35)) continue;
    items.push({ x, z, rad: rad + 0.04 });
    pines.push({ x, z, s, rot: rnd() * Math.PI * 2, tint: rnd() });
  }
  const pads = buildings.map((b) => ({ x: b.x, z: b.z, r: b.rad * 0.9, y: b.y }));
  return { buildings, lamps, pines, snowmen, pads };
}
