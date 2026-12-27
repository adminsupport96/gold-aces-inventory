import { daysBetween } from "@/lib/dates";
import { digestText } from "@/lib/notify/digests";

// Financed sales whose lender has not answered yet (28 Dec 2026): Reserved until the Sales Manager or an Admin says approved (good as sold) or
// declined (the sale is cancelled). Pure.

export interface FinancingRow { id: string; dealNo: string; buyer: string; car: string; plates: string; plateNos: string[]; lender: string; /** the day the sale was saved, YYYY-MM-DD */ since: string; createdAt: string; /** the car traded in, to give back when it is declined */ tradeIn: string }

/** Nobody has to answer for a sale that went on: every car is SOLD on the sold units sheet, or its releasing docs were asked for after the sale.
 *  `sold`: plates SOLD on that sheet; `asked`: when each plate's releasing docs were last asked for. */
export const stillWaiting = (rows: FinancingRow[], sold: Set<string>, asked: Map<string, string>): FinancingRow[] =>
  rows.filter((r) => !r.plateNos.length || !r.plateNos.every((p) => sold.has(p) || Date.parse(asked.get(p) ?? "") >= Date.parse(r.createdAt)));

export const waited = (r: FinancingRow, today: string): string => { const n = Math.max(0, daysBetween(r.since, today)); return n ? `waiting ${n} ${n === 1 ? "day" : "days"}` : "since today"; };

/** The Sales Manager's morning message; a sale made today is asked about from tomorrow. */
export const financingText = (today: string, rows: FinancingRow[], link: string): string | null =>
  digestText("🏦 Financing update needed", today, rows.filter((r) => r.since < today).map((r) => ({ title: [r.buyer, r.car, r.plates].filter(Boolean).join(" · "), detail: `${r.lender} · ${waited(r, today)}` })), `Approved or declined? Update here:\n${link}`);

export const DECLINED = "Financing declined";
export const OTHER = "Other";
/** The reasons to tap when a sale is cancelled; Other is typed. */
export const cancelReasons = (financed: boolean): string[] => [...(financed ? [DECLINED] : []), "Buyer backed out", OTHER];
