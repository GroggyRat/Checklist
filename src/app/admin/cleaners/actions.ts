"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, ok, str, type FormState } from "@/lib/forms";
import { cleanerEmail, isValidPin, normalizeFijiPhone } from "@/lib/phone";
import { cleanerEmailDomain } from "@/lib/env";

const BAN_FOREVER = "876000h";
const DUPLICATE = "A cleaner with this phone number already exists";

function readPins(fd: FormData): { pin: string } | { error: string } {
  const pin = str(fd, "pin", 20);
  const confirm = str(fd, "pin_confirm", 20);
  if (!isValidPin(pin)) return { error: "PIN must be exactly 6 digits" };
  if (pin !== confirm) return { error: "The two PINs don’t match" };
  return { pin };
}

function siteIds(fd: FormData): string[] {
  return [...new Set(fd.getAll("site_ids").map(String))].filter((s) => /^[0-9a-f-]{36}$/i.test(s));
}

export async function createCleaner(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const fullName = str(fd, "full_name", 120);
  if (!fullName) return fail("Enter the cleaner’s name");
  const phone = normalizeFijiPhone(str(fd, "phone", 40));
  if (!phone.ok) return fail(phone.error);
  const pins = readPins(fd);
  if ("error" in pins) return fail(pins.error);

  const supabase = await createClient();
  const { data: existing } = await supabase.from("profiles").select("id").eq("phone", phone.e164).maybeSingle();
  if (existing) return fail(DUPLICATE);

  const admin = createAdminClient();
  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: cleanerEmail(phone.e164, cleanerEmailDomain()),
    password: pins.pin,
    email_confirm: true,
    app_metadata: { role: "cleaner" },
    user_metadata: { full_name: fullName },
  });
  if (authErr || !created.user) {
    const msg = authErr?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("exists")) return fail(DUPLICATE);
    if (msg.includes("password")) return fail(`PIN was rejected by Supabase Auth: ${authErr?.message}`);
    return fail("Could not create the cleaner");
  }

  const { error: profErr } = await supabase
    .from("profiles")
    .insert({ id: created.user.id, role: "cleaner", full_name: fullName, phone: phone.e164 });
  if (profErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return fail(profErr.code === "23505" ? DUPLICATE : "Could not create the cleaner");
  }

  const ids = siteIds(fd);
  if (ids.length) {
    await supabase.from("site_assignments").insert(ids.map((site_id) => ({ cleaner_id: created.user.id, site_id })));
  }
  revalidatePath("/admin/cleaners");
  return ok(`Added ${fullName}. They can now log in with their phone number and PIN.`);
}

export async function updateCleaner(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const fullName = str(fd, "full_name", 120);
  if (!fullName) return fail("Enter the cleaner’s name");
  const phone = normalizeFijiPhone(str(fd, "phone", 40));
  if (!phone.ok) return fail(phone.error);

  const supabase = await createClient();
  const { data: current } = await supabase.from("profiles").select("phone, role").eq("id", id).maybeSingle();
  if (!current || current.role !== "cleaner") return fail("Cleaner not found");

  if (current.phone !== phone.e164) {
    const { data: clash } = await supabase.from("profiles").select("id").eq("phone", phone.e164).maybeSingle();
    if (clash) return fail(DUPLICATE);
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(id, {
      email: cleanerEmail(phone.e164, cleanerEmailDomain()),
      email_confirm: true,
    });
    if (error) return fail("Could not change the phone number");
  }
  const { error } = await supabase.from("profiles").update({ full_name: fullName, phone: phone.e164 }).eq("id", id);
  if (error) return fail(error.code === "23505" ? DUPLICATE : "Could not save");
  revalidatePath("/admin/cleaners");
  return ok("Saved");
}

export async function resetPin(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const pins = readPins(fd);
  if ("error" in pins) return fail(pins.error);
  const supabase = await createClient();
  const { data: prof } = await supabase.from("profiles").select("role, phone").eq("id", id).maybeSingle();
  if (!prof || prof.role !== "cleaner") return fail("Cleaner not found");
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password: pins.pin });
  if (error) return fail("Could not reset the PIN");
  if (prof.phone) await admin.from("login_attempts").delete().eq("phone", prof.phone);
  return ok("PIN reset. Give the new PIN to the cleaner.");
}

export async function setCleanerActive(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const active = str(fd, "active", 5) === "true";
  const supabase = await createClient();
  const { data: prof } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
  if (!prof || prof.role !== "cleaner") return fail("Cleaner not found");
  const admin = createAdminClient();
  const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : BAN_FOREVER });
  if (banErr) return fail("Could not update the cleaner’s login");
  const { error } = await supabase.from("profiles").update({ active }).eq("id", id);
  if (error) return fail("Could not update the cleaner");
  revalidatePath("/admin/cleaners");
  return ok(active ? "Cleaner reactivated" : "Cleaner deactivated");
}

export async function setAssignments(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const wanted = siteIds(fd);
  const supabase = await createClient();
  const { data: current, error } = await supabase.from("site_assignments").select("site_id").eq("cleaner_id", id);
  if (error) return fail("Could not load assignments");
  const have = new Set((current ?? []).map((a) => a.site_id));
  const toAdd = wanted.filter((s) => !have.has(s));
  const toRemove = [...have].filter((s) => !wanted.includes(s));
  if (toAdd.length) {
    const { error: e } = await supabase
      .from("site_assignments")
      .insert(toAdd.map((site_id) => ({ cleaner_id: id, site_id })));
    if (e) return fail("Could not assign sites");
  }
  if (toRemove.length) {
    const { error: e } = await supabase.from("site_assignments").delete().eq("cleaner_id", id).in("site_id", toRemove);
    if (e) return fail("Could not unassign sites");
  }
  revalidatePath("/admin/cleaners");
  return ok("Sites updated");
}
