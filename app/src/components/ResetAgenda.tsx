// What to talk about in the Sunday reset: last week's wins, what still waits, and the
// days ahead.

import type { ResetAgenda as Agenda } from "../../shared/reset.ts";
import { useSession } from "../lib/session.tsx";
import { SlipQuestions } from "./SlipQuestions.tsx";
import { Card } from "./ui.tsx";

const longDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const NO_CALENDAR = {
  "not-connected": "The calendar isn't connected.",
  "access-lost": "Cody lost its access to the calendar. The Calendar page says what to do.",
  unavailable: "Google Calendar isn't answering right now.",
};

export function ResetAgenda({ agenda }: { agenda: Agenda | undefined }) {
  const { userById } = useSession();
  if (!agenda) return <Card title="Talk about">{null}</Card>;
  const { wins, asks, waiting, calendar, dinners, ideas } = agenda;
  const planned = dinners.filter((d) => d.dinner !== null);
  const days = calendar.status === "ok" ? calendar.days.filter((d) => d.events.length > 0) : [];
  return (
    <Card title="Talk about">
      <h3 className="sheet-subhead">Last week's wins</h3>
      <p className={wins.length === 0 ? "muted" : undefined}>
        {wins.length === 0 ? "Nothing marked done yet. What went well?" : `${wins.join(", ")}.`}
      </p>
      <h3 className="sheet-subhead">What slipped</h3>
      <SlipQuestions asks={asks} />
      {asks.length + waiting.length === 0 && (
        <p className="muted">Nothing. Everything is up to date.</p>
      )}
      <ul className="reset-agenda">
        {waiting.map((c) => (
          <li key={c.id}>
            <span>{c.title}</span>
            <span className="muted small">{userById(c.effectiveAssigneeId)?.name ?? "Nobody"}</span>
          </li>
        ))}
      </ul>
      {ideas.length > 0 && (
        <>
          <h3 className="sheet-subhead">Ideas to talk about</h3>
          <ul className="reset-agenda">
            {ideas.map((i) => (
              <li key={i.id}>
                <span>{i.title}</span>
                <span className="muted small">{userById(i.ownerId)?.name}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="sheet-subhead">Dinners</h3>
      <p className={planned.length === 0 ? "muted" : undefined}>
        {planned.length === 0
          ? "Nothing planned. Three or four is plenty. Which evenings are busy, and what do you feel like?"
          : `${planned.map((d) => `${d.dinner?.name} on ${longDay(d.day)}`).join(", ")}.`}
      </p>
      <h3 className="sheet-subhead">The days ahead</h3>
      {calendar.status !== "ok" && <p className="muted">{NO_CALENDAR[calendar.status]}</p>}
      {calendar.status === "ok" && days.length === 0 && (
        <p className="muted">Nothing on the calendar.</p>
      )}
      <ul className="reset-agenda reset-days">
        {days.map((d) => (
          <li key={d.date}>
            <strong>{longDay(d.date)}</strong>
            <ul>
              {d.events.map((e) => (
                <li key={e.key}>
                  {e.title}
                  {!e.holiday && e.time && <span className="muted">, {e.time}</span>}
                  {e.overlapsWith.length > 0 && <span className="tag">Overlaps</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  );
}
