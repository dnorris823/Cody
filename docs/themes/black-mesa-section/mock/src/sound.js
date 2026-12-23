// Sound, made from nothing and off until a person asks for it.
let ctx = null;
export const sound = {
  on: false,
  set(on) {
    this.on = on;
    if (on) {
      ctx ??= new AudioContext();
      ctx.resume();
    }
  },
};
function noise(at, dur, freq, q, gain) {
  const n = ctx.createBufferSource();
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  n.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  n.connect(f).connect(g).connect(ctx.destination);
  n.start(at);
}
function tone(at, dur, type, from, to, gain, attack = 0.004) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + dur + 0.05);
}
/** A heavy switch going over. */
export function clunk() {
  if (!sound.on) return;
  const t = ctx.currentTime;
  noise(t, 0.03, 2600, 1.2, 0.5);
  noise(t + 0.055, 0.09, 900, 0.9, 0.9);
  tone(t + 0.05, 0.16, "sine", 150, 58, 0.5);
}
/** Tubes catching, then a hum that settles into the room. */
export function tubes(delay = 0) {
  if (!sound.on) return;
  const t = ctx.currentTime + delay;
  for (const [at, f] of [[0.04, 3100], [0.17, 2700], [0.33, 3400]]) {
    noise(t + at, 0.035, f, 9, 0.35);
    tone(t + at, 0.12, "triangle", f * 0.72, f * 0.7, 0.035);
  }
  tone(t + 0.33, 1.5, "sawtooth", 120, 119, 0.022, 0.2);
  tone(t + 0.33, 1.5, "sine", 240, 239, 0.03, 0.2);
}
export function tramGo(sec) {
  if (!sound.on) return;
  const t = ctx.currentTime;
  tone(t, sec, "sawtooth", 62, 104, 0.05, sec * 0.45);
  tone(t, sec, "sine", 124, 208, 0.05, sec * 0.45);
}
export function cascadeSound() {
  if (!sound.on) return;
  const t = ctx.currentTime;
  tone(t, 1, "sawtooth", 46, 420, 0.12, 0.7);
  tone(t, 1, "sine", 92, 1500, 0.08, 0.8);
  noise(t + 0.9, 0.85, 500, 0.4, 1.1);
  tone(t + 0.9, 0.9, "sine", 90, 28, 0.6);
  for (let i = 0; i < 6; i++) tubes(1.95 + i * 0.13);
}
