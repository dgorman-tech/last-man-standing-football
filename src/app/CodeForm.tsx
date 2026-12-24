"use client";

import { startTransition, useActionState } from "react";
import { findLeagueAction } from "./actions";

export function CodeForm() {
  const [state, action, pending] = useActionState(findLeagueAction, null);
  return (
    <form className="stack" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <label className="f"><span className="lab">Code or link</span><input className="inp" name="code" required maxLength={300} autoCapitalize="none" autoCorrect="off" autoComplete="off" /></label>
      {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
      <button className="btn alt" disabled={pending}>Find the league</button>
    </form>
  );
}
