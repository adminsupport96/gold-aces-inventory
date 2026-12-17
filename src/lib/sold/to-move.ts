// The Sales Manager's job (17 Dec 2026): take a sold car off PRICELIST and put it on the sold units sheet. The app writes neither sheet;
// it lists what is left to do. A person's report ("Tell the Sales Manager it's sold") adds a car; the sheets take it off the list.
import { normalizePlate } from "@/lib/rules/plate";

export interface SoldReport { id: string; plate: string; note: string | null; reportedAt: string; reportedBy: string; /** the reporter's user id */ reportedById?: string }
export interface SoldToMove { plate: string; reportId?: string; reportedBy?: string; reportedAt?: string; note?: string | null; onPricelist: boolean; onSoldSheet: boolean }

/**
 * `listed`: plates on PRICELIST; `sold`: the sold units sheet's status by plate; `appSold`: plates Sold in the app (all normalized).
 * A reported car stays until it is off PRICELIST and SOLD on the sold sheet; an unreported car shows while it is sold and still on PRICELIST.
 */
export function soldToMove(reports: SoldReport[], listed: Set<string>, sold: Map<string, string>, appSold: Set<string>): SoldToMove[] {
  const state = (plate: string) => ({ onPricelist: listed.has(plate), onSoldSheet: sold.get(plate) === "SOLD" });
  const out: SoldToMove[] = [];
  const seen = new Set<string>();
  for (const r of [...reports].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))) {
    const plate = normalizePlate(r.plate);
    if (!plate || seen.has(plate)) continue;
    seen.add(plate);
    const s = state(plate);
    if (!s.onPricelist && s.onSoldSheet) continue; // done
    out.push({ plate, reportId: r.id, reportedBy: r.reportedBy, reportedAt: r.reportedAt, note: r.note, ...s });
  }
  for (const plate of listed) {
    if (seen.has(plate)) continue;
    const s = state(plate);
    if (s.onSoldSheet || appSold.has(plate)) { seen.add(plate); out.push({ plate, ...s }); }
  }
  return out;
}
