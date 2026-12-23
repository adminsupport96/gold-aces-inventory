import "server-only";
import { cells, sharedFor, sheetsCall } from "@/lib/google/sheets";
import { normalizePlate } from "@/lib/rules/plate";
import { FIELD_NAME } from "@/lib/cars/sections";
import { manilaToday } from "@/lib/dates";
import { DOCS_CHECK_COLUMN, docsHeader, olderYearTabs, FOR_CHECKING, firstPriceCells, inThousands, isSheetOwned, layoutOk, NEW_UNIT_COLUMNS, nextEmptyRow, priceListSlot, remarksRow, sheetUnits, writeTabOf, yearTabs, type SheetUnit } from "./sheet-rows";

// The Gold Aces price list sheet (15 Dec 2026). The app READS the price list tab (Car Inventory shows it), writes into it only a first price
// (PRICE and an empty TARGET of an unpriced car's own row, from New cars to price: writeFirstPrice, 16 Dec 2026), and APPENDS rows to
// this year's new units tab ("2026 NEW UNITS", found by its name: yearTabs), columns A to N only, by itself once the car's OR and CR are checked (send.ts sendWhenReady), coloured light red as a new car; and FOR CHECKING into the blank DOCS CHECK cell (P) of a new unit's row (writeForChecking, 17 Dec 2026), each with the dropdowns of the row above (copyDropdowns). A car from Add a car also goes onto PRICELIST, a new row in its body type's section by year model, gray until VALIDATED
// (insertPriceListRow and clearValidatedGray, 22 Dec 2026). Nothing else of the sheet is ever written. Env: PRICELIST_SHEET_ID, PRICELIST_TAB (default "PRICELIST").
// Without PRICELIST_SHEET_ID (local development, the tests) the app keeps its own list and writes nothing.

const env = (k: string) => process.env[k]?.trim() || "";
export const priceListSheetOn = () => Boolean(env("PRICELIST_SHEET_ID"));
/** PRICELIST_TEST_MODE=yes while PRICELIST_SHEET_ID points at a test copy (19 Dec 2026): the app still reads the sheet and writes its rows,
 *  FOR CHECKING and prices there, but makes, changes or removes no car from it and sends no new unit or 9:00 message. */
export const priceListTestMode = () => /^(1|yes|true|on)$/i.test(env("PRICELIST_TEST_MODE"));
const priceTab = () => env("PRICELIST_TAB") || "PRICELIST";
/** Light red 3 of the Sheets palette (#F4CCCC): a car the app has just added. */
const NEW_CAR_RED = { red: 0.957, green: 0.8, blue: 0.8 };
/** Light gray 2 of the Sheets palette (#D9D9D9): a car Add a car put on PRICELIST, its papers not VALIDATED yet (22 Dec 2026). */
const NOT_VALIDATED_GRAY = { red: 0.851, green: 0.851, blue: 0.851 };

const call = (path: string, init?: RequestInit) => sheetsCall(env("PRICELIST_SHEET_ID"), path, init);

const readPriceListNow = async (): Promise<string[][]> => (await call(`/values/${cells(priceTab(), "A1:O")}?valueRenderOption=FORMATTED_VALUE`)).values ?? [];
/** The price list tab as it shows (A to O), kept 10 seconds for every screen. Read only. */
export const readPriceListValues = sharedFor(10_000, readPriceListNow);

