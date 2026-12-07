import { useState } from "react";
import type { HighFives } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";

const plural = (n: number) => (n === 1 ? "1 high five" : `${n} high fives`);

/**
 * The high five on a completed chore in a history list. Someone else's chore
 * gets a button. Your own shows how many you got.
 */
export function HighFiveButton({ highFives }: { highFives: HighFives | null }) {
  const { me } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!highFives) return null;

  if (highFives.doerId === me.id) {
    return highFives.count > 0 ? (
      <span className="tag high-five">{plural(highFives.count)}</span>
    ) : null;
  }
  if (highFives.fromMe) return <span className="tag high-five">High-fived</span>;

  async function give(completionId: number) {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/completions/${completionId}/high-five`);
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className="ghost small"
      disabled={busy}
      title={error ?? undefined}
      onClick={() => give(highFives.completionId)}
    >
      {error ? "Try again" : "High five"}
    </button>
  );
}
