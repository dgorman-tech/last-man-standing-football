"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";
import { ConfirmSheet } from "@/components/table/Sheet";

export function SignOutButton() {
  const { signOut } = useClerk();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <>
      <button type="button" className="btn alt" onClick={() => setAsking(true)}>Sign out</button>
      {asking ? (
        <ConfirmSheet title="Sign out?" body="You can sign back in any time. Your picks and leagues stay put." confirm="Sign out" danger={false} pending={pending}
          onClose={() => setAsking(false)}
          onConfirm={() => { setPending(true); signOut({ redirectUrl: "/" }).catch(() => { setPending(false); setAsking(false); }); }} />
      ) : null}
    </>
  );
}
