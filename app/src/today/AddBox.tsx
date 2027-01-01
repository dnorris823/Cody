import { type FormEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { addDays } from "../../shared/calendarDates.ts";
import { type GroceryOp, type NewOp, named, takeBackAdds } from "../../shared/groceries.ts";
import { GUESS_MINUTES } from "../../shared/load.ts";
import { groceriesIn, type ReadGrocery } from "../../shared/readGroceries.ts";
import { type Mark, readLine } from "../../shared/readLine.ts";
import type { Area, Chore } from "../../shared/types.ts";
import { DescriptionBox } from "../components/Description.tsx";
import { HowOftenSelect, type HowOftenValue, howOftenLabel } from "../components/HowOften.tsx";
import { Icon } from "../components/Icon.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { WhoPicker, whoInput } from "../components/WhoPicker.tsx";
import { type AddPreset, closeAdd, useAddBox } from "../lib/addBox.ts";
import { api, notifyChanged, sendUndoable } from "../lib/api.ts";
import { changeGroceries, useGroceries } from "../lib/groceries.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { tellStore } from "../lib/tellSession.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import "./add.css";
import { DayPicker, Stepper } from "./parts.tsx";
import { dayWord, lasts } from "./words.ts";

/** The one Add box. The app shows it over any page while it is open. */
export function AddBox() {
  const preset = useAddBox();
  if (!preset) return null;
  return (
    <Sheet title="Add" onClose={closeAdd} side>
      <AddForm preset={preset} />
    </Sheet>
  );
}

/** What somebody picked under the box. It wins over the line, and the line over the preset. */
interface Picked {
  often?: HowOftenValue;
  dueOn?: string | null;
  whoIds?: number[];
  minutes?: number;
  areaId?: number | null;
}

interface Added {
  id: number;
  title: string;
  says: string;
  undoId: number | null;
  /** Brings back the note that it was. */
  noteUndoId: number | null;
}
/** What went on the grocery list, and what takes it back. */
interface Bought {
  adds: GroceryOp[];
  names: string;
  undo: NewOp[];
}

function AddForm({ preset }: { preset: AddPreset }) {
  const { users, me } = useSession();
  const navigate = useNavigate();
  const { data: areas } = useLoad(() => api<Area[]>("/areas"));
  const [text, setText] = useState(preset.text ?? "");
  const [skip, setSkip] = useState<Array<Mark["what"]>>([]);
  const [picked, setPicked] = useState<Picked>({});
  const [description, setDescription] = useState(preset.description ?? "");
  const [fromNote, setFromNote] = useState(preset.fromNote);
  const [added, setAdded] = useState<Added[]>([]);
  const [bought, setBought] = useState<Bought[]>([]);
  const groceries = useGroceries();
  const { error, busy, submit } = useSubmit();
  const box = useRef<HTMLTextAreaElement>(null);
  const today = todayHere();

  const read = readLine(text, { today, users, areas: areas ?? [] }, skip);
  const lines = text.split("\n").filter((line) => line.trim()).length;
  const toBuy = groceriesIn(
    text,
    groceries.stores,
    groceries.past.map((p) => p.name),
  );
  const pick = (patch: Picked) => setPicked({ ...picked, ...patch });

  const often: HowOftenValue = picked.often ?? {
    cadence: read.cadence ?? "once",
    everyDays: read.everyDays ?? null,
    weekday: read.weekday ?? null,
  };
  const once = often.cadence === "once";
  const day = picked.dueOn !== undefined ? picked.dueOn : (read.dueOn ?? preset.dueOn ?? null);
  const dueOn = once ? day : null;
  const minutes = picked.minutes ?? read.minutes ?? null;
  const areaId =
    picked.areaId !== undefined ? picked.areaId : (read.areaId ?? preset.areaId ?? null);
  const area = areas?.find((a) => a.id === areaId);
  const owner = users.find((u) => u.id === area?.ownerId);
  // Alone in the house, there is nobody else it could be for.
  const alone = users.length === 1;
  const whoIds = picked.whoIds ?? read.whoIds ?? (alone && !owner ? [me.id] : []);
  const names = users.filter((u) => whoIds.includes(u.id)).map((u) => u.name);
  const says: Record<Mark["what"], string> = {
    often: howOftenLabel(often),
    day: dueOn ? `By ${dayWord(dueOn, today)}` : "",
    minutes: minutes === null ? "" : lasts(minutes),
    who: `For ${names.length > 0 ? named(names) : "anyone"}`,
  };

  // The box grows with its words.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the height follows the text
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    // The sheet may still be opening, and then the words have no width yet.
    const later = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(later);
  }, [text]);

  async function add(event?: FormEvent) {
    event?.preventDefault();
    if (!read.title || lines > 1) return;
    await submit(async () => {
      const { body: chore, undoId } = await sendUndoable<Chore>("POST", "/chores", {
        title: read.title,
        areaId,
        ...whoInput(whoIds),
        description: description.trim() || null,
        ...often,
        dueOn,
        ...(minutes === null ? {} : { typedEstimateMinutes: minutes }),
      });
      const what = [once ? says.day : says.often, whoIds.length === 0 || alone ? "" : says.who];
      const line = { id: chore.id, title: chore.title, says: what.filter(Boolean).join(", ") };
      let noteUndoId: number | null = null;
      if (fromNote !== undefined) {
        setFromNote(undefined);
        // The task is there. When the note can't go, it just stays.
        noteUndoId = await sendUndoable("DELETE", `/notes/${fromNote}`).then(
          (r) => r.undoId,
          () => null,
        );
      }
      setAdded((all) => [{ ...line, undoId, noteUndoId }, ...all]);
      setText("");
      setSkip([]);
      setPicked({});
      setDescription("");
      box.current?.focus();
    });
  }

  async function takeBack({ id, undoId, noteUndoId }: Added) {
    await submit(async () => {
      await sendUndoable("POST", `/history/${undoId}/undo`);
      if (noteUndoId !== null) await sendUndoable("POST", `/history/${noteUndoId}/undo`);
      setAdded((all) => all.filter((a) => a.id !== id));
    });
    notifyChanged();
  }

  /** Only ever on a tap. Enter still makes a chore, also of "Buy milk". */
  async function buy(items: ReadGrocery[]) {
    await submit(async () => {
      const adds = changeGroceries(items.map((item) => ({ kind: "add", section: null, ...item })));
      const names = named(items.map((i) => i.name));
      setBought((all) => [{ adds, names, undo: takeBackAdds(adds, groceries.items) }, ...all]);
      setText("");
      setSkip([]);
      setPicked({});
      box.current?.focus();
    });
  }

  /** Several lines are for Cody. They wait in this browser until somebody sends them. */
  function toCody() {
    const kept = tellStore.read(me.id) ?? tellStore.fresh(me.id);
    const talk = [kept.talk.trim(), text.trim()].filter(Boolean).join("\n");
    tellStore.write({ ...kept, step: "talk", talk });
    closeAdd();
    navigate("/tell");
  }

  return (
    <form className="add" onSubmit={add}>
      <div className="add-box">
        <Marked text={text} marks={lines > 1 ? [] : read.marks} />
        <textarea
          ref={box}
          rows={1}
          value={text}
          maxLength={4000}
          placeholder="Buy wipes by Friday for Sam"
          aria-label="What needs doing?"
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value.trim()) setSkip([]);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            if (lines > 1) return;
            e.preventDefault();
            void add();
          }}
          data-first
        />
      </div>
      {lines > 1 ? (
        <div className="add-got">
          <p>That's {lines} lines. Cody can turn them into chores for you to look over.</p>
          <button type="button" className="primary" onClick={toCody}>
            Let Cody sort them
          </button>
          {toBuy.length > 0 && <ToGroceries items={toBuy} onPick={() => void buy(toBuy)} />}
        </div>
      ) : (
        <>
          <div className="add-got">
            {read.marks.length === 0 && (
              <p>
                {text.trim()
                  ? "No day in there, so it goes on the list for any day."
                  : "Say when, who and how long in the same line, and it's filled in."}
              </p>
            )}
            {read.marks.map(({ what }) => (
              <button
                key={what}
                type="button"
                className="add-mark"
                aria-label={`${says[what]}. Tap to keep those words in the name instead`}
                onClick={() => setSkip([...skip, what])}
              >
                {says[what]}
                <Icon name="close" size={16} />
              </button>
            ))}
            {toBuy.length > 0 && <ToGroceries items={toBuy} onPick={() => void buy(toBuy)} />}
          </div>
          {fromNote !== undefined && (
            <p className="add-from muted small">
              {alone
                ? "The note goes away once you add this."
                : "Everybody here can see a task. Your note goes away once you add it."}
            </p>
          )}
          <DescriptionBox id="add-description" value={description} onChange={setDescription} />
          <dl className="add-fields">
            {once && (
              <Field name="When">
                <DayPicker
                  from={today}
                  chosen={dueOn}
                  onPick={(day) => pick({ dueOn: day === dueOn ? null : day })}
                />
                <label className="add-date">
                  {dueOn && dueOn > addDays(today, 6) ? "By" : "Another day"}
                  <input
                    type="date"
                    min={today}
                    value={dueOn && dueOn > addDays(today, 6) ? dueOn : ""}
                    onChange={(e) => pick({ dueOn: e.target.value || null })}
                  />
                </label>
              </Field>
            )}
            <Field name="Repeats">
              <HowOftenSelect
                id="add-often"
                label="How often it repeats"
                value={often}
                onChange={(next) => pick({ often: next })}
              />
            </Field>
            {!alone && (
              <Field name="Who">
                <WhoPicker
                  label="Who"
                  value={whoIds}
                  owner={owner}
                  onChange={(next) => pick({ whoIds: next })}
                />
              </Field>
            )}
            <Field name="Takes">
              <Stepper
                label="Minutes it takes"
                minutes={minutes ?? GUESS_MINUTES}
                onChange={(next) => pick({ minutes: next })}
              />
            </Field>
            <Field name="Where">
              <select
                id="add-area"
                aria-label="Area"
                value={areaId ?? ""}
                onChange={(e) => pick({ areaId: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">No area</option>
                {areas?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </dl>
          <ErrorNote error={error} />
          <div className="add-foot">
            <button type="submit" className="primary" disabled={busy || !read.title}>
              Add it
            </button>
            <Link to="/tell" className="today-link" onClick={closeAdd}>
              <Icon name="mic" size={18} />
              Talk or paste a list
            </Link>
          </div>
        </>
      )}
      <div role="status">
        {added.length + bought.length > 0 && (
          <>
            <h3>Added just now</h3>
            <ul className="add-done">
              {bought.map(({ adds, names, undo }) => (
                <li key={adds[0]?.key}>
                  <span>
                    <b>{names}</b>
                    <small>On the grocery list</small>
                  </span>
                  <Link to="/groceries" className="today-link" onClick={closeAdd}>
                    Open
                  </Link>
                  <button
                    type="button"
                    className="today-link"
                    onClick={() => {
                      changeGroceries(undo);
                      setBought((all) => all.filter((b) => b.adds !== adds));
                    }}
                  >
                    Undo
                  </button>
                </li>
              ))}
              {added.map((a) => (
                <li key={a.id}>
                  <span>
                    <b>{a.title}</b>
                    {a.says && <small>{a.says}</small>}
                  </span>
                  <Link to={`/chores/${a.id}`} className="today-link" onClick={closeAdd}>
                    Change
                  </Link>
                  {a.undoId !== null && (
                    <button
                      type="button"
                      className="today-link"
                      disabled={busy}
                      onClick={() => void takeBack(a)}
                    >
                      Undo
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </form>
  );
}

/** Offers the grocery list for a line that sounds like groceries. */
function ToGroceries({ items, onPick }: { items: ReadGrocery[]; onPick: () => void }) {
  return (
    <button type="button" className="add-mark add-buy" onClick={onPick}>
      <Icon name="groceries" size={18} />
      Put {named(items.map((i) => i.name))} on the grocery list
    </button>
  );
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The same words under the box, clear, with the understood ones on a color. */
function Marked({ text, marks }: { text: string; marks: readonly Mark[] }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const mark of [...marks].sort((a, b) => a.at - b.at)) {
    parts.push(text.slice(at, mark.at));
    at = mark.at + mark.length;
    parts.push(<mark key={mark.at}>{text.slice(mark.at, at)}</mark>);
  }
  return (
    <div className="add-under" aria-hidden="true">
      {parts}
      {text.slice(at)}{" "}
    </div>
  );
}
