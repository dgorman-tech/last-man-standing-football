import { syncOnVisit } from "@/server/sync/syncOnVisit";

// Room for the background refresh that runs after the page is sent.
export const maxDuration = 60;

export default function CompetitionLayout({ children }: { children: React.ReactNode }) {
  syncOnVisit();
  return children;
}
