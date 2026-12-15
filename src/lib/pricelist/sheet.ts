import "server-only";
import { cells, sheetsCall } from "@/lib/google/sheets";
import { NEW_UNIT_COLUMNS, nextEmptyRow, plateRow } from "./sheet-rows";

// The Gold Aces price list sheet (15 Dec 2026). The app READS the price list tab (Car Inventory shows it, read only) and APPENDS rows to
// the one tab named in PRICELIST_NEW_UNITS_TAB, columns A to N only, when a person presses "Validated. Save to Sheets" on the car's page, coloured light red as a new car. Nothing else of the sheet is ever written: these two
// functions are the only ones that touch it. Env: PRICELIST_SHEET_ID, PRICELIST_TAB (default "PRICELIST"), PRICELIST_NEW_UNITS_TAB.
// Without PRICELIST_SHEET_ID (local development, the tests) the app keeps its own list and writes nothing.

const env = (k: string) => process.env[k]?.trim() || "";
export const priceListSheetOn = () => Boolean(env("PRICELIST_SHEET_ID"));
const priceTab = () => env("PRICELIST_TAB") || "PRICELIST";
/** Light red 3 of the Sheets palette (#F4CCCC): a car the app has just added. */
const NEW_CAR_RED = { red: 0.957, green: 0.8, blue: 0.8 };

const call = (path: string, init?: RequestInit) => sheetsCall(env("PRICELIST_SHEET_ID"), path, init);

/** The price list tab as it shows (A to O), read only. */
export async function readPriceListValues(): Promise<string[][]> {
  return (await call(`/values/${cells(priceTab(), "A1:O")}?valueRenderOption=FORMATTED_VALUE`)).values ?? [];
}

/** The one tab the app may write, or an error. */
export function newUnitsTab(): string {
  const tab = env("PRICELIST_NEW_UNITS_TAB");
  if (!priceListSheetOn() || !tab) throw new Error("PRICELIST_NEW_UNITS_TAB is not set");
  if (tab === priceTab()) throw new Error("PRICELIST_NEW_UNITS_TAB names the price list tab, which the app never writes");
  return tab;
}

/** The new units tab as it shows (A to O), read only: the Car documents page lists its cars that are not in the app yet. */
export async function readNewUnitsValues(): Promise<string[][]> {
  return (await call(`/values/${cells(newUnitsTab(), "A1:O")}`)).values ?? [];
}

/** The row of the new units tab that holds this plate (column I), or null. Read only. */
export async function newUnitsRowOf(plate: string): Promise<number | null> {
  return plateRow((await call(`/values/${cells(newUnitsTab(), "I:I")}`)).values ?? [], plate);
}

/** One new car at the end of the new units tab, its cells A to N coloured light red. The only writes to the sheet. colored: false when the row is in but the colour failed. */
export async function appendNewUnit(row: string[]): Promise<{ colored: boolean; row: number }> {
  const tab = newUnitsTab();
  if (row.length !== NEW_UNIT_COLUMNS) throw new Error(`A new unit is ${NEW_UNIT_COLUMNS} cells (A to N)`);
  // the row is chosen here, not by the sheet's own append: the tab has blank rows between some weeks, and an append can stop at the first one.
  // It goes under everything in A to N (the last car, week heading or note), into a row that was empty when read.
  // shortcut: a person typing in that same row in the second between the read and the write is not caught; fine for one office
  const at = nextEmptyRow((await call(`/values/${cells(tab, "A1:N")}`)).values ?? []);
  await call(`/values/${cells(tab, `A${at}:N${at}`)}?valueInputOption=USER_ENTERED`, { method: "PUT", body: JSON.stringify({ values: [row] }) });
  // the row is in; its colour is a second call, so a failure there is said but never undoes the row
  try {
    const sheetId = (await call("?fields=sheets.properties(sheetId,title)")).sheets?.find((s) => s.properties.title === tab)?.properties.sheetId;
    if (sheetId === undefined) return { colored: false, row: at };
    await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ repeatCell: {
      range: { sheetId, startRowIndex: at - 1, endRowIndex: at, startColumnIndex: 0, endColumnIndex: NEW_UNIT_COLUMNS },
      cell: { userEnteredFormat: { backgroundColor: NEW_CAR_RED } }, fields: "userEnteredFormat.backgroundColor",
    } }] }) });
    return { colored: true, row: at };
  } catch { return { colored: false, row: at }; }
}
