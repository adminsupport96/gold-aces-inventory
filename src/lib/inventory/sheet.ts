import "server-only";
import { writeRemarks } from "@/lib/pricelist/sheet";
import type { SheetStatus } from "@/lib/pricelist/sheet-rows";
import { sheetStatuses } from "@/lib/pricelist/status";
import { normalizePlate } from "@/lib/rules/plate";
import { applyStatus } from "./remarks";
import type { InventoryAdapter, InventoryUnit, UnitStatus } from "./types";

const statusOf = (s: SheetStatus): UnitStatus => (s.state === "Reserved" || s.state === "Sold" ? s.state : "Available");
/** The app's car with the sheet's status; its own old status note is left out. */
const dress = (u: InventoryUnit, s: SheetStatus | undefined): InventoryUnit => (s ? { ...u, status: statusOf(s), remarks: s.remarks || undefined } : u);

/**
 * The price list sheet decides each car's status (23 Dec 2026): the app reads it there and keeps none of its own. A saved AR writes
 * "RESERVED - MAFI 12/19" (or SOLD) into the car's REMARKS cell. After a cancel or a change of unit nothing is cleared: the managers put the car
 * back on PRICELIST, and the next read finds it.
 */
export function createSheetInventory(db: InventoryAdapter): InventoryAdapter {
  const read = async () => (await sheetStatuses()) ?? new Map<string, SheetStatus>();
  return {
    clearsByHand: true,
    async listUnits() {
      const [units, sheet] = await Promise.all([db.listUnits(), read()]);
      const mine = new Set(units.map((u) => u.plate));
      const onlyOnSheet = [...sheet].filter(([plate, s]) => s.listed && !mine.has(plate)).map(([plate, s]): InventoryUnit => ({ plate, status: statusOf(s), remarks: s.remarks || undefined, makeType: s.makeType, year: s.year, color: s.color }));
      return [...units.map((u) => dress(u, sheet.get(u.plate))), ...onlyOnSheet];
    },
    async getUnit(plate) {
      const key = normalizePlate(plate), [unit, sheet] = await Promise.all([db.getUnit(key), read()]), s = sheet.get(key);
      if (!unit) return s?.listed ? { plate: key, status: statusOf(s), remarks: s.remarks || undefined, makeType: s.makeType, year: s.year, color: s.color } : null;
      return s ? dress(unit, s) : { ...unit, remarks: undefined };
    },
    async setStatus(plate, status, ref) {
      if (status === "Available") return;
      const key = normalizePlate(plate), s = (await read()).get(key);
      if (s && !s.listed) return; // already moved to the sold units sheet, which the app never writes
      await writeRemarks(key, (now) => applyStatus(now, status, ref)); // not on PRICELIST: it says so, and the job tries again later
    },
  };
}
