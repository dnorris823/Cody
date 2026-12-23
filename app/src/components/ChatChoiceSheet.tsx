// Pick the model, thinking level and style for a chat (issue 170). The model
// and thinking apply to this chat from the next message on, and Settings holds
// the default for a new chat. The style is the person's own chatStyle setting,
// so a change here is the same as a change on the Settings page.

import { useState } from "react";
import { CHAT_EFFORTS } from "../../shared/chatModels.ts";
import { CHAT_STYLES, type ChatStyle } from "../../shared/chatStyles.ts";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { ChatChoice, ChatModelOption } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Sheet } from "./Sheet.tsx";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function ChatChoiceSheet({
  models,
  value,
  onChange,
  onClose,
  reset = false,
}: {
  models: ChatModelOption[];
  value: ChatChoice;
  onChange: (choice: ChatChoice) => void;
  onClose: () => void;
  /** For the Sunday reset, which has no style and runs in steps. */
  reset?: boolean;
}) {
  return (
    <Sheet title={reset ? "Model and thinking" : "Model, thinking and style"} onClose={onClose}>
      <fieldset className="choice-group">
        <legend>Model</legend>
        {models.map((m) => (
          <label key={m.value} className="choice-option">
            <input
              type="radio"
              name="chat-model"
              value={m.value}
              checked={value.model === m.value}
              onChange={() => onChange({ ...value, model: m.value })}
            />
            <span className="choice-text">
              <span className="choice-name">
                {m.label}
                <span className="choice-cap">
                  Up to {usd.format(m.capUsd)} {reset ? "a step" : "an answer"}
                </span>
              </span>
              <span className="choice-help">{m.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice-group">
        <legend>Thinking</legend>
        {CHAT_EFFORTS.map((e) => (
          <label key={e.value} className="choice-option">
            <input
              type="radio"
              name="chat-effort"
              value={e.value}
              checked={value.effort === e.value}
              onChange={() => onChange({ ...value, effort: e.value })}
            />
            <span className="choice-text">
              <span className="choice-name">{e.label}</span>
              <span className="choice-help">{e.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="chat-note">
        {reset
          ? "This is for this reset only. It starts on your usual chat model, which is in Settings."
          : "This chat uses the model and thinking from your next message. The default for new chats is in Settings."}
      </p>
      {!reset && <StylePicker />}
      <button type="button" className="primary" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

/** How Cody talks in chat. Saves the person's own setting at once. */
function StylePicker() {
  const { data } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  // What the person just picked, shown while the save goes through.
  const [picked, setPicked] = useState<ChatStyle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = data?.find((s) => s.key === "chatStyle")?.effective;
  const current = picked ?? saved;

  async function choose(style: ChatStyle) {
    setPicked(style);
    setError(null);
    try {
      await send("PUT", "/settings/chatStyle", { scope: "mine", value: style });
      notifyChanged();
    } catch (e) {
      setPicked(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <fieldset className="choice-group" disabled={data === undefined}>
        <legend>Style</legend>
        {CHAT_STYLES.map((s) => (
          <label key={s.value} className="choice-option">
            <input
              type="radio"
              name="chat-style"
              value={s.value}
              checked={current === s.value}
              onChange={() => choose(s.value)}
            />
            <span className="choice-text">
              <span className="choice-name">{s.label}</span>
              <span className="choice-help">{s.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <p className="chat-note">
        The style is for every chat of yours, from your next message. Only Cody's replies change.
        Chores and notes it saves stay plain.
      </p>
    </>
  );
}
