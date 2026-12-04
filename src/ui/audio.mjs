// WebAudio synthesized sound effects. No files, no network. Muted by default; only plays when `enabled` is true.
let ctx = null;

function tone(freq, start, dur, { type = 'sine', gain = 0.08, slide = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  const t0 = ctx.currentTime + start;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

const SOUNDS = {
  click: () => tone(520, 0, 0.06, { type: 'triangle' }),
  served: () => { tone(660, 0, 0.1); tone(880, 0.09, 0.16); },
  saved: () => { tone(440, 0, 0.25, { gain: 0.06 }); tone(660, 0.12, 0.35, { gain: 0.05 }); tone(990, 0.24, 0.5, { gain: 0.04 }); },
  ring: () => { for (let i = 0; i < 3; i++) tone(1000, i * 0.18, 0.1, { type: 'square', gain: 0.03 }); },
  bad: () => tone(220, 0, 0.3, { type: 'sawtooth', gain: 0.05, slide: -90 }),
  cursed: () => tone(140, 0, 0.6, { type: 'sawtooth', gain: 0.05, slide: -60 }),
  // Eerie stinger: low detuned drone, a falling wail and a high shiver. Played when the ghost shift starts.
  stinger: () => {
    tone(98, 0, 1.6, { type: 'sawtooth', gain: 0.045, slide: -28 });
    tone(103.5, 0.02, 1.6, { type: 'sawtooth', gain: 0.04, slide: -32 });
    tone(740, 0.25, 1.1, { gain: 0.03, slide: -380 });
    tone(1396, 0.55, 0.9, { type: 'triangle', gain: 0.015, slide: -90 });
  },
  night: () => { tone(110, 0, 1.2, { gain: 0.07 }); tone(116, 0, 1.2, { gain: 0.05 }); },
  // Short ghost wail when a ghost customer appears: a rising-then-falling voice with a breathy overtone.
  wail: () => {
    tone(420, 0, 0.5, { type: 'sine', gain: 0.035, slide: 260 });
    tone(680, 0.45, 0.9, { type: 'sine', gain: 0.03, slide: -420 });
    tone(1210, 0.3, 0.8, { type: 'triangle', gain: 0.01, slide: -500 });
  },
  open: () => { tone(523, 0, 0.12); tone(784, 0.1, 0.2); },
  // Ghost chime at dusk: a small temple-bell in a minor third, ringing out, with a low sinking tone under it.
  sunset: () => {
    tone(587, 0, 1.4, { gain: 0.05 });
    tone(698, 0.35, 1.3, { gain: 0.04 });
    tone(880, 0.7, 1.6, { gain: 0.03, slide: -20 });
    tone(110, 0.2, 1.8, { type: 'triangle', gain: 0.04, slide: -25 });
  },
};

export function sfx(name, enabled) {
  if (!enabled || !SOUNDS[name]) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    SOUNDS[name]();
  } catch { /* audio unavailable: ignore */ }
}
