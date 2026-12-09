// The list of a person's past chats, in a sheet from the chat header (issue 170).
//
// Search finds a chat by any word in its title or messages. Each row opens its
// chat. Its "more" button shows pin, rename and delete for that row only, so
// the list stays one line per chat on a phone.

import { type FormEvent, useEffect, useState } from "react";
import type { ChatConversation } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { chatTitle, chatWhen } from "../lib/chatTitle.ts";
import { Icon } from "./Icon.tsx";
import { Sheet } from "./Sheet.tsx";

/** Wait this long after the last key before searching. */
const SEARCH_DELAY_MS = 250;
const TITLE_MAX = 80;

export function PastChats({
  currentId,
  busy,
  onOpen,
  onChanged,
  onDeleted,
  onClose,
}: {
  /** The chat open in the panel, if it has been saved. */
  currentId: number | null;
  /** True while Cody answers. Delete waits until it finishes. */
  busy: boolean;
  onOpen: (chat: ChatConversation) => void;
  /** A chat was renamed or pinned. */
  onChanged: (chat: ChatConversation) => void;
  onDeleted: (id: number) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [chats, setChats] = useState<ChatConversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<{ id: number; title: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(draft.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    let stale = false;
    api<ChatConversation[]>(`/chat/conversations?${new URLSearchParams({ q: search })}`)
      .then((list) => {
        if (stale) return;
        setChats(list);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      stale = true;
    };
  }, [search]);

  /** Put a changed chat back in the list, keeping pinned chats first. */
  function replace(chat: ChatConversation) {
    setChats((list) =>
      (list ?? [])
        .map((c) => (c.id === chat.id ? chat : c))
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            b.updatedAt.localeCompare(a.updatedAt) ||
            b.id - a.id,
        ),
    );
    onChanged(chat);
  }

  async function change(id: number, body: { title?: string; pinned?: boolean }) {
    setSaving(true);
    setError(null);
    try {
      replace(await send<ChatConversation>("PATCH", `/chat/conversations/${id}`, body));
      setMenu(null);
      setRenaming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove(chat: ChatConversation) {
    if (!window.confirm(`Delete "${chatTitle(chat)}"? This can't be undone.`)) return;
    setSaving(true);
    setError(null);
    try {
      await send("DELETE", `/chat/conversations/${chat.id}`);
      setChats((list) => (list ?? []).filter((c) => c.id !== chat.id));
      setMenu(null);
      onDeleted(chat.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function rename(e: FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    const title = renaming.title.trim();
    if (title) void change(renaming.id, { title });
  }

  const pinned = (chats ?? []).filter((c) => c.pinned);
  const rest = (chats ?? []).filter((c) => !c.pinned);

  function row(chat: ChatConversation) {
    const open = menu === chat.id;
    if (renaming?.id === chat.id) {
      return (
        <li key={chat.id} className="chat-list-item">
          <form className="chat-rename" onSubmit={rename}>
            <input
              // biome-ignore lint/a11y/noAutofocus: the person just asked to rename this chat
              autoFocus
              aria-label="Chat title"
              value={renaming.title}
              maxLength={TITLE_MAX}
              onChange={(e) => setRenaming({ id: chat.id, title: e.target.value })}
            />
            <button type="submit" className="primary" disabled={saving || !renaming.title.trim()}>
              Save
            </button>
            <button type="button" className="ghost" onClick={() => setRenaming(null)}>
              Cancel
            </button>
          </form>
        </li>
      );
    }
    return (
      <li key={chat.id} className={`chat-list-item${chat.id === currentId ? " current" : ""}`}>
        <div className="chat-list-row">
          <button type="button" className="chat-list-open" onClick={() => onOpen(chat)}>
            <span className="chat-list-title">{chatTitle(chat)}</span>
            <span className="chat-list-when">{chatWhen(chat.updatedAt)}</span>
          </button>
          <button
            type="button"
            className="ghost icon-button"
            aria-label={`More for ${chatTitle(chat)}`}
            aria-expanded={open}
            onClick={() => setMenu(open ? null : chat.id)}
          >
            <Icon name="more" />
          </button>
        </div>
        {open && (
          <div className="chat-list-actions">
            <button
              type="button"
              className="secondary small"
              disabled={saving}
              onClick={() => change(chat.id, { pinned: !chat.pinned })}
            >
              {chat.pinned ? "Unpin" : "Pin"}
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={saving}
              onClick={() => {
                setMenu(null);
                setRenaming({ id: chat.id, title: chat.title ?? "" });
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="secondary small danger"
              disabled={saving || busy}
              title={busy ? "Wait for Cody to finish answering" : undefined}
              onClick={() => remove(chat)}
            >
              Delete
            </button>
          </div>
        )}
      </li>
    );
  }

  return (
    <Sheet title="Past chats" onClose={onClose}>
      <label className="chat-search">
        Find
        <input
          type="search"
          enterKeyHint="search"
          value={draft}
          maxLength={200}
          placeholder="Words in a chat, like dentist"
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      {chats === null && !error && <p className="chat-note">Loading…</p>}
      {chats?.length === 0 && (
        <p className="chat-note">{search ? `No chat mentions "${search}".` : "No chats yet."}</p>
      )}
      {pinned.length > 0 && (
        <section className="chat-list-group" aria-label="Pinned">
          <h3>Pinned</h3>
          <ul className="chat-list">{pinned.map(row)}</ul>
        </section>
      )}
      {rest.length > 0 && (
        <section className="chat-list-group" aria-label="Recent">
          {pinned.length > 0 && <h3>Recent</h3>}
          <ul className="chat-list">{rest.map(row)}</ul>
        </section>
      )}
    </Sheet>
  );
}
