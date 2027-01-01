// What somebody typed in the note box and hasn't saved. It stays in this browser, so a call or a
// closed app loses nothing.

const key = (userId: number) => `cody.note-draft.${userId}`;

export const keptDraft = {
  read(userId: number): string {
    try {
      return localStorage.getItem(key(userId)) ?? "";
    } catch {
      return "";
    }
  },
  write(userId: number, text: string): void {
    try {
      if (text) localStorage.setItem(key(userId), text);
      else localStorage.removeItem(key(userId));
    } catch {
      // No storage. The words are still on the screen.
    }
  },
};
