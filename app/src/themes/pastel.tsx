import { type CSSProperties, useState } from "react";
import type { CelebrationProps } from "./touches.ts";

// Pastel's celebration: a handful of soap bubbles rise, sway and pop. The look
// is in pastel.css. Surprise never mounts this when the device asks for less
// motion.

const BUBBLES = 14;

function bubble(durationMs: number): CSSProperties {
  // Each bubble pops before the celebration unmounts.
  const delay = Math.random() * 150;
  const dur = durationMs * (0.6 + Math.random() * 0.3);
  return {
    "--x": `${Math.random() * 92}%`,
    "--size": `${18 + Math.random() * 40}px`,
    "--dur": `${Math.min(dur, durationMs - delay - 50)}ms`,
    "--delay": `${delay}ms`,
    "--rise": `${45 + Math.random() * 40}vh`,
    "--turn": `${Math.random() * 360}deg`,
  } as CSSProperties;
}

export function PastelBubbles({ durationMs }: CelebrationProps) {
  // Picked once per celebration, so a re-render doesn't move the bubbles.
  const [bubbles] = useState(() => Array.from({ length: BUBBLES }, () => bubble(durationMs)));
  return (
    <div className="pastel-bubbles" aria-hidden="true">
      {bubbles.map((style, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the bubbles never reorder
        <span key={i} className="pastel-bubble" style={style}>
          <i />
        </span>
      ))}
    </div>
  );
}
