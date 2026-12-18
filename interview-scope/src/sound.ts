// Short electronic sounds via Web Audio. Muted by default until the user turns them on.
let ctx: AudioContext | null = null;
let enabled = localStorage.getItem('is.sound') === '1';

export function soundOn() {
  return enabled;
}
export function setSound(v: boolean) {
  enabled = v;
  localStorage.setItem('is.sound', v ? '1' : '0');
  if (v) ensure();
}
function ensure() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', gain = 0.03, when = 0) {
  if (!enabled) return;
  const c = ensure();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = c.currentTime + when;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  tick: () => tone(1800, 0.025, 'square', 0.012),
  ok: () => { tone(880, 0.06); tone(1320, 0.08, 'square', 0.03, 0.07); },
  click: () => tone(1200, 0.04, 'triangle', 0.04),
  freeze: () => { tone(220, 0.18, 'sawtooth', 0.035); tone(660, 0.12, 'square', 0.025, 0.12); },
  resume: () => tone(520, 0.08, 'triangle', 0.04),
  alert: () => { tone(980, 0.07, 'square', 0.03); tone(980, 0.07, 'square', 0.03, 0.12); },
};
