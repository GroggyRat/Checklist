/**
 * Shared e2e fixture data + seed/cleanup helpers. Used by `npm run seed -- --e2e`
 * and by Playwright's globalSetup/globalTeardown. Everything created here is
 * prefixed "e2e-" (names/emails) or uses phones in the fictional +1 604 555 01xx test range.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database";
import { cleanerEmail } from "../../src/lib/phone";

export type Admin = SupabaseClient<Database>;

export const E2E_PREFIX = "e2e-";
export const TEST_PHONE_PREFIX = "+160455501"; // 555-0100..0199 are reserved fictional numbers

export const E2E = {
  admin: { email: "e2e-admin@hallmark.test", password: "e2e-Admin-Pass-2026!", name: "e2e-Admin" },
  sites: [
    { key: "alpha", name: "e2e-Site Alpha", address: "1 Test Street, Suva" },
    { key: "bravo", name: "e2e-Site Bravo", address: "2 Test Road, Nadi" },
  ],
  items: [
    { label: "Empty all bins", description: "Replace liners" },
    { label: "Vacuum carpets", description: null },
    { label: "Mop hard floors", description: null },
    { label: "Clean bathrooms", description: "Toilets, basins, mirrors" },
    { label: "Lock up and set alarm", description: null },
  ],
  cleaners: [
    { key: "one", name: "e2e-Cleaner One", phone: "+16045550101", pin: "111111", sites: ["alpha", "bravo"] },
    { key: "two", name: "e2e-Cleaner Two", phone: "+16045550102", pin: "222222", sites: ["alpha"] },
    { key: "three", name: "e2e-Cleaner Three", phone: "+16045550103", pin: "333333", sites: ["bravo"] },
  ],
  lockoutPhone: "+16045550199",
} as const;

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see .env.example)`);
  return v;
}

export function cleanerDomain() {
  return process.env.CLEANER_EMAIL_DOMAIN || "cleaners.kaitechfj.com";
}

export function adminClient(): Admin {
  return createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function findUserByEmail(admin: Admin, email: string) {
  const target = email.toLowerCase();
  for (let page = 1; page < 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
  return null;
}

/** Creates (or repairs) an admin. Never changes an existing admin's password unless `resetPassword`. */
export async function ensureAdmin(
  admin: Admin,
  { email, password, name }: { email: string; password: string; name: string },
  resetPassword = false,
) {
  let user = await findUserByEmail(admin, email);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "admin" },
      user_metadata: { full_name: name },
    });
    if (error) throw new Error(`Could not create admin ${email}: ${error.message}`);
    user = data.user;
  } else if (resetPassword) {
    const { error } = await admin.auth.admin.updateUserById(user.id, { password, ban_duration: "none" });
    if (error) throw error;
  }
  const { error } = await admin
    .from("profiles")
    .upsert({ id: user.id, role: "admin", full_name: name, email, active: true }, { onConflict: "id" });
  if (error) throw new Error(`Could not upsert admin profile: ${error.message}`);
  return user.id;
}

export async function ensureCleaner(admin: Admin, c: { name: string; phone: string; pin: string }) {
  const email = cleanerEmail(c.phone, cleanerDomain());
  let user = await findUserByEmail(admin, email);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: c.pin,
      email_confirm: true,
      app_metadata: { role: "cleaner" },
      user_metadata: { full_name: c.name },
    });
    if (error) throw new Error(`Could not create cleaner ${c.name}: ${error.message}`);
    user = data.user;
  } else {
    const { error } = await admin.auth.admin.updateUserById(user.id, { password: c.pin, ban_duration: "none" });
    if (error) throw error;
  }
  const { error } = await admin
    .from("profiles")
    .upsert({ id: user.id, role: "cleaner", full_name: c.name, phone: c.phone, active: true }, { onConflict: "id" });
  if (error) throw new Error(`Could not upsert cleaner profile: ${error.message}`);
  return user.id;
}

