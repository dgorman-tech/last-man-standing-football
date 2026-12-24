"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hasPushSubscriptionAction, removePushSubscriptionAction, savePushSubscriptionAction } from "@/app/actions";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isPushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

const never = () => () => {};

/** Reminders on this phone. In a league, `competitionId` ties them to that player, guest or not. */
export function PushToggle(props: { competitionId?: string; playerId: string }) {
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return <p className="soft">Phone reminders aren’t set up here.</p>;
  return <DeviceSwitch key={JSON.stringify([props.playerId, props.competitionId])} {...props} />;
}

function DeviceSwitch({ competitionId }: { competitionId?: string }) {
  const supported = useSyncExternalStore<boolean | null>(never, isPushSupported, () => null);
  const [on, setOn] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!supported) return;
    let live = true;
    const request = ++revision.current;
    const timer = setTimeout(() => {
      if (live && revision.current === request) {
        revision.current++;
        setStatus("We couldn’t check your reminders.");
      }
    }, 10000);
    (async () => {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      const enabled = !!sub && await hasPushSubscriptionAction(sub.endpoint, competitionId);
      if (live && revision.current === request) setOn(enabled);
    })().catch(() => {
      if (live && revision.current === request) setStatus("We couldn’t check your reminders.");
    }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); live = false; };
  }, [supported, competitionId, attempt]);

  async function change(next: boolean) {
    revision.current++;
    setPending(true);
    setStatus("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (next) {
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "") as BufferSource,
        });
        const { keys } = sub.toJSON();
        const saved = await savePushSubscriptionAction({ endpoint: sub.endpoint, p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" }, competitionId);
        if (!saved) throw new Error("not saved");
      } else {
        // Leave the phone's own sign-up alone: another player on it may still want reminders.
        const sub = await reg.pushManager.getSubscription();
        if (sub) await removePushSubscriptionAction(sub.endpoint, competitionId);
      }
      setOn(next);
      setStatus(next ? "Reminders are on." : "Reminders are off.");
    } catch {
      setStatus(Notification.permission === "denied" ? "Your phone is blocking them. Allow notifications for this site in your settings." : "That didn't work. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (supported === false) {
    return <p className="soft">This browser can&apos;t do reminders. On an iPhone, add the app to your Home Screen first, then open it from there.</p>;
  }
  if (on === null) return (
    <div role="status">
      {status || "Checking reminders…"}
      {status && <button className="btn alt" onClick={() => { setStatus(""); setAttempt(attempt + 1); }}>Try again</button>}
    </div>
  );
  return (
    <>
      <label className="sw">
        <span>Remind me to pick<small>A message on this phone before the picks lock, if you haven&apos;t picked.</small></span>
        <input type="checkbox" role="switch" checked={on} disabled={pending || !supported} onChange={(e) => change(e.target.checked)} />
      </label>
      <p role="status" className="hint">{status}</p>
    </>
  );
}
