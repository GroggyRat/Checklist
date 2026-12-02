"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, str, type FormState } from "@/lib/forms";

function refresh(siteId: string) {
  revalidatePath(`/admin/sites/${siteId}/checklist`);
  revalidatePath("/admin/sites");
}

export async function addItem(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const siteId = str(fd, "site_id", 64);
  const label = str(fd, "label", 200);
  const description = str(fd, "description", 1000);
  if (!label) return fail("Enter the item text");
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("checklist_items")
    .select("sort_order")
    .eq("site_id", siteId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("checklist_items").insert({
    site_id: siteId,
    label,
    description: description || null,
    sort_order: (last?.sort_order ?? 0) + 10,
  });
  if (error) return fail("Could not add the item");
  refresh(siteId);
  return ok(`Added “${label}”`);
}

export async function updateItem(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const siteId = str(fd, "site_id", 64);
  const label = str(fd, "label", 200);
  const description = str(fd, "description", 1000);
  if (!label) return fail("Item text can’t be empty");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("checklist_items")
    .update({ label, description: description || null })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return fail("Could not save the item");
  refresh(siteId);
  return ok("Saved");
}

export async function setItemActive(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const siteId = str(fd, "site_id", 64);
  const active = str(fd, "active", 5) === "true";
  const supabase = await createClient();
  const { data, error } = await supabase.from("checklist_items").update({ active }).eq("id", id).select("id");
  if (error || !data?.length) return fail("Could not update the item");
  refresh(siteId);
  return ok();
}

/** Moves an item one place up or down, then renumbers the site's items 10, 20, 30… */
export async function moveItem(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id", 64);
  const siteId = str(fd, "site_id", 64);
  const dir = str(fd, "dir", 4);
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from("checklist_items")
    .select("id, sort_order")
    .eq("site_id", siteId)
    .order("sort_order")
    .order("created_at");
  if (error || !items) return fail("Could not reorder");
  const idx = items.findIndex((i) => i.id === id);
  const target = dir === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || target < 0 || target >= items.length) return ok();
  const order = items.map((i) => i.id);
  [order[idx], order[target]] = [order[target], order[idx]];
  const updates = order
    .map((itemId, i) => ({ id: itemId, sort_order: (i + 1) * 10 }))
    .filter((u) => items.find((i) => i.id === u.id)?.sort_order !== u.sort_order);
  for (const u of updates) {
    const { error: upErr } = await supabase.from("checklist_items").update({ sort_order: u.sort_order }).eq("id", u.id);
    if (upErr) return fail("Could not reorder");
  }
  refresh(siteId);
  return ok();
}
