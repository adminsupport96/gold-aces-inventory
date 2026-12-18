import "server-only";
import { cells, sharedFor, sheetsCall } from "@/lib/google/sheets";
import { normalizePlate } from "@/lib/rules/plate";
import { salesTab, soldRows, type SoldRow } from "./rows";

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

/** Each plate's state on the sold units sheet: SOLD wins over a reservation; a cancelled sale does not count. Read only. */
export async function soldStatusByPlate(): Promise<Map<string, string>> {
  const status = new Map<string, string>();
  if (!soldSheetOn()) return status;
  for (const r of await loadSoldRows()) {
    if (!r.plate || r.status === "CANCELLED") continue;
    const key = normalizePlate(r.plate);
    status.set(key, status.get(key) === "SOLD" ? "SOLD" : r.status);
  }
  return status;
}
