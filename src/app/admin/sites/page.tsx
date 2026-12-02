import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, Card, EmptyState, Field, Input, PageTitle } from "@/components/ui";
import { createSite, setSiteActive, updateSite } from "./actions";

export const metadata: Metadata = { title: "Sites" };

export default async function SitesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: sites, error } = await supabase
    .from("sites")
    .select("id, name, address, active, checklist_items(count), site_assignments(count)")
    .order("active", { ascending: false })
    .order("name");
  if (error) throw new Error("Could not load sites");

  return (
    <>
      <PageTitle sub="Places your cleaners work. Each site has its own checklist.">Sites</PageTitle>

      <Card className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-navy">Add a site</h2>
        <ActionForm action={createSite} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end" aria-label="Add site">
          <Field id="new-site-name" label="Site name">
            <Input id="new-site-name" name="name" required maxLength={200} />
          </Field>
          <Field id="new-site-address" label="Address (optional)">
            <Input id="new-site-address" name="address" maxLength={500} />
          </Field>
          <SubmitButton pendingText="Adding…">Add site</SubmitButton>
        </ActionForm>
      </Card>

      {!sites?.length ? (
        <EmptyState title="No sites yet">Add your first site above.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Sites">
          {sites.map((s) => {
            const itemCount = s.checklist_items?.[0]?.count ?? 0;
            const cleanerCount = s.site_assignments?.[0]?.count ?? 0;
            return (
              <li key={s.id} data-testid="site-row" data-site-name={s.name}>
                <Card className={s.active ? "" : "opacity-70"}>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-navy">{s.name}</h3>
                    {s.active ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}
                    <span className="text-sm text-gray-600">
                      {itemCount} checklist item{itemCount === 1 ? "" : "s"} · {cleanerCount} cleaner
                      {cleanerCount === 1 ? "" : "s"}
                    </span>
                    <Link
                      href={`/admin/sites/${s.id}/checklist`}
                      className="ml-auto inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-brand hover:bg-brand-50"
                    >
                      Edit checklist →
                    </Link>
                  </div>
                  <ActionForm
                    action={updateSite}
                    className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
                    aria-label={`Edit ${s.name}`}
                  >
                    <input type="hidden" name="id" value={s.id} />
                    <Field id={`name-${s.id}`} label="Site name">
                      <Input id={`name-${s.id}`} name="name" defaultValue={s.name} required maxLength={200} />
                    </Field>
                    <Field id={`address-${s.id}`} label="Address">
                      <Input id={`address-${s.id}`} name="address" defaultValue={s.address ?? ""} maxLength={500} />
                    </Field>
                    <SubmitButton variant="secondary">Save</SubmitButton>
                  </ActionForm>
                  <ActionForm action={setSiteActive} className="mt-3" aria-label={`${s.active ? "Deactivate" : "Reactivate"} ${s.name}`}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={s.active ? "false" : "true"} />
                    <SubmitButton variant={s.active ? "ghost" : "secondary"} size="sm">
                      {s.active ? "Deactivate site" : "Reactivate site"}
                    </SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
