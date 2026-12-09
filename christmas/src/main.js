import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WORLD, sampleRoute, villageLayout } from './world.js';
import { buildVillage } from './village.js';
import { snowUniforms } from './snowmat.js';
import { makeHeightField, buildTerrain, buildPlaque } from './terrain.js';
import { buildTree } from './tree.js';
import { buildSky, buildSnowfall } from './sky.js';
import { makeRouteSampler, buildTrack, buildTrain } from './railway.js';
import { createGame, WORD_LISTS } from './presents.js';
import { sfx, unlockAudio, setMuted, isMuted } from './sfx.js';
import { buildFireworks } from './fx.js';
import { buildSanta } from './santa.js';

// card + plaque text are drawn on canvases, so wait (briefly) for the fonts
await Promise.race([
  Promise.all([document.fonts.load("700 100px Andika"), document.fonts.load("700 100px 'Mountains of Christmas'")]).catch(() => {}),
  new Promise((r) => setTimeout(r, 2500)),
]);

const params = new URLSearchParams(location.search);
const stage = document.getElementById('stage');

// ---------- quality ----------
const QUALITY = {
  high: { pr: 2, shadow: 2048, msaa: 4, flakes: 8000, bloomScale: 0.5 },
  medium: { pr: 1.5, shadow: 2048, msaa: 0, flakes: 6000, bloomScale: 0.5 },
  low: { pr: 1, shadow: 1024, msaa: 0, flakes: 3500, bloomScale: 0.35 },
};
let qName = params.get('q') || (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
if (!QUALITY[qName]) qName = 'high';
const Q = QUALITY[qName];

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 400);

// environment for the shiny things: dark night room with a few warm glows
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b1226, side: THREE.BackSide })));
  const blob = (c, x, y, z, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); env.add(m); };
  blob(new THREE.Color(6, 4, 2), 4, 3, 3, 1.4);
  blob(new THREE.Color(4, 1.2, 0.8), -5, 1, 2, 1.0);
  blob(new THREE.Color(1.2, 3, 1.4), 2, -1, -5, 1.0);
  blob(new THREE.Color(2.2, 2.6, 4), -3, 6, -3, 2.0);
  blob(new THREE.Color(3, 3, 3), 0, 9, 0, 2.5);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.03).texture;
  scene.userData.env = scene.environment;
  scene.environmentIntensity = 0.55;
}

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0x4a62a8, 0x14101c, 0.55);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xb4c6ff, 1.25);
moon.position.set(-9, 16, -11);
moon.castShadow = true;
moon.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
scene.add(moon);

// ---------- world ----------
const route = sampleRoute(0.05);
const layout = villageLayout(route);
const pads = layout.pads;
const height = makeHeightField(route, pads);
const portals = [[route.portalIn, 1], [route.portalOut, -1]].map(([i, dir]) => {
  const p = route.pts[i], q = route.pts[(i + dir + route.pts.length) % route.pts.length];
  return { p: new THREE.Vector3(p.x, p.y, p.z), t: new THREE.Vector3(q.x - p.x, 0, q.z - p.z).normalize() };
});
const terrain = buildTerrain(height, qName, portals);
scene.add(terrain.group);
const FRONT = (300 * Math.PI) / 180;      // azimuth (route convention) the plaque faces
scene.add(buildPlaque(FRONT));

const tree = buildTree(height(0, 0) - 0.02, { msaa: Q.msaa > 0 });
scene.add(tree.group);

const sky = buildSky();
scene.add(sky.group);
const snow = buildSnowfall(Q.flakes);
scene.add(snow.points);

const village = buildVillage(layout, height);
scene.add(village.group);
const R = makeRouteSampler(route);
scene.add(buildTrack(route, R, qName));
const startS = route.pts.reduce((best, p) => (Math.abs(p.th - 300) < Math.abs(best.th - 300) ? p : best)).s;
const train = buildTrain(R, { shadow: qName === 'high', startS });
scene.add(train.group);

