import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCleaner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fijiToday, formatFijiTime, formatWorkDate } from "@/lib/fiji";
import { Alert, PageTitle } from "@/components/ui";
import { ChecklistForm } from "./ChecklistForm";
import { EditButton } from "./EditButton";
import { SubmissionItemsView } from "@/components/SubmissionView";

export const metadata: Metadata = { title: "Checklist" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SitePage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const { siteId } = await params;
  const { submitted } = await searchParams;
  if (!UUID.test(siteId)) notFound();

  const profile = await requireCleaner();
  const supabase = await createClient();
  const today = fijiToday();

  const { data: assignment } = await supabase
    .from("site_assignments")
    .select("site:sites(id, name, address, active)")
    .eq("cleaner_id", profile.id)
    .eq("site_id", siteId)
    .maybeSingle();
  const site = assignment?.site;
  if (!site || !site.active) notFound();

  // Rule 2: create today's draft (with a snapshot of the checklist) if needed.
  const { data: submissionId, error: startErr } = await supabase.rpc("start_submission", { p_site_id: siteId });
  if (startErr || !submissionId) {
    return (
      <>
        <PageTitle sub={formatWorkDate(today)}>{site.name}</PageTitle>
        <Alert>{startErr?.message ?? "Could not open today’s checklist."}</Alert>
      </>
    );
  }

  const [{ data: sub }, { data: items }] = await Promise.all([
    supabase.from("submissions").select("*").eq("id", submissionId).single(),
    supabase
      .from("submission_items")
      .select("id, label_snapshot, description_snapshot, done, note, sort_order")
      .eq("submission_id", submissionId)
      .order("sort_order", { ascending: true }),
  ]);
  if (!sub) notFound();

  const header = (
    <div className="mb-4">
      <Link href="/app" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand">
        ← Today
      </Link>
      <PageTitle sub={`${formatWorkDate(sub.work_date)}${site.address ? ` · ${site.address}` : ""}`}>{site.name}</PageTitle>
    </div>
  );

  if (sub.status === "submitted") {
    return (
      <>
        {header}
        <div className="space-y-4">
          <div
            data-testid="submitted-banner"
            className="rounded-xl bg-green-50 p-5 text-center ring-1 ring-green-200"
          >
            <p className="text-4xl" aria-hidden="true">✓</p>
            <p className="text-xl font-bold text-green-900">
              {submitted ? "Checklist submitted" : "Submitted"} at {formatFijiTime(sub.submitted_at)}
            </p>
            <p className="text-green-900/80">
              Thanks, {profile.full_name.split(" ")[0]}! You can still make changes until midnight.
            </p>
          </div>
          <EditButton submissionId={sub.id} />
          <SubmissionItemsView items={items ?? []} generalNotes={sub.general_notes} />
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <ChecklistForm
        key={`${sub.id}-${sub.revision}-${sub.status}`}
        submissionId={sub.id}
        cleanerName={profile.full_name}
        isResubmit={Boolean(sub.first_submitted_at)}
        initialNotes={sub.general_notes ?? ""}
        initialItems={(items ?? []).map((i) => ({
          id: i.id,
          label: i.label_snapshot,
          description: i.description_snapshot,
          done: i.done,
          note: i.note ?? "",
        }))}
      />
    </>
  );
}
