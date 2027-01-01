// The new first page (docs/redesign/README.md). The top half is tonight: the events, the
// chores that fit your time, and what everyone else has. A line of seven days follows, and
// what is coming is under it.

import { useState } from "react";
import type { Summary, Week } from "../../shared/types.ts";
import { GettingStarted } from "../components/GettingStarted.tsx";
import { PlanOffers } from "../components/PlanOffers.tsx";
import { TimerCard } from "../components/TimerCard.tsx";
import { PausedLine } from "../house/Pause.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { DinnerLine } from "../meals/Tonight.tsx";
import { useDinners } from "../meals/useDinners.ts";
import { InterruptedButton } from "../notes/LeftOff.tsx";
import { LeftOffToday, NotesBack } from "../notes/NotesToday.tsx";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import { WeatherCredit, WeatherWords } from "../themes/WeatherWords.tsx";
import { Board } from "../today/Board.tsx";
import { NobodyHas, PlanLines } from "../today/Coming.tsx";
import { DaysAhead } from "../today/DaysAhead.tsx";
import { DaysLine } from "../today/DaysLine.tsx";
import { dropOf } from "../today/drop.ts";
import { TonightEvents, useCalendarDays } from "../today/Events.tsx";
import { Frame, REFRESH_MS } from "../today/Frame.tsx";
import { JustList } from "../today/JustList.tsx";
import { AskLines, MadeLine, OtherColumns, OtherEvenings } from "../today/Lines.tsx";
import { Month } from "../today/Month.tsx";
import { Heading } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { RestColumn, TimeButton, TonightList } from "../today/TonightList.tsx";
import { dropProps, useDrag } from "../today/useDrag.ts";
import { dayParts } from "../today/words.ts";

export function TodayPage() {
  // Asked for here and not in Front, so they don't wait for the evening.
  const { data: week } = useLoad(() => api<Week>("/week"), { refreshMs: REFRESH_MS });
  const { data: summary } = useLoad(() => api<Summary>("/summary"));
  return (
    <Frame name="front">
      <Front week={week} summary={summary} />
    </Frame>
  );
}

function Front({ week, summary }: { week: Week | undefined; summary: Summary | undefined }) {
  const { me, users } = useSession();
  const alone = users.length === 1;
  const value = useToday();
  const today = value.evening.date;
  const calendar = useCalendarDays(today, 7);
  const dinners = useDinners();
  const plans = summary?.plans ?? [];
  const nobodyHas = <NobodyHas tasks={summary?.upForGrabs ?? []} />;
  // In "Your time tonight" it always is. Here only when the last column has little in it.
  const roomForTidy = plans.length + (summary?.upForGrabs.length ?? 0) < 2;
  const wide = useWide();
  const { bare } = useLook();
  const [picked, setDay] = useState<string | null>(null);
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
  const [month, setMonth] = useState(false);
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
  useDrag(wide && !bare, (id, place) => {
    const chore = [...value.evening.chores, ...(week?.chores ?? [])].find((c) => c.id === id);
    const drop = chore && dropOf(chore, place, me.id, value);
    if (drop) void value.change(drop);
  });

  const { weekday, date } = dayParts(today);
  const ahead = week && (
    <DaysAhead week={week} calendar={calendar} dinners={dinners} open={openDays} onFold={fold} />
  );
  if (bare) {
    return (
      <>
        <header className="page-head today-top">
          <h1>
            {weekday}, {date}
          </h1>
        </header>
        <div className="page-body just-list">
          <PausedLine today={today} />
          {/* Somebody waits for an answer to these. */}
          {value.asks.length > 0 && <AskLines />}
          <JustList>
            <LeftOffToday />
            <NotesBack today={today} />
            <Heading aside={<TimeButton />}>Your time tonight</Heading>
            <TonightEvents calendar={calendar} date={today} />
            <DinnerLine dinners={dinners} />
            {value.asks.length === 0 && <AskLines />}
            <OtherEvenings />
            <InterruptedButton />
            {ahead}
            <PlanLines plans={plans} />
            {nobodyHas}
            <PlanOffers />
            <MadeLine />
            <WeatherCredit />
          </JustList>
        </div>
      </>
    );
  }
  return (
    <>
      <header className="page-head today-top">
        <h1>
          <b>{weekday}</b>, {date}
        </h1>
        <WeatherWords />
      </header>
      <div className="page-body">
        <div className="today-tidy">
          <TimerCard place="top" />
        </div>
        <PausedLine today={today} />
        <LeftOffToday />
        {wide ? (
          <section className="today-now">
            <div {...dropProps({ kind: "who", userId: me.id })}>
              <TonightEvents calendar={calendar} date={today} />
              <DinnerLine dinners={dinners} />
              <TonightList restApart={alone} />
              <InterruptedButton />
            </div>
            <div>
              {alone ? <RestColumn /> : <OtherColumns />}
              <AskLines />
              <NotesBack today={today} />
              <PlanOffers />
              <MadeLine />
            </div>
            <div>
              {plans.length > 0 && <Heading>Plans</Heading>}
              <PlanLines plans={plans} />
              {nobodyHas}
              <GettingStarted />
              {roomForTidy && <TimerCard place="below" />}
            </div>
          </section>
        ) : (
          <section className="today-now">
            <TonightEvents calendar={calendar} date={today} />
            <DinnerLine dinners={dinners} />
            <TonightList />
            <InterruptedButton />
            <NotesBack today={today} />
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
          {week && !month && wide && (
            <Board week={week} calendar={calendar} dinners={dinners} chosen={day} />
          )}
          {week && !month && !wide && (
            <>
              {ahead}
              <PlanLines plans={plans} />
              {nobodyHas}
              <PlanOffers />
              <MadeLine />
            </>
          )}
          <WeatherCredit />
        </section>
      </div>
    </>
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
