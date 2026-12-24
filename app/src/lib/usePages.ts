import { type PageDef, pages } from "../pages/registry.tsx";
import { useShowsPoints } from "./session.tsx";

/** The pages this person has. Every list of links reads this and not the registry. */
export function usePages(): PageDef[] {
  const showPoints = useShowsPoints();
  return pages.filter((p) => showPoints || !p.needsPoints);
}
