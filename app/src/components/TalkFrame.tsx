// What the pages of a long talk with Cody share around their steps: where you are in
// it, and what Cody is doing while you wait.

import type { ReactNode } from "react";
import { Card } from "./ui.tsx";

export function TalkSteps({
  steps,
  now,
}: {
  steps: ReadonlyArray<{ step: string; label: string }>;
  now: string;
}) {
  return (
    <ol className="reset-steps" aria-label="Steps">
      {steps.map(({ step, label }) => (
        <li key={step} aria-current={now === step ? "step" : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function Doing({ children, onStop }: { children: ReactNode; onStop: () => void }) {
  return (
    <Card>
      <div className="reset-doing" role="status">
        <span className="reset-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <p>{children}</p>
      </div>
      <button type="button" className="ghost" onClick={onStop}>
        Stop
      </button>
    </Card>
  );
}
