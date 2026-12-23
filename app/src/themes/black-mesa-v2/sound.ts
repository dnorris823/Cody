import { readThemeOption } from "../options.ts";

// Every sound is made here, from noise and tones. Nothing plays until someone
// turns sounds on in Settings, and a phone on silent keeps it silent.

export const SOUND = "sound";

let context: AudioContext | null = null;

/** The audio clock, or null while sounds are off or the browser has none. */
function audio(): AudioContext | null {
  if (!readThemeOption("black-mesa-v2", SOUND)) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

function noise(ctx: AudioContext, at: number, sec: number, hz: number, q: number, level: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = hz;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = level;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}

function tone(
  ctx: AudioContext,
  at: number,
  sec: number,
  wave: OscillatorType,
  [from, to]: [number, number],
  level: number,
  attack = 0.004,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + sec);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + sec);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + sec + 0.05);
}

/** A heavy switch going over. */
export function clunk(): void {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  noise(ctx, t, 0.03, 2600, 1.2, 0.5);
  noise(ctx, t + 0.055, 0.09, 900, 0.9, 0.9);
  tone(ctx, t + 0.05, 0.16, "sine", [150, 58], 0.5);
}

/** Tubes catching, then a hum that settles into the room. */
export function tubes(delay = 0): void {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  for (const [at, hz] of [
    [0.04, 3100],
    [0.17, 2700],
    [0.33, 3400],
  ] as const) {
    noise(ctx, t + at, 0.035, hz, 9, 0.35);
    tone(ctx, t + at, 0.12, "triangle", [hz * 0.72, hz * 0.7], 0.035);
  }
  tone(ctx, t + 0.33, 1.5, "sawtooth", [120, 119], 0.022, 0.2);
  tone(ctx, t + 0.33, 1.5, "sine", [240, 239], 0.03, 0.2);
}

export function tramGo(sec: number): void {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, t, sec, "sawtooth", [62, 104], 0.05, sec * 0.45);
  tone(ctx, t, sec, "sine", [124, 208], 0.05, sec * 0.45);
}

export function cascadeSound(): void {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, t, 1, "sawtooth", [46, 420], 0.12, 0.7);
  tone(ctx, t, 1, "sine", [92, 1500], 0.08, 0.8);
  noise(ctx, t + 0.9, 0.85, 500, 0.4, 1.1);
  tone(ctx, t + 0.9, 0.9, "sine", [90, 28], 0.6);
  for (let i = 0; i < 6; i++) tubes(1.95 + i * 0.13);
}
