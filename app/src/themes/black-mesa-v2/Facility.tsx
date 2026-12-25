import {
  type CSSProperties,
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate, useNavigationType } from "react-router";
import { addDays, isYmd, viewRange } from "../../../shared/calendarDates.ts";
import { daysLeftLabel } from "../../../shared/plans.ts";
import { isMinimum } from "../../../shared/tags.ts";
import type { Area, CalendarResponse, Tonight, User } from "../../../shared/types.ts";
import { MenuButton, SideMenu, SkipLink } from "../../components/Menu.tsx";
import { PageLink } from "../../components/PageLink.tsx";
import { planLink } from "../../components/Plans.tsx";
import { openAdd } from "../../lib/addBox.ts";
import { api } from "../../lib/api.ts";
import { todayHere } from "../../lib/points.ts";
import { useSession } from "../../lib/session.tsx";
import { useOpenSessions } from "../../lib/sessions.ts";
import { useLoad } from "../../lib/useLoad.ts";
import { usePages } from "../../lib/usePages.ts";
import { rowsOf } from "../../today/Row.tsx";
import { CASCADE_EVENT } from "../black-mesa-v2.tsx";
import { onChoreDone } from "../justDone.tsx";
import { useLook } from "../LookProvider.tsx";
import { useReducedMotion, useWide } from "../look.ts";
import { useThemeOption } from "../options.ts";
import type { ShellProps } from "../parts.ts";
import { useStagedArea } from "../stage.ts";
import { createDirector, type Director, WIDE } from "./director.ts";
import { LAYOUT } from "./engine.ts";
import { type Place, placeFor, type Rect, ROOMS, type Room, roomOf } from "./rooms.ts";
import { type Building, useBuilding } from "./state.ts";
import { statusLine } from "./words.ts";

// The frame around every page: the facility, the names on its rooms, the links
// and the sheet the page sits on. The picture stays mounted while pages change,
// so going to another page is a camera move.

/** Pages with wide tables or two columns. On a desktop their sheet is wider. */
const ROOMY = /^\/(settings|notes|history|perks|reset|me|areas|plans|check)$/;

const hourOf = () => new Date().getHours();

/** The room of the area a page is about, from its address or from the page itself. */
function roomInView(path: string, building: Building | null, staged: number | null): Room | null {
  if (!building) return null;
  const area = /^\/chores\/areas\/(\d+)$/.exec(path);
  const chore = /^\/chores\/(\d+)$/.exec(path);
  const id = area
    ? Number(area[1])
    : chore
      ? building.chores.find((c) => c.id === Number(chore[1]))?.areaId
      : staged;
  if (id === null || id === undefined) return null;
  return building.rooms.get(id) ?? null;
}

