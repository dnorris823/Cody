import { isWindy, type SkyNow } from "../../shared/weather.ts";

const CLOUD = "M7 18.5h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 11.6 3.5 3.5 0 0 0 7 18.5z";
/** Higher, so there is room under it for what falls. */
const HIGH = "M7 14.5h10a3.7 3.7 0 0 0 .5-7.37A5.6 5.6 0 0 0 6.7 8.1 3.2 3.2 0 0 0 7 14.5z";
const PATHS = {
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4",
  moon: "M19.5 14.2A8 8 0 1 1 9.8 4.5a6.4 6.4 0 0 0 9.7 9.7z",
  sunny:
    "M8.5 18.5h9a3.2 3.2 0 0 0 .4-6.38A4.8 4.8 0 0 0 8.7 13a2.8 2.8 0 0 0-.2 5.5zM5.7 11.3A3.7 3.7 0 1 1 11.6 7M8.6 2.4v1.4M2.4 8.2h1.4M4.3 4l1 1M13 4l-1 1",
  moonlit:
    "M8.5 18.5h9a3.2 3.2 0 0 0 .4-6.38A4.8 4.8 0 0 0 8.7 13a2.8 2.8 0 0 0-.2 5.5zM5.4 12.3A5 5 0 0 1 7.6 3.6a4 4 0 0 0 4.5 4.1",
  cloud: CLOUD,
  wind: "M3 9h10.5a2.6 2.6 0 1 0-2.5-3.4M3 13h15a2.6 2.6 0 1 1-2.5 3.4M3 17h8",
  fog: `M7 12.5h10a3.5 3.5 0 0 0 .4-6.97A5.3 5.3 0 0 0 7.1 6.6 3 3 0 0 0 7 12.5zM4 16h16M7 19.5h11`,
  drizzle: `${HIGH}M9 17.8v1.6M14.5 17.8v1.6`,
  rain: `${HIGH}M8.6 17.5l-1.2 3.2M12.6 17.5l-1.2 3.2M16.6 17.5l-1.2 3.2`,
  snow: `${HIGH}M8 18h.01M12 18h.01M16 18h.01M10 21h.01M14 21h.01`,
  thunder: `${HIGH}M12.6 16l-2.2 3h3.2l-2.2 3`,
};

function pathOf(sky: Pick<SkyNow, "kind" | "wind" | "gusts">, light: boolean): string {
  switch (sky.kind) {
    case "clear":
      return isWindy(sky) ? PATHS.wind : light ? PATHS.sun : PATHS.moon;
    case "partly":
      return isWindy(sky) ? PATHS.wind : light ? PATHS.sunny : PATHS.moonlit;
    case "cloudy":
      return isWindy(sky) ? PATHS.wind : PATHS.cloud;
    default:
      return PATHS[sky.kind];
  }
}

interface MarkProps {
  sky: Pick<SkyNow, "kind" | "wind" | "gusts">;
  /** Whether it is day. After dark a clear sky has a moon. */
  light?: boolean;
}

/** The weather as a small mark. The words beside it say it too, so a screen reader skips it. */
export function WeatherMark({ sky, light = true, size = 22 }: MarkProps & { size?: number }) {
  return (
    <svg
      className="weather-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={pathOf(sky, light)} />
    </svg>
  );
}

/** The same mark inside another drawing, with its corner at x and y. */
export const MarkAt = ({ sky, light = true, x, y }: MarkProps & { x: number; y: number }) => (
  <path className="weather-mark" d={pathOf(sky, light)} transform={`translate(${x} ${y})`} />
);
