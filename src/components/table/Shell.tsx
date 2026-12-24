import Link from "next/link";
import { currentEntrant, getOptionalUser } from "@/server/competitions/access";
import { Figure } from "./Man";

const ICONS = {
  league: <><path d="M2 10h20" /><circle cx="8" cy="5" r="2.2" /><path d="M5.5 8.5h5v7h-5zM8 15.5V21M14 11.5h5v-3h-5zM16.5 11.5V17" /></>,
  pick: <path d="M8 4 3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3q-4 4-8 0z" />,
  manage: <path d="m3 6 2 2 3-4M3 14l2 2 3-4M12 6h9M12 14h9M12 20h9" />,
};

export type LeagueTabs = { id: string; current?: keyof typeof ICONS; isOrganiser: boolean; pickDue: boolean };

/** The frame round every page: logo, where you are, who you are. */
export async function Shell({ league, bare, children }: { league?: LeagueTabs; bare?: boolean; children: React.ReactNode }) {
  const user = bare ? null : await getOptionalUser();
  const player = league && !bare ? await currentEntrant(league.id) : null;
  const tabs = league && ([
    ["league", "League", `/c/${league.id}`],
    ["pick", "My pick", `/c/${league.id}/pick`],
    ...(league.isOrganiser ? [["manage", "Organise", `/c/${league.id}/manage`] as const] : []),
  ] as const);
  return (
    <div className={tabs ? "has-tabs" : undefined}>
      <a className="btn skip" href="#main">Skip to the page</a>
      <header className="top">
        <div className="wrap">
          <Link className="brand man you" style={{ width: "auto", padding: 0, flexDirection: "row" }} href="/">
            <Figure /><span>Last Man<br />Standing</span>
          </Link>
          {tabs ? (
            <nav className="tabs" aria-label="League">
              {tabs.map(([key, label, href]) => (
                <Link key={key} href={href} aria-current={league.current === key ? "page" : undefined}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[key]}</svg>
                  <span>{label}{key === "pick" && league.pickDue ? " (to do)" : ""}</span>
                </Link>
              ))}
            </nav>
          ) : null}
          {bare ? null : (
            <nav aria-label="You">
              {player?.guestNameKey != null ? <><Link href="/">Leagues</Link><Link className="who" href={`/c/${player.competitionId}/me`}>{player.displayName}</Link></>
                : user ? <><Link href="/">Leagues</Link><Link href="/account">You</Link></>
                : <Link href="/sign-in">Sign in</Link>}
            </nav>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
    </div>
  );
}

/** A plain page: one narrow column. */
export function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="wrap page narrow"><h1>{title}</h1>{children}</div>;
}
