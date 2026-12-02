"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, str, type FormState } from "@/lib/forms";

export async function createSite(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const name = str(fd, "name", 200);
  const address = str(fd, "address", 500);
  if (!name) return fail("Enter a site name");
  const supabase = await createClient();
  const { error } = await supabase.from("sites").insert({ name, address: address || null });
  if (error) return fail("Could not add the site");
  revalidatePath("/admin/sites");
  return ok(`Added “${name}”`);
}

export async function updateSite(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const name = str(fd, "name", 200);
  const address = str(fd, "address", 500);
  if (!name) return fail("Enter a site name");
  const supabase = await createClient();
  const { error, data } = await supabase.from("sites").update({ name, address: address || null }).eq("id", id).select("id");
  if (error || !data?.length) return fail("Could not save the site");
  revalidatePath("/admin/sites");
  return ok("Saved");
}

export async function setSiteActive(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const active = str(fd, "active", 5) === "true";
  const supabase = await createClient();
  const { error, data } = await supabase.from("sites").update({ active }).eq("id", id).select("id");
  if (error || !data?.length) return fail("Could not update the site");
  revalidatePath("/admin/sites");
  return ok(active ? "Site reactivated" : "Site deactivated");
}
