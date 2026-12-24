"use client";

import { useState } from "react";

/** The PIN box, readable while typing: it's four digits, not a password, and people share phones. */
export function PinField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (pin: string) => void }) {
  return (
    <div className="f">
      <label htmlFor="pin">{label}</label>
      <input className="inp pin" id="pin" name="pin" inputMode="numeric" pattern="\d{4}" title="Four numbers" maxLength={4} required autoComplete="off"
        aria-describedby={hint ? "pin-hint" : undefined} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} />
      {hint ? <small id="pin-hint">{hint}</small> : null}
    </div>
  );
}

export function SharedDevice() {
  const [on, setOn] = useState(false);
  return (
    <label className="checks">
      <input type="checkbox" name="shared" checked={on} onChange={(e) => setOn(e.target.checked)} />
      <span>This isn&apos;t my phone<small className="hint" style={{ display: "block" }}>We&apos;ll sign you out in half an hour.</small></span>
    </label>
  );
}
