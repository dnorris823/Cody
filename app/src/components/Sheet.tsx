// A pop-up for a form: a bottom sheet on a phone and a dialog on a desktop,
// from one <dialog>. The page keeps its place underneath.

import { type MouseEvent, type ReactNode, useEffect, useId, useRef } from "react";
import { nameSaved } from "../lib/naming.ts";
import { EditableTitle, type OnRenamed, type Rename } from "./EditableTitle.tsx";
import { Icon } from "./Icon.tsx";

export function Sheet({
  title,
  rename,
  onRenamed,
  onClose,
  side = false,
  children,
}: {
  title: string;
  /** For a sheet about one thing with a name: where a new name is saved. */
  rename?: Rename | undefined;
  onRenamed?: OnRenamed;
  onClose: () => void;
  /** On a computer it is a panel at the side, so the page stays in view. */
  side?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // True while React removes the dialog, so its own close() isn't a request.
  const unmounting = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    unmounting.current = false;
    const before = document.activeElement;
    if (el && !el.open) {
      el.showModal();
      // The browser picks the close button. React's autoFocus ran too early to help, while
      // the dialog was still closed. `data-first` marks the box to type in.
      el.querySelector<HTMLElement>("[data-first]")?.focus();
    }
    return () => {
      unmounting.current = true;
      el?.close();
      // React took the dialog out already, so the browser can't give the focus back itself.
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus({ preventScroll: true });
      }
    };
  }, []);

  // A tap outside the name saves it. If Cody refuses, the sheet stays with what was typed.
  const askToClose = () => void nameSaved().then((ok) => ok && onClose());

  // A tap on the backdrop lands on the dialog itself, outside its content.
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) askToClose();
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the dialog through onCancel
    <dialog
      ref={dialog}
      className={side ? "event-sheet side" : "event-sheet"}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        askToClose();
      }}
      // A browser may close the dialog without a cancel event, so follow its
      // close event too. Skip it while React removes the dialog.
      onClose={(e) => {
        if (!unmounting.current && !e.currentTarget.open) onClose();
      }}
      onClick={onBackdrop}
    >
      <div className="event-sheet-body">
        <header className="event-sheet-head">
          <div>
            {rename ? (
              <EditableTitle
                as="h2"
                id={titleId}
                title={title}
                rename={rename}
                onRenamed={onRenamed}
              />
            ) : (
              <h2 id={titleId}>{title}</h2>
            )}
          </div>
          <button
            type="button"
            className="ghost icon-button sheet-close"
            onClick={askToClose}
            aria-label="Close"
          >
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
