import { devices, expect, test } from "@playwright/test";
import {
  adminClient,
  drawSignature,
  loginCleanerKey,
  profileIdByPhone,
  cleaner,
  resetSubmissions,
  siteId,
  submitViaApi,
  trackConsoleErrors,
} from "../support/helpers";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType, ...pixel } = devices["Pixel 7"];
test.use({ ...pixel });
test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetSubmissions();
});

test("Today shows assigned sites with the right status", async ({ page }) => {
  await submitViaApi("one", "bravo");
  await loginCleanerKey(page, "one");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  // Fiji date in the subtitle
  const fijiLong = new Intl.DateTimeFormat("en-FJ", {
    timeZone: "Pacific/Fiji",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  await expect(page.getByText(fijiLong)).toBeVisible();
  const cards = page.getByTestId("site-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: "e2e-Site Alpha" })).toContainText("Not started");
  await expect(cards.filter({ hasText: "e2e-Site Bravo" })).toContainText(/Submitted at \d{1,2}:\d{2} (AM|PM)/);

  await cards.filter({ hasText: "e2e-Site Alpha" }).click();
  await expect(page.getByRole("heading", { name: "e2e-Site Alpha" })).toBeVisible();
  await page.getByRole("link", { name: "← Today" }).click();
  await expect(page.getByTestId("site-card").filter({ hasText: "e2e-Site Alpha" })).toContainText("In progress");
});

test("ticks, notes and issues autosave and survive a reload", async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginCleanerKey(page, "one");
  await page.goto(`/app/sites/${await siteId("alpha")}`);
  await expect(page.getByTestId("progress")).toHaveText("0 / 5 done");
  await expect(page.getByTestId("checklist-item")).toHaveCount(5);
  // description shows
  await expect(page.getByText("Replace liners")).toBeVisible();

  await page.getByRole("checkbox", { name: /Empty all bins/ }).check();
  await page.getByRole("checkbox", { name: /Vacuum carpets/ }).check();
  await page.getByRole("button", { name: "Add note for Mop hard floors" }).click();
  await page.getByLabel("Note for “Mop hard floors”").fill("Mop bucket broken, swept instead");
  await page.getByLabel("Issues to report").fill("Back door lock is sticking");
  await expect(page.getByTestId("progress")).toHaveText("2 / 5 done");
  await expect(page.getByTestId("save-state")).toHaveText("Saved", { timeout: 10_000 });

  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Empty all bins/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Vacuum carpets/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Mop hard floors/ })).not.toBeChecked();
  await expect(page.getByLabel("Note for “Mop hard floors”")).toHaveValue("Mop bucket broken, swept instead");
  await expect(page.getByLabel("Issues to report")).toHaveValue("Back door lock is sticking");
  await expect(page.getByTestId("progress")).toHaveText("2 / 5 done");
  expect(errors).toEqual([]);
});

test("admin checklist edits after the draft started don't change the draft", async ({ page }) => {
  const admin = adminClient();
  const sid = await siteId("alpha");
  const { data: added } = await admin
    .from("checklist_items")
    .insert({ site_id: sid, label: "e2e-Added later", sort_order: 5 })
    .select("id")
    .single();
  const { data: first } = await admin.from("checklist_items").select("id, label").eq("site_id", sid).eq("label", "Vacuum carpets").single();
  await admin.from("checklist_items").update({ label: "Vacuum ALL carpets" }).eq("id", first!.id);
  try {
    await loginCleanerKey(page, "one");
    await page.goto(`/app/sites/${sid}`);
    await expect(page.getByTestId("checklist-item")).toHaveCount(5);
    await expect(page.getByText("e2e-Added later")).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: /Vacuum carpets/ })).toBeChecked();
    await expect(page.getByText("Vacuum ALL carpets")).toHaveCount(0);
  } finally {
    await admin.from("checklist_items").delete().eq("id", added!.id);
    await admin.from("checklist_items").update({ label: "Vacuum carpets" }).eq("id", first!.id);
  }
});

