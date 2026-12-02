import type { Metadata } from "next";
import Link from "next/link";
import { requireCleaner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fijiToday, formatWorkDate } from "@/lib/fiji";
import { cleanerStatus } from "@/lib/status";
import { Badge, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const profile = await requireCleaner();
  const supabase = await createClient();
  const today = fijiToday();
  const { data: subs, error } = await supabase
    .from("submissions")
    .select("id, site_id, status, work_date, submitted_at, first_submitted_at, revision, site:sites(name)")
    .eq("cleaner_id", profile.id)
    .order("work_date", { ascending: false })
    .limit(100);
  if (error) throw new Error("Could not load history");

  return (
    <>
      <PageTitle sub="Your last 100 checklists">History</PageTitle>
      {!subs?.length ? (
        <EmptyState title="Nothing here yet">Your submitted checklists will appear here.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {subs.map((s) => {
            const status = cleanerStatus(s, today);
            return (
              <li key={s.id}>
                <Link
                  href={`/app/history/${s.id}`}
                  data-testid="history-row"
                  className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm hover:border-brand"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">{s.site?.name ?? "Site"}</p>
                    <p className="text-sm text-gray-600">{formatWorkDate(s.work_date)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    {status.key === "locked" ? (
                      <span className="text-xs text-gray-500">{s.status === "submitted" ? "Submitted" : "Not submitted"}</span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
