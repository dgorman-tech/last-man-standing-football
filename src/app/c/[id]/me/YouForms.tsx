"use client";

import { useActionState, useState, useTransition } from "react";
import { notYouAction, removeMeAction, setDisplayNameAction } from "@/app/actions";
import { ExportButton } from "@/app/account/AccountDangerZone";
import { ConfirmSheet } from "@/components/table/Sheet";

export function NameForm({ id, name, max }: { id: string; name: string; max: number }) {
  const [state, action, pending] = useActionState(setDisplayNameAction.bind(null, id), null);
  return (
    <form className="stack" action={action}>
      <label className="f"><span className="lab">Name</span><input className="inp" name="displayName" required maxLength={max} defaultValue={name} autoComplete="nickname" /></label>
      <button className="btn alt" disabled={pending}>Save</button>
      <p role="status" className={state?.error ? "err" : ""}>{state?.error ?? state?.done ?? ""}</p>
    </form>
  );
}

export function NotYou({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="stack">
      <p>Sign out so someone else can use this phone. You&apos;ll need your name and PIN to get back in.</p>
      <button type="button" className="btn alt" disabled={pending} onClick={() => start(() => notYouAction(id))}>Sign out</button>
    </div>
  );
}

export function LeaveLeague({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="stack">
      <ExportButton competitionId={id} />
      <button type="button" className="btn danger" onClick={() => setAsking(true)}>Delete my name and PIN</button>
      {asking ? (
        <ConfirmSheet title="Delete your name and PIN?" confirm="Delete them" pending={pending} error={error}
          body="You won't be able to get back in. Your picks stay so the results still add up, shown as Deleted player. This can't be undone."
          onClose={() => setAsking(false)}
          onConfirm={() => start(async () => { const r = await removeMeAction(id); if (r?.error) setError(r.error); })} />
      ) : null}
    </div>
  );
}
