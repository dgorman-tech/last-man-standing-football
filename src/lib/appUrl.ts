// Absolute-URL helpers. Base comes from NEXT_PUBLIC_APP_URL; empty base
// yields a relative path (still works for same-origin links).
export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");
}

export function joinUrl(base: string, inviteCode: string): string {
  const trimmed = base.replace(/\/+$/, "");
  return `${trimmed}/join/${inviteCode}`;
}
