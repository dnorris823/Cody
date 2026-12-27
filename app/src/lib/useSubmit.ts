import { useState } from "react";
import { notifyChanged } from "./api.ts";
import { nameSaved } from "./naming.ts";

/** Run a save from a form: busy while it runs, its error if it fails, and a reload if it works. */
export function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      // The form's own save closes the sheet. A name in it that Cody refused has to stay in view.
      if (!(await nameSaved())) return false;
      await action();
      notifyChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, submit };
}
