import { type ReactNode, useEffect } from "react";
import { Link } from "react-router";
import { driestDay, hourIn, isOutdoors } from "../../shared/forecast.ts";
import { minutesFor } from "../../shared/load.ts";
import { oftenLabel } from "../../shared/reset.ts";
import { isTask } from "../../shared/tasks.ts";
import type { Area, Chore, HistoryEntry, PutOff, WhoDoes } from "../../shared/types.ts";
import { choreLink } from "../components/ChoreRow.tsx";
import { StepList } from "../components/ChoreSteps.tsx";
import { Description } from "../components/Description.tsx";
import { HighFiveButton } from "../components/HighFive.tsx";
import { PointsChip } from "../components/PointsChip.tsx";
import { timeAgo } from "../components/ui.tsx";
import { markDone } from "../components/WelcomeBack.tsx";
import { api, sendUndoable } from "../lib/api.ts";
import { familyZone } from "../lib/connection.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useOpenSessions } from "../lib/sessions.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useHomeWeather } from "../lib/weather.ts";
import { ChoreNotes } from "../notes/ChoreNotes.tsx";
import { DayPicker, Stepper, TodaySheet } from "./parts.tsx";
import { useToday } from "./TodayContext.tsx";
import type { Change } from "./useDo.ts";
import { useSettled } from "./useSettled.ts";
import { dayWord, lasts, whyWords } from "./words.ts";

/**
 * One chore over the page: why it is on the list, what to do with it, who does it, and
 * which day this round is on. Everything rarer is on the chore's own page.
 */
export function ChoreCard({ id, onClose }: { id: number; onClose: () => void }) {
  const { evening } = useToday();
  // A chore on another day isn't in the evening, so the card asks for its own.
  const { data } = useLoad(async () => {
    const [chores, areas] = await Promise.all([api<Chore[]>("/chores"), api<Area[]>("/areas")]);
    return { chore: chores.find((c) => c.id === id) ?? null, areas };
  });
  const chore = data ? data.chore : evening.chores.find((c) => c.id === id);
  // Somebody removed it meanwhile.
  useEffect(() => {
    if (chore === null) onClose();
  }, [chore, onClose]);
  if (!chore) return null;
  const place = chore.plan?.title ?? data?.areas.find((a) => a.id === chore.areaId)?.name;
  return (
    <TodaySheet
      title={chore.title}
      rename={{ path: `/chores/${chore.id}`, field: "title" }}
      onClose={onClose}
    >
      <Card chore={chore} place={place} onClose={onClose} />
    </TodaySheet>
  );
}

/** A high five for whoever did it. On your own chore it says how many you got. */
function Thanks({ choreId }: { choreId: number }) {
  const { data } = useLoad(() =>
    api<HistoryEntry[]>(`/history?entity=chore&entityId=${choreId}&limit=5`),
  );
  const { me } = useSession();
  const last = data?.find((e) => e.highFives && !e.undone);
  if (!last?.highFives || (last.highFives.doerId === me.id && last.highFives.count === 0)) {
    return null;
  }
  return (
    <p className="card-thanks">
      {last.summary}
      <HighFiveButton highFives={last.highFives} />
    </p>
  );
}

