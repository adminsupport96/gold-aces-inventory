// The Sales Manager's job (17 Dec 2026): take a sold car off PRICELIST and put it on the sold units sheet. The app writes neither sheet;
// it lists what is left to do. A person's report ("Tell the Sales Manager it's sold") adds a car; the sheets take it off the list.
import { normalizePlate } from "@/lib/rules/plate";

export interface SoldReport { id: string; plate: string; note: string | null; reportedAt: string; reportedBy: string; /** the reporter's user id */ reportedById?: string;
  /** when the document officer gave the releasing docs to the salesperson, and who she is (19 Dec 2026) */ releasedAt?: string | null; releasedBy?: string | null }
export interface SoldToMove { plate: string; reportId?: string; reportedBy?: string; reportedAt?: string; note?: string | null; onPricelist: boolean; onSoldSheet: boolean }

/** On a date before the car's current arrival (it was sold before and bought back): not about the car on sale now. */
const before = (on: string | null | undefined, arrival: string | undefined) => !!on && !!arrival && on.slice(0, 10) < arrival;

/** The sold sheet's status by plate, counting only rows dated on or after the car's current arrival (`arrived`, YYYY-MM-DD by plate). */
export function soldSince(rows: { plate: string; status: string; on: string | null }[], arrived: Map<string, string>): Map<string, string> {
  const status = new Map<string, string>();
  for (const r of rows) {
    const key = normalizePlate(r.plate);
    if (!key || r.status === "CANCELLED" || before(r.on, arrived.get(key))) continue;
    status.set(key, status.get(key) === "SOLD" ? "SOLD" : r.status);
  }
  return status;
}

/**
 * `listed`: plates on PRICELIST; `sold`: the sold units sheet's status by plate; `appSold`: plates Sold in the app (all normalized).
 * A reported car stays until it is off PRICELIST and SOLD on the sold sheet; an unreported car shows while it is sold and still on PRICELIST.
 */
export function soldToMove(reports: SoldReport[], listed: Set<string>, sold: Map<string, string>, appSold: Set<string>, arrived: Map<string, string> = new Map()): SoldToMove[] {
  const state = (plate: string) => ({ onPricelist: listed.has(plate), onSoldSheet: sold.get(plate) === "SOLD" });
  const out: SoldToMove[] = [];
  const seen = new Set<string>();
  for (const r of [...reports].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))) {
    const plate = normalizePlate(r.plate);
    if (!plate || seen.has(plate) || before(r.reportedAt, arrived.get(plate))) continue; // a report from the car's earlier time with Gold Aces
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
