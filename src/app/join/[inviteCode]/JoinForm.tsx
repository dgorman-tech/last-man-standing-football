"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { joinAsGuestAction, joinCompetitionAction } from "@/app/actions";
import type { JoiningState } from "@/server/competitions/joiningState";
import { PinField, SharedDevice } from "@/components/table/PinFields";

type Props = {
  inviteCode: string; competitionId: string; state: JoiningState; alreadyIn: boolean;
  account: { name: string | null } | null; guests: boolean;
};

/** Stays mounted after joining, so the PIN is still on screen when the page refreshes behind it. */
export function JoinForm(props: Props) {
  const { inviteCode, competitionId, state, alreadyIn, account, guests } = props;
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [guest, joinGuest, joining] = useActionState(joinAsGuestAction, null);
  const signIn = `/sign-in?redirect_url=${encodeURIComponent(`/join/${inviteCode}`)}`;
  const back = `/return/${competitionId}`;

  if (guest?.done) {
    return (
      <div className="stack" role="status">
        <h2>You&apos;re in, {name.trim()}</h2>
        <p>This is how you get back in on any phone. Take a screenshot.</p>
        <p className="note"><b>{name.trim()}</b><br /><span className="pinshow">{pin}</span></p>
        <Link className="btn wide" href={`/c/${competitionId}/pick`}>Pick a team</Link>
      </div>
    );
  }
  if (alreadyIn) {
    return <div className="stack"><h2>You&apos;re already in</h2><Link className="btn wide" href={`/c/${competitionId}`}>Go to the league</Link></div>;
  }
  if (state !== "open") {
    return (
      <div className="stack">
        <h2>Joining has closed</h2>
        <p>{state === "started" ? "This one has already kicked off." : "The organiser has closed joining. Ask them if you should be in."}</p>
        <p>Already playing? <Link href={back}>Get back in</Link></p>
      </div>
    );
  }
  if (account) return <AccountJoin inviteCode={inviteCode} name={account.name} />;
  if (!guests) {
    return <div className="stack"><h2>Want to play?</h2><Link className="btn wide" href={signIn}>Sign in to join</Link></div>;
  }
  return (
    <>
      {/* Submitted by hand so a refused form keeps what was typed. */}
      <form className="form join-form" aria-label="Join as a guest" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => joinGuest(data)); }}>
        <input type="hidden" name="inviteCode" value={inviteCode} />
        <div className="f">
          <label htmlFor="name">Your name</label>
          <input className="inp" id="name" name="name" required maxLength={20} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <PinField label="Make up a 4-digit PIN" hint="For signing back in. Don't use your bank PIN." value={pin} onChange={setPin} />
        <SharedDevice />
        {guest?.error ? <p className="err" role="alert">{guest.error}</p> : null}
        <button className="btn wide" disabled={joining}>{joining ? "Getting you in…" : "I'm in"}</button>
      </form>
      <div className="stack join-links">
        <p>Already playing? <Link className="lk" href={back}>Get back in</Link></p>
        <p>Got an account? <Link href={signIn}>Sign in instead</Link>, and your stats carry over from league to league.</p>
      </div>
    </>
  );
}

function AccountJoin({ inviteCode, name }: { inviteCode: string; name: string | null }) {
  const [state, action, pending] = useActionState(joinCompetitionAction, null);
  return (
    <form className="form" style={{ paddingTop: 0 }} action={action}>
      <h2>Want to play?</h2>
      <input type="hidden" name="inviteCode" value={inviteCode} />
      <div className="f">
        <label htmlFor="name">Your name in this league</label>
        <input className="inp" id="name" name="displayName" maxLength={30} autoComplete="nickname" defaultValue={name ?? ""} />
      </div>
      {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={pending}>{pending ? "Getting you in…" : "I'm in"}</button>
    </form>
  );
}
