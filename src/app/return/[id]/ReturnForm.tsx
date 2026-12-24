"use client";

import { startTransition, useActionState, useState } from "react";
import { returnAsGuestAction } from "@/app/actions";
import { PinField, SharedDevice } from "@/components/table/PinFields";

export function ReturnForm({ competitionId }: { competitionId: string }) {
  const [state, action, pending] = useActionState(returnAsGuestAction, null);
  const [pin, setPin] = useState("");
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="competitionId" value={competitionId} />
      <div className="f">
        <label htmlFor="name">Your name in the league</label>
        <input className="inp" id="name" name="name" required maxLength={40} autoComplete="nickname" />
      </div>
      <PinField label="Your PIN" value={pin} onChange={setPin} />
      <SharedDevice />
      {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={pending}>{pending ? "One moment…" : "Let me in"}</button>
    </form>
  );
}