let tabList: { at: number; tabs: Promise<{ tab: string; year: number }[]> } | null = null;
/** The sheet's new units tabs, one per year from 2026 ("2027 NEW UNITS" is found by itself when it is added); kept a minute. Read only. */
export function newUnitTabs(): Promise<{ tab: string; year: number }[]> {
  if (!tabList || Date.now() - tabList.at > 60_000) {
    const tabs = call("?fields=sheets.properties.title").then((r) => yearTabs((r.sheets ?? []).map((s: { properties: { title: string } }) => s.properties.title)).filter((x) => x.tab !== priceTab()));
    tabs.catch(() => { tabList = null; });
    tabList = { at: Date.now(), tabs };
  }
  return tabList.tabs;
}
/** The tab the app writes a new car to: this year's (Manila), else the newest before it. */
export async function newUnitsTab(): Promise<string> {
  const tab = writeTabOf(await newUnitTabs(), Number(manilaToday().slice(0, 4)));
  if (!tab) throw new Error("The price list sheet has no new units tab for this year (a tab named like \"2026 NEW UNITS\").");
  return tab;
}
export interface UnitTab { tab: string; year: number; values: string[][]; ok: boolean; /** column P has its DOCS CHECK header: the app may mark new rows */ docsHeader: boolean }
let tabValues: { at: number; read: Promise<UnitTab[]> } | null = null;
/** Every new units tab as it shows (A to P), oldest first, kept 10 seconds; `ok: false` for a tab whose columns are not the new units layout (it is not read). Read only. */
export function readNewUnitTabs(): Promise<UnitTab[]> {
  if (!tabValues || Date.now() - tabValues.at > 10_000) {
    const read = newUnitTabs().then((tabs) => Promise.all(tabs.map(async ({ tab, year }) => {
      const values = ((await call(`/values/${cells(tab, "A1:P")}`)).values ?? []) as string[][];
      return layoutOk(values) ? { tab, year, values, ok: true, docsHeader: docsHeader(values) } : { tab, year, values: [], ok: false, docsHeader: false };
    })));
    read.catch(() => { tabValues = null; });
    tabValues = { at: Date.now(), read };
  }
  return tabValues.read;
}
let olderRead: { at: number; plates: Promise<Set<string>> } | null = null;
/** The plates on the new units tabs before 2026 (2025 NEW UNITS), kept 5 minutes; empty when they cannot be read. Read only. */
export function readOlderPlates(): Promise<Set<string>> {
  if (!olderRead || Date.now() - olderRead.at > 300_000) {
    const plates = call("?fields=sheets.properties.title").then(async (r) => {
      const found = new Set<string>();
      for (const tab of olderYearTabs((r.sheets ?? []).map((s: { properties: { title: string } }) => s.properties.title))) {
        const values = ((await call(`/values/${cells(tab, "A1:P")}`)).values ?? []) as string[][];
        if (layoutOk(values)) for (const u of sheetUnits(values, tab)) found.add(u.plate);
      }
      return found;
    }).catch(() => { olderRead = null; return new Set<string>(); });
    olderRead = { at: Date.now(), plates };
  }
  return olderRead.plates;
}
/** The cars of every new units tab, oldest tab first (so a later row of the same plate wins). Read only. */
export async function readNewUnits(): Promise<SheetUnit[]> {
  return (await readNewUnitTabs()).flatMap((t) => sheetUnits(t.values, t.tab));
}

/** One new car at the end of the new units tab, its cells A to N coloured light red. The only writes to the sheet. colored: false when the row is in but the colour failed. */
export async function appendNewUnit(row: string[]): Promise<{ colored: boolean; row: number; tab: string }> {
  const tab = await newUnitsTab();
  if (tab === priceTab()) throw new Error("The app adds no rows to the price list tab");
  if (row.length !== NEW_UNIT_COLUMNS) throw new Error(`A new unit is ${NEW_UNIT_COLUMNS} cells (A to N)`);
  // the row is chosen here, not by the sheet's own append: the tab has blank rows between some weeks, and an append can stop at the first one.
  // It goes under everything in A to N (the last car, week heading or note), into a row that was empty when read.
  // shortcut: a person typing in that same row in the second between the read and the write is not caught; fine for one office
  const at = nextEmptyRow((await call(`/values/${cells(tab, "A1:N")}`)).values ?? []);
  await call(`/values/${cells(tab, `A${at}:N${at}`)}?valueInputOption=USER_ENTERED`, { method: "PUT", body: JSON.stringify({ values: [row] }) });
  tabValues = null;
  // the row is in; its colour is a second call, so a failure there is said but never undoes the row
  try {
    const sheetId = (await call("?fields=sheets.properties(sheetId,title)")).sheets?.find((s) => s.properties.title === tab)?.properties.sheetId;
    if (sheetId === undefined) return { colored: false, row: at, tab };
    await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ repeatCell: {
      range: { sheetId, startRowIndex: at - 1, endRowIndex: at, startColumnIndex: 0, endColumnIndex: NEW_UNIT_COLUMNS },
      cell: { userEnteredFormat: { backgroundColor: NEW_CAR_RED } }, fields: "userEnteredFormat.backgroundColor",
    } }] }) });
    await copyDropdowns(tab, at).catch(() => undefined);
    return { colored: true, row: at, tab };
  } catch { return { colored: false, row: at, tab }; }
}

