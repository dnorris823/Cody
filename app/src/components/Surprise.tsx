import { type CSSProperties, useEffect, useState } from "react";
import { pointsWord } from "../lib/points.ts";
import { SURPRISE_EVENT, type Surprise as SurpriseShown } from "../lib/surprises.ts";

// Shows the surprise that surpriseOnDone picked: confetti, a short chime, or a
// line. Mounted once in App, so it works on every page that marks chores done.

const LINE_MS = 4000;
const CONFETTI_MS = 1800;
const PIECES = 28;
const COLORS = ["var(--accent)", "var(--good)", "#f2b134", "#4a90d9", "#b56cd6"];

interface Shown {
  surprise: SurpriseShown;
  /** Changes for each surprise, so the same kind twice restarts its animation. */
  key: number;
  /** Picked once per surprise, so a re-render doesn't move the pieces. */
  pieces: CSSProperties[];
}

function confettiPiece(i: number): CSSProperties {
  return {
    "--x": `${Math.random() * 100}vw`,
    "--drift": `${(Math.random() - 0.5) * 30}vw`,
    "--spin": `${(Math.random() - 0.5) * 1440}deg`,
    "--delay": `${Math.random() * 250}ms`,
    background: COLORS[i % COLORS.length],
  } as CSSProperties;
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

  useEffect(() => {
    const show = (e: Event) => {
      const surprise = (e as CustomEvent<SurpriseShown | null>).detail;
      if (surprise?.kind === "sound") playChime();
      const pieces =
        surprise?.kind === "confetti"
          ? Array.from({ length: PIECES }, (_, i) => confettiPiece(i))
          : [];
      setShown(surprise ? { surprise, key: Date.now(), pieces } : null);
    };
    window.addEventListener(SURPRISE_EVENT, show);
    return () => window.removeEventListener(SURPRISE_EVENT, show);
  }, []);

  useEffect(() => {
    if (shown === null) return;
    const ms = shown.surprise.kind === "confetti" ? CONFETTI_MS : LINE_MS;
    const timer = setTimeout(() => setShown(null), ms);
    return () => clearTimeout(timer);
  }, [shown]);

  const surprise = shown?.surprise;
  return (
    <>
      {surprise?.kind === "confetti" && (
        <div className="confetti" key={shown?.key} aria-hidden="true">
          {shown?.pieces.map((style, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
            <span key={i} className="confetti-piece" style={style} />
          ))}
        </div>
      )}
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
