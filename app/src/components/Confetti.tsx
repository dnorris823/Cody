import { type CSSProperties, useState } from "react";
import type { CelebrationProps } from "../themes/touches.ts";

// The default celebration. A theme can replace it with its own Celebration
// touch (see app/DESIGN.md). The colours are the theme's five --celebrate tokens.

const PIECES = 28;
const COLORS = [1, 2, 3, 4, 5].map((n) => `var(--celebrate-${n})`);

function confettiPiece(i: number): CSSProperties {
  return {
    "--x": `${Math.random() * 100}vw`,
    "--drift": `${(Math.random() - 0.5) * 30}vw`,
    "--spin": `${(Math.random() - 0.5) * 1440}deg`,
    "--delay": `${Math.random() * 250}ms`,
    background: COLORS[i % COLORS.length],
  } as CSSProperties;
}

export function Confetti(_: CelebrationProps) {
  // Picked once per celebration, so a re-render doesn't move the pieces.
  const [pieces] = useState(() => Array.from({ length: PIECES }, (_, i) => confettiPiece(i)));
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((style, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
        <span key={i} className="confetti-piece" style={style} />
      ))}
    </div>
  );
}
