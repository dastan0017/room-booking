import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './icons';

type DialogProps = {
  title: string;
  onClose: () => void;
  /** While true the dialog cannot be dismissed, e.g. during a request. */
  busy?: boolean;
  children: ReactNode;
};

/**
 * A modal built on the native <dialog>. The browser provides the focus trap,
 * Escape handling, the inert background and focus return for free.
 *
 * It deliberately does not close on a backdrop click: a text selection that
 * ends outside the box would otherwise throw away what the user typed.
 */
export function Dialog({ title, onClose, busy = false, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // The browser focuses the first control, which is the close button.
    // Start on the control the content marks as the natural first step instead.
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Escape: route through React state instead of letting the element close itself.
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="dialog__header">
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Закрыть"
          onClick={onClose}
          disabled={busy}
        >
          <CloseIcon />
        </button>
      </header>
      {children}
    </dialog>
  );
}