export function Facility({ children }: ShellProps) {
  const { mode } = useLook();
  const calm = useReducedMotion();
  const soft = useThemeOption("black-mesa-v2", "smooth");
  const building = useBuilding();
  const staged = useStagedArea();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const afternoon = hourOf() >= 12;

  const week = useWeek(pathname, params);
  const area = roomInView(pathname, building, staged);
  const bay = week ? week.bay : null;
  const place = useMemo(() => placeFor(pathname, { area, bay: null }), [pathname, area]);

  // -------------------------------------------------------------- the picture
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [director, setDirector] = useState<Director | null>(null);
  const [life, setLife] = useState(0);
  // What a new picture starts with. Changes after that go through the effects below.
  const start = useRef({ mode, afternoon, soft });
  start.current = { mode, afternoon, soft };

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new life means a new picture
  useEffect(() => {
    const els = {
      root: root.current,
      view: view.current,
      glass: glass.current,
      screen: screen.current,
    };
    if (!els.root || !els.view || !els.glass || !els.screen) return;
    let gone = false;
    let mine: Director | null = null;
    const again = () => {
      if (gone) return;
      // A hidden page can't have a picture, so wait until someone is looking.
      if (document.visibilityState === "visible") setLife((n) => n + 1);
      else document.addEventListener("visibilitychange", again, { once: true });
    };
    createDirector(
      { root: els.root, view: els.view, glass: els.glass, screen: els.screen },
      {
        dark: start.current.mode === "dark",
        afternoon: start.current.afternoon,
        soft: start.current.soft,
        calm,
        onLost: again,
      },
    ).then((d) => {
      if (gone) {
        d.destroy();
        return;
      }
      mine = d;
      setDirector(d);
    });
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", again);
      setDirector(null);
      mine?.destroy();
    };
  }, [life, calm]);

  useEffect(() => {
    void director?.setHour(mode === "dark", afternoon);
  }, [director, mode, afternoon]);
  useEffect(() => director?.setSoft(soft), [director, soft]);

  // --------------------------------------------------------------- the camera
  const arrived = useRef<Director | null>(null);
  const placed = useMemo<Place>(
    () => (place.kind === "platform" ? { kind: "platform", bay } : place),
    [place, bay],
  );
  const placeKey = JSON.stringify(place);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key says when the place changed
  useEffect(() => {
    if (!director) return;
    const first = arrived.current !== director;
    arrived.current = director;
    void director.setPlace(placed, first);
  }, [director, placeKey, week?.view]);
  useEffect(() => {
    if (director && bay !== null) director.toBay(bay);
  }, [director, bay]);

  const nav = useNavigationType();
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new page starts at the top
  useLayoutEffect(() => {
    // The back button keeps its place. A new page starts at the top.
    if (nav !== "POP" && !window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!director) return;
    const scroll = () => director.scroll();
    const size = () => director.measure();
    const touch = () => director.stir();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", size);
    window.addEventListener("pointerdown", touch, { passive: true });
    const seen = new IntersectionObserver(([e]) => e && director.show(e.isIntersecting));
    if (view.current) seen.observe(view.current);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", size);
      window.removeEventListener("pointerdown", touch);
      seen.disconnect();
    };
  }, [director]);

  // --------------------------------------------------------------- the lights
  useEffect(() => {
    if (!director || !building) return;
    const { plan } = building;
    director.setWork(
      building.levels,
      plan ? 0.3 + 0.7 * (plan.done / Math.max(1, plan.tasks)) : null,
    );
  }, [director, building]);
  useEffect(() => {
    director?.setBays(
      week ? week.lit : [0, 1, 2, 3, 4, 5, 6].map((i) => (i === new Date().getDay() ? 0.9 : 0.4)),
    );
  }, [director, week?.lit, week]);
  useEffect(() => {
    if (!director || !building) return;
    return onChoreDone((id) => {
      const chore = building.chores.find((c) => c.id === id);
      if (chore) void director.choreDone(roomOf(chore, building.rooms));
    });
  }, [director, building]);
  useEffect(() => {
    if (!director) return;
    const play = () => void director.cascade();
    window.addEventListener(CASCADE_EVENT, play);
    return () => window.removeEventListener(CASCADE_EVENT, play);
  }, [director]);

  // --------------------------------------------------------------- the rocket
  // biome-ignore lint/correctness/useExhaustiveDependencies: the light changes the rocket
  useEffect(() => {
    if (!director || !building?.plan) return;
    // After the page has settled, because it borrows the picture for a moment.
    const timer = setTimeout(() => {
      const url = director.rocket();
      if (url) root.current?.style.setProperty("--bm-rocket", `url(${url})`);
    }, 1200);
    return () => clearTimeout(timer);
  }, [director, building?.plan?.id, mode, afternoon, soft]);

  const whole = pathname === "/";
  const pages = usePages();
  const wide = useWide();
  const sheet = useRef<HTMLElement>(null);
  return (
    <div
      ref={root}
      className="bm"
      data-place={whole ? "summary" : place.kind === "whole" ? "overview" : place.kind}
      data-sheet={ROOMY.test(pathname) || week?.view === "month" ? "roomy" : undefined}
    >
      {wide && <SkipLink to={sheet} />}
      {wide && <SideMenu />}
      <div ref={view} className="bm-view">
        <div ref={glass} className="bm-glass">
          <div ref={screen} className="bm-screen" aria-hidden="true" />
          {building && place.kind === "whole" && <Names building={building} />}
          {week && <Bays week={week} />}
        </div>
        {whole && <Hello director={director} />}
        {!whole && place.kind !== "platform" && place.kind !== "alone" && building && (
          <Link to="/" className="bm-map" aria-label="See the whole place">
            <MiniMap building={building} here={place.kind === "room" ? place.room : null} />
          </Link>
        )}
      </div>
      <main ref={sheet} className="bm-sheet" tabIndex={-1}>
        {week?.view === "week" && week.ready && <WeekStrip week={week} />}
        {children}
      </main>
      {!wide && (
        <nav className="bm-bar" aria-label="Main">
          {pages
            .filter((p) => p.nav === "bar")
            .map((p) => (
              <PageLink key={p.path} page={p}>
                {p.title}
              </PageLink>
            ))}
          <button type="button" onClick={() => openAdd()}>
            Add
          </button>
          <MenuButton />
        </nav>
      )}
    </div>
  );
}

// ------------------------------------------------------------------- summary

