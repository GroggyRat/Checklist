import { deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database";
import { E2E, adminClient, cleanerDomain, env } from "../../scripts/lib/e2e";
import { cleanerEmail } from "../../src/lib/phone";

export { E2E, adminClient };

export type CleanerKey = (typeof E2E.cleaners)[number]["key"];
export type SiteKey = (typeof E2E.sites)[number]["key"];

export const cleaner = (key: CleanerKey) => E2E.cleaners.find((c) => c.key === key)!;
export const site = (key: SiteKey) => E2E.sites.find((s) => s.key === key)!;

/** Vancouver date YYYY-MM-DD (matches app_today()). */
export function appToday(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export async function siteId(key: SiteKey): Promise<string> {
  const { data } = await adminClient().from("sites").select("id").eq("name", site(key).name).single();
  return data!.id;
}

export async function profileIdByPhone(phone: string): Promise<string> {
  const { data } = await adminClient().from("profiles").select("id").eq("phone", phone).single();
  return data!.id;
}

/** A supabase-js client signed in as the given cleaner (anon key + their PIN): RLS applies. */
export async function cleanerClient(key: CleanerKey) {
  const c = cleaner(key);
  const client = createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email: cleanerEmail(c.phone, cleanerDomain()), password: c.pin });
  if (error) throw new Error(`cleaner sign-in failed: ${error.message}`);
  return client;
}

export function anonClient() {
  return createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A real (decodable) PNG: a navy diagonal stroke on white, to stand in for a signature. */
function makePng(w = 120, h = 48): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((w * 3 + 1) * h, 0xff);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      if (Math.abs(Math.round((x * h) / w) - y) <= 1) {
        const o = y * (w * 3 + 1) + 1 + x * 3;
        raw[o] = 0x0b;
        raw[o + 1] = 0x1f;
        raw[o + 2] = 0x3a;
      }
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export const TINY_PNG = makePng();

/** Creates and submits today's EOD for a cleaner/site entirely through the API (as the cleaner). */
export async function submitViaApi(
  key: CleanerKey,
  siteKey: SiteKey,
  opts: { itemNote?: string; generalNotes?: string; leaveFirstUndone?: boolean } = {},
) {
  const client = await cleanerClient(key);
  const sid = await siteId(siteKey);
  const { data: subId, error } = await client.rpc("start_submission", { p_site_id: sid });
  if (error || !subId) throw new Error(`start_submission failed: ${error?.message}`);
  const { data: items } = await client.from("submission_items").select("id, sort_order").eq("submission_id", subId).order("sort_order");
  for (const [i, it] of (items ?? []).entries()) {
    const undone = opts.leaveFirstUndone && i === 0;
    await client
      .from("submission_items")
      .update({ done: !undone, note: i === 0 ? (opts.itemNote ?? (undone ? "Not reachable" : null)) : null })
      .eq("id", it.id);
  }
  if (opts.generalNotes !== undefined) await client.from("submissions").update({ general_notes: opts.generalNotes }).eq("id", subId);
  const { data: sub } = await client.from("submissions").select("revision, first_submitted_at").eq("id", subId).single();
  const rev = sub!.first_submitted_at ? sub!.revision + 1 : sub!.revision;
  const up = await client.storage.from("signatures").upload(`${subId}/${rev}.png`, TINY_PNG, { contentType: "image/png", upsert: true });
  if (up.error) throw new Error(`upload failed: ${up.error.message}`);
  const res = await client.rpc("submit_submission", { p_submission_id: subId });
  if (res.error) throw new Error(`submit failed: ${res.error.message}`);
  await client.auth.signOut();
  return subId as string;
}

export async function resetSubmissions() {
  const { resetE2ESubmissions } = await import("../../scripts/lib/e2e");
  await resetE2ESubmissions(adminClient());
}

// ---------------------------------------------------------------- UI helpers

export async function loginCleaner(page: Page, phoneInput: string, pin: string) {
  await page.goto("/login");
  await page.getByRole("tab", { name: "Cleaner" }).click();
  await page.getByLabel("Phone number").fill(phoneInput);
  await page.getByLabel("6-digit PIN").fill(pin);
  await page.getByRole("button", { name: "Log in" }).first().click();
}

export async function loginCleanerKey(page: Page, key: CleanerKey) {
  const c = cleaner(key);
  await loginCleaner(page, c.phone, c.pin);
  await expect(page).toHaveURL(/\/app(\/|$)/);
}

export async function loginAdmin(page: Page) {
  await page.goto("/login");
  await page.getByRole("tab", { name: "Admin" }).click();
  const panel = page.getByRole("tabpanel", { name: "Admin" });
  await panel.getByLabel("Email").fill(E2E.admin.email);
  await panel.getByLabel("Password").fill(E2E.admin.password);
  await panel.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/submissions/);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

export async function drawSignature(page: Page) {
  const canvas = page.getByTestId("signature-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 30, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(box.x + 30 + i * 15, y + (i % 2 ? -20 : 20), { steps: 3 });
  }
  await page.mouse.up();
}

/** Collects console errors / page errors so tests can assert there were none. */
export function trackConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