/**
 * The tab's dropdowns (TRANS, FUEL, DOCS CHECK...) onto a row the app wrote, copied from the nearest row above whose DOCS CHECK has one:
 * only the dropdowns, no value or colour. The tab's own dropdowns stop at some row, and a cell typed below it was plain text (19 Dec 2026).
 */
export async function copyDropdowns(tab: string, row: number): Promise<void> {
  const col = "ABCDEFGHIJKLMNOP"[DOCS_CHECK_COLUMN];
  const r = await call(`?ranges=${cells(tab, `${col}1:${col}${row}`)}&fields=sheets(properties.sheetId,data(rowData(values(dataValidation))))`) as
    { sheets?: { properties?: { sheetId?: number }; data?: { rowData?: { values?: { dataValidation?: unknown }[] }[] }[] }[] };
  const sheet = r.sheets?.[0], rows = sheet?.data?.[0]?.rowData ?? [];
  const sheetId = sheet?.properties?.sheetId;
  if (sheetId === undefined || rows[row - 1]?.values?.[0]?.dataValidation) return; // it has its own
  let from = row - 2;
  while (from >= 0 && !rows[from]?.values?.[0]?.dataValidation) from--;
  if (from < 0) return;
  const span = (i: number) => ({ sheetId, startRowIndex: i, endRowIndex: i + 1, startColumnIndex: 0, endColumnIndex: DOCS_CHECK_COLUMN + 1 });
  await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ copyPaste: { source: span(from), destination: span(row - 1), pasteType: "PASTE_DATA_VALIDATION" } }] }) });
}

/**
 * A first price into PRICELIST: the PRICE cell (G) of the car's one row, and TARGET (J) when it is empty. The only cells of PRICELIST the app
 * writes. The row is found by its plate on a fresh read; just before writing that one row is read again (it must still hold the plate and no
 * price); after writing it is read back. If the row moved in between, the answer names the cell to check.
 */
/** FOR CHECKING into the DOCS CHECK cell (P) of one new unit's row, only if that cell is still blank when read just before (a person's value
 *  is never overwritten). Returns whether it wrote. */
export async function writeForChecking(tab: string, row: number): Promise<boolean> {
  if (!priceListSheetOn()) return false;
  const col = "ABCDEFGHIJKLMNOP"[DOCS_CHECK_COLUMN], cell = cells(tab, `${col}${row}`);
  const now = String(((await call(`/values/${cell}`)).values ?? [[]])[0]?.[0] ?? "").trim();
  if (now) return false;
  await call(`/values/${cell}?valueInputOption=USER_ENTERED`, { method: "PUT", body: JSON.stringify({ values: [[FOR_CHECKING]] }) });
  tabValues = null;
  await copyDropdowns(tab, row).catch(() => undefined); // the word is in; a missing dropdown is only looks
  return true;
}

