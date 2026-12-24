// The second step of a long talk with Cody: its questions, one at a time and in large
// type, so two people can read the phone on the table. Any can be skipped.
// The last screen lists the answers, because sending them costs money.

import { type FormEvent, useState } from "react";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { TALK_ANSWER_MAX } from "../../shared/talk.ts";
import { useDictation } from "../lib/dictation.ts";
import type { AskedQuestion, TalkSession } from "../lib/talkSession.ts";
import { Icon } from "./Icon.tsx";
import { Card, CodyButton, ErrorNote } from "./ui.tsx";

export function TalkQuestions({
  session,
  setQuestions,
  doneLabel,
  error,
  onDone,
  onBack,
  onStartOver,
}: {
  session: Pick<TalkSession, "questions" | "from" | "heard">;
  setQuestions: (questions: AskedQuestion[]) => void;
  /** The button that sends the answers. */
  doneLabel: string;
  error: string | null;
  onDone: () => void;
  /** Back to talking. The answers so far stay. */
  onBack: () => void;
  onStartOver: () => void;
}) {
  const { questions, from } = session;
  const next = questions.findIndex((q, i) => i >= from && q.answer === undefined);
  // A question someone tapped to change. Null follows the first one without an answer.
  const [open, setOpen] = useState<number | null>(null);
  const at = open ?? next;

  function answer(value: string | null) {
    setQuestions(questions.map((q, i) => (i === at ? { ...q, answer: value } : q)));
    setOpen(null);
  }

  const asked = questions[at];
  return (
    <div className="grid two">
      {asked ? (
        <OneQuestion
          key={at}
          question={asked.question}
          options={asked.options}
          before={asked.answer ?? ""}
          place={`Question ${at - from + 1} of ${questions.length - from}`}
          onAnswer={answer}
          onPrevious={at > from ? () => setOpen(at - 1) : null}
        />
      ) : (
        <Card title="Your answers">
          <ul className="rows">
            {questions.slice(from).map((q, i) => (
              <li key={q.question} className="reset-answer">
                <div>
                  <span className="muted small">{q.question}</span>
                  <strong>{q.answer ?? "Skipped"}</strong>
                </div>
                <button
                  type="button"
                  className="ghost small"
                  onClick={() => setOpen(from + i)}
                  aria-label={`Change your answer to: ${q.question}`}
                >
                  Change
                </button>
              </li>
            ))}
          </ul>
          <ErrorNote error={error} />
          <div className="button-row">
            <CodyButton label={doneLabel} onClick={onDone}>
              {doneLabel}
            </CodyButton>
          </div>
        </Card>
      )}
      <Card title="What Cody heard">
        <ul className="reset-heard">
          {session.heard.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="button-row">
          <button type="button" className="ghost" onClick={onBack}>
            Back to talking
          </button>
          <button type="button" className="ghost" onClick={onStartOver}>
            Start over
          </button>
        </div>
      </Card>
    </div>
  );
}

function OneQuestion({
  question,
  options,
  before,
  place,
  onAnswer,
  onPrevious,
}: {
  question: string;
  options: string[];
  /** The answer they gave already, if any. */
  before: string;
  place: string;
  onAnswer: (answer: string | null) => void;
  onPrevious: (() => void) | null;
}) {
  const [text, setText] = useState(options.includes(before) ? "" : before);
  const [secret, setSecret] = useState(false);
  const dictation = useDictation(setText);

  function submit(event: FormEvent) {
    event.preventDefault();
    dictation.stop();
    const typed = text.trim();
    if (!typed) return;
    if (scanForNeverStore(typed).length > 0) {
      setSecret(true);
      return;
    }
    onAnswer(typed);
  }

  return (
    <Card>
      <div className="reset-ask">
        <p className="muted small">{place}</p>
        <h2 className="reset-question">{question}</h2>
        {options.length > 0 && (
          <div className="reset-options">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                className={`secondary${option === before ? " on" : ""}`}
                onClick={() => onAnswer(option)}
              >
                {option}
              </button>
            ))}
          </div>
        )}
        <form className="reset-typed" onSubmit={submit}>
          <input
            id="reset-answer"
            aria-label={options.length > 0 ? "Another answer" : "Your answer"}
            placeholder={options.length > 0 ? "Something else" : "Your answer"}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSecret(false);
            }}
            maxLength={TALK_ANSWER_MAX}
            autoComplete="off"
          />
          {dictation.supported && (
            <button
              type="button"
              className={`ghost composer-icon${dictation.listening ? " listening" : ""}`}
              onClick={() => (dictation.listening ? dictation.stop() : dictation.start(text))}
              aria-label={dictation.listening ? "Stop listening" : "Say your answer"}
            >
              <Icon name={dictation.listening ? "stop" : "mic"} />
            </button>
          )}
          {text.trim() !== "" && (
            <button type="submit" className="primary">
              Answer
            </button>
          )}
        </form>
        <ErrorNote
          error={
            secret
              ? "That looks like a password or a number Cody never stores. Say it another way."
              : dictation.error
          }
        />
        <div className="button-row">
          <button type="button" className="ghost" onClick={() => onAnswer(null)}>
            Skip this one
          </button>
          {onPrevious && (
            <button type="button" className="ghost" onClick={onPrevious}>
              Previous question
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
