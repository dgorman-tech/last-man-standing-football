import type { Metadata } from "next";
import Link from "next/link";
import { isTraditional, rulesFor } from "@/lib/leagueRules";
import { currentEntrant } from "@/server/competitions/access";
import { leagueHeader } from "@/server/league/leagueHeader";
import { Page, Shell } from "@/components/table/Shell";
import { RulesList } from "../RulesList";

export const metadata: Metadata = { title: "The rules" };

export default async function LeagueRulesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [league, me] = [await leagueHeader(id), await currentEntrant(id)];
  return (
    <Shell>
      <Page title={`How ${league.name} works`}>
        <p className="soft">{isTraditional(league.rules) ? "Traditional rules, nothing changed." : "Traditional rules, with a few changes."}</p>
        <RulesList rules={rulesFor(league.rules)} changedAt={league.rulesChangedAt} />
        <p className="gap"><Link className="btn alt" href={me ? `/c/${id}` : `/join/${league.inviteCode}`}>Back to the league</Link></p>
      </Page>
    </Shell>
  );
}
