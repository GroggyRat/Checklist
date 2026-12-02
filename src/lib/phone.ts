/**
 * Normalises a Fiji mobile number to E.164 (+679 followed by 7 digits).
 * Accepts "7123456", "712 3456", "679 712 3456", "+6797123456", "+679-712-3456".
 */
export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

export const PHONE_ERROR = "Enter a Fiji phone number with 7 digits, e.g. 712 3456 or +679 712 3456.";

export function normalizeFijiPhone(input: string): PhoneResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: PHONE_ERROR };
  // Only digits, spaces, dashes, dots, brackets and one leading + are allowed.
  if (!/^\+?[\d\s\-.()]+$/.test(raw)) return { ok: false, error: PHONE_ERROR };
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  let local: string;
  if (digits.length === 7 && !hasPlus) {
    local = digits;
  } else if (digits.length === 10 && digits.startsWith("679")) {
    local = digits.slice(3);
  } else {
    return { ok: false, error: PHONE_ERROR };
  }
  if (!/^\d{7}$/.test(local)) return { ok: false, error: PHONE_ERROR };
  return { ok: true, e164: `+679${local}` };
}

/** Synthetic auth email for a cleaner: <E.164 digits without +>@<domain>. */
export function cleanerEmail(e164: string, domain: string): string {
  return `${e164.replace(/^\+/, "")}@${domain}`;
}

export function formatFijiPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const m = /^\+679(\d{3})(\d{4})$/.exec(e164);
  return m ? `+679 ${m[1]} ${m[2]}` : e164;
}

export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}
