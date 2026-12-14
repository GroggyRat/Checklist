import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { loginAdmin, loginCleanerKey, resetSubmissions, submitViaApi, trackConsoleErrors } from "../support/helpers";

test.describe.configure({ mode: "serial" });

const COMMA_NOTE = 'Mop bucket broken, used "spare" one\nneeds replacing';
let alphaId: string;
let bravoId: string;

test.beforeAll(async () => {
  await resetSubmissions();
  alphaId = await submitViaApi("one", "alpha", {
    leaveFirstUndone: true,
    itemNote: COMMA_NOTE,
    generalNotes: "Front window cracked, reported to manager",
  });
  bravoId = await submitViaApi("three", "bravo");
});

test("admin filters submissions and opens the detail with signature", async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginAdmin(page);
  // Only count this suite's rows: the project may also hold real submissions.
  const e2eRows = page.getByTestId("submission-row").filter({ hasText: "e2e-" });
  await expect(e2eRows).toHaveCount(2);

  const alphaRow = page.getByTestId("submission-row").filter({ hasText: "e2e-Site Alpha" });
  await expect(alphaRow).toContainText("1 missed");
  await expect(alphaRow).toContainText("Issues");
  await expect(alphaRow).toContainText("4 / 5");
  const bravoRow = page.getByTestId("submission-row").filter({ hasText: "e2e-Site Bravo" });
  await expect(bravoRow).not.toContainText("missed");

  // Filter by site
  const filters = page.getByRole("form", { name: "Filters" });
  await filters.getByLabel("Site").selectOption({ label: "e2e-Site Bravo" });
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/site=/);
  await expect(page.getByTestId("submission-row")).toHaveCount(1);
  await expect(page.getByTestId("submission-row")).toContainText("e2e-Cleaner Three");

  // Filter by cleaner + status
  await page.goto("/admin/submissions");
  await filters.getByLabel("Cleaner").selectOption({ label: "e2e-Cleaner One" });
  await filters.getByLabel("Status").selectOption("submitted");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByTestId("submission-row")).toHaveCount(1);
  await filters.getByLabel("Status").selectOption("draft");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("No submissions")).toBeVisible();

  // A date range in the past has nothing
  await page.goto("/admin/submissions?from=2020-01-01&to=2020-01-31");
  await expect(page.getByText("No submissions")).toBeVisible();

  // Open detail
  await page.goto("/admin/submissions");
  await page.getByTestId("submission-row").filter({ hasText: "e2e-Site Alpha" }).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/admin/submissions/${alphaId}$`));
  await expect(page.getByTestId("detail-cleaner")).toHaveText("e2e-Cleaner One");
  await expect(page.getByText("Front window cracked, reported to manager")).toBeVisible();
  await expect(page.getByText("1 missed")).toBeVisible();
  const img = page.getByTestId("signature-img");
  await expect(img).toBeVisible();
  expect(await img.getAttribute("src")).toContain("token=");
  // The image comes from Supabase Storage over the network: wait for it to decode.
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test("PDF download works for admins and is refused for cleaners", async ({ page }) => {
  await loginAdmin(page);
  const res = await page.request.get(`/api/submissions/${alphaId}/pdf`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  const body = await res.body();
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  expect(body.length).toBeGreaterThan(5 * 1024);
  expect(body.includes("/Subtype /Image"), "signature image is embedded").toBe(true);
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/sample-eod.pdf", body);

  // The button on the detail page triggers a download
  await page.goto(`/admin/submissions/${alphaId}`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-pdf").click()]);
  expect(download.suggestedFilename()).toMatch(/^eod-e2e-site-alpha-\d{4}-\d{2}-\d{2}\.pdf$/);

  const missing = await page.request.get(`/api/submissions/00000000-0000-0000-0000-000000000000/pdf`);
  expect(missing.status()).toBe(404);

  await page.context().clearCookies();
  await loginCleanerKey(page, "one");
  const refused = await page.request.get(`/api/submissions/${alphaId}/pdf`);
  expect(refused.status()).toBe(403);
});

test("CSV export: BOM, header, filters and a note with commas survive intact", async ({ page }) => {
  await loginAdmin(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-csv").click()]);
  expect(download.suggestedFilename()).toMatch(/^eod-submissions-.*\.csv$/);

  const res = await page.request.get("/api/exports/submissions.csv");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const buf = await res.body();
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM
  const text = buf.toString("utf8").replace(/^﻿/, "");
  const rows = parseCsv(text);
  expect(rows[0]).toEqual([
    "work_date",
    "site",
    "cleaner",
    "phone",
    "status",
    "submitted_at",
    "revision",
    "item",
    "done",
    "item_note",
    "general_notes",
  ]);
  const data = rows.slice(1).filter((r) => r.length > 1 && r[1].startsWith("e2e-"));
  expect(data.length).toBe(10); // this suite's 2 submissions × 5 items
  const noted = data.find((r) => r[9] === COMMA_NOTE);
  expect(noted, "comma/quote/newline note round-trips").toBeTruthy();
  expect(noted![1]).toBe("e2e-Site Alpha");
  expect(noted![3]).toBe("+16045550101");
  expect(noted![8]).toBe("no");
  expect(noted![10]).toBe("Front window cracked, reported to manager");

  // Filters apply to the export too
  const { data: bravoOnly } = { data: parseCsv((await (await page.request.get(`/api/exports/submissions.csv?cleaner=${await cleanerId(page)}`)).text()).replace(/^﻿/, "")) };
  expect(bravoOnly.slice(1).filter((r) => r.length > 1).every((r) => r[2] === "e2e-Cleaner Three")).toBe(true);
  expect(bravoId).toBeTruthy();
});

async function cleanerId(page: import("@playwright/test").Page): Promise<string> {
  await page.goto("/admin/submissions");
  const opt = page.getByRole("form", { name: "Filters" }).getByLabel("Cleaner").locator("option", { hasText: "e2e-Cleaner Three" });
  return (await opt.getAttribute("value"))!;
}

/** Minimal RFC 4180 parser (handles quotes, doubled quotes, embedded commas/newlines). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') q = false;
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") continue;
    else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
