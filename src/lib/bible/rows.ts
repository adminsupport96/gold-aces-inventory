// The 2027 masterfile's rows (28 Dec 2026): which cars and sales belong on it, what each row says, and the difference with what is on the sheet now.
// Pure. Rows are found by the ids the app wrote (CAR ID, SALE KEY), never by position, so the officer can sort. Officer columns stay `undefined`
// here: nothing in this file has a value for them, so nothing can be written over them (but for photocopyNote, once, in an empty remark box). What the officer picks in a "pick" column is read first (picksOf).
import type { StockState } from "@/lib/cars/state";
import { completeOf, finishMarks, PAPER_COLUMNS } from "@/lib/docsbible/marks";
import { PHOTOCOPY } from "@/lib/docsbible/normalize";
import { vendorNames } from "@/lib/docs/seller";
import { unitCells } from "@/lib/pricelist/sheet-rows";
import type { SoldRow } from "@/lib/sold/rows";
import { saleOf } from "@/lib/sold/to-move";
import { BIBLE_YEAR, DOCS, DOCS_COLUMNS, MONTH, MONTH_COLUMNS, paperStatus, type Cell, type Column, type Names, type Write } from "./layout";

const START = `${BIBLE_YEAR}-01-01`;
const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const day = (v: unknown) => /^\d{4}-\d{2}-\d{2}/.exec(text(v))?.[0] ?? null;
/** A date as Google Sheets counts it: days since 30 December 1899. */
export const serial = (v: unknown): Cell => { const d = day(v); return d ? Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000) + 25_569 : ""; };

/** One purchase: a car record (docs_units), with the paper types of ITS OWN folder. `gone`: its record left the app (the price list mirror takes out a
 *  sold car with no papers): never added, but a row it already has still turns SOLD. */
export interface Purchase { id: string; plate: string; arrived: string | null; createdAt: string; gone?: boolean; values: Record<string, string | null>; types: string[] }
type Wanted = (Cell | undefined)[];
/** What left: a sale off the sold units sheet, a car off the app with no sale. */
const REMOVED = "REMOVED";

/** Each plate's purchases, the first one first (no date: before the dated ones). */
export function byPlate(purchases: Purchase[]): Map<string, Purchase[]> {
  const out = new Map<string, Purchase[]>();
  for (const p of [...purchases].sort((a, b) => (a.arrived ?? "").localeCompare(b.arrived ?? "") || a.createdAt.localeCompare(b.createdAt))) out.set(p.plate, [...(out.get(p.plate) ?? []), p]);
  return out;
}
/** The purchase a sale belongs to: the latest arrival on or before the sale's day; a car's only arrival when it has no date. Null: none fits. */
export function purchaseOf(sale: SoldRow, plates: Map<string, Purchase[]>): Purchase | null {
  const { plate, on } = saleOf(sale), mine = plates.get(plate) ?? [];
  if (mine.length === 1 && !mine[0].arrived) return mine[0];
  return mine.filter((p) => p.arrived && p.arrived <= on).at(-1) ?? null;
}

const STATUS: Partial<Record<StockState, string>> = { Onhand: "AVAILABLE", "Shipped to Cebu": "SHIPPED" };
const statusWord = (s: string | null | undefined) => STATUS[s as StockState] ?? text(s).toUpperCase();

/** The DOCS tab: a row for every purchase, and whether it belongs on the tab when it is not there yet (a car on it is never taken off).
 *  `sales`: null when the sold units sheet is off. `statuses`: the status the sheets say now, null when they are off. */
