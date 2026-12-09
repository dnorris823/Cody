// Pick the model and thinking level for a chat (issue 170). A change applies
// from the next message on. Settings holds the default for a new chat.

import { CHAT_EFFORTS } from "../../shared/chatModels.ts";
import type { ChatChoice, ChatModelOption } from "../../shared/types.ts";
import { Sheet } from "./Sheet.tsx";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function ChatChoiceSheet({
  models,
  value,
  onChange,
  onClose,
}: {
  models: ChatModelOption[];
  value: ChatChoice;
  onChange: (choice: ChatChoice) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Model and thinking" onClose={onClose}>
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
                <span className="choice-cap">Up to {usd.format(m.capUsd)} an answer</span>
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
        This chat uses it from your next message. The default for new chats is in Settings.
      </p>
      <button type="button" className="primary" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
