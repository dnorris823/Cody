// What Cody is told: its own instructions, or a prompt somebody wrote. Then the length, the
// voice and the model.

import { useId, useState } from "react";
import {
  aboutRange,
  addedLines,
  BRIEF_EFFORTS,
  BRIEF_LENGTHS,
  type BriefForm,
  type BriefPage,
  briefCost,
  cardLines,
  codyInstructions,
  DEFAULT_BRIEF_EFFORT,
  EXAMPLE_PROMPTS,
  isOpenEnded,
  PROMPT_MAX,
} from "../../shared/briefs.ts";
import { CHAT_MODELS } from "../../shared/chatModels.ts";
import { CHAT_STYLES } from "../../shared/chatStyles.ts";
import type { BriefKind } from "../../shared/types.ts";
import { Card } from "../components/ui.tsx";

interface Props {
  kind: BriefKind;
  form: BriefForm;
  page: Pick<BriefPage, "voices" | "model">;
  change: (patch: Partial<BriefForm>) => void;
}

/** A person's own prompt says how long and in what voice, until they pick one here. */
const OWN = { length: null, voice: null } as const;

export function Prompt({ kind, form, page, change }: Props) {
  const id = useId();
  const [before, setBefore] = useState<string | null>(null);
  const own = form.prompt !== null;
  const swap = (prompt: string | null) => {
    if (own) setBefore(form.prompt);
    change({ prompt, ...OWN });
  };
  return (
    <Card
      title={<label htmlFor={id}>What Cody is told</label>}
      aside={
        own && (
          <button type="button" className="ghost small" onClick={() => swap(null)}>
            Back to Cody's
          </button>
        )
      }
    >
      <p className="muted small brief-whose">
        {own
          ? "Your own prompt, and all that Cody is told. If it doesn't say to stick to the facts, Cody may make things up."
          : "Cody's own instructions. Change them, and they are yours."}
      </p>
      <textarea
        id={id}
        className="plain-text brief-prompt"
        maxLength={PROMPT_MAX}
        value={form.prompt ?? codyInstructions(kind, form, page.voices)}
        onChange={(e) => change({ prompt: e.target.value, ...(own ? {} : OWN) })}
      />
      <Added form={form} voices={page.voices} />
      <CardWords kind={kind} form={form} />
      <div className="brief-start">
        <select
          aria-label="Start from an example"
          value=""
          onChange={(e) => {
            const example = EXAMPLE_PROMPTS.find((p) => p.name === e.target.value);
            if (example) swap(example.prompt);
          }}
        >
          <option value="">Start from an example</option>
          {EXAMPLE_PROMPTS.map(({ name }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        {before !== null && before !== form.prompt && (
          <button
            type="button"
            className="ghost"
            onClick={() => {
              swap(before);
              if (!own) setBefore(null);
            }}
          >
            Put mine back
          </button>
        )}
      </div>
    </Card>
  );
}

/** Nothing goes into a person's prompt without showing here. */
function Added({ form, voices }: { form: BriefForm; voices: BriefPage["voices"] }) {
  const lines = addedLines(form, voices);
  if (lines.length === 0) return null;
  return (
    <div className="brief-added">
      <b>Added after your prompt, because you picked it below</b>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

/** What comes after any prompt, so Cody can place the cards. It says so, and why. */
function CardWords({ kind, form }: { kind: BriefKind; form: BriefForm }) {
  const lines = cardLines(kind, form);
  if (lines.length === 0) return null;
  return (
    <details className="brief-added">
      <summary>Added after it, so Cody can place the cards</summary>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="muted">Pick Plain text under Look, and nothing is added.</p>
    </details>
  );
}

export function Sound({ form, page, change }: Omit<Props, "kind">) {
  const own = form.prompt !== null;
  const decides = own ? <option value="">My prompt decides</option> : null;
  const model = form.model ?? page.model;
  const effort = form.effort ?? DEFAULT_BRIEF_EFFORT;
  const picked = CHAT_MODELS.find((m) => m.value === model);
  const pick =
    <K extends keyof BriefForm>(key: K) =>
    (value: string) =>
      change({ [key]: value === "" ? null : value });
  return (
    <Card title="How it looks and sounds, and who writes it">
      <div className="brief-sound">
        <Pick label="Look" value={form.look ?? ""} onPick={pick("look")}>
          <option value="">With cards</option>
          <option value="plain">Plain text</option>
        </Pick>
        <Pick label="Length" value={form.length ?? (own ? "" : "usual")} onPick={pick("length")}>
          {decides}
          {BRIEF_LENGTHS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.words === null ? l.label : `${l.label}, ${l.words} words`}
            </option>
          ))}
        </Pick>
        <Pick label="Voice" value={form.voice ?? (own ? "" : "plain")} onPick={pick("voice")}>
          {decides}
          {CHAT_STYLES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Pick>
        <Pick label="Thinking" value={effort} onPick={pick("effort")}>
          {BRIEF_EFFORTS.map((e) => (
            <option key={e.value} value={e.value}>
              {e.label}
            </option>
          ))}
        </Pick>
        <Pick
          label="Model"
          className="brief-model"
          value={model}
          onPick={(value) => pick("model")(value === page.model ? "" : value)}
        >
          {CHAT_MODELS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}, {aboutRange(briefCost(form, m.value))}
            </option>
          ))}
        </Pick>
        <p className="muted small">
          {picked?.help} The price is for one brief.
          {isOpenEnded(form) && " It depends on how much Cody writes."}
        </p>
      </div>
    </Card>
  );
}

function Pick({
  label,
  value,
  onPick,
  className,
  children,
}: {
  label: string;
  className?: string;
  value: string;
  onPick: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className={className}>
      {label}
      <select value={value} onChange={(e) => onPick(e.target.value)}>
        {children}
      </select>
    </label>
  );
}
