import "server-only";
import { docsDb } from "@/lib/docsbible/review-server";
import { allRows } from "@/lib/supabase/select-all";
import { sheetModified } from "@/lib/google/sheets";
import { priceListSheetOn, readNewUnitsValues } from "./sheet";
import { mirrorPatch, PAPER_NAMED, sheetUnits, SHEET_OWNED, type SheetUnit } from "./sheet-rows";

// The mirror (16 Dec 2026): the new units tab is the truth for the stock facts it has columns for (SHEET_OWNED); the app's car record keeps a
// copy because the papers are checked against it and the deed prints from it. When the sheet is edited, the copies that differ are brought in
// line; the papers' wording (PAPER_NAMED: make, color, year, registered owner) is only filled while blank, and a difference is a warning on the
// car's page. The database's history of the car (docs_unit_history) keeps each change with "sheet" as its source. Nothing is written to the sheet.

/** The new units tab's car for each plate: the last row wins (a car bought back arrives twice). */
async function sheetUnitsByPlate(): Promise<Map<string, SheetUnit>> {
  return new Map(sheetUnits(await readNewUnitsValues()).map((u) => [u.plate, u]));
}

const COLS = ["id", "plate_no", ...SHEET_OWNED, ...PAPER_NAMED].join(", ");

/** Brings every car record in line with the sheet. Returns how many cars changed. */
export async function mirrorFromSheet(): Promise<{ changed: number; plates: string[] }> {
  if (!priceListSheetOn()) return { changed: 0, plates: [] };
  const db = docsDb();
  const [sheet, { data, error }] = await Promise.all([
    sheetUnitsByPlate(),
    allRows<Record<string, unknown>>((from, to) => db.from("docs_units_current").select(COLS).order("id").range(from, to) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>),
  ]);
  if (error) throw new Error(`The car records could not be read: ${error.message}`);
  const plates: string[] = [];
  for (const row of data ?? []) {
    const unit = sheet.get(String(row.plate_no));
    if (!unit) continue;
    const patch = mirrorPatch(row, unit.details);
    if (!Object.keys(patch).length) continue;
    // no person made this change: updated_by is cleared so the history shows the sheet, not the last person who edited the car
    const { error: e } = await db.from("docs_units").update({ ...patch, updated_by: null, last_change_source: "sheet" }).eq("id", String(row.id));
    if (e) console.error(`sheet mirror: ${row.plate_no}: ${e.message}`); else plates.push(String(row.plate_no));
  }
  return { changed: plates.length, plates };
}

let mirrored: string | null = null;
let running: Promise<unknown> | null = null;
/** Runs the mirror once per edit of the price list sheet (its last edit time, from Drive). Several screens asking at once start it once.
 *  shortcut: the "last mirrored" mark lives in one server instance, so a fresh instance mirrors once more (harmless: nothing differs, nothing is written). */
export async function mirrorIfSheetChanged(): Promise<void> {
  const id = process.env.PRICELIST_SHEET_ID?.trim();
  if (!id || !priceListSheetOn() || running) return;
  const stamp = await sheetModified(id).catch(() => null);
  if (!stamp || stamp === mirrored || running) return;
  // a failure is logged once per edit of the sheet, not on every ask: the next edit tries again
  running = mirrorFromSheet().catch((e) => console.error("sheet mirror:", e instanceof Error ? e.message : e)).finally(() => { mirrored = stamp; running = null; });
  await running;
}
