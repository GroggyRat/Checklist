/** RFC 4180 field: quoted when it contains a comma, quote, CR or LF. Neutralises spreadsheet formulas. */
export function csvField(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Prevent CSV/formula injection when opened in Excel.
  if (/^[=@\t\r]/.test(s) || /^[+-][^\d]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function csvRow(values: unknown[]): string {
  return values.map(csvField).join(",");
}

export const BOM = "﻿";

export const SUBMISSIONS_CSV_HEADER = [
  "work_date",
  "site",
  "cleaner",
  "phone",
  "status",
  "submitted_at",
  "revision",
  "item",
  "done",
  "item_note",
  "general_notes",
];
