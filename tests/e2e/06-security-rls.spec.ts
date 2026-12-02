/**
 * SPEC §10: RLS checks made by calling Supabase directly (not through the UI).
 */
import { devices, expect, test } from "@playwright/test";
import {
  TINY_PNG,
  adminClient,
  anonClient,
  cleaner,
  cleanerClient,
  fijiToday,
  loginCleanerKey,
  profileIdByPhone,
  resetSubmissions,
  siteId,
  submitViaApi,
} from "../support/helpers";

test.describe.configure({ mode: "serial" });

let twoSubId: string; // Cleaner Two, today, Alpha (submitted)
let yesterdayId: string; // Cleaner Three, yesterday, Bravo (submitted)

test.beforeAll(async () => {
  await resetSubmissions();
  twoSubId = await submitViaApi("two", "alpha", { generalNotes: "Cleaner two private notes" });

  // Seed a submission dated yesterday (Fiji) for Cleaner Three, as if made before midnight.
  const admin = adminClient();
  const cid = await profileIdByPhone(cleaner("three").phone);
  const sid = await siteId("bravo");
  const { data, error } = await admin
    .from("submissions")
    .insert({
      cleaner_id: cid,
      site_id: sid,
      work_date: fijiToday(-1),
      status: "draft",
      general_notes: "Yesterday's notes",
    })
    .select("id")
    .single();
  if (error) throw error;
  yesterdayId = data.id;
  await admin.from("submission_items").insert([
    { submission_id: yesterdayId, label_snapshot: "Empty all bins", sort_order: 10, done: true },
    { submission_id: yesterdayId, label_snapshot: "Vacuum carpets", sort_order: 20, done: false, note: "No power" },
  ]);
});

test("anon can read nothing", async () => {
  const anon = anonClient();
  for (const table of ["profiles", "sites", "site_assignments", "checklist_items", "submissions", "submission_items", "login_attempts"] as const) {
    const { data, error } = await anon.from(table).select("*").limit(5);
    // Either a permission error or zero rows — never data.
    expect(error !== null || (data ?? []).length === 0, `${table} leaked to anon`).toBe(true);
  }
  const { error: rpcErr } = await anon.rpc("start_submission", { p_site_id: await siteId("alpha") });
  expect(rpcErr).not.toBeNull();
});

test("a cleaner can't read another cleaner's submission or items", async () => {
  const one = await cleanerClient("one");
  const { data: subs } = await one.from("submissions").select("id").eq("id", twoSubId);
  expect(subs).toEqual([]);
  const { data: items } = await one.from("submission_items").select("id").eq("submission_id", twoSubId);
  expect(items).toEqual([]);
  // Can't see other cleaners' profiles either
  const { data: profiles } = await one.from("profiles").select("id, role");
  expect(profiles!.length).toBe(1);
  // …and can't read their signature
  const { error: dlErr } = await one.storage.from("signatures").download(`${twoSubId}/0.png`);
  expect(dlErr).not.toBeNull();
});

test("a cleaner can't change another cleaner's submission", async () => {
  const one = await cleanerClient("one");
  const { data } = await one.from("submissions").update({ general_notes: "hacked" }).eq("id", twoSubId).select("id");
  expect(data ?? []).toEqual([]);
  const { error } = await one.rpc("reopen_submission", { p_submission_id: twoSubId });
  expect(error).not.toBeNull();
  const { data: check } = await adminClient().from("submissions").select("general_notes, status").eq("id", twoSubId).single();
  expect(check!.general_notes).toBe("Cleaner two private notes");
  expect(check!.status).toBe("submitted");
});

