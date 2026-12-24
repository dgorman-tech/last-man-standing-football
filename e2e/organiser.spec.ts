import { expect, test } from "@playwright/test";
import { openLeague, signIn } from "./helpers";

test.beforeEach(({ page }) => signIn(page));

test("starts a league with their own rules and prints a poster", async ({ page }) => {
  await page.goto("/competitions/new");
  await page.getByLabel("What's it called?").fill("Lifeboat Cup");
  await page.getByLabel("Playing for anything?").fill("£5 each");
  await page.getByRole("radio", { name: /Your own/ }).check();
  await page.getByRole("switch", { name: /Teams can be used again/ }).check();
  await page.getByRole("button", { name: "Make the league" }).click();
  await expect(page.locator("p.err")).toContainText("money");
  await expect(page.getByLabel("What's it called?")).toHaveValue("Lifeboat Cup");

  await page.getByLabel("Playing for anything?").fill("The lifeboat");
  await page.getByRole("button", { name: "Make the league" }).click();
  await page.waitForURL(/\/invite$/);
  await expect(page.getByRole("img", { name: "QR code to join" })).toBeVisible();

  for (const [size, mm] of [["A5", 148], ["A4", 210], ["A3", 297], ["Letter", 216]] as const) {
    await page.getByRole("radio", { name: new RegExp(`^${size}`) }).check();
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g), size).toHaveLength(1);
    const width = Number(pdf.match(/MediaBox\s*\[\s*\S+\s+\S+\s+(\S+)/)![1]);
    expect(Math.abs((width / 72) * 25.4 - mm), size).toBeLessThan(1.5);
  }
});

test("ticks off who has paid, adds someone and picks for them", async ({ page }) => {
  await openLeague(page, "The Red Lion");
  await page.getByRole("link", { name: "Organise" }).click();
  const paid = page.getByRole("checkbox", { name: "Olly has paid" });
  const saved = page.waitForResponse((r) => r.request().method() === "POST");
  await paid.click();
  await saved;
  await page.reload();
  await expect(paid).toBeChecked();

  await page.getByText("Add someone without a phone").click();
  await page.getByLabel("Their name").fill("Grandad");
  await page.getByRole("button", { name: "Add them" }).click();
  const row = page.locator(".tl", { hasText: "Grandad" });
  await row.getByRole("link", { name: "Pick for them" }).click();
  await page.getByRole("button", { name: /Hilltop/ }).click();
  await page.getByRole("button", { name: "Pick Hilltop" }).click();
  await expect(row).toContainText("Picked");
});

test("results stay hidden until asked for", async ({ page }) => {
  await openLeague(page, "Office League");
  const show = page.getByRole("link", { name: "Show me week 1" });
  await expect(show).toBeVisible();
  // The whole page source, including the data React loads from. Not just what shows.
  expect(await page.content()).not.toMatch(/lost to|(?<!\w)(2-0|0-2)(?!\w)/);
  await show.click();
  await page.getByRole("button", { name: "Skip to the end" }).click();
  await expect(page.getByText("You're through.")).toBeVisible();
  await expect(page.getByText(/Marsh End lost to Rovers 0-2/).first()).toBeVisible();
});

test("account shows stats across leagues", async ({ page }) => {
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Your runs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Autumn Cup" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("the winner's page is public", async ({ page, browser }) => {
  await openLeague(page, "Autumn Cup");
  const stranger = await browser.newPage();
  await stranger.goto(`${page.url()}/champion`);
  await expect(stranger.getByRole("heading", { name: "Casey's the last one standing" })).toBeVisible();
  await stranger.close();
});
