import "server-only";
import { normalizePlate } from "@/lib/rules/plate";
import { loadSales } from "@/lib/sold/sheet";
import { latestArrivals, soldSince } from "@/lib/sold/to-move";
import { priceListSheetOn, readNewUnits, readPriceListValues } from "./sheet";
import { toMove, type SheetUnit } from "./sheet-rows";

export type UnitToMove = SheetUnit;

/** The units of the NEW UNITS tabs not on PRICELIST yet (not sold or reserved), for the Marketing Manager. Read only; null when the sheet is off. */
export async function loadToMove(): Promise<UnitToMove[] | null> {
  if (!priceListSheetOn()) return null;
  const [units, sales, priceList] = await Promise.all([readNewUnits(), loadSales(), readPriceListValues()]);
  const sold = soldSince(sales, latestArrivals(units)); // a car bought back: its earlier sale does not count
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  return toMove(units, sold, listed);
}
