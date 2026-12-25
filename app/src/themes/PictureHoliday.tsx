import {
  BY_CALENDAR,
  HOLIDAYS,
  type HolidayId,
  holidayAfter,
  holidayOn,
  holidayUntil,
  isHoliday,
  NO_HOLIDAY,
} from "../../shared/holidays.ts";
import { pickedHoliday, useFamilyDay } from "./sceneHoliday.ts";

const ALL = Object.entries(HOLIDAYS) as Array<[HolidayId, { label: string }]>;
const dayWords = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/** The holiday on the calendar, one the person likes, or none. */
export function PictureHoliday({ save }: { save: (value: string) => Promise<boolean> }) {
  const picked = pickedHoliday.use();
  const day = useFamilyDay();

  const pick = async (value: string) => {
    pickedHoliday.tryOut(value);
    if (!(await save(value))) pickedHoliday.tryOut(null);
  };
  const now = holidayOn(day);
  const until = holidayUntil(day);
  const next = holidayAfter(day);
  const own = isHoliday(picked) ? picked : null;
  const choice = (value: string, on: boolean, label: string) => (
    <button type="button" aria-pressed={on} onClick={() => on || pick(value)}>
      {label}
    </button>
  );
  return (
    <div className="look-part">
      <div className="look-appearance">
        <strong id="holiday-label">Holidays</strong>
        <fieldset className="segmented" aria-labelledby="holiday-label">
          {choice(BY_CALENDAR, picked === BY_CALENDAR, "Follow the calendar")}
          {choice(now ?? next.id, own !== null, "Pick one")}
          {choice(NO_HOLIDAY, picked === NO_HOLIDAY, "None")}
        </fieldset>
      </div>
      {own && (
        <fieldset className="look-kinds">
          <legend className="sr-only">Holiday in the picture</legend>
          {ALL.map(([value, { label }]) => (
            <button
              key={value}
              type="button"
              className={value === own ? "pill on" : "pill"}
              aria-pressed={value === own}
              onClick={() => pick(value)}
            >
              {label}
            </button>
          ))}
        </fieldset>
      )}
      {picked === BY_CALENDAR && (
        <p className="muted small look-note">
          {now && until
            ? `${HOLIDAYS[now].label} is in the picture until ${dayWords(until)}.`
            : `Next is ${HOLIDAYS[next.id].label}, from ${dayWords(next.from)}.`}
        </p>
      )}
    </div>
  );
}
