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
}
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

export const sfx = {
  pop() { const t = now(); noise(t, 0.12, { vol: 0.35, freq: 1800, q: 0.8 }); tone(520, t, 0.18, { type: 'triangle', vol: 0.25, slide: 2.2 }); tone(1300, t + 0.06, 0.25, { vol: 0.12 }); },
  wrap() { const t = now(); tone(700, t, 0.22, { type: 'triangle', vol: 0.18, slide: 0.45 }); noise(t, 0.2, { vol: 0.12, freq: 900, q: 0.6 }); },
  miss() { const t = now(); tone(392, t, 0.25, { type: 'sine', vol: 0.18 }); tone(330, t + 0.16, 0.35, { type: 'sine', vol: 0.18 }); },
  match() {
    const t = now();
    [784, 988, 1175, 1568].forEach((f, i) => { tone(f, t + i * 0.07, 0.6, { type: 'sine', vol: 0.16 }); tone(f * 2, t + i * 0.07, 0.3, { type: 'sine', vol: 0.04 }); });
    for (let i = 0; i < 6; i++) noise(t + 0.3 + i * 0.05, 0.06, { vol: 0.08, freq: 7000 + i * 400, q: 6 });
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
  whistle() {
    const t = now();
    for (const [f, d] of [[587, 0], [740, 4], [880, -3]]) {
      tone(f, t, 0.9, { type: 'sawtooth', vol: 0.025, attack: 0.08, detune: d });
      tone(f, t + 1.0, 0.5, { type: 'sawtooth', vol: 0.02, attack: 0.06, detune: d });
    }
    noise(t, 0.9, { vol: 0.05, freq: 1500, q: 1.2 }); noise(t + 1.0, 0.5, { vol: 0.04, freq: 1500, q: 1.2 });
  },
};
