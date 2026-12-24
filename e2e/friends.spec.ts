import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

const invite = "/join/e2e-friends";
const note = "Meet at the back table";

function advance(step: "remind" | "deadline" | "resolve") {
  execFileSync(process.execPath, ["--import", "tsx", "e2e/week.ts", step], {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
  });
}

async function choose(page: Page, team: string) {
  await page.getByRole("button", { name: new RegExp(team) }).click();
  await page.getByRole("button", { name: `Pick ${team}` }).click();
  await expect(page.locator(".tick")).toContainText(team);
}

test("five friends join, recover a PIN, pick, lock, reveal and start another week", async ({ page: organiser, browser }) => {
  test.setTimeout(120_000);
  await signIn(organiser);
  const phone = async (width: number) => (await browser.newContext({
    viewport: { width, height: 844 }, isMobile: true, hasTouch: true, timezoneId: "America/Toronto",
  })).newPage();
  const [alex, jo, sam, lee, replacement] = await Promise.all([390, 390, 360, 412, 390].map(phone));
  try {
    await signIn(alex, "player");
    await alex.goto(invite);
    expect(await alex.content()).not.toContain(note);
    await alex.getByRole("button", { name: "I'm in" }).click();
    await alex.waitForURL(/\/pick$/);
    const league = alex.url().replace(/\/pick$/, "");

    for (const [page, name, pin] of [[jo, "Jo", "7391"], [sam, "Sam", "8253"], [lee, "Lee", "4816"]] as const) {
      await page.goto(invite);
      expect(await page.content()).not.toContain(note);
      await expect(page.getByRole("button", { name: "I'm in" })).toBeInViewport({ ratio: 1 });
      await page.getByLabel("Your name").fill(name);
      await page.getByLabel(/4-digit PIN/).fill(pin);
      await page.getByRole("button", { name: "I'm in" }).click();
      await page.getByRole("link", { name: "Pick a team" }).click();
      await page.waitForURL(/\/pick$/);
    }

    await organiser.goto(league + "/pick");
    await choose(organiser, "Rovers");
    await choose(jo, "Marsh End");
    await jo.goto(league + "/pick");
    await choose(jo, "Hilltop");
    await choose(sam, "Rovers");
    await lee.getByText(/Use an extra/).click();
    await lee.getByRole("radio", { name: /Sit one out/ }).check();
    await lee.getByRole("button", { name: "Sit out week 1" }).click();
    await expect(lee.locator(".tick")).toContainText("sitting this week out");
    await lee.reload();
    await expect(lee.locator(".tick")).toContainText("sitting this week out");
    await lee.goto(league + "/pick");
    await lee.getByRole("radio", { name: /No, just one team/ }).check();
    await choose(lee, "Rovers");
    await lee.goto(league + "/pick");
    await lee.getByText(/Use an extra/).click();
    await lee.getByRole("radio", { name: /Sit one out/ }).check();
    await lee.getByRole("button", { name: "Sit out week 1" }).click();
    await expect(lee.locator(".tick")).toContainText("sitting this week out");
    await organiser.goto(league);
    await expect(organiser.getByRole("heading", { name: "5 people in" })).toBeVisible();
    expect(await organiser.content()).not.toContain("Hilltop");
    await organiser.getByText(/A note from/).click();
    await expect(organiser.getByText(note)).toBeVisible();
    advance("remind");
    await choose(alex, "Marsh End");

    await organiser.goto(league + "/manage");
    await organiser.getByText(/forgotten their PIN/).click();
    await organiser.getByLabel("Who?").selectOption({ label: "Jo" });
    await organiser.getByRole("button", { name: "Make a link" }).click();
    const link = (await organiser.getByLabel("Your message").inputValue()).split("\n").at(-1)!;
    await replacement.goto(link);
    await replacement.getByLabel("New 4-digit PIN").fill("6419");
    await replacement.getByRole("button", { name: "Save and go in" }).click();
    await expect(replacement.locator(".tick")).toContainText("Hilltop");
    await jo.goto(league);
    await jo.waitForURL(/\/return\//);
    await jo.goto(link);
    await expect(jo.getByText("This link has run out")).toBeVisible();

    // Keep actual browser forms open while the first deadline passes.
    await sam.goto(league + "/pick");
    await sam.getByRole("button", { name: /Dockside/ }).click();
    await organiser.goto(league + "/manage");
    await organiser.getByText("Who can join").click();
    await organiser.getByRole("button", { name: "Take them out" }).click();
    advance("deadline");
    await organiser.getByRole("dialog").getByRole("button", { name: "Take them out" }).click();
    await expect(organiser.getByRole("alert").filter({ hasText: "before the first week" })).toBeVisible();
    await jo.goto(invite);
    await expect(jo.getByText("Joining has closed")).toBeVisible();
    expect(await jo.content()).not.toContain(note);
    await replacement.reload();
    await expect(replacement.locator(".tick")).toContainText("Results land here");
    await expect(replacement.locator(".list")).toContainText("Marsh End");
    advance("resolve");
    await organiser.goto(league);
    await expect(organiser.getByText("5 started week 1")).toBeVisible();
    expect(await organiser.content()).not.toContain("lost to");
    await organiser.getByRole("link", { name: "Show me week 1" }).click();
    await organiser.getByRole("button", { name: "Skip to the end" }).click();
    await expect(organiser.getByText("4 still standing")).toBeVisible();
    await expect(organiser.locator(".pl").filter({ hasText: "Alex" })).toContainText("Marsh End lost");
    await expect(organiser.getByRole("link", { name: "Pick for week 2" })).toBeVisible();

    const current = await sam.context().newPage();
    await current.goto(league + "/pick");
    await current.getByRole("button", { name: /Hilltop/ }).click();
    await current.getByRole("button", { name: "Pick Hilltop" }).click();
    await current.waitForURL(league);
    await sam.getByRole("button", { name: "Pick Dockside" }).click();
    await expect(sam.getByText(/This week is closed/)).toBeVisible();
    await current.goto(league + "/pick");
    await expect(current.getByRole("button", { name: "Stick with Hilltop" })).toBeVisible();
  } finally {
    await Promise.all([alex, jo, sam, lee, replacement].map((p) => p.context().close()));
  }
});
