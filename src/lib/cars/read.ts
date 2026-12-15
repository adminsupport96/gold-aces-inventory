import "server-only";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { awaitsPrice } from "./awaiting";
import { carRowOf, type CarFacts, type StockFacts } from "./from-db";
import type { CarRow } from "./model";
import { allRows } from "@/lib/supabase/select-all";
import { isOpen } from "@/lib/repairs/model";
import { priceListSheetOn, readPriceListValues } from "@/lib/pricelist/sheet";
import { sheetCars, unpricedRows } from "@/lib/pricelist/sheet-rows";

// Car Inventory reads the app's own database: the price list (stock rows) joined with each car's record. With PRICELIST_SHEET_ID set
// (15 Dec 2026) the cars in stock are the PRICELIST tab of the price list sheet instead, read each time; the database adds what the sheet lacks.

export interface CarsData { cars: CarRow[]; at: number }

/** The tag of an available car with an open repair it can be shown with (it stays for sale; marketing may post it). */
export const REPAIR_ON_DISPLAY = "Repair · on display";

/** The columns of the car record that the sale list adds (migration 40). */
export const STOCK_COLS = "body_group, stock_order, agreed_price, list_price, target_price, reprice, retarget, tools, location, stock_note";
const CAR_COLS = "id, in_stock, plate_no, plate_display, arrival_date, year_model, make, model_variant, color, mileage, trans, fuel, encumbrance, spare_key, body_type, buying_source, or_expiry, papers_with, stock_state, state_for, state_on";

/**
 * Where all car data stands: the sum of the per-car change counts the database keeps (migration 90: a trigger on the car record, its sale, repairs,
 * folder, photos and approvals). Any change, from the app, a bot, a script or by hand, makes it go up. Null when it cannot be read: then nothing is
 * cached. Asked once per request.
 */
export const carDataVersion = cache(async (): Promise<string | null> => {
  // shortcut: sums one small row per car in the app; past a few thousand cars, move the sum into an SQL function (one row back instead of pages)
  const { data, error } = await allRows<{ version: number }>((from, to) => docsDb().from("car_versions").select("version").order("plate_no").range(from, to));
  if (error || !data) return null;
  return `${data.length}:${data.reduce((sum, r) => sum + Number(r.version), 0)}`;
});

/** The cars, read again only when car data changed (or the day changed: days in stock count from today). The sheet, when on, is read every time. */
export async function loadCars(): Promise<CarsData> {
  const version = await carDataVersion();
  const [own, sheet] = await Promise.all([version ? carsAt(version, manilaToday()) : readCars(), priceListSheetOn() ? readPriceListValues() : null]);
  return sheet ? { cars: sheetCars(sheet, manilaToday(), own.cars), at: Date.now() } : own;
}
async function carsAt(version: string, today: string): Promise<CarsData> {
  "use cache";
  cacheLife("max"); // the key changes whenever the data does
  void version; void today; // the cache key
  return readCars();
}

async function readCars(): Promise<CarsData> {
  const db = docsDb();
  const read = (stock: string) => allRows((from, to) => db.from("docs_units_current").select(`${CAR_COLS}, ${stock}`).order("in_stock", { ascending: false }).order("stock_order").order("id").range(from, to));
  // every car of the register (the latest arrival of each plate), the ones on the sale list first; cars that were sold stay for reference
  const salesRead = allRows((from, to) => db.from("car_sales").select("plate_no, agreed_price, sold_on").neq("stage", "cancelled").eq("is_reference", false).is("earlier_arrival_id", null).not("agreed_price", "is", null).order("sold_on", { ascending: false, nullsFirst: false }).order("id").range(from, to)); // started now, so it runs at the same time as the cars
  const repairsRead = allRows<{ plate_no: string; status: string | null; can_display: boolean | null }>((from, to) => db.from("car_repairs").select("plate_no, status, can_display").eq("approval", "approved").order("id").range(from, to)); // started now, beside the cars
  let { data, error } = await read(STOCK_COLS);
  // before migration 77 is applied there is no agreed_price column: the list is read without it, so the page works either way
  if (error && /agreed_price/.test(error.message)) ({ data, error } = await read(STOCK_COLS.replace("agreed_price, ", "")));
  if (error) throw new Error(`Car Inventory could not be read: ${error.message}`);
  // a car with no price yet is not in the inventory: it waits in "New cars to price" until an Admin sets its price
  const rows = ((data ?? []) as unknown as (CarFacts & StockFacts & { id: string; stock_note: string | null })[]).filter((r) => !awaitsPrice(r));
  // the price agreed with the buyer, from the car's latest sale record, for a car that is reserved or sold
  const { data: sales } = await salesRead;
  const agreed = new Map<string, number>();
  for (const x of sales ?? []) if (!agreed.has(x.plate_no as string)) agreed.set(x.plate_no as string, Number(x.agreed_price));
  const today = manilaToday();
  // a car being repaired: off display (For repair) when a job says it cannot be shown or did not say; still on display when every open job says it can
  const { data: jobs } = await repairsRead;
  const onShow = new Set<string>(), offShow = new Set<string>();
  for (const j of jobs ?? []) if (isOpen({ status: j.status as string | null, approval: "approved" })) (j.can_display === true ? onShow : offShow).add(j.plate_no as string);
  const cars: CarRow[] = rows.map((r) => {
    const car = carRowOf({ ...r, remarks: r.stock_note, repair_status: null }, r, today, { agreedPrice: agreed.get(r.plate_no) ?? null });
    if (car.availability === "available" && onShow.has(r.plate_no) && !offShow.has(r.plate_no)) car.repairStatus = REPAIR_ON_DISPLAY;
    return car;
  });
  return { cars, at: Date.now() };
}

