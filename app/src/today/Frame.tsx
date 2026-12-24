import { type ReactNode, useCallback, useMemo, useState } from "react";
import type { CalendarEvent, Handoff, Tonight } from "../../shared/types.ts";
import { EventDetails } from "../components/calendar/EventDetails.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { ChoreCard } from "./ChoreCard.tsx";
import { OpenEvent } from "./Events.tsx";
import { PersonSheet, RunningStrip } from "./Lines.tsx";
import { Toast } from "./parts.tsx";
import { TimeSheet } from "./TimeSheet.tsx";
import { type Opened, TodayProvider, type TodayValue } from "./TodayContext.tsx";
import "./today.css";
import { useDo } from "./useDo.ts";

/** The other person ticks things off too. */
export const REFRESH_MS = 60_000;

/**
 * What Today, the List and the House share: the evening, the chore's card and the other
 * sheets, the running chore, and the line that says what just happened and undoes it.
 */
export function Frame({
  name,
  children,
}: {
  name: "front" | "list" | "house";
  children: ReactNode;
}) {
  const { data: evening, error } = useLoad(() => api<Tonight>("/tonight"), {
    refreshMs: REFRESH_MS,
  });
  const { data: handoffs } = useLoad(() => api<Handoff[]>("/handoffs"), {
    refreshMs: REFRESH_MS,
  });
  const { me, userById } = useSession();
  const doing = useDo();
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const [opened, open] = useState<Opened | null>(null);
  const close = useCallback(() => open(null), []);
  const value = useMemo<TodayValue | null>(() => {
    if (!evening) return null;
    const asks = (handoffs ?? []).filter((h) => h.state === "asked" && h.toId === me.id);
    return { ...doing, evening, asks, open, nameOf: (id) => userById(id)?.name ?? "Someone" };
  }, [evening, handoffs, doing, me.id, userById]);
  if (!value) {
    return (
      <div className={`page today ${name}`}>
        <ErrorNote error={error} />
      </div>
    );
  }
  return (
    <TodayProvider value={value}>
      <OpenEvent.Provider value={setEvent}>
        <div className={`page today ${name}`}>
          {children}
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
