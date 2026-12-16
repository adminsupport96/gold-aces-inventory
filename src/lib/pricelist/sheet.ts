import "server-only";
import { cells, sheetsCall } from "@/lib/google/sheets";
import { normalizePlate } from "@/lib/rules/plate";
import { FIELD_NAME } from "@/lib/cars/sections";
import { firstPriceCells, inThousands, isSheetOwned, NEW_UNIT_COLUMNS, nextEmptyRow } from "./sheet-rows";

// The Gold Aces price list sheet (15 Dec 2026). The app READS the price list tab (Car Inventory shows it), writes into it only a first price
// (PRICE and an empty TARGET of an unpriced car's own row, from New cars to price: writeFirstPrice, 16 Dec 2026), and APPENDS rows to
// the one tab named in PRICELIST_NEW_UNITS_TAB, columns A to N only, when a person presses "Validated. Save to Sheets" on the car's page, coloured light red as a new car. Nothing else of the sheet is ever written: appendNewUnit and writeFirstPrice
// are the only writes. Env: PRICELIST_SHEET_ID, PRICELIST_TAB (default "PRICELIST"), PRICELIST_NEW_UNITS_TAB.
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
  if (tab === priceTab()) throw new Error("PRICELIST_NEW_UNITS_TAB names the price list tab, where the app adds no rows");
  return tab;
}

/** The new units tab as it shows (A to O), read only: the Car documents page lists its cars that are not in the app yet. */
export async function readNewUnitsValues(): Promise<string[][]> {
  return (await call(`/values/${cells(newUnitsTab(), "A1:O")}`)).values ?? [];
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

/**
 * A first price into PRICELIST: the PRICE cell (G) of the car's one row, and TARGET (J) when it is empty. The only cells of PRICELIST the app
 * writes. The row is found by its plate on a fresh read; just before writing that one row is read again (it must still hold the plate and no
 * price); after writing it is read back. If the row moved in between, the answer names the cell to check.
 */
export async function writeFirstPrice(plate: string, price: number, target: number | null): Promise<{ row: number; target: boolean }> {
  if (!priceListSheetOn()) throw new Error("The price list sheet is not set up");
  const tab = priceTab();
  const { row, targetFree } = firstPriceCells(await readPriceListValues(), plate);
  const rowNow = async () => ((await call(`/values/${cells(tab, `A${row}:O${row}`)}?valueRenderOption=FORMATTED_VALUE`)).values ?? [[]])[0] ?? [];
  const key = normalizePlate(plate);
  const before = await rowNow();
  if (normalizePlate(before[8] || before[7] || "") !== key || String(before[6] ?? "").trim() || String(before[10] ?? "").trim())
    throw new Error(`Row ${row} of ${tab} changed while it was being priced: nothing was written. Try again.`);
  const data = [{ range: `'${tab.replace(/'/g, "''")}'!G${row}`, values: [[inThousands(price)]] }];
  if (target !== null && targetFree) data.push({ range: `'${tab.replace(/'/g, "''")}'!J${row}`, values: [[inThousands(target)]] });
  await call("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
  const after = await rowNow();
  if (normalizePlate(after[8] || after[7] || "") !== key)
    throw new Error(`The price was written to ${tab} cell G${row}, but that row no longer shows ${key} (someone moved rows at the same moment). Check G${row}${data.length > 1 ? ` and J${row}` : ""} in the sheet now.`);
  return { row, target: data.length > 1 };
}

let plates: { at: number; set: Promise<Set<string>> } | null = null;
/** The plates on the new units tab (kept 10 seconds: a save of many cars asks once). Read only. */
export function mirroredPlates(): Promise<Set<string>> {
  if (!plates || Date.now() - plates.at > 10_000) {
    const set = call(`/values/${cells(newUnitsTab(), "I:I")}`)
      .then((r) => new Set(((r.values ?? []) as string[][]).flat().map((v) => normalizePlate(String(v ?? ""))).filter((p) => p.length >= 5)));
    set.catch(() => { plates = null; });
    plates = { at: Date.now(), set };
  }
  return plates.set;
}
/** The refusal for a change of SHEET_OWNED columns of a car on the sheet ("Fuel comes from 2026 NEW UNITS: change it there"), or null: the
 *  sheet is the truth for those, and the app takes the sheet's value within a minute of an edit (src/lib/pricelist/mirror.ts). */
export async function sheetLock(plate: string, columns: string[]): Promise<string | null> {
  const owned = columns.filter(isSheetOwned);
  if (!owned.length || !priceListSheetOn() || !(await mirroredPlates().catch(() => new Set<string>())).has(normalizePlate(plate))) return null; // the sheet unreadable: let it save (the mirror corrects it later)
  const names = owned.map((c) => FIELD_NAME[c] ?? c).join(", ");
  return `${names} ${owned.length === 1 ? "comes" : "come"} from the ${newUnitsTab()} sheet: change ${owned.length === 1 ? "it" : "them"} there, and the app follows within a minute.`;
}