export async function writeFirstPrice(plate: string, price: number, target: number | null): Promise<{ row: number; target: boolean }> {
  if (!priceListSheetOn()) throw new Error("The price list sheet is not set up");
  const tab = priceTab();
  const { row, targetFree } = firstPriceCells(await readPriceListNow(), plate);
  const rowNow = async () => ((await call(`/values/${cells(tab, `A${row}:O${row}`)}?valueRenderOption=FORMATTED_VALUE`)).values ?? [[]])[0] ?? [];
  const key = normalizePlate(plate);
  const before = await rowNow();
  if (normalizePlate(before[8] || before[7] || "") !== key || String(before[6] ?? "").trim() || String(before[10] ?? "").trim())
    throw new Error(`Row ${row} of ${tab} changed while it was being priced: nothing was written. Try again.`);
  const data = [{ range: `'${tab.replace(/'/g, "''")}'!G${row}`, values: [[inThousands(price)]] }];
  if (target !== null && targetFree) data.push({ range: `'${tab.replace(/'/g, "''")}'!J${row}`, values: [[inThousands(target)]] });
  await call("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
  readPriceListValues.clear();
  const after = await rowNow();
  if (normalizePlate(after[8] || after[7] || "") !== key)
    throw new Error(`The price was written to ${tab} cell G${row}, but that row no longer shows ${key} (someone moved rows at the same moment). Check G${row}${data.length > 1 ? ` and J${row}` : ""} in the sheet now.`);
  return { row, target: data.length > 1 };
}

/** Writes the car's status ("RESERVED - MAFI 12/19") into its PRICELIST row's REMARKS cell (N), the way the team types it in the sheet (19 Dec 2026):
 *  as typed in the app, or worked out from what the cell says now (an AR was saved, 23 Dec 2026). */
export async function writeRemarks(plate: string, to: string | ((now: string) => string)): Promise<{ row: number }> {
  if (!priceListSheetOn()) throw new Error("The price list sheet is not set up");
  const tab = priceTab(), key = normalizePlate(plate);
  const values = await readPriceListNow(), row = remarksRow(values, plate);
  const text = typeof to === "string" ? to : to(String(values[row - 1][13] ?? "").trim());
  const plateAt = async () => { const r = ((await call(`/values/${cells(tab, `H${row}:I${row}`)}?valueRenderOption=FORMATTED_VALUE`)).values ?? [[]])[0] ?? []; return normalizePlate(r[1] || r[0] || ""); };
  if ((await plateAt()) !== key) throw new Error(`Row ${row} of ${tab} changed while it was being saved: nothing was written. Try again.`);
  await call("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data: [{ range: `'${tab.replace(/'/g, "''")}'!N${row}`, values: [[text]] }] }) });
  readPriceListValues.clear();
  if ((await plateAt()) !== key) throw new Error(`The status was written to ${tab} cell N${row}, but that row no longer shows ${key} (someone moved rows at the same moment). Check N${row} in the sheet now.`);
  return { row };
}

const sheetIdOf = async (tab: string) => (await call("?fields=sheets.properties(sheetId,title)")).sheets?.find((s) => s.properties.title === tab)?.properties.sheetId;

/**
 * A car from Add a car onto PRICELIST (22 Dec 2026): a new row in its body type's section, by year model (priceListSlot), A to N, gray until its
 * papers are VALIDATED. The row and its gray go in one call; a failure writing the values takes the empty row out again. Null: the plate is
 * already on PRICELIST (nothing written).
 */
export async function insertPriceListRow(row: string[], section: string): Promise<{ row: number } | null> {
  if (row.length !== NEW_UNIT_COLUMNS) throw new Error("A PRICELIST row is 14 cells (A to N)");
  const tab = priceTab(), values = await readPriceListNow(), key = normalizePlate(row[8]);
  const head = (values[0] ?? []).map((c) => String(c ?? "").trim().toUpperCase());
  if (head[2] !== "MAKE" || !/^PLATE/.test(head[8] ?? "")) throw new Error("PRICELIST's columns moved (the app expects MAKE in C and PLATE # in I): nothing was written.");
  if (values.some((r, i) => i > 0 && normalizePlate(r[8] || r[7] || "") === key)) return null;
  const at = priceListSlot(values, section, row[1], row[2]);
  if (at === null) throw new Error(`PRICELIST has no ${section} heading: nothing was written. Add the car's row by hand.`);
  const sheetId = await sheetIdOf(tab);
  if (sheetId === undefined) throw new Error(`The ${tab} tab was not found.`);
  const span = { sheetId, startRowIndex: at - 1, endRowIndex: at };
  const line = { sheetId, dimension: "ROWS", startIndex: at - 1, endIndex: at }; // Google names a whole row this way, not startRowIndex: it refused every insert (22 Dec 2026)
  // the new row takes the look of the car above it (never of the heading: then of the car below)
  const carAbove = normalizePlate(values[at - 2]?.[8] || values[at - 2]?.[7] || "").length >= 4;
  await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [
    { insertDimension: { range: line, inheritFromBefore: carAbove } },
    { repeatCell: { range: { ...span, startColumnIndex: 0, endColumnIndex: NEW_UNIT_COLUMNS }, cell: { userEnteredFormat: { backgroundColor: NOT_VALIDATED_GRAY } }, fields: "userEnteredFormat.backgroundColor" } },
  ] }) });
  readPriceListValues.clear();
  try {
    await call(`/values/${cells(tab, `A${at}:N${at}`)}?valueInputOption=USER_ENTERED`, { method: "PUT", body: JSON.stringify({ values: [row] }) });
  } catch (e) {
    await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ deleteDimension: { range: line } }] }) }).catch(() => undefined);
    throw e;
  }
  return { row: at };
}

