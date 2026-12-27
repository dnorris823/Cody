import type { ReactNode } from "react";
import { addDays } from "../../shared/calendarDates.ts";
import type { Rename } from "../components/EditableTitle.tsx";
import { Icon } from "../components/Icon.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { useSession } from "../lib/session.tsx";
import { useToday } from "./TodayContext.tsx";
import { lasts, shortParts, stepMinutes } from "./words.ts";

// Small pieces that the page and its sheets share.

/** A person's initial on their color. Somebody nobody knows is a question mark. */
export function Face({ id, small = false }: { id: number | null; small?: boolean }) {
  const user = useSession().userById(id);
  const size = small ? "face small" : "face";
  if (!user) return <span className={`${size} none`}>?</span>;
  return (
    <span className={size} style={{ background: user.color }} title={user.name} aria-hidden="true">
      {user.name.slice(0, 1)}
    </span>
  );
}

export function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="today-head">
      <h2>{children}</h2>
      <i className="lead" aria-hidden="true" />
      {aside}
    </div>
  );
}

/** Less, the number, more. */
export function Stepper({
  label,
  minutes,
  onChange,
  disabled = false,
}: {
  /** What it sets, such as "Your time tonight". */
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
  disabled?: boolean;
}) {
  const button = (up: boolean) => (
    <button
      type="button"
      onClick={() => onChange(stepMinutes(minutes, up))}
      disabled={disabled || stepMinutes(minutes, up) === minutes}
      aria-label={`${label}: ${up ? "more" : "less"}`}
    >
      <Icon name={up ? "plus" : "minus"} />
    </button>
  );
  return (
    <span className="stepper">
      {button(false)}
      <output>{lasts(minutes)}</output>
      {button(true)}
    </span>
  );
}

/** Seven days in a row, from `from` on. */
export function DayPicker({
  from,
  chosen,
  onPick,
  disabled = false,
}: {
  from: string;
  chosen: string | null;
  onPick: (day: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="day-picker">
      {Array.from({ length: 7 }, (_, n) => addDays(from, n)).map((day) => {
        const { weekday, date } = shortParts(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={chosen === day}
            disabled={disabled}
            onClick={() => onPick(day)}
          >
            <b>{weekday}</b> <small>{date}</small>
          </button>
        );
      })}
    </div>
  );
}

/** What the page just did, with an undo. The live region stays, so it is read out. */
export function Toast() {
  const { said, busy, undo } = useToday();
  return (
    <div role="status">
      {said && (
        <div className={said.failed ? "today-toast failed" : "today-toast"}>
          <span>{said.text}</span>
          {said.undoId !== null && (
            <button type="button" disabled={busy} onClick={() => void undo()}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A sheet over the page. It has the page's undo in it, because the page is out of reach. */
export function TodaySheet({
  title,
  rename,
  onClose,
  children,
}: {
  title: string;
  /** For a sheet about one thing with a name: where a new name is saved. */
  rename?: Rename;
  onClose: () => void;
  children: ReactNode;
}) {
  const { renamed } = useToday();
  return (
    <Sheet title={title} rename={rename} onRenamed={renamed} onClose={onClose} side>
      {children}
      <div className="sheet-dock">
        <Toast />
      </div>
    </Sheet>
  );
}
