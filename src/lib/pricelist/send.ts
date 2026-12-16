import "server-only";
import type { Car } from "@/lib/docs/car";
import { kindOfFile } from "@/lib/docs/ocr/fields";
import { loadCar } from "@/lib/docs/service";
import { hasWarning } from "@/lib/docs/stage";
import { docsDb } from "@/lib/docsbible/review-server";
import { normalizePlate } from "@/lib/rules/plate";
import { loadSoldRows, soldSheetOn } from "@/lib/sold/sheet";
import type { SoldRow } from "@/lib/sold/rows";
import { appendNewUnit, newUnitsTab, priceListSheetOn, readNewUnitsValues, readPriceListValues } from "./sheet";
import { newUnitRow, sheetBlocker, sheetDifferences, sheetUnits, type SheetProblem, type SheetUnit } from "./sheet-rows";

// "Validated. Save to Sheets" (15 Dec 2026): a car goes to the new units tab only when a person says its details are validated against its
// checked OR/CR. Saving a car (Add a car) writes nothing to the sheet. The row is built from the car's record, never from what the browser sends.

const COLUMNS = "arrival_date, year_model, make, model_variant, color, mileage, trans, cs_no, fuel, owner_no, mo_file, reg_owner_name, encumbrance, spare_key";

export type SheetState =
  | { tab: string; row: number; differences: [string, string, string][]; problems: SheetProblem[] }
  | { tab: string; row: null; blocker: string | null; preview: string[] | null };

/** Where the car stands with the new units tab: already on it (its row), or what is still missing, and the row that would be sent. */
export async function sheetState(car: Car): Promise<SheetState | null> {
  if (!priceListSheetOn()) return null;
  const tab = newUnitsTab();
  const plate = car.folder.plate_no;
  const [values, { data }] = await Promise.all([readNewUnitsValues(), docsDb().from("docs_units_current").select(COLUMNS).eq("plate_no", plate).maybeSingle()]);
  const unit = sheetUnits(values).filter((u) => u.plate === normalizePlate(plate)).at(-1); // the last row: the one the mirror follows
  if (unit) return { tab, row: unit.row, differences: data ? sheetDifferences(data as unknown as Record<string, unknown>, unit.details) : [], problems: unit.problems };
  const warned = new Set(car.analysis.files.filter(hasWarning).map((r) => r.id));
  const blocker = sheetBlocker(car.files.filter((f) => kindOfFile(f)).map((f) => ({
    checked: f.read_by === "person", waiting: ["pending", "reading", "to_check"].includes(f.read_status), warned: warned.has(f.id),
  })));
  const preview = data ? newUnitRow(plate, data as unknown as Record<string, string | number | null>) : null;
  return { tab, row: null, blocker: blocker ?? (preview ? null : "This car has no record in Gold Aces yet."), preview };
}

/** Adds the car's row to the new units tab, after checking again that it is ready and not already there. */
export async function sendToSheet(plate: string): Promise<string> {
  const car = await loadCar(plate);
  if (!car) throw new Error("This car has no folder yet.");
  const s = await sheetState(car);
  if (!s) throw new Error("The price list sheet is not set up.");
  if (s.row !== null) throw new Error(`It is already on ${s.tab}, row ${s.row}.`);
  if (s.blocker || !s.preview) throw new Error(s.blocker ?? "Nothing to send.");
  // shortcut: two people pressing at the same second could both pass the "already there" check; the button is one per car page, fine for now
  const w = await appendNewUnit(s.preview);
  return `Added to ${s.tab}, row ${w.row}${w.colored ? " in light red" : " (its row could not be coloured red: colour it by hand)"}, ready to move into PRICELIST.`;
}

/** A car of the new units tab that is not in the app yet (not sold on the sold units sheet), for the Car documents page. */
export type SheetOnlyUnit = SheetUnit & { onPriceList: boolean; reserved: boolean };

/** The new units tab's cars the docs officer has not added to the app: not in the app, and not SOLD on the sold units sheet; and `toFix`, the
 *  cars not SOLD (in the app or not) with cells out of the tab's format. Read only. */
export async function newUnitsNotInApp(): Promise<{ tab: string; units: SheetOnlyUnit[]; toFix: SheetUnit[] } | null> {
  if (!priceListSheetOn()) return null;
  const [values, { data: app }, priceList, sold] = await Promise.all([
    readNewUnitsValues(),
    docsDb().from("docs_units").select("plate_no").is("archived_at", null).limit(5000),
    readPriceListValues(),
    soldSheetOn() ? loadSoldRows() : Promise.resolve([] as SoldRow[]),
  ]);
  const inApp = new Set(((app ?? []) as { plate_no: string }[]).map((r) => r.plate_no));
  const status = new Map<string, string>();
  for (const r of sold) if (r.plate && r.status !== "CANCELLED") status.set(normalizePlate(r.plate), status.get(normalizePlate(r.plate)) === "SOLD" ? "SOLD" : r.status);
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  const unsold = sheetUnits(values).filter((u) => status.get(u.plate) !== "SOLD");
  const units = unsold.filter((u) => !inApp.has(u.plate)).map((u) => ({ ...u, onPriceList: listed.has(u.plate), reserved: status.get(u.plate) === "RESERVATION" }));
  return { tab: newUnitsTab(), units: units.reverse(), toFix: unsold.filter((u) => u.problems.length).reverse() }; // the newest arrivals first
}

/** The car's row on the new units tab, to start Add a car from (null: not there, or the sheet is off). Read only. */
export async function newUnitOnSheet(plate: string): Promise<SheetUnit | null> {
  if (!priceListSheetOn()) return null;
  const key = normalizePlate(plate);
  return sheetUnits(await readNewUnitsValues()).find((u) => u.plate === key) ?? null;
}
