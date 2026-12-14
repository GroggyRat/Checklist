import type { NextRequest } from "next/server";
import { adminOrResponse } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseFilters, querySubmissions } from "@/lib/submissions";
import { BOM, SUBMISSIONS_CSV_HEADER, csvRow } from "@/lib/csv";
import { formatLocalDateTime } from "@/lib/time";

export async function GET(req: NextRequest) {
  const auth = await adminOrResponse();
  if ("response" in auth) return auth.response;

  const filters = parseFilters(req.nextUrl.searchParams);
  const supabase = await createClient();
  const { data, error } = await querySubmissions(supabase, filters, 10000);
  if (error) return Response.json({ error: "Could not export" }, { status: 500 });

  const lines = [csvRow(SUBMISSIONS_CSV_HEADER)];
  for (const s of data ?? []) {
    const base = [
      s.work_date,
      s.site?.name ?? "",
      s.cleaner?.full_name ?? "",
      s.cleaner?.phone ?? "",
      s.status,
      formatLocalDateTime(s.submitted_at),
      s.revision,
    ];
    const items = [...s.submission_items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    if (items.length === 0) lines.push(csvRow([...base, "", "", "", s.general_notes ?? ""]));
    for (const i of items) {
      lines.push(csvRow([...base, i.label_snapshot, i.done ? "yes" : "no", i.note ?? "", s.general_notes ?? ""]));
    }
  }

  return new Response(BOM + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="eod-submissions-${filters.from}-to-${filters.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
