import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addDays, fijiToday, isIsoDate } from "@/lib/fiji";

export type Filters = {
  from: string;
  to: string;
  site: string;
  cleaner: string;
  status: "" | "draft" | "submitted";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RANGE_DAYS = 366;

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function get(p: Params, key: string): string {
  const v = p instanceof URLSearchParams ? p.get(key) : p[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Parses filters from the URL. Date range defaults to today (Fiji). */
export function parseFilters(p: Params): Filters {
  const today = fijiToday();
  let from = isIsoDate(get(p, "from")) ? get(p, "from") : today;
  let to = isIsoDate(get(p, "to")) ? get(p, "to") : from > today ? from : today;
  if (to < from) [from, to] = [to, from];
  if (addDays(from, MAX_RANGE_DAYS) < to) from = addDays(to, -MAX_RANGE_DAYS);
  const site = UUID.test(get(p, "site")) ? get(p, "site") : "";
  const cleaner = UUID.test(get(p, "cleaner")) ? get(p, "cleaner") : "";
  const s = get(p, "status");
  const status = s === "draft" || s === "submitted" ? s : "";
  return { from, to, site, cleaner, status };
}

export function filtersToQuery(f: Filters): string {
  const q = new URLSearchParams({ from: f.from, to: f.to });
  if (f.site) q.set("site", f.site);
  if (f.cleaner) q.set("cleaner", f.cleaner);
  if (f.status) q.set("status", f.status);
  return q.toString();
}


export async function querySubmissions(supabase: SupabaseClient<Database>, f: Filters, limit = 1000) {
  let q = supabase
    .from("submissions")
    .select(
      "id, work_date, status, general_notes, submitted_at, first_submitted_at, revision, " +
        "site:sites(id, name), cleaner:profiles(id, full_name, phone), " +
        "submission_items(id, label_snapshot, sort_order, done, note)",
    )
    .gte("work_date", f.from)
    .lte("work_date", f.to)
    .order("work_date", { ascending: false })
    .order("submitted_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (f.site) q = q.eq("site_id", f.site);
  if (f.cleaner) q = q.eq("cleaner_id", f.cleaner);
  if (f.status) q = q.eq("status", f.status);
  return q.overrideTypes<SubmissionRow[], { merge: false }>();
}

export type SubmissionRow = {
  id: string;
  work_date: string;
  status: string;
  general_notes: string | null;
  submitted_at: string | null;
  first_submitted_at: string | null;
  revision: number;
  site: { id: string; name: string } | null;
  cleaner: { id: string; full_name: string; phone: string | null } | null;
  submission_items: Array<{ id: string; label_snapshot: string; sort_order: number | null; done: boolean; note: string | null }>;
};

export function adminStatus(s: { status: string; first_submitted_at: string | null }) {
  if (s.status === "submitted") return { label: "Submitted", tone: "green" as const };
  if (s.first_submitted_at) return { label: "Editing (was submitted)", tone: "amber" as const };
  return { label: "Draft", tone: "blue" as const };
}