test("submit is blocked until every item is ticked or explained and the cleaner signs", async ({ page }) => {
  await loginCleanerKey(page, "one");
  const sid = await siteId("alpha");
  await page.goto(`/app/sites/${sid}`);
  const submit = page.getByTestId("submit-checklist");

  // Two items are neither ticked nor explained
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Tick every item or add a note");
  await expect(page.locator('[data-testid="checklist-item"][data-missing="true"]')).toHaveCount(2);

  await page.getByRole("checkbox", { name: /Clean bathrooms/ }).check();
  await page.getByLabel("Note for “Lock up and set alarm”").fill("Alarm panel offline, locked manually");
  await expect(page.locator('[data-testid="checklist-item"][data-missing="true"]')).toHaveCount(0);

  // No signature yet
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please sign before submitting.");

  // The signed name is shown, read-only
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(cleaner("one").name);
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("readonly", "");

  await drawSignature(page);
  await submit.click();
  await expect(page.getByTestId("submitted-banner")).toContainText(/Checklist submitted at \d{1,2}:\d{2} (AM|PM)/);
  await expect(page.getByRole("button", { name: "Edit (until midnight)" })).toBeVisible();

  const admin = adminClient();
  const cid = await profileIdByPhone(cleaner("one").phone);
  const { data: sub } = await admin
    .from("submissions")
    .select("id, status, revision, signature_path, first_submitted_at, submitted_at")
    .eq("cleaner_id", cid)
    .eq("site_id", sid)
    .single();
  expect(sub!.status).toBe("submitted");
  expect(sub!.revision).toBe(0);
  expect(sub!.signature_path).toBe(`${sub!.id}/0.png`);
  const { data: files } = await admin.storage.from("signatures").list(sub!.id);
  expect(files!.map((f) => f.name)).toContain("0.png");
  const { data: blob } = await admin.storage.from("signatures").download(`${sub!.id}/0.png`);
  expect(blob!.size).toBeGreaterThan(500);
});

test("edit after submit, re-sign and re-submit bumps the revision", async ({ page }) => {
  await loginCleanerKey(page, "one");
  const sid = await siteId("alpha");
  const admin = adminClient();
  const cid = await profileIdByPhone(cleaner("one").phone);
  const { data: before } = await admin.from("submissions").select("first_submitted_at").eq("cleaner_id", cid).eq("site_id", sid).single();

  await page.goto(`/app/sites/${sid}`);
  await page.getByRole("button", { name: "Edit (until midnight)" }).click();
  await expect(page.getByText("You’re editing a submitted checklist")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Clean bathrooms/ })).toBeChecked();
  await page.getByRole("checkbox", { name: /Mop hard floors/ }).check();
  await expect(page.getByTestId("save-state")).toHaveText("Saved");

  // Must sign again
  await page.getByTestId("submit-checklist").click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please sign before submitting.");
  await drawSignature(page);
  await page.getByTestId("submit-checklist").click();
  await expect(page.getByTestId("submitted-banner")).toBeVisible();

  const { data: after } = await admin
    .from("submissions")
    .select("id, revision, status, signature_path, first_submitted_at, submitted_at")
    .eq("cleaner_id", cid)
    .eq("site_id", sid)
    .single();
  expect(after!.revision).toBe(1);
  expect(after!.status).toBe("submitted");
  expect(after!.signature_path).toBe(`${after!.id}/1.png`);
  expect(after!.first_submitted_at).toBe(before!.first_submitted_at);
  expect(new Date(after!.submitted_at!).getTime()).toBeGreaterThan(new Date(after!.first_submitted_at!).getTime());
  const { data: files } = await admin.storage.from("signatures").list(after!.id);
  expect(files!.map((f) => f.name).sort()).toEqual(["0.png", "1.png"]);

  await page.goto("/app");
  await expect(page.getByTestId("site-card").filter({ hasText: "e2e-Site Alpha" })).toContainText("Submitted at");
});

test("offline: banner shows and Submit is disabled", async ({ page, context }) => {
  await loginCleanerKey(page, "three"); // one site → lands on its checklist
  await expect(page.getByTestId("submit-checklist")).toBeEnabled();
  await context.setOffline(true);
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await expect(page.getByTestId("submit-checklist")).toBeDisabled();
  await expect(page.getByTestId("submit-checklist")).toHaveText("Offline – can’t submit");
  await context.setOffline(false);
  await expect(page.getByTestId("offline-banner")).toBeHidden();
  await expect(page.getByTestId("submit-checklist")).toBeEnabled();
});

test("cleaner layout fits a 375px screen without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await loginCleanerKey(page, "one");
  for (const path of ["/app", "/app/history", `/app/sites/${await siteId("bravo")}`]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  // Tap targets: checklist rows are big enough for one-handed use (Cleaner Two's draft is untouched).
  await page.context().clearCookies();
  await loginCleanerKey(page, "two");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const row = page.getByTestId("checklist-item").first().locator("label").first();
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