/** The gray of a car Add a car put on PRICELIST comes off once its new units row says VALIDATED (`validated`: plates). Only the app's own gray
 *  is cleared, so a colour a person gave a row stays. Returns how many rows. */
export async function clearValidatedGray(validated: Set<string>): Promise<number> {
  if (!priceListSheetOn() || !validated.size) return 0;
  const tab = priceTab();
  type Cell = { formattedValue?: string; effectiveFormat?: { backgroundColor?: { red?: number; green?: number; blue?: number } } };
  const r = await call(`?ranges=${cells(tab, "A1:I")}&fields=sheets(properties.sheetId,data(rowData(values(formattedValue,effectiveFormat.backgroundColor))))`) as
    { sheets?: { properties?: { sheetId?: number }; data?: { rowData?: { values?: Cell[] }[] }[] }[] };
  const sheetId = r.sheets?.[0]?.properties?.sheetId, rows = r.sheets?.[0]?.data?.[0]?.rowData ?? [];
  if (sheetId === undefined) return 0;
  const near = (a: number | undefined, b: number) => Math.abs((a ?? 0) - b) < 0.01;
  const gray = (c: Cell | undefined) => { const g = c?.effectiveFormat?.backgroundColor; return near(g?.red, NOT_VALIDATED_GRAY.red) && near(g?.green, NOT_VALIDATED_GRAY.green) && near(g?.blue, NOT_VALIDATED_GRAY.blue); };
  const at = rows.map((row, i) => ({ v: row.values ?? [], i })).filter(({ v }) => validated.has(normalizePlate(v[8]?.formattedValue || v[7]?.formattedValue || "")) && gray(v[0])).map(({ i }) => i);
  if (!at.length) return 0;
  // backgroundColor in the field mask with no colour given: the cells go back to no fill
  await call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: at.map((i) => ({ repeatCell: {
    range: { sheetId, startRowIndex: i, endRowIndex: i + 1, startColumnIndex: 0, endColumnIndex: NEW_UNIT_COLUMNS }, cell: { userEnteredFormat: {} }, fields: "userEnteredFormat.backgroundColor",
  } })) }) });
  readPriceListValues.clear();
  return at.length;
}

/** The plates on the new units tabs. Read only. */
export async function mirroredPlates(): Promise<Set<string>> {
  return new Set((await readNewUnits()).map((u) => u.plate));
}
/** The refusal for a change of SHEET_OWNED columns of a car on the sheet ("Fuel comes from 2026 NEW UNITS: change it there"), or null: the
 *  sheet is the truth for those, and the app takes the sheet's value within a minute of an edit (src/lib/pricelist/mirror.ts). */
export async function sheetLock(plate: string, columns: string[]): Promise<string | null> {
  const owned = columns.filter(isSheetOwned);
  if (!owned.length || !priceListSheetOn() || !(await mirroredPlates().catch(() => new Set<string>())).has(normalizePlate(plate))) return null; // the sheet unreadable: let it save (the mirror corrects it later)
  const names = owned.map((c) => FIELD_NAME[c] ?? c).join(", ");
  return `${names} ${owned.length === 1 ? "comes" : "come"} from the NEW UNITS tab of the price list sheet: change ${owned.length === 1 ? "it" : "them"} there, and the app follows within a minute.`;
}
