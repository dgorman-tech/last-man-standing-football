import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

/** Sign in with a throwaway account from localClerk.mjs. */
export async function signIn(page: Page, account: "organiser" | "player" = "organiser"): Promise<void> {
  const { token, since } = JSON.parse(readFileSync(path.join(__dirname, ".auth", `${account}.json`), "utf8"));
  const url = "http://localhost:3100";
  await page.context().addCookies([{ name: "__session", value: token, url }, { name: "__client_uat", value: since, url }]);
}

/** Home, then into a league by name. */
export async function openLeague(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.waitForURL(/\/c\/[^/]+$/);
}
