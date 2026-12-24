"use client";

import { useEffect, useRef, useState } from "react";
import type { TeamChip } from "@/server/league/leagueView";

// football-data.org's crest server drops the odd request, so a crest gets a few
// tries. After that, or if there is none, the club's short code stands in.
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 400;
const HOST = "https://crests.football-data.org/";

/** Crests are always loaded from the provider: never copied, proxied or altered. */
export function Crest({ team, alt = "" }: { team: Pick<TeamChip, "shortName" | "crestUrl">; alt?: string }) {
  const src = team.crestUrl?.startsWith(HOST) ? team.crestUrl : null;
  const [attempt, setAttempt] = useState(0);
  const [tracked, setTracked] = useState(src);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  if (src !== tracked) {
    setTracked(src);
    setAttempt(0);
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  if (!src || attempt >= MAX_ATTEMPTS) {
    return <span className="crest txt" role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>{team.shortName}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image would proxy the crest
    <img
      className="crest" alt={alt} width={36} height={36} decoding="async"
      src={attempt === 0 ? src : `${src}?retry=${attempt}`}
      onError={() => {
        if (attempt + 1 >= MAX_ATTEMPTS) setAttempt(MAX_ATTEMPTS);
        else timer.current = setTimeout(() => setAttempt((n) => n + 1), RETRY_DELAY_MS * (attempt + 1));
      }}
    />
  );
}
