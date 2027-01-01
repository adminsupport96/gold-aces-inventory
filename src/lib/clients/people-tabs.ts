// The Buyers and Sellers tabs of the clients sheet (30 Dec 2026): lists the owner types on too. The app adds the people that are missing, on top, and fills
// empty boxes; it never clears, replaces or removes a row, also when the car leaves the inventory. Which cars count: src/lib/bible/sheet.ts, whose run
// writes them, one server at a time. Pure.
import { MONTH_COLUMNS, type Request } from "@/lib/bible/layout";
import { mobileOf } from "@/lib/buyers/model";
import type { BuyerRow } from "@/lib/buyers/server";
import type { SellerRow } from "@/lib/docs/sellers";
import { locate } from "@/lib/google/headings";
import { normalizePlate } from "@/lib/rules/plate";

export const BUYER_HEADER = ["DATE SOLD", "PLATE", "YM", "MAKE & MODEL", "FULL NAME", "MOBILE", "EMAIL", "ADDRESS", "BIRTHDAY", "ID TYPE", "ID NO", "PROMOTIONS", "REGISTERED", "REGISTERED BY", "DEALS"];

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** The day in a release note ("Dec 7", "Release today - Dec 1", "cash 11/14"), in or near the tab's month ("2026-12"); the month alone when it names none. */
function soldOn(release: string, monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number), word = new RegExp(`\\b(${MONTHS.join("|")})[A-Z]*\\.?\\s*(\\d{1,2})\\b`, "i").exec(release), digits = /\b(\d{1,2})[/.](\d{1,2})\b/.exec(release);
  const m = word ? MONTHS.indexOf(word[1].toUpperCase()) + 1 : Number(digits?.[1] ?? 0), d = Number((word ?? digits)?.[2] ?? 0);
  const day = new Date(Date.UTC(year + (m - month > 6 ? -1 : month - m > 6 ? 1 : 0), m - 1, d));
  return m && day.getUTCMonth() === m - 1 && day.getUTCDate() === d ? day.toISOString().slice(0, 10) : monthKey;
}

export interface SoldBuyer { /** the CAR ID of its row on DOCS; blank: none */ carId: string; on: string; plate: string; year: string; model: string; name: string; contact: string; address: string }
/** The buyers of one month tab: its SOLD rows with a name in SOLD TO, header row first. */
export function soldBuyers(monthKey: string, values: unknown[][]): SoldBuyer[] {
  const at = locate(MONTH_COLUMNS.map((c) => c.header), values[0] ?? []);
  const cell = (r: unknown[], h: string) => String(r[at[MONTH_COLUMNS.findIndex((c) => c.header === h)]] ?? "").replace(/\s+/g, " ").trim();
  return values.slice(1).filter((r) => cell(r, "STATUS") === "SOLD" && cell(r, "SOLD TO")).map((r) => ({
    carId: cell(r, "LINK ID"), on: soldOn(cell(r, "RELEASE DATE w/ NOTES"), monthKey), plate: cell(r, "PLATE NUMBER"), year: cell(r, "YM"), model: `${cell(r, "MAKE")} ${cell(r, "MODEL")}`.trim(),
    name: cell(r, "SOLD TO"), contact: mobileOf(cell(r, "CONTACT #")) ?? cell(r, "CONTACT #"), address: cell(r, "ADDRESS"),
  }));
}

/** The Buyers tab, header first: the registered buyers, newest first, then the month tabs' sales, newest first, but for one a registered buyer already shows. */
export const buyerRows = (rows: BuyerRow[], sales: SoldBuyer[] = []): string[][] => [BUYER_HEADER, ...rows.map((b) => [
  b.sold?.on ?? "", ...(["plate", "year", "model"] as const).map((k) => (b.sold?.cars ?? []).map((c) => c[k]).filter(Boolean).join(", ")), b.fullName, b.mobile, b.email, b.address, b.birthday ?? "", b.idType ?? "", b.idNo ?? "", b.promoOk ? "YES" : "NO", b.createdAt.slice(0, 10), b.createdByName ?? "", b.deals.map((d) => d.dealNo).join(", "),
]), ...sales.filter((s) => !rows.some((b) => (b.mobile === s.contact || b.fullName === s.name.toUpperCase()) && b.sold?.cars.some((c) => normalizePlate(c.plate) === normalizePlate(s.plate))))
  .sort((a, b) => b.on.localeCompare(a.on)).map((s) => [s.on, s.plate, s.year, s.model, s.name, s.contact, "", s.address, ...BUYER_HEADER.slice(8).map(() => "")])];

