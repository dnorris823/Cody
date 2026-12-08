import { type CSSProperties, useState } from "react";
import type { CelebrationProps } from "./touches.ts";

// Garden's celebration: leaves fall by day, fireflies blink at night. The
// look is in garden.css. Each piece's timing is set here so the whole thing
// finishes inside the celebration's length.

const LEAVES = 14;
const FIREFLIES = 16;
const LEAF_COLOURS = ["var(--accent)", "var(--good)", "var(--garden-olive)", "var(--garden-dry)"];

/** A share of the celebration, in milliseconds. */
const share = (durationMs: number, fraction: number) => `${Math.round(durationMs * fraction)}ms`;

function leaf(i: number, durationMs: number): CSSProperties {
  // Up to a fifth of the time to start, the rest to fall.
  return {
    "--x": `${Math.random() * 96}vw`,
    "--drift": `${(Math.random() - 0.5) * 24}vw`,
    "--spin": `${(Math.random() - 0.5) * 540}deg`,
    "--delay": share(durationMs, Math.random() * 0.2),
    "--fall": share(durationMs, 0.78),
    "--leaf": LEAF_COLOURS[i % LEAF_COLOURS.length],
  } as CSSProperties;
}

function firefly(durationMs: number): CSSProperties {
  // In the lower half of the screen, where a garden is at night.
  return {
    "--x": `${4 + Math.random() * 90}vw`,
    "--y": `${45 + Math.random() * 45}vh`,
    "--drift": `${(Math.random() - 0.5) * 30}px`,
    "--delay": share(durationMs, Math.random() * 0.3),
    "--life": share(durationMs, 0.68),
  } as CSSProperties;
}

export function GardenCelebration({ mode, durationMs }: CelebrationProps) {
  // Picked once per celebration, so a re-render doesn't move the pieces.
  const [pieces] = useState(() =>
    mode === "dark"
      ? Array.from({ length: FIREFLIES }, () => firefly(durationMs))
      : Array.from({ length: LEAVES }, (_, i) => leaf(i, durationMs)),
  );
  return (
    <div className="garden-party" aria-hidden="true">
      {pieces.map((style, i) =>
        mode === "dark" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
          <span key={i} className="garden-fly" style={style} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
          <span key={i} className="garden-leaf" style={style}>
            <span />
          </span>
        ),
      )}
    </div>
  );
}
