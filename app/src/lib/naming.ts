// A name can still be on its way when somebody taps Save or Close, because leaving the field
// is what saves it. So a form and a sheet wait for it here.

let saving: Promise<boolean> | null = null;

/** Keeps `save` as the name on its way until it is done. */
export function trackName(save: Promise<boolean>): void {
  saving = save;
  void save.finally(() => {
    if (saving === save) saving = null;
  });
}

/** Waits for a name on its way. False when it wasn't saved, so its field must stay on screen. */
export const nameSaved = (): Promise<boolean> => saving ?? Promise.resolve(true);

/** What a person typed, on one line. Null when there is nothing to save. */
export function newName(typed: string, was: string): string | null {
  const name = typed.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return name === "" || name === was ? null : name;
}