/** The greeting on the sky, and how much of the night is left. */
function Hello({ director }: { director: Director | null }) {
  const { me } = useSession();
  const { data } = useLoad(() => api<Tonight>("/tonight"));
  const list = data ? rowsOf(data.chores, data.list) : [];
  const undone = list.filter(({ item }) => !item.done);
  const minimum = list.filter(({ chore }) => isMinimum(chore));
  const left = data ? undone.length : undefined;
  useEffect(() => {
    if (left !== undefined) void director?.setAllDone(left === 0);
  }, [director, left]);
  const hour = hourOf();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className="bm-hello">
      <h1>
        {hello}, {me.name}
      </h1>
      <p role="status">
        {data
          ? statusLine(undone.length, {
              total: minimum.length,
              done: minimum.filter(({ item }) => item.done).length,
            })
          : "\u00a0"}
      </p>
    </div>
  );
}

/** Stands in for an area on the sign over chores that have none. */
const NO_AREA = { id: 0, name: "No area" };

/** The areas' names, each over its room. A tap walks into the room. */
function Names({ building }: { building: Building }) {
  const { userById } = useSession();
  const navigate = useNavigate();
  const { data: sessions } = useOpenSessions();
  const at = useMemo(() => {
    const rooms = new Map<Room, Pick<Area, "id" | "name">[]>();
    for (const area of building.areas) {
      const room = building.rooms.get(area.id);
      if (room) rooms.set(room, [...(rooms.get(room) ?? []), area]);
    }
    // Chores with no area have the stores, when no area does.
    const loose = building.work.get("archive")?.left ?? 0;
    if (!rooms.has("archive") && loose > 0) rooms.set("archive", [NO_AREA]);
    return rooms;
  }, [building]);
  const busy = new Map<Room, User[]>();
  for (const s of sessions ?? []) {
    const room = s.areaId === null ? undefined : building.rooms.get(s.areaId);
    const who = userById(s.userId);
    if (room && who) busy.set(room, [...(busy.get(room) ?? []), who]);
  }
  const { plan } = building;
  return (
    <div className="bm-names">
      {ROOMS.map((room) => {
        const areas = at.get(room);
        const area = areas?.[0];
        if (!areas || !area) return null;
        const left = building.work.get(room)?.left ?? 0;
        const more = areas.length > 1 ? ` and ${areas.length - 1} more` : "";
        const people = busy.get(room) ?? [];
        const on = people.length > 0 ? `, ${people.map((p) => p.name).join(" and ")} on it` : "";
        return (
          <button
            key={room}
            type="button"
            className="bm-room"
            data-room={room}
            aria-label={`${area.name}${more}, ${left > 0 ? `${left} to do` : "all done"}${on}`}
            onClick={() => navigate(area.id ? `/list?area=${area.id}` : "/list")}
          >
            <span className="bm-name">
              {area.name}
              {more}
              {left > 0 && <b>{left}</b>}
            </span>
            {people.length > 0 && (
              <span className="bm-crew">
                {people.map((p) => (
                  <i key={p.id} style={{ background: p.color }}>
                    {p.name.slice(0, 1)}
                  </i>
                ))}
              </span>
            )}
          </button>
        );
      })}
      {plan && (
        <Link to={planLink(plan.id)} className="bm-room" data-room="silo">
          <span className="bm-name">
            {plan.title}, {daysLeftLabel(plan, todayHere()).toLowerCase()}
          </span>
        </Link>
      )}
    </div>
  );
}

/** The building in small, with the room on screen outlined. */
function MiniMap({ building, here }: { building: Building; here: Room | null }) {
  const S = 1.57;
  const used = new Set(building.rooms.values());
  return (
    <svg viewBox="0 0 64 52" aria-hidden="true">
      {ROOMS.filter((r) => used.has(r)).map((room) => {
        const [x0, x1, z0, z1]: Rect = room === "topside" ? [-15, 15, 0, 1.6] : LAYOUT.rooms[room];
        const level = building.levels.get(room) ?? 1;
        const lit = level === 1 ? "lit" : level > 0 ? "half" : "";
        return (
          <rect
            key={room}
            className={`${lit}${here === room ? " here" : ""}`}
            x={32 + x0 * S}
            y={3 - z1 * S}
            width={(x1 - x0) * S}
            height={(z1 - z0) * S}
          />
        );
      })}
    </svg>
  );
}

// ------------------------------------------------------------------ calendar

