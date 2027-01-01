import { useSearchParams } from "react-router";
import type { Note } from "../../shared/types.ts";
import { Page } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { CodysNotes } from "../notes/CodysNotes.tsx";
import { MyNotes } from "../notes/MyNotes.tsx";

/** Your own notes first, and on a second tab what Cody knows about everybody. */
export function NotesPage() {
  const { data, error } = useLoad(() => api<Note[]>("/notes"));
  // A link can open one note: /notes?note=5. It decides the tab too.
  const [params, setParams] = useSearchParams();
  const open = data?.find((n) => n.id === Number(params.get("note")));
  const codys = open ? open.ownerId === null : params.get("tab") === "cody";
  const tab = (label: string, pressed: boolean, to: Record<string, string>) => (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => !pressed && setParams(to, { replace: true })}
    >
      {label}
    </button>
  );
  return (
    <Page
      title="Notes"
      actions={
        <fieldset className="segmented" aria-label="Which notes">
          {tab("My notes", !codys, {})}
          {tab("What Cody knows", codys, { tab: "cody" })}
        </fieldset>
      }
    >
      {codys ? (
        <CodysNotes key={open?.id} notes={data?.filter((n) => n.ownerId === null)} error={error} />
      ) : (
        <MyNotes notes={data?.filter((n) => n.ownerId !== null)} error={error} />
      )}
    </Page>
  );
}
