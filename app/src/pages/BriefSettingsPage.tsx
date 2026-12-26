import { useState } from "react";
import { useSearchParams } from "react-router";
import { aboutCents, type BriefPage as BriefData, type BriefSample } from "../../shared/briefs.ts";
import type { BriefKind } from "../../shared/types.ts";
import { BriefText } from "../brief/BriefText.tsx";
import { type Draft, useDraft } from "../brief/draft.ts";
import { Parts } from "../brief/Parts.tsx";
import { Prompt, Sound } from "../brief/Prompt.tsx";
import { useSlow } from "../brief/useSlow.ts";
import { When } from "../brief/When.tsx";
import { useRoomy } from "../components/PageFrame.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Card, CodyButton, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send, sendUndoable } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import "../brief/brief.css";

/**
 * How your morning brief and your weekly brief are made: what is in them, what Cody is told,
 * and when they come. Only you see this page, and only you get what is on it.
 */
export function BriefSettingsPage() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api<BriefData>("/briefs/mine"));
  const [params, setParams] = useSearchParams();
  const kind: BriefKind = params.has("weekly") ? "weekly" : "morning";
  const tab = (value: BriefKind, label: string) => (
    <button
      type="button"
      aria-pressed={kind === value}
      onClick={() => setParams(value === "weekly" ? { weekly: "" } : {}, { replace: true })}
    >
      {label}
    </button>
  );
  return (
    <Page
      title="Customize"
      back={{ to: `/brief?${kind}`, label: "Your brief" }}
      intro="Nobody else sees what you choose here."
      actions={
        <fieldset className="segmented" aria-label="Which brief">
          {tab("morning", "Morning")}
          {tab("weekly", "Weekly")}
        </fieldset>
      }
    >
      <ErrorNote error={error} />
      {data && <Choices key={`${me.id}-${kind}`} kind={kind} page={data} />}
    </Page>
  );
}

function Choices({ kind, page }: { kind: BriefKind; page: BriefData }) {
  const { me } = useSession();
  const roomy = useRoomy();
  const draft = useDraft(me.id, kind, page[kind]);
  const save = useSave(kind, draft);
  const sample = useSample(kind, draft, page);
  const { form } = draft;
  const change: Draft["change"] = (patch) => {
    save.forget();
    draft.change(patch);
  };
  const actions = <Actions page={page} draft={draft} save={save} sample={sample} />;
  return (
    <div className="brief-page">
      <div className="brief-choices">
        <div className="stack">
          <Parts kind={kind} form={form} model={form.model ?? page.model} change={change} />
          {roomy && <When kind={kind} form={form} family={page.family[kind]} change={change} />}
        </div>
        <div className="stack">
          <Prompt kind={kind} form={form} page={page} change={change} />
          {!roomy && <When kind={kind} form={form} family={page.family[kind]} change={change} />}
          <Sound form={form} page={page} change={change} />
        </div>
      </div>
      {roomy ? (
        <div className="brief-side">
          <Card title="A sample from your real day">
            {actions}
            <SampleText sample={sample} />
          </Card>
        </div>
      ) : (
        <>
          <div className="brief-dock">{actions}</div>
          {sample.open && (
            <Sheet title="A sample" onClose={sample.close}>
              <SampleText sample={sample} />
            </Sheet>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- saving

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

function useSave(kind: BriefKind, draft: Draft) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The history line of the last save. Undefined until there is one. */
  const [undoId, setUndoId] = useState<number | null>();
  const run = async (work: () => Promise<number | null | undefined>) => {
    setBusy(true);
    setError(null);
    try {
      setUndoId(await work());
      draft.settle();
      notifyChanged();
    } catch (e) {
      setError(said(e));
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    error,
    undoId,
    forget: () => {
      setUndoId(undefined);
      setError(null);
    },
    save: () =>
      run(async () => (await sendUndoable("PUT", `/briefs/${kind}/mine`, draft.form)).undoId),
    undo: () =>
      run(async () => {
        await send("POST", `/history/${undoId}/undo`);
        return undefined;
      }),
  };
}

function useSample(kind: BriefKind, draft: Draft, page: BriefData) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState<BriefSample | null>(null);
  /** The choices the sample is from, to say when they have changed. */
  const [from, setFrom] = useState<string | null>(null);
  const now = JSON.stringify(draft.form);
  const left = sample ? Math.min(sample.triesLeft, page.triesLeft) : page.triesLeft;
  return {
    busy,
    open,
    error,
    sample,
    left,
    stale: from !== null && from !== now,
    close: () => setOpen(false),
    ask: async () => {
      setBusy(true);
      setOpen(true);
      setError(null);
      try {
        setSample(await send<BriefSample>("POST", `/briefs/${kind}/try`, draft.form));
        setFrom(now);
      } catch (e) {
        setError(said(e));
      } finally {
        setBusy(false);
      }
    },
  };
}
type Save = ReturnType<typeof useSave>;
type Sample = ReturnType<typeof useSample>;

function Actions({
  page,
  draft,
  save,
  sample,
}: {
  page: BriefData;
  draft: Draft;
  save: Save;
  sample: Sample;
}) {
  const { changed, elsewhere } = draft;
  return (
    <div className="brief-actions">
      <p role="status">
        {save.undoId !== undefined && !changed ? (
          <>
            Saved.{" "}
            {save.undoId !== null && (
              <button type="button" className="today-link" disabled={save.busy} onClick={save.undo}>
                Undo
              </button>
            )}
          </>
        ) : changed ? (
          <>
            <b>Not saved yet.</b>{" "}
            {elsewhere ? "It was saved somewhere else since. " : "This device keeps it for you. "}
            <button type="button" className="today-link" disabled={save.busy} onClick={draft.drop}>
              Discard
            </button>
          </>
        ) : page.enabled ? (
          `${sample.left} ${sample.left === 1 ? "sample" : "samples"} left today.`
        ) : (
          "Cody can't write briefs until somebody gives it an Anthropic API key."
        )}
      </p>
      <div>
        <CodyButton
          label={sample.busy ? "Writing..." : "Try it"}
          disabled={sample.busy || !page.enabled || sample.left === 0}
          onClick={sample.ask}
        >
          {sample.busy ? "Writing..." : "Try it"}
        </CodyButton>
        <button
          type="button"
          className="primary"
          disabled={!changed || save.busy}
          onClick={save.save}
        >
          {save.busy ? "Saving..." : "Save"}
        </button>
      </div>
      <ErrorNote error={save.error} />
    </div>
  );
}

function SampleText({ sample: { busy, error, sample, left, stale } }: { sample: Sample }) {
  const slow = useSlow(busy);
  return (
    <div className="brief-sample" aria-live="polite" aria-busy={busy}>
      {busy ? (
        <p className="muted">
          {slow
            ? "Still writing. Topics from the web, no limit and more thinking take longer."
            : "Writing..."}
        </p>
      ) : (
        <>
          <ErrorNote error={error} />
          {sample && !error && (
            <>
              <BriefText
                brief={{ body: sample.text, blocks: sample.blocks, sources: sample.sources }}
                mode="still"
                narrow
                date={todayHere()}
              />
              <p className="muted small">
                {stale && "You changed something since. "}
                Nothing keeps this. It cost {aboutCents(sample.costUsd)}, and you have {left} more
                today.
              </p>
            </>
          )}
          {!sample && !error && (
            <p className="muted">
              Try it writes one from today with what is on the screen, saved or not.
            </p>
          )}
        </>
      )}
    </div>
  );
}
