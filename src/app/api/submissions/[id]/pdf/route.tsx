import { renderToBuffer } from "@react-pdf/renderer";
import { adminOrResponse } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EodDocument } from "@/lib/pdf/EodDocument";
import { adminStatus } from "@/lib/submissions";
import { formatFijiDateTime } from "@/lib/fiji";
import { formatFijiPhone } from "@/lib/phone";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await adminOrResponse();
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  if (!UUID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const { data: sub } = await supabase
    .from("submissions")
    .select("*, site:sites(name, address), cleaner:profiles(full_name, phone)")
    .eq("id", id)
    .maybeSingle();
  if (!sub) return Response.json({ error: "Not found" }, { status: 404 });

  const { data: items } = await supabase
    .from("submission_items")
    .select("label_snapshot, done, note, sort_order")
    .eq("submission_id", id)
    .order("sort_order");

  let signature: Buffer | null = null;
  if (sub.signature_path) {
    const { data: blob } = await supabase.storage.from("signatures").download(sub.signature_path);
    if (blob) signature = Buffer.from(await blob.arrayBuffer());
  }

  const pdf = await renderToBuffer(
    <EodDocument
      d={{
        siteName: sub.site?.name ?? "Site",
        siteAddress: sub.site?.address ?? null,
        cleanerName: sub.cleaner?.full_name ?? "",
        cleanerPhone: formatFijiPhone(sub.cleaner?.phone),
        workDate: sub.work_date,
        status: adminStatus(sub).label,
        firstSubmitted: formatFijiDateTime(sub.first_submitted_at),
        lastSubmitted: formatFijiDateTime(sub.submitted_at),
        revision: sub.revision,
        items: (items ?? []).map((i) => ({ label: i.label_snapshot, done: i.done, note: i.note })),
        generalNotes: sub.general_notes,
        signature,
        generatedAt: formatFijiDateTime(new Date().toISOString()),
      }}
    />,
  );

  const safeSite = (sub.site?.name ?? "site").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="eod-${safeSite || "site"}-${sub.work_date}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