export interface AwaitingCar { plate: string; plateDisplay: string; /** empty for a car read from PRICELIST */ unitId: string; year: string; make: string; model: string; color: string; mileage: string; arrived: string | null }

/** The cars that have no price yet, the newest first. */
export async function loadAwaitingPrice(): Promise<AwaitingCar[]> {
  // with the price list sheet on, a car waits for a price when its PRICELIST row has none (the sheet is where prices live)
  if (priceListSheetOn()) return unpricedRows(await readPriceListValues()).reverse().map((r) => {
    const [make, ...model] = r.name.split(" ");
    return { plate: r.plate, plateDisplay: r.plateDisplay, unitId: "", year: r.year, make: make ?? "", model: model.join(" "), color: r.color, mileage: r.mileage, arrived: r.arrived };
  });
  const { data, error } = await allRows((from, to) => docsDb().from("docs_units_current").select("id, plate_no, plate_display, year_model, make, model_variant, color, mileage, arrival_date, in_stock, stock_state, list_price, reprice").eq("in_stock", true).order("arrival_date", { ascending: false, nullsFirst: false }).order("id").range(from, to));
  if (error) throw new Error(`The new cars could not be read: ${error.message}`);
  return ((data ?? []) as unknown as Record<string, string | null>[]).filter((r) => awaitsPrice(r)).map((r) => ({
    plate: r.plate_no as string, plateDisplay: (r.plate_display ?? r.plate_no) as string, unitId: r.id as string, year: r.year_model ?? "", make: r.make ?? "", model: r.model_variant ?? "", color: r.color ?? "", mileage: r.mileage ?? "", arrived: r.arrival_date,
  }));
}

/**
 * How many cars wait for a price (the number beside the menu entry, read on every page, so it is cheap): one count, no rows, and the answer is kept for 30 seconds.
 * The rule is the same as `awaitsPrice` (on the sale list, ready, no price and no reprice).
 */
export async function countAwaitingPrice(): Promise<number> {
  if (awaitingCount && Date.now() - awaitingCount.at < 30_000) return awaitingCount.n;
  // every page's menu shows this number: an older one is shown at once and the fresh one is counted for the next page, so no page waits for it
  if (awaitingCount) { const old = awaitingCount.n; void countNow(); return old; }
  return countNow();
}

async function countNow(): Promise<number> {
  if (priceListSheetOn()) {
    const n = await readPriceListValues().then((v) => unpricedRows(v).length, () => null);
    if (n === null) return awaitingCount?.n ?? 0;
    awaitingCount = { at: Date.now(), n };
    return n;
  }
  const { count, error } = await docsDb().from("docs_units_current").select("id", { count: "exact", head: true }).eq("in_stock", true)
    .or("stock_state.is.null,stock_state.eq.Onhand").or("list_price.is.null,list_price.lte.0").or("reprice.is.null,reprice.lte.0");
  if (error) return awaitingCount?.n ?? 0;
  awaitingCount = { at: Date.now(), n: count ?? 0 };
  return awaitingCount.n;
}

let awaitingCount: { at: number; n: number } | null = null;
/** Forgets the saved number of cars waiting for a price (after one was priced), so the menu shows the new number at once. */
export const forgetAwaitingCount = () => { awaitingCount = null; };
