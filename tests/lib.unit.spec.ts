import { expect, test } from "@playwright/test";
import { cleanerEmail, formatPhone, normalizePhone } from "../src/lib/phone";
import { csvField, csvRow } from "../src/lib/csv";
import { addDays, appToday } from "../src/lib/time";

test.describe("normalizePhone (Canada)", () => {
  const good: Array<[string, string]> = [
    ["6045551234", "+16045551234"],
    ["604 555 1234", "+16045551234"],
    ["604-555-1234", "+16045551234"],
    ["(604) 555-1234", "+16045551234"],
    ["604.555.1234", "+16045551234"],
    ["1 604 555 1234", "+16045551234"],
    ["16045551234", "+16045551234"],
    ["+16045551234", "+16045551234"],
    ["+1 (604) 555-1234", "+16045551234"],
    ["  +1 604 555 1234  ", "+16045551234"],
  ];
  for (const [input, expected] of good) {
    test(`accepts "${input}"`, () => {
      expect(normalizePhone(input)).toEqual({ ok: true, e164: expected });
    });
  }

  const bad = ["", "   ", "5551234", "604555123", "+6045551234", "+61 412 345 678", "+679 712 3456", "104 555 1234", "604 155 1234", "2 604 555 1234", "604555123a", "+1604555123456"];
  for (const input of bad) {
    test(`rejects "${input}"`, () => {
      const r = normalizePhone(input);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/10-digit Canadian/);
    });
  }

  test("synthetic cleaner email", () => {
    expect(cleanerEmail("+16045551234", "cleaners.kaitechfj.com")).toBe("16045551234@cleaners.kaitechfj.com");
  });

  test("formats for display", () => {
    expect(formatPhone("+16045551234")).toBe("(604) 555-1234");
    expect(formatPhone("+6799991115")).toBe("+6799991115");
  });
});

test.describe("csv", () => {
  test("quotes commas, quotes and newlines", () => {
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("line1\nline2")).toBe('"line1\nline2"');
    expect(csvField(null)).toBe("");
    expect(csvRow(["x", 1, true])).toBe("x,1,true");
  });
  test("neutralises formulas but keeps phone numbers", () => {
    expect(csvField("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvField("@cmd")).toBe("'@cmd");
    expect(csvField("+16045551234")).toBe("+16045551234");
  });
});

test.describe("Vancouver dates", () => {
  test("appToday uses America/Vancouver, not the machine clock", () => {
    // The offset comes from the tz database (B.C. has been on UTC-7 year-round since March 2026), so only test
    // dates whose offset every tz version agrees on.
    // July 2026 (UTC-7): midnight is 07:00 UTC.
    expect(appToday(new Date("2026-07-01T06:59:00Z"))).toBe("2026-06-30");
    expect(appToday(new Date("2026-07-01T07:00:00Z"))).toBe("2026-07-01");
    // January 2026 (UTC-8): midnight is 08:00 UTC.
    expect(appToday(new Date("2026-01-15T07:59:00Z"))).toBe("2026-01-14");
    expect(appToday(new Date("2026-01-15T08:00:00Z"))).toBe("2026-01-15");
  });
  test("addDays", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
