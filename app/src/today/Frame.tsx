import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";
import type { CalendarEvent, Handoff, Tonight } from "../../shared/types.ts";
import { OpenChore } from "../components/ChoreName.tsx";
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
 * sheets, the running chore, and the line that says what just happened and undoes it. A
 * theme that draws its own first page puts it in here too, and then it follows the same
 * rules. `waiting` shows until the evening is there.
 */
export function Evening({ children, waiting }: { children: ReactNode; waiting?: ReactNode }) {
  const {
    data: evening,
    error,
    reload,
  } = useLoad(() => api<Tonight>("/tonight"), { refreshMs: REFRESH_MS });
  const { data: handoffs } = useLoad(() => api<Handoff[]>("/handoffs"), {
    refreshMs: REFRESH_MS,
  });
  const { me, userById } = useSession();
  const doing = useDo();
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const close = useCallback(() => setOpened(null), []);
  // What opens says what can be done, so it asks again. The page may be a minute old.
  const open = useCallback(
    (what: Opened | null) => {
      setOpened(what);
      reload();
    },
    [reload],
  );
  const openChore = useCallback((id: number) => open({ kind: "chore", id }), [open]);
  const value = useMemo<TodayValue | null>(() => {
    if (!evening) return null;
    const asks = (handoffs ?? []).filter((h) => h.state === "asked" && h.toId === me.id);
    return { ...doing, evening, asks, open, nameOf: (id) => userById(id)?.name ?? "Someone" };
  }, [evening, handoffs, doing, me.id, open, userById]);
  // A notification about a chore ends in #chore-12. Its card opens, and the address goes back
  // to plain, so the same notification works again.
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const id = Number(/^#chore-(\d+)$/.exec(hash)?.[1]);
    if (!id) return;
    openChore(id);
    navigate(pathname + search, { replace: true });
  }, [hash, pathname, search, openChore, navigate]);
  if (!value) return waiting ?? <ErrorNote error={error} />;
  return (
    <TodayProvider value={value}>
      <OpenChore.Provider value={openChore}>
        <OpenEvent.Provider value={setEvent}>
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
        </OpenEvent.Provider>
      </OpenChore.Provider>
    </TodayProvider>
  );
}

/** From this width the List and the House lay out in columns. */
const ROOMY = 880;
const Roomy = createContext(false);

/**
 * Whether the page itself is wide. The screen can be while the page isn't, because a theme
 * may keep a picture beside it. The page has the class `roomy` then.
 */
export const useRoomy = (): boolean => useContext(Roomy);

/** The page around Today, the List and the House. */
export function Frame({
  name,
  children,
}: {
  name: "front" | "list" | "house";
  children: ReactNode;
}) {
  const page = useRef<HTMLDivElement>(null);
  const [roomy, setRoomy] = useState(false);
  useLayoutEffect(() => {
    const el = page.current;
    if (!el) return;
    const measure = () => setRoomy(el.clientWidth >= ROOMY);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={page} className={`page today ${name}${roomy ? " roomy" : ""}`}>
      <Roomy.Provider value={roomy}>
        <Evening>{children}</Evening>
      </Roomy.Provider>
    </div>
  );
}
