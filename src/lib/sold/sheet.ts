import "server-only";
import { cells, sharedFor, sheetsCall } from "@/lib/google/sheets";
import { isUncollected, rowKey } from "@/lib/home/sales-manager";
import { salesTab, soldRows, type SoldRow } from "./rows";
import { saleOf, type Sale } from "./to-move";

// The sold units sheet (SOLD_SHEET_ID), READ ONLY: this file has no write, and nothing else in the app touches that sheet.
// Every "<MONTH> <YEAR> SALES" tab is read, hidden ones included, the newest month first.

export const soldSheetOn = () => Boolean(process.env.SOLD_SHEET_ID?.trim());

/** Every sale row, newest month first, kept 10 seconds for every screen. */
export const loadSoldRows = sharedFor(10_000, async (): Promise<SoldRow[]> => {
  const id = process.env.SOLD_SHEET_ID!.trim();
  const tabs = ((await sheetsCall(id, "?fields=sheets.properties.title")).sheets ?? []).map((s) => s.properties.title).filter((title) => salesTab(title));
  if (!tabs.length) return [];
  const got = await sheetsCall(id, `/values:batchGet?valueRenderOption=FORMATTED_VALUE&${tabs.map((title) => `ranges=${cells(title, "A1:AD")}`).join("&")}`);
  const rows = (got.valueRanges ?? []).flatMap((v, i) => soldRows(tabs[i], v.values ?? []));
  return rows.sort((a, b) => b.monthKey.localeCompare(a.monthKey) || b.no - a.no);
});

/** The rows (rowKey) of every sales tab whose financing amount (column U) is highlighted green or purple: not collected yet. The colors only, kept 10 seconds. */
export const loadUncollected = sharedFor(10_000, async (): Promise<Set<string>> => {
  const id = process.env.SOLD_SHEET_ID!.trim();
  const tabs = ((await sheetsCall(id, "?fields=sheets.properties.title")).sheets ?? []).map((s) => s.properties.title).filter((title) => salesTab(title));
  if (!tabs.length) return new Set();
  const got = await sheetsCall(id, `?fields=sheets(properties.title,data(rowData(values(effectiveFormat.backgroundColor))))&${tabs.map((title) => `ranges=${cells(title, "U1:U")}`).join("&")}`) as
    { sheets?: { properties: { title: string }; data?: { rowData?: { values?: { effectiveFormat?: { backgroundColor?: { red?: number; green?: number; blue?: number } } }[] }[] }[] }[] };
  return new Set((got.sheets ?? []).flatMap((s) => {
    const { year, month } = salesTab(s.properties.title)!;
    return (s.data?.[0]?.rowData ?? []).flatMap((r, i) => isUncollected(r.values?.[0]?.effectiveFormat?.backgroundColor) ? [rowKey(`${year}-${String(month).padStart(2, "0")}`, i + 1)] : []);
  }));
});

/** Every sale not cancelled (an empty list when the sheet is off). Read only. Which ones still count for a car: soldSince (by its latest arrival). */
export async function loadSales(): Promise<Sale[]> {
  if (!soldSheetOn()) return [];
  return (await loadSoldRows()).filter((r) => r.plate && r.status !== "CANCELLED").map(saleOf);
}
