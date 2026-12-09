// The sight word match game: four presents down each side of the screen.
// Tap one, then hunt on the other side for the same word. A miss re-wraps both.
import * as THREE from 'three';
import { sfx } from './sfx.js';

export const WORD_LISTS = {
  'Pre-primer': 'a and away big blue can come down find for funny go help here I in is it jump little look make me my not one play red run said see the three to two up we where yellow you'.split(' '),
  'Primer': 'all am are at ate be black brown but came did do eat four get good have he into like must new no now on our out please pretty ran ride saw say she so soon that there they this too under want was well went what white who will with yes'.split(' '),
  'First grade': 'after again an any as ask by could every fly from give going had has her him his how just know let live may of old once open over put round some stop take thank them then think walk were when'.split(' '),
  'Second grade': "always around because been before best both buy call cold does don't fast first five found gave goes green its made many off or pull read right sing sit sleep tell their these those upon us use very wash which why wish work would write your".split(' '),
};

const ease = {
  outBack: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; },
  outCubic: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- wrapping paper ----------
const PAPERS = [
  { bg: '#c8102e', fg: '#ffffff', kind: 'dots', ribbon: 0xffd25e },
  { bg: '#0f6b3a', fg: '#f4d35e', kind: 'stars', ribbon: 0xd8101e },
  { bg: '#1d4fa8', fg: '#e9f2ff', kind: 'flakes', ribbon: 0xf2f2f2 },
  { bg: '#f2efe6', fg: '#c8102e', kind: 'stripes', ribbon: 0x0f6b3a },
  { bg: '#7a1a8a', fg: '#ffd25e', kind: 'dots', ribbon: 0xffd25e },
  { bg: '#d4a017', fg: '#7a0f1a', kind: 'stars', ribbon: 0x7a0f1a },
  { bg: '#b0d8f0', fg: '#ffffff', kind: 'flakes', ribbon: 0x1d4fa8 },
  { bg: '#1a1a2e', fg: '#ffd25e', kind: 'stripes', ribbon: 0xc8102e },
];
function paperTexture(p) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = p.bg; g.fillRect(0, 0, 256, 256);
  g.fillStyle = p.fg; g.strokeStyle = p.fg;
  if (p.kind === 'dots') { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 6, 0, 7); g.fill(); } }
  if (p.kind === 'stripes') { g.lineWidth = 14; for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(k * 40, 0); g.lineTo(k * 40 + 256, 256); g.stroke(); } }
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  if (p.kind === 'stars') { for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) star(x * 52 + (y % 2) * 26 + 13, y * 52 + 26, 11); }
  if (p.kind === 'flakes') {
    g.lineWidth = 3; g.lineCap = 'round';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + (y % 2) * 32 + 16, cy = y * 64 + 32;
      for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13); g.stroke(); }
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- word card ----------
function cardTexture(word) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 288); grd.addColorStop(0, '#fffaf0'); grd.addColorStop(1, '#f6e8cf');
  g.fillStyle = grd; g.beginPath(); g.roundRect(8, 8, 496, 272, 36); g.fill();
  g.lineWidth = 10; g.strokeStyle = '#d6a537'; g.stroke();
  g.lineWidth = 3; g.strokeStyle = '#c8102e'; g.beginPath(); g.roundRect(26, 26, 460, 236, 24); g.stroke();
  // holly corners
  const holly = (x, y) => { g.fillStyle = '#1f7a3e'; g.beginPath(); g.ellipse(x - 10, y, 12, 6, -0.5, 0, 7); g.ellipse(x + 10, y, 12, 6, 0.5, 0, 7); g.fill(); g.fillStyle = '#d0101c'; g.beginPath(); g.arc(x, y + 2, 5, 0, 7); g.fill(); };
  holly(54, 50); holly(458, 50); holly(54, 240); holly(458, 240);
  let size = 170;
  g.font = `700 ${size}px Andika, sans-serif`;
  while (g.measureText(word).width > 400 && size > 60) { size -= 6; g.font = `700 ${size}px Andika, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#1b2440'; g.fillText(word, 256, 152);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function roundedBoxGeo(w, h, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2 + r, y = -d / 2 + r, W = w - 2 * r, D = d - 2 * r;
  s.moveTo(x, y - r); s.lineTo(x + W, y - r); s.quadraticCurveTo(x + W + r, y - r, x + W + r, y);
  s.lineTo(x + W + r, y + D); s.quadraticCurveTo(x + W + r, y + D + r, x + W, y + D + r);
  s.lineTo(x, y + D + r); s.quadraticCurveTo(x - r, y + D + r, x - r, y + D); s.lineTo(x - r, y); s.quadraticCurveTo(x - r, y - r, x, y - r);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * r * 0.6, bevelEnabled: true, bevelThickness: r * 0.6, bevelSize: r * 0.6, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, r * 0.6, 0);
  // box-project uvs so the paper pattern wraps nicely
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ay > 0.6) uv.setXY(i, p.getX(i) * 1.6, p.getZ(i) * 1.6);
    else if (ax > 0.6) uv.setXY(i, p.getZ(i) * 1.6, p.getY(i) * 1.6);
    else uv.setXY(i, p.getX(i) * 1.6, p.getY(i) * 1.6);
  }
  return g;
}

function bowGeometry() {
  const parts = [];
  for (const s of [-1, 1]) {
    const loop = new THREE.TorusGeometry(0.13, 0.04, 8, 20);
    loop.scale(1, 0.8, 0.5); loop.rotateY(Math.PI / 2); loop.rotateZ(s * 0.5); loop.translate(s * 0.12, 0.09, 0);
    parts.push(loop);
    const tail = new THREE.BoxGeometry(0.07, 0.012, 0.22); tail.rotateY(s * 0.6); tail.translate(s * 0.08, 0.01, 0.1);
    parts.push(tail);
  }
  const knot = new THREE.SphereGeometry(0.06, 10, 8); knot.scale(1, 0.8, 0.9); knot.translate(0, 0.05, 0);
  parts.push(knot);
  return parts;
}

export function createGame({ envTexture, onMatch, onWin, onPick }) {
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  scene.environmentIntensity = 0.9;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0, 14);
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x2a1a30, 1.3));
  const key = new THREE.DirectionalLight(0xffe4c0, 2.6); key.position.set(2, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb6ff, 1.4); rim.position.set(-4, 2, -3); scene.add(rim);

  const bodyGeo = roundedBoxGeo(1, 0.78, 1, 0.06);
  const lidGeo = roundedBoxGeo(1.08, 0.22, 1.08, 0.05);
  const bowParts = bowGeometry();
  const hitGeo = new THREE.BoxGeometry(1.3, 1.4, 1.3);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const cardGeo = new THREE.PlaneGeometry(1.25, 0.703);
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,230,160,1)'); gr.addColorStop(0.4, 'rgba(255,200,90,.35)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

  const presents = [];
  for (let side = 0; side < 2; side++) for (let row = 0; row < 4; row++) {
    const paper = PAPERS[(side * 4 + row * 3) % PAPERS.length];
    const tex = paperTexture(paper);
    const wrap = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: paper.ribbon, roughness: 0.3, metalness: 0.45, emissive: paper.ribbon, emissiveIntensity: 0.05 });
    const root = new THREE.Group();
    const pivot = new THREE.Group(); root.add(pivot);
    const body = new THREE.Mesh(bodyGeo, wrap); pivot.add(body);
    for (const rot of [0, Math.PI / 2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 1.02), ribbonMat);
      band.rotation.y = rot; band.position.y = 0.39; pivot.add(band);
    }
    const lid = new THREE.Group(); lid.position.y = 0.7; pivot.add(lid);
    const lidMesh = new THREE.Mesh(lidGeo, wrap); lid.add(lidMesh);
    for (const rot of [0, Math.PI / 2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.235, 1.1), ribbonMat);
      band.rotation.y = rot; band.position.y = 0.11; lid.add(band);
    }
    const bow = new THREE.Group(); bow.position.y = 0.22;
    for (const g of bowParts) bow.add(new THREE.Mesh(g, ribbonMat));
    lid.add(bow);
    const card = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, color: new THREE.Color(0.82, 0.82, 0.82) }));
    card.visible = false;
    pivot.add(card);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    halo.scale.set(2.2, 1.6, 1); pivot.add(halo);
    const hit = new THREE.Mesh(hitGeo, hitMat); hit.position.y = 0.5; pivot.add(hit);
    scene.add(root);
    const p = { side, row, root, pivot, body, lid, bow, card, halo, hit, word: '', state: 'closed', o: 0, anim: null, shake: -9, hover: 0, matchedAt: -9, enter: 0, ph: Math.random() * 6 };
    hit.userData.present = p;
    presents.push(p);
  }

  // ---------- sparkles ----------
  const SP = 500;
  const spPos = new Float32Array(SP * 3), spCol = new Float32Array(SP * 3), spLife = new Float32Array(SP);
  const spVel = Array.from({ length: SP }, () => new THREE.Vector3());
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
  spGeo.setAttribute('aLife', new THREE.BufferAttribute(spLife, 1));
  const spMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aLife; uniform float uScale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aLife <= 0.0 ? 0.0 : (0.05 + 0.1 * aLife) * uScale / -mv.z; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
      float a = smoothstep(0.5, 0.0, r) + smoothstep(0.08, 0.0, abs(d.x)) * smoothstep(0.5, 0.0, abs(d.y)) * 0.6 + smoothstep(0.08, 0.0, abs(d.y)) * smoothstep(0.5, 0.0, abs(d.x)) * 0.6;
      gl_FragColor = vec4(vC * a * vL * 2.5, 1.0); }`,
  });
  const sparks = new THREE.Points(spGeo, spMat); sparks.frustumCulled = false; scene.add(sparks);
  let spNext = 0;
  const burst = (pos, n, palette, speed = 2.2) => {
    for (let k = 0; k < n; k++) {
      const i = spNext; spNext = (spNext + 1) % SP;
      spPos.set([pos.x, pos.y, pos.z], i * 3);
      const c = palette[k % palette.length]; spCol.set([c.r, c.g, c.b], i * 3);
      spVel[i].set(Math.random() - 0.5, Math.random() * 0.9 - 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      spLife[i] = 1 + Math.random() * 0.3;
    }
  };
  const GOLD = [new THREE.Color(1, 0.8, 0.3), new THREE.Color(1, 0.95, 0.7), new THREE.Color(1, 0.55, 0.2)];
  const FESTIVE = [new THREE.Color(1, 0.25, 0.2), new THREE.Color(0.3, 1, 0.4), new THREE.Color(0.35, 0.6, 1), new THREE.Color(1, 0.85, 0.3)];

  // ---------- layout ----------
  let unit = 1;
  function layout(w, h) {
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const hw = hh * camera.aspect;
    // a 2x2 cluster in each bottom corner, everything below the halfway line so
    // small children can reach them on a big classroom screen
    unit = Math.min(hw * 0.1, hh * 0.19);
    const gapX = unit * 1.45, gapY = unit * 1.5;
    const yBottom = -hh * 0.84;                       // base of the lower row
    const margin = hw * 0.035 + unit * 0.75;
    for (const p of presents) {
      const col = p.row & 1, row = p.row >> 1;        // row 0 = upper
      const xOuter = hw - margin;
      const x = (p.side ? 1 : -1) * (xOuter - col * gapX);
      const y = yBottom + (1 - row) * gapY;
      p.home = new THREE.Vector3(x, y, 0);
      p.root.scale.setScalar(unit);
      p.pivot.rotation.set(0.32, (p.side ? -1 : 1) * 0.45, 0);
    }
    spMat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  // ---------- rounds ----------
  let level = 'Pre-primer';
  let custom = null;
  let words = [];
  let first = null, busy = false, matched = 0, roundT = 0, dealing = false;
  const recent = [];
  function pickWords() {
    const pool = custom || WORD_LISTS[level];
    let choices = shuffle(pool.filter((w) => !recent.includes(w)));
    if (choices.length < 4) choices = shuffle(pool);
    const out = choices.slice(0, 4);
    recent.push(...out); while (recent.length > Math.min(12, pool.length - 4)) recent.shift();
    return out;
  }
  function deal(first) {
    words = first ? first.slice(0, 4) : pickWords();
    if (first) recent.push(...words);
    const left = shuffle(words), right = shuffle(words);
    presents.forEach((p) => {
      p.word = p.side ? right[p.row] : left[p.row];
      if (p.card.material.map) p.card.material.map.dispose();
      p.card.material.map = cardTexture(p.word); p.card.material.needsUpdate = true;
      p.state = 'closed'; p.o = 0; p.anim = null; p.matchedAt = -9;
      p.enter = 0; p.enterDelay = p.row * 0.12 + p.side * 0.06;
    });
    first = null; busy = false; matched = 0; dealing = true; roundT = 0;
  }

  function animate(p, to, dur) { p.anim = { from: p.o, to, t: 0, dur }; }
  function open(p) { p.state = 'open'; animate(p, 1, 0.75); sfx.pop(); burst(worldOf(p, 0.9), 26, FESTIVE, 1.6); }
  function close(p) { p.state = 'closed'; animate(p, 0, 0.55); sfx.wrap(); }
  const wv = new THREE.Vector3();
  function worldOf(p, y) { return p.pivot.localToWorld(wv.set(0, y, 0)).clone(); }

  function pick(p) {
    if (dealing || busy) return;
    if (p.state === 'matched') { p.shake = time; p.bounce = time; return; }
    if (p.state === 'open') return;
    onPick?.(p);
    if (!first) { first = p; open(p); return; }
    if (first.side === p.side) { close(first); first = p; open(p); return; }
    open(p);
    const a = first, b = p; first = null; busy = true;
    if (a.word === b.word) {
      setTimeout(() => {
        a.state = b.state = 'matched'; a.matchedAt = b.matchedAt = time;
        sfx.match();
        burst(worldOf(a, 1.1), 70, GOLD, 2.6); burst(worldOf(b, 1.1), 70, GOLD, 2.6);
        matched++; busy = false;
        onMatch?.(a.word, matched);
        if (matched === 4) setTimeout(() => { sfx.win(); onWin?.(); for (const q of presents) burst(worldOf(q, 1.0), 40, FESTIVE, 3); setTimeout(() => { leaving = time; }, 2600); }, 700);
      }, 650);
    } else {
      setTimeout(() => { sfx.miss(); a.shake = b.shake = time; }, 900);
      setTimeout(() => { close(a); close(b); busy = false; }, 1700);
    }
  }

  // ---------- update ----------
  let time = 0, leaving = -1;
  function update(dt) {
    time += dt;
    if (leaving > 0) {
      const k = (time - leaving) / 0.9;
      if (k >= 1) { leaving = -1; deal(); }
    }
    for (const p of presents) {
      if (p.anim) {
        p.anim.t += dt;
        const k = clamp01(p.anim.t / p.anim.dur);
        p.o = p.anim.from + (p.anim.to - p.anim.from) * (p.anim.to > p.anim.from ? k : ease.inOut(k));
        if (k >= 1) p.anim = null;
      }
      const o = p.o;
      // bow pops off first, lid flies up and tips back, card rises out
      const kb = clamp01(o / 0.3), kl = clamp01((o - 0.08) / 0.55), kc = clamp01((o - 0.3) / 0.7);
      p.bow.position.y = 0.22 + kb * 0.5;
      p.bow.scale.setScalar(Math.max(0.001, 1 - kb * kb));
      p.bow.rotation.y = kb * 4;
      const kl2 = p.anim && p.anim.to > p.anim.from ? ease.outBack(kl) : ease.outCubic(kl);
      p.lid.position.set(0, 0.7 + kl2 * 0.4, -kl * 0.7);
      p.lid.rotation.set(-kl * 1.35, 0, kl * (p.side ? -0.25 : 0.25));
      const kc2 = ease.outBack(kc);
      p.card.visible = kc > 0.01;
      const cs = 0.35 + 0.85 * kc2;
      p.card.scale.setScalar(cs);
      p.card.position.set(0, 0.5 + kc2 * 0.62, 0.42 * kc);
      p.card.rotation.set(-p.pivot.rotation.x * 0.8, -p.pivot.rotation.y, 0);
      // matched glow + gentle float
      const m = p.state === 'matched' ? clamp01((time - p.matchedAt) / 0.4) : 0;
      p.halo.material.opacity = m * (0.32 + 0.1 * Math.sin(time * 3 + p.ph));
      p.halo.position.copy(p.card.position); p.halo.position.z -= 0.05;
      p.card.material.color.setScalar(0.82 + m * 0.06);
      // shake on a miss
      const sk = time - p.shake;
      const shake = sk < 0.6 ? Math.sin(sk * 42) * 0.12 * (1 - sk / 0.6) : 0;
      // entrance: drop in from above with a bounce
      let ey = 0;
      if (dealing) {
        const e = clamp01((roundT - p.enterDelay) / 0.7);
        p.enter = e;
        ey = (1 - ease.outBack(e)) * 6;
      }
      if (leaving > 0) ey = -ease.inOut(clamp01((time - leaving) / 0.9)) * 2 + 0;
      const lv = leaving > 0 ? clamp01((time - leaving) / 0.9) : 0;
      p.hover += ((p.hovering ? 1 : 0) - p.hover) * Math.min(1, dt * 10);
      const bob = Math.sin(time * 1.4 + p.ph) * 0.06;
      if (p.home) p.root.position.set(p.home.x, p.home.y + (ey + bob) * unit * (leaving > 0 ? 3 : 1), 0);
      p.root.scale.setScalar(unit * (1 + p.hover * 0.06) * (1 - lv));
      p.pivot.rotation.z = shake + Math.sin(time * 0.9 + p.ph) * 0.03;
    }
    if (dealing) { roundT += dt; if (roundT > 1.6) dealing = false; }
    // sparkles
    for (let i = 0; i < SP; i++) {
      if (spLife[i] <= 0) continue;
      spLife[i] -= dt * 0.9;
      const v = spVel[i]; v.y -= dt * 2.5; v.multiplyScalar(1 - dt * 1.2);
      spPos[i * 3] += v.x * dt * unit; spPos[i * 3 + 1] += v.y * dt * unit; spPos[i * 3 + 2] += v.z * dt * unit;
    }
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.aLife.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
  }

  // ---------- input ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hits = presents.map((p) => p.hit);
  function hitTest(clientX, clientY, el) {
    const r = el.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hits, false)[0];
    return h ? h.object.userData.present : null;
  }
  return {
    scene, camera, layout, update, deal, hitTest, pick,
    hover(p) { for (const q of presents) q.hovering = q === p; },
    setLevel(l) { level = l; custom = null; recent.length = 0; leaving = time; },
    setCustom(list) { custom = list; },
    get level() { return level; },
    presents,
  };
}
