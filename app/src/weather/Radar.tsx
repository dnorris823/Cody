// The last two hours of rain radar. Cody's server fetches the pictures, so this device never
// contacts the radar service. Nothing loads until somebody comes to the card, and then only the
// newest picture. The rest come with the play button or the slider.

import { useCallback, useEffect, useRef, useState } from "react";
import { clockOf } from "../../shared/forecast.ts";
import { RADAR_OLD_MS, RADAR_SIZE, type Radar, radarInTime } from "../../shared/radar.ts";
import { Card } from "../components/ui.tsx";
import { askRadar, radarUrl } from "../lib/weather.ts";
import { useReducedMotion } from "../themes/look.ts";
import { RADAR_KEY } from "../themes/radarKey.ts";

const REFRESH_MS = 5 * 60_000;
/** How long each picture stays, and the last one. */
const STEP_MS = 420;
const REST_MS = 1600;
/** How much of the picture "Closer" shows. */
const CLOSE = 0.42;

/** True once the element has been in view. */
function useSeen(): [boolean, (el: Element | null) => void] {
  const [seen, setSeen] = useState(false);
  const watch = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((el: Element | null) => {
    watch.current?.disconnect();
    if (!el) return;
    watch.current = new IntersectionObserver((all) => {
      if (!all.some((e) => e.isIntersecting)) return;
      setSeen(true);
      watch.current?.disconnect();
    });
    watch.current.observe(el);
  }, []);
  return [seen, ref];
}

/** The radar while somebody looks at it. An old answer goes away by itself. */
function useRadar(seen: boolean) {
  const [radar, setRadar] = useState<Radar | null>(null);
  const [asks, setAsks] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asks` means ask again.
  useEffect(() => {
    if (!seen) return;
    let on = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      askRadar()
        .then((next) => on && setRadar(radarInTime(next, Date.now())))
        .catch(
          () => on && setRadar((r) => (r ? radarInTime(r, Date.now()) : { state: "missing" })),
        );
    };
    ask();
    const timer = setInterval(ask, REFRESH_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      on = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [seen, asks]);
  return { radar, again: useCallback(() => setAsks((n) => n + 1), []) };
}

export function RadarCard({ zone }: { zone: string | undefined }) {
  const [seen, ref] = useSeen();
  const { radar, again } = useRadar(seen);
  return (
    <Card title="Radar">
      <div ref={ref} className="radar">
        {radar === null ? (
          <div className="radar-map" aria-busy="true" />
        ) : radar.state === "here" ? (
          <Pictures radar={radar} zone={zone} onLost={again} />
        ) : radar.state === "elsewhere" ? (
          <p className="weather-gone">
            There is no radar for this place. The National Weather Service only covers the United
            States.
          </p>
        ) : (
          <p className="weather-gone">
            Cody couldn't get the radar. It tries again in a few minutes.
          </p>
        )}
      </div>
    </Card>
  );
}

function Pictures({
  radar,
  zone,
  onLost,
}: {
  radar: Extract<Radar, { state: "here" }>;
  zone: string | undefined;
  onLost: () => void;
}) {
  const { pictures, map, dot } = radar;
  const still = useReducedMotion();
  const last = pictures.length - 1;
  /** Null follows the newest picture. */
  const [at, setAt] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [close, setClose] = useState(true);
  const [done, setDone] = useState<Record<string, "ok" | "lost">>({});
  const found = pictures.findIndex((p) => p.id === at);
  const index = found < 0 ? last : found;
  const shown = pictures[index];
  const newest = pictures[last];
  const ready = pictures.every((p) => done[p.id]);
  const running = playing && ready && !still;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(
      () => setAt(pictures[index === last ? 0 : index + 1]?.id ?? null),
      index === last ? REST_MS : STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [running, index, last, pictures]);

  // Cody forgets the pictures when it restarts. Then their names have to be asked for again.
  const lost = shown && done[shown.id] === "lost";
  const askedAgain = useRef(false);
  useEffect(() => {
    if (!lost || askedAgain.current) return;
    askedAgain.current = true;
    onLost();
  }, [lost, onLost]);

  if (!shown || !newest) return null;
  const size = close ? RADAR_SIZE * CLOSE : RADAR_SIZE;
  const [x, y] = [(dot.x / 100) * RADAR_SIZE, (dot.y / 100) * RADAR_SIZE];
  const corner = (n: number) => Math.min(RADAR_SIZE - size, Math.max(0, n - size / 2));
  const view = close ? [corner(x), corner(y), size, size] : [0, 0, size, size];
  const unit = size / 100;
  const old = Date.now() - Date.parse(newest.at) >= RADAR_OLD_MS;
  const time = clockOf(shown.at, zone);
  const mark = (id: string, how: "ok" | "lost") => setDone((d) => ({ ...d, [id]: how }));
  const waiting = playing && !ready;
  return (
    <>
      <svg
        className="radar-map"
        viewBox={view.join(" ")}
        role="img"
        aria-label={`Radar picture from ${time}, with a dot at the place`}
      >
        <rect className="water" width={RADAR_SIZE} height={RADAR_SIZE} />
        <path className="land" d={map.land} />
        <path className="lakes" d={map.lakes} />
        {pictures.map((p, n) =>
          all || n === index ? (
            <image
              key={p.id}
              href={radarUrl(p.id)}
              width={RADAR_SIZE}
              height={RADAR_SIZE}
              visibility={n === index ? "visible" : "hidden"}
              onLoad={() => mark(p.id, "ok")}
              onError={() => mark(p.id, "lost")}
            />
          ) : null,
        )}
        <path className="coast" d={map.land} />
        <path className="coast" d={map.lakes} />
        <path className="borders" d={map.borders} />
        <circle className="dot" cx={x} cy={y} r={unit * 1.7} strokeWidth={unit * 0.8} />
      </svg>
      <ul className="radar-key" aria-label="What the colors mean">
        {RADAR_KEY.map(({ name, colors }) => (
          <li key={name}>
            <i aria-hidden="true">
              {colors.map((color) => (
                <b key={color} style={{ background: color }} />
              ))}
            </i>
            {name}
          </li>
        ))}
      </ul>
      <div className="radar-controls">
        {!still && (
          <button
            type="button"
            onClick={() => {
              setAll(true);
              setPlaying(!playing);
            }}
          >
            {waiting ? "Loading…" : playing ? "Pause" : "Play"}
          </button>
        )}
        <input
          type="range"
          aria-label="Time of the radar picture"
          aria-valuetext={time}
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(e) => {
            setAll(true);
            setPlaying(false);
            setAt(pictures[Number(e.target.value)]?.id ?? null);
          }}
        />
        <strong className="radar-time">{time}</strong>
        <button type="button" onClick={() => setClose(!close)}>
          {close ? "Wider" : "Closer"}
        </button>
      </div>
      <p className="muted small">
        {lost && `The picture from ${time} didn't come. `}
        {old && `The newest picture is from ${clockOf(newest.at, zone)}. Cody has no newer one. `}
        Rain and snow look the same here.
      </p>
    </>
  );
}
