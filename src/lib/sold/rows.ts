import { parseMoney } from "@/lib/cars/model";
import { normalizePlate } from "@/lib/rules/plate";

// The sold units sheet's monthly tabs ("DEC 2026 SALES") as rows (pure code; the reading is in sheet.ts, read only).
// A no., B MARKETING, C SALES, D YM, E MAKE, F MODEL, G TR, H PLATE NUMBER, I SELLING PRICE, J AGREED PRICE, K-M reservation (amount, bank,
// date), N-P partial, Q-S full payment, T-U financing (firm, amount), V-W trade in (unit, amount), X BALANCE, Y RELEASE DATE w/ notes,
// Z SOURCE, AA STATUS (SOLD, RESERVATION, CANCELLED), AB NAME, AC CONTACT NUMBER, AD TRANSFER STATUS. Dates are month/day, no year.

export interface SoldRow {
  /** its row on the tab, counted from 1 */ row?: number;
  /** the tab, e.g. "DEC 2026" */ month: string; monthKey: string; no: number;
  plate: string; plateDisplay: string; year: string; make: string; model: string; trans: string;
  marketing: string; sales: string; source: string; status: string;
  sellingPrice: number | null; agreedPrice: number | null; balance: number | null;
  reservation: number | null; partial: number | null; full: number | null; financingFirm: string; financing: number | null; tradeIn: string; tradeInAmount: number | null;
  /** the reservation date, YYYY-MM-DD (the year from the tab) */ reservedOn: string | null; fullPaidOn: string | null;
  release: string; transfer: string; buyer: string; contact: string;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const t = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** "DEC 2026 SALES", "SEPT 2026 SALES", "JANUARY 2026 SALES" → its month and year; null for any other tab. */
export function salesTab(title: string): { month: number; year: number } | null {
  const m = /^([A-Z]+) (\d{4}) SALES$/i.exec(title.trim());
  const month = m ? MONTHS.indexOf(m[1].slice(0, 3).toUpperCase()) + 1 : 0;
  return m && month ? { month, year: Number(m[2]) } : null;
}

/** "11/10" (or "2.28") written in a tab of month/year: a month far later than the tab's is of the year before (a December reservation in January's tab); a month just after is the same year. */
export function dayOf(v: unknown, tab: { month: number; year: number }): string | null {
  const m = /^(\d{1,2})[/.](\d{1,2})\b/.exec(t(v));
  if (!m) return null;
  const mo = +m[1], d = +m[2], y = mo - tab.month > 6 ? tab.year - 1 : tab.year;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
}

/** One sales tab's rows: the numbered rows with a plate (headings and the source summary at the bottom are left out). */
export function soldRows(title: string, values: string[][]): SoldRow[] {
  const tab = salesTab(title);
  if (!tab) return [];
  const month = title.replace(/ SALES$/i, "").trim(), monthKey = `${tab.year}-${String(tab.month).padStart(2, "0")}`;
  const money = (v: unknown) => parseMoney(t(v));
  return values.map((r, i) => ({ r, row: i + 1 })).filter(({ r }) => /^\d+$/.test(t(r[0])) && normalizePlate(r[7]).length >= 4).map(({ r, row }) => ({
    row, month, monthKey, no: Number(t(r[0])),
    plate: normalizePlate(r[7]), plateDisplay: t(r[7]).toUpperCase(), year: t(r[3]), make: t(r[4]).toUpperCase(), model: t(r[5]).toUpperCase(), trans: t(r[6]).toUpperCase(),
    marketing: t(r[1]), sales: t(r[2]), source: t(r[25]), status: t(r[26]).toUpperCase(),
    sellingPrice: money(r[8]), agreedPrice: money(r[9]), balance: parseMoney(t(r[23])) ?? (/^₱?\s*0(\.0+)?$/.test(t(r[23])) ? 0 : null),
    reservation: money(r[10]), partial: money(r[13]), full: money(r[16]), financingFirm: t(r[19]), financing: money(r[20]), tradeIn: t(r[21]), tradeInAmount: money(r[22]),
    reservedOn: dayOf(r[12], tab), fullPaidOn: dayOf(r[18], tab),
    release: t(r[24]), transfer: t(r[29]), buyer: t(r[27]), contact: t(r[28]),
  }));
}

export interface SoldFilter { q: string; status: string[]; month: string; from: string; to: string }
export const EMPTY_SOLD_FILTER: SoldFilter = { q: "", status: [], month: "", from: "", to: "" };

/** Search (plate, car, buyer, sales, source), status, the month tab, and a date range on the reservation date. */
export function filterSold(rows: SoldRow[], f: SoldFilter): SoldRow[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const hay = `${r.plate} ${r.plateDisplay} ${r.year} ${r.make} ${r.model} ${r.buyer} ${r.sales} ${r.marketing} ${r.source} ${r.financingFirm}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) return false;
    if (f.status.length && !f.status.includes(r.status)) return false;
    if (f.month && r.monthKey !== f.month) return false;
    if (f.from && !(r.reservedOn && r.reservedOn >= f.from)) return false;
    if (f.to && !(r.reservedOn && r.reservedOn <= f.to)) return false;
    return true;
  });
}