export function docsRows(purchases: Purchase[], sales: SoldRow[] | null, statuses: Map<string, { state: string }> | null): { id: string; belongs: boolean; cells: Wanted }[] {
  const plates = byPlate(purchases), sold = new Map<string, SoldRow[]>();
  for (const s of sales ?? []) if (s.status === "SOLD") { const p = purchaseOf(s, plates); if (p) sold.set(p.id, [...(sold.get(p.id) ?? []), s]); }
  // a car from before the year is only added while the sold units sheet still shows the sales from before it: without them a sold car looks unsold
  const knowsBefore = !!sales?.some((s) => s.monthKey < START.slice(0, 7));
  const ordered = [...plates.values()].flat().sort((a, b) => (a.arrived ?? "").localeCompare(b.arrived ?? "") || a.createdAt.localeCompare(b.createdAt));
  return ordered.map((p) => {
    if (p.gone) { // only its status: the rest of the row stays as it was
      const cells: Wanted = Array.from({ length: DOCS_COLUMNS.length });
      cells[DOCS.status] = sales ? (sold.has(p.id) ? "SOLD" : REMOVED) : undefined;
      return { id: p.id, belongs: false, cells };
    }
    const latest = plates.get(p.plate)!.at(-1) === p, mine = sold.get(p.id) ?? [], state = p.values.stock_state;
    const status = latest ? statuses?.get(p.plate)?.state ?? state : mine.length ? "Sold" : state;
    const soldThisYear = mine.some((s) => s.monthKey >= START.slice(0, 7));
    const belongs = !!p.arrived && p.arrived >= START || (latest && knowsBefore && !mine.some((s) => s.monthKey < START.slice(0, 7)) && (state !== "Sold" || soldThisYear));
    return { id: p.id, belongs, cells: docsCells(p, statusWord(status)) };
  });
}

function docsCells(p: Purchase, status: string): Wanted {
  const v = p.values, marks = finishMarks(v, p.types, !!text(v.co_owner_name));
  const [, units, ym, make, color, odo, trans, conduction, plate, fuel, origin, owner, remarks, spare] = unitCells(p.plate, v);
  const num = (s: string): Cell => (s ? Number(s) : "");
  const cells: Cell[] = [
    serial(p.arrived), num(units), ym, make, color, num(odo), trans, conduction, plate, text(v.engine_no), text(v.chassis_no), fuel, origin,
    vendorNames(owner, v.co_owner_name).filter(Boolean).join(" / "), remarks, spare, status, v.classification === "Not classified (legacy)" ? "" : text(v.classification),
    text(v.bank_source) || text(v.buying_source), serial(v.or_expiry), completeOf(marks) ?? "", ...PAPER_COLUMNS.map((c) => text(marks[c])),
  ];
  const out: Wanted = [p.id, ...cells];
  out[DOCS.wrote] = PICKED.map(([i]) => out[i]).join("|");
  return out;
}

/** The pick columns of DOCS (0-based) and the car's column each is saved in. */
const PICKED: [number, string][] = DOCS_COLUMNS.flatMap((c, i) => (c.who === "pick" ? [i] : [])).map((i, n) => [i, ["classification", ...PAPER_COLUMNS][n]]);

/** What the officer picked on the DOCS tab since the app last wrote (APP WROTE), by CAR ID. The pick wins over the app; an emptied cell or a word that is
 *  not in the dropdown is no pick: the app fills it again. */
export function picksOf(have: unknown[][]): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>();
  for (const [id, r] of readRows(have, DOCS.id, DOCS.firstRow).byId) {
    const wrote = text(have[r][DOCS.wrote]).split("|");
    if (wrote.length !== PICKED.length) continue; // a row the app has not filled since the dropdowns came
    const mine = PICKED.flatMap(([i, column], n) => { const now = text(have[r][i]); return now !== wrote[n] && DOCS_COLUMNS[i].choices!.includes(now) ? [[column, now]] : []; });
    if (mine.length) out.set(id, Object.fromEntries(mine));
  }
  return out;
}

const REMARK_COLUMNS = DOCS_COLUMNS.flatMap((c, i) => (c.who === "officer" && c.header.startsWith("REMARKS") ? [i] : []));
/** The dated remark for a CR or OR that has just become "only a photocopy", as the officer writes them, in the first empty box after their last remark. Said
 *  once, when APP WROTE does not say it yet: a remark the officer deletes stays deleted. Null: nothing new, or no empty box. */
function photocopyNote(have: unknown[], cells: Wanted, /** YYYY-MM-DD */ today: string): [number, string] | null {
  if (cells[DOCS.wrote] === undefined) return null;
  const said = (wrote: unknown) => { const w = text(wrote).split("|"); return (n: number) => w[n] === PHOTOCOPY; };
  const before = said(have[DOCS.wrote]), now = said(cells[DOCS.wrote]);
  const papers = PICKED.flatMap(([i, column], n) => ((column === "cr" || column === "or_receipt") && now(n) && !before(n) ? [DOCS_COLUMNS[i].header] : []));
  const at = REMARK_COLUMNS[REMARK_COLUMNS.findLastIndex((i) => text(have[i])) + 1], [y, m, d] = today.split("-");
  return papers.length && at !== undefined ? [at, `${m}/${d}/${y.slice(2)} - RECEIVED PHOTOCOPY OF ${papers.join(" & ")} ONLY; ORIGINAL TO FOLLOW`] : null;
}

