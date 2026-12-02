import { formatFijiTime } from "@/lib/fiji";

export type StatusInfo = {
  key: "not_started" | "in_progress" | "editing" | "submitted" | "locked";
  label: string;
  tone: "gray" | "blue" | "amber" | "green" | "navy";
};

type SubLike = {
  status: string;
  work_date: string;
  submitted_at: string | null;
  first_submitted_at: string | null;
} | null | undefined;

/** Cleaner-facing status for a site/day. `today` is the Fiji date (YYYY-MM-DD). */
export function cleanerStatus(sub: SubLike, today: string): StatusInfo {
  if (!sub) return { key: "not_started", label: "Not started", tone: "gray" };
  if (sub.work_date < today) return { key: "locked", label: "Locked", tone: "navy" };
  if (sub.status === "submitted")
    return { key: "submitted", label: `Submitted at ${formatFijiTime(sub.submitted_at)}`, tone: "green" };
  if (sub.first_submitted_at) return { key: "editing", label: "Editing – not re-submitted", tone: "amber" };
  return { key: "in_progress", label: "In progress", tone: "blue" };
}
