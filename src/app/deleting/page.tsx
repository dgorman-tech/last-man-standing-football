import { SignOutButton } from "@/app/SignOutButton";

export default function Deleting() {
  return (
    <main className="wrap page narrow stack">
      <h1>Your details have gone</h1>
      <p>We’re still closing your sign-in account. We’ll keep trying. You can sign out now.</p>
      <SignOutButton />
    </main>
  );
}
