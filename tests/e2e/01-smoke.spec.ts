import { expect, test } from "@playwright/test";
import { trackConsoleErrors } from "../support/helpers";

test("login page renders with both tabs and the brand", async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Hallmark EOD" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Cleaner" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Phone number")).toBeVisible();
  await expect(page.getByLabel("6-digit PIN")).toHaveAttribute("type", "password");
  await expect(page.getByLabel("6-digit PIN")).toHaveAttribute("inputmode", "numeric");
  await page.getByRole("tab", { name: "Admin" }).click();
  await expect(page.getByRole("tabpanel", { name: "Admin" }).getByLabel("Email")).toBeVisible();
  expect(errors).toEqual([]);
});

for (const path of ["/", "/app", "/app/history", "/admin", "/admin/sites", "/admin/cleaners", "/admin/submissions"]) {
  test(`unauthenticated ${path} redirects to /login`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  });
}

test("API routes refuse anonymous requests", async ({ request }) => {
  const pdf = await request.get("/api/submissions/00000000-0000-0000-0000-000000000000/pdf");
  expect(pdf.status()).toBe(401);
  const csv = await request.get("/api/exports/submissions.csv");
  expect(csv.status()).toBe(401);
});

test("PWA manifest is valid and icons load", async ({ request, page }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBeTruthy();
  const m = await res.json();
  expect(m.name).toBe("Hallmark EOD");
  expect(m.display).toBe("standalone");
  expect(m.start_url).toBe("/");
  expect(m.theme_color.toLowerCase()).toBe("#0b1f3a");
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.status(), icon.src).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  await page.goto("/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", /#0B1F3A/i);
});

test("unknown pages show a friendly 404", async ({ page }) => {
  const res = await page.goto("/definitely-not-a-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
