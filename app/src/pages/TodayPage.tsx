// The new first page (docs/redesign/README.md). The top half is tonight: the events, the
// chores that fit your time, and what everyone else has. A line of seven days follows, and
// what is coming is under it. It isn't in the menu yet.

import { useCallback, useMemo, useState } from "react";
import type { CalendarEvent, Handoff, Summary, Tonight, Week } from "../../shared/types.ts";
import { EventDetails } from "../components/calendar/EventDetails.tsx";
import { GettingStarted } from "../components/GettingStarted.tsx";
import { PlanOffers } from "../components/PlanOffers.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import { Board } from "../today/Board.tsx";
import { ChoreCard } from "../today/ChoreCard.tsx";
import { NobodyHas, PlanLines } from "../today/Coming.tsx";
import { DaysAhead } from "../today/DaysAhead.tsx";
import { DaysLine } from "../today/DaysLine.tsx";
import { dropOf } from "../today/drop.ts";
import { OpenEvent, TonightEvents, useCalendarDays } from "../today/Events.tsx";
import {
  AskLines,
  MadeLine,
  OtherColumns,
  OtherEvenings,
  PersonSheet,
  RunningStrip,
} from "../today/Lines.tsx";
import { Month } from "../today/Month.tsx";
import { Heading, Toast } from "../today/parts.tsx";
import { TimeSheet } from "../today/TimeSheet.tsx";
import { type Opened, TodayProvider, type TodayValue } from "../today/TodayContext.tsx";
import { TonightList } from "../today/TonightList.tsx";
import "../today/today.css";
import { useDo } from "../today/useDo.ts";
import { dropProps, useDrag } from "../today/useDrag.ts";
import { dayParts } from "../today/words.ts";

/** The other person ticks things off too. */
const REFRESH_MS = 60_000;

export function TodayPage() {
  const { data: evening, error } = useLoad(() => api<Tonight>("/tonight"), {
    refreshMs: REFRESH_MS,
  });
  const { data: handoffs } = useLoad(() => api<Handoff[]>("/handoffs"), {
    refreshMs: REFRESH_MS,
  });
  const { me, userById } = useSession();
  const doing = useDo();
  const { data: week } = useLoad(() => api<Week>("/week"), { refreshMs: REFRESH_MS });
  const { data: summary } = useLoad(() => api<Summary>("/summary"));
  const calendar = useCalendarDays(evening?.date, 7);
  const plans = summary?.plans ?? [];
  const wide = useWide();
  const { touches, theme, mode } = useLook();
  const { Foot } = touches;
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const [opened, open] = useState<Opened | null>(null);
  const [picked, setDay] = useState<string | null>(null);
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
  const [month, setMonth] = useState(false);
  const today = evening?.date ?? "";
  // At midnight the day somebody picked may be over.
  const day = picked !== null && picked >= today ? picked : today;

  function pickDay(date: string) {
    setDay(date);
    // On a computer the whole week is on the page already.
    if (month || wide) return;
    setOpenDays(new Set(date === today ? [] : [date]));
    // After the day has opened, so its place is known.
    requestAnimationFrame(() => scrollToDay(date === today ? null : date));
  }
  function fold(date: string) {
    const next = new Set(openDays);
    if (next.delete(date)) setDay(today);
    else {
      next.add(date);
      setDay(date);
    }
    setOpenDays(next);
  }
  function toggleMonth() {
    setMonth(!month);
    // The week can't show a day that is further away.
    if (month && !week?.days.some((d) => d.date === day)) setDay(today);
    requestAnimationFrame(() => (wide ? showMonth() : scrollToDay("month")));
  }
  const close = useCallback(() => open(null), []);
  const value = useMemo<TodayValue | null>(() => {
    if (!evening) return null;
    const asks = (handoffs ?? []).filter((h) => h.state === "asked" && h.toId === me.id);
    return { ...doing, evening, asks, open, nameOf: (id) => userById(id)?.name ?? "Someone" };
  }, [evening, handoffs, doing, me.id, userById]);
  useDrag(wide && value !== null, (id, place) => {
    const chore = [...(evening?.chores ?? []), ...(week?.chores ?? [])].find((c) => c.id === id);
    const drop = value && chore && dropOf(chore, place, me.id, value);
    if (drop) void value.change(drop);
  });
  if (!value) {
    return (
      <div className="page today">
        <ErrorNote error={error} />
      </div>
    );
  }
  const { weekday, date } = dayParts(value.evening.date);
  return (
    <TodayProvider value={value}>
      <OpenEvent.Provider value={setEvent}>
        <div className="page today">
          <header className="today-top">
            <h1>
              <b>{weekday}</b>, {date}
            </h1>
          </header>
          {wide ? (
            <section className="today-now">
              <div {...dropProps({ kind: "who", userId: me.id })}>
                <TonightEvents calendar={calendar} date={value.evening.date} />
                <TonightList />
              </div>
              <div>
                <OtherColumns />
                <AskLines />
                <PlanOffers lines />
                <MadeLine />
              </div>
              <div>
                {plans.length > 0 && <Heading>Plans</Heading>}
                <PlanLines plans={plans} />
                <NobodyHas tasks={summary?.upForGrabs ?? []} />
                <GettingStarted />
              </div>
            </section>
          ) : (
            <section className="today-now">
              <TonightEvents calendar={calendar} date={value.evening.date} />
              <TonightList />
              <AskLines />
              <OtherEvenings />
              <GettingStarted />
            </section>
          )}
          {week && (
            <DaysLine
              days={week.days}
              chosen={day}
              onPick={pickDay}
              month={month}
              onMonth={toggleMonth}
            />
          )}
          <section className="today-next">
            {week && month && (
              <Month today={week.today} chosen={day} onPick={setDay} plans={plans} titles={wide} />
            )}
            {week && !month && wide && <Board week={week} calendar={calendar} chosen={day} />}
            {week && !month && !wide && (
              <>
                <DaysAhead week={week} calendar={calendar} open={openDays} onFold={fold} />
                <PlanLines plans={plans} />
                <NobodyHas tasks={summary?.upForGrabs ?? []} />
                <PlanOffers lines />
                <MadeLine />
              </>
            )}
            {Foot && <Foot theme={theme} mode={mode} />}
          </section>
          <div className="today-dock">
            {!opened && <Toast />}
            <RunningStrip />
          </div>
          {opened?.kind === "chore" && <ChoreCard key={opened.id} id={opened.id} onClose={close} />}
          {opened?.kind === "time" && <TimeSheet onClose={close} />}
          {opened?.kind === "person" && <PersonSheet id={opened.id} onClose={close} />}
          {event && (
            <EventDetails eventKey={event.key} preview={event} onClose={() => setEvent(null)} />
          )}
        </div>
      </OpenEvent.Provider>
    </TodayProvider>
  );
}

const gently = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/** Scrolls as far as it takes to see the whole month, and not at all when it closes. */
function showMonth(): void {
  document.querySelector(".ahead-month")?.scrollIntoView({ block: "nearest", behavior: gently() });
}

/** Puts a day right under the line, or the page back at its top for today. */
function scrollToDay(date: string | null): void {
  const target =
    date === null
      ? null
      : (document.getElementById(`day-${date}`) ?? document.querySelector(".today-next"));
  const line = document.querySelector(".days-line")?.getBoundingClientRect().height ?? 0;
  const top = target ? target.getBoundingClientRect().top + window.scrollY - line : 0;
  window.scrollTo({ top, behavior: gently() });
}
