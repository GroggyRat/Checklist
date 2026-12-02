import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCleaner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fijiToday, formatWorkDate } from "@/lib/fiji";
import { cleanerStatus } from "@/lib/status";
import { Badge, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const profile = await requireCleaner();
  const supabase = await createClient();
  const today = fijiToday();

  const [{ data: assignments, error }, { data: subs }] = await Promise.all([
    supabase
      .from("site_assignments")
      .select("site:sites(id, name, address, active)")
      .eq("cleaner_id", profile.id),
    supabase
      .from("submissions")
      .select("site_id, status, work_date, submitted_at, first_submitted_at")
      .eq("cleaner_id", profile.id)
      .eq("work_date", today),
  ]);

  if (error) throw new Error("Could not load your sites");

  const sites = (assignments ?? [])
    .map((a) => a.site)
    .filter((s): s is NonNullable<typeof s> => Boolean(s && s.active))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (sites.length === 1) redirect(`/app/sites/${sites[0].id}`);

  const bySite = new Map((subs ?? []).map((s) => [s.site_id, s]));

  return (
    <>
      <PageTitle sub={formatWorkDate(today)}>Today</PageTitle>
      {sites.length === 0 ? (
        <EmptyState title="No sites assigned">Ask your supervisor to assign you to a site.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Your sites">
          {sites.map((site) => {
            const status = cleanerStatus(bySite.get(site.id), today);
            return (
              <li key={site.id}>
                <Link
                  href={`/app/sites/${site.id}`}
                  data-testid="site-card"
                  className="flex min-h-20 items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm hover:border-brand"
                >
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold text-navy">{site.name}</p>
                    {site.address ? <p className="truncate text-sm text-gray-600">{site.address}</p> : null}
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
