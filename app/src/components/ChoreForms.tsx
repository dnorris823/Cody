// The forms for adding a chore, a task or an area, and the area owner picker. The
// Areas page and the area details page both use them.

import { type FormEvent, useState } from "react";
import { ALWAYS, type ChoreDates } from "../../shared/choreDates.ts";
import type { kindOf } from "../../shared/tasks.ts";
import { type Area, ENERGIES, type Energy } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";
import { ENERGY_LABEL } from "./ChoreRow.tsx";
import { DescriptionBox } from "./Description.tsx";
import { HowOftenSelect, type HowOftenValue } from "./HowOften.tsx";
import { PersonPicker } from "./PersonPicker.tsx";
import { NewTagSheet, TagPicker, useTags } from "./Tags.tsx";
import { ErrorNote } from "./ui.tsx";
import { TaskDateFields, WhenFields } from "./WhenFields.tsx";
import { WhoPicker, whoInput } from "./WhoPicker.tsx";

/** The longest area description the server takes. */
export const DESCRIPTION_MAX = 500;

export function OwnerPicker({ area }: { area: Area }) {
  const { users, userById } = useSession();
  const [error, setError] = useState<string | null>(null);

  async function change(ownerId: number | null) {
    setError(null);
    try {
      await send("PATCH", `/areas/${area.id}`, { ownerId });
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <span className="owner">
      <span className="muted small">Owner</span>
      <PersonPicker
        id={`owner-${area.id}`}
        label={`Owner of ${area.name}`}
        shown={userById(area.ownerId)}
        value={area.ownerId}
        users={users}
        emptyLabel="No owner"
        onChange={change}
      />
      {error && <span className="error small">{error}</span>}
    </span>
  );
}

/**
 * Add a chore, or a task when `kind` says so. A task is done once, so it has
 * "Show from" and "Due by" and no "How often". `areaId` starts the area picker
 * on one area, as on an area's page.
 */
export function AddChore({
  kind = "chore",
  areas,
  areaId: presetArea = null,
  onAdded,
}: {
  kind?: ReturnType<typeof kindOf>;
  areas: Area[];
  areaId?: number | null;
  onAdded: () => void;
}) {
  const { userById } = useSession();
  const task = kind === "task";
  const [title, setTitle] = useState("");
  const [areaId, setAreaId] = useState(presetArea === null ? "" : String(presetArea));
  const [whoIds, setWhoIds] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [howOften, setHowOften] = useState<HowOftenValue>({
    cadence: task ? "once" : "daily",
    everyDays: null,
    weekday: null,
  });
  const [dates, setDates] = useState<ChoreDates>(ALWAYS);
  const [flexible, setFlexible] = useState(false);
  const { data: tags } = useTags();
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [addingTag, setAddingTag] = useState(false);
  const [energy, setEnergy] = useState<Energy>("medium");
  const [firstStep, setFirstStep] = useState("");
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/chores", {
        title,
        areaId: areaId === "" ? null : Number(areaId),
        ...whoInput(whoIds),
        description: description.trim() || null,
        ...howOften,
        ...dates,
        flexible: !task && flexible,
        tagIds,
        energy,
        firstStep: firstStep.trim() || null,
      }),
    );
    if (ok) onAdded();
  }

  const form = (
    <form className="form" onSubmit={onSubmit}>
      <label>
        What
        <input
          id={`${kind}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={task ? "Buy sunscreen" : "Wipe the counters"}
          required
          maxLength={200}
        />
      </label>
      <label htmlFor={`${kind}-description`}>
        Description (optional)
        <DescriptionBox id={`${kind}-description`} value={description} onChange={setDescription} />
      </label>
      <label>
        First step (optional)
        <input
          id={`${kind}-first-step`}
          value={firstStep}
          onChange={(e) => setFirstStep(e.target.value)}
          placeholder={task ? "Put it on the store list" : "Open the dishwasher"}
          maxLength={100}
        />
      </label>
      <div className="row">
        <label>
          Area
          <select id={`${kind}-area`} value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">No area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        {!task && (
          <label htmlFor="chore-cadence">
            How often
            <HowOftenSelect
              id="chore-cadence"
              value={howOften}
              onChange={setHowOften}
              once={false}
            />
          </label>
        )}
        <label>
          Energy
          <select
            id={`${kind}-energy`}
            value={energy}
            onChange={(e) => setEnergy(e.target.value as Energy)}
          >
            {ENERGIES.map((level) => (
              <option key={level} value={level}>
                {ENERGY_LABEL[level]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="field">
        <span>Who</span>
        <WhoPicker
          label="Who"
          value={whoIds}
          owner={userById(areas.find((a) => String(a.id) === areaId)?.ownerId ?? null)}
          onChange={setWhoIds}
        />
      </div>
      {task ? (
        <TaskDateFields id="task" value={dates} onChange={setDates} />
      ) : (
        <WhenFields id="chore" value={dates} onChange={setDates} />
      )}
      <div className="field">
        <span>Tags (optional)</span>
        <TagPicker
          tags={tags ?? []}
          value={tagIds}
          onChange={setTagIds}
          onNew={() => setAddingTag(true)}
        />
      </div>
      {!task && (
        <label className="inline">
          <input
            id="chore-flexible"
            type="checkbox"
            checked={flexible}
            onChange={(e) => setFlexible(e.target.checked)}
          />
          Flexible: fine a little late, never overdue
        </label>
      )}
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        {task ? "Add task" : "Add chore"}
      </button>
    </form>
  );

  // The new tag's sheet sits beside the form, because a form can't hold another.
  return (
    <>
      {form}
      {addingTag && (
        <NewTagSheet
          tags={tags ?? []}
          onClose={() => setAddingTag(false)}
          onCreated={(tag) => setTagIds((ids) => [...ids, tag.id])}
        />
      )}
    </>
  );
}

export function AddArea({ onAdded }: { onAdded: () => void }) {
  const { users, me } = useSession();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState(String(me.id));
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/areas", {
        name,
        description: description.trim(),
        ownerId: ownerId === "" ? null : Number(ownerId),
      }),
    );
    if (ok) onAdded();
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Name
        <input
          id="area-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Bathroom"
          required
          maxLength={200}
        />
      </label>
      <label>
        What it covers (optional)
        <textarea
          id="area-description"
          className="plain-text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="The upstairs bathroom, the hall closet and the towels"
          rows={3}
          maxLength={DESCRIPTION_MAX}
        />
      </label>
      <label>
        Owner
        <select id="area-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
          <option value="">No owner</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        Add area
      </button>
    </form>
  );
}
