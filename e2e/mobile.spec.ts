import { expect, test } from "@playwright/test";
import { openLeague, signIn } from "./helpers";

test("a shared phone shows the active player and one link per league", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/join/e2e-joining");
  const name = "Alexandra Montgomery";
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel(/4-digit PIN/).fill("7391");
  await page.getByRole("button", { name: "I'm in" }).click();
  await page.getByRole("link", { name: "Pick a team" }).click();
  await page.waitForURL(/\/pick$/);

  await signIn(page, "player");
  await page.reload();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(page.locator(".top .brand")).toBeInViewport({ ratio: 1 });
  await page.getByRole("link", { name }).tap();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await signIn(page, "organiser");
  await page.goto("/");
  const league = page.getByRole("link", { name: /The Red Lion/ });
  await expect(league).toHaveCount(1);
  await league.click();
  await expect(page.getByRole("link", { name: "You", exact: true })).toHaveAttribute("href", "/account");
});

test("club names fit their buttons and landscape players can tap the first fixture", async ({ page }) => {
  await signIn(page);
  await openLeague(page, "The Red Lion");
  await page.getByRole("link", { name: /My pick/ }).click();
  const first = page.locator(".tm").first();
  await expect(first).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  // Stress both sides without changing the shared season or saving a pick.
  await page.locator(".fx").first().locator(".n").evaluateAll((names) => {
    for (const name of names) name.textContent = "Wolverhampton Wanderers";
  });
  for (const width of [320, 360, 375, 390, 414, 448, 449, 768, 900, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await page.locator(".tm").evaluateAll((buttons) =>
      buttons.every((button) => {
        const bounds = button.getBoundingClientRect();
        const label = button.querySelector(".n")!.getBoundingClientRect();
        return label.left >= bounds.left && label.right <= bounds.right;
      }),
    ), `club names at ${width}px`).toBe(true);
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await first.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  })).toBe(true);
  await first.tap();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dock button")).toBeEnabled();
});

test("each deletion confirmation starts blank", async ({ page }) => {
  await signIn(page);
  await page.goto("/account");
  for (const close of ["cancel", "escape", "backdrop", "cancel"]) {
    await page.getByText("Delete my account", { exact: true }).click();
    const dialog = page.getByRole("dialog");
    const field = dialog.getByRole("textbox");
    await expect(field).toHaveValue("");
    await expect(dialog.getByText("Delete my account")).toBeDisabled();
    await field.fill("DELETE");
    if (close === "cancel") await dialog.getByText("No, keep it").click();
    if (close === "escape") await page.keyboard.press("Escape");
    if (close === "backdrop") await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  }
});

test("reminders recover from lookup failure and follow the player on a shared phone", async ({ page }) => {
  await page.addInitScript(() => {
    const sub = {
      endpoint: "https://fcm.googleapis.com/demo",
      toJSON: () => ({ keys: { p256dh: "demo", auth: "test" } }),
    };
    Object.defineProperty(navigator, "serviceWorker", { value: {
      register: async () => ({ pushManager: {
        subscribe: async () => sub,
        getSubscription: async () => {
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (!sessionStorage.checked) {
            sessionStorage.checked = "yes";
            throw new Error("offline");
          }
          return sub;
        },
      } }),
    } });
  });
  await signIn(page);
  await page.goto("/account");
  await expect(page.getByText("Checking reminders…")).toBeVisible();
  await page.getByText("Try again", { exact: true }).click();
  const toggle = page.getByRole("switch");
  await toggle.click();
  await expect(page.getByText("Reminders are on.")).toBeVisible();
  await signIn(page, "player");
  await page.reload();
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await signIn(page);
  await page.reload();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(page.getByText("Reminders are off.")).toBeVisible();
});

test("keyboard users can skip the header and see focus in dark mode", async ({ page }) => {
  await page.context().addCookies([{ name: "theme", value: "dark", url: "http://localhost:3100" }]);
  await page.goto("/rules");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.keyboard.press("Tab");
  const skip = page.getByText("Skip to the page");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
