// The Sales Manager's job (17 Dec 2026): take a sold car off PRICELIST and put it on the sold units sheet. The app writes neither sheet;
// it lists what is left to do. A person's report ("Tell the Sales Manager it's sold") adds a car; the sheets take it off the list.
import { normalizePlate } from "@/lib/rules/plate";
import type { SoldRow } from "./rows";

export interface SoldReport { id: string; plate: string; note: string | null; reportedAt: string; reportedBy: string; /** the reporter's user id */ reportedById?: string;
  /** when the document officer gave the releasing docs to the salesperson, and who she is (19 Dec 2026) */ releasedAt?: string | null; releasedBy?: string | null }
export interface SoldToMove { plate: string; reportId?: string; reportedBy?: string; reportedAt?: string; note?: string | null; onPricelist: boolean; onSoldSheet: boolean }

/** On a date before the car's current arrival (it was sold before and bought back): not about the car on sale now. */
const before = (on: string | null | undefined, arrival: string | undefined) => !!on && !!arrival && on.slice(0, 10) < arrival;

/** A sale of the sold units sheet (not cancelled), its plate normalized. `on`: the day paid in full, else reserved, else the month's end. */
export interface Sale { plate: string; status: string; on: string; buyer: string }
export const saleOf = (r: Pick<SoldRow, "plate" | "status" | "fullPaidOn" | "reservedOn" | "monthKey" | "buyer">): Sale =>
  // an undated row is taken at the month's end ("…-31" sorts after every day of the month), so a car that came in that month still counts as sold
  ({ plate: normalizePlate(r.plate), status: r.status, on: r.fullPaidOn ?? r.reservedOn ?? `${r.monthKey}-31`, buyer: r.buyer });

/** Each plate's latest arrival (YYYY-MM-DD) among the new units rows and the app's cars: a sale before it is the car's earlier time round. */
export function latestArrivals(items: { plate: string; arrived: string | null | undefined }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const { plate, arrived } of items) { const a = arrived?.slice(0, 10); if (a && !(out.get(plate)! >= a)) out.set(plate, a); }
  return out;
}

/** A new units row from the car's earlier time with Gold Aces: it came in before the car's current arrival, and was SOLD between the two or
 *  is on or before the arrival of the car record Add a car kept as its earlier arrival (`kept`: bought back, or came back without a sale).
 *  Its row is not the car's now: the mirror does not copy it, and the car gets a new row. */
export function earlierRound(u: { plate: string; arrived: string | null }, sales: Sale[], carArrival: string | null | undefined, kept?: string | null): boolean {
  const now = carArrival?.slice(0, 10), arrived = u.arrived;
  if (!now || !arrived || arrived >= now) return false;
  return (!!kept && arrived <= kept.slice(0, 10)) || sales.some((s) => s.plate === u.plate && s.status === "SOLD" && s.on >= arrived && s.on <= now);
}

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
