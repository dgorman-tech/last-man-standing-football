import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, Onest } from "next/font/google";
import { cookies } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import { THEME_COOKIE_NAME, resolveThemePreference, themeHtmlClassName } from "@/lib/theme";
import { ManSymbol } from "@/components/table/Man";
import "./globals.css";
import { ServiceWorkerRegistration } from "./ServiceWorkerRegistration";

const dela = Dela_Gothic_One({ weight: "400", subsets: ["latin"], variable: "--font-dela" });
const onest = Onest({ subsets: ["latin"], variable: "--font-onest" });

const title = "Last Man Standing";
const description = "Everyone picks one team a week. Win and you stay up. Run one for the pub, the office or a good cause.";

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
  title: { default: title, template: `%s · ${title}` },
  description,
  openGraph: { title, description, type: "website", siteName: title },
  twitter: { card: "summary", title, description },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: { capable: true, title, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#A9D8EE" },
    { media: "(prefers-color-scheme: dark)", color: "#1D4A66" },
  ],
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = themeHtmlClassName(resolveThemePreference((await cookies()).get(THEME_COOKIE_NAME)?.value));
  const content = (
    <html lang="en" className={`${dela.variable} ${onest.variable} ${theme}`}>
      <body>
        <ServiceWorkerRegistration />
        <ManSymbol />
        {children}
      </body>
    </html>
  );
  // The guest demo has no hosted identity widget. Session guards still run.
  if (process.env.NODE_ENV === "development" && process.env.LMS_GUEST_DEMO === "1") return content;
  return <ClerkProvider>{content}</ClerkProvider>;
}
