import "server-only";
import { manilaToday } from "@/lib/dates";
import { appUrl, notify } from "@/lib/notify";
import { digestText } from "@/lib/notify/digests";
import { soldStatusByPlate } from "@/lib/sold/sheet";
import { newUnitText, toFixText, toFixUnits, waitingItems } from "./handover-text";
import { readNewUnitTabs, readNewUnits, writeForChecking } from "./sheet";
import { DOCS_CHECK_FROM, forChecking } from "./sheet-rows";
import { loadToMove } from "./to-move";

/**
 * After every change of the sheets (with the mirror): a new unit's blank DOCS CHECK (P) gets FOR CHECKING, the docs officer and the Marketing
 * Manager hear of it once, and Buying hears of a row marked TO FIX (once a day while it says so). Only units from DOCS_CHECK_FROM on, not SOLD.
 */
export async function handoverPass(today = manilaToday()): Promise<{ marked: number; told: number; toFix: number }> {
  const [tabs, units, sold] = await Promise.all([readNewUnitTabs(), readNewUnits(), soldStatusByPlate()]);
  const withHeader = new Set(tabs.filter((t) => t.ok && t.docsHeader).map((t) => t.tab));
  let marked = 0, told = 0, toFix = 0;
  for (const u of forChecking(units, withHeader, sold)) if (await writeForChecking(u.tab, u.row).catch(() => false)) marked++;
  const latest = new Map(units.map((u) => [u.plate, u]));
  for (const u of latest.values()) {
    if (!u.arrived || u.arrived < DOCS_CHECK_FROM || sold.get(u.plate) === "SOLD") continue;
    told += (await notify({ category: "new_unit", dedupe: `new-unit:${u.plate}`, text: newUnitText(u) })).sent;
  }
  for (const u of toFixUnits([...latest.values()], sold)) toFix += (await notify({ category: "unit_to_fix", dedupe: `to-fix:${u.plate}:${today}`, text: toFixText(u) })).sent;
  return { marked, told, toFix };
}

/** The Marketing Manager's morning list of units still not on PRICELIST (arrived before today). */
export async function pricelistWaiting(today: string) {
  const units = await loadToMove();
  const text = units && digestText("📋 Not on PRICELIST yet", today, waitingItems(units, today), appUrl("/new-cars"));
  return text ? notify({ category: "pricelist_waiting", dedupe: `pricelist-waiting:${today}`, text }) : { sent: 0 };
}
