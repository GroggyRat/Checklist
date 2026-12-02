"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/forms";
import { Alert } from "@/components/ui";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showSuccess = true,
  "aria-label": ariaLabel,
  "data-testid": testId,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} aria-label={ariaLabel} data-testid={testId}>
      {children}
      {state.error ? (
        <div className="mt-2 w-full basis-full">
          <Alert>{state.error}</Alert>
        </div>
      ) : null}
      {state.ok && showSuccess && state.message ? (
        <div className="mt-2 w-full basis-full">
          <Alert tone="green">{state.message}</Alert>
        </div>
      ) : null}
    </form>
  );
}
