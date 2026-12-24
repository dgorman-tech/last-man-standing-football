"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAccountAction, exportUserDataAction } from "@/app/actions";
import { Sheet } from "@/components/table/Sheet";

export function ExportButton({ competitionId }: { competitionId?: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button type="button" className="btn alt" disabled={pending} onClick={() => start(async () => {
        setFailed(false);
        try {
          const url = URL.createObjectURL(new Blob([await exportUserDataAction(competitionId)], { type: "application/json" }));
          Object.assign(document.createElement("a"), { href: url, download: "last-man-standing-data.json" }).click();
          URL.revokeObjectURL(url);
        } catch {
          setFailed(true);
        }
      })}>{pending ? "Getting it ready…" : "Download my data"}</button>
      {failed ? <p className="err" role="alert">That didn&apos;t work. Check your signal and try again.</p> : null}
    </>
  );
}

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="btn danger" disabled={pending} onClick={() => { setTyped(""); setFailed(false); setOpen(true); }}>Delete my account</button>
      {open ? (
        <Sheet title="Delete your account?" onClose={() => setOpen(false)}>
          <p>Your name, email and stats go for good. Past picks stay so other people&apos;s results still add up, shown as Deleted player.</p>
          <label className="f"><span className="lab">Type DELETE to go ahead</span><input className="inp" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
          {failed ? <p className="err" role="alert">That didn&apos;t work. Check your signal and try again.</p> : null}
          <button type="button" className="btn alt wide" onClick={() => setOpen(false)}>No, keep it</button>
          <button type="button" className="btn danger wide" disabled={typed.trim().toUpperCase() !== "DELETE" || pending} onClick={() => start(async () => {
            setFailed(false);
            try {
              await deleteAccountAction();
            } catch (error) {
              unstable_rethrow(error); // the redirect home on success
              setFailed(true);
            }
          })}>{pending ? "Deleting…" : "Delete my account"}</button>
        </Sheet>
      ) : null}
    </>
  );
}
