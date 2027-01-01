// One small stroke icon set, drawn inline so the app loads nothing external.

const PATHS = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  menu: "M4 7h16M4 12h16M4 17h16",
  // A shopping basket.
  groceries:
    "M4 10h16l-1.6 9.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8zM8 10l3-6M16 10l-3-6M10 13.5v3M14 13.5v3",
  // A fork and a knife.
  meals: "M6 3v5.5a2.5 2.5 0 0 0 5 0V3M8.5 3v18M17.5 21v-7H15V8c0-3 1-5 2.5-5z",
  plan: "M6 21V4M6 5h12l-3 4 3 4H6",
  one: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM8.5 12.2l2.4 2.4 4.6-4.8",
  chores: "M5 12.5 9.5 17 19 7.5",
  today: "M4 6h10M4 11h7M3 16.5q3-2.5 6 0t6 0 6 0",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  checklist: "M4 7l1.5 1.5L8.5 5.5M4 16l1.5 1.5 3-3M12 7h8M12 16h8",
  calendar: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  family:
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11a2.5 2.5 0 1 0 0-5M17 14c2.4.4 4 2.6 4 5",
  history: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  // A painter's palette.
  themes:
    "M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.9 0-1.3-1-1.6-1-2.7 0-1 .8-1.7 1.9-1.7h1.8c2.2 0 3.8-1.5 3.8-3.7 0-4-3.8-7-8.5-7zM7.5 12.2h.01M9.2 8.3h.01M13.4 7.3h.01M17 9.8h.01",
  weather:
    "M8.5 18.5h9a3.2 3.2 0 0 0 .4-6.38A4.8 4.8 0 0 0 8.7 13a2.8 2.8 0 0 0-.2 5.5zM5.7 11.3A3.7 3.7 0 1 1 11.6 7M8.6 2.4v1.4M2.4 8.2h1.4M4.3 4l1 1M13 4l-1 1",
  notes: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  perks:
    "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C11 4 7 3 7 5.5S10 7 12 7zM12 7c1-3 5-4 5-1.5S14 7 12 7z",
  plus: "M12 5v14M5 12h14",
  chat: "M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5",
  close: "M6 6l12 12M18 6 6 18",
  // A pushpin.
  pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v7",
  attach: "M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3l7.5-7.5",
  send: "M5 12h13M13 6l6 6-6 6",
  up: "M12 19V5M6 11l6-6 6 6",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6",
  camera:
    "M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  stop: "M7 7h10v10H7z",
  play: "M9 6.5v11l8-5.5z",
  minus: "M6 12h12",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20",
  filter: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  down: "M7 10l5 5 5-5",
  pause: "M8.5 6v12M15.5 6v12",
  talk: "M3 4h11v8H8l-3 3v-3H3zM17 9h4v8h-2v3l-3-3h-6v-2",
  compose:
    "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M17.5 3.5l3 3L12 15l-4 1 1-4z",
  back: "M15 5l-7 7 7 7",
  forward: "M9 5l7 7-7 7",
  dice: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8.5 7.6a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8zM12 11.1a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8zM15.5 14.6a0.9 0.9 0 1 0 0 1.8a0.9 0.9 0 1 0 0 -1.8z",
  // The sun coming up.
  brief: "M3 18.5h18M7 15a5 5 0 0 1 10 0M12 4v3.5M4.6 8.6 6.8 10.8M19.4 8.6l-2.2 2.2",
  // A coin.
  costs:
    "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM14.6 9.6c-.4-1-1.4-1.5-2.6-1.5-1.4 0-2.6.7-2.6 1.9 0 2.7 5.3 1.2 5.3 4 0 1.2-1.2 1.9-2.7 1.9-1.3 0-2.3-.5-2.7-1.6M12 6.5v1.6M12 15.9v1.6",
  // Cody's mark. A button that shows it runs Cody and costs money.
  spark:
    "M12 3c.7 4.6 3.4 7.3 8 8-4.6.7-7.3 3.4-8 8-.7-4.6-3.4-7.3-8-8 4.6-.7 7.3-3.4 8-8zM19 2.5v3M17.5 4h3",
  pencil: "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5",
  offline:
    "M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.4-1.7M2 9a15 15 0 0 1 4.5-2.8M22 9a15 15 0 0 0-11-4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "spark" ? "currentColor" : "none"}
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
