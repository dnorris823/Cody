import { Link } from "react-router";
import { firstWords } from "../../shared/briefBlocks.ts";
import type { BriefKind, BriefsResponse } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Icon } from "./Icon.tsx";

const NAME: Record<BriefKind, string> = { morning: "Today's brief", weekly: "This week's brief" };

/**
 * One line that leads to the newest brief, with its first words. It is over the talk with Cody,
 * and on the first page of a theme that draws its own. A brief that is off has none.
 */
export function BriefLine({ onOpen }: { onOpen?: () => void }) {
  const { data } = useLoad(() => api<BriefsResponse>("/briefs"));
  if (!data?.enabled) return null;
  const kinds = (["morning", "weekly"] as const).filter((k) => data[k].mode !== "off");
  if (kinds.length === 0) return null;
  const [latest] = kinds
    .flatMap((k) => (data[k].latest ? [data[k].latest] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Link className="brief-line" to={latest ? `/brief/${latest.id}` : "/brief"} onClick={onOpen}>
      <Icon name="brief" size={20} />
      <b>{latest ? NAME[latest.kind] : "Your briefs"}</b>
      <span>
        {latest ? firstWords(latest) : "What Cody writes in the morning and once a week."}
      </span>
      <Icon name="forward" size={18} />
    </Link>
  );
}
