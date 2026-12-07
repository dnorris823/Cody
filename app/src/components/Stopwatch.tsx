import { useEffect, useState } from "react";
import { formatDuration } from "../../shared/bestTime.ts";

/** Counts up from `since`, once a second, for a chore session in progress. */
export function Stopwatch({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // The timer role is not a live region, so screen readers aren't told every second.
  return (
    <span className="stopwatch" role="timer">
      {formatDuration(now - Date.parse(since))}
    </span>
  );
}
