"use client";

import { startTransition, useActionState, useState } from "react";
import { redeemReturnLinkAction } from "@/app/actions";
import { PinField, SharedDevice } from "@/components/table/PinFields";

export function NewPinForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(redeemReturnLinkAction, null);
  const [pin, setPin] = useState("");
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="token" value={token} />
      <PinField label="New 4-digit PIN" hint="Write it down or take a screenshot. Don't use your bank one." value={pin} onChange={setPin} />
      <SharedDevice />
      {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={pending}>{pending ? "One moment…" : "Save and go in"}</button>
    </form>
  );
}
