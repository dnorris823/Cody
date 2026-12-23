// The equipment on the desk: the seat-belt sign, who is in the air, the flip
// clock, the lamp switch and the dials. Each one shows something real.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { AreaWithHealth, ChoreSession, Summary } from "../../../shared/types.ts";
import { useSession } from "../../lib/session.tsx";
import { useLook } from "../LookProvider.tsx";
import { Flap } from "./Flap.tsx";
import { JET_LINE } from "./jet.ts";
import { RAD } from "./world.ts";

export function Jet({ colour, className = "" }: { colour: string; className?: string }) {
  return (
    <svg className={`ja2-jet ${className}`} viewBox="-54 -46 108 92" aria-hidden="true">
      <path fill={colour} transform="rotate(-24)" d={JET_LINE} />
    </svg>
  );
}

/** The cabin sign. It is lit while the minimum is still to do, and dark when nobody has one. */
export function MinimumSign({ minimum }: { minimum: Summary["minimum"] | undefined }) {
  const left = minimum ? minimum.total - minimum.done : 0;
  const none = !minimum || minimum.total === 0;
  return (
    <div className={`ja2-sign${left > 0 ? " lit" : ""}`} role="status">
      <svg viewBox="0 0 38 30" aria-hidden="true">
        <path d="M2 11h9M2 19h9M27 11h9M27 19h9" />
        <rect x="11" y="6" width="16" height="18" rx="2.5" />
        <path d="M16 11h6v8h-6z" />
      </svg>
      <span>
        <b>
          {!minimum ? "Minimum" : left > 0 ? `${left} to go` : none ? "No minimum" : "All done"}
        </b>
        <small>
          {!minimum
            ? "Checking"
            : left > 0
              ? "for the minimum"
              : none
                ? "Nothing tonight"
                : "Free to move about"}
        </small>
      </span>
    </div>
  );
}

/** Who is on a chore now. Desktop only: a phone shows it on the board and the globe. */
export function AirSign({ sessions }: { sessions: readonly ChoreSession[] }) {
  const { userById } = useSession();
  const first = sessions[0];
  const names = sessions.map((s) => userById(s.userId)?.name ?? "Someone");
  return (
    <div className="ja2-sign ja2-air">
      <Jet colour={first ? (userById(first.userId)?.color ?? "currentColor") : "currentColor"} />
      <span>
        <b>
          {!first
            ? "All parked"
            : sessions.length > 1
              ? `${sessions.length} in the air`
              : `${names[0]} is up`}
        </b>
        <small>
          {!first
            ? "No chore started"
            : sessions.length > 1
              ? names.join(" and ")
              : first.choreTitle}
        </small>
      </span>
    </div>
  );
}

function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Waits for the next minute each time, so it turns when the minute does.
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      setNow(new Date());
      timer = setTimeout(next, 60_050 - (Date.now() % 60_000));
    };
    timer = setTimeout(next, 60_050 - (Date.now() % 60_000));
    return () => clearTimeout(timer);
  }, []);
  return now;
}

/** A flip clock: one card for the hour, one for the minutes. */
export function FlipClock() {
  const now = useMinute();
  const hour = String(now.getHours() % 12 || 12);
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return (
    <div className="ja2-clock" role="img" aria-label={`The time is ${hour}:${minutes}`}>
      <Flap slot="clock-hour" says={hour}>
        {hour}
      </Flap>
      <Flap slot="clock-minutes" says={minutes}>
        {minutes}
      </Flap>
    </div>
  );
}

/** The lamp in the globe, which is dark mode. It saves the person's own setting. */
export function LampSwitch() {
  const { mode, setAppearance } = useLook();
  const [failed, setFailed] = useState(false);
  const lit = mode === "dark";
  return (
    <button
      type="button"
      className="ja2-toggle"
      aria-pressed={lit}
      aria-label={failed ? "Lamp. It couldn't save. Try again." : "Lamp"}
      title={lit ? "Turn the lamp off, for light mode" : "Turn the lamp on, for dark mode"}
      onClick={() => {
        setFailed(false);
        setAppearance(lit ? "light" : "dark").catch(() => setFailed(true));
      }}
    >
      <svg viewBox="0 0 38 38" aria-hidden="true">
        <circle className="plate" cx="19" cy="19" r="17" />
        <circle className="nut" cx="19" cy="19" r="8" />
        <path className="bat" d="M16.5 19 14.8 5.5a4.2 4.2 0 0 1 8.4 0L21.5 19Z" />
      </svg>
      <span aria-hidden="true">{failed ? "Retry" : "Lamp"}</span>
    </button>
  );
}

// ------------------------------------------------------------- dials

const spoke = (deg: number, r: number) => {
  const a = (deg - 90) * RAD;
  return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
};
const arc = (from: number, to: number, r: number) =>
  `M${spoke(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${spoke(to, r)}`;
const MARKS = Array.from({ length: 21 }, (_, i) => {
  const long = i % 5 === 0;
  return { long, d: `M${spoke(-120 + i * 12, 36)}L${spoke(-120 + i * 12, long ? 28 : 32)}` };
});

/** A round cockpit gauge. The needle runs from the left, "Needs a visit", to the right, "Fresh". */
export function Dial({ value }: { value: number }) {
  return (
    <svg className="ja2-dial" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="rim" cx="50" cy="50" r="49" />
      <circle className="plate" cx="50" cy="50" r="44" />
      <path className="arc low" d={arc(-120, -30, 39.5)} />
      <path className="arc mid" d={arc(-27, 45, 39.5)} />
      <path className="arc high" d={arc(48, 120, 39.5)} />
      {MARKS.map((m) => (
        <path key={m.d} className={m.long ? "mark" : "fine"} d={m.d} />
      ))}
      <path
        className="needle"
        style={{ transform: `rotate(${-120 + value * 240}deg)` }}
        d="M48.3 56 49.2 17h1.6L51.7 56Z"
      />
      <circle className="hub" cx="50" cy="50" r="8" />
    </svg>
  );
}

const healthWord = (health: number) =>
  health > 0.7 ? "Fresh" : health > 0.4 ? "Fine for now" : "Needs a visit";

/** One dial an area, in the area's colour. It opens the area. */
export function Dials({
  areas,
  colourOf,
}: {
  areas: readonly AreaWithHealth[];
  colourOf: (areaId: number) => string;
}) {
  return (
    <ul className="ja2-dials">
      {areas.map((area) =>
        area.health === null ? null : (
          <li key={area.id} style={{ "--at": colourOf(area.id) } as React.CSSProperties}>
            <Link to={`/chores/areas/${area.id}`} title={`${Math.round(area.health * 100)}% fresh`}>
              <Dial value={area.health} />
              <b>{area.name}</b>
              <small>{healthWord(area.health)}</small>
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}
