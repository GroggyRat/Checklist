import { devices, expect, test } from "@playwright/test";
import { loginCleanerKey } from "../support/helpers";

// iPhone user agent and screen, run in Chromium (only the UA/viewport matter here).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType, ...iphone } = devices["iPhone 13"];

test.describe("on an iPhone", () => {
  test.use(iphone);

  test("login shows the Share → Add to Home Screen steps; Not now hides it and it stays hidden", async ({ page }) => {
    await page.goto("/login");
    const card = page.getByTestId("install-prompt");
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-mode", "ios");
    await expect(card).toContainText("Tap the Share button");
    await expect(card).toContainText("Add to Home Screen");
    await card.getByRole("button", { name: "Not now" }).click();
    await expect(card).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Hallmark EOD" })).toBeVisible();
    await expect(page.getByTestId("install-prompt")).toBeHidden();
  });

  test("cleaner Today screen shows the card and still fits the screen", async ({ page }) => {
    await loginCleanerKey(page, "one");
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect(page.getByTestId("install-prompt")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("hidden when already opened from the Home Screen", async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes("display-mode: standalone") ? ({ ...real(q), matches: true, media: q, addEventListener() {}, removeEventListener() {} } as MediaQueryList) : real(q);
    });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Hallmark EOD" })).toBeVisible();
    await expect(page.getByTestId("install-prompt")).toBeHidden();
  });
});

test("Chrome: the button opens the browser's install prompt", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Hallmark EOD" })).toBeVisible();
  // Desktop Chrome without an install offer: no card.
  await expect(page.getByTestId("install-prompt")).toBeHidden();

  // Simulate Chrome offering to install (headless Chrome never fires this on its own).
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    e.prompt = () => {
      (window as unknown as { __prompted: boolean }).__prompted = true;
      return Promise.resolve();
    };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  const card = page.getByTestId("install-prompt");
  await expect(card).toHaveAttribute("data-mode", "button");
  await card.getByRole("button", { name: "Add to Home Screen" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true);
  await expect(card).toBeHidden();
});