function Card({
  chore,
  place,
  onClose,
}: {
  chore: Chore;
  place: string | undefined;
  onClose: () => void;
}) {
  const { me, users } = useSession();
  const { evening, nameOf, busy, run, change } = useToday();
  const { data: sessions } = useOpenSessions();
  const { date: today } = evening;
  const { handoff } = chore;
  const on = evening.list.find((t) => t.choreId === chore.id);
  // Somebody else's evening counts too, so a chore they did isn't offered again.
  const theirs = evening.others.flatMap((o) => o.list).find((t) => t.choreId === chore.id);
  const done = Boolean((on ?? theirs)?.done);
  const who = chore.effectiveAssigneeId;
  const mine = who === me.id;
  const running = sessions?.find((s) => s.choreId === chore.id && s.userId === me.id);
  const tookIt = handoff?.state === "accepted" && handoff.toId === me.id;
  const title = `"${chore.title}"`;
  const why = useWhy(chore);

  /** Saves a change, and closes the card when it worked. */
  const go = async (what: Change) => {
    if (await change(what)) onClose();
  };
  const button = (label: ReactNode, act: () => void, main = false) => (
    <button type="button" className={main ? "primary" : "secondary"} disabled={busy} onClick={act}>
      {label}
    </button>
  );
  const post = (path: string, text?: string, body?: unknown) =>
    void go({ method: "POST", path, body, ...(text === undefined ? {} : { text }) });

  const notTonight = () =>
    run(async () => {
      const { body, undoId } = await putOff(chore.id);
      const back = body.backOn === null ? "" : ` It comes back ${dayWord(body.backOn, today)}.`;
      return { text: `Not tonight.${back}`, undoId };
    }).then((ok) => ok && onClose());

  return (
    <>
      {(place || chore.made) && (
        <p className="card-under">
          {[place, chore.made ? "Made with Cody" : null].filter(Boolean).join(", ")}
        </p>
      )}
      <p className="muted">{why}</p>
      <div className="today-acts">
        {done
          ? button(
              "Not done after all",
              () => void go({ method: "DELETE", path: `/chores/${chore.id}/done` }),
            )
          : button(
              "Done",
              () =>
                void run(async () => {
                  await markDone(chore.id);
                  return null;
                }).then((ok) => ok && onClose()),
              true,
            )}
        {!done && !running && button("Start", () => post(`/chores/${chore.id}/start`))}
        {!done && on && button("Not tonight", () => void notTonight())}
        {!done &&
          !on &&
          (mine || who === null) &&
          !chore.waiting &&
          button(
            who === null ? "I'll take it" : "Do it tonight",
            () =>
              void go({
                method: "PUT",
                path: `/tonight/chores/${chore.id}`,
                text: `${title} is on tonight's list.`,
              }),
          )}
        {!done && tookIt && button("Give it back", () => post(`/handoffs/${handoff.id}/give-back`))}
        {!done &&
          handoff?.state === "asked" &&
          handoff.fromId === me.id &&
          button("Take back the ask", () => post(`/handoffs/${handoff.id}/cancel`))}
        {!done &&
          mine &&
          !handoff &&
          users
            .filter((u) => u.id !== me.id && !chore.together?.people.includes(u.id))
            .map((u) => (
              <span key={u.id}>
                {button(`Ask ${u.name}`, () =>
                  post(`/chores/${chore.id}/handoff`, `${u.name} gets asked about ${title}.`, {
                    toId: u.id,
                  }),
                )}
              </span>
            ))}
        {!done &&
          who !== null &&
          !mine &&
          !chore.together?.people.includes(me.id) &&
          button(`Do it for ${nameOf(who)}`, () =>
            post(`/tonight/chores/${chore.id}/instead`, `${title} is yours. ${nameOf(who)} knows.`),
          )}
      </div>
      <section>
        <Description
          id="card-description"
          text={chore.description}
          busy={busy}
          onSave={(description) =>
            change({
              method: "PATCH",
              path: `/chores/${chore.id}`,
              body: { description },
              text: `Saved the description of ${title}.`,
            })
          }
        />
      </section>
      <section>
        <h3>Your notes for it</h3>
        <ChoreNotes choreId={chore.id} />
      </section>
      {done && <Thanks choreId={chore.id} />}
      <WhoDoesIt chore={chore} />
      {chore.steps.length > 0 && (
        <section>
          <h3>Steps</h3>
          <StepList chore={chore} disabled={busy} />
        </section>
      )}
      <section>
        <h3>Move this one to</h3>
        {!done && isOutdoors(chore) && <DriestDay chore={chore} today={today} />}
        <DayPicker
          from={today}
          chosen={chore.points.dueOn && chore.points.dueOn < today ? today : chore.points.dueOn}
          disabled={busy || done}
          onPick={(day) =>
            void change({
              method: "PUT",
              path: `/chores/${chore.id}/day`,
              body: { day },
              text: `${title} is on ${day === today ? "tonight" : dayWord(day, today)}.`,
            })
          }
        />
      </section>
      <Facts chore={chore} />
      <footer className="card-foot">
        <Link to={choreLink(chore.id)} className="today-link">
          Everything about it
        </Link>
        <button
          type="button"
          className="today-link"
          disabled={busy}
          onClick={() =>
            void go({
              method: "DELETE",
              path: `/chores/${chore.id}`,
              text: `Removed ${title}${chore.together ? " for all of you" : ""}.`,
            })
          }
        >
          Remove
        </button>
      </footer>
    </>
  );
}

