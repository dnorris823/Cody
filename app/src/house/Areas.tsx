import { Link } from "react-router";
import { EVERYTHING, type ListWorld, listed } from "../../shared/listView.ts";
import type { AreaWithHealth, Chore } from "../../shared/types.ts";
import { useRoomy } from "../components/PageFrame.tsx";
import { AREA_SORT_LABEL, type AreaSort, sortAreas } from "../lib/areaList.ts";
import { useSession } from "../lib/session.tsx";
import { Face } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { dayWord } from "../today/words.ts";

/** The order of the areas, for the top of the page. */
export function AreaOrder({ sort, onSort }: { sort: AreaSort; onSort: (sort: AreaSort) => void }) {
  return (
    <select
      className="house-sort"
      aria-label="Order of the areas"
      value={sort}
      onChange={(e) => onSort(e.target.value as AreaSort)}
    >
      {(Object.keys(AREA_SORT_LABEL) as AreaSort[]).map((key) => (
        <option key={key} value={key}>
          {AREA_SORT_LABEL[key]}
        </option>
      ))}
    </select>
  );
}

/**
 * Who looks after what: a line for each area, with who has it, what comes next there, and
 * how fresh it is. The face changes who has it, and the name opens the area. A wide page has
 * a sheet for each area, with a few of its chores.
 */
export function Areas({
  areas,
  chores,
  sort,
}: {
  areas: readonly AreaWithHealth[];
  chores: readonly Chore[];
  sort: AreaSort;
}) {
  const { me } = useSession();
  const { evening } = useToday();
  const world: ListWorld = {
    today: evening.date,
    meId: me.id,
    areaName: () => undefined,
    personName: () => undefined,
    asking: new Set(),
    doneToday: () => false,
  };
  const inArea = new Map(
    areas.map((a) => [a.id, listed(chores, { ...EVERYTHING, area: a.id }, "", world)]),
  );
  const shown = sortAreas(areas, sort, (id) => inArea.get(id)?.length ?? 0);
  if (areas.length === 0) {
    return (
      <p className="house-note">
        An area is a room or a part of the house. Whoever looks after it gets its chores.
      </p>
    );
  }
  return (
    <ul className="areas">
      {shown.map((area) => (
        <AreaLine key={area.id} area={area} chores={inArea.get(area.id) ?? []} />
      ))}
    </ul>
  );
}

/** How many of an area's chores show on its sheet. */
const CHORES_SHOWN = 3;

function AreaLine({ area, chores }: { area: AreaWithHealth; chores: readonly Chore[] }) {
  const roomy = useRoomy();
  const { users } = useSession();
  const { evening, busy, change, nameOf, open } = useToday();
  const { date: today } = evening;
  const [next] = chores;
  const count = chores.length;
  /** The day of a chore that isn't due yet. */
  const when = (chore: Chore) => {
    const { dueOn } = chore.points ?? {};
    return dueOn && dueOn > today ? dayWord(dueOn, today) : "";
  };
  const about = !next
    ? "No chores yet"
    : `Next: ${[next.title, when(next)].filter(Boolean).join(", ")}${count > 1 ? `, and ${count - 1} more` : ""}`;
  return (
    <li className={roomy ? "card" : undefined}>
      <span className="area-who">
        <Face id={area.ownerId} />
        <select
          id={`owner-${area.id}`}
          aria-label={`Who looks after ${area.name}`}
          value={area.ownerId ?? ""}
          disabled={busy}
          onChange={(e) => {
            const ownerId = e.target.value === "" ? null : Number(e.target.value);
            void change({
              method: "PATCH",
              path: `/areas/${area.id}`,
              body: { ownerId },
              text:
                ownerId === null
                  ? `Nobody looks after ${area.name} now.`
                  : `${nameOf(ownerId)} looks after ${area.name} now.`,
            });
          }}
        >
          <option value="">Nobody</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </span>
      <Link to={`/chores/areas/${area.id}`} className="area-name">
        <b>{area.name}</b>
        <small>{roomy ? (count === 1 ? "1 chore" : `${count} chores`) : about}</small>
      </Link>
      <span className="area-fresh">{freshWord(area.health)}</span>
      {roomy && count > 0 && (
        <ul className="next-up">
          {chores.slice(0, CHORES_SHOWN).map((chore) => (
            <li key={chore.id}>
              <button type="button" onClick={() => open({ kind: "chore", id: chore.id })}>
                <span>{chore.title}</span>
                <small>{when(chore)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** How the room is doing, in a word. It is about the room and not about who has it. */
export function freshWord(health: number | null): string {
  if (health === null) return "";
  return health > 0.72 ? "Fresh" : health > 0.56 ? "Good" : "Soon";
}