test("a cleaner can't update yesterday's submission (midnight lock)", async () => {
  const three = await cleanerClient("three");
  // Can still read it (own history)…
  const { data: own } = await three.from("submissions").select("id, work_date").eq("id", yesterdayId);
  expect(own!.length).toBe(1);
  // …but every write path is refused.
  const { data: upd } = await three.from("submissions").update({ general_notes: "changed" }).eq("id", yesterdayId).select("id");
  expect(upd ?? []).toEqual([]);
  const { data: itemUpd } = await three
    .from("submission_items")
    .update({ done: true })
    .eq("submission_id", yesterdayId)
    .select("id");
  expect(itemUpd ?? []).toEqual([]);
  const sub = await three.rpc("submit_submission", { p_submission_id: yesterdayId });
  expect(sub.error?.message).toContain("locked");
  const reopen = await three.rpc("reopen_submission", { p_submission_id: yesterdayId });
  expect(reopen.error?.message).toContain("locked");
  const up = await three.storage.from("signatures").upload(`${yesterdayId}/0.png`, TINY_PNG, { contentType: "image/png" });
  expect(up.error).not.toBeNull();

  const { data: check } = await adminClient().from("submissions").select("general_notes, status").eq("id", yesterdayId).single();
  expect(check).toEqual({ general_notes: "Yesterday's notes", status: "draft" });
});

test("a cleaner can't forge protected columns, insert rows or skip validation", async () => {
  const one = await cleanerClient("one");
  const sid = await siteId("alpha");
  const { data: subId } = await one.rpc("start_submission", { p_site_id: sid });
  // Status / revision / dates can only change through the workflow functions.
  const forged = await one.from("submissions").update({ status: "submitted", revision: 7 }).eq("id", subId!).select("id");
  expect(forged.error).not.toBeNull();
  const moved = await one.from("submissions").update({ work_date: fijiToday(-3) }).eq("id", subId!).select("id");
  expect(moved.error).not.toBeNull();
  const ins = await one.from("submissions").insert({ cleaner_id: (await one.auth.getUser()).data.user!.id, site_id: sid, work_date: fijiToday() });
  expect(ins.error).not.toBeNull();
  const itemIns = await one.from("submission_items").insert({ submission_id: subId!, label_snapshot: "fake" });
  expect(itemIns.error).not.toBeNull();
  // Submitting with nothing ticked is refused by the database itself.
  const submit = await one.rpc("submit_submission", { p_submission_id: subId! });
  expect(submit.error?.message).toContain("Tick every item");
  // Can't write admin tables.
  const siteIns = await one.from("sites").insert({ name: "e2e-hack" }).select("id");
  expect(siteIns.error !== null || (siteIns.data ?? []).length === 0).toBe(true);
  const login = await one.from("login_attempts").select("*");
  expect(login.error !== null || (login.data ?? []).length === 0).toBe(true);
});

test("a cleaner can't open a checklist for a site they're not assigned to", async () => {
  const three = await cleanerClient("three"); // assigned to Bravo only
  const { error } = await three.rpc("start_submission", { p_site_id: await siteId("alpha") });
  expect(error?.message).toContain("not assigned");
  const { data: items } = await three.from("checklist_items").select("id").eq("site_id", await siteId("alpha"));
  expect(items).toEqual([]);
});

test("signatures bucket is private", async ({ request }) => {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/signatures/${twoSubId}/0.png`;
  const res = await request.get(url);
  expect(res.status()).toBeGreaterThanOrEqual(400);
  const { data: bucket } = await adminClient().storage.getBucket("signatures");
  expect(bucket!.public).toBe(false);
});

test.describe("locked view", () => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { defaultBrowserType, ...pixel } = devices["Pixel 7"];
  test.use({ ...pixel });

  test("yesterday's submission shows Locked and read-only in history", async ({ page }) => {
    await loginCleanerKey(page, "three");
    await page.goto("/app/history");
    const row = page.getByTestId("history-row").filter({ hasText: "e2e-Site Bravo" }).filter({ hasText: "Locked" });
    await expect(row).toContainText("Locked");
    await row.click();
    await expect(page.getByText("Locked", { exact: true })).toBeVisible();
    await expect(page.getByText("Read-only after midnight")).toBeVisible();
    await expect(page.getByText("This checklist was never submitted.")).toBeVisible();
    await expect(page.getByTestId("view-item")).toHaveCount(2);
    await expect(page.getByText("Note: No power")).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Edit/ })).toHaveCount(0);
  });

  test("a cleaner can't open another cleaner's history entry", async ({ page }) => {
    await loginCleanerKey(page, "one");
    // (Status is 200 because loading.tsx streams the shell; the body is the 404 page.)
    await page.goto(`/app/history/${twoSubId}`);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByText("Cleaner two private notes")).toHaveCount(0);
  });
});