/** From this hour on, today is over for work outdoors. */
const TOO_LATE = 17;

/** The best day at home for a chore outdoors. It is only a hint. The buttons under it move the chore. */
function DriestDay({ chore, today }: { chore: Chore; today: string }) {
  const weather = useHomeWeather();
  // A task is in time only until the day it is due by.
  const until = isTask(chore) && chore.dueOn && chore.dueOn >= today ? chore.dueOn : null;
  const late = hourIn(Date.now(), familyZone()) >= TOO_LATE;
  const best = driestDay(
    [...weather.values()].filter(
      (d) => (d.date > today || !late) && (until === null || d.date <= until),
    ),
  );
  if (!best) return null;
  const { day, dry } = best;
  const word = dayWord(day.date, today);
  const chance = day.chance === null ? "" : `, with a ${day.chance}% chance of rain`;
  return (
    <p className="muted small">
      {dry
        ? `${word[0]?.toUpperCase()}${word.slice(1)} looks driest${chance}.`
        : `No day looks dry. The best is ${word}${chance}.`}
    </p>
  );
}

const putOff = (id: number) => sendUndoable<PutOff>("POST", `/tonight/chores/${id}/later`);

/** One sentence on where the chore stands tonight. */
function useWhy(chore: Chore): string {
  const { me } = useSession();
  const { evening, nameOf } = useToday();
  const { date: today, list, rest, asking } = evening;
  const { handoff } = chore;
  const held = chore.waitsFor.find((w) => w.holding);
  const on = list.find((t) => t.choreId === chore.id);
  if (on?.done) return `Done ${timeAgo(on.done.at)}.`;
  if (evening.others.some((o) => o.list.some((t) => t.choreId === chore.id && t.done))) {
    return "Done today.";
  }
  if (chore.waiting && held) return `Waits for "${held.title}".`;
  if (handoff?.state === "asked" && handoff.fromId === me.id) {
    return `You asked ${nameOf(handoff.toId)} to take it.`;
  }
  if (asking.some((a) => a.choreId === chore.id && a.why === "slipped")) {
    return "It waited three evenings, so it left tonight's list. Cody asks about it on Sunday.";
  }
  if (on) {
    if (on.why.kind === "added") return "You put it on tonight's list.";
    if (on.why.kind === "took") return `You're doing it for ${nameOf(on.why.fromId)} this time.`;
    return `Picked for tonight. ${whyWords(on.why, today, nameOf)}.`;
  }
  if (rest.some((t) => t.choreId === chore.id)) return "It can wait. Your time tonight is full.";
  const { dueOn } = chore.points;
  if (dueOn !== null && dueOn > today) return `Comes up ${dayWord(dueOn, today)}.`;
  const who = chore.effectiveAssigneeId;
  return who === null ? "Nobody has it yet." : `${nameOf(who)} has it.`;
}

