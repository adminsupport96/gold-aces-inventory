import "server-only";
import { after } from "next/server";
import { mobileOf } from "@/lib/buyers/model";
import { PAPER_COLUMNS } from "@/lib/docsbible/marks";
import { docsDb } from "@/lib/docsbible/review-server";
import { cells, sheetsCall } from "@/lib/google/sheets";
import { sheetStatuses } from "@/lib/pricelist/status";
import { readPriceListValues } from "@/lib/pricelist/sheet";
import { normalizePlate } from "@/lib/rules/plate";
import type { SoldRow } from "@/lib/sold/rows";
import { loadSoldRows, soldSheetOn } from "@/lib/sold/sheet";
import { allRows } from "@/lib/supabase/select-all";
import { DOCS, DOCS_COLUMNS, growRequests, headerProblem, letter, MONTH_COLUMNS, MONTH_TABS, setupRequests, TAB, TABS, upgradeRequests, writeRequest, type Names, type Request } from "./layout";
import { docsRows, linkedSales, picksOf, planDocs, planMonth, type Plan, type Purchase } from "./rows";

// The 2027 masterfile (28 Dec 2026): tabs of the clients sheet (CLIENTS_SHEET_ID, beside Buyers and Sellers, which src/lib/clients/sheet.ts writes)
// with every car's papers and every sale's transfer. The app makes its tabs and keeps
// its own columns filled; the docs officer types the others there, and the app never writes them (rows.ts has no value for them). Each run reads the
// sheet first, saves what the officer picked from the paper dropdowns on the car (savePicks), and writes only the cells that differ, in one call that goes through whole or not at all. The database is the truth for the cars, the
// sold units sheet (read only) for the sales.

const id = () => process.env.CLIENTS_SHEET_ID?.trim() || "";
export const bibleSheetOn = () => Boolean(id());

const LOCK = "bible_sheet", HOLD_MS = 120_000;
/** One run at a time across servers (table app_locks, migration 20261228000400). Null: another server is at it, or there is no lock table yet. */
async function takeLock(): Promise<{ until: number; release: () => Promise<void> } | null> {
  const now = Date.now(), until = now + HOLD_MS, mine = new Date(until).toISOString();
  const { data, error } = await docsDb().from("app_locks").update({ held_until: mine }).eq("name", LOCK).lt("held_until", new Date(now).toISOString()).select("name");
  if (error) throw new Error(`no lock, nothing written: ${error.message}`);
  if (!data?.length) return null;
  return { until, release: async () => { await docsDb().from("app_locks").update({ held_until: new Date().toISOString() }).eq("name", LOCK).eq("held_until", mine); } };
}

// ---------------- the app's data ----------------

const UNIT_COLS = ["id", "plate_no", "arrival_date", "created_at", "archived_at", "year_model", "make", "model_variant", "color", "mileage", "trans", "cs_no", "engine_no", "chassis_no", "fuel", "owner_no", "mo_file", "reg_owner_name", "co_owner_name",
  "encumbrance", "spare_key", "stock_state", "classification", "bank_source", "buying_source", "or_expiry", ...PAPER_COLUMNS].join(", ");
type Page = PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
async function read(what: string, page: (from: number, to: number) => unknown): Promise<Record<string, unknown>[]> {
  const { data, error } = await allRows(page as (from: number, to: number) => Page);
  if (error || !data) throw new Error(`could not read ${what}: ${error?.message ?? "no answer"}`);
  return data;
}

/** Every purchase, with its own papers: the car's folder for the latest, the papers kept with it for an earlier one (bought back: the folder starts empty).
 *  A record that left the app counts too, the last one of a plate that has no other. */
