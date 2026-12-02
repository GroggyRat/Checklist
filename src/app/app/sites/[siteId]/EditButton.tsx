"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reopenChecklist } from "./actions";
import { Alert, Button } from "@/components/ui";
import { useOnline } from "@/components/OnlineStatus";

export function EditButton({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        size="lg"
        variant="secondary"
        className="w-full"
        disabled={pending || !online}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await reopenChecklist(submissionId);
            if (!r.ok) setError(r.error);
            else {
              router.replace("?");
              router.refresh();
            }
          })
        }
      >
        {pending ? "Opening…" : "Edit (until midnight)"}
      </Button>
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
