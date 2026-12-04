import type { User } from "../../shared/types.ts";
import { Person } from "./ui.tsx";

/**
 * A person's name chip that is also the control to change it. Tapping it
 * opens the phone's own picker, because a native select sits on top of the
 * chip, invisible. One element instead of a name next to a dropdown with the
 * same name in it.
 */
export function PersonPicker({
  id,
  label,
  shown,
  value,
  users,
  emptyLabel,
  onChange,
  disabled,
}: {
  id: string;
  /** What the control changes, for screen readers. */
  label: string;
  /** The person the chip shows. */
  shown: User | undefined;
  /** The select's value: a user id, or "" for the empty option. */
  value: number | null;
  users: User[];
  /** The empty option's text, such as "No owner" or "Area owner". */
  emptyLabel: string;
  onChange: (userId: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <span className={`person-picker${disabled ? " disabled" : ""}`}>
      <Person user={shown} size="sm" />
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <select
        id={id}
        aria-label={label}
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      >
        <option value="">{emptyLabel}</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </span>
  );
}
