import { Link } from "react-router";
import { minutesFor } from "../../shared/load.ts";
import { EVENING_MAX, EVENING_MIN } from "../../shared/tonight.ts";
import { Icon } from "../components/Icon.tsx";
import { OPENED } from "../pages/JustOnePage.tsx";
import { Stepper, TodaySheet } from "./parts.tsx";
import { Row, rowsOf } from "./Row.tsx";
import { useToday } from "./TodayContext.tsx";
import { AddTonight } from "./TonightList.tsx";
import { useSettled } from "./useSettled.ts";
import { dayParts, lasts, stepMinutes, whyWords } from "./words.ts";

/** Monday first, the way the family's week runs. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Your time tonight": the minutes, what fits and why, what can wait, and a usual week. */
export function TimeSheet({ onClose }: { onClose: () => void }) {
  const { evening, nameOf, change } = useToday();
  const { date, chores, list, rest, asking } = evening;
  const [minutes, setMinutes] = useSettled(evening.minutes, (value) =>
    change({ method: "PUT", path: "/tonight/minutes", body: { minutes: value } }),
  );
  const [usual, setUsual] = useSettled(evening.usual, (value) =>
    change({ method: "PUT", path: "/tonight/usual", body: { usual: value } }),
  );
  const today = DAY.indexOf(dayParts(date).weekday);
  const slipped = rowsOf(
    chores,
    asking.filter((a) => a.why === "slipped"),
  ).map(({ chore }) => `"${chore.title}"`);

  return (
    <TodaySheet title="Your time tonight" onClose={onClose}>
      <div className="time-big">
        <Stepper label="Your time tonight" minutes={minutes} onChange={setMinutes} />
      </div>
      {list.length > 0 && (
        <section>
          <h3>What fits, and why</h3>
          <ol className="whys">
            {rowsOf(chores, list).map(({ item, chore }) => (
              <li key={chore.id} className={item.done ? "done" : undefined}>
                <b>{chore.title}</b>
                <span>{whyWords(item.why, date, nameOf)}</span>
                <em>{lasts(minutesFor(chore))}</em>
              </li>
            ))}
          </ol>
          <p className="muted small">
            Cody fills your time in this order: your minimum list, then what has a date, then what
            something else waits on, then what has waited longest. There is always at least one.
          </p>
          <Link className="secondary time-one" to="/one" state={OPENED}>
            Show me just one at a time
          </Link>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h3>Can wait</h3>
          <ul className="rows quiet">
            {rowsOf(chores, rest).map(({ item, chore }) => (
              <Row
                key={chore.id}
                chore={chore}
                why={item.why}
                rest
                action={<AddTonight id={chore.id} />}
              />
            ))}
          </ul>
        </section>
      )}
      {slipped.length > 0 && (
        <p className="muted small">
          {slipped.length > 1
            ? `${slipped.slice(0, -1).join(", ")} and ${slipped.at(-1)}`
            : slipped[0]}{" "}
          waited three evenings, so Cody asks about {slipped.length > 1 ? "them" : "it"} on Sunday.
        </p>
      )}
      <section>
        <h3>Your usual week</h3>
        <div className="usual">
          {WEEK.map((day) => {
            const value = usual[day] as number;
            const set = (up: boolean) =>
              setUsual(usual.map((m, n) => (n === day ? stepMinutes(m, up) : m)));
            return (
              <div key={day} className={day === today ? "on" : undefined}>
                <button
                  type="button"
                  onClick={() => set(true)}
                  disabled={value >= EVENING_MAX}
                  aria-label={`More on ${DAY[day]}`}
                >
                  <Icon name="plus" />
                </button>
                <span className="usual-bar" aria-hidden="true">
                  <i style={{ transform: `scaleY(${Math.min(1, value / 120).toFixed(2)})` }} />
                </span>
                <output aria-label={`${DAY[day]}, ${lasts(value)}`}>{value}</output>
                <button
                  type="button"
                  onClick={() => set(false)}
                  disabled={value <= EVENING_MIN}
                  aria-label={`Less on ${DAY[day]}`}
                >
                  <Icon name="minus" />
                </button>
                <b>{DAY[day]?.slice(0, 3)}</b>
              </div>
            );
          })}
        </div>
        <p className="muted small">
          Minutes for the house on each evening. Only you see yours, and only you set them.
        </p>
      </section>
    </TodaySheet>
  );
}
