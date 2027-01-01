// Where the result of a Cody button on a page shows. Each person picks.

export const CODY_BUTTONS = [
  { value: "page", label: "On the page, with a button to talk about it" },
  { value: "only", label: "Only on the page" },
  { value: "chat", label: "In the chat" },
];
export type CodyButtons = "page" | "only" | "chat";
export const DEFAULT_CODY_BUTTONS: CodyButtons = "page";