async function ensureSite(admin: Admin, s: { name: string; address: string | null }) {
  const { data: existing } = await admin.from("sites").select("id").eq("name", s.name).limit(1).maybeSingle();
  let id = existing?.id;
  if (!id) {
    const { data, error } = await admin.from("sites").insert({ name: s.name, address: s.address }).select("id").single();
    if (error) throw error;
    id = data.id;
  } else {
    await admin.from("sites").update({ active: true, address: s.address }).eq("id", id);
  }
  const { count } = await admin.from("checklist_items").select("id", { count: "exact", head: true }).eq("site_id", id);
  if (!count) {
    const { error } = await admin.from("checklist_items").insert(
      E2E.items.map((it, i) => ({ site_id: id!, label: it.label, description: it.description, sort_order: (i + 1) * 10 })),
    );
    if (error) throw error;
  }
  return id;
}

export type SeededE2E = {
  adminId: string;
  siteIds: Record<string, string>;
  cleanerIds: Record<string, string>;
};

export async function seedE2E(admin: Admin): Promise<SeededE2E> {
  const adminId = await ensureAdmin(admin, E2E.admin, true);
  const siteIds: Record<string, string> = {};
  for (const s of E2E.sites) siteIds[s.key] = await ensureSite(admin, s);
  const cleanerIds: Record<string, string> = {};
  for (const c of E2E.cleaners) {
    const id = await ensureCleaner(admin, c);
    cleanerIds[c.key] = id;
    const rows = c.sites.map((k) => ({ cleaner_id: id, site_id: siteIds[k] }));
    const { error } = await admin.from("site_assignments").upsert(rows, { onConflict: "cleaner_id,site_id" });
    if (error) throw error;
  }
  return { adminId, siteIds, cleanerIds };
}

async function e2eIds(admin: Admin) {
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, phone")
    .or(`full_name.like.${E2E_PREFIX}%,phone.like.${TEST_PHONE_PREFIX}%,email.like.${E2E_PREFIX}%`);
  const { data: sites } = await admin.from("sites").select("id").like("name", `${E2E_PREFIX}%`);
  return { profileIds: (profiles ?? []).map((p) => p.id), siteIds: (sites ?? []).map((s) => s.id) };
}

/** Deletes every e2e submission (and its signature files). Keeps users/sites. */
export async function resetE2ESubmissions(admin: Admin) {
  const { profileIds, siteIds } = await e2eIds(admin);
  const ids = new Set<string>();
  for (const [col, list] of [
    ["cleaner_id", profileIds],
    ["site_id", siteIds],
  ] as const) {
    if (!list.length) continue;
    const { data } = await admin.from("submissions").select("id").in(col, list);
    for (const r of data ?? []) ids.add(r.id);
  }
  for (const id of ids) {
    const { data: files } = await admin.storage.from("signatures").list(id);
    if (files?.length) await admin.storage.from("signatures").remove(files.map((f) => `${id}/${f.name}`));
  }
  if (ids.size) {
    const { error } = await admin.from("submissions").delete().in("id", [...ids]);
    if (error) throw error;
  }
  await admin.from("login_attempts").delete().like("phone", `${TEST_PHONE_PREFIX}%`);
}

/** Removes ALL e2e data: submissions, signatures, sites, cleaners, admins, auth users. */
export async function cleanupE2E(admin: Admin) {
  await resetE2ESubmissions(admin);
  const { profileIds, siteIds } = await e2eIds(admin);
  if (siteIds.length) {
    const { error } = await admin.from("sites").delete().in("id", siteIds);
    if (error) throw error;
  }
  // Auth users: e2e profiles plus any orphaned test-range / e2e emails.
  const toDelete = new Set(profileIds);
  const domain = cleanerDomain();
  for (let page = 1; page < 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      const email = u.email?.toLowerCase() ?? "";
      if (email.startsWith(E2E_PREFIX) || (email.startsWith(TEST_PHONE_PREFIX.slice(1)) && email.endsWith(`@${domain}`))) {
        toDelete.add(u.id);
      }
    }
    if (data.users.length < 1000) break;
  }
  for (const id of toDelete) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && !/not.*found/i.test(error.message)) throw error;
  }
  await admin.from("login_attempts").delete().like("phone", `${TEST_PHONE_PREFIX}%`);
}

export async function countE2ERows(admin: Admin) {
  const { profileIds, siteIds } = await e2eIds(admin);
  return { profiles: profileIds.length, sites: siteIds.length };
}
