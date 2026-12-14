import { expect, test } from "@playwright/test";
import { cleanerEmail, normalizeFijiPhone } from "../src/lib/phone";
import { csvField, csvRow } from "../src/lib/csv";
import { addDays, fijiToday } from "../src/lib/fiji";

test.describe("normalizeFijiPhone", () => {
  const good: Array<[string, string]> = [
    ["7123456", "+6797123456"],
    ["712 3456", "+6797123456"],
    ["712-3456", "+6797123456"],
    ["679 712 3456", "+6797123456"],
    ["6797123456", "+6797123456"],
    ["+6797123456", "+6797123456"],
    ["+679 712-3456", "+6797123456"],
    ["  +679 712 3456  ", "+6797123456"],
  ];
  for (const [input, expected] of good) {
    test(`accepts "${input}"`, () => {
      expect(normalizeFijiPhone(input)).toEqual({ ok: true, e164: expected });
    });
  }

  const bad = ["", "   ", "123456", "71234567", "+7123456", "+61 412 345 678", "679712345", "abc1234", "712345a", "+6797123456789"];
  for (const input of bad) {
    test(`rejects "${input}"`, () => {
      const r = normalizeFijiPhone(input);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/7 digits/);
    });
  }

  test("synthetic cleaner email", () => {
    expect(cleanerEmail("+6797123456", "cleaners.kaitechfj.com")).toBe("6797123456@cleaners.kaitechfj.com");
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
    expect(csvField("+6797123456")).toBe("+6797123456");
  });
});

test.describe("fiji dates", () => {
  test("fijiToday uses America/Vancouver, not the machine clock", () => {
    // 2026-07-01 07:00 UTC is 2026-07-01 00:00 in Vancouver (UTC-7).
    expect(fijiToday(new Date("2026-07-01T07:00:00Z"))).toBe("2026-07-01");
    expect(fijiToday(new Date("2026-07-01T06:59:00Z"))).toBe("2026-06-30");
    // B.C. stays on UTC-7 all year since March 2026 (no fall-back), so December is UTC-7 too.
    expect(fijiToday(new Date("2026-12-15T07:00:00Z"))).toBe("2026-12-15");
    expect(fijiToday(new Date("2026-12-15T06:59:00Z"))).toBe("2026-12-14");
  });
  test("addDays", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
