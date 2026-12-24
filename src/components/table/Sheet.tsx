"use client";

import { useEffect, useId, useRef } from "react";

/** A panel that slides up over the page. The browser's own dialog handles focus and Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="stack">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmSheet({ title, body, confirm, danger = true, pending, error, onClose, onConfirm }: {
  title: string; body: string; confirm: string; danger?: boolean; pending: boolean; error?: string | null;
  onClose: () => void; onConfirm: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{body}</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <button type="button" className="btn alt wide" onClick={onClose}>No, go back</button>
      <button type="button" className={`btn wide ${danger ? "danger" : ""}`} disabled={pending} onClick={onConfirm}>
        {pending ? "One moment" : confirm}
      </button>
    </Sheet>
  );
}
