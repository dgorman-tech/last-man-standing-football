"use client";

import { useEffect } from "react";
import { unstable_isUnrecognizedActionError as isStalePage } from "next/navigation";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  // A page left open across a deploy sends form submits the new version doesn't
  // recognise, so nothing was saved and only a full reload can recover.
  const stale = isStalePage(error);
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="wrap page narrow stack">
      <h1>{stale ? "The app has just been updated." : "Something went wrong."}</h1>
      <p>{stale
        ? "This page was open from before the update, so your last change didn't save. Reload and do it once more."
        : "Anything you'd already saved is safe. Reload the page, and if it keeps happening, try again in a minute."}</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
    </main>
  );
}
