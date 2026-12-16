import "server-only";
import type { Car } from "@/lib/docs/car";
import { kindOfFile } from "@/lib/docs/ocr/fields";
import { loadCar } from "@/lib/docs/service";
import { hasWarning } from "@/lib/docs/stage";
import { docsDb } from "@/lib/docsbible/review-server";
import { normalizePlate } from "@/lib/rules/plate";
import { appendNewUnit, newUnitsTab, priceListSheetOn, readNewUnits, readPriceListValues } from "./sheet";
import { readSheetPicture } from "./mirror";
import { newUnitRow, sheetBlocker, sheetDifferences, type SheetProblem, type SheetUnit } from "./sheet-rows";

// "Validated. Save to Sheets" (15 Dec 2026): a car goes to the new units tab only when a person says its details are validated against its
// checked OR/CR. Saving a car (Add a car) writes nothing to the sheet. The row is built from the car's record, never from what the browser sends.

const COLUMNS = "arrival_date, year_model, make, model_variant, color, mileage, trans, cs_no, fuel, owner_no, mo_file, reg_owner_name, encumbrance, spare_key";

export type SheetState =
  | { tab: string; row: number; differences: [string, string, string][]; problems: SheetProblem[] }
  | { tab: string; row: null; blocker: string | null; preview: string[] | null };

/** Where the car stands with the new units tab: already on it (its row), or what is still missing, and the row that would be sent. */
export async function sheetState(car: Car): Promise<SheetState | null> {
  if (!priceListSheetOn()) return null;
  const plate = car.folder.plate_no;
  const [units, { data }] = await Promise.all([readNewUnits(), docsDb().from("docs_units_current").select(COLUMNS).eq("plate_no", plate).maybeSingle()]);
  const unit = units.filter((u) => u.plate === normalizePlate(plate)).at(-1); // the newest tab's last row: the one the mirror follows
  if (unit) return { tab: unit.tab, row: unit.row, differences: data ? sheetDifferences(data as unknown as Record<string, unknown>, unit.details) : [], problems: unit.problems };
  const warned = new Set(car.analysis.files.filter(hasWarning).map((r) => r.id));
  const blocker = sheetBlocker(car.files.filter((f) => kindOfFile(f)).map((f) => ({
    checked: f.read_by === "person", waiting: ["pending", "reading", "to_check"].includes(f.read_status), warned: warned.has(f.id),
  })));
  const preview = data ? newUnitRow(plate, data as unknown as Record<string, string | number | null>) : null;
  return { tab: await newUnitsTab(), row: null, blocker: blocker ?? (preview ? null : "This car has no record in Gold Aces yet."), preview };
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
  return `Added to ${w.tab}, row ${w.row}${w.colored ? " in light red" : " (its row could not be coloured red: colour it by hand)"}, ready to move into PRICELIST.`;
}

/** A car of the new units tabs that is not in the app (yet), for the Car documents page. */
export type SheetOnlyUnit = SheetUnit & { onPriceList: boolean; reserved: boolean };

/**
 * The Car documents page's view of the sheet: the tabs read (and any whose columns are not the new units layout), the cars on a tab and not in
 * the app (normally none: the app makes them itself within a minute; `blocked` when too many came at once), the cells out of format, and the cars
 * still in stock in the app that are on no tab. Read only.
 */
export async function sheetOverview(): Promise<{ tabs: string[]; badTabs: string[]; units: SheetOnlyUnit[]; toFix: SheetUnit[]; orphans: { plate: string; car: string; hasWork: boolean }[]; blocked: number } | null> {
  if (!priceListSheetOn()) return null;
  const [{ tabs, units, sold, rows, plan }, priceList] = await Promise.all([readSheetPicture(), readPriceListValues()]);
  const latest = new Map(units.map((u) => [u.plate, u]));
  const inApp = new Set(rows.map((r) => String(r.plate_no)));
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  const unsold = [...latest.values()].filter((u) => sold.get(u.plate) !== "SOLD");
  const name = new Map(rows.map((r) => [String(r.plate_no), [r.year_model, r.make, r.model_variant, r.color].filter(Boolean).join(" ")]));
  return {
    tabs: tabs.filter((t) => t.ok).map((t) => t.tab), badTabs: tabs.filter((t) => !t.ok).map((t) => t.tab),
    units: unsold.filter((u) => !inApp.has(u.plate)).map((u) => ({ ...u, onPriceList: listed.has(u.plate), reserved: sold.get(u.plate) === "RESERVATION" })).reverse(), // the newest arrivals first
    toFix: unsold.filter((u) => u.problems.length).reverse(),
    orphans: plan.orphans.map((o) => ({ plate: o.plate, car: name.get(o.plate) ?? "", hasWork: o.hasWork || !o.madeBySheet })),
    blocked: plan.blocked,
  };
}

/** The car's row on the new units tab, to start Add a car from (null: not there, or the sheet is off). Read only. */
export async function newUnitOnSheet(plate: string): Promise<SheetUnit | null> {
  if (!priceListSheetOn()) return null;
  const key = normalizePlate(plate);
  return (await readNewUnits()).filter((u) => u.plate === key).at(-1) ?? null;
}
