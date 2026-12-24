"use client";

import { useRef, useState } from "react";
import { whatsappUrl } from "@/lib/nudge";
import { Sheet } from "./Sheet";

/** Copies text, and says so on the button. Selects it for copying by hand if the browser refuses. */
function useCopy() {
  const [state, setState] = useState<"" | "done" | "failed">("");
  async function copy(text: string, field?: HTMLTextAreaElement | HTMLInputElement | null) {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      field?.focus();
      field?.select();
      setState("failed");
    }
  }
  return { state, copy };
}

/** A button that opens a ready-written message to edit, send on WhatsApp or copy. */
export function MessageButton({ label, title, message, quiet, link }: {
  label: string; title: string; message: string; quiet?: boolean; link?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={link ? "lk" : `btn ${quiet ? "alt" : ""}`} onClick={() => setOpen(true)}>{label}</button>
      {open ? <MessageSheet title={title} message={message} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function MessageSheet({ title, message, note, onClose }: { title: string; message: string; note?: string; onClose: () => void }) {
  const [text, setText] = useState(message);
  const field = useRef<HTMLTextAreaElement>(null);
  const { state, copy } = useCopy();
  return (
    <Sheet title={title} onClose={onClose}>
      {note ? <p>{note}</p> : null}
      <label className="f">
        <span className="lab">Your message</span>
        <textarea ref={field} className="inp" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <a className="btn wide" href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
      <button type="button" className="btn alt wide" onClick={() => copy(text, field.current)}>
        {state === "done" ? "Copied" : "Copy the message"}
      </button>
      <p role="status" className="hint">{state === "failed" ? "It wouldn't copy. The message is selected, so copy it yourself." : ""}</p>
      <button type="button" className="lk" onClick={onClose}>Close</button>
    </Sheet>
  );
}

export function CopyLink({ url }: { url: string }) {
  const field = useRef<HTMLInputElement>(null);
  const { state, copy } = useCopy();
  return (
    <div className="f">
      <label htmlFor="link">Or send the link yourself</label>
      <input ref={field} id="link" className="inp" readOnly value={url} onFocus={(e) => e.target.select()} />
      <p><button type="button" className="btn alt" onClick={() => copy(url, field.current)}>{state === "done" ? "Copied" : "Copy the link"}</button></p>
      <p role="status" className="hint">{state === "failed" ? "It wouldn't copy. The link is selected, so copy it yourself." : ""}</p>
    </div>
  );
}
