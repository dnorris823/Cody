// One small stroke icon set, drawn inline so the app loads nothing external.

const PATHS = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  chores: "M5 12.5 9.5 17 19 7.5",
  calendar: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  family:
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11a2.5 2.5 0 1 0 0-5M17 14c2.4.4 4 2.6 4 5",
  history: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  notes: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  perks:
    "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C11 4 7 3 7 5.5S10 7 12 7zM12 7c1-3 5-4 5-1.5S14 7 12 7z",
  plus: "M12 5v14M5 12h14",
  chat: "M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5",
  close: "M6 6l12 12M18 6 6 18",
  send: "M5 12h13M13 6l6 6-6 6",
  back: "M15 5l-7 7 7 7",
  forward: "M9 5l7 7-7 7",
  dice: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8.5 7.6a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8zM12 11.1a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8zM15.5 14.6a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8z",
  // Cody's mark. A button that shows it runs Cody, and each run costs money.
  spark: "M12 3c.9 5.1 2.9 7.6 8 9-5.1 1.4-7.1 3.9-8 9-.9-5.1-2.9-7.6-8-9 5.1-1.4 7.1-3.9 8-9z",
  offline:
    "M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.4-1.7M2 9a15 15 0 0 1 4.5-2.8M22 9a15 15 0 0 0-11-4",
} as const;

export type IconName = keyof typeof PATHS;

/** Icons drawn as a solid shape. The spark reads better filled at small sizes. */
const FILLED: ReadonlySet<IconName> = new Set(["spark"]);

export function Icon({
  name,
  size = 22,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={FILLED.has(name) ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