// ---------------- the month tabs ----------------

/** A sale as its month tab shows it. `link`: the CAR ID, on the one row whose transfer the car follows; else blank. */
export interface MonthSale { sale: SoldRow; address: string; link: string }

/** Which sale row a purchase's PAPER STATUS follows: the SOLD one, else the newest that is not cancelled. */
export function linkedSales(sales: SoldRow[], purchases: Purchase[]): Map<SoldRow, string> {
  const plates = byPlate(purchases), best = new Map<string, SoldRow>();
  const rank = (s: SoldRow) => `${s.status === "SOLD" ? 1 : 0}|${saleOf(s).on}|${s.monthKey}|${String(s.no).padStart(6, "0")}`;
  for (const s of sales) {
    if (s.status === "CANCELLED") continue;
    const id = purchaseOf(s, plates)?.id, was = id && best.get(id);
    if (id && (!was || rank(s) > rank(was))) best.set(id, s);
  }
  return new Map([...best].map(([id, s]) => [s, id]));
}

const buyerKey = (v: unknown) => text(v).toUpperCase();

function monthCells({ sale: s, address, link }: MonthSale): Wanted {
  const out: Wanted = Array.from({ length: MONTH_COLUMNS.length });
  const money = (n: number | null): Cell => n ?? "";
  [s.no, s.marketing, s.sales, s.year, s.make, s.model, s.trans, s.plateDisplay, s.release, s.financingFirm].forEach((c, i) => { out[i] = typeof c === "string" ? text(c) : c; });
  [s.status, money(s.agreedPrice), money(s.reservation), money(s.partial), money(s.full), money(s.balance), text(s.buyer), text(s.contact), text(address)].forEach((c, i) => { out[MONTH.status + i] = c; });
  out[MONTH.link] = link;
  return out;
}

// ---------------- what to write ----------------

/** What a tab needs: the cells that differ, how many rows it must have, and the rows left alone because their id is missing or repeated. */
export interface Plan { writes: Write[]; rowsNeeded: number; added: number; skipped: number }

/** The rows on the sheet by id (the first of a repeated one), and the first free row under everything, officer cells included. */
function readRows(have: unknown[][], idCol: number, firstRow: number) {
  const byId = new Map<string, number>();
  let next = firstRow, skipped = 0;
  for (let r = firstRow; r < have.length; r++) {
    if (!(have[r] ?? []).some((c) => text(c))) continue;
    next = r + 1;
    const id = text(have[r][idCol]);
    if (!id || byId.has(id)) skipped++; else byId.set(id, r);
  }
  return { byId, next, skipped };
}
/** The cells of one row that differ, side by side ones together. Only cells with a wanted value are looked at. */
function changed(tab: string, row: number, have: unknown[], want: Wanted): Write[] {
  const out: Write[] = [];
  want.forEach((w, col) => {
    if (w === undefined || (have[col] ?? "") === w) return;
    const last = out.at(-1);
    if (last && last.col + last.values.length === col) last.values.push(w); else out.push({ tab, row, col, values: [w] });
  });
  return out;
}
const withId = (columns: Column[], id: string, idCol: number, cells: Wanted): Wanted => columns.map((_, i) => (i === idCol ? id : cells[i]));