/** Its owner every time, each person in turn, or whoever gets to it. */
function WhoDoesIt({ chore }: { chore: Chore }) {
  const { me, users } = useSession();
  const { busy, change, nameOf } = useToday();
  const usual =
    chore.handoff?.state === "accepted" ? chore.handoff.fromId : chore.effectiveAssigneeId;
  const pick = (
    body: { whoDoes: WhoDoes; assigneeId?: number; assigneeIds?: number[] },
    text: string,
  ) => void change({ method: "PATCH", path: `/chores/${chore.id}`, body, text });
  const choice = (label: string, chosen: boolean, act: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={chosen}
      disabled={busy}
      onClick={() => !chosen && act()}
    >
      {label}
    </button>
  );
  const title = `"${chore.title}"`;
  const [now, next] = chore.turnOrder;
  const people = chore.together?.people;
  const everyone = people !== undefined && people.length === users.length;
  const has = (id: number) => (people ? !everyone && people.includes(id) : usual === id);
  return (
    <section>
      <h3>Who does it</h3>
      <div className="choices">
        {users.map((u) =>
          choice(u.name, chore.whoDoes === "owner" && has(u.id), () =>
            pick({ whoDoes: "owner", assigneeId: u.id }, `${title} is ${u.name}'s now.`),
          ),
        )}
        {users.length > 1 &&
          choice(users.length === 2 ? "Both of us" : "All of us", everyone, () =>
            pick(
              { whoDoes: "owner", assigneeIds: users.map((u) => u.id) },
              `${title} is on everybody's list. Each of you ticks your own.`,
            ),
          )}
        {!isTask(chore) &&
          choice("Take turns", chore.whoDoes === "turns", () =>
            pick({ whoDoes: "turns" }, `${title} takes turns now.`),
          )}
        {!isTask(chore) &&
          choice("Whoever gets to it", chore.whoDoes === "either", () =>
            pick({ whoDoes: "either" }, `${title} is for whoever gets to it.`),
          )}
      </div>
      {people && <p className="muted small">Each of you ticks your own.</p>}
      {now !== undefined && next !== undefined && (
        <p className="muted small">
          {now === me.id
            ? `Your turn now. It's ${nameOf(next)}'s once you've done it.`
            : `${nameOf(now)}'s turn now. ${next === me.id ? "It's yours after that." : `It's ${nameOf(next)}'s after that.`}`}
        </p>
      )}
    </section>
  );
}

function Facts({ chore }: { chore: Chore }) {
  const { change } = useToday();
  const showPoints = useShowsPoints();
  const saved = minutesFor(chore);
  const [minutes, setMinutes] = useSettled(saved, (value) =>
    change({
      method: "PATCH",
      path: `/chores/${chore.id}`,
      body: { typedEstimateMinutes: value },
      text: `"${chore.title}" takes about ${lasts(value)}.`,
    }),
  );
  const often = oftenLabel(chore);
  return (
    <dl className="card-facts">
      <div>
        <dt>Comes round</dt>
        <dd>{often}</dd>
      </div>
      <div>
        <dt>Takes</dt>
        <dd>
          {chore.estimateSource === "learned" ? (
            `About ${saved} min, from the times you started it`
          ) : (
            <Stepper label="Takes" minutes={minutes} onChange={setMinutes} />
          )}
        </dd>
      </div>
      {showPoints && (
        <div>
          <dt>Worth</dt>
          <dd>
            <PointsChip chore={chore} />
          </dd>
        </div>
      )}
      {chore.lastDoneAt && (
        <div>
          <dt>Last done</dt>
          <dd>{timeAgo(chore.lastDoneAt)}</dd>
        </div>
      )}
      {chore.tags.length > 0 && (
        <div>
          <dt>Tags</dt>
          <dd>{chore.tags.map((t) => t.name).join(", ")}</dd>
        </div>
      )}
      {chore.firstStep && (
        <div>
          <dt>Start with</dt>
          <dd>{chore.firstStep}</dd>
        </div>
      )}
    </dl>
  );
}