const fireworks = buildFireworks();
scene.add(fireworks.points);
const santa = buildSanta({
  rooftops: village.rooftops,
});
scene.add(santa.group);
if (params.has('santa')) santa.summon(params.get('santa') === 'land');

const updaters = [];
updaters.push((dt, t) => tree.update(dt, t));
updaters.push((dt, t) => train.update(dt, t, snow.uniforms));
updaters.push((dt, t) => village.update(dt, t));
updaters.push((dt) => fireworks.update(dt));
updaters.push((dt) => santa.update(dt));

// ---------- the game ----------
const banner = document.getElementById('banner');
function showBanner(text, ms = 2600) {
  banner.textContent = text; banner.classList.add('show');
  clearTimeout(showBanner.t); showBanner.t = setTimeout(() => banner.classList.remove('show'), ms);
}
const PRAISE = ['Great job!', 'You found them all!', 'Merry matching!', 'Super reading!', 'Ho ho ho!', 'Wonderful!'];
const game = createGame({
  envTexture: scene.userData.env,
  onMatch: (word, n) => { tree.celebrate(1.2); },
  onWin: () => {
    // (whistle stays with the train)
    tree.celebrate(6);
    fireworks.launch(9);
    showBanner(PRAISE[Math.floor(Math.random() * PRAISE.length)], 3000);
  },
});
const custom = params.get('words');
if (custom) game.setCustom(custom.split(/[,\s]+/).map((w) => w.trim()).filter(Boolean));
let savedLevel = null;
try { savedLevel = localStorage.getItem('xmas-level'); } catch { /* ignore */ }
if (savedLevel && WORD_LISTS[savedLevel] && !custom) game.setLevel(savedLevel);
game.deal(custom ? null : ['this', 'that', 'and', 'the']);   // round 1 is always these
updaters.push((dt) => game.update(dt));

// taps on presents never reach the orbit controls
stage.addEventListener('pointerdown', (e) => {
  unlockAudio();
  const p = game.hitTest(e.clientX, e.clientY, renderer.domElement);
  if (p) { e.stopPropagation(); e.preventDefault(); game.pick(p); lastInteract = performance.now(); }
}, { capture: true });
stage.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const p = game.hitTest(e.clientX, e.clientY, renderer.domElement);
  game.hover(p);
  renderer.domElement.style.cursor = p ? 'pointer' : 'grab';
});

