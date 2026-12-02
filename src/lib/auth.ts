import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type Profile = Tables<"profiles">;

/** The logged-in user's active profile, or null. Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile || !profile.active) return null;
  return profile;
});

export async function requireAdmin(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "admin") redirect("/app");
  return profile;
}

export async function requireCleaner(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "cleaner") redirect("/admin/submissions");
  return profile;
}

/** For route handlers: returns the admin profile or a ready-made error response. */
export async function adminOrResponse(): Promise<{ profile: Profile } | { response: Response }> {
  const profile = await getCurrentProfile();
  if (!profile) return { response: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (profile.role !== "admin") return { response: Response.json({ error: "Forbidden" }, { status: 403 }) };
  return { profile };
}
