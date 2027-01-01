// Everything the chat with Cody knows and does (issues 28, 170 and 184). The
// panel is in ChatWidget.tsx, and its pieces are in ChatParts.tsx.

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import type { FeedbackDraft, FeedbackSent } from "../../shared/feedback.ts";
import type {
  ChatAttachment,
  ChatChoice,
  ChatConversation,
  ChatEvent,
  ChatMessage,
  ChatState,
  Plan,
  StepProposal,
} from "../../shared/types.ts";
import { useUploads } from "../components/ChatFiles.tsx";
import { pages } from "../pages/registry.tsx";
import { api, notifyChanged, send } from "./api.ts";
import { useOnline } from "./connection.ts";
import { deviceAt } from "./devicePlace.ts";
import { useDictation } from "./dictation.ts";
import { useChatRequest } from "./openChat.ts";
import { type PlanReview, startReview } from "./planReview.ts";
import { stream } from "./stream.ts";

const TOOL_LABEL: Record<string, string> = {
  list_chores: "Checking chores",
  list_areas: "Checking areas",
  list_tags: "Checking tags",
  add_chore: "Adding a chore",
  list_dinners: "Looking at the dinners",
  plan_dinner: "Planning a dinner",
  list_groceries: "Reading the grocery list",
  add_groceries: "Adding to the grocery list",
  change_groceries: "Changing the grocery list",
  complete_chore: "Marking it done",
  assign_chore: "Reassigning",
  describe_chore: "Writing a description",
  list_notes: "Reading notes",
  find_my_notes: "Looking in your notes",
  delete_note: "Removing a note",
  save_dinner: "Saving a dinner",
  delete_dinner: "Removing a dinner",
  set_foods_to_avoid: "Writing what you avoid",
  change_store: "Changing a store",
  delete_store: "Removing a store",
  change_tag: "Changing a tag",
  delete_tag: "Removing a tag",
  list_to_check: "Looking at what Cody made",
  keep_made: "Checking things off",
  delete_made: "Removing that",
  list_perks: "Looking at the perks",
  use_perk: "Getting your perk",
  change_perk: "Changing a perk",
  delete_perk: "Retiring a perk",
  list_settings: "Reading your settings",
  change_setting: "Changing a setting",
  read_usual_evenings: "Looking at your evenings",
  change_usual_evenings: "Changing your evenings",
  read_brief: "Reading your brief",
  read_brief_setup: "Looking at your brief",
  change_brief_setup: "Changing your brief",
  reset_agenda: "Getting the week ready",
  answer_waiting: "Settling that",
  finish_reset: "Saving the reset",
  change_chore: "Changing a chore",
  delete_chore: "Removing a chore",
  not_done: "Taking that back",
  set_wait: "Changing what waits",
  set_steps: "Writing the steps",
  tick_step: "Ticking a step",
  ask_for_hand: "Passing that on",
  time_chore: "Setting the clock",
  change_area: "Changing an area",
  read_pause: "Looking at the pause",
  pause_house: "Pausing the house",
  end_pause: "Ending the pause",
  list_plans: "Looking at the plans",
  change_plan: "Changing a plan",
  close_plan: "Closing a plan",
  delete_plan: "Removing a plan",
  save_plan_template: "Saving a template",
  change_plan_template: "Changing a template",
  delete_plan_template: "Removing a template",
  notes_today: "Looking in your notes",
  keep_note: "Keeping a note",
  read_note_photo: "Looking at a photo",
  take_suggestions: "Sorting a note",
  hold_changes: "Putting it on a card",
  add_note: "Saving a note",
  edit_note: "Updating a note",
  read_calendar: "Reading the calendar",
  find_events: "Searching the calendar",
  recent_history: "Checking history",
  break_down_chore: "Breaking it down",
  draft_plan: "Writing the list",
  draft_feedback: "Writing it up",
  list_feedback: "Looking at what was asked for",
  list_plan_templates: "Checking templates",
  read_guide: "Reading the guide",
  read_weather: "Checking the weather",
  WebSearch: "Searching the web",
};

let nextProposal = 0;

/** A plan Cody drafted in the chat, as the person has changed it. `saved` is set once they save. */
export interface PlanInChat {
  key: number;
  review: PlanReview;
  saved: Plan | null;
}

/** POST a message and yield each part of the answer as it arrives. */
function ask(
  text: string,
  page: string | null,
  conversationId: number | null,
  choice: ChatChoice | null,
  attachmentIds: number[],
  noteId: number | null,
): AsyncGenerator<ChatEvent | { type: "error"; error: string }> {
  return stream<ChatEvent>("/chat", {
    text,
    page,
    conversationId,
    ...choice,
    attachmentIds,
    noteId,
    device: deviceAt() ?? undefined,
  });
}

/** Something Cody changed, with its Undo. */
export interface DidInChat {
  key: number;
  undoId: number | null;
  says: string;
  undone: boolean;
}