// HUD
const hud = document.getElementById('hud');
const levels = Object.keys(WORD_LISTS);
const levelBtn = document.createElement('button');
const muteBtn = document.createElement('button');
const paintHud = () => { levelBtn.textContent = custom ? 'My words' : game.level; muteBtn.textContent = isMuted() ? '🔇' : '🔊'; };
levelBtn.onclick = () => {
  if (custom) return;
  const l = levels[(levels.indexOf(game.level) + 1) % levels.length];
  game.setLevel(l);
  try { localStorage.setItem('xmas-level', l); } catch { /* ignore */ }
  paintHud();
};
muteBtn.onclick = () => { unlockAudio(); setMuted(!isMuted()); paintHud(); };
muteBtn.setAttribute('aria-label', 'Sound on or off');
const trainBtn = document.createElement('button');
trainBtn.textContent = '🚂 Follow';
trainBtn.setAttribute('aria-label', 'Follow the train');
let follow = false;
const homeTarget = new THREE.Vector3(0, 3.1, 0);
trainBtn.onclick = () => {
  follow = !follow;
  trainBtn.textContent = follow ? '🏔️ Village' : '🚂 Follow';
  controls.autoRotate = false; lastInteract = performance.now();
  if (!follow) flyTo = { target: homeTarget.clone(), dist: frameDistance(), t: 0 };
  else flyTo = null;
};
hud.append(trainBtn, levelBtn, muteBtn);
let flyTo = null;
const locoPos = new THREE.Vector3(), want = new THREE.Vector3(), out = new THREE.Vector3();
const exitPos = new THREE.Vector3(route.pts[route.portalOut].x, route.pts[route.portalOut].y + 0.4, route.pts[route.portalOut].z);
updaters.push((dt) => {
  if (follow) {
    // chase the loco from the outside of the hill; while it's underground,
    // wait at the tunnel mouth it will burst out of
    train.loco.getWorldPosition(locoPos);
    const goal = R.tunnel(train.s - 0.4) ? exitPos : locoPos;
    controls.target.lerp(goal, 1 - Math.exp(-dt * 3));
    if (performance.now() - lastInteract > 1500) {
      out.set(controls.target.x, 0, controls.target.z);
      if (out.lengthSq() < 0.01) out.set(0, 0, 1);
      out.normalize();
      want.copy(controls.target).addScaledVector(out, 4.6).add(new THREE.Vector3(0, 2.7, 0));
      camera.position.lerp(want, 1 - Math.exp(-dt * 1.3));
    }
  }
  if (flyTo) {
    flyTo.t = Math.min(1, flyTo.t + dt / 1.6);
    const k = 1 - Math.exp(-dt * 3.5);
    controls.target.lerp(flyTo.target, k);
    const dir = camera.position.clone().sub(controls.target).normalize();
    const cur = camera.position.distanceTo(controls.target);
    camera.position.copy(controls.target).addScaledVector(dir, cur + (flyTo.dist - cur) * k);
    if (flyTo.t >= 1) flyTo = null;
  }
});
paintHud();

// the train: chuffs in time with the driving wheels, louder as you get close,
// muffled in the tunnel, and a whistle as it bursts out into the open
let wasHidden = true, chuffPhase = 0, chuffN = 0;
const camToLoco = new THREE.Vector3();
updaters.push((dt) => {
  const hidden = R.tunnel(train.s - 0.2);
  const dist = camToLoco.copy(train.loco.getWorldPosition(camToLoco)).distanceTo(camera.position);
  const near = THREE.MathUtils.clamp(1.4 / Math.max(1, dist / 4), 0, 1);
  if (wasHidden && !hidden && R.tunnel(train.s - 1.2)) sfx.whistle(0.55 + 0.45 * near);
  wasHidden = hidden;
  // 4 exhaust beats per driver revolution (driver radius 0.075 * train scale)
  chuffPhase += (train.speed * dt) / (2 * Math.PI * 0.075 * WORLD.scale) * 4;
  while (chuffPhase >= 1) { chuffPhase -= 1; chuffN++; sfx.chuff(0.05 * near * near, chuffN % 4 === 0, hidden); }
});

