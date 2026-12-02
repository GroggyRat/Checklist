"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCleaner } from "@/lib/auth";

export type ActionResult = { ok: true } | { ok: false; error: string };

const MAX_SIGNATURE_BYTES = 900_000;

function friendly(message: string | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  // Messages raised by our SQL functions are written for cleaners already.
  return message;
}

export async function submitChecklist(submissionId: string, signatureDataUrl: string): Promise<ActionResult> {
  const profile = await requireCleaner();
  const supabase = await createClient();

  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(signatureDataUrl ?? "");
  if (!match) return { ok: false, error: "Please sign before submitting" };
  const png = Buffer.from(match[1], "base64");
  if (png.length < 100 || png.length > MAX_SIGNATURE_BYTES) return { ok: false, error: "Please sign again" };

  const { data: sub, error: subErr } = await supabase
    .from("submissions")
    .select("id, cleaner_id, site_id, status, revision, first_submitted_at")
    .eq("id", submissionId)
    .maybeSingle();
  if (subErr || !sub || sub.cleaner_id !== profile.id) return { ok: false, error: "Submission not found" };
  if (sub.status !== "draft") return { ok: false, error: "Already submitted. Tap Edit to make changes." };

  // Validate items before uploading anything (the SQL function re-checks).
  const { data: items } = await supabase
    .from("submission_items")
    .select("done, note")
    .eq("submission_id", submissionId);
  const missing = (items ?? []).filter((i) => !i.done && !(i.note ?? "").trim()).length;
  if (missing > 0) {
    return { ok: false, error: `Tick every item or add a note explaining why it was not done (${missing} left)` };
  }

  const revision = sub.first_submitted_at ? sub.revision + 1 : sub.revision;
  const path = `${sub.id}/${revision}.png`;
  const { error: upErr } = await supabase.storage
    .from("signatures")
    .upload(path, png, { contentType: "image/png", upsert: true });
  if (upErr) return { ok: false, error: "Could not save your signature. Check your connection and try again." };

  const { error } = await supabase.rpc("submit_submission", { p_submission_id: submissionId });
  if (error) return { ok: false, error: friendly(error.message) };

  revalidatePath("/app");
  revalidatePath(`/app/sites/${sub.site_id}`);
  return { ok: true };
}

export async function reopenChecklist(submissionId: string): Promise<ActionResult> {
  await requireCleaner();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reopen_submission", { p_submission_id: submissionId });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/app");
  revalidatePath(`/app/sites/${data?.site_id ?? ""}`);
  return { ok: true };
}
