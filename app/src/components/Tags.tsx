// Tags on chores (issue 199): the chip, the picker on a chore, and the sheet
// behind the List's Tags button.

import { type FormEvent, useState } from "react";
import { TAG_POINTS_MAX } from "../../shared/points.ts";
import { nextTagColor, TAG_COLORS, TAG_NAME_MAX } from "../../shared/tags.ts";
import { countChoresAndTasks, isFinished } from "../../shared/tasks.ts";
import type { Chore, Tag } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { pointsWord } from "../lib/points.ts";
import { useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { Sheet } from "./Sheet.tsx";
import { ErrorNote } from "./ui.tsx";

/** Every tag, loaded again whenever one changes. */
export const useTags = () => useLoad(() => api<Tag[]>("/tags"));

function TagDot({ color }: { color: string }) {
  return <span className="tag-dot" style={{ background: color }} aria-hidden="true" />;
}

/** A tag on a chore. The Minimum tag also carries `minimum`, which themes style. */
export function TagChip({ tag }: { tag: Tag }) {
  return (
    <span className={`tag chore-tag${tag.builtin ? " minimum" : ""}`}>
      <TagDot color={tag.color} />
      {tag.name}
    </span>
  );
}

/**
 * A chore's tags as buttons that switch on and off, and one that makes a new
 * tag. The caller shows `NewTagSheet` when `onNew` fires, outside its own form.
 */
export function TagPicker({
  tags,
  value,
  onChange,
  onNew,
  disabled = false,
}: {
  tags: Tag[];
  /** The ids switched on. */
  value: readonly number[];
  onChange: (tagIds: number[]) => void;
  /** Left out where a person can only pick a tag that exists. */
  onNew?: () => void;
  disabled?: boolean;
}) {
  const showPoints = useShowsPoints();
  return (
    <fieldset className="tag-picker" aria-label="Tags">
      {tags.map((tag) => {
        const on = value.includes(tag.id);
        return (
          <button
            key={tag.id}
            type="button"
            className={`pill${on ? " on" : ""}`}
            aria-pressed={on}
            title={tagRules(tag, showPoints)}
            onClick={() => onChange(on ? value.filter((v) => v !== tag.id) : [...value, tag.id])}
            disabled={disabled}
          >
            <TagDot color={tag.color} />
            {tag.name}
          </button>
        );
      })}
      {onNew && (
        <button type="button" className="ghost small" onClick={onNew} disabled={disabled}>
          New tag
        </button>
      )}
    </fieldset>
  );
}

/** "Adds 1 point, goes first", or "Just a label". It names points only to someone who sees them. */
export function tagRules(tag: Pick<Tag, "points" | "goesFirst">, showPoints: boolean): string {
  const rules = [];
  if (showPoints && tag.points > 0) rules.push(`Adds ${pointsWord(tag.points)}`);
  if (tag.goesFirst) rules.push(rules.length > 0 ? "goes first" : "Goes first");
  return rules.length > 0 ? rules.join(", ") : "Just a label";
}

/** The form for a new tag, in its own sheet. Hands back the tag it made. */
export function NewTagSheet({
  tags,
  onClose,
  onCreated,
}: {
  tags: Tag[];
  onClose: () => void;
  onCreated: (tag: Tag) => void;
}) {
  return (
    <Sheet title="New tag" onClose={onClose}>
      <TagForm
        tags={tags}
        onSaved={(tag) => {
          onCreated(tag);
          onClose();
        }}
      />
    </Sheet>
  );
}

/** Make a tag, or change the one in `tag`. */
function TagForm({ tag, tags, onSaved }: { tag?: Tag; tags: Tag[]; onSaved: (tag: Tag) => void }) {
  const showPoints = useShowsPoints();
  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState(() => tag?.color ?? nextTagColor(tags));
  const [points, setPoints] = useState(tag?.points ?? 0);
  const [goesFirst, setGoesFirst] = useState(tag?.goesFirst ?? false);
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // A tag that is there gets its name from the title of its sheet.
    const body = { ...(tag ? {} : { name }), color, points, goesFirst };
    let saved: Tag | undefined;
    const ok = await submit(async () => {
      saved = tag
        ? await send<Tag>("PATCH", `/tags/${tag.id}`, body)
        : await send<Tag>("POST", "/tags", body);
    });
    if (ok && saved) onSaved(saved);
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      {tag?.builtin ? (
        <p className="muted">
          Minimum marks what counts as done on a hard day. It keeps its name and always goes first.
          You can change its color{showPoints && " and its points"}.
        </p>
      ) : tag ? null : (
        <label>
          Name
          <input
            id="tag-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Outside"
            required
            maxLength={TAG_NAME_MAX}
          />
        </label>
      )}
      <fieldset className="tag-colors">
        <legend>Color</legend>
        {TAG_COLORS.map((c) => (
          <label key={c.value} className="tag-color" title={c.label}>
            <input
              type="radio"
              name="tag-color"
              value={c.value}
              checked={color === c.value}
              onChange={() => setColor(c.value)}
            />
            <span className="sr-only">{c.label}</span>
            <TagDot color={c.value} />
          </label>
        ))}
      </fieldset>
      {showPoints && (
        <>
          <label>
            Extra points
            <select
              id="tag-points"
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              aria-describedby="tag-points-hint"
            >
              {Array.from({ length: TAG_POINTS_MAX + 1 }, (_, n) => n).map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "None" : `+${n}`}
                </option>
              ))}
            </select>
          </label>
          <p id="tag-points-hint" className="muted small">
            For each chore with this tag. All the tags on a chore add at most {TAG_POINTS_MAX}.
            Points already earned stay.
          </p>
        </>
      )}
      {!tag?.builtin && (
        <label className="inline">
          <input
            id="tag-goes-first"
            type="checkbox"
            checked={goesFirst}
            onChange={(e) => setGoesFirst(e.target.checked)}
          />
          Goes first: leads the lists and the evening nudge
        </label>
      )}
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        {tag ? "Save" : "Add tag"}
      </button>
    </form>
  );
}

