// The Calendar page's filter by calendar. Invented calendars and events.

import { afterEach, describe, expect, it, vi } from "vitest";
import type { CalendarDay, CalendarEvent, CalendarInfo } from "../shared/types.ts";
import {
  allHidden,
  HIDDEN_KEY,
  readHidden,
  toggled,
  visibleDays,
  writeHidden,
} from "../src/lib/calendarFilter.ts";

const home: CalendarInfo = { id: "home@example.com", name: "Home", color: "#4a90d9" };
const work: CalendarInfo = { id: "work@example.com", name: "Alex at work", color: "#d94a4a" };
const holidays: CalendarInfo = { id: "holidays@example.com", name: "Holidays", color: "#2f8f5b" };
const calendars = [home, work, holidays];

function event(key: string, calendarIds: string[], overlapsWith: string[] = []): CalendarEvent {
  const first = calendars.find((c) => c.id === calendarIds[0]);
  return {
    key,
    calendarIds,
    calendar: first?.name ?? "Calendar",
    color: first?.color ?? "#888888",
    title: key,
    allDay: false,
    start: "2026-12-07T09:00:00-08:00",
    end: "2026-12-07T10:00:00-08:00",
    time: "9:00 AM to 10:00 AM",
    free: false,
    private: false,
    busyOnly: false,
    holiday: false,
    overlapsWith,
  };
}

/** A fake localStorage, or one that throws like a locked-down browser. */
function stubStorage(options: { throws?: boolean; saved?: string } = {}) {
  const store = new Map<string, string>();
  if (options.saved !== undefined) store.set(HIDDEN_KEY, options.saved);
  const fail = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  vi.stubGlobal("localStorage", {
    getItem: options.throws ? fail : (k: string) => store.get(k) ?? null,
    setItem: options.throws ? fail : (k: string, v: string) => store.set(k, v),
    removeItem: options.throws ? fail : (k: string) => store.delete(k),
  });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe("saving hidden calendars", () => {
  it("survives a reload on the same device", () => {
    stubStorage();
    writeHidden(new Set([work.id]));
    expect(readHidden()).toEqual(new Set([work.id]));
  });

  it("clears the saved list once every calendar shows", () => {
    const store = stubStorage({ saved: JSON.stringify([work.id]) });
    writeHidden(new Set());
    expect(store.has(HIDDEN_KEY)).toBe(false);
  });

  it("shows everything when storage is blocked", () => {
    stubStorage({ throws: true });
    expect(() => writeHidden(new Set([work.id]))).not.toThrow();
    expect(readHidden()).toEqual(new Set());
  });

  it("shows everything when the saved list is garbled", () => {
    stubStorage({ saved: "{not json" });
    expect(readHidden()).toEqual(new Set());
    stubStorage({ saved: JSON.stringify({ hidden: [work.id] }) });
    expect(readHidden()).toEqual(new Set());
    stubStorage({ saved: JSON.stringify([work.id, 7, null]) });
    expect(readHidden()).toEqual(new Set([work.id]));
  });
});

describe("toggled", () => {
  it("hides a shown calendar and shows a hidden one", () => {
    const hidden = toggled(new Set(), work.id, calendars);
    expect(hidden).toEqual(new Set([work.id]));
    expect(toggled(hidden, work.id, calendars)).toEqual(new Set());
  });

  it("forgets calendars no longer shared, so they show if shared again", () => {
    const hidden = toggled(new Set(["gone@example.com"]), work.id, calendars);
    expect(hidden).toEqual(new Set([work.id]));
  });
});

describe("allHidden", () => {
  it("is true only when every shared calendar is hidden", () => {
    expect(allHidden(calendars, new Set([home.id, work.id]))).toBe(false);
    expect(allHidden(calendars, new Set([home.id, work.id, holidays.id]))).toBe(true);
  });

  it("is false with no calendars at all", () => {
    expect(allHidden([], new Set())).toBe(false);
  });

  it("shows a newly shared calendar", () => {
    const later: CalendarInfo = { id: "new@example.com", name: "New", color: "#000000" };
    const hidden = new Set([home.id, work.id, holidays.id]);
    expect(allHidden([...calendars, later], hidden)).toBe(false);
  });
});

describe("visibleDays", () => {
  const keys = (days: CalendarDay[]) => days.map((d) => d.events.map((e) => e.key));

  it("leaves the days alone when nothing is hidden", () => {
    const days = [{ date: "2026-12-07", events: [event("a", [home.id])] }];
    expect(visibleDays(days, calendars, new Set())).toBe(days);
  });

  it("takes out a hidden calendar's events on every day", () => {
    const days = [
      { date: "2026-12-07", events: [event("a", [home.id]), event("b", [work.id])] },
      { date: "2026-12-08", events: [event("b", [work.id]), event("c", [holidays.id])] },
    ];
    expect(keys(visibleDays(days, calendars, new Set([work.id])))).toEqual([["a"], ["c"]]);
  });

  it("drops overlap warnings with hidden events", () => {
    const days = [
      {
        date: "2026-12-07",
        events: [
          event("a", [home.id], ["b", "c"]),
          event("b", [work.id], ["a"]),
          event("c", [home.id], ["a"]),
        ],
      },
    ];
    const [day] = visibleDays(days, calendars, new Set([work.id]));
    expect(day?.events.map((e) => [e.key, e.overlapsWith])).toEqual([
      ["a", ["c"]],
      ["c", ["a"]],
    ]);
  });

  it("keeps an event on two calendars while either one shows", () => {
    const dinner = event("dinner", [home.id, work.id]);
    const days = [{ date: "2026-12-07", events: [dinner] }];

    const [day] = visibleDays(days, calendars, new Set([home.id]));
    expect(day?.events[0]).toMatchObject({ key: "dinner", calendar: "Alex at work" });
    expect(day?.events[0]?.color).toBe(work.color);

    expect(keys(visibleDays(days, calendars, new Set([home.id, work.id])))).toEqual([[]]);
  });
});
