import { expect, test } from "@playwright/test";

test("a guest joins, picks, signs out and gets back in", async ({ page }) => {
  await page.goto("/join/e2e-joining");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "I'm in" })).toBeInViewport({ ratio: 1 });
  await page.getByText(/Who's playing/).click();
  await expect(page.getByText("Nia", { exact: true }).last()).toBeVisible();
  await page.getByLabel("Your name").fill("Nan");
  await page.getByLabel(/4-digit PIN/).fill("1234");
  await page.getByRole("button", { name: "I'm in" }).click();
  await expect(page.locator("p.err")).toBeVisible(); // too easy to guess
  await expect(page.getByLabel("Your name")).toHaveValue("Nan");

  await page.getByLabel(/4-digit PIN/).fill("7391");
  await page.getByRole("button", { name: "I'm in" }).click();
  await expect(page.getByText("7391")).toBeVisible();

  await page.getByRole("link", { name: "Pick a team" }).click();
  await page.getByRole("button", { name: /Dockside/ }).click();
  await page.getByRole("button", { name: "Pick Dockside" }).click();
  await expect(page.getByText(/You've picked Dockside/)).toBeVisible();

  await page.getByRole("link", { name: "Nan" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/return\//);
  await page.getByLabel(/Your name/).fill("nan");
  await page.getByLabel("Your PIN").fill("0007");
  await page.getByRole("button", { name: "Let me in" }).click();
  await expect(page.locator("p.err")).toBeVisible();
  await page.getByLabel("Your PIN").fill("7391");
  await page.getByRole("button", { name: "Let me in" }).click();
  await expect(page.getByText(/You've picked Dockside/)).toBeVisible();
});

test("a league that has started can't be joined", async ({ page }) => {
  await page.goto("/join/e2e-results");
  await expect(page.getByRole("heading", { name: "Joining has closed" })).toBeVisible();
});

test("a pasted invite link finds the league", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Code or link").fill("http://localhost:3100/join/e2e-joining?from=chat");
  await page.getByRole("button", { name: "Find the league" }).click();
  await expect(page.getByRole("heading", { name: "The Red Lion" })).toBeVisible();
});
