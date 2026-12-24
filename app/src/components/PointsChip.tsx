// The points chip on a chore, and the receipt it opens (issue 135). The chip
// is a button, not a tooltip, so it works on a phone. The receipt renders
// whatever lines the server sends, so a new kind of line needs no change here.

import { useState } from "react";
import { Link } from "react-router";
import { TAG_POINTS_MAX } from "../../shared/points.ts";
import { dueByLabel, isTask } from "../../shared/tasks.ts";
import type { Chore } from "../../shared/types.ts";
import { dayLabel, pointsChip, pts, todayHere, windowLine } from "../lib/points.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { Sheet } from "./Sheet.tsx";

/** Nothing at all for a person who has points off, so a row needs no check of its own. */
export function PointsChip({ chore }: { chore: Chore }) {
  const shows = useShowsPoints();
  const [open, setOpen] = useState(false);
  if (!shows) return null;
  const chip = pointsChip(chore.points, chore.due, todayHere(), isTask(chore));
  return (
    <>
      <button
        type="button"
        className={`tag points-chip${chip.muted ? " muted" : ""}`}
        onClick={() => setOpen(true)}
        aria-label={`${chore.title}: ${chip.label}`}
      >
        {chip.text}
      </button>
      {open && (
        <Sheet title={chore.title} onClose={() => setOpen(false)}>
          <PointsReceipt chore={chore} />
        </Sheet>
      )}
    </>
  );
}

export function PointsReceipt({ chore }: { chore: Chore }) {
  const { me, userById } = useSession();
  const today = todayHere();
  const { points } = chore;

  if (points.paid) {
    const who =
      points.paid.userId === me.id ? "You" : (userById(points.paid.userId)?.name ?? "Someone");
    const on = dayLabel(todayHere(new Date(points.paid.at)), today);
    return (
      <div className="receipt">
        <p>
          {who} earned {pts(points.paid.amount)} for this{" "}
          {on === "today" || on === "yesterday" ? on : `on ${on}`}.
        </p>
        <p className="muted">
          {points.paysAgainOn === null
            ? "It pays once, and it has."
            : `It pays again ${dayLabel(points.paysAgainOn, today)}.`}
        </p>
        <HowPointsWork />
      </div>
    );
  }

  const sum = points.lines.reduce((total, line) => total + line.amount, 0);
  // The server trims the tag lines at the limit, so say why one reads low.
  const tagsTrimmed = chore.tags.reduce((total, tag) => total + tag.points, 0) > TAG_POINTS_MAX;
  const notYet = !isTask(chore) && !chore.due && points.dueOn !== null && points.dueOn > today;
  const dueBy = dueByLabel(chore, today);
  return (
    <div className="receipt">
      <dl className="receipt-lines">
        {points.lines.map((line, i) => (
          <div className="receipt-line" key={`${line.kind}-${line.label}`}>
            <dt>{line.label}</dt>
            <dd>{i === 0 ? line.amount : `+${line.amount}`}</dd>
          </div>
        ))}
        <div className="receipt-line receipt-total">
          <dt>Worth now to you</dt>
          <dd>{pts(points.now)}</dd>
        </div>
      </dl>
      {tagsTrimmed && (
        <p className="muted small">The tags on a chore add at most {pts(TAG_POINTS_MAX)}.</p>
      )}
      {sum > points.cap && <p className="muted small">A chore pays at most {pts(points.cap)}.</p>}
      {points.tomorrow > points.now && (
        <p className="small">Tomorrow, if nobody does it first: {pts(points.tomorrow)}.</p>
      )}
      {notYet && points.dueOn && (
        <p className="muted small">It falls due {dayLabel(points.dueOn, today)}.</p>
      )}
      {dueBy && <p className="muted small">{dueBy}.</p>}
      <p className="muted small">{windowLine(chore.cadence, chore.everyDays)}</p>
      <HowPointsWork />
    </div>
  );
}

function HowPointsWork() {
  return (
    <p className="small">
      <Link to="/perks#how-points">How points work</Link>
    </p>
  );
}
