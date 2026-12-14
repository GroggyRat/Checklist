"use client";

import { useActionState, useState } from "react";
import { adminLogin, cleanerLogin, type LoginState } from "./actions";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { cx } from "@/components/ui";

type Tab = "cleaner" | "admin";

export function LoginForms() {
  const [tab, setTab] = useState<Tab>("cleaner");
  return (
    <div>
      <div role="tablist" aria-label="Login type" className="mb-4 grid grid-cols-2 rounded-lg bg-gray-100 p-1">
        {(["cleaner", "admin"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            onClick={() => setTab(t)}
            className={cx(
              "min-h-11 rounded-md text-base font-semibold",
              tab === t ? "bg-white text-navy shadow" : "text-gray-600",
            )}
          >
            {t === "cleaner" ? "Cleaner" : "Admin"}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel-cleaner" aria-labelledby="tab-cleaner" hidden={tab !== "cleaner"}>
        <CleanerForm />
      </div>
      <div role="tabpanel" id="panel-admin" aria-labelledby="tab-admin" hidden={tab !== "admin"}>
        <AdminForm />
      </div>
    </div>
  );
}

function CleanerForm() {
  const [state, action] = useActionState<LoginState, FormData>(cleanerLogin, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field id="phone" label="Phone number" hint="e.g. 604 555 1234">
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="604 555 1234"
          required
        />
      </Field>
      <Field id="pin" label="6-digit PIN">
        <Input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="current-password"
          placeholder="••••••"
          required
          className="tracking-[0.4em]"
        />
      </Field>
      {state.error ? <Alert>{state.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full" pendingText="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}

function AdminForm() {
  const [state, action] = useActionState<LoginState, FormData>(adminLogin, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </Field>
      <Field id="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state.error ? <Alert>{state.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full" pendingText="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
