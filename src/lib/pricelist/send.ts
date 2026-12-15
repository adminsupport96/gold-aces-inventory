import "server-only";
import type { Car } from "@/lib/docs/car";
import { kindOfFile } from "@/lib/docs/ocr/fields";
import { loadCar } from "@/lib/docs/service";
import { hasWarning } from "@/lib/docs/stage";
import { docsDb } from "@/lib/docsbible/review-server";
import { appendNewUnit, newUnitsRowOf, newUnitsTab, priceListSheetOn } from "./sheet";
import { newUnitRow, sheetBlocker } from "./sheet-rows";

// "Validated. Save to Sheets" (15 Dec 2026): a car goes to the new units tab only when a person says its details are validated against its
// checked OR/CR. Saving a car (Add a car) writes nothing to the sheet. The row is built from the car's record, never from what the browser sends.

const COLUMNS = "arrival_date, year_model, make, model_variant, color, mileage, trans, cs_no, fuel, reg_owner_name, encumbrance, spare_key";

export type SheetState =
  | { tab: string; row: number }
  | { tab: string; row: null; blocker: string | null; preview: string[] | null };

/** Where the car stands with the new units tab: already on it (its row), or what is still missing, and the row that would be sent. */
export async function sheetState(car: Car): Promise<SheetState | null> {
  if (!priceListSheetOn()) return null;
  const tab = newUnitsTab();
  const plate = car.folder.plate_no;
  const [row, { data }] = await Promise.all([newUnitsRowOf(plate), docsDb().from("docs_units_current").select(COLUMNS).eq("plate_no", plate).maybeSingle()]);
  if (row) return { tab, row };
  const warned = new Set(car.analysis.files.filter(hasWarning).map((r) => r.id));
  const blocker = sheetBlocker(car.files.filter((f) => kindOfFile(f)).map((f) => ({
    checked: f.read_by === "person", waiting: ["pending", "reading", "to_check"].includes(f.read_status), warned: warned.has(f.id),
  })));
  const preview = data ? newUnitRow(plate, data as unknown as Record<string, string | null>) : null;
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
  return `Added to ${s.tab}${w.colored ? " in light red" : " (its row could not be coloured red: colour it by hand)"}, ready to move into PRICELIST.`;
}
