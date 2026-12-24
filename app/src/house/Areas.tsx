import { Link } from "react-router";
import { EVERYTHING, type ListWorld, listed } from "../../shared/listView.ts";
import type { AreaWithHealth, Chore } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { AREA_SORT_LABEL, type AreaSort, useAreaView, viewAreas } from "../lib/areaList.ts";
import { useSession } from "../lib/session.tsx";
import { Face, Heading } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { dayWord } from "../today/words.ts";

/**
 * Who looks after what: a line for each area, with who has it, what comes next there, and
 * how fresh it is. The face changes who has it, and the name opens the area.
 */
export function Areas({
  areas,
  chores,
  onAdd,
}: {
  areas: readonly AreaWithHealth[];
  chores: readonly Chore[];
  onAdd: () => void;
}) {
  const { me } = useSession();
  const { evening } = useToday();
  const [view, setView] = useAreaView();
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
  const shown = viewAreas(
    areas,
    { ...view, owner: "everyone" },
    me.id,
    (id) => inArea.get(id)?.length ?? 0,
  );
  return (
    <>
      <Heading
        aside={
          areas.length > 1 && (
            <select
              className="house-sort"
              aria-label="Order of the areas"
              value={view.sort}
              onChange={(e) => setView({ sort: e.target.value as AreaSort })}
            >
              {(Object.keys(AREA_SORT_LABEL) as AreaSort[]).map((key) => (
                <option key={key} value={key}>
                  {AREA_SORT_LABEL[key]}
                </option>
              ))}
            </select>
          )
        }
      >
        Who looks after what
      </Heading>
      {areas.length === 0 && (
        <p className="house-note">
          An area is a room or a part of the house. Whoever looks after it gets its chores.
        </p>
      )}
      <ul className="areas">
        {shown.map((area) => (
          <AreaLine
            key={area.id}
            area={area}
            next={inArea.get(area.id)?.[0]}
            count={inArea.get(area.id)?.length ?? 0}
          />
        ))}
      </ul>
      <button type="button" className="today-link house-add" onClick={onAdd}>
        <Icon name="plus" size={18} />
        Add an area
      </button>
    </>
  );
}

function AreaLine({
  area,
  next,
  count,
}: {
  area: AreaWithHealth;
  next: Chore | undefined;
  count: number;
}) {
  const { users } = useSession();
  const { evening, busy, change, nameOf } = useToday();
  const { date: today } = evening;
  const { dueOn } = next?.points ?? {};
  const when = dueOn && dueOn > today ? `, ${dayWord(dueOn, today)}` : "";
  return (
    <li>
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
        <small>
          {next
            ? `Next: ${next.title}${when}${count > 1 ? `, and ${count - 1} more` : ""}`
            : "No chores yet"}
        </small>
      </Link>
      <span className="area-fresh">{freshWord(area.health)}</span>
    </li>
  );
}

/** How the room is doing, in a word. It is about the room and not about who has it. */
export function freshWord(health: number | null): string {
  if (health === null) return "";
  return health > 0.72 ? "Fresh" : health > 0.56 ? "Good" : "Soon";
}
