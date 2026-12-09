// Files in the chat (issue 170): the uploads waiting in the composer, and the
// files on a sent message. A sent image shows as a thumbnail that opens full
// size. Any other file shows as a chip that saves it.

import { useCallback, useEffect, useRef, useState } from "react";
import { ATTACHMENTS_PER_MESSAGE, formatBytes, isImageType } from "../../shared/attachments.ts";
import type { ChatAttachment } from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { fileUrl, saveFile, shrinkImage, uploadFile } from "../lib/attachments.ts";
import { Icon } from "./Icon.tsx";
import { Sheet } from "./Sheet.tsx";

export interface Upload {
  key: number;
  name: string;
  /** A local preview of an image, from the file on this device. */
  preview: string | null;
  /** From 0 to 1 while it uploads. */
  progress: number;
  saved: ChatAttachment | null;
  error: string | null;
  cancel: () => void;
}

let nextKey = 0;

/** The files waiting to go with the next message. */
export function useUploads() {
  const [items, setItems] = useState<Upload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(items);
  latest.current = items;

  const patch = useCallback((key: number, change: Partial<Upload>) => {
    setItems((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));
  }, []);

  const add = useCallback(
    async (files: File[]) => {
      setError(null);
      const room = ATTACHMENTS_PER_MESSAGE - latest.current.length;
      if (files.length > room) {
        setError(`One message can carry ${ATTACHMENTS_PER_MESSAGE} files at most.`);
      }
      for (const original of files.slice(0, Math.max(0, room))) {
        const key = nextKey++;
        const isImage = original.type.startsWith("image/");
        setItems((list) => [
          ...list,
          {
            key,
            name: original.name || "file",
            preview: isImage ? URL.createObjectURL(original) : null,
            progress: 0,
            saved: null,
            error: null,
            cancel: () => {},
          },
        ]);
        const file = await shrinkImage(original);
        const { done, cancel } = uploadFile(file, file.name || original.name || "file", (p) =>
          patch(key, { progress: p }),
        );
        patch(key, { cancel });
        done
          .then((saved) => patch(key, { saved, progress: 1 }))
          .catch((e: unknown) => {
            const message = e instanceof Error ? e.message : String(e);
            if (message !== "Cancelled") patch(key, { error: message });
          });
      }
    },
    [patch],
  );

  const remove = useCallback((key: number) => {
    const item = latest.current.find((u) => u.key === key);
    if (!item) return;
    item.cancel();
    if (item.preview) URL.revokeObjectURL(item.preview);
    // An upload nobody sends is deleted by the server after a day anyway.
    if (item.saved) void send("DELETE", `/chat/attachments/${item.saved.id}`).catch(() => {});
    setItems((list) => list.filter((u) => u.key !== key));
  }, []);

  /** Forget the uploads once their message is saved. They now belong to it. */
  const clear = useCallback(() => {
    for (const u of latest.current) if (u.preview) URL.revokeObjectURL(u.preview);
    setItems([]);
    setError(null);
  }, []);

  useEffect(
    () => () => {
      for (const u of latest.current) if (u.preview) URL.revokeObjectURL(u.preview);
    },
    [],
  );

  return {
    items,
    error,
    add,
    remove,
    clear,
    ids: items.flatMap((u) => (u.saved ? [u.saved.id] : [])),
    uploading: items.some((u) => !u.saved && !u.error),
    failed: items.some((u) => u.error !== null),
  };
}

/** The uploads in the composer, each with a remove button. */
export function UploadChips({
  items,
  onRemove,
}: {
  items: Upload[];
  onRemove: (key: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="upload-list" aria-label="Files to send">
      {items.map((u) => (
        <li key={u.key} className={`upload${u.error ? " failed" : ""}`}>
          {u.preview ? (
            <img className="upload-thumb" src={u.preview} alt="" />
          ) : (
            <span className="upload-thumb file">
              <Icon name="notes" size={18} />
            </span>
          )}
          <span className="upload-text">
            <span className="upload-name">{u.name}</span>
            <span className="upload-state">
              {u.error ??
                (u.saved
                  ? formatBytes(u.saved.size)
                  : `Uploading ${Math.round(u.progress * 100)}%`)}
            </span>
          </span>
          <button
            type="button"
            className="ghost icon-button"
            onClick={() => onRemove(u.key)}
            aria-label={`Remove ${u.name}`}
          >
            <Icon name="close" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A thumbnail of a sent image, loaded with the person's identity. */
function Thumbnail({ file, onOpen }: { file: ChatAttachment; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let made: string | null = null;
    let stale = false;
    fileUrl(file.id)
      .then((u) => {
        made = u;
        if (stale) URL.revokeObjectURL(u);
        else setUrl(u);
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file.id]);
  if (failed) return <FileChip file={file} />;
  return (
    <button
      type="button"
      className="file-thumb"
      onClick={() => url && onOpen(url)}
      aria-label={`Open ${file.name}`}
    >
      {url ? <img src={url} alt={file.name} /> : <span className="file-thumb-wait" />}
    </button>
  );
}

function FileChip({ file }: { file: ChatAttachment }) {
  const [error, setError] = useState<string | null>(null);
  if (file.expired) {
    return (
      <span className="file-chip expired" title="Files are deleted after 30 days">
        <Icon name="notes" size={16} />
        <span className="file-chip-name">{file.name}</span>
        <span className="file-chip-size">deleted</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className="file-chip"
      onClick={() => saveFile(file.id, file.name).catch((e: Error) => setError(e.message))}
      title={error ?? `Save ${file.name}`}
    >
      <Icon name="notes" size={16} />
      <span className="file-chip-name">{file.name}</span>
      <span className="file-chip-size">{error ? "couldn't open" : formatBytes(file.size)}</span>
    </button>
  );
}

/** The files on a sent message. */
export function MessageFiles({ files }: { files: ChatAttachment[] }) {
  const [open, setOpen] = useState<{ file: ChatAttachment; url: string } | null>(null);
  if (files.length === 0) return null;
  return (
    <div className="message-files">
      {files.map((f) =>
        isImageType(f.type) && !f.expired ? (
          <Thumbnail key={f.id} file={f} onOpen={(url) => setOpen({ file: f, url })} />
        ) : (
          <FileChip key={f.id} file={f} />
        ),
      )}
      {open && (
        <Sheet title={open.file.name} onClose={() => setOpen(null)}>
          <img className="file-full" src={open.url} alt={open.file.name} />
          <a className="button-link" href={open.url} download={open.file.name}>
            Save to this device
          </a>
        </Sheet>
      )}
    </div>
  );
}
