import type { Metadata } from "next";
import Link from "next/link";
import { EXTRA_KEYS, EXTRAS, rulesFor, TRADITIONAL } from "@/lib/leagueRules";
import { Page, Shell } from "@/components/table/Shell";
import { RulesList } from "@/app/c/[id]/RulesList";

export const metadata: Metadata = { title: "How it works", description: "The rules of Last Man Standing, start to finish." };

export default function RulesPage() {
  return (
    <Shell>
      <Page title="How it works">
        <RulesList rules={rulesFor(TRADITIONAL)} />
        <h2 className="gap">Your own rules</h2>
        <p>Whoever runs the league can let teams be used again, or give everyone an extra to use when they like:</p>
        <ul className="prose">
          {EXTRA_KEYS.map((k) => <li key={k}><b>{EXTRAS[k].name}.</b> {EXTRAS[k].blurb}</li>)}
        </ul>
        <p className="gap"><Link className="btn alt" href="/">Back to the start</Link></p>
      </Page>
    </Shell>
  );
}
