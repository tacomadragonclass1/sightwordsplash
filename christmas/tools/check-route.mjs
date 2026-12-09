// Sanity-check the railway design: crossings, tunnel cover, grades, curvature.
// usage: node christmas/tools/check-route.mjs
import { sampleRoute, hillNatural, ROUTE } from '../src/world.js';

const { pts, length, portalIn, portalOut } = sampleRoute(0.05);
console.log(`length ${length.toFixed(1)}  samples ${pts.length}`);
console.log(`portal in  #${portalIn} th=${pts[portalIn].th.toFixed(0)} r=${Math.hypot(pts[portalIn].x, pts[portalIn].z).toFixed(2)} y=${pts[portalIn].y.toFixed(2)}`);
console.log(`portal out #${portalOut} th=${pts[portalOut].th.toFixed(0)} r=${Math.hypot(pts[portalOut].x, pts[portalOut].z).toFixed(2)} y=${pts[portalOut].y.toFixed(2)}`);
const tunnelLen = pts.filter((p) => p.tunnel).length * 0.05;
console.log(`tunnel length ${tunnelLen.toFixed(1)} (${(100 * tunnelLen / length).toFixed(0)}%)`);

// min cover inside tunnel
let minCover = 9, at = -1;
pts.forEach((p, i) => { if (p.tunnel && p.cover < minCover) { minCover = p.cover; at = i; } });
console.log(`min natural cover in tunnel ${minCover.toFixed(2)} at th=${pts[at].th.toFixed(0)}`);

// close approaches between non-neighbouring samples
const N = pts.length;
const issues = [];
for (let i = 0; i < N; i += 2) {
  for (let j = i + 1; j < N; j += 2) {
    const ds = Math.min(Math.abs(pts[i].s - pts[j].s), length - Math.abs(pts[i].s - pts[j].s));
    if (ds < 3) continue;
    const a = pts[i], b = pts[j];
    const dxz = Math.hypot(a.x - b.x, a.z - b.z);
    if (dxz > 1.1) continue;
    const dy = Math.abs(a.y - b.y);
    const kind = a.tunnel && b.tunnel ? 'TT' : a.tunnel || b.tunnel ? 'ST' : 'SS';
    issues.push({ kind, dxz, dy, thA: a.th, thB: b.th, i, j });
  }
}
const worst = {};
for (const q of issues) {
  const key = q.kind + Math.round(q.thA / 20) + ':' + Math.round(q.thB / 20);
  if (!worst[key] || q.dxz < worst[key].dxz) worst[key] = q;
}
const list = Object.values(worst).sort((a, b) => a.thA - b.thA);
for (const q of list) {
  const bad = (q.kind === 'SS' && q.dxz < 1.3) || (q.kind === 'ST' && q.dy < 1.2 && q.dxz < 0.95);
  console.log(`${bad ? '!!' : '  '} ${q.kind} th ${q.thA.toFixed(0)} vs ${q.thB.toFixed(0)}  dxz ${q.dxz.toFixed(2)} dy ${q.dy.toFixed(2)}`);
}

// grade + curvature on visible track
let maxG = 0, gAt = 0, minR = 99, rAt = 0;
for (let i = 0; i < N; i++) {
  const a = pts[(i - 10 + N) % N], b = pts[i], c = pts[(i + 10) % N];
  if (!b.tunnel) {
    const g = Math.abs(c.y - a.y) / Math.hypot(c.x - a.x, c.z - a.z);
    if (g > maxG) { maxG = g; gAt = b.th; }
    const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ac = Math.hypot(c.x - a.x, c.z - a.z);
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
    const R = area > 1e-9 ? (ab * bc * ac) / (4 * area) : 99;
    if (R < minR) { minR = R; rAt = b.th; }
  }
}
console.log(`visible max grade ${(maxG * 100).toFixed(0)}% at th=${gAt.toFixed(0)};  min curve radius ${minR.toFixed(2)} at th=${rAt.toFixed(0)}`);
// how deep do the visible cuts get / how high the fills
let maxCut = 0, maxFill = 0, cAt = 0, fAt = 0;
for (const p of pts) if (!p.tunnel) {
  const d = hillNatural(p.x, p.z) - p.y;
  if (d > maxCut) { maxCut = d; cAt = p.th; }
  if (-d > maxFill) { maxFill = -d; fAt = p.th; }
}
console.log(`max cut ${maxCut.toFixed(2)} at th=${cAt.toFixed(0)}  max fill ${maxFill.toFixed(2)} at th=${fAt.toFixed(0)}`);
