// Tiny synthesized sound effects (no audio files). Starts on first tap.
let ctx = null, master = null, muted = false;
try { muted = localStorage.getItem('xmas-muted') === '1'; } catch { /* storage blocked */ }

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  // a small generated hall for the whistle
  const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb = ctx.createConvolver(); verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.32;
  verb.connect(wet); wet.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}
let verb = null, noiseBuf = null;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('xmas-muted', m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

function tone(freq, t0, dur, { type = 'sine', vol = 0.3, attack = 0.005, slide = 0, detune = 0 } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(t0, dur, { vol = 0.2, freq = 3000, q = 1, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t0);
}
const now = () => (ctx ? ctx.currentTime + 0.01 : 0);

// One chime of a steam whistle: a pure tone with a soft overblown 2nd partial,
// a breathy band of noise at the same pitch, a little pitch "rise" as steam
// comes up, and slow vibrato. Sent dry + into the hall.
function chime(f, t0, dur, vol) {
  const out = ctx.createGain(); out.gain.value = 1; out.connect(master); out.connect(verb);
  const env = ctx.createGain(); env.connect(out);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(vol, t0 + 0.09);
  env.gain.setValueAtTime(vol, t0 + dur - 0.18);
  env.gain.exponentialRampToValueAtTime(0.0005, t0 + dur + 0.12);
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 5.2; lfoG.gain.value = f * 0.004; lfo.connect(lfoG);
  for (const [mult, g] of [[1, 1], [2, 0.12], [3, 0.03]]) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * mult * 0.93, t0);
    o.frequency.exponentialRampToValueAtTime(f * mult, t0 + 0.12);
    o.frequency.setValueAtTime(f * mult, t0 + dur - 0.1);
    o.frequency.exponentialRampToValueAtTime(f * mult * 0.97, t0 + dur + 0.12);
    lfoG.connect(o.frequency);
    const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(env);
    o.start(t0); o.stop(t0 + dur + 0.2);
  }
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 18;
  const ng = ctx.createGain(); ng.gain.value = 2.2;
  n.connect(bp); bp.connect(ng); ng.connect(env);
  // the hiss of steam, strongest at the start
  const hiss = ctx.createBiquadFilter(); hiss.type = 'highpass'; hiss.frequency.value = 3500;
  const hg = ctx.createGain(); hg.gain.setValueAtTime(0.25, t0); hg.gain.exponentialRampToValueAtTime(0.04, t0 + 0.4);
  n.connect(hiss); hiss.connect(hg); hg.connect(env);
  n.start(t0, Math.random()); n.stop(t0 + dur + 0.2);
  lfo.start(t0); lfo.stop(t0 + dur + 0.2);
}

export const sfx = {
  // soft, round "bloop" with a faint bell on top
  pop() { const t = now(); tone(587, t, 0.32, { vol: 0.09, attack: 0.012, slide: 1.35 }); tone(1175, t + 0.04, 0.45, { vol: 0.025, attack: 0.01 }); },
  wrap() { const t = now(); tone(494, t, 0.3, { vol: 0.06, attack: 0.02, slide: 0.8 }); },
  miss() { const t = now(); tone(440, t, 0.3, { vol: 0.06, attack: 0.02 }); tone(370, t + 0.18, 0.4, { vol: 0.06, attack: 0.02 }); },
  match() {
    const t = now();
    [784, 988, 1175, 1568].forEach((f, i) => { tone(f, t + i * 0.08, 0.7, { type: 'sine', vol: 0.09, attack: 0.01 }); tone(f * 2, t + i * 0.08, 0.35, { type: 'sine', vol: 0.02 }); });
  },
  bells(t0 = now(), n = 10) { for (let i = 0; i < n; i++) { const t = t0 + i * 0.11 + Math.random() * 0.02; noise(t, 0.09, { vol: 0.07, freq: 6000 + Math.random() * 2500, q: 9 }); tone(2600 + Math.random() * 900, t, 0.12, { vol: 0.02 }); } },
  win() {
    const t = now();
    // a short music-box flourish
    const mel = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
    mel.forEach((f, i) => { if (f) { tone(f, t + i * 0.15, 0.5, { vol: 0.14 }); tone(f * 2, t + i * 0.15, 0.25, { vol: 0.03 }); } });
    [262, 330, 392].forEach((f) => tone(f, t + 1.8, 1.4, { type: 'triangle', vol: 0.06 }));
    sfx.bells(t, 18);
  },
  whistle(vol = 1) {
    if (!ctx) return;
    const t = now() + 0.02;
    // three-chime whistle: a long call, a breath, a short one
    const chord = [349.2, 440, 523.3];
    for (const [start, dur] of [[0, 1.15], [1.35, 0.5]]) chord.forEach((f, i) => chime(f, t + start + i * 0.012, dur, 0.05 * vol));
  },
  // one exhaust beat of the engine; muffled = in the tunnel
  chuff(vol, accent, muffled) {
    if (!ctx || vol < 0.003) return;
    const t = now();
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = muffled ? 260 : 520 + Math.random() * 160; bp.Q.value = 0.9;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = muffled ? 500 : 2600;
    const g = ctx.createGain();
    const v = vol * (accent ? 1 : 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.16 + (accent ? 0.05 : 0));
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(master);
    src.start(t, Math.random() * 1.5); src.stop(t + 0.3);
  },
};
