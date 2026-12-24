import Link from "next/link";
import type { Metadata } from "next";
import { Page, Shell } from "@/components/table/Shell";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Last Man Standing stores about you, who sees it and how to delete it.",
};

// Describes what the code actually stores. Update it whenever the schema or
// a third-party service changes.
const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "What we keep",
    body: "With an account: your name, email address and profile picture from when you sign in. As a guest: the name you typed and a scrambled copy of your PIN, which we can't read back. For everyone: the leagues you're in, your picks and your results. If you turn on reminders, the address your browser gives us to send them to. To slow down PIN guesses we keep temporary attempt counts using a scrambled version of your network address when available. We also keep a basic log of things like leagues being made and invite links being opened.",
  },
  {
    title: "Who sees it",
    body: "Anyone with a league's invite link sees its name and who's playing. The public winners' page names the winners. Only league members see the organiser's note. People in the league also see your picks once they've locked. The organiser sees whether your pick is in, but not what it is, and whether you're ticked off as paid. If they added you by hand, they put your picks in. Your email address isn't shown to other players, but if you haven't set a name we use the part before the @.",
  },
  {
    title: "Money",
    body: "We never take, hold or record payments. The paid tick is just a note for the organiser.",
  },
  {
    title: "Guessing PINs",
    body: "To stop people guessing PINs, we count tries for each name, and for each internet address in a scrambled form. The addresses go after a day and the names after a week.",
  },
  {
    title: "Who helps us run it",
    body: "Clerk handles sign-in, Vercel hosts the site, Neon stores the data and Resend sends the emails. Club crests load straight from football-data.org, so your browser contacts them when a crest is on screen.",
  },
  {
    title: "Cookies",
    body: "Sign-in cookies, including a separate one for each guest league, one to remember light or dark, and one for each league to remember which results you've watched. No adverts and no ad trackers.",
  },
  {
    title: "Getting your data, or deleting it",
    body: (
      <>
        With an account, use your <Link href="/account">account page</Link>. As a guest, tap your name at the top of your
        league. Deleting removes your name, email, picture, PIN and reminders. Your past picks stay, shown as
        &ldquo;Deleted player&rdquo;, so the results still add up for everyone else. If Clerk is unavailable, we keep your sign-in ID until Clerk confirms deletion.
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <Shell>
      <Page title="Privacy">
        {SECTIONS.map((s) => <section key={s.title} className="gap prose"><h2>{s.title}</h2><p style={{ marginTop: 8 }}>{s.body}</p></section>)}
      </Page>
    </Shell>
  );
}
