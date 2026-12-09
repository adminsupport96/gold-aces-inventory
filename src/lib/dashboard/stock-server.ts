import "server-only";
import { cacheLife } from "next/cache";
import { carDataVersion } from "@/lib/cars/read";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { allRows } from "@/lib/supabase/select-all";
import type { StockCar } from "./stock";

const COLS = "plate_no, plate_display, year_model, make, model_variant, arrival_date, stock_state, in_stock, buying_source, body_group, list_price, reprice";

/** Every car of the register (its latest arrival), with what Gold Aces paid when `withBuying`. Read again only when car data changed. */
export async function loadStockCars(withBuying: boolean): Promise<StockCar[]> {
  const version = await carDataVersion();
  return version ? stockAt(version, manilaToday(), withBuying) : readStock(withBuying);
}
async function stockAt(version: string, today: string, withBuying: boolean): Promise<StockCar[]> {
  "use cache";
  cacheLife("max"); // the key changes whenever the data does
  void version; void today;
  return readStock(withBuying);
}

async function readStock(withBuying: boolean): Promise<StockCar[]> {
  const read = (cols: string) => allRows((from, to) => docsDb().from("docs_units_current").select(cols).order("plate_no").range(from, to));
  let { data, error } = await read(withBuying ? `${COLS}, buying_price` : COLS);
  // before migration 99 is applied there is no buying_price column: the dashboard works without it
  if (error && /buying_price/.test(error.message)) ({ data, error } = await read(COLS));
  if (error) throw new Error(`The cars could not be read: ${error.message}`);
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
    plate: String(r.plate_display ?? r.plate_no),
    name: [String(r.year_model ?? "").slice(-2), r.make, r.model_variant].filter(Boolean).join(" "),
    arrived: (r.arrival_date as string | null) ?? null, state: (r.stock_state as string | null) ?? null, inStock: r.in_stock !== false,
    source: (r.buying_source as string | null) ?? null, body: (r.body_group as string | null) ?? null,
    price: num(r.reprice) ?? num(r.list_price), bought: withBuying ? num(r.buying_price) : null,
  }));
}
