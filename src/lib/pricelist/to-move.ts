import "server-only";
import { normalizePlate } from "@/lib/rules/plate";
import { soldStatusByPlate } from "@/lib/sold/sheet";
import { priceListSheetOn, readNewUnits, readPriceListValues } from "./sheet";
import { toMove, type SheetUnit } from "./sheet-rows";

export type UnitToMove = SheetUnit & { reserved: boolean };

/** The units of the NEW UNITS tabs not on PRICELIST yet (unsold), for the Marketing Manager. Read only; null when the sheet is off. */
export async function loadToMove(): Promise<UnitToMove[] | null> {
  if (!priceListSheetOn()) return null;
  const [units, sold, priceList] = await Promise.all([readNewUnits(), soldStatusByPlate(), readPriceListValues()]);
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  return toMove(units, sold, listed);
}
