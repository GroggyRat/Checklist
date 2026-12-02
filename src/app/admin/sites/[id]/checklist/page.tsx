import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Alert, Badge, Card, EmptyState, Field, Input, PageTitle } from "@/components/ui";
import { addItem, moveItem, setItemActive, updateItem } from "./actions";

export const metadata: Metadata = { title: "Checklist builder" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ChecklistBuilder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: site }, { data: items }] = await Promise.all([
    supabase.from("sites").select("id, name, active").eq("id", id).maybeSingle(),
    supabase
      .from("checklist_items")
      .select("id, label, description, sort_order, active")
      .eq("site_id", id)
      .order("sort_order")
      .order("created_at"),
  ]);
  if (!site) notFound();
  const all = items ?? [];
  const activeCount = all.filter((i) => i.active).length;

  return (
    <>
      <Link href="/admin/sites" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand">
        ← Sites
      </Link>
      <PageTitle sub={`${activeCount} active item${activeCount === 1 ? "" : "s"}. Changes apply to checklists started from now on.`}>
        {site.name} — checklist
      </PageTitle>
      {!site.active ? (
        <div className="mb-4">
          <Alert tone="amber">This site is inactive. Cleaners can’t see it.</Alert>
        </div>
      ) : null}

      {all.length === 0 ? (
        <div className="mb-6">
          <EmptyState title="No items yet">Add the first thing cleaners should check off.</EmptyState>
        </div>
      ) : (
        <ol className="mb-6 space-y-2" aria-label="Checklist items">
          {all.map((item, idx) => (
            <li key={item.id} data-testid="builder-item" data-label={item.label} data-active={item.active}>
              <Card className={item.active ? "" : "bg-gray-50 opacity-70"}>
                <div className="flex flex-wrap items-start gap-2">
                  <span className="mt-2 w-8 shrink-0 text-center font-bold text-gray-400">{idx + 1}</span>
                  <ActionForm
                    action={updateItem}
                    showSuccess={false}
                    className="grid min-w-0 flex-1 gap-2 md:grid-cols-[2fr_3fr_auto] md:items-end"
                    aria-label={`Edit item ${idx + 1}`}
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="site_id" value={id} />
                    <Field id={`label-${item.id}`} label="Item">
                      <Input id={`label-${item.id}`} name="label" defaultValue={item.label} required maxLength={200} />
                    </Field>
                    <Field id={`desc-${item.id}`} label="Description (optional)">
                      <Input id={`desc-${item.id}`} name="description" defaultValue={item.description ?? ""} maxLength={1000} />
                    </Field>
                    <SubmitButton variant="secondary">Save</SubmitButton>
                  </ActionForm>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-10">
                  {!item.active ? <Badge tone="gray">Inactive</Badge> : null}
                  <ActionForm action={moveItem} showSuccess={false} aria-label={`Move ${item.label} up`}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="site_id" value={id} />
                    <input type="hidden" name="dir" value="up" />
                    <SubmitButton variant="secondary" size="sm" disabled={idx === 0} aria-label={`Move ${item.label} up`} pendingText="…">
                      ↑ Up
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={moveItem} showSuccess={false} aria-label={`Move ${item.label} down`}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="site_id" value={id} />
                    <input type="hidden" name="dir" value="down" />
                    <SubmitButton
                      variant="secondary"
                      size="sm"
                      disabled={idx === all.length - 1}
                      aria-label={`Move ${item.label} down`}
                      pendingText="…"
                    >
                      ↓ Down
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={setItemActive} showSuccess={false} aria-label={`${item.active ? "Deactivate" : "Reactivate"} ${item.label}`}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="site_id" value={id} />
                    <input type="hidden" name="active" value={item.active ? "false" : "true"} />
                    <SubmitButton variant="ghost" size="sm" aria-label={`${item.active ? "Deactivate" : "Reactivate"} ${item.label}`}>
                      {item.active ? "Deactivate" : "Reactivate"}
                    </SubmitButton>
                  </ActionForm>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-navy">Add an item</h2>
        <ActionForm action={addItem} resetOnSuccess className="grid gap-3 md:grid-cols-[2fr_3fr_auto] md:items-end" aria-label="Add item">
          <input type="hidden" name="site_id" value={id} />
          <Field id="new-item-label" label="Item">
            <Input id="new-item-label" name="label" required maxLength={200} placeholder="e.g. Empty all bins" />
          </Field>
          <Field id="new-item-desc" label="Description (optional)">
            <Input id="new-item-desc" name="description" maxLength={1000} placeholder="e.g. Replace liners" />
          </Field>
          <SubmitButton pendingText="Adding…">Add item</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
