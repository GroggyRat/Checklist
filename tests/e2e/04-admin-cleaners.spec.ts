import { expect, test, type Page } from "@playwright/test";
import { adminClient, loginAdmin, loginCleaner, logout } from "../support/helpers";

function randomTestPhone() {
  // 604-555-01xx is the reserved fictional test range (cleaned up after each run); 10–87 avoid the fixtures.
  return `60455501${String(10 + Math.floor(Math.random() * 78)).padStart(2, "0")}`;
}

async function addCleaner(page: Page, name: string, phone: string, pin: string, sites: string[] = []) {
  await page.goto("/admin/cleaners");
  const form = page.getByRole("form", { name: "Add cleaner" });
  await form.getByLabel("Full name").fill(name);
  await form.getByLabel("Phone number").fill(phone);
  await form.getByLabel("6-digit PIN").fill(pin);
  await form.getByLabel("Confirm PIN").fill(pin);
  for (const s of sites) await form.getByLabel(s).check();
  await form.getByRole("button", { name: "Add cleaner" }).click();
  return form;
}

test("admin adds a cleaner who can then log in; deactivate/reactivate; PIN reset", async ({ page }) => {
  const name = `e2e-New Cleaner ${Date.now()}`;
  const phone = randomTestPhone();
  await loginAdmin(page);
  const form = await addCleaner(page, name, `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`, "482913", ["e2e-Site Alpha"]);
  await expect(form.getByRole("status")).toContainText(`Added ${name}`);
  const row = page.locator(`[data-testid="cleaner-row"][data-cleaner-name="${name}"]`);
  await expect(row).toContainText(`(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}`);
  await expect(row).toContainText("Sites: e2e-Site Alpha");
  await logout(page);

  // The new cleaner can log in
  await loginCleaner(page, phone, "482913");
  await expect(page).toHaveURL(/\/app\/sites\//);
  await logout(page);

  // Deactivate → can't log in
  await loginAdmin(page);
  await page.goto("/admin/cleaners");
  await row.getByText("Manage").click();
  await row.getByRole("button", { name: "Deactivate cleaner" }).click();
  await expect(row.getByText("Inactive", { exact: true })).toBeVisible();
  await logout(page);
  await loginCleaner(page, phone, "482913");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Phone number or PIN is incorrect");
  await adminClient().from("login_attempts").delete().eq("phone", `+1${phone}`);

  // Reactivate + reset PIN → old PIN fails, new PIN works
  await loginAdmin(page);
  await page.goto("/admin/cleaners");
  await row.getByText("Manage").click();
  await row.getByRole("button", { name: "Reactivate cleaner" }).click();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  const reset = row.getByRole("form", { name: `Reset PIN for ${name}` });
  await reset.getByLabel("6-digit PIN").fill("135790");
  await reset.getByLabel("Confirm PIN").fill("135790");
  await reset.getByRole("button", { name: "Reset PIN" }).click();
  await expect(reset.getByRole("status")).toContainText("PIN reset");
  await logout(page);

  await loginCleaner(page, phone, "482913");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Phone number or PIN is incorrect");
  await loginCleaner(page, phone, "135790");
  await expect(page).toHaveURL(/\/app\/sites\//);
});

test("duplicate phone shows a friendly error; PIN rules are enforced", async ({ page }) => {
  await loginAdmin(page);
  let form = await addCleaner(page, "e2e-Duplicate", "+1 604 555 0101", "123456");
  await expect(form.getByRole("alert")).toHaveText("A cleaner with this phone number already exists");

  // The browser blocks a short PIN (pattern attribute)…
  await page.goto("/admin/cleaners");
  form = page.getByRole("form", { name: "Add cleaner" });
  await form.getByLabel("6-digit PIN").fill("1234");
  expect(await form.getByLabel("6-digit PIN").evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  // …and so does the server if that check is bypassed.
  await form.getByLabel("Full name").fill("e2e-Short PIN");
  await form.getByLabel("Phone number").fill(randomTestPhone());
  await form.getByLabel("Confirm PIN").fill("1234");
  await form.locator("input[pattern]").evaluateAll((els) => els.forEach((e) => e.removeAttribute("pattern")));
  await form.getByRole("button", { name: "Add cleaner" }).click();
  await expect(form.getByRole("alert")).toHaveText("PIN must be exactly 6 digits");

  await page.goto("/admin/cleaners");
  form = page.getByRole("form", { name: "Add cleaner" });
  await form.getByLabel("Full name").fill("e2e-Mismatch");
  await form.getByLabel("Phone number").fill(randomTestPhone());
  await form.getByLabel("6-digit PIN").fill("123456");
  await form.getByLabel("Confirm PIN").fill("654321");
  await form.getByRole("button", { name: "Add cleaner" }).click();
  await expect(form.getByRole("alert")).toHaveText("The two PINs don’t match");

  form = await addCleaner(page, "e2e-Bad phone", "12345", "123456");
  await expect(form.getByRole("alert")).toContainText("10-digit Canadian");
});

test("admin changes a cleaner's site assignments", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/cleaners");
  const row = page.locator('[data-testid="cleaner-row"][data-cleaner-name="e2e-Cleaner Three"]');
  await expect(row.getByText(/^Sites:/)).toHaveText("Sites: e2e-Site Bravo");
  await row.getByText("Manage").click();
  const sites = row.getByRole("form", { name: "Sites for e2e-Cleaner Three" });
  await sites.getByLabel("e2e-Site Alpha").check();
  await sites.getByRole("button", { name: "Save sites" }).click();
  await expect(sites.getByRole("status")).toHaveText("Sites updated");
  await expect(row.getByText(/^Sites:/)).toHaveText(/^Sites: e2e-Site (Alpha, e2e-Site Bravo|Bravo, e2e-Site Alpha)$/);
  await sites.getByLabel("e2e-Site Alpha").uncheck();
  await sites.getByRole("button", { name: "Save sites" }).click();
  // Exact match: "Sites: e2e-Site Bravo, e2e-Site Alpha" must not pass.
  await expect(row.getByText(/^Sites:/)).toHaveText("Sites: e2e-Site Bravo");
});
