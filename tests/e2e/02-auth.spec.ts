import { expect, test } from "@playwright/test";
import { E2E, adminClient, cleaner, loginAdmin, loginCleaner, logout } from "../support/helpers";

test.describe("cleaner login", () => {
  test("logs in with a 10-digit local number and lands on their home", async ({ page }) => {
    const c = cleaner("two"); // one site → goes straight to it
    const local = c.phone.slice(2); // 6045550102
    await loginCleaner(page, `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`, c.pin);
    await expect(page).toHaveURL(/\/app\/sites\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: "e2e-Site Alpha" })).toBeVisible();
    await logout(page);
  });

  test("logs in with +1 (xxx) xxx-xxxx format", async ({ page }) => {
    const c = cleaner("one"); // two sites → Today list
    await loginCleaner(page, `+1 (${c.phone.slice(2, 5)}) ${c.phone.slice(5, 8)}-${c.phone.slice(8)}`, c.pin);
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  });

  test("wrong PIN shows the generic error", async ({ page }) => {
    await loginCleaner(page, cleaner("three").phone, "000000");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Phone number or PIN is incorrect");
    await expect(page).toHaveURL(/\/login$/);
    // unknown phone gets exactly the same message
    await loginCleaner(page, "+16045550188", "123456");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Phone number or PIN is incorrect");
    await adminClient().from("login_attempts").delete().in("phone", [cleaner("three").phone, "+16045550188"]);
  });

  test("invalid phone format gets a clear message", async ({ page }) => {
    await loginCleaner(page, "12345", "123456");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("10-digit Canadian");
  });

  test("5 wrong PINs locks the phone for 15 minutes", async ({ page }) => {
    const phone = E2E.lockoutPhone;
    for (let i = 1; i <= 4; i++) {
      await loginCleaner(page, phone, "999999");
      await expect(page.getByRole("main").getByRole("alert")).toHaveText("Phone number or PIN is incorrect");
    }
    await loginCleaner(page, phone, "999999");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Too many attempts, try again in 15 minutes");
    await loginCleaner(page, phone, "999999");
    await expect(page.getByRole("main").getByRole("alert")).toContainText(/Too many attempts, try again in 1[45] minutes/);
    const { data } = await adminClient().from("login_attempts").select("failed_count, locked_until").eq("phone", phone).single();
    expect(data!.failed_count).toBe(5);
    expect(new Date(data!.locked_until!).getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
  });

  test("a locked phone is refused even with the right PIN", async ({ page }) => {
    const c = cleaner("three");
    await adminClient()
      .from("login_attempts")
      .upsert({ phone: c.phone, failed_count: 5, locked_until: new Date(Date.now() + 10 * 60_000).toISOString() });
    await loginCleaner(page, c.phone, c.pin);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Too many attempts");
    await adminClient().from("login_attempts").delete().eq("phone", c.phone);
    await loginCleaner(page, c.phone, c.pin);
    await expect(page).toHaveURL(/\/app/);
  });
});

test.describe("admin login and role routing", () => {
  test("admin logs in and lands on submissions", async ({ page }) => {
    await loginAdmin(page);
    await expect(page.getByRole("heading", { name: "Submissions" })).toBeVisible();
    // admin is kept out of the cleaner area and /login
    await page.goto("/app");
    await expect(page).toHaveURL(/\/admin\/submissions/);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/admin\/submissions/);
    await logout(page);
  });

  test("wrong admin password shows a generic error", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("tab", { name: "Admin" }).click();
    const panel = page.getByRole("tabpanel", { name: "Admin" });
    await panel.getByLabel("Email").fill(E2E.admin.email);
    await panel.getByLabel("Password").fill("nope-nope-nope");
    await panel.getByRole("button", { name: "Log in" }).click();
    await expect(panel.getByRole("alert")).toHaveText("Email or password is incorrect");
  });

  test("a cleaner can't use the admin tab or reach /admin", async ({ page }) => {
    const c = cleaner("one");
    await page.goto("/login");
    await page.getByRole("tab", { name: "Admin" }).click();
    const panel = page.getByRole("tabpanel", { name: "Admin" });
    await panel.getByLabel("Email").fill(`${c.phone.slice(1)}@${process.env.CLEANER_EMAIL_DOMAIN || "cleaners.kaitechfj.com"}`);
    await panel.getByLabel("Password").fill(c.pin);
    await panel.getByRole("button", { name: "Log in" }).click();
    await expect(panel.getByRole("alert")).toHaveText("Email or password is incorrect");

    await loginCleaner(page, c.phone, c.pin);
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/admin/cleaners");
    await expect(page).toHaveURL(/\/app$/);
    const res = await page.request.get("/api/exports/submissions.csv");
    expect(res.status()).toBe(403);
  });
});
