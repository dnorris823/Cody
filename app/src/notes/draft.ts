// What somebody typed in the note box and hasn't saved. It stays in this browser, so a call or a
// closed app loses nothing.

/** "left" is the box for what you were in the middle of. */
type Box = "note" | "left";
const key = (userId: number, box: Box) =>
  box === "note" ? `cody.note-draft.${userId}` : `cody.left-off-draft.${userId}`;

export const keptDraft = {
  read(userId: number, box: Box = "note"): string {
    try {
      return localStorage.getItem(key(userId, box)) ?? "";
    } catch {
      return "";
    }
  },
  write(userId: number, text: string, box: Box = "note"): void {
    try {
      if (text) localStorage.setItem(key(userId, box), text);
      else localStorage.removeItem(key(userId, box));
    } catch {
      // No storage. The words are still on the screen.
    }
  },
};
