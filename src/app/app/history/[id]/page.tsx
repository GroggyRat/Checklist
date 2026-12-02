import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCleaner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fijiToday, formatWorkDate } from "@/lib/fiji";
import { cleanerStatus } from "@/lib/status";
import { Alert, Badge, Card, PageTitle, buttonClass } from "@/components/ui";
import { SubmissionItemsView, SubmissionTimes } from "@/components/SubmissionView";

export const metadata: Metadata = { title: "Checklist" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function HistoryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const profile = await requireCleaner();
  const supabase = await createClient();
  const today = fijiToday();

  const { data: sub } = await supabase
    .from("submissions")
    .select("*, site:sites(name)")
    .eq("id", id)
    .eq("cleaner_id", profile.id)
    .maybeSingle();
  if (!sub) notFound();

  const { data: items } = await supabase
    .from("submission_items")
    .select("id, label_snapshot, done, note, sort_order")
    .eq("submission_id", id)
    .order("sort_order", { ascending: true });

  const status = cleanerStatus(sub, today);
  const isToday = sub.work_date === today;

  return (
    <>
      <Link href="/app/history" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand">
        ← History
      </Link>
      <PageTitle sub={formatWorkDate(sub.work_date)}>{sub.site?.name ?? "Site"}</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {status.key === "locked" ? <span className="text-sm text-gray-600">Read-only after midnight (Fiji time)</span> : null}
      </div>
      {isToday ? (
        <div className="mb-4">
          <Link href={`/app/sites/${sub.site_id}`} className={buttonClass("primary", "lg", "w-full")}>
            Open today’s checklist
          </Link>
        </div>
      ) : null}
      {status.key === "locked" && sub.status !== "submitted" ? (
        <div className="mb-4">
          <Alert tone="amber">This checklist was never submitted.</Alert>
        </div>
      ) : null}
      <Card className="mb-4">
        <SubmissionTimes firstSubmittedAt={sub.first_submitted_at} submittedAt={sub.submitted_at} revision={sub.revision} />
      </Card>
      <SubmissionItemsView items={items ?? []} generalNotes={sub.general_notes} />
    </>
  );
}