/** The List's Tags sheet: every tag, and the form for one at a time. */
export function TagsSheet({ chores, onClose }: { chores: Chore[]; onClose: () => void }) {
  const showPoints = useShowsPoints();
  const { data: tags, error: loadError } = useTags();
  // The tag being changed, a new one, or null for the list.
  const [editing, setEditing] = useState<Tag | "new" | null>(null);
  const { error, busy, submit } = useSubmit();
  const back = () => setEditing(null);
  const tagged = (tag: Tag) =>
    chores.filter((c) => !isFinished(c) && c.tags.some((t) => t.id === tag.id));

  async function remove(tag: Tag) {
    const on = tagged(tag);
    const comesOff = on.length === 0 ? "" : ` It comes off ${countChoresAndTasks(on)}.`;
    if (!window.confirm(`Delete the ${tag.name} tag?${comesOff}`)) return;
    if (await submit(() => send("DELETE", `/tags/${tag.id}`))) back();
  }

  if (editing !== null) {
    const tag = editing === "new" ? undefined : (tags?.find((t) => t.id === editing.id) ?? editing);
    return (
      <Sheet
        // One sheet stays while the list and the form take turns in it.
        key={tag?.id ?? "new"}
        title={!tag ? "New tag" : tag.builtin ? `${tag.name} tag` : tag.name}
        rename={
          tag && !tag.builtin
            ? { path: `/tags/${tag.id}`, field: "name", max: TAG_NAME_MAX }
            : undefined
        }
        onClose={onClose}
      >
        <TagForm {...(tag ? { tag } : {})} tags={tags ?? []} onSaved={back} />
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="button" className="ghost" onClick={back} disabled={busy}>
            Back
          </button>
          {tag && !tag.builtin && (
            <button
              type="button"
              className="secondary danger"
              onClick={() => remove(tag)}
              disabled={busy}
            >
              Delete this tag
            </button>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Tags" onClose={onClose}>
      <ErrorNote error={loadError} />
      <ul className="rows tag-list">
        {tags?.map((tag) => (
          <li key={tag.id} className="tag-row">
            <div className="tag-row-main">
              <TagChip tag={tag} />
              <span className="muted small">
                {tagRules(tag, showPoints)}. {countChoresAndTasks(tagged(tag))}.
              </span>
            </div>
            <button
              type="button"
              className="ghost small"
              onClick={() => setEditing(tag)}
              aria-label={`Edit the ${tag.name} tag`}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
      <div className="button-row">
        <button type="button" className="primary" onClick={() => setEditing("new")}>
          New tag
        </button>
      </div>
    </Sheet>
  );
}
