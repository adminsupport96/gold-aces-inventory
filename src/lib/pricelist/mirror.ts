import "server-only";
import { formatPlate } from "@/lib/cars/standards";
import { keptArrivals } from "@/lib/docs/rebuy";
import { docsDb } from "@/lib/docsbible/review-server";
import { sheetModified } from "@/lib/google/sheets";
import { loadSales } from "@/lib/sold/sheet";
import { earlierRound, latestArrivals, soldSince } from "@/lib/sold/to-move";
import { allRows } from "@/lib/supabase/select-all";
import { normalizePlate } from "@/lib/rules/plate";
import { priceListSheetOn, priceListTestMode, readNewUnits, readNewUnitTabs, readOlderPlates, readPriceListValues } from "./sheet";
import { mirrorPatch, PAPER_NAMED, planSheetCars, priceListDetails, sheetUnits, SHEET_OWNED, type AppCar, type SheetUnit } from "./sheet-rows";

// The sheet is the list of cars (16 Dec 2026). The new units tabs ("2026 NEW UNITS", "2027 NEW UNITS"...) say which cars Gold Aces has; the app
// keeps a car record for each one not SOLD on the sold units sheet (from 17 Dec 2026 on, SOLD or not: its papers), for what the sheet does not hold (the papers, the case, the seller, the sale).
// - A car on a tab and not in the app is made, from its row (no Drive folder: that is made with the first photo). Its history starts "(created)", source "sheet".
// - The stock facts (SHEET_OWNED) follow the sheet; the papers' wording (PAPER_NAMED: make, color, year, registered owner) is only filled while
//   blank, a difference is a warning on the car's page.
// - A car the app made, with nothing on it yet, leaves again when its rows go (also from PRICELIST) or it is SOLD and arrived before 17 Dec 2026. Any other car is never removed by itself.
// - A car an Admin cleared, or that is only on PRICELIST, is made again from its row when it is opened (carFromSheet).
// Nothing is written to any sheet here.

type Row = Record<string, unknown>;
const COLS = ["id", "plate_no", "stock_state", ...SHEET_OWNED, ...PAPER_NAMED].join(", ");
const page = (q: PromiseLike<unknown>) => q as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;

/** Everything the app needs to follow the sheet, read once: the sheet's cars, their SOLD state, the app's cars and what is on them. Read only. */
export async function readSheetPicture() {
  const db = docsDb();
  const [tabs, sales, kept, current, made, priceList, older] = await Promise.all([
    readNewUnitTabs(),
    loadSales(),
    keptArrivals(),
    allRows<Row>((from, to) => page(db.from("docs_units_current").select(COLS).order("id").range(from, to))),
    allRows<Row>((from, to) => page(db.from("docs_unit_history").select("unit_id").eq("field", "(created)").eq("source", "sheet").order("unit_id").range(from, to))),
    readPriceListValues(),
    readOlderPlates(),
  ]);
  if (current.error) throw new Error(`The car records could not be read: ${current.error.message}`);
  const units = tabs.flatMap((t) => sheetUnits(t.values, t.tab));
  const madeIds = new Set((made.data ?? []).map((r) => String(r.unit_id)));
  const rows = current.data ?? [];
  // what is on the cars the app made itself (few): a photo, a Drive folder, a sale, an AR
  const madePlates = rows.filter((r) => madeIds.has(String(r.id))).map((r) => String(r.plate_no));
  const work = new Set<string>();
  if (madePlates.length) {
    const hits = await Promise.all([
      db.from("folder_files").select("plate_no").in("plate_no", madePlates),
      db.from("car_sales").select("plate_no").in("plate_no", madePlates),
      db.from("deal_units").select("plate_no").in("plate_no", madePlates),
      db.from("unit_folders").select("plate_no").in("plate_no", madePlates).not("folder_id", "is", null),
    ]);
    for (const h of hits) { if (h.error) throw new Error(`Could not read what is on the cars: ${h.error.message}`); for (const r of h.data ?? []) work.add(String(r.plate_no)); }
  }
  // SOLD counts only since the car's latest arrival (the sheet's rows and the app's car): a car bought back is not sold
  const arrived = latestArrivals([...units, ...rows.map((r) => ({ plate: String(r.plate_no), arrived: r.arrival_date ? String(r.arrival_date) : null }))]);
  const sold = soldSince(sales, arrived);
  const soldPlates = new Set([...sold].filter(([, s]) => s === "SOLD").map(([p]) => p));
  const app: AppCar[] = rows.map((r) => ({ id: String(r.id), plate: String(r.plate_no), sold: r.stock_state === "Sold" || soldPlates.has(String(r.plate_no)), madeBySheet: madeIds.has(String(r.id)), hasWork: work.has(String(r.plate_no)) }));
  const plan = planSheetCars(units, soldPlates, app, new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean)), older);
  return { tabs, units, sold, sales, kept, rows, plan };
}

/** One car record from what its row on the sheet says, last on the sale list. `source`: which sheet; only a car of the NEW UNITS tabs ("sheet") leaves again with its row. */
export async function makeCar(plate: string, details: Record<string, string>, source: "sheet" | "docs sheet" = "sheet", extra: Record<string, string> = {}) {
  const db = docsDb();
  const { data: last } = await db.from("docs_units").select("stock_order").order("stock_order", { ascending: false }).limit(1);
  return db.from("docs_units").insert({
    plate_no: plate, plate_display: formatPlate(plate), ...mirrorPatch({}, details), ...extra, arrival_raw: details.arrival_date || null,
    source: "app", last_change_source: source, created_by: null, updated_by: null, stock_state: "Onhand", in_stock: true, stock_order: Number(last?.[0]?.stock_order ?? 0) + 1,
  });
}

