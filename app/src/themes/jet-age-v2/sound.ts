// The theme's sounds: a jet going over, the board turning, the type ball, paper
// tearing and the cabin chime. All made in the browser, so no sound file ships.
// They stay off until someone turns on "Sounds" in Settings.

import { readThemeOption } from "../options.ts";

let ctx: AudioContext | null = null;

function ready(): AudioContext | null {
  if (!readThemeOption("jet-age-v2", "sound")) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    // No audio on this device.
    return null;
  }
}

function noise(at: AudioContext, seconds: number, shape: (t: number) => number) {
  const buffer = at.createBuffer(1, Math.ceil(at.sampleRate * seconds), at.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = shape(i / at.sampleRate);
  const source = at.createBufferSource();
  source.buffer = buffer;
  return source;
}

function filtered(
  at: AudioContext,
  source: AudioNode,
  type: BiquadFilterType,
  frequency: number,
): BiquadFilterNode {
  const filter = at.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  source.connect(filter);
  return filter;
}

const hiss = () => Math.random() * 2 - 1;
let struck = 0;

export const sound = {
  /** A jet going over. */
  pass(seconds: number) {
    const at = ready();
    if (!at) return;
    const now = at.currentTime;
    let low = 0;
    const wind = noise(at, seconds + 0.6, () => {
      low = low * 0.96 + hiss() * 0.04;
      return low * 6;
    });
    const band = filtered(at, wind, "bandpass", 240);
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(240, now);
    band.frequency.exponentialRampToValueAtTime(900, now + seconds * 0.5);
    band.frequency.exponentialRampToValueAtTime(180, now + seconds);
    const gain = at.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.15, now + seconds * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.3);
    band.connect(gain).connect(at.destination);
    wind.start();
  },
  /** The board turning its cards. */
  clatter(ms: number) {
    const at = ms > 0 ? ready() : null;
    if (!at) return;
    const cards = noise(at, ms / 1000, (t) => {
      const beat = (t * 62) % 1;
      return beat < 0.16 ? hiss() * (1 - beat / 0.16) * 0.22 : 0;
    });
    filtered(at, cards, "highpass", 1400).connect(at.destination);
    cards.start();
  },
  /** The seat-belt sign going off. */
  ding() {
    const at = ready();
    if (!at) return;
    const now = at.currentTime;
    for (const [frequency, level] of [
      [587, 0.16],
      [1174, 0.05],
      [1763, 0.02],
    ] as const) {
      const tone = at.createOscillator();
      const gain = at.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      tone.connect(gain).connect(at.destination);
      tone.start(now);
      tone.stop(now + 1.6);
    }
  },
  /** One letter from the type ball. */
  tick() {
    const at = ready();
    if (!at || at.currentTime - struck < 0.035) return;
    struck = at.currentTime;
    const key = noise(at, 0.02, (t) => hiss() * (1 - t / 0.02) ** 2 * 0.16);
    filtered(at, key, "bandpass", 1500 + Math.random() * 900).connect(at.destination);
    key.start();
  },
  /** A sheet torn off the teleprinter. */
  rip() {
    const at = ready();
    if (!at) return;
    const paper = noise(at, 0.32, (t) => hiss() * Math.sin((Math.PI * t) / 0.32) * 0.2);
    filtered(at, paper, "highpass", 2200).connect(at.destination);
    paper.start();
  },
};
