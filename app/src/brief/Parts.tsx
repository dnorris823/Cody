// The parts of a brief, and the topics Cody looks up.

import { useId, useState } from "react";
import {
  aboutCents,
  type BriefForm,
  partsOf,
  TOPIC_MAX,
  TOPICS_MAX,
  topicsCost,
} from "../../shared/briefs.ts";
import type { BriefKind } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { Card } from "../components/ui.tsx";

interface Props {
  kind: BriefKind;
  form: BriefForm;
  change: (patch: Partial<BriefForm>) => void;
}

export function Parts({ kind, form, change }: Props) {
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
      {isOn("topics", false) && <Topics topics={form.topics} change={change} />}
    </Card>
  );
}

function Topics({
  topics,
  change,
}: {
  topics: readonly string[];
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
      <p className="muted small">
        These words and today's date go to a web search, and nothing else. Leave out names and
        anything private.
        {topics.length > 0 && ` Looking them up adds ${aboutCents(topicsCost(topics.length))}.`}
      </p>
    </div>
  );
}
