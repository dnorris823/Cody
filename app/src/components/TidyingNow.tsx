import { Link } from "react-router";
import type { Chore } from "../../shared/types.ts";
import { useSession } from "../lib/session.tsx";
import { useOpenSessions } from "../lib/sessions.ts";
import { minutesInLabel, tidyingNow } from "../lib/tidyingNow.ts";
import { OPENED } from "../pages/JustOnePage.tsx";
import { Card, Person } from "./ui.tsx";

/**
 * Who else is on a chore right now. Seeing someone at it is a nudge to join.
 * Hidden when nobody else is. `chores` only needs to hold my due chores.
 */
export function TidyingNow({ chores }: { chores: readonly Chore[] }) {
  const { me, userById } = useSession();
  const { data: sessions } = useOpenSessions();
  const tidiers = tidyingNow(sessions ?? [], chores, me.id);
  if (tidiers.length === 0) return null;

  return (
    <Card title="Tidying now">
      <ul className="feed tidying">
        {tidiers.map(({ session, minutesIn, join }) => (
          <li key={session.id}>
            <Person user={userById(session.userId)} size="sm" />
            <span>
              {session.choreTitle}, {minutesInLabel(minutesIn)}
            </span>
            {join ? (
              // Join goes through the Chores page's join card, or "Just one"
              // when I have nothing due in their area.
              <Link
                className="primary just-one"
                to={join}
                state={join === "/one" ? OPENED : undefined}
              >
                Join
              </Link>
            ) : (
              <span className="muted small">With you</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
