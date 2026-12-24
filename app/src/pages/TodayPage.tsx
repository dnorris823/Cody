// The new first page (docs/redesign/README.md). The top half is tonight: the events, the
// chores that fit your time, and what everyone else has. It isn't in the menu yet.

import { useCallback, useMemo, useState } from "react";
import type { Handoff, Tonight } from "../../shared/types.ts";
import { GettingStarted } from "../components/GettingStarted.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { ChoreCard } from "../today/ChoreCard.tsx";
import { TonightEvents } from "../today/Events.tsx";
import { AskLines, MadeLine, OtherEvenings, PersonSheet, RunningStrip } from "../today/Lines.tsx";
import { Toast } from "../today/parts.tsx";
import { TimeSheet } from "../today/TimeSheet.tsx";
import { type Opened, TodayProvider, type TodayValue } from "../today/TodayContext.tsx";
import { TonightList } from "../today/TonightList.tsx";
import "../today/today.css";
import { useDo } from "../today/useDo.ts";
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
  const [opened, open] = useState<Opened | null>(null);
  const close = useCallback(() => open(null), []);
  const value = useMemo<TodayValue | null>(() => {
    if (!evening) return null;
    const asks = (handoffs ?? []).filter((h) => h.state === "asked" && h.toId === me.id);
    return { ...doing, evening, asks, open, nameOf: (id) => userById(id)?.name ?? "Someone" };
  }, [evening, handoffs, doing, me.id, userById]);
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
      <div className="page today">
        <header className="today-top">
          <h1>
            <b>{weekday}</b>, {date}
          </h1>
        </header>
        <section className="today-now">
          <TonightEvents date={value.evening.date} />
          <TonightList />
          <AskLines />
          <OtherEvenings />
          <MadeLine />
          <GettingStarted />
        </section>
        <div className="today-dock">
          {!opened && <Toast />}
          <RunningStrip />
        </div>
        {opened?.kind === "chore" && <ChoreCard key={opened.id} id={opened.id} onClose={close} />}
        {opened?.kind === "time" && <TimeSheet onClose={close} />}
        {opened?.kind === "person" && <PersonSheet id={opened.id} onClose={close} />}
      </div>
    </TodayProvider>
  );
}
