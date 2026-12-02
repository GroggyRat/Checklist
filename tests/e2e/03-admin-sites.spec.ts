import { expect, test } from "@playwright/test";
import { loginAdmin } from "../support/helpers";

test.beforeEach(async ({ page }) => {
  await loginAdmin(page);
});

test("admin creates, edits and deactivates a site", async ({ page }) => {
  const name = `e2e-Site ${Date.now()}`;
  await page.goto("/admin/sites");
  const add = page.getByRole("form", { name: "Add site" });
  await add.getByLabel("Site name").fill(name);
  await add.getByLabel("Address (optional)").fill("10 Victoria Parade, Suva");
  await add.getByRole("button", { name: "Add site" }).click();
  await expect(add.getByRole("status")).toContainText(`Added “${name}”`);

  const row = page.locator(`[data-testid="site-row"][data-site-name="${name}"]`);
  await expect(row).toBeVisible();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();

  const edit = row.getByRole("form", { name: `Edit ${name}` });
  await edit.getByLabel("Site name").fill(`${name} (edited)`);
  await edit.getByLabel("Address").fill("12 Victoria Parade, Suva");
  await edit.getByRole("button", { name: "Save" }).click();
  const edited = page.locator(`[data-testid="site-row"][data-site-name="${name} (edited)"]`);
  await expect(edited).toBeVisible();
  await page.reload();
  await expect(edited.getByLabel("Address")).toHaveValue("12 Victoria Parade, Suva");

  await edited.getByRole("button", { name: "Deactivate site" }).click();
  await expect(edited.getByText("Inactive", { exact: true })).toBeVisible();
  await edited.getByRole("button", { name: "Reactivate site" }).click();
  await expect(edited.getByText("Active", { exact: true })).toBeVisible();
});

test("empty site name is rejected", async ({ page }) => {
  await page.goto("/admin/sites");
  const add = page.getByRole("form", { name: "Add site" });
  await add.getByLabel("Site name").fill("   ");
  await add.getByLabel("Site name").evaluate((el) => el.removeAttribute("required"));
  await add.getByRole("button", { name: "Add site" }).click();
  await expect(add.getByRole("alert")).toHaveText("Enter a site name");
});

test("checklist builder: add 3 items, reorder, deactivate; order persists", async ({ page }) => {
  const name = `e2e-Builder ${Date.now()}`;
  await page.goto("/admin/sites");
  const add = page.getByRole("form", { name: "Add site" });
  await add.getByLabel("Site name").fill(name);
  await add.getByRole("button", { name: "Add site" }).click();
  const row = page.locator(`[data-testid="site-row"][data-site-name="${name}"]`);
  await row.getByRole("link", { name: "Edit checklist →" }).click();
  await expect(page.getByRole("heading", { name: `${name} — checklist` })).toBeVisible();
  await expect(page.getByText("No items yet")).toBeVisible();

  const addItem = page.getByRole("form", { name: "Add item" });
  for (const [label, desc] of [
    ["Sweep floor", "Including under desks"],
    ["Wipe benches", ""],
    ["Take out rubbish", ""],
  ]) {
    await addItem.getByLabel("Item", { exact: true }).fill(label);
    await addItem.getByLabel("Description (optional)").fill(desc);
    await addItem.getByRole("button", { name: "Add item" }).click();
    await expect(page.locator(`[data-testid="builder-item"][data-label="${label}"]`)).toBeVisible();
  }
  const labels = () => page.getByTestId("builder-item").evaluateAll((els) => els.map((e) => e.getAttribute("data-label")));
  await expect.poll(labels).toEqual(["Sweep floor", "Wipe benches", "Take out rubbish"]);

  // Move "Take out rubbish" to the top
  await page.getByRole("button", { name: "Move Take out rubbish up" }).click();
  await expect.poll(labels).toEqual(["Sweep floor", "Take out rubbish", "Wipe benches"]);
  await page.getByRole("button", { name: "Move Take out rubbish up" }).click();
  await expect.poll(labels).toEqual(["Take out rubbish", "Sweep floor", "Wipe benches"]);
  await page.getByRole("button", { name: "Move Sweep floor down" }).click();
  await expect.poll(labels).toEqual(["Take out rubbish", "Wipe benches", "Sweep floor"]);

  // Inline edit
  const wipe = page.locator('[data-testid="builder-item"][data-label="Wipe benches"]');
  await wipe.getByLabel("Item", { exact: true }).fill("Wipe all benches");
  await wipe.getByRole("button", { name: "Save" }).click();
  await expect(page.locator('[data-testid="builder-item"][data-label="Wipe all benches"]')).toBeVisible();

  // Deactivate one
  await page.getByRole("button", { name: "Deactivate Sweep floor" }).click();
  await expect(page.locator('[data-testid="builder-item"][data-label="Sweep floor"]')).toHaveAttribute("data-active", "false");

  await page.reload();
  await expect.poll(labels).toEqual(["Take out rubbish", "Wipe all benches", "Sweep floor"]);
  await expect(page.locator('[data-testid="builder-item"][data-label="Sweep floor"]')).toHaveAttribute("data-active", "false");
  await expect(page.locator('[data-testid="builder-item"][data-label="Sweep floor"]').getByLabel("Description (optional)")).toHaveValue(
    "Including under desks",
  );
  await expect(page.getByText("2 active items.", { exact: false })).toBeVisible();
});
