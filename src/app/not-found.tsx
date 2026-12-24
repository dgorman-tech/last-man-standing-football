import Link from "next/link";
import { Page, Shell } from "@/components/table/Shell";

export default function NotFound() {
  return (
    <Shell bare>
      <Page title="We can't find that page">
        <p>The link may have been mistyped, or the league has been deleted.</p>
        <p className="gap"><Link className="btn" href="/">Go to the start</Link></p>
      </Page>
    </Shell>
  );
}
