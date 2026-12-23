import "server-only";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { loadSales } from "@/lib/sold/sheet";
import { soldSince } from "@/lib/sold/to-move";
import { allRows } from "@/lib/supabase/select-all";
import { priceListSheetOn, readPriceListValues } from "./sheet";
import { sheetStatusMap, type SheetStatus } from "./sheet-rows";

/** Every car's status as the sheets say it now (kept 10 seconds, like the sheets' own reads), or null when no price list sheet is set up. Read only. */
export async function sheetStatuses(): Promise<Map<string, SheetStatus> | null> {
  if (!priceListSheetOn()) return null;
  const [values, sales, cars] = await Promise.all([
    readPriceListValues(), loadSales(),
    allRows<{ plate_no: string; arrival_date: string | null }>((from, to) => docsDb().from("docs_units_current").select("plate_no, arrival_date").order("id").range(from, to)),
  ]);
  if (cars.error) throw new Error(`The cars could not be read: ${cars.error.message}`);
  const arrived = new Map((cars.data ?? []).filter((c) => c.arrival_date).map((c) => [String(c.plate_no), String(c.arrival_date).slice(0, 10)]));
  return sheetStatusMap(values, soldSince(sales, arrived), manilaToday()); // a sale from before the car came back does not count
}
