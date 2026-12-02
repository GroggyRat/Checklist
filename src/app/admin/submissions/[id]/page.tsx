import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { adminStatus } from "@/lib/submissions";
import { formatWorkDate } from "@/lib/fiji";
import { formatFijiPhone } from "@/lib/phone";
import { Badge, Card, PageTitle, buttonClass } from "@/components/ui";
import { SubmissionItemsView, SubmissionTimes } from "@/components/SubmissionView";

export const metadata: Metadata = { title: "Submission" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SubmissionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  await requireAdmin();
  const supabase = await createClient();

  const { data: sub } = await supabase
    .from("submissions")
    .select("*, site:sites(name, address), cleaner:profiles(full_name, phone)")
    .eq("id", id)
    .maybeSingle();
  if (!sub) notFound();

  const [{ data: items }, signed] = await Promise.all([
    supabase
      .from("submission_items")
      .select("id, label_snapshot, done, note, sort_order")
      .eq("submission_id", id)
      .order("sort_order"),
    sub.signature_path
      ? supabase.storage.from("signatures").createSignedUrl(sub.signature_path, 300)
      : Promise.resolve(null),
  ]);
  const signatureUrl = signed?.data?.signedUrl ?? null;
  const status = adminStatus(sub);
  const missed = (items ?? []).filter((i) => !i.done).length;

  return (
    <>
      <Link href="/admin/submissions" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand">
        ← Submissions
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle sub={formatWorkDate(sub.work_date)}>{sub.site?.name ?? "Site"}</PageTitle>
        <a href={`/api/submissions/${sub.id}/pdf`} className={buttonClass("primary")} data-testid="download-pdf">
          Download PDF
        </a>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {missed > 0 ? <Badge tone="red">{missed} missed</Badge> : null}
        {sub.general_notes?.trim() ? <Badge tone="amber">Issues reported</Badge> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <Card>
            <dl className="mb-3 grid gap-1 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-gray-500">Cleaner</dt>
                <dd className="font-medium" data-testid="detail-cleaner">{sub.cleaner?.full_name}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Phone</dt>
                <dd className="font-medium">{formatFijiPhone(sub.cleaner?.phone)}</dd>
              </div>
            </dl>
            <SubmissionTimes firstSubmittedAt={sub.first_submitted_at} submittedAt={sub.submitted_at} revision={sub.revision} />
          </Card>
          <SubmissionItemsView items={items ?? []} generalNotes={sub.general_notes} />
        </div>
        <Card className="h-fit">
          <h2 className="mb-2 text-lg font-semibold text-navy">Signature</h2>
          {signatureUrl ? (
            // Short-lived signed URL from a private bucket; next/image would cache it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signatureUrl} alt={`Signature of ${sub.cleaner?.full_name ?? "cleaner"}`} className="w-full rounded border border-gray-200 bg-white" data-testid="signature-img" />
          ) : (
            <p className="text-gray-500">Not signed yet.</p>
          )}
          <p className="mt-2 text-sm text-gray-700">{sub.cleaner?.full_name}</p>
        </Card>
      </div>
    </>
  );
}
