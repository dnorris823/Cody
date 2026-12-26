// The parts of a brief, and the topics Cody looks up.

import { useId, useState } from "react";
import { FUN_KINDS, type FunKind } from "../../shared/briefBlocks.ts";
import {
  aboutCents,
  type BriefForm,
  extrasCost,
  IDEAS_LIKE_MAX,
  partsOf,
  TOPIC_MAX,
  TOPICS_MAX,
  topicsCost,
} from "../../shared/briefs.ts";
import type { ChatModelId } from "../../shared/chatModels.ts";
import type { BriefKind } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { Card } from "../components/ui.tsx";

interface Props {
  kind: BriefKind;
  /** The model that writes the brief, for the price of the ideas and the fun. */
  model: ChatModelId;
  form: BriefForm;
  change: (patch: Partial<BriefForm>) => void;
}

export function Parts({ kind, form, model, change }: Props) {
  const isOn = (part: string, usual: boolean) =>
    form.parts[part as keyof BriefForm["parts"]] ?? usual;
  return (
    <Card title="What is in it">
      <div className="brief-parts">
        {partsOf(kind).map(([part, def]) => (
          <label key={part}>
            <input
              type="checkbox"
              checked={isOn(part, def.on)}
              onChange={(e) => change({ parts: { ...form.parts, [part]: e.target.checked } })}
            />
            <span>
              {def.label}
              <small>{def.help}</small>
            </span>
          </label>
        ))}
      </div>
      {isOn("topics", false) && <Topics topics={form.topics} deep={form.deep} change={change} />}
      {(isOn("ideas", false) || isOn("fun", false)) && (
        <div className="brief-topics">
          {isOn("ideas", false) && <Ideas like={form.ideasLike} change={change} />}
          {isOn("fun", false) && <Fun picked={form.fun ?? "fact"} change={change} />}
          <p className="muted small">Adds {aboutCents(extrasCost(kind, form, model))}.</p>
        </div>
      )}
    </Card>
  );
}

type Change = Props["change"];

function Ideas({ like, change }: { like: string; change: Change }) {
  return (
    <label className="brief-likes">
      What kind of ideas do you like?
      <input
        type="text"
        value={like}
        maxLength={IDEAS_LIKE_MAX}
        placeholder="Such as cooking, or something outdoors"
        onChange={(e) => change({ ideasLike: e.target.value })}
      />
      <small>
        Cody gets these words, the weather and when the calendar is free. It never gets what is on
        the calendar or where home is.
      </small>
    </label>
  );
}

function Fun({ picked, change }: { picked: FunKind; change: Change }) {
  return (
    <label className="brief-likes">
      Something fun
      <select value={picked} onChange={(e) => change({ fun: e.target.value as FunKind })}>
        {FUN_KINDS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <small>
        {picked === "history"
          ? "It comes from a web search with only the date in it, and has a link."
          : picked === "joke"
            ? "Cody makes it up."
            : "It comes from Cody's memory, and Cody can get a fact wrong."}
      </small>
    </label>
  );
}

function Topics({
  topics,
  deep,
  change,
}: {
  topics: readonly string[];
  deep: boolean;
  change: (patch: Partial<BriefForm>) => void;
}) {
  const [typed, setTyped] = useState("");
  const id = useId();
  const full = topics.length >= TOPICS_MAX;
  const add = () => {
    const topic = typed.replace(/\s+/g, " ").trim();
    if (topic && !full && !topics.includes(topic)) change({ topics: [...topics, topic] });
    setTyped("");
  };
  return (
    <div className="brief-topics">
      {topics.length > 0 && (
        <ul>
          {topics.map((topic) => (
            <li key={topic}>
              <span>{topic}</span>
              <button
                type="button"
                aria-label={`Remove ${topic}`}
                onClick={() => change({ topics: topics.filter((t) => t !== topic) })}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <div className="brief-topic-add">
          <label htmlFor={id} className="sr-only">
            A topic to look up
          </label>
          <input
            id={id}
            type="text"
            value={typed}
            maxLength={TOPIC_MAX}
            placeholder="A topic, such as ferry news"
            onChange={(e) => setTyped(e.target.value)}
            // Save and Try it take it along, also when nobody pressed Add.
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
          <button type="button" className="ghost" onClick={add}>
            Add
          </button>
        </div>
      )}
      <label className="inline">
        <input
          type="checkbox"
          checked={deep}
          onChange={(e) => change({ deep: e.target.checked })}
        />
        A paragraph and up to 3 links for each
      </label>
      <p className="muted small">
        These words and today's date go to a web search, and nothing else. Leave out names and
        anything private.
        {topics.length > 0 &&
          ` Looking them up adds ${aboutCents(topicsCost(topics.length, deep))}.`}
      </p>
    </div>
  );
}