/** What the sheet says of one car: its latest NEW UNITS row and its PRICELIST row, the one that arrived later first. Null: on neither (or no sheet). Read only. */
export async function sheetDetails(plate: string): Promise<Record<string, string> | null> {
  if (!priceListSheetOn()) return null;
  const key = normalizePlate(plate);
  const [units, priceList] = await Promise.all([readNewUnits(), readPriceListValues()]);
  const unit = units.filter((u) => u.plate === key).at(-1)?.details, listed = priceListDetails(priceList, key);
  if (!unit || !listed) return unit ?? listed;
  return (listed.arrival_date ?? "") > (unit.arrival_date ?? "") ? { ...unit, ...listed } : { ...listed, ...unit };
}

/** A car on the sheet with no record in the app (an Admin cleared it, or it was never added) gets one from its row. False: it is not on the sheet. */
export async function carFromSheet(plate: string): Promise<boolean> {
  const key = normalizePlate(plate), details = await sheetDetails(key);
  if (!details) return false;
  const { data: there, error: unread } = await docsDb().from("docs_units_current").select("id").eq("plate_no", key).maybeSingle();
  if (unread) throw new Error(`The car could not be read: ${unread.message}`);
  if (there) return true;
  const { error } = await makeCar(key, details);
  if (error && error.code !== "23505") throw new Error(`The car could not be made from the sheet: ${error.message}`); // 23505: someone opened it at the same moment
  return true;
}

/** Makes, updates and removes the car records so the app follows the sheet. */
export async function mirrorFromSheet(): Promise<{ created: string[]; changed: string[]; removed: string[]; blocked: number }> {
  if (!priceListSheetOn() || priceListTestMode()) return { created: [], changed: [], removed: [], blocked: 0 }; // a test sheet changes no car
  const db = docsDb();
  const { units, sales, kept, rows, plan } = await readSheetPicture();
  const latest = new Map<string, SheetUnit>(units.map((u) => [u.plate, u]));
  const out = { created: [] as string[], changed: [] as string[], removed: [] as string[], blocked: plan.blocked };
  if (plan.blocked) console.error(`sheet mirror: ${plan.blocked} cars would be made at once (more than allowed): none made`);

  // no person made these changes: updated_by is cleared so the history shows the sheet, not the last person who edited the car
  for (const row of rows) {
    const unit = latest.get(String(row.plate_no));
    // sold and bought back: a row of the earlier time round is not copied onto the car now, and the new row is not copied onto the sold car
    // record (Add a car keeps that one as the earlier arrival and makes the new one, as for any car bought back)
    const appArrival = row.arrival_date ? String(row.arrival_date).slice(0, 10) : null;
    const otherRound = !!unit && (earlierRound(unit, sales, appArrival, kept.get(unit.plate)) || earlierRound({ plate: unit.plate, arrived: appArrival }, sales, unit.arrived));
    const patch = unit && !otherRound ? mirrorPatch(row, unit.details) : {};
    if (!Object.keys(patch).length) continue;
    const { error } = await db.from("docs_units").update({ ...patch, updated_by: null, last_change_source: "sheet" }).eq("id", String(row.id));
    if (error) console.error(`sheet mirror: ${row.plate_no}: ${error.message}`); else out.changed.push(String(row.plate_no));
  }

  for (const u of plan.create) {
    const { error } = await makeCar(u.plate, u.details);
    if (error) console.error(`sheet mirror: could not make ${u.plate}: ${error.message}`); else out.created.push(u.plate);
  }

  for (const car of plan.remove) {
    const { error } = await db.from("docs_units").update({ archived_at: new Date().toISOString(), archived_by: null, in_stock: false, updated_by: null, last_change_source: "sheet" }).eq("id", car.id).is("archived_at", null);
    if (error) { console.error(`sheet mirror: could not remove ${car.plate}: ${error.message}`); continue; }
    await db.from("unit_folders").delete().eq("plate_no", car.plate).is("folder_id", null);
    await db.from("unit_workflow").delete().eq("plate_no", car.plate);
    out.removed.push(car.plate);
  }
  if (out.created.length || out.removed.length) console.info(`[sheet mirror] made ${out.created.join(" ") || "none"}; removed ${out.removed.join(" ") || "none"}`);
  return out;
}

let mirrored: string | null = null;
let running: Promise<unknown> | null = null;
/** Runs the mirror once per edit of the price list sheet or the sold units sheet (their last edit times, from Drive). Several screens asking at
 *  once start it once. shortcut: the "last mirrored" mark lives in one server instance, so a fresh instance mirrors once more (harmless: nothing
 *  differs, nothing is written). */
export async function mirrorIfSheetChanged(): Promise<void> {
  const ids = [process.env.PRICELIST_SHEET_ID, process.env.SOLD_SHEET_ID].map((x) => x?.trim()).filter((x): x is string => !!x);
  if (!priceListSheetOn() || running) return;
  const stamps = await Promise.all(ids.map((id) => sheetModified(id).catch(() => null)));
  if (stamps.some((s) => !s)) return;
  const stamp = stamps.join("|");
  if (stamp === mirrored || running) return;
  // a failure is logged once per edit of the sheets, not on every ask: the next edit tries again
  running = mirrorFromSheet().catch((e) => console.error("sheet mirror:", e instanceof Error ? e.message : e))
    .then(() => import("./handover").then((h) => h.handoverPass())).catch((e) => console.error("new units handover:", e instanceof Error ? e.message : e)).finally(() => { mirrored = stamp; running = null; });
  await running;
}
