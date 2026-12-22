import "server-only";
import { appUrl, notify } from "@/lib/notify";
import { digestText } from "@/lib/notify/digests";
import { loadSales } from "@/lib/sold/sheet";
import { earlierRound, latestArrivals, soldSince } from "@/lib/sold/to-move";
import { newUnitText, waitingItems } from "./handover-text";
import { clearValidatedGray, priceListTestMode, readNewUnitTabs, readNewUnits, writeForChecking } from "./sheet";
import { DOCS_CHECK_FROM, forChecking } from "./sheet-rows";
import { loadToMove } from "./to-move";

/**
 * After every change of the sheets (with the mirror): a new unit's blank DOCS CHECK (P) gets FOR CHECKING, the docs officer and the Marketing
 * Manager hear of it once. VALIDATED and TRANSFERRED are marks on the sheet: no message. Only units from DOCS_CHECK_FROM on, not SOLD.
 */
export async function handoverPass(): Promise<{ marked: number; told: number }> {
  const [tabs, units, sales] = await Promise.all([readNewUnitTabs(), readNewUnits(), loadSales()]);
  const arrived = latestArrivals(units), sold = soldSince(sales, arrived); // a car bought back: its earlier sale does not count
  const withHeader = new Set(tabs.filter((t) => t.ok && t.docsHeader).map((t) => t.tab));
  let marked = 0, told = 0;
  for (const u of forChecking(units.filter((x) => !earlierRound(x, sales, arrived.get(x.plate))), withHeader, sold)) if (await writeForChecking(u.tab, u.row).catch(() => false)) marked++;
  const latest = new Map(units.map((u) => [u.plate, u]));
  // a car Add a car put on PRICELIST in gray: back to no fill once its new units row says VALIDATED (22 Dec 2026)
  await clearValidatedGray(new Set([...latest.values()].filter((u) => u.docsCheck === "VALIDATED").map((u) => u.plate))).catch((e) => console.error("PRICELIST gray:", e instanceof Error ? e.message : e));
  if (priceListTestMode()) return { marked, told }; // a test sheet tells no one
  for (const u of latest.values()) {
    if (!u.arrived || u.arrived < DOCS_CHECK_FROM || sold.get(u.plate) === "SOLD") continue;
    told += (await notify({ category: "new_unit", dedupe: `new-unit:${u.plate}`, text: newUnitText(u) })).sent;
  }
  return { marked, told };
}

/** The Marketing Manager's morning list of units still not on PRICELIST (arrived before today). */
export async function pricelistWaiting(today: string) {
  if (priceListTestMode()) return { sent: 0 };
  const units = await loadToMove();
  const text = units && digestText("📋 Not on PRICELIST yet", today, waitingItems(units, today), appUrl("/new-cars"));
  return text ? notify({ category: "pricelist_waiting", dedupe: `pricelist-waiting:${today}`, text }) : { sent: 0 };
}