interface Week {
  view: "today" | "week" | "month";
  /** The day at each of the platform's seven bays, Sunday first. */
  days: string[];
  /** Colours of what is on each day, for the dots. */
  dots: string[][];
  lit: number[];
  /** Whether the calendar answered, so there are days to go to. */
  ready: boolean;
  /** Where the tram stands. Null while the whole month shows. */
  bay: number | null;
  today: string;
  go: (day: string) => void;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const numberOf = (day: string) => Number(day.slice(8));
const EVENT_DOTS = 3;

/**
 * The Calendar page's week, read from its address the way the page reads it. The
 * tram stands at the day at the top of the list, and a tap on a day goes there.
 */
function useWeek(path: string, params: URLSearchParams): Week | null {
  const on = path === "/calendar";
  const asked = params.get("view");
  const view = asked === "today" || asked === "month" ? asked : "week";
  const today = todayHere();
  const date = params.get("date") ?? "";
  const day = isYmd(date) ? date : today;
  const from = viewRange("week", day).from;
  const key = on && view === "week" ? `/calendar?from=${from}&days=7` : "";
  const { data } = useLoad(async () => (key ? await api<CalendarResponse>(key) : null), { key });
  const [top, setTop] = useState<string | null>(null);
  const picked = useRef<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: another week starts over
  useEffect(() => {
    setTop(null);
    picked.current = null;
    if (!key) return;
    const free = () => {
      picked.current = null;
    };
    const scroll = () => {
      if (picked.current) return;
      if (window.scrollY < 40) {
        setTop(null);
        return;
      }
      const cards = [...document.querySelectorAll<HTMLElement>(".bm-sheet .card[data-day]")];
      const line = stickyBottom() + 90;
      const at = cards.filter((c) => c.getBoundingClientRect().top <= line).at(-1);
      setTop(at?.dataset.day ?? null);
    };
    // A finger or a wheel takes the week back from the last tap.
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("wheel", free, { passive: true });
    window.addEventListener("touchmove", free, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("wheel", free);
      window.removeEventListener("touchmove", free);
    };
  }, [key]);

  return useMemo(() => {
    if (!on) return null;
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(from, i));
    const loaded = data?.status === "ok" && data.days[0]?.date === from ? data : null;
    const dots = days.map((d) => {
      const events = loaded?.days.find((x) => x.date === d)?.events ?? [];
      return events.map((e) => e.color).slice(0, EVENT_DOTS);
    });
    const shown =
      view === "month"
        ? null
        : view === "today"
          ? day
          : (top ?? (days.includes(today) ? today : from));
    const bay = shown === null ? null : days.indexOf(shown);
    const lit = days.map((_, i) => (i === bay ? 1.15 : (dots[i]?.length ?? 0) > 0 ? 0.72 : 0.2));
    return {
      view,
      days,
      dots,
      lit,
      ready: loaded !== null,
      bay,
      today,
      go: (d) => {
        const card = document.querySelector(`.bm-sheet .card[data-day="${d}"]`);
        if (!card) return;
        picked.current = d;
        setTop(d);
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const y = card.getBoundingClientRect().top + window.scrollY - stickyBottom() - 8;
        window.scrollTo({ top: y, behavior: calm ? "auto" : "smooth" });
      },
    };
  }, [on, view, from, day, top, data, today]);
}

/** How far down the screen the parts that stay put reach. */
function stickyBottom(): number {
  const strip = document.querySelector(".bm-week")?.getBoundingClientRect().height ?? 0;
  if (window.matchMedia(WIDE).matches) return strip;
  const picture = document.querySelector(".bm-view")?.getBoundingClientRect().height ?? 0;
  return picture + strip;
}

/** The seven days under the picture. */
function WeekStrip({ week }: { week: Week }) {
  return (
    <nav className="bm-week" aria-label="Days of the week">
      {week.days.map((d, i) => (
        <button
          key={d}
          type="button"
          aria-current={i === week.bay ? "date" : undefined}
          className={d === week.today ? "today" : undefined}
          aria-label={`${LONG[i]} ${numberOf(d)}${d === week.today ? ", today" : ""}`}
          onClick={() => week.go(d)}
        >
          <small>{DAY[i]}</small>
          <strong>{numberOf(d)}</strong>
          <span>
            {(week.dots[i] ?? []).map((c, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: dots have no name of their own
              <i key={k} style={{ "--cal": c } as CSSProperties} />
            ))}
          </span>
        </button>
      ))}
    </nav>
  );
}

/** The signs over the seven bays, on a desktop. The strip says the same to a screen reader. */
function Bays({ week }: { week: Week }) {
  if (week.view === "month") return null;
  return (
    <div className="bm-bays" aria-hidden="true">
      {week.days.map((d, i) => (
        <span key={d} data-bay={i} className={i === week.bay ? "at" : undefined}>
          {DAY[i]} {numberOf(d)}
        </span>
      ))}
    </div>
  );
}
