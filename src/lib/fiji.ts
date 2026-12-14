// Hallmark runs in Vancouver: all "today" logic and times use Pacific Time (UTC-7 year-round since March 2026).
// (Helper names still say "fiji" from the original Fiji build.)
export const FIJI_TZ = "America/Vancouver";

/** Today's date in Vancouver as YYYY-MM-DD. Never use the machine's local date. */
export function fijiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FIJI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Wednesday 2 December 2026" for a YYYY-MM-DD date. */
export function formatWorkDate(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-FJ", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** "6:42 PM" in Vancouver time. */
export function formatFijiTime(ts: string | null | undefined): string {
  if (!ts) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: FIJI_TZ,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ts));
}

/** "2 Dec 2026, 6:42 PM" in Vancouver time. */
export function formatFijiDateTime(ts: string | null | undefined): string {
  if (!ts) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: FIJI_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(ts));
}

export function isIsoDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}
