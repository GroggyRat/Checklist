import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, Card, EmptyState, Field, Input, PageTitle } from "@/components/ui";
import { formatFijiPhone } from "@/lib/phone";
import { createCleaner, resetPin, setAssignments, setCleanerActive, updateCleaner } from "./actions";

export const metadata: Metadata = { title: "Cleaners" };

type SiteOpt = { id: string; name: string; active: boolean };

function SiteCheckboxes({ sites, selected, idPrefix }: { sites: SiteOpt[]; selected: Set<string>; idPrefix: string }) {
  if (!sites.length) return <p className="text-sm text-gray-500">No sites yet — add one on the Sites page.</p>;
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold text-gray-800">Assigned sites</legend>
      <div className="grid gap-1 sm:grid-cols-2">
        {sites.map((s) => (
          <label key={s.id} htmlFor={`${idPrefix}-${s.id}`} className="flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-gray-50">
            <input
              id={`${idPrefix}-${s.id}`}
              type="checkbox"
              name="site_ids"
              value={s.id}
              defaultChecked={selected.has(s.id)}
              className="h-5 w-5 accent-brand"
            />
            <span>
              {s.name}
              {!s.active ? <span className="text-gray-500"> (inactive)</span> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PinFields({ idPrefix }: { idPrefix: string }) {
  return (
    <>
      <Field id={`${idPrefix}-pin`} label="6-digit PIN">
        <Input
          id={`${idPrefix}-pin`}
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="new-password"
          required
        />
      </Field>
      <Field id={`${idPrefix}-pin-confirm`} label="Confirm PIN">
        <Input
          id={`${idPrefix}-pin-confirm`}
          name="pin_confirm"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="new-password"
          required
        />
      </Field>
    </>
  );
}

export default async function CleanersPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: cleaners, error }, { data: sites }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, active, site_assignments(site_id)")
      .eq("role", "cleaner")
      .order("active", { ascending: false })
      .order("full_name"),
    supabase.from("sites").select("id, name, active").order("active", { ascending: false }).order("name"),
  ]);
  if (error) throw new Error("Could not load cleaners");
  const siteList = sites ?? [];
  const siteName = new Map(siteList.map((s) => [s.id, s.name]));

  return (
    <>
      <PageTitle sub="Cleaners log in with their phone number and a 6-digit PIN.">Cleaners</PageTitle>

      <Card className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-navy">Add a cleaner</h2>
        <ActionForm action={createCleaner} resetOnSuccess className="grid gap-3 sm:grid-cols-2" aria-label="Add cleaner">
          <Field id="new-name" label="Full name">
            <Input id="new-name" name="full_name" required maxLength={120} autoComplete="off" />
          </Field>
          <Field id="new-phone" label="Phone number" hint="Fiji mobile, e.g. 712 3456">
            <Input id="new-phone" name="phone" type="tel" inputMode="tel" required autoComplete="off" />
          </Field>
          <PinFields idPrefix="new" />
          <div className="sm:col-span-2">
            <SiteCheckboxes sites={siteList.filter((s) => s.active)} selected={new Set()} idPrefix="new-site" />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton pendingText="Adding…">Add cleaner</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      {!cleaners?.length ? (
        <EmptyState title="No cleaners yet">Add your first cleaner above.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Cleaners">
          {cleaners.map((c) => {
            const assigned = new Set(c.site_assignments.map((a) => a.site_id));
            const names = [...assigned].map((id) => siteName.get(id)).filter(Boolean);
            return (
              <li key={c.id} data-testid="cleaner-row" data-cleaner-name={c.full_name}>
                <Card className={c.active ? "" : "bg-gray-50"}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-navy">{c.full_name}</h3>
                    {c.active ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}
                    <span className="text-gray-700">{formatFijiPhone(c.phone)}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-600">
                    Sites: {names.length ? names.join(", ") : <span className="italic">none</span>}
                  </p>
                  <details className="group mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand">
                      Manage
                    </summary>
                    <div className="mt-3 grid gap-4 lg:grid-cols-2">
                      <div className="rounded-lg border border-gray-200 p-3">
                        <h4 className="mb-2 font-semibold">Details</h4>
                        <ActionForm action={updateCleaner} className="grid gap-3" aria-label={`Edit ${c.full_name}`}>
                          <input type="hidden" name="id" value={c.id} />
                          <Field id={`name-${c.id}`} label="Full name">
                            <Input id={`name-${c.id}`} name="full_name" defaultValue={c.full_name} required />
                          </Field>
                          <Field id={`phone-${c.id}`} label="Phone number">
                            <Input id={`phone-${c.id}`} name="phone" type="tel" defaultValue={formatFijiPhone(c.phone)} required />
                          </Field>
                          <div>
                            <SubmitButton variant="secondary">Save details</SubmitButton>
                          </div>
                        </ActionForm>
                      </div>
                      <div className="rounded-lg border border-gray-200 p-3">
                        <h4 className="mb-2 font-semibold">Assigned sites</h4>
                        <ActionForm action={setAssignments} className="grid gap-3" aria-label={`Sites for ${c.full_name}`}>
                          <input type="hidden" name="id" value={c.id} />
                          <SiteCheckboxes sites={siteList} selected={assigned} idPrefix={`site-${c.id}`} />
                          <div>
                            <SubmitButton variant="secondary">Save sites</SubmitButton>
                          </div>
                        </ActionForm>
                      </div>
                      <div className="rounded-lg border border-gray-200 p-3">
                        <h4 className="mb-2 font-semibold">Reset PIN</h4>
                        <ActionForm action={resetPin} resetOnSuccess className="grid gap-3 sm:grid-cols-2" aria-label={`Reset PIN for ${c.full_name}`}>
                          <input type="hidden" name="id" value={c.id} />
                          <PinFields idPrefix={`reset-${c.id}`} />
                          <div className="sm:col-span-2">
                            <SubmitButton variant="secondary">Reset PIN</SubmitButton>
                          </div>
                        </ActionForm>
                      </div>
                      <div className="rounded-lg border border-gray-200 p-3">
                        <h4 className="mb-2 font-semibold">{c.active ? "Deactivate" : "Reactivate"}</h4>
                        <p className="mb-2 text-sm text-gray-600">
                          {c.active
                            ? "They won’t be able to log in. Their past checklists are kept."
                            : "They’ll be able to log in again with their current PIN."}
                        </p>
                        <ActionForm action={setCleanerActive} aria-label={`${c.active ? "Deactivate" : "Reactivate"} ${c.full_name}`}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="active" value={c.active ? "false" : "true"} />
                          <SubmitButton variant={c.active ? "danger" : "primary"}>
                            {c.active ? "Deactivate cleaner" : "Reactivate cleaner"}
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    </div>
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
