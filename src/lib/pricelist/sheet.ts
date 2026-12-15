import "server-only";
import { googleToken } from "@/lib/google/direct";
import { NEW_UNIT_COLUMNS, rowOfRange } from "./sheet-rows";

// The Gold Aces price list sheet (15 Dec 2026). The app READS the price list tab (Car Inventory shows it, read only) and APPENDS rows to
// the one tab named in PRICELIST_NEW_UNITS_TAB (Add a car), columns A to N only, coloured light red as a new car. Nothing else of the sheet is ever written: these two
// functions are the only ones that touch it. Env: PRICELIST_SHEET_ID, PRICELIST_TAB (default "PRICELIST"), PRICELIST_NEW_UNITS_TAB.
// Without PRICELIST_SHEET_ID (local development, the tests) the app keeps its own list and writes nothing.

const env = (k: string) => process.env[k]?.trim() || "";
export const priceListSheetOn = () => Boolean(env("PRICELIST_SHEET_ID"));
const priceTab = () => env("PRICELIST_TAB") || "PRICELIST";
const cells = (tab: string, a1: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);
const url = (path: string) => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env("PRICELIST_SHEET_ID"))}${path}`;
/** Light red 3 of the Sheets palette (#F4CCCC): a car the app has just added. */
const NEW_CAR_RED = { red: 0.957, green: 0.8, blue: 0.8 };

async function call(path: string, init?: RequestInit): Promise<{ values?: string[][]; updates?: { updatedRange?: string }; sheets?: { properties: { sheetId: number; title: string } }[] }> {
  const res = await fetch(url(path), { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${await googleToken()}`, "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`The price list sheet answered: ${body?.error?.message ?? `error ${res.status}`}`);
  return body;
}

/** The price list tab as it shows (A to O), read only. */
export async function readPriceListValues(): Promise<string[][]> {
  return (await call(`/values/${cells(priceTab(), "A1:O")}?valueRenderOption=FORMATTED_VALUE`)).values ?? [];
}

/** One new car at the end of the new units tab, its cells A to N coloured light red. The only writes to the sheet. colored: false when the row is in but the colour failed. */
export async function appendNewUnit(row: string[]): Promise<{ colored: boolean }> {
  const tab = env("PRICELIST_NEW_UNITS_TAB");
  if (!priceListSheetOn() || !tab) throw new Error("PRICELIST_NEW_UNITS_TAB is not set");
  if (tab === priceTab()) throw new Error("PRICELIST_NEW_UNITS_TAB names the price list tab, which the app never writes");
  if (row.length !== NEW_UNIT_COLUMNS) throw new Error(`A new unit is ${NEW_UNIT_COLUMNS} cells (A to N)`);
  // OVERWRITE: the row goes in the first empty line under the table, nothing below is moved (column O is the sheet's own formula)
  const r = await call(`/values/${cells(tab, "A:N")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { method: "POST", body: JSON.stringify({ values: [row] }) });
  // the row is in; its colour is a second call, so a failure there is said but never undoes the row
  try {
    const at = rowOfRange(r.updates?.updatedRange);
    const sheetId = (await call("?fields=sheets.properties(sheetId,title)")).sheets?.find((s) => s.properties.title === tab)?.properties.sheetId;
    if (at === null || sheetId === undefined) return { colored: false };
    await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ repeatCell: {
      range: { sheetId, startRowIndex: at - 1, endRowIndex: at, startColumnIndex: 0, endColumnIndex: NEW_UNIT_COLUMNS },
      cell: { userEnteredFormat: { backgroundColor: NEW_CAR_RED } }, fields: "userEnteredFormat.backgroundColor",
    } }] }) });
    return { colored: true };
  } catch { return { colored: false }; }
}
