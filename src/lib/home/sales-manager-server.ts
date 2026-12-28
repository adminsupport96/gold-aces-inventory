import "server-only";
import { manilaToday } from "@/lib/dates";
import type { ModuleId } from "@/lib/navigation";
import { priceListSheetOn, readPriceListValues } from "@/lib/pricelist/sheet";
import { sheetCars } from "@/lib/pricelist/sheet-rows";
import { loadSoldRows, loadUncollected, soldSheetOn } from "@/lib/sold/sheet";
import { followUpsOn, loadMarketing } from "./follow-ups-server";
import { sortFollowUps, type FollowUps } from "./follow-ups";
import { collectibles, salesReport, withoutLocation, type Collectible, type PlacelessCar, type SalesReport } from "./sales-manager";

/** Each card on its own: a sheet that cannot be read (null) never takes the other cards down. undefined: hidden from this person on the Users page, so not read. */
export interface SalesManagerData { today: string; report?: SalesReport | null; owed?: Collectible[] | null; placeless?: PlacelessCar[] | null; /** undefined: the marketing sheet is not set up yet */ calls?: FollowUps | null }

export async function loadSalesManager(modules: readonly ModuleId[]): Promise<SalesManagerData> {
  const today = manilaToday();
  const part = async <T>(name: string, module: ModuleId, on: boolean, run: () => Promise<T>): Promise<T | null | undefined> => {
    if (!modules.includes(module)) return undefined;
    if (!on) return null;
    return run().catch((e) => { console.error(`[sales dashboard] ${name}: ${e instanceof Error ? e.message : "unknown"}`); return null; });
  };
  const [report, owed, placeless, calls] = await Promise.all([
    part("sales", "soldinfo", soldSheetOn(), async () => salesReport(await loadSoldRows(), today.slice(0, 7))),
    part("financing", "soldinfo", soldSheetOn(), async () => { const [rows, marked] = await Promise.all([loadSoldRows(), loadUncollected()]); return collectibles(rows, marked); }),
    part("locations", "cars", priceListSheetOn(), async () => withoutLocation(sheetCars(await readPriceListValues(), today, []))),
    followUpsOn() ? part("follow-ups", "home", true, async () => sortFollowUps((await loadMarketing()).list, today)) : undefined,
  ]);
  return { today, report, owed, placeless, calls };
}
