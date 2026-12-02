"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanerEmail, isValidPin, normalizeFijiPhone } from "@/lib/phone";
import { cleanerEmailDomain } from "@/lib/env";

export type LoginState = { error?: string };

const GENERIC_CLEANER_ERROR = "Phone number or PIN is incorrect";
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export async function cleanerLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const phoneRaw = String(formData.get("phone") ?? "");
  const pin = String(formData.get("pin") ?? "");

  const phone = normalizeFijiPhone(phoneRaw);
  if (!phone.ok) return { error: phone.error };

  const admin = createAdminClient();

  // 1. Lockout check
  const { data: attempt } = await admin
    .from("login_attempts")
    .select("failed_count, locked_until")
    .eq("phone", phone.e164)
    .maybeSingle();
  if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
    const minutes = Math.max(1, Math.ceil((new Date(attempt.locked_until).getTime() - Date.now()) / 60000));
    return { error: `Too many attempts, try again in ${minutes} minute${minutes === 1 ? "" : "s"}` };
  }

  const recordFailure = async () => {
    // A lock that has expired starts a fresh count.
    const expired = attempt?.locked_until && new Date(attempt.locked_until).getTime() <= Date.now();
    const count = (expired ? 0 : (attempt?.failed_count ?? 0)) + 1;
    const lockedUntil = count >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null;
    await admin
      .from("login_attempts")
      .upsert({ phone: phone.e164, failed_count: count, locked_until: lockedUntil });
    if (lockedUntil) return { error: `Too many attempts, try again in ${LOCK_MINUTES} minutes` };
    return { error: GENERIC_CLEANER_ERROR };
  };

  if (!isValidPin(pin)) return recordFailure();

  // 2. Sign in with the synthetic email + PIN
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanerEmail(phone.e164, cleanerEmailDomain()),
    password: pin,
  });
  if (error || !data.user) return recordFailure();

  // 3. Must be an active cleaner
  const { data: profile } = await admin
    .from("profiles")
    .select("role, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile || profile.role !== "cleaner" || !profile.active) {
    await supabase.auth.signOut();
    return recordFailure();
  }

  // 4. Success resets the counter
  await admin.from("login_attempts").delete().eq("phone", phone.e164);
  redirect("/app");
}

export async function adminLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const generic = { error: "Email or password is incorrect" };
  if (!email || !password) return generic;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return generic;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile || profile.role !== "admin" || !profile.active) {
    await supabase.auth.signOut();
    return generic;
  }
  redirect("/admin/submissions");
}
