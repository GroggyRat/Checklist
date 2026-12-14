import { formatLocalTime } from "@/lib/time";

export type StatusInfo = {
  key: "not_started" | "in_progress" | "submitted" | "locked";
  label: string;
  tone: "gray" | "blue" | "amber" | "green" | "navy";
};

type SubLike = {
  status: string;
  work_date: string;
  submitted_at: string | null;
  first_submitted_at: string | null;
} | null | undefined;

/** Cleaner-facing status for a site/day. `today` is the Vancouver date (YYYY-MM-DD). */
export function cleanerStatus(sub: SubLike, today: string): StatusInfo {
  if (!sub) return { key: "not_started", label: "Not started", tone: "gray" };
  if (sub.status === "submitted")
    return { key: "submitted", label: `Submitted at ${formatLocalTime(sub.submitted_at)}`, tone: "green" };
  // A draft from a previous day (Vancouver time) can no longer be finished.
  if (sub.work_date < today) return { key: "locked", label: "Locked – not submitted", tone: "navy" };
  return { key: "in_progress", label: "In progress", tone: "blue" };
}
