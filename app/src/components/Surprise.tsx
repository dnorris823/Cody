import { useEffect, useState } from "react";
import { pointsWord } from "../lib/points.ts";
import { SURPRISE_EVENT, type Surprise as SurpriseShown } from "../lib/surprises.ts";
import { useLook } from "../themes/LookProvider.tsx";
import { useReducedMotion } from "../themes/look.ts";
import { Confetti } from "./Confetti.tsx";

// Shows the surprise that surpriseOnDone picked: a celebration, a short chime,
// or a line. Mounted once in App, so it works on every page that marks chores
// done.

const LINE_MS = 4000;
const CELEBRATION_MS = 1800;

interface Shown {
  surprise: SurpriseShown;
  /** Changes for each surprise, so the same kind twice restarts its animation. */
  key: number;
}

/** Two short rising notes, made in the browser so no sound file ships. */
function playChime() {
  try {
    const ctx = new AudioContext();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * 0.12;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.15, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.3);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // No audio on this device. The checkmark is enough.
  }
}

export function Surprise() {
  const [shown, setShown] = useState<Shown | null>(null);
  const reducedMotion = useReducedMotion();
  // A ticked box is all there is to see then.
  const { bare } = useLook();

  useEffect(() => {
    if (bare) return;
    const show = (e: Event) => {
      const surprise = (e as CustomEvent<SurpriseShown | null>).detail;
      if (surprise?.kind === "sound") playChime();
      setShown(surprise ? { surprise, key: Date.now() } : null);
    };
    window.addEventListener(SURPRISE_EVENT, show);
    return () => window.removeEventListener(SURPRISE_EVENT, show);
  }, [bare]);

  useEffect(() => {
    if (shown === null) return;
    const ms = shown.surprise.kind === "confetti" ? CELEBRATION_MS : LINE_MS;
    const timer = setTimeout(() => setShown(null), ms);
    return () => clearTimeout(timer);
  }, [shown]);

  const surprise = shown?.surprise;
  return (
    <>
      {surprise?.kind === "confetti" && !reducedMotion && <Confetti key={shown?.key} />}
      {/* The live region stays mounted so screen readers announce the line. */}
      <div className="surprise-region" role="status">
        {(surprise?.kind === "joke" || surprise?.kind === "cheer") && (
          <div className="surprise" key={shown?.key}>
            {surprise.points !== undefined && (
              <strong className="points-earned">+{pointsWord(surprise.points)} </strong>
            )}
            {surprise.line}
          </div>
        )}
      </div>
    </>
  );
}