// ---------- camera + controls ----------
const target = new THREE.Vector3(0, 3.1, 0);
function frameDistance() {
  // fit the diorama (radius ~11.5 incl. plinth) inside the middle of the screen
  const aspect = innerWidth / innerHeight;
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const usableW = aspect > 1 ? 0.66 : 0.98;      // side columns hold the presents (they may overlap in portrait)
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect * usableW);
  const fit = Math.min(vfov * 0.92, hfov);
  return 11.6 / Math.sin(fit / 2) * 0.76;
}
const startDist = frameDistance();
camera.position.set(Math.cos(FRONT) * startDist * 0.88, 9.5, -Math.sin(FRONT) * startDist * 0.88);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.rotateSpeed = 0.55;
controls.minDistance = 1.2;
controls.maxDistance = startDist * 1.5;
controls.minPolarAngle = 0.18; controls.maxPolarAngle = 1.42;
controls.autoRotateSpeed = 0.35;
if (params.get('cam')) { const c = params.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); if (c.length > 3) controls.target.set(c[3], c[4], c[5]); }
controls.update();
let lastInteract = performance.now();
// Our own zoom (OrbitControls' zoom is off): pinch / wheel scale the view about the
// spot under the fingers, so that spot stays put on screen — zoom right onto the skaters.
controls.enableZoom = false;
{
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const el = renderer.domElement;
  const anchorAt = (cx, cy) => {
    if (follow) return controls.target.clone();
    const r = el.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([terrain.mesh, village.group, tree.group], true)[0];
    return hit ? hit.point : controls.target.clone();
  };
  const zoomAbout = (P, f) => {
    const dist = camera.position.distanceTo(controls.target);
    const nd = THREE.MathUtils.clamp(dist * f, controls.minDistance, controls.maxDistance);
    f = nd / dist;
    if (Math.abs(1 - f) < 1e-4) return;
    controls.target.sub(P).multiplyScalar(f).add(P);
    camera.position.sub(P).multiplyScalar(f).add(P);
    lastInteract = performance.now(); controls.autoRotate = false;
  };
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = Math.pow(0.9985, -e.deltaY * (e.deltaMode === 1 ? 30 : 1));
    zoomAbout(anchorAt(e.clientX, e.clientY), f);
  }, { passive: false });
  const pts = new Map(); let span0 = 0, anchor = null;
  const spanOf = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = [...pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { span0 = spanOf(); const [mx, my] = mid(); anchor = anchorAt(mx, my); }
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size !== 2 || !anchor) return;
    const span = spanOf();
    if (span > 10 && span0 > 10) zoomAbout(anchor, span0 / span);
    span0 = span;
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) anchor = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
controls.addEventListener('start', () => { lastInteract = performance.now(); controls.autoRotate = false; });
controls.addEventListener('end', () => { lastInteract = performance.now(); });

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.msaa });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const overlayPass = new RenderPass(game.scene, game.camera);
overlayPass.clear = false; overlayPass.clearDepth = true;
composer.addPass(overlayPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  bloom.resolution.set(w * Q.bloomScale, h * Q.bloomScale);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  snow.uniforms.uScale.value = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  controls.maxDistance = frameDistance() * 1.5;
  train.setScale(snow.uniforms.uScale.value);
  village.setScale(snow.uniforms.uScale.value);
  fireworks.setScale(snow.uniforms.uScale.value);
  santa.setScale(snow.uniforms.uScale.value);
  game.layout(w, h);
}
addEventListener('resize', resize);
resize();

// ---------- loop ----------
const clock = new THREE.Timer();
let t = 0;
const startSnow = 0.5;
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  t += dt;
  if (!follow && !controls.autoRotate && performance.now() - lastInteract > 9000) controls.autoRotate = true;
  // when zoomed all the way back out, drift the pivot home to the middle
  if (!follow && !flyTo) {
    const dist = camera.position.distanceTo(controls.target);
    const k = THREE.MathUtils.smoothstep(dist, controls.maxDistance * 0.55, controls.maxDistance * 0.85);
    if (k > 0) { const d = homeTarget.clone().sub(controls.target).multiplyScalar(k * Math.min(1, dt * 2)); controls.target.add(d); camera.position.add(d); }
  }
  controls.update(dt);
  snowUniforms.uSnow.value = Math.min(1, startSnow + t / 240);   // snow keeps settling for ~4 minutes
  snow.uniforms.uTime.value = t;
  sky.update(t, renderer.getPixelRatio());
  for (const u of updaters) u(dt, t);
  composer.render(dt);
}
renderer.setAnimationLoop(frame);

// expose for testing
window.__xmas = { THREE, scene, camera, controls, renderer, route, height, tree, train, R, village, layout, game, fireworks, santa, setTime: (v) => { t = v; } };
// compile Santa's shaders up front so his first visit doesn't hitch
santa.setShown(true); santa.rig.position.set(0, 9, 0);
renderer.compile(scene, camera);
santa.setShown(false);
requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('loading').classList.add('gone')));
