// The window over the desk, with the globe in it. It stays mounted while pages
// change, so the globe turns from one page to the next.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { WeekDone } from "../../../shared/types.ts";
import { todayHere } from "../../lib/points.ts";
import { useSession } from "../../lib/session.tsx";
import { useLook } from "../LookProvider.tsx";
import { useStagedChore } from "../stage.ts";
import { setDesk, useDesk } from "./desk.ts";
import { createGlobe, type Globe, type Plane, type Route } from "./globe.ts";
import { sound } from "./sound.ts";
import { useHouse } from "./useHouse.ts";
import { placeOf, SCENE_HEIGHT, viewOf } from "./views.ts";
import type { Country, Vec } from "./world.ts";
import { landColour, travel } from "./world.ts";

/** More of these at once and the planes would still be flying a minute later. */
const FLIGHTS_MAX = 4;

/** Each person's legs this week, from one finished chore to the next. */
function legs(
  week: readonly WeekDone[],
  at: (choreId: number) => Vec | undefined,
  colourOf: (userId: number) => string,
  laps: ReadonlySet<number>,
): { routes: Route[]; last: Map<number, number> } {
  const last = new Map<number, number>();
  const routes: Route[] = [];
  const trips = new Map<string, number>();
  const today = todayHere();
  for (const done of week) {
    const to = at(done.choreId);
    if (!to) continue;
    const from = last.get(done.userId);
    const a = from === undefined ? undefined : at(from);
    last.set(done.userId, done.choreId);
    if (!a || (from === done.choreId && !laps.has(done.id))) continue;
    // A second trip between two chores bends further out, so both show.
    const pair = [from, done.choreId].sort((x, y) => Number(x) - Number(y)).join("-");
    const again = trips.get(pair) ?? 0;
    trips.set(pair, again + 1);
    routes.push({
      a,
      b: to,
      by: done.userId,
      colour: colourOf(done.userId),
      today: todayHere(new Date(done.at)) === today,
      bow: 0.05 + 0.07 * Math.min(again, 4),
      around: laps.has(done.id),
    });
  }
  return { routes, last };
}