export const SELLER_HEADER = ["DATE ARRIVED", "PLATE", "YM", "MAKE & MODEL", "SELLER", "OWNER (ON THE CR)", "OWNER'S ADDRESS", "OWNER'S ID TYPE", "OWNER'S ID NO", "OWNER'S ID EXPIRES", "CONTACT", "EMAIL", "ARRIVED"];

/** The Sellers tab, header first, newest arrival first: one row per car, and one more for a co-owner. */
export const sellerRows = (rows: SellerRow[]): string[][] => [SELLER_HEADER, ...rows.map((s) => [
  s.arrived ?? "", s.plate, s.year, s.model, s.name, s.owner, s.address ?? "", s.idType ?? "", s.idNo ?? "", s.idExpiry ?? "", s.contact ?? "", s.email ?? "", s.arrived ?? "",
])];

// both tabs start with the date, the plate, the year, the car and the person
const ON = 0, PLATE = 1, NAME = 4;
const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
/** A date typed on the sheet comes as a number: days since 30 December 1899. */
const dayText = (v: unknown) => (typeof v === "number" && v > 40_000 ? new Date((v - 25_569) * 86_400_000).toISOString().slice(0, 10) : text(v));
const keysOf = (cells: string[], phone: number) => ({ plates: cells[PLATE].split(",").map((p) => normalizePlate(p)).filter(Boolean), name: cells[NAME].toUpperCase(), mobile: mobileOf(cells[phone]), month: cells[ON].slice(0, 7) });
type Keys = ReturnType<typeof keysOf>;
const person = (a: Keys, b: Keys) => (!!a.name && a.name === b.name) || (!!a.mobile && a.mobile === b.mobile);
const car = (a: Keys, b: Keys) => a.plates.some((p) => b.plates.includes(p));
/** When a row on the tab is the person the app has, the surest first (a co-owner can share a mobile): a name corrected on the tab is still the same sale of that car. */
const SAME: ((want: Keys, row: Keys) => boolean)[] = [
  (w, r) => !!w.name && w.name === r.name && car(w, r),
  (w, r) => person(w, r) && car(w, r),
  (w, r) => car(w, r) && (!r.month || r.month === w.month),
  (w, r) => person(w, r) && (!w.plates.length || !r.plates.length),
];

/** What the tab needs. `have`: the tab as read, headings first; `want`: buyerRows or sellerRows. */
export function planPeople(sheetId: number, have: unknown[][], want: string[][]): { requests: Request[]; added: number; filled: number } {
  const header = have[0] ?? [], at = locate(want[0], header), phone = want[0].findIndex((h) => h === "MOBILE" || h === "CONTACT");
  if (at[PLATE] < 0 || at[NAME] < 0) throw new Error(`no PLATE or ${want[0][NAME]} heading: nothing written there`);
  const rows = have.slice(1).map((r, i) => { const cells = at.map((c, n) => (c < 0 ? "" : n === ON ? dayText(r[c]) : text(r[c]))); return { row: i + 1, cells, keys: keysOf(cells, phone) }; }).filter((r) => r.cells.some(Boolean));
  const left = new Set(rows), missing = new Map(want.slice(1).map((cells) => [cells, keysOf(cells, phone)])), requests: Request[] = [];
  const value = (v: string) => (v ? { userEnteredValue: { stringValue: v } } : {});
  let filled = 0;
  for (const same of SAME) for (const [cells, keys] of missing) {
    const row = [...left].find((r) => same(keys, r.keys));
    if (!row) continue;
    left.delete(row); missing.delete(cells);
    cells.forEach((v, n) => {
      if (!v || at[n] < 0 || (row.cells[n] && !(n === ON && v.startsWith(`${row.cells[n]}-`)))) return; // the month alone gets its day
      filled++;
      requests.push({ updateCells: { range: { sheetId, startRowIndex: row.row, endRowIndex: row.row + 1, startColumnIndex: at[n], endColumnIndex: at[n] + 1 }, rows: [{ values: [value(v)] }], fields: "userEnteredValue" } });
    });
  }
  if (missing.size) requests.push(
    { insertDimension: { range: { sheetId, dimension: "ROWS", startIndex: 1, endIndex: 1 + missing.size }, inheritFromBefore: false } },
    { updateCells: { range: { sheetId, startRowIndex: 1, endRowIndex: 1 + missing.size, startColumnIndex: 0, endColumnIndex: header.length }, rows: [...missing.keys()].map((cells) => ({ values: header.map((_, c) => value(cells[at.indexOf(c)] ?? "")) })), fields: "userEnteredValue" } },
  );
  return { requests, added: missing.size, filled };
}
