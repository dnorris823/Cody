import { useEffect, useState } from "react";
import type { NoteAnswer } from "../../shared/notes.ts";
import { CodyButton, ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";

/** "Ask Cody" beside the search. The answer shows under it, or in the chat. */
export function useAskNotes(question: string) {
  const where = useCodyButtons();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<(NoteAnswer & { question: string }) | null>(null);
  // An emptied search takes its answer with it.
  useEffect(() => {
    if (!question) {
      setAnswer(null);
      setError(null);
    }
  }, [question]);

  async function ask(includeSensitive = false) {
    if (where === "chat") {
      openChat({ text: `Look in my notes: ${question}`, send: true });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = { question, includeSensitive };
      setAnswer({ ...(await send<NoteAnswer>("POST", "/notes/ask", body)), question });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const button = (
    <CodyButton
      kind="small"
      label="Ask Cody"
      disabled={busy || question.length < 3}
      onClick={() => void ask()}
    >
      {busy ? "Looking…" : "Ask Cody"}
    </CodyButton>
  );
  return { button, answer, error, ask, talk: where === "page", busy };
}

export function Answer({
  asked: { answer, error, ask, talk, busy },
  onOpen,
}: {
  asked: ReturnType<typeof useAskNotes>;
  onOpen: (id: number) => void;
}) {
  if (!answer) return <ErrorNote error={error} />;
  return (
    <section className="note-finds" aria-label="Cody's answer" aria-live="polite">
      <p>{answer.answer}</p>
      {answer.notes.length > 0 && (
        <p className="note-from">
          From{" "}
          {answer.notes.map((n) => (
            <button key={n.id} type="button" className="today-link" onClick={() => onOpen(n.id)}>
              {n.title}
            </button>
          ))}
        </p>
      )}
      <ErrorNote error={error} />
      <div className="button-row">
        {talk && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              openChat({
                text: `I asked my notes "${answer.question}" and you said: ${answer.answer}\n\n`,
                send: false,
              })
            }
          >
            Talk about it
          </button>
        )}
        {answer.leftOut > 0 && (
          <button
            type="button"
            className="today-link"
            disabled={busy}
            onClick={() => void ask(true)}
          >
            Look in{" "}
            {answer.leftOut === 1 ? "1 sensitive note" : `${answer.leftOut} sensitive notes`} too
          </button>
        )}
      </div>
    </section>
  );
}