/** `have`: the DOCS tab as read, from its first row. A row whose car left the app stays as it was. */
export function planDocs(have: unknown[][], rows: ReturnType<typeof docsRows>, names: Names, today: string, /** LINK was made again: every formula that names it is broken */ allFormulas = false): Plan {
  const { byId, next, skipped } = readRows(have, DOCS.id, DOCS.firstRow), writes: Write[] = [];
  const formula = (row: number): Write => ({ tab: "docs", row, col: DOCS.paper, values: [{ formula: paperStatus(row + 1, names) }] });
  let free = next;
  for (const { id, belongs, cells: app } of rows) {
    const row = byId.get(id), note = photocopyNote(row === undefined ? [] : have[row], app, today), cells = [...app];
    if (note) cells[note[0]] = note[1];
    if (row !== undefined) { writes.push(...changed("docs", row, have[row], withId(DOCS_COLUMNS, id, DOCS.id, cells))); if (allFormulas) writes.push(formula(row)); continue; }
    if (!belongs) continue;
    writes.push(...changed("docs", free, [], withId(DOCS_COLUMNS, id, DOCS.id, cells)), formula(free));
    free++;
  }
  return { writes, rowsNeeded: free, added: free - next, skipped };
}

/**
 * One month tab. The sold units sheet has no id per sale, so a sale is matched to its row by month, plate and buyer (the SALE KEY, written once);
 * then by the buyer the row shows now; then, when one row and one sale of the plate are left, as the same sale with its buyer's name corrected.
 * Anything else left is a new row: a wrong match would put the officer's notes on another sale. A sale that left the sold units sheet stays, REMOVED.
 */
export function planMonth(monthKey: string, have: unknown[][], sales: MonthSale[]): Plan {
  const { byId, next, skipped } = readRows(have, MONTH.id, MONTH.firstRow), writes: Write[] = [];
  if (!sales.length) return { writes, rowsNeeded: next, added: 0, skipped }; // no sale read for this month: its tab may be missing or renamed, so no row is marked REMOVED
  const rowsOf = new Map<string, string[]>(), salesOf = new Map<string, MonthSale[]>();
  for (const key of byId.keys()) { const [month, plate] = key.split("|"); if (month === monthKey && plate) rowsOf.set(plate, [...(rowsOf.get(plate) ?? []), key]); }
  for (const s of [...sales].sort((a, b) => a.sale.no - b.sale.no)) salesOf.set(s.sale.plate, [...(salesOf.get(s.sale.plate) ?? []), s]);
  const cell = (key: string, col: number) => have[byId.get(key)!][col];
  const matched = new Map<MonthSale, string>(), gone: string[] = [];
  for (const plate of new Set([...rowsOf.keys(), ...salesOf.keys()])) {
    let keys = rowsOf.get(plate) ?? [], left = salesOf.get(plate) ?? [];
    const pair = (s: MonthSale, key: string) => { matched.set(s, key); keys = keys.filter((k) => k !== key); left = left.filter((x) => x !== s); };
    const seen = new Map<string, number>();
    for (const s of [...left]) {
      const base = `${monthKey}|${plate}|${buyerKey(s.sale.buyer)}`, n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const key = n > 1 ? `${base}|${n}` : base;
      if (keys.includes(key)) pair(s, key);
    }
    const live = () => keys.filter((k) => text(cell(k, MONTH.status)) !== REMOVED); // a row already REMOVED is not a name being corrected now
    for (const s of [...left]) {
      const same = live().filter((k) => buyerKey(cell(k, MONTH.buyer)) === buyerKey(s.sale.buyer));
      if (same.length === 1 && left.filter((x) => buyerKey(x.sale.buyer) === buyerKey(s.sale.buyer)).length === 1) pair(s, same[0]);
    }
    if (left.length === 1 && live().length === 1) pair(left[0], live()[0]);
    gone.push(...keys);
  }
  const used = new Set(byId.keys());
  let free = next;
  for (const s of [...sales].sort((a, b) => a.sale.no - b.sale.no)) {
    const known = matched.get(s);
    if (known) { const row = byId.get(known)!; writes.push(...changed(monthKey, row, have[row], monthCells(s))); continue; }
    const base = `${monthKey}|${s.sale.plate}|${buyerKey(s.sale.buyer)}`;
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}|${n}`;
    used.add(key);
    writes.push(...changed(monthKey, free, [], withId(MONTH_COLUMNS, key, MONTH.id, monthCells(s))));
    free++;
  }
  for (const key of gone) {
    const want: Wanted = Array.from({ length: MONTH_COLUMNS.length });
    want[MONTH.status] = REMOVED; want[MONTH.link] = "";
    const row = byId.get(key)!;
    writes.push(...changed(monthKey, row, have[row], want));
  }
  return { writes, rowsNeeded: free, added: free - next, skipped };
}
