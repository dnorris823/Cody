import { useLayoutEffect, useMemo, useRef } from "react";
import { Link, useLocation } from "react-router";
import type { Area, Chore } from "../../../shared/types.ts";
import { ChoreRow } from "../../components/ChoreRow.tsx";
import { useSession } from "../../lib/session.tsx";
import type { ChoreListProps } from "../parts.ts";
import { assignRooms, ROOMS, type Room } from "./rooms.ts";

// The Chores tab, one area after another in the order they stand in the
// building. The camera walks down with the list. A list someone asked to have in
// another order, such as quickest first, stays one list.

interface Section {
  key: string;
  area: Area | null;
  room: Room;
  chores: Chore[];
}

/** The chores by area, from the top of the building down. Chores with no area go last. */
export function sections(chores: readonly Chore[], areas: readonly Area[]): Section[] {
  const rooms = assignRooms(areas);
  const byArea = new Map<number | null, Chore[]>();
  for (const chore of chores) {
    const known = areas.some((a) => a.id === chore.areaId) ? chore.areaId : null;
    byArea.set(known, [...(byArea.get(known) ?? []), chore]);
  }
  const found: Section[] = areas.flatMap((area) => {
    const list = byArea.get(area.id);
    const room = rooms.get(area.id);
    return list && room ? [{ key: String(area.id), area, room, chores: list }] : [];
  });
  found.sort((a, b) => ROOMS.indexOf(a.room) - ROOMS.indexOf(b.room));
  const loose = byArea.get(null);
  if (loose) found.push({ key: "none", area: null, room: "archive", chores: loose });
  return found;
}

export function AreaRuns({ chores, areas, sort }: ChoreListProps) {
  const { userById } = useSession();
  const { state } = useLocation() as { state: { area?: number | "none" } | null };
  const list = useRef<HTMLDivElement>(null);
  const runs = useMemo(() => sections(chores, areas), [chores, areas]);

  // A tap on a room opens this page at that room's list.
  const asked = state?.area;
  const gone = useRef(false);
  const ready = runs.length > 0;
  useLayoutEffect(() => {
    if (asked === undefined || gone.current || !ready) return;
    gone.current = true;
    list.current?.querySelector(`[data-area="${asked}"]`)?.scrollIntoView({ block: "start" });
  }, [asked, ready]);

  if (sort !== "due" && sort !== "area") {
    return (
      <ul className="rows bm-run">
        {chores.map((chore) => (
          <ChoreRow
            key={chore.id}
            chore={chore}
            areaName={areas.find((a) => a.id === chore.areaId)?.name}
          />
        ))}
      </ul>
    );
  }
  return (
    <div ref={list}>
      {runs.map(({ key, area, room, chores: rows }) => {
        const left = rows.filter((c) => c.due).length;
        const owner = area ? userById(area.ownerId)?.name : undefined;
        return (
          <section key={key} className="bm-area" data-room={room} data-area={area?.id ?? "none"}>
            <header>
              <h2>
                {area ? (
                  <Link to={`/chores/areas/${area.id}`} className="row-link">
                    {area.name}
                  </Link>
                ) : (
                  "No area"
                )}
              </h2>
              <span>
                {left > 0 ? `${left} to do` : "All done"}
                {left > 0 && owner && `, ${owner} looks after it`}
              </span>
            </header>
            <ul className="rows bm-run">
              {rows.map((chore) => (
                <ChoreRow key={chore.id} chore={chore} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
