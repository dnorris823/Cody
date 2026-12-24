import { Link } from "react-router";
import { countToCheck, type ToCheck } from "../../shared/made.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Card } from "./ui.tsx";

/** How much Cody made that nobody has checked, with a way there. Nothing when it is none. */
export function ToCheckCard() {
  const { data } = useLoad(() => api<ToCheck>("/check"));
  const count = data ? countToCheck(data) : 0;
  if (count === 0) return null;
  return (
    <Card title="From Cody">
      <p>
        Cody made {count === 1 ? "1 thing" : `${count} things`} that nobody has checked. Do a few
        now, or leave it for later.
      </p>
      <Link to="/check" className="secondary reset-link">
        Check what Cody made
      </Link>
    </Card>
  );
}