async function loadPurchases(): Promise<Purchase[]> {
  const db = docsDb();
  const [units, files, kept, current] = await Promise.all([
    read("the cars", (from, to) => db.from("docs_units").select(UNIT_COLS).order("id").range(from, to)),
    read("the papers", (from, to) => db.from("folder_files").select("plate_no, doc_types").is("archive", null).order("id").range(from, to)),
    read("the earlier papers", (from, to) => db.from("car_earlier_arrivals").select("unit_id, files").not("unit_id", "is", null).order("id").range(from, to)),
    read("the latest arrivals", (from, to) => db.from("docs_units_current").select("id").order("id").range(from, to)),
  ]);
  const now = new Map<string, string[]>(), before = new Map<string, string[]>(), latest = new Set(current.map((c) => String(c.id)));
  for (const f of files) now.set(String(f.plate_no), [...(now.get(String(f.plate_no)) ?? []), ...((f.doc_types as string[] | null) ?? [])]);
  for (const k of kept) before.set(String(k.unit_id), ((k.files as { doc_types?: string[] | null; archive?: unknown }[] | null) ?? []).filter((f) => !f.archive).flatMap((f) => f.doc_types ?? []));
  const live = new Set(units.filter((u) => !u.archived_at).map((u) => String(u.plate_no))), left = new Map<string, Record<string, unknown>>();
  for (const u of units) if (u.archived_at && !live.has(String(u.plate_no)) && !(String(left.get(String(u.plate_no))?.archived_at ?? "") >= String(u.archived_at))) left.set(String(u.plate_no), u);
  return units.filter((u) => !u.archived_at || left.get(String(u.plate_no)) === u).map((u) => ({
    gone: !!u.archived_at, id: String(u.id), plate: normalizePlate(String(u.plate_no)), arrived: u.arrival_date ? String(u.arrival_date).slice(0, 10) : null, createdAt: String(u.created_at ?? ""),
    values: u as Record<string, string | null>, types: (latest.has(String(u.id)) ? now.get(String(u.plate_no)) : before.get(String(u.id))) ?? [],
  }));
}

const name = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
/** The buyer's address, which the sold units sheet does not have: from the car's sale record, else the registered buyer (their mobile, or their name when only one has it). */
async function addressFinder(): Promise<(s: SoldRow) => string> {
  const db = docsDb();
  const [sales, buyers] = await Promise.all([
    read("the sale records", (from, to) => db.from("car_sales").select("plate_no, buyer, address").not("address", "is", null).order("id").range(from, to)),
    read("the buyers", (from, to) => db.from("buyers").select("full_name, mobile, address").order("id").range(from, to)),
  ]);
  const bySale = new Map(sales.map((x) => [`${x.plate_no}|${name(x.buyer)}`, String(x.address)])), byMobile = new Map(buyers.map((b) => [String(b.mobile), String(b.address)]));
  const byName = new Map<string, string>();
  for (const b of buyers) byName.set(name(b.full_name), byName.has(name(b.full_name)) ? "" : String(b.address)); // two buyers of one name: neither
  return (s) => bySale.get(`${s.plate}|${name(s.buyer)}`) || byMobile.get(mobileOf(s.contact) ?? "") || byName.get(name(s.buyer)) || "";
}

/** Saves the officer's picks on their cars and in `purchases`, so this run already follows them. Returns the cars whose pick could not be saved: their
 *  rows are left as they are, for the next run. */
async function savePicks(picks: Map<string, Record<string, string>>, purchases: Purchase[]): Promise<Set<string>> {
  const failed = new Set<string>();
  await Promise.all(purchases.map(async (p) => {
    const mine = picks.get(p.id);
    if (!mine || p.gone) return;
    const patch = Object.fromEntries(Object.entries(mine).filter(([k, v]) => p.values[k] !== v));
    if (Object.keys(patch).length) {
      const { error } = await docsDb().from("docs_units").update({ ...patch, updated_by: null, last_change_source: "bible sheet" }).eq("id", p.id);
      if (error) { failed.add(p.id); console.error(`[bible sheet] a pick was not saved: ${error.message}`); return; }
    }
    Object.assign(p.values, patch);
  }));
  return failed;
}

// ---------------- one run ----------------

export interface BibleResult { added: number; changed: number }
let running: Promise<BibleResult | null> | null = null;

/** Brings the masterfile up to date; null when it is off or another server is at it. A second call joins the running one. */
export function writeBibleSheet(): Promise<BibleResult | null> {
  if (!bibleSheetOn()) return Promise.resolve(null);
  if ([process.env.PRICELIST_SHEET_ID, process.env.SOLD_SHEET_ID].some((x) => x?.trim() === id())) return Promise.reject(new Error("CLIENTS_SHEET_ID is the price list or the sold units sheet: nothing written"));
  running ??= (async () => {
    const lock = await takeLock();
    if (!lock) return null;
    try { return await fill(lock.until); } finally { await lock.release().catch(() => undefined); }
  })().finally(() => { running = null; });
  return running;
}

