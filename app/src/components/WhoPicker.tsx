import type { ReactNode } from "react";
import type { User } from "../../shared/types.ts";
import "../today/today.css";
import { useSession } from "../lib/session.tsx";

/**
 * Who does a chore: one person, several, or nobody yet. A tap adds somebody and another takes
 * them off. Several people each do it for themselves. `owner` has it while nobody is picked,
 * because the area is theirs.
 */
export function WhoPicker({
  label,
  value,
  owner,
  disabled = false,
  onChange,
}: {
  label: string;
  /** The people picked. Empty for the area's owner, or nobody. */
  value: readonly number[];
  owner?: User | undefined;
  disabled?: boolean;
  onChange: (ids: number[]) => void;
}) {
  const { users } = useSession();
  const on = value.length > 0 ? value : owner ? [owner.id] : [];
  const toggle = (id: number) => {
    const next = on.includes(id) ? on.filter((o) => o !== id) : [...on, id];
    // The owner alone is what the area says already.
    onChange(next.length === 1 && next[0] === owner?.id ? [] : next);
  };
  const choice = (key: string, pressed: boolean, act: () => void, text: ReactNode) => (
    <button key={key} type="button" aria-pressed={pressed} disabled={disabled} onClick={act}>
      {text}
    </button>
  );
  return (
    <fieldset className="who-picker">
      <legend className="sr-only">{label}</legend>
      <div className="choices">
        {!owner && choice("nobody", on.length === 0, () => onChange([]), "Nobody yet")}
        {users.map((u) => choice(String(u.id), on.includes(u.id), () => toggle(u.id), u.name))}
      </div>
      {on.length > 1 && <p className="muted small">Each of you ticks your own.</p>}
    </fieldset>
  );
}

/** What to send for the people picked. */
export const whoInput = (ids: readonly number[]) =>
  ids.length > 1 ? { assigneeId: null, assigneeIds: [...ids] } : { assigneeId: ids[0] ?? null };
