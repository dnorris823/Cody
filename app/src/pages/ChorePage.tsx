// One chore's details page, at /chores/:id. The list row keeps done, the
// title, a few tags and Start. Every other setting lives here.

import { type FormEvent, type ReactNode, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { formatDuration } from "../../shared/bestTime.ts";
import { addDays } from "../../shared/calendarDates.ts";
import { estimateLabel, TYPED_MAX } from "../../shared/estimate.ts";
import { daysFrom } from "../../shared/plans.ts";
import { isTask, kindOf } from "../../shared/tasks.ts";
import {
  type AreaWithHealth,
  type Chore,
  ENERGIES,
  type Energy,
  type Plan,
} from "../../shared/types.ts";
import { type Move, movesBehind } from "../../shared/waits.ts";
import { CheckButton, choreLink, ENERGY_LABEL, LastDone } from "../components/ChoreRow.tsx";
import { StepList, StepsEditor } from "../components/ChoreSteps.tsx";
import { Description } from "../components/Description.tsx";
import {
  FRESHNESS_LABEL,
  freshnessTag,
  HowOftenSelect,
  type HowOftenValue,
} from "../components/HowOften.tsx";
import { MadeNote } from "../components/Made.tsx";
import { PlanTaskWhen } from "../components/PlanForms.tsx";
import { planLink } from "../components/Plans.tsx";
import { PointsChip } from "../components/PointsChip.tsx";
import { RecentChanges } from "../components/RecentChanges.tsx";
import { Stopwatch } from "../components/Stopwatch.tsx";
import { NewTagSheet, TagChip, TagPicker, useTags } from "../components/Tags.tsx";
import { Card, Empty, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { MoveWaiting, Waits } from "../components/Waits.tsx";
import { WaitTags } from "../components/WaitTags.tsx";
import { markDone } from "../components/WelcomeBack.tsx";
import { WhenSetting, WhenTags } from "../components/WhenFields.tsx";
import { WhoPicker, whoInput } from "../components/WhoPicker.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { stateClass } from "../lib/rowState.ts";
import { useSession } from "../lib/session.tsx";
import { useMyBests, useOpenSessions } from "../lib/sessions.ts";
import { useLoad } from "../lib/useLoad.ts";
import { ChoreNotes } from "../notes/ChoreNotes.tsx";
import { DoneMark, useJustDone } from "../themes/justDone.tsx";

const BACK = { to: "/list", label: "List" };

export function ChorePage() {
  const choreId = Number(useParams().id);
  const { data, error } = useLoad(
    async () => {
      const [chores, areas, plans] = await Promise.all([
        api<Chore[]>("/chores"),
        api<AreaWithHealth[]>("/areas"),
        api<Plan[]>("/plans"),
      ]);
      return { chore: chores.find((c) => c.id === choreId) ?? null, chores, areas, plans };
    },
    { key: String(choreId) },
  );

  if (!data) {
    return (
      <Page title="Chore" back={BACK}>
        <ErrorNote error={error} />
      </Page>
    );
  }
  if (!data.chore) {
    return (
      <Page title="Chore" back={BACK}>
        <Empty>This chore isn't here. Someone may have removed it.</Empty>
      </Page>
    );
  }
  // A wait links to another chore's page. The key closes any sheet this one had open.
  return (
    <ChoreDetails
      key={data.chore.id}
      chore={data.chore}
      chores={data.chores}
      areas={data.areas}
      plans={data.plans}
    />
  );
}

function ChoreDetails({
  chore,
  chores,
  areas,
  plans,
}: {
  chore: Chore;
  /** Every chore, to pick what this one waits for. */
  chores: Chore[];
  areas: AreaWithHealth[];
  plans: Plan[];
}) {
  const { me, userById } = useSession();
  const navigate = useNavigate();
  const { data: sessions } = useOpenSessions();
  const { data: bests } = useMyBests();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingSteps, setEditingSteps] = useState(false);
  const { data: tags } = useTags();
  const [addingTag, setAddingTag] = useState(false);
  // A new due day that has to ask about the tasks behind it before it saves.
  const [asking, setAsking] = useState<{ body: Record<string, unknown>; moves: Move[] } | null>(
    null,
  );
  const tagIds = chore.tags.map((t) => t.id);
  const justDone = useJustDone(chore.id);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** Somebody can be taken off while their copy is the one on this page. Then the page goes to the one that is left. */
  const changeWho = async (ids: number[]) => {
    let left = chore.id;
    const ok = await run(async () => {
      left = (await send<Chore>("PATCH", `/chores/${chore.id}`, whoInput(ids))).id;
    });
    if (ok && left !== chore.id) navigate(choreLink(left), { replace: true });
  };
  const patch = (body: Record<string, unknown>) =>
    run(() => send("PATCH", `/chores/${chore.id}`, body));

  /** Save a task's days. If other tasks wait for it and would move, ask about them first. */
  async function saveDays(body: Record<string, unknown>, dueOn: string | null): Promise<boolean> {
    const days = dueOn === null || chore.dueOn === null ? 0 : daysFrom(chore.dueOn, dueOn);
    const moves =
      days === 0 ? [] : movesBehind(chores, chore.id, days, true).filter((m) => m.days !== 0);
    if (moves.length === 0) return patch(body);
    setAsking({ body, moves });
    return true;
  }

  const onChore = (sessions ?? []).filter((s) => s.choreId === chore.id);
  const mine = onChore.find((s) => s.userId === me.id);
  const others = onChore.filter((s) => s.userId !== me.id);
  const best = bests?.find((b) => b.choreId === chore.id);
  const fresh = freshnessTag(chore);
  const estimate = estimateLabel(chore);
  const { plan } = chore;
  // A plan's task goes back to its plan, not to a list that leaves it out.
  const back = chore.plan ? { to: planLink(chore.plan.id), label: chore.plan.title } : BACK;

  function remove() {
    const all = chore.together ? " for everybody who has it" : "";
    if (!window.confirm(`Remove "${chore.title}"${all}?`)) return;
    void run(() => send("DELETE", `/chores/${chore.id}`)).then((ok) => {
      if (ok) navigate(back.to);
    });
  }

  return (
    <Page title={chore.title} rename={{ path: `/chores/${chore.id}`, field: "title" }} back={back}>
      <div className="page-split even">
        <div className="stack">
          <Card>
            <div className={`chore chore-hero${stateClass(chore)}${justDone ? " just-done" : ""}`}>
              <CheckButton chore={chore} busy={busy} onDone={() => run(() => markDone(chore.id))} />
              <DoneMark show={justDone} />
              <div className="chore-main">
                {chore.firstStep && (
                  <span className="chore-step">Start with: {chore.firstStep}</span>
                )}
                <span className="chore-meta">
                  <WhenTags chore={chore} />
                  <WaitTags chore={chore} />
                  {fresh && <span className={`tag ${fresh}`}>{FRESHNESS_LABEL[fresh]}</span>}
                  {chore.tags.map((tag) => (
                    <TagChip key={tag.id} tag={tag} />
                  ))}
                  <PointsChip chore={chore} />
                  {mine && (
                    <span className="tag minimum" title={`Started ${timeAgo(mine.startedAt)}`}>
                      <Stopwatch since={mine.startedAt} />
                    </span>
                  )}
                  {best && <span className="tag">Best: {formatDuration(best.durationMs)}</span>}
                  {others.length > 0 && (
                    <span>
                      {others.map((s) => userById(s.userId)?.name ?? "Someone").join(" and ")} on it
                      now
                    </span>
                  )}
                  <LastDone chore={chore} />
                </span>
              </div>
              <button
                type="button"
                className={`pill${mine ? " on" : ""}`}
                onClick={() =>
                  mine
                    ? run(() => send("POST", `/sessions/${mine.id}/stop`))
                    : run(() => send("POST", `/chores/${chore.id}/start`))
                }
                disabled={busy}
                title={mine ? "Stop without finishing" : "Start now, and ask the others to join"}
              >
                {mine ? "Stop" : "Start"}
              </button>
            </div>
            <ErrorNote error={error} />
          </Card>

          <Card title="Description">
            <Description
              id="chore-detail-description"
              text={chore.description}
              busy={busy}
              onSave={(description) => patch({ description })}
            />
          </Card>

          <Card title="Your notes for it">
            <ChoreNotes choreId={chore.id} />
          </Card>

          <Card title="Steps">
            {editingSteps ? (
              <StepsEditor
                choreId={chore.id}
                choreTitle={chore.title}
                initial={chore.steps.map((s) => s.text)}
                onClose={() => setEditingSteps(false)}
              />
            ) : (
              <>
                {chore.steps.length === 0 && (
                  <p className="muted small">
                    A short checklist helps with a big {kindOf(chore)}. Write one, or ask Cody for
                    one.
                  </p>
                )}
                <StepList chore={chore} disabled={busy} />
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setEditingSteps(true)}
                  disabled={busy}
                >
                  {chore.steps.length > 0 ? "Edit steps" : "Break it down"}
                </button>
              </>
            )}
          </Card>

          <Waits chore={chore} chores={chores} />
        </div>
        <div className="stack">
          <Card title="Details">
            <div className="detail-list">
              <TextSetting
                id="chore-detail-first-step"
                label="First step"
                hint="The first move, small enough to start on a hard day"
                value={chore.firstStep ?? ""}
                placeholder="Open the dishwasher"
                maxLength={100}
                disabled={busy}
                onSave={(firstStep) => patch({ firstStep: firstStep || null })}
              />
              <DetailRow label="Who does it">
                <div>
                  <WhoPicker
                    label={`Who does "${chore.title}"`}
                    value={
                      chore.together?.people ??
                      (chore.assigneeId === null ? [] : [chore.assigneeId])
                    }
                    owner={
                      chore.whoDoes === "owner"
                        ? userById(areas.find((a) => a.id === chore.areaId)?.ownerId ?? null)
                        : undefined
                    }
                    onChange={changeWho}
                    disabled={busy}
                  />
                  {chore.whoDoes !== "owner" && (
                    <p className="muted small">
                      {chore.whoDoes === "turns"
                        ? "It takes turns now. Pick someone to end that."
                        : "It's for whoever gets to it. Pick someone to end that."}
                    </p>
                  )}
                </div>
              </DetailRow>
              <DetailRow label="Area">
                <select
                  id="chore-detail-area"
                  aria-label={`Area for "${chore.title}"`}
                  value={chore.areaId ?? ""}
                  onChange={(e) =>
                    patch({ areaId: e.target.value === "" ? null : Number(e.target.value) })
                  }
                  disabled={busy}
                >
                  <option value="">No area</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </DetailRow>
              <DetailRow label="How often">
                <HowOftenSelect
                  id={`how-often-${chore.id}`}
                  label={`How often "${chore.title}" repeats`}
                  value={chore}
                  onChange={(value: HowOftenValue) => patch({ ...value })}
                  disabled={busy}
                />
                {!isTask(chore) && (
                  <button
                    type="button"
                    className={`pill${chore.flexible ? " on" : ""}`}
                    aria-pressed={chore.flexible}
                    onClick={() => patch({ flexible: !chore.flexible })}
                    disabled={busy}
                    title="Fine a little late. Shows fresh, soon or due, never overdue."
                  >
                    Flexible
                  </button>
                )}
              </DetailRow>
              <DetailRow
                label="When"
                hint={
                  isTask(chore)
                    ? "The day it first shows, and the day it's due by"
                    : "All the time, or only part of it"
                }
              >
                {plan ? (
                  <PlanTaskWhen
                    chore={chore}
                    plan={plan}
                    disabled={busy}
                    onSave={(days) =>
                      saveDays(
                        days,
                        days.dueOffset === null
                          ? (days.dueOn ?? null)
                          : addDays(plan.eventOn, days.dueOffset),
                      )
                    }
                  />
                ) : (
                  <WhenSetting
                    chore={chore}
                    disabled={busy}
                    onSave={(dates) => saveDays({ ...dates }, dates.dueOn)}
                  />
                )}
              </DetailRow>
              {isTask(chore) && (chore.plan !== null || plans.length > 0) && (
                <DetailRow label="Plan" hint="What it gets ready for">
                  <select
                    id="chore-detail-plan"
                    aria-label={`Plan for "${chore.title}"`}
                    value={chore.plan?.id ?? ""}
                    onChange={(e) =>
                      patch({ planId: e.target.value === "" ? null : Number(e.target.value) })
                    }
                    disabled={busy}
                  >
                    <option value="">No plan</option>
                    {plans
                      .filter((p) => p.closedAt === null || p.id === chore.plan?.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </DetailRow>
              )}
              <DetailRow label="Energy">
                <select
                  id="chore-detail-energy"
                  aria-label={`Energy for "${chore.title}"`}
                  value={chore.energy}
                  onChange={(e) => patch({ energy: e.target.value as Energy })}
                  disabled={busy}
                >
                  {ENERGIES.map((level) => (
                    <option key={level} value={level}>
                      {ENERGY_LABEL[level]}
                    </option>
                  ))}
                </select>
              </DetailRow>
              <DetailRow label="Tags" hint="Minimum is what counts as done on a hard day">
                <TagPicker
                  tags={tags ?? []}
                  value={tagIds}
                  onChange={(next) => patch({ tagIds: next })}
                  onNew={() => setAddingTag(true)}
                  disabled={busy}
                />
              </DetailRow>
              {/* Once Cody has learned the time, a guess no longer shows, so there is nothing to edit. */}
              {chore.estimateSource === "learned" ? (
                <DetailRow
                  label="How long"
                  hint="The middle of the last 5 times someone started it and finished"
                >
                  <span>{estimate}</span>
                </DetailRow>
              ) : (
                <TextSetting
                  id="chore-detail-estimate"
                  label="How long, in minutes"
                  hint="Your guess, until Cody learns the real time after 3 finished starts"
                  value={
                    chore.typedEstimateMinutes === null ? "" : String(chore.typedEstimateMinutes)
                  }
                  placeholder="Minutes"
                  numeric
                  disabled={busy}
                  onSave={(minutes) => {
                    const typed = Number.parseInt(minutes, 10);
                    return patch({ typedEstimateMinutes: Number.isNaN(typed) ? null : typed });
                  }}
                />
              )}
            </div>
          </Card>

          <MadeNote kind="chore" item={chore} />
          <RecentChanges entity="chore" id={chore.id} />

          <div>
            <button type="button" className="secondary danger" onClick={remove} disabled={busy}>
              Remove this {kindOf(chore)}
            </button>
          </div>
        </div>
      </div>
      {asking && (
        <MoveWaiting
          moves={asking.moves}
          onPick={(moveWaiting) => patch({ ...asking.body, moveWaiting })}
          onClose={() => setAsking(null)}
        />
      )}
      {addingTag && (
        <NewTagSheet
          tags={tags ?? []}
          onClose={() => setAddingTag(false)}
          onCreated={(tag) => patch({ tagIds: [...tagIds, tag.id] })}
        />
      )}
    </Page>
  );
}

/** One labelled setting on a details page. */
export function DetailRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="detail-row">
      <div className="detail-label">
        <span className="detail-name">{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </div>
      <div className="detail-control">{children}</div>
    </div>
  );
}

/**
 * A text setting that saves when the person presses Save. Save shows only
 * once the text differs from what is saved, so an unchanged field stays quiet.
 */
export function TextSetting({
  id,
  label,
  hint,
  value,
  placeholder,
  maxLength,
  required = false,
  numeric = false,
  multiline = false,
  disabled,
  onSave,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  numeric?: boolean;
  multiline?: boolean;
  disabled?: boolean;
  /** Resolves true once saved. On false the draft stays, so nothing is lost. */
  onSave: (value: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  const changed = draft !== null && draft.trim() !== value;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!changed) return;
    if (await onSave(text.trim())) setDraft(null);
  }

  const field = multiline ? (
    <textarea
      id={id}
      className="plain-text"
      value={text}
      onChange={(e) => setDraft(e.target.value)}
      placeholder={placeholder}
      maxLength={maxLength}
      rows={3}
    />
  ) : (
    <input
      id={id}
      value={text}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
      placeholder={placeholder}
      maxLength={maxLength}
      required={required}
      {...(numeric
        ? { type: "number", inputMode: "numeric" as const, min: 1, max: TYPED_MAX }
        : {})}
    />
  );

  return (
    <form className="detail-row detail-text" onSubmit={save}>
      <label className="detail-label" htmlFor={id}>
        <span className="detail-name">{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </label>
      <div className="detail-control">
        {field}
        {changed && (
          <>
            <button type="submit" className="primary" disabled={disabled}>
              Save
            </button>
            <button type="button" className="ghost small" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </>
        )}
      </div>
    </form>
  );
}