export function Window({ desktop }: { desktop: boolean }) {
  const { me, userById } = useSession();
  const { mode } = useLook();
  const { house, world, sessions } = useHouse();
  const desk = useDesk();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const place = placeOf(pathname);
  const { scene } = place;
  const staged = useStagedChore();

  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const holding = useRef<HTMLDivElement>(null);
  const [globe, setGlobe] = useState<Globe | null>(null);
  const [fonts, setFonts] = useState(false);
  /** Finished chores whose plane is still in the air. Their route is drawn when it lands. */
  const [flying, setFlying] = useState<ReadonlySet<number>>(new Set());
  /** The flight that ended the minimum goes the long way round. */
  const [laps, setLaps] = useState<ReadonlySet<number>>(new Set());
  const [reading, setReading] = useState<Country | null>(null);

  const tapped = useRef<(hit: { chore: number } | { country: Country }) => void>(() => {});
  tapped.current = (hit) => {
    if ("chore" in hit) {
      const row = document.querySelector(`.ja2-page [data-chore="${hit.chore}"]`);
      if (!row) return navigate(`/chores/${hit.chore}`);
      setDesk({ open: hit.chore });
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    const { country } = hit;
    if (scene === "list") {
      const row = country.chores
        .map((id) => document.querySelector(`.ja2-page [data-chore="${id}"]`))
        .find(Boolean);
      row?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    globe?.turnTo(country.centre, 700);
  };

  // ---------------------------------------------------------- making the globe

  useEffect(() => {
    // The map and the codes are drawn in these, so it waits for them. They are in
    // the app, so this is quick. A font that fails must not stop the globe.
    const faces = [
      "20px 'Special Gothic Expanded One'",
      "20px 'Special Gothic Condensed One'",
      "500 20px 'Special Gothic Variable'",
    ];
    let current = true;
    Promise.allSettled(faces.map((f) => document.fonts.load(f))).then(
      () => current && setFonts(true),
    );
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!fonts || !canvas.current || !overlay.current || !holding.current) return;
    const made = createGlobe({
      canvas: canvas.current,
      overlay: overlay.current,
      holding: holding.current,
      onTap: (hit) => tapped.current(hit),
    });
    setGlobe(made);
    return () => {
      made.stop();
      setGlobe(null);
    };
  }, [fonts]);

  // ---------------------------------------------------------- what is on it

  useEffect(() => {
    if (globe && world) globe.setWorld(world);
  }, [globe, world]);

  const first = useRef(true);
  useEffect(() => {
    globe?.lamp(mode, first.current ? 0 : 620);
    first.current = false;
  }, [globe, mode]);

  const at = (choreId: number) => world?.airports.get(choreId)?.at;
  const colour = (userId: number) => userById(userId)?.color ?? "#8ba6c1";
  const nextUp = house?.evening.list.find((t) => !t.done)?.choreId ?? null;
  // On a plan's page it rests on the next task.
  const stops = (house?.chores ?? [])
    .filter((c) => place.plan !== null && c.plan?.id === place.plan)
    .sort((a, b) => (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9"));
  const nextStop = (stops.find((c) => c.due) ?? stops[0])?.id ?? null;
  const focus =
    scene === "home"
      ? (desk.open ?? nextUp)
      : scene === "list"
        ? desk.open
        : scene === "detail"
          ? (place.chore ?? nextStop)
          : scene === "one"
            ? staged
            : null;

  const { routes, planes } = useMemo(() => {
    const landed = (house?.week ?? []).filter((d) => !flying.has(d.id));
    const { routes, last } = legs(landed, at, colour, laps);
    const parked = new Map<number, number>();
    const planes = [...new Set([...last.keys(), ...sessions.map((s) => s.userId)])].flatMap(
      (by): Plane[] => {
        const on = sessions.find((s) => s.userId === by);
        const spot = on?.choreId ?? last.get(by);
        const here = spot === undefined ? undefined : at(spot);
        if (spot === undefined || !here) return [];
        // Someone who has started a chore is already on the way to it.
        const from = last.get(by);
        const a = from === undefined ? undefined : at(from);
        if (on && a && from !== spot) {
          routes.push({
            a,
            b: here,
            by,
            colour: colour(by),
            today: true,
            bow: 0.05,
            around: false,
          });
        }
        const slot = parked.get(spot) ?? 0;
        parked.set(spot, slot + 1);
        return [{ by, colour: colour(by), at: here, air: Boolean(on), slot }];
      },
    );
    return { routes, planes };
    // biome-ignore lint/correctness/useExhaustiveDependencies: `at` and `colour` change only with the world and the people
  }, [house, sessions, flying, laps, colour, at]);

  // One person's week: someone tapped on Family, or mine on the Me page.
  const only = scene === "crew" ? desk.who : pathname === "/me" ? me.id : null;

  useEffect(() => {
    if (!globe || !house) return;
    const today = todayHere();
    const doneBy = new Map(
      house.week
        .filter((d) => todayHere(new Date(d.at)) === today && !flying.has(d.id))
        .map((d) => [d.choreId, d.userId]),
    );
    globe.setState({
      airports: new Map(
        house.chores.map((c) => {
          const by = doneBy.get(c.id) ?? null;
          return [
            c.id,
            {
              due: c.due,
              done: !c.due && by !== null,
              by,
              colour: by === null ? null : (userById(by)?.color ?? null),
            },
          ];
        }),
      ),
      routes,
      planes,
      focus,
      only,
    });
  }, [globe, house, routes, planes, focus, only, flying, userById]);

  // ---------------------------------------------------------- flights

  const seen = useRef<{ ids: Set<number>; minimumLeft: number } | null>(null);
  const sky = useRef(Promise.resolve());
  const queued = useRef(0);
  useEffect(() => {
    if (!house || !world) return;
    const { minimum } = house.summary;
    const minimumLeft = minimum.total - minimum.done;
    const before = seen.current;
    seen.current = { ids: new Set(house.week.map((d) => d.id)), minimumLeft };
    // The first load is the week so far. Nobody is taking off.
    if (!globe || !before || document.hidden) return;
    const fresh = house.week.filter((d) => !before.ids.has(d.id)).slice(-FLIGHTS_MAX);
    if (fresh.length === 0) return;
    const finished = before.minimumLeft > 0 && minimumLeft === 0;
    const lap = finished ? fresh.filter((d) => d.userId === me.id).at(-1)?.id : undefined;
    if (finished) setTimeout(() => sound.ding(), 380);
    setFlying((now) => new Set([...now, ...fresh.map((d) => d.id)]));
    for (const done of fresh) {
      const to = world.airports.get(done.choreId)?.at;
      const earlier = house.week.filter((d) => d.userId === done.userId && d.id < done.id).at(-1);
      const from = earlier && world.airports.get(earlier.choreId)?.at;
      queued.current++;
      // One at a time, and quicker when several are waiting.
      sky.current = sky.current.then(async () => {
        if (to) {
          const around = done.id === lap;
          const hurry = queued.current > 1 ? 2.2 : 1;
          sound.pass(around ? 3 : 1.3 / hurry);
          await globe.fly({
            // The first chore of the week takes off from just offshore.
            from: from ?? travel(to, 2, 0.5),
            to,
            by: done.userId,
            colour: userById(done.userId)?.color ?? "#8ba6c1",
            around,
            hurry,
            follow: done.userId === me.id,
          });
          if (around) setLaps((now) => new Set(now).add(done.id));
        }
        queued.current--;
        setFlying((now) => {
          const next = new Set(now);
          next.delete(done.id);
          return next;
        });
      });
    }
  }, [globe, house, world, me.id, userById]);

  // ---------------------------------------------------------- where it looks

  const { sill } = desk;
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || !globe) return;
    const look = (ms: number) => {
      const { offsetWidth: w, offsetHeight: h } = el;
      if (w === 0 || h === 0) return;
      globe.resize(w, h, desktop ? h : Math.max(SCENE_HEIGHT, h), desktop);
      globe.see(viewOf(scene, w, h, desktop, sill), ms);
    };
    let sized = false;
    const watch = new ResizeObserver(() => {
      // The first call comes at once and says nothing new.
      if (sized) look(0);
      sized = true;
    });
    look(sill === null ? 560 : 420);
    watch.observe(el);
    return () => watch.disconnect();
  }, [globe, scene, desktop, sill]);

  // What it turns to: the chore Cody names, or whatever the page is about.
  const named = useMemo(() => {
    if (sill === null || !desk.said || !house) return null;
    const said = desk.said.toLowerCase();
    // The longest title wins, so "Run the washer" beats a chore called "Run".
    return (
      house.chores
        .filter((c) => c.title.length > 3 && said.includes(c.title.toLowerCase()))
        .sort((a, b) => b.title.length - a.title.length)[0]?.id ?? null
    );
  }, [sill, desk.said, house]);

  const target = useMemo((): Vec | null => {
    if (!world || !house) return null;
    const chore = named ?? focus;
    if (chore !== null) return world.airports.get(chore)?.at ?? null;
    if (place.area) return world.countries.find((c) => c.id === place.area)?.centre ?? null;
    if (scene === "crew" || only !== null) {
      const by = only ?? me.id;
      const last = house.week.filter((d) => d.userId === by).at(-1);
      return (last && world.airports.get(last.choreId)?.at) ?? null;
    }
    if (scene === "list" && reading) return reading.centre;
    return null;
  }, [world, house, named, focus, place.area, scene, only, me.id, reading]);

  const arrived = useRef(false);
  useEffect(() => {
    if (!globe || !world) return;
    const spot = target ?? (arrived.current ? null : world.countries[0]?.centre);
    if (!spot) return;
    if (!arrived.current) globe.arrive(spot);
    // A flight turns the globe itself, and it looks around once that lands.
    else if (flying.size === 0) globe.turnTo(spot, 800);
    arrived.current = true;
  }, [globe, world, target, flying.size]);

  // On Chores, it turns to the country of the row under the window.
  useEffect(() => {
    if (scene !== "list" || !world) {
      setReading(null);
      return;
    }
    const follow = () => {
      const top = desktop ? 130 : (frame.current?.getBoundingClientRect().bottom ?? 0);
      const rows = [...document.querySelectorAll<HTMLElement>(".ja2-page .ja2-row[data-chore]")];
      const row = rows.find((r) => r.getBoundingClientRect().bottom > top + 20) ?? rows[0];
      const airport = row && world.airports.get(Number(row.dataset.chore));
      if (airport) setReading(airport.country);
    };
    follow();
    window.addEventListener("scroll", follow, { passive: true, capture: true });
    // The list may arrive, or change with a filter, after the page does.
    const page = document.querySelector(".ja2-page");
    const watch = new MutationObserver(follow);
    if (page) watch.observe(page, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("scroll", follow, { capture: true });
      watch.disconnect();
    };
  }, [scene, world, desktop]);

  // ---------------------------------------------------------- the strip over Cody

  // The window rises, or comes down, until its lower edge meets the machine.
  const slot = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState<{ top: number; height: number; by: number } | null>(null);
  useLayoutEffect(() => {
    const el = slot.current;
    if (sill === null || !el) return setLift(null);
    const box = el.getBoundingClientRect();
    const height = Math.max(box.height, sill);
    const top = box.bottom - height;
    setLift({ top, height, by: sill - box.bottom });
  }, [sill]);

  const label = useLabel(scene, reading, desk.who);
  return (
    <div className="ja2-slot" ref={slot}>
      <div
        ref={frame}
        className={`ja2-window${lift ? " strip" : ""}`}
        style={
          lift
            ? { top: lift.top, height: lift.height, transform: `translateY(${lift.by}px)` }
            : undefined
        }
      >
        <canvas ref={canvas} />
        <div className="ja2-holding" ref={holding} aria-hidden="true" />
        {/* Everything it shows is in the page too, in words. */}
        <canvas ref={overlay} className="ja2-overlay" />
      </div>
      {label && !lift && (
        <p className="ja2-label" style={{ background: label.back, color: label.ink }}>
          <strong>{label.name}</strong> {label.rest}
        </p>
      )}
    </div>
  );
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The luggage label on the window: the country you are reading, or whose week it is. */
function useLabel(scene: string, reading: Country | null, who: number | null) {
  const { userById } = useSession();
  const { house } = useHouse();
  if (!house) return null;
  if (scene === "crew") {
    const n = house.week.filter((d) => who === null || d.userId === who).length;
    return {
      name: who === null ? "This week" : (userById(who)?.name ?? "This week"),
      rest: `${count(n, "chore")} done`,
      back: "var(--ja2-midnight)",
      ink: "var(--ja2-white)",
    };
  }
  if (scene !== "list" || !reading) return null;
  const owner = house.areas.find((a) => a.id === reading.id)?.ownerId ?? null;
  const name = userById(owner)?.name;
  return {
    name: reading.name,
    rest: `${count(reading.chores.length, "chore")}, ${name ? `${name}'s` : "anyone's"}`,
    back: landColour(reading),
    ink: "var(--ja2-on-land)",
  };
}
