import Link from "next/link";
import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { Shell } from "@/components/table/Shell";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  if (process.env.NODE_ENV === "development" && process.env.LMS_GUEST_DEMO === "1") {
    return (
      <Shell bare>
        <div className="wrap page narrow stack">
          <h1>Playing the demo?</h1>
          <p>Account sign-in is off here. Try a name and a PIN instead.</p>
          <Link className="btn" href="/join/e2e-joining">Join The Red Lion</Link>
        </div>
      </Shell>
    );
  }
  return (
    <Shell bare>
      <div className="wrap page" style={{ display: "grid", justifyItems: "center" }}>
        <SignIn
          appearance={{
            variables: {
              colorPrimary: "#14213A",
              colorBackground: "light-dark(#FFFFFF, #182338)",
              colorForeground: "light-dark(#14213A, #EEF3F9)",
              colorMutedForeground: "light-dark(#4A5872, #A9B7CB)",
              colorInput: "light-dark(#FFFFFF, #182338)",
              colorInputForeground: "light-dark(#14213A, #EEF3F9)",
              borderRadius: "12px",
              fontFamily: "var(--font-onest)",
              fontSize: "1rem",
            },
            elements: { formButtonPrimary: { backgroundColor: "#FFD02E", color: "#14213A", minHeight: "48px", boxShadow: "inset 0 -4px 0 #EDBB0C" } },
          }}
        />
      </div>
    </Shell>
  );
}