/** Feedback in the chat: what Cody wrote, and what went out. */
export interface FeedbackInChat {
  key: number;
  draft: FeedbackDraft;
  pictures: ChatAttachment[];
  sent: FeedbackSent[] | null;
}

export type Chat = ReturnType<typeof useChat>;

export function useChat() {
  const online = useOnline();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ChatState | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Steps Cody proposed in this conversation, waiting for the person to save or dismiss.
  const [proposals, setProposals] = useState<Array<StepProposal & { key: number }>>([]);
  // Plans Cody drafted in this conversation. Each keeps its changes until it is saved.
  const [drafts, setDrafts] = useState<PlanInChat[]>([]);
  // What Cody changed with the last message, and what waits for a yes.
  const [did, setDid] = useState<DidInChat[]>([]);
  const [asks, setAsks] = useState<Array<{ id: string; says: string }>>([]);
  // Feedback about the app that Cody wrote up, until somebody sends it or drops it.
  const [feedback, setFeedback] = useState<FeedbackInChat[]>([]);
  const [openDraft, setOpenDraft] = useState<number | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showChoice, setShowChoice] = useState(false);
  // A model or thinking level picked for the next message. Null keeps what the
  // open chat ran on last, or the person's default for a new chat.
  const [picked, setPicked] = useState<ChatChoice | null>(null);
  // Opening the panel the first time loads the chat used last. After that the
  // panel keeps whatever chat the person moved to, including a new empty one.
  const loaded = useRef(false);
  // Counts each send and each switch of chat. A stream still open from an
  // earlier send, while Cody names its chat, must not touch a later view.
  const view = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const toInput = () => {
    input.current?.focus();
  };
  const busy = pending !== null;
  const uploads = useUploads();
  // The names of files on the message being sent, until it is saved.
  const [pendingFiles, setPendingFiles] = useState<string[]>([]);
  const dictation = useDictation(setDraft);

  useEffect(() => {
    if (!open) return;
    if (!loaded.current) {
      loaded.current = true;
      api<ChatState>("/chat")
        .then(setState)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    }
    input.current?.focus();
    // A sheet over the panel closes itself on Escape. Leave the panel open.
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !document.querySelector("dialog[open]") && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const page = pages.find((p) => p.path === location.pathname)?.title ?? null;
  // The Notes page keeps the open note in its address.
  const noteId =
    (location.pathname === "/notes" && Number(new URLSearchParams(location.search).get("note"))) ||
    null;
  const choice: ChatChoice | null =
    picked ??
    (state
      ? {
          model: state.conversation?.model ?? state.defaults.model,
          effort: state.conversation?.effort ?? state.defaults.effort,
        }
      : null);

  // A page opened the chat and said what it is about.
  const request = useChatRequest();
  const answered = useRef(0);
  const [aboutNote, setAboutNote] = useState<number | null>(null);
  useEffect(() => {
    if (!request || request.key === answered.current) return;
    setOpen(true);
    // The chat used last loads first, so the words go into that one.
    if (request.send && state === null) return;
    answered.current = request.key;
    setAboutNote(request.noteId ?? null);
    if (request.send && !busy) void submit(request.text, request.noteId ?? null);
    else setDraft(request.text);
  });

  async function submit(said = draft, note = aboutNote ?? noteId) {
    const text = said.trim();
    const attachmentIds = uploads.ids;
    if ((!text && attachmentIds.length === 0) || busy || uploads.uploading) return;
    dictation.stop();
    setDraft("");
    setError(null);
    setPending(text);
    setPendingFiles(uploads.items.flatMap((u) => (u.saved ? [u.saved.name] : [])));
    setReply("");
    setDid([]);
    let changed = false;
    let into = state?.conversation?.id ?? null;
    const mine = ++view.current;
    const current = () => view.current === mine;
    let sent = false;
    for await (const event of ask(text, page, into, choice, attachmentIds, note)) {
      if (event.type === "conversation") {
        // The message is saved, and its files now belong to it.
        if (!sent) {
          sent = true;
          uploads.clear();
        }
        const conversation = event.conversation;
        into = conversation.id;
        // The new chat this message started, or a new title for the open chat.
        setState((s) =>
          s && (s.conversation?.id === conversation.id || (current() && s.conversation === null))
            ? { ...s, conversation }
            : s,
        );
        continue;
      }
      if (!current()) continue;
      if (event.type === "text") {
        setWorking(null);
        setReply((r) => r + event.text);
      } else if (event.type === "tool") {
        setWorking(TOOL_LABEL[event.name] ?? "Working");
        if (!/^(list|read|find)_/.test(event.name)) changed = true;
      } else if (event.type === "steps") {
        const proposal = { ...event.proposal, key: nextProposal++ };
        setProposals((list) => [...list, proposal]);
      } else if (event.type === "plan") {
        const draft = { key: nextProposal++, review: startReview(event.draft, true), saved: null };
        setDrafts((list) => [...list, draft]);
      } else if (event.type === "did") {
        changed = true;
        setDid((list) => [...list, { ...event, key: nextProposal++, undone: false }]);
      } else if (event.type === "ask") {
        setAsks((list) => [...list, { id: event.id, says: event.says }]);
      } else if (event.type === "feedback") {
        const { draft, pictures } = event;
        setFeedback((list) => [...list, { key: nextProposal++, draft, pictures, sent: null }]);
      } else if (event.type === "done") {
        // Reload rather than trust the stream: the saved answer may differ.
        // The stream stays open a moment longer while Cody names a new chat.
        const saved =
          into === null
            ? null
            : await api<ChatState>(`/chat/conversations/${into}`).catch(() => null);
        if (!current()) continue;
        // The chat now remembers the choice, so the pick is no longer needed.
        if (saved) {
          setState(saved);
          setPicked(null);
        }
        setPending(null);
        setPendingFiles([]);
        setReply("");
        setWorking(null);
        if (changed) notifyChanged();
        changed = false;
        toInput();
      } else if (event.type === "error") {
        setError(event.error);
        setDraft(text);
      }
    }
    if (changed) notifyChanged();
    if (!current()) return;
    setPending(null);
    setPendingFiles([]);
    setReply("");
    setWorking(null);
  }

  /** Yes or no to everything on the card. The chat then says what came of it. */
  async function settle(yes: boolean) {
    const conversationId = state?.conversation?.id;
    if (conversationId === undefined || asks.length === 0) return;
    const ids = asks.map((a) => a.id);
    setError(null);
    try {
      const done = await send<{ did: Array<{ undoId: number | null; says: string }> }>(
        "POST",
        "/chat/changes",
        { ids, conversationId, yes },
      );
      setAsks([]);
      setDid(done.did.map((d) => ({ ...d, key: nextProposal++, undone: false })));
      setState(await api<ChatState>(`/chat/conversations/${conversationId}`));
      if (yes) notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function takeBack({ key, undoId }: DidInChat) {
    setError(null);
    try {
      await send("POST", `/history/${undoId}/undo`);
      setDid((list) => list.map((d) => (d.key === key ? { ...d, undone: true } : d)));
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  /** Files from the picker, a paste or a drop. */
  function attach(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []);
    if (list.length > 0) void uploads.add(list);
  }

  /** An empty chat. It is saved only once the first message is sent. */
  function startOver() {
    view.current++;
    setPicked(null);
    setProposals([]);
    setDrafts([]);
    setFeedback([]);
    setDid([]);
    setAsks([]);
    setAboutNote(null);
    setState((s) => (s ? { ...s, conversation: null, messages: [] } : s));
    setError(null);
    toInput();
  }

  async function openChat(chat: ChatConversation) {
    const mine = ++view.current;
    setShowPast(false);
    setPicked(null);
    setError(null);
    setProposals([]);
    setDrafts([]);
    setFeedback([]);
    setDid([]);
    setAsks([]);
    try {
      const opened = await api<ChatState>(`/chat/conversations/${chat.id}`);
      if (view.current === mine) setState(opened);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    toInput();
  }

  const messages: ChatMessage[] = state?.messages ?? [];
  const lastSaved = messages.at(-1);
  // Once the person's message is saved it is in the list. Don't show it twice.
  const showPending =
    pending !== null && !(lastSaved?.role === "user" && lastSaved.text === pending);

  return {
    online,
    open,
    setOpen,
    /** The open chat, the models and whether chat is set up. Null until it loads. */
    state,
    /** False once the server says it has no API key. */
    enabled: state?.enabled ?? false,
    conversation: state?.conversation ?? null,
    messages,
    /** A message is on its way or being answered. */
    busy,
    /** My message until it is saved, or null when it is already in the list. */
    pending: showPending ? pending : null,
    pendingFiles,
    /** The answer so far. */
    reply,
    /** What Cody is doing now, such as "Checking chores". */
    working,
    error,
    draft,
    setDraft,
    uploads,
    attach,
    dictation,
    submit,
    startOver,
    openChat,
    setConversation: (chat: ChatConversation) =>
      setState((s) => (s && s.conversation?.id === chat.id ? { ...s, conversation: chat } : s)),
    proposals,
    dropProposal: (key: number) => setProposals((list) => list.filter((x) => x.key !== key)),
    drafts,
    updateDraft: (key: number, change: (draft: PlanInChat) => PlanInChat) =>
      setDrafts((list) => list.map((x) => (x.key === key ? change(x) : x))),
    dropDraft: (key: number) => setDrafts((list) => list.filter((x) => x.key !== key)),
    did,
    takeBack,
    asks,
    dropAsk: (id: string) => setAsks((list) => list.filter((a) => a.id !== id)),
    settle,
    feedback,
    sentFeedback: (key: number, sent: FeedbackSent[]) =>
      setFeedback((list) => list.map((x) => (x.key === key ? { ...x, sent } : x))),
    openDraft,
    setOpenDraft,
    showPast,
    setShowPast,
    showChoice,
    setShowChoice,
    choice,
    setPicked,
    /** The message box. A panel puts it on its text area, and the hook moves the focus. */
    input,
  };
}
