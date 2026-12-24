import { headers } from "next/headers";
import { appBaseUrl } from "@/lib/appUrl";

/** This site's address, for links that leave the app. Falls back to the address being visited. */
export async function siteUrl(): Promise<string> {
  const configured = appBaseUrl();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") throw new Error("Set NEXT_PUBLIC_APP_URL before sharing links.");
  const h = await headers();
  const host = h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}` : "";
}
