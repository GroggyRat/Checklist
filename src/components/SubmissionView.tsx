import { Badge, Card } from "@/components/ui";
import { formatFijiDateTime } from "@/lib/fiji";

export type ViewItem = {
  id: string;
  label_snapshot: string;
  description_snapshot?: string | null;
  done: boolean;
  note: string | null;
};

/** Read-only rendering of a submission's items and issues. */
export function SubmissionItemsView({ items, generalNotes }: { items: ViewItem[]; generalNotes: string | null }) {
  const done = items.filter((i) => i.done).length;
  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-navy">Checklist</h2>
          <span className="text-sm font-semibold text-gray-600" data-testid="view-progress">
            {done} / {items.length} done
          </span>
        </div>
        {items.length === 0 ? (
          <p className="text-gray-600">No checklist items.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((i) => (
              <li key={i.id} className="flex gap-3 py-2" data-testid="view-item">
                <span
                  aria-label={i.done ? "Done" : "Not done"}
                  className={
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold " +
                    (i.done ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")
                  }
                >
                  {i.done ? "✓" : "✗"}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{i.label_snapshot}</p>
                  {i.note ? <p className="text-sm whitespace-pre-wrap text-gray-700">Note: {i.note}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="mb-1 text-lg font-semibold text-navy">Issues to report</h2>
        {generalNotes?.trim() ? (
          <p className="whitespace-pre-wrap text-gray-800" data-testid="view-issues">
            {generalNotes}
          </p>
        ) : (
          <p className="text-gray-500">None reported.</p>
        )}
      </Card>
    </div>
  );
}

export function SubmissionTimes({
  firstSubmittedAt,
  submittedAt,
  revision,
}: {
  firstSubmittedAt: string | null;
  submittedAt: string | null;
  revision: number;
}) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-gray-500">First submitted</dt>
        <dd className="font-medium">{formatFijiDateTime(firstSubmittedAt) || "—"}</dd>
      </div>
      <div>
        <dt className="text-gray-500">Last submitted</dt>
        <dd className="font-medium">{formatFijiDateTime(submittedAt) || "—"}</dd>
      </div>
      <div>
        <dt className="text-gray-500">Revision</dt>
        <dd className="font-medium" data-testid="revision">
          <Badge tone="gray">{revision}</Badge>
        </dd>
      </div>
    </dl>
  );
}