async function fill(until: number): Promise<BibleResult> {
  // read again, not from the few seconds these reads are shared for: the change that started this run must be in them
  loadSoldRows.clear(); readPriceListValues.clear();
  const [purchases, sold, statuses, address] = await Promise.all([loadPurchases(), soldSheetOn() ? loadSoldRows() : null, sheetStatuses(), addressFinder()]);
  if (!purchases.some((p) => !p.gone)) throw new Error("no cars were read: nothing written");
  if (sold && !sold.length) throw new Error("no sales were read: nothing written");

  // the tabs: the missing ones are made; one the officer renamed is known by its id
  const meta = ((await sheetsCall(id(), "?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))")).sheets ?? []).map((s) => s.properties);
  const there = new Map(meta.map((p) => [p.sheetId, p])), missing = TABS.filter((t) => !there.has(t.sheetId));
  const names: Names = Object.fromEntries(TABS.map((t) => [t.key, there.get(t.sheetId)?.title ?? t.title]));
  const rowCounts = Object.fromEntries(TABS.map((t) => [t.key, there.get(t.sheetId)?.gridProperties?.rowCount ?? t.rows]));
  const requests: Request[] = setupRequests(missing, names);

  // what is on them now, formulas as their answers, dates as numbers
  const filled = [TAB.docs, ...MONTH_TABS], old = filled.filter((t) => there.has(t.sheetId)), have: Record<string, unknown[][]> = {};
  if (old.length) {
    const columns = there.get(TAB.docs.sheetId)?.gridProperties?.columnCount ?? DOCS_COLUMNS.length; // a DOCS tab from before APP WROTE has one less
    const last = (kind: string) => (kind === "docs" ? letter(Math.min(columns, DOCS_COLUMNS.length) - 1) : letter(MONTH_COLUMNS.length - 1));
    const got = await sheetsCall(id(), `/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&${old.map((t) => `ranges=${cells(names[t.key], `A1:${last(t.kind)}`)}`).join("&")}`);
    if (got.valueRanges?.length !== old.length) throw new Error("the sheet was not read whole: nothing written");
    old.forEach((t, i) => {
      have[t.key] = got.valueRanges![i].values ?? [];
      const head = t.kind === "docs" ? have.docs[1] : undefined;
      if (head?.length && !head[DOCS.wrote]) { requests.push(...upgradeRequests(TABS.filter((x) => there.has(x.sheetId)), columns)); head[DOCS.wrote] = DOCS_COLUMNS[DOCS.wrote].header; }
      const moved = headerProblem(t, have[t.key][t.kind === "docs" ? 1 : 0] ?? []);
      if (moved) throw new Error(`${moved}: nothing written`);
    });
  }

  const failed = await savePicks(picksOf(have.docs ?? []), purchases);
  const plans: [string, Plan][] = [["docs", planDocs(have.docs ?? [], docsRows(purchases, sold, statuses).filter((r) => !failed.has(r.id)), names, missing.some((t) => t.kind === "link"))]];
  if (sold) {
    const ours = sold.filter((s) => TAB[s.monthKey]?.kind === "month"), links = linkedSales(ours, purchases);
    for (const t of MONTH_TABS) plans.push([t.key, planMonth(t.key, have[t.key] ?? [], ours.filter((s) => s.monthKey === t.key).map((sale) => ({ sale, address: address(sale), link: links.get(sale) ?? "" })))]);
  }
  for (const [key, plan] of plans) requests.push(...growRequests(key, rowCounts, plan.rowsNeeded));
  const writes = plans.flatMap(([, p]) => p.writes), skipped = plans.reduce((n, [, p]) => n + p.skipped, 0);
  requests.push(...writes.map(writeRequest));
  if (skipped) console.info(`[bible sheet] ${skipped} rows left alone: no id, or an id twice`);
  if (requests.length) {
    if (Date.now() > until) throw new Error("the run took too long: nothing written");
    await sheetsCall(id(), ":batchUpdate", { method: "POST", body: JSON.stringify({ requests }) });
  }
  if (failed.size) throw new Error(`${failed.size} cars' picks were not saved: tried again next time`);
  return { added: plans.reduce((n, [, p]) => n + p.added, 0), changed: writes.length };
}

/** After the answer is sent: a car just saved, or its photos, goes on the masterfile at once. A run already going may have read the cars before it, so
 *  this one comes after. A failure, or another server at it, is made good by the next catch-up. */
export function refreshBibleSheet(): void {
  if (bibleSheetOn()) after(async () => { await running?.catch(() => undefined); await writeBibleSheet().catch((e) => console.error(`[bible sheet] ${e instanceof Error ? e.message : "unknown"}`)); });
}

const EVERY_MS = 60_000;
let done: string | null = null, triedAt = 0;
/** Asked by the open pages: the masterfile follows a change of the car data or of a sheet (`version`), at most once a minute. A failure, or a run of
 *  another server, is tried again at the next ask. */
export async function bibleSheetCatchUp(version: string | null): Promise<void> {
  if (!bibleSheetOn() || !version || version === done || Date.now() - triedAt < EVERY_MS) return;
  triedAt = Date.now();
  await writeBibleSheet().then((r) => { if (r) done = version; }, (e) => console.error(`[bible sheet] ${e instanceof Error ? e.message : "unknown"}`));
}
