// Cody's questions for a new person. The answers become one note about them.

import { type FormEvent, useState } from "react";
import {
  ANSWER_MAX,
  type Answers,
  answered,
  QUESTIONS,
  type Question,
} from "../../shared/questionnaire.ts";
import type { Note } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { ErrorNote } from "./ui.tsx";

export function Questionnaire({ onSaved }: { onSaved: (note: Note) => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = answered(answers).length;

  const set = (id: string, value: string) => setAnswers((a) => ({ ...a, [id]: value }));

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const note = await send<Note>("POST", "/questionnaire", { answers });
      notifyChanged();
      onSaved(note);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <form className="form questionnaire" onSubmit={save}>
      <p className="muted small">
        Cody saves your answers as a note about you. Everyone in the family can read and change
        notes. Skip any question you like.
      </p>
      {QUESTIONS.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          value={answers[question.id] ?? ""}
          onChange={(value) => set(question.id, value)}
        />
      ))}
      <ErrorNote error={error} />
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy || count === 0}>
          Save answers
        </button>
        <span className="muted small">
          {count === 0
            ? "Answer any question to save."
            : `${count} of ${QUESTIONS.length} answered`}
        </span>
      </div>
    </form>
  );
}

function QuestionField({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `q-${question.id}`;
  if (question.choices) {
    return (
      <fieldset className="question">
        <legend>{question.ask}</legend>
        <span className="muted small">{question.why}</span>
        <div className="question-choices">
          {question.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              className={`pill${value === choice ? " on" : ""}`}
              aria-pressed={value === choice}
              // A second tap clears the answer.
              onClick={() => onChange(value === choice ? "" : choice)}
            >
              {choice}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <label htmlFor={id} className="question">
      {question.ask}
      <span className="muted small">{question.why}</span>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="question-answer"
        rows={2}
        maxLength={ANSWER_MAX}
        placeholder={question.placeholder}
      />
    </label>
  );
}
