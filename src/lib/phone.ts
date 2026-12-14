/**
 * Normalises a Canadian (North American) phone number to E.164: +1 followed by 10 digits.
 * Accepts "604 555 1234", "(604) 555-1234", "604.555.1234", "1 604 555 1234", "+1-604-555-1234".
 * Area code and exchange can't start with 0 or 1 (North American numbering rules).
 */
export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

export const PHONE_ERROR = "Enter a 10-digit Canadian phone number, e.g. 604 555 1234.";

export function normalizePhone(input: string): PhoneResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: PHONE_ERROR };
  // Only digits, spaces, dashes, dots, brackets and one leading + are allowed.
  if (!/^\+?[\d\s\-.()]+$/.test(raw)) return { ok: false, error: PHONE_ERROR };
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  let local: string;
  if (digits.length === 10 && !hasPlus) {
    local = digits;
  } else if (digits.length === 11 && digits.startsWith("1")) {
    local = digits.slice(1);
  } else {
    return { ok: false, error: PHONE_ERROR };
  }
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(local)) return { ok: false, error: PHONE_ERROR };
  return { ok: true, e164: `+1${local}` };
}

/** Synthetic auth email for a cleaner: <E.164 digits without +>@<domain>. */
export function cleanerEmail(e164: string, domain: string): string {
  return `${e164.replace(/^\+/, "")}@${domain}`;
}

/** "(604) 555-1234". Anything else (e.g. an old Fiji number) is shown as stored. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}
