import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { adminStatus, filtersToQuery, parseFilters, querySubmissions } from "@/lib/submissions";
import { formatFijiTime, formatWorkDate } from "@/lib/fiji";
import { Alert, Badge, EmptyState, PageTitle, buttonClass, inputClass } from "@/components/ui";

export const metadata: Metadata = { title: "Submissions" };

const LIMIT = 500;

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const filters = parseFilters(await searchParams);
  const supabase = await createClient();

  const [{ data: rows, error }, { data: sites }, { data: cleaners }] = await Promise.all([
    querySubmissions(supabase, filters, LIMIT),
    supabase.from("sites").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "cleaner").order("full_name"),
  ]);
  if (error) throw new Error("Could not load submissions");
  const list = rows ?? [];
  const query = filtersToQuery(filters);

  return (
    <>
      <PageTitle
        sub={
          filters.from === filters.to
            ? formatWorkDate(filters.from)
            : `${formatWorkDate(filters.from)} – ${formatWorkDate(filters.to)}`
        }
      >
        Submissions
      </PageTitle>

      <form method="get" className="mb-4 grid gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-6 lg:items-end" aria-label="Filters">
        <div>
          <label htmlFor="f-from" className="mb-1 block text-sm font-semibold">From</label>
          <input id="f-from" name="from" type="date" defaultValue={filters.from} className={inputClass} />
        </div>
        <div>
          <label htmlFor="f-to" className="mb-1 block text-sm font-semibold">To</label>
          <input id="f-to" name="to" type="date" defaultValue={filters.to} className={inputClass} />
        </div>
        <div>
          <label htmlFor="f-site" className="mb-1 block text-sm font-semibold">Site</label>
          <select id="f-site" name="site" defaultValue={filters.site} className={inputClass}>
            <option value="">All sites</option>
            {(sites ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-cleaner" className="mb-1 block text-sm font-semibold">Cleaner</label>
          <select id="f-cleaner" name="cleaner" defaultValue={filters.cleaner} className={inputClass}>
            <option value="">All cleaners</option>
            {(cleaners ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.full_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-status" className="mb-1 block text-sm font-semibold">Status</label>
          <select id="f-status" name="status" defaultValue={filters.status} className={inputClass}>
            <option value="">Any status</option>
            <option value="submitted">Submitted</option>
            <option value="draft">Draft / editing</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonClass("primary", "md", "flex-1")}>Apply</button>
          <Link href="/admin/submissions" className={buttonClass("secondary", "md")}>Reset</Link>
        </div>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600" data-testid="result-count">
          {list.length} submission{list.length === 1 ? "" : "s"}
        </p>
        <a href={`/api/exports/submissions.csv?${query}`} className={buttonClass("secondary", "md")} data-testid="export-csv" download>
          Export CSV
        </a>
      </div>
      {list.length >= LIMIT ? (
        <div className="mb-3">
          <Alert tone="amber">Showing the first {LIMIT}. Narrow the filters to see more (the CSV includes everything).</Alert>
        </div>
      ) : null}

      {list.length === 0 ? (
        <EmptyState title="No submissions">Nothing matches these filters.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-gray-50 text-xs tracking-wide text-gray-600 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2">Date</th>
                <th scope="col" className="px-3 py-2">Site</th>
                <th scope="col" className="px-3 py-2">Cleaner</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">Done</th>
                <th scope="col" className="px-3 py-2">Flags</th>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {list.map((s) => {
                const total = s.submission_items.length;
                const done = s.submission_items.filter((i) => i.done).length;
                const missed = total - done;
                const status = adminStatus(s);
                return (
                  <tr key={s.id} data-testid="submission-row" className="hover:bg-gray-50">
                    <td className="px-3 py-2 whitespace-nowrap">{s.work_date}</td>
                    <td className="px-3 py-2">{s.site?.name}</td>
                    <td className="px-3 py-2">{s.cleaner?.full_name}</td>
                    <td className="px-3 py-2">
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {s.submitted_at ? <span className="ml-1 text-xs text-gray-500">{formatFijiTime(s.submitted_at)}</span> : null}
                      {s.revision > 0 ? <span className="ml-1 text-xs text-gray-500">rev {s.revision}</span> : null}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{done} / {total}</td>
                    <td className="space-x-1 px-3 py-2">
                      {missed > 0 ? <Badge tone="red">{missed} missed</Badge> : null}
                      {s.general_notes?.trim() ? <Badge tone="amber">Issues</Badge> : null}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/admin/submissions/${s.id}`} className="inline-flex min-h-11 items-center px-2 font-semibold text-brand">
                        View<span className="sr-only"> {s.site?.name} {s.cleaner?.full_name} {s.work_date}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
