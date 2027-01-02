import { beforeEach, describe, expect, it, vi } from "vitest";

// One run of the 2027 masterfile, with Google and the database standing in: what is asked, and above all when nothing is written.
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, broken: "", held: false, freed: 0, saved: [] as unknown[][], sold: [] as Row[] | Error, posts: [] as { requests: Record<string, unknown>[] }[], sheets: [] as { sheetId: number; title: string }[], values: {} as Record<string, unknown[][]>, calls: 0 }));
const later = vi.hoisted(() => ({ jobs: [] as (() => Promise<void>)[] }));
vi.mock("next/server", () => ({ after: (job: () => Promise<void>) => { later.jobs.push(job); } }));
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => ({ from: (table: string) => {
  let update = false, release = false, patch: Row | null = null;
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => {
    if (patch && h.broken === "saving" && table === "docs_units") return ok({ data: null, error: { message: "refused" } });
    if (table === "app_locks") { if (release) h.freed++; return ok(h.broken === table ? { data: null, error: { message: "no such table" } } : { data: update && !release && h.held ? [] : [{ name: "bible_sheet" }], error: null }); }
    return ok(h.broken === table ? { data: null, error: { message: "down" } } : { data: h.tables[table] ?? [], error: null });
  } };
  for (const k of ["select", "is", "not", "order", "range"]) q[k] = () => q;
  q.update = (v: Row) => { update = true; release = true; patch = v; return q; };
  q.eq = (_k: string, v: unknown) => { if (patch && table === "docs_units") h.saved.push([v, patch]); return q; }; q.lt = () => { release = false; return q; };
  return q;
} }) }));
vi.mock("@/lib/buyers/server", () => ({ listBuyers: async () => [] }));
vi.mock("@/lib/docs/sellers", () => ({ listSellers: async () => ["ABC1234", "OLD1111"].map((plate) => ({ plate, car: "", year: "", model: "", name: `SELLER OF ${plate}`, owner: "", arrived: "2026-12-20" })) }));
const told = vi.hoisted(() => ({ made: [] as unknown[][] }));
vi.mock("@/lib/pricelist/mirror", () => ({ makeCar: async (...a: unknown[]) => { told.made.push(a); return { error: null }; } }));
vi.mock("@/lib/pricelist/status", () => ({ sheetStatuses: async () => null }));
vi.mock("@/lib/pricelist/sheet", () => ({ readPriceListValues: { clear: () => undefined } }));
vi.mock("@/lib/sold/sheet", () => ({ soldSheetOn: () => true, loadSoldRows: Object.assign(async () => { if (h.sold instanceof Error) throw h.sold; return h.sold; }, { clear: () => undefined }) }));
vi.mock("@/lib/google/sheets", () => ({ sharedFor: (_ms: number, load: () => unknown) => Object.assign(load, { clear: () => {} }), cells: (t: string, r: string) => `${t}!${r}`, sheetsCall: async (_id: string, path: string, init?: RequestInit) => {
  h.calls++;
  if (path === ":batchUpdate") { h.posts.push(JSON.parse(String(init!.body))); return {}; }
  const list = /^\/values\/(Buyers|Sellers)!/.exec(path)?.[1]; if (list) return { values: h.values[list] };
  if (path.startsWith("/values/DOCS 2027!")) return { values: h.values["DOCS 2027"] };
  if (path.startsWith("/values:batchGet")) return { valueRanges: [...path.matchAll(/ranges=([^&]+)!/g)].map((m) => ({ range: m[1], values: h.values[m[1]] ?? [] })) };
  return { sheets: h.sheets.map((p) => ({ properties: { ...p, gridProperties: { rowCount: 400, columnCount: 42 } } })) };
} }));
import { DOCS_COLUMNS, MONTH_COLUMNS, TABS } from "@/lib/bible/layout";

const sale = (more: Row) => ({ monthKey: "2027-01", no: 1, plate: "ABC1234", plateDisplay: "ABC 1234", year: "21", make: "TOYOTA", model: "VIOS", trans: "AT", marketing: "", sales: "", status: "SOLD", agreedPrice: 1, balance: null, reservation: null, partial: null, full: null, financingFirm: "", reservedOn: "2027-01-04", fullPaidOn: null, release: "", buyer: "JUAN CRUZ", contact: "0917 000 0001", ...more });
/** The DOCS tab with these rows, each by its headings. */
const docsTab = (...rows: Row[]) => [[], DOCS_COLUMNS.map((c) => c.header), ...rows.map((v) => DOCS_COLUMNS.map((c) => v[c.header] ?? ""))];
const onDocs = (...rows: Row[]) => { h.sheets = [{ sheetId: TABS[0].sheetId, title: "DOCS 2027" }]; h.values["DOCS 2027"] = docsTab(...rows); };
const fresh = async () => { vi.resetModules(); return import("@/lib/bible/sheet"); };
const written = () => h.posts.flatMap((p) => p.requests).filter((r) => r.updateCells);
beforeEach(() => {
  process.env.CLIENTS_SHEET_ID = "clients"; process.env.SOLD_SHEET_ID = "sold"; process.env.PRICELIST_SHEET_ID = "prices";
  Object.assign(h, { broken: "", held: false, freed: 0, saved: [], posts: [], sheets: [], values: {}, calls: 0, sold: [sale({}), sale({ monthKey: "2026-12", plate: "OLD1111" })],
    tables: { docs_units: [{ id: "u1", plate_no: "ABC1234", arrival_date: "2026-12-20", created_at: "2026-12-20", stock_state: "Reserved" }], docs_units_current: [{ id: "u1" }], folder_files: [], car_earlier_arrivals: [], car_sales: [], buyers: [{ full_name: "JUAN CRUZ", mobile: "09170000001", address: "MANDAUE CITY" }] } });
  told.made = [];
  vi.spyOn(console, "error").mockImplementation(() => undefined); vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("one run", () => {
  it("makes every tab and the sale in one call, but adds no car to DOCS, with the registered buyer's address, and lets go of the lock", async () => {
    const { writeBibleSheet } = await fresh();
    expect(await writeBibleSheet()).toMatchObject({ added: 1 });
    expect(h.posts).toHaveLength(1); expect(h.freed).toBe(1);
    expect(h.posts[0].requests.filter((r) => r.addSheet)).toHaveLength(TABS.length);
    const text = JSON.stringify(h.posts[0]);
    expect((written() as { updateCells: { range: { sheetId: number; startRowIndex: number } } }[]).some((r) => r.updateCells.range.sheetId === TABS[0].sheetId && r.updateCells.range.startRowIndex > 1)).toBe(false);
    expect(text).toContain('"stringValue":"MANDAUE CITY"'); expect(text).toContain('"stringValue":"2027-01|ABC1234|JUAN CRUZ"');
  });
  it("writes nothing when nothing changed, and follows a tab the officer renamed", async () => {
    let { writeBibleSheet } = await fresh();
    await writeBibleSheet();
    h.sheets = TABS.map((t) => ({ sheetId: t.sheetId, title: t.key === "docs" ? "MY DOCS" : t.title }));
    const title = new Map(h.sheets.map((s) => [s.sheetId, s.title]));
    for (const r of written() as { updateCells: { range: { sheetId: number; startRowIndex: number; startColumnIndex: number }; rows: { values: { userEnteredValue?: Row }[] }[] } }[]) {
      const { range, rows } = r.updateCells, sheet = (h.values[title.get(range.sheetId)!] ??= []);
      while (sheet.length <= range.startRowIndex) sheet.push([]);
      rows[0].values.forEach((v, i) => { sheet[range.startRowIndex][range.startColumnIndex + i] = Object.values(v.userEnteredValue ?? {})[0] ?? ""; });
    }
    h.posts = []; ({ writeBibleSheet } = await fresh());
    expect(await writeBibleSheet()).toEqual({ added: 0, changed: 0 }); expect(h.posts).toEqual([]);
  });
  it("follows a 2026 month tab only while it is on the sheet, and never makes one", async () => {
    const dec = { sheetId: 2026012, title: "DEC 2026" }, on = () => (written() as { updateCells: { range: { sheetId: number } } }[]).some((r) => r.updateCells.range.sheetId === dec.sheetId);
    await (await fresh()).writeBibleSheet(); expect(on()).toBe(false); expect(JSON.stringify(h.posts)).not.toContain("DEC 2026");
    h.posts = []; h.sheets = [dec]; h.values = { "DEC 2026": [MONTH_COLUMNS.map((c) => c.header)] };
    await (await fresh()).writeBibleSheet(); expect(on()).toBe(true); expect(JSON.stringify(h.posts)).toContain("'DEC 2026'!$AJ2:$AJ".replaceAll("$", ""));
  });
  it("adds a sold buyer typed on a month tab to Buyers, and a broken Buyers tab never stops the masterfile", async () => {
    const row = MONTH_COLUMNS.map((c) => ({ STATUS: "SOLD", "PLATE NUMBER": "OLD1111", "SOLD TO": "ANA CRUZ", "SALE KEY": "2026-12|OLD1111|", "LINK ID": "u1" })[c.header] ?? "");
    h.sheets = [{ sheetId: 0, title: "Buyers" }, { sheetId: 2026012, title: "DEC 2026" }]; h.values = { Buyers: [["PLATE", "FULL NAME"], ["XYZ1234", "TYPED BY HAND"]], "DEC 2026": [MONTH_COLUMNS.map((c) => c.header), row] };
    const buyers = () => h.posts.flatMap((p) => p.requests).filter((r) => (r.insertDimension as { range: Row } | undefined)?.range.sheetId === 0 || (r.updateCells as { range: Row } | undefined)?.range.sheetId === 0);
    await (await fresh()).writeBibleSheet(); expect(buyers()).toHaveLength(2); expect(JSON.stringify(buyers())).toContain("ANA CRUZ"); expect(JSON.stringify(h.posts)).not.toContain("TYPED BY HAND");
    h.posts = []; h.values.Buyers = [["#REF!"]];
    expect(await (await fresh()).writeBibleSheet()).not.toBeNull(); expect(buyers()).toEqual([]); expect(h.posts).toHaveLength(1);
  });
  it("puts on Buyers and Sellers the cars on DOCS and the sales of this year on, not the 2026 sales of cars that are not there", async () => {
    const row = (plate: string, buyer: string, link = "") => MONTH_COLUMNS.map((c) => ({ STATUS: "SOLD", "PLATE NUMBER": plate, "SOLD TO": buyer, "SALE KEY": `k|${plate}|`, "LINK ID": link })[c.header] ?? ""), head = MONTH_COLUMNS.map((c) => c.header);
    h.sheets = [{ sheetId: 0, title: "Buyers" }, { sheetId: 5, title: "Sellers" }, { sheetId: 2026012, title: "DEC 2026" }, { sheetId: 2027002, title: "JAN 2027" }];
    h.values = { Buyers: [["PLATE", "FULL NAME"]], Sellers: [["PLATE", "SELLER"], ["GON9999", "TYPED SELLER"]], "DEC 2026": [head, row("OLD1111", "OLD BUYER"), row("ABC1234", "STOCK BUYER", "u1")], "JAN 2027": [head, row("NEW2222", "NEW BUYER")] };
    await (await fresh()).writeBibleSheet();
    const on = (sheetId: number) => JSON.stringify(h.posts.flatMap((p) => p.requests).filter((r) => (r.updateCells as { range: Row } | undefined)?.range.sheetId === sheetId));
    expect(on(0)).toContain("STOCK BUYER"); expect(on(0)).toContain("NEW BUYER"); expect(on(0)).not.toContain("OLD BUYER");
    expect(on(5)).toContain("SELLER OF ABC1234"); expect(on(5)).not.toContain("SELLER OF OLD1111"); expect(on(5)).not.toContain("TYPED SELLER");
  });
  it("fills the row the other app made and leaves its CAR ID, which the sale's month row then carries; takes in a car only that app has", async () => {
    const day = (iso: string) => Date.parse(iso) / 86_400_000 + 25_569;
    onDocs({ "CAR ID": "x9", "Date Arrived": day("2026-12-20"), "PLATE #": "ABC1234", "MAKE & MODEL": "TOYOTA VIOS" }, { "CAR ID": "x8", "Date Arrived": day("2026-12-29"), "PLATE #": "NEW2222", YM: 23, "MAKE & MODEL": "KIA RIO", "VEHICLE STATUS": "AVAILABLE" });
    await (await fresh()).writeBibleSheet();
    const text = JSON.stringify(written()); expect(text).toContain('"stringValue":"x9"'); expect(text).not.toContain('"stringValue":"u1"');
    expect(told.made).toEqual([["NEW2222", expect.objectContaining({ arrival_date: "2026-12-29", year_model: "23", make: "KIA" }), "docs sheet", {}]]);
  });
  it("keeps the classification typed in the other app on the car while this one has none; one a person chose here stays", async () => {
    const day = 46_376, run = async (classification: string) => { h.saved = []; h.posts = []; h.tables.docs_units[0].classification = classification; onDocs({ "CAR ID": "x9", "Date Arrived": day, "PLATE #": "ABC1234", CLASSIFICATION: "Repo (bank)" }); await (await fresh()).writeBibleSheet(); };
    await run("Not classified (legacy)");
    expect(h.saved).toEqual([["u1", expect.objectContaining({ classification: "Repo (bank)" })]]); expect(JSON.stringify(h.posts)).toContain("Repo (bank)|");
    await run("Clean");
    expect(h.saved).toEqual([]); expect(JSON.stringify(h.posts)).toContain("Clean|");
  });
  it("shows a car on DOCS twice, and one not on it a day after it came in; writes nothing", async () => {
    const row = { "Date Arrived": 46_376, "PLATE #": "ABC1234" }, look = async () => (await fresh()).docsProblems();
    onDocs({ "CAR ID": "u1", ...row }, { "CAR ID": "x9", ...row });
    expect(await look()).toEqual({ tab: "DOCS 2027", repeated: [{ plate: "ABC1234", rows: [3, 4] }], missing: [] });
    onDocs(); h.tables.docs_units.push({ id: "u2", plate_no: "NOW3333", arrival_date: "2026-12-30", created_at: new Date().toISOString(), stock_state: "Onhand" });
    expect(await look()).toMatchObject({ repeated: [], missing: ["ABC1234"] });
    h.sheets = []; expect(await look()).toBeNull(); expect(h.posts).toEqual([]);
  });
  it("saves a picked paper on the car and keeps it; a pick that cannot be saved stays on the sheet for the next run", async () => {
    const col = (x: string) => DOCS_COLUMNS.findIndex((c) => c.header === x), wrote = col("APP WROTE");
    const tab = (cr: string) => { const r: unknown[] = DOCS_COLUMNS.map(() => ""); r[0] = "u1"; r[col("CR")] = cr; r[wrote] = "|No|No|N/A|No|N/A|N/A|N/A|N/A|N/A|N/A|N/A"; return [[], DOCS_COLUMNS.map((c) => c.header), r]; };
    const run = async (values: unknown[][]) => { h.posts = []; h.saved = []; h.sheets = TABS.map((t) => ({ sheetId: t.sheetId, title: t.title })); h.values = Object.fromEntries(TABS.map((t) => [t.title, t.key === "docs" ? values : [MONTH_COLUMNS.map((c) => c.header)]])); return (await fresh()).writeBibleSheet(); };
    const crWritten = () => (written() as { updateCells: { range: { sheetId: number; startRowIndex: number; startColumnIndex: number; endColumnIndex: number } } }[]).some(({ updateCells: { range: g } }) => g.sheetId === TABS[0].sheetId && g.startRowIndex === 2 && g.startColumnIndex <= col("CR") && g.endColumnIndex > col("CR"));
    await run(tab("Yes"));
    expect(h.saved).toEqual([["u1", { cr: "Yes", updated_by: null, last_change_source: "bible sheet" }]]); expect(crWritten()).toBe(false);
    expect(JSON.stringify(h.posts)).toContain("|Yes|No|N/A|No|"); // remembered
    h.tables.docs_units[0].cr = undefined; h.broken = "saving";
    await expect(run(tab("Yes"))).rejects.toThrow("not saved"); expect(crWritten()).toBe(false);
  });
  it.each([
    ["the lock is held by another server", () => { h.held = true; }],
    ["there is no lock table yet", () => { h.broken = "app_locks"; }],
    ["the cars cannot be read", () => { h.broken = "docs_units"; }],
    ["the papers cannot be read", () => { h.broken = "folder_files"; }],
    ["no car was read", () => { h.tables.docs_units = []; }],
    ["the sold units sheet failed", () => { h.sold = new Error("quota"); }],
    ["the sold units sheet came back empty", () => { h.sold = []; }],
    ["no sheet is set", () => { process.env.CLIENTS_SHEET_ID = ""; }],
    ["it is the price list", () => { process.env.CLIENTS_SHEET_ID = "prices"; }],
    ["a column was moved", () => { h.sheets = TABS.map((t) => ({ sheetId: t.sheetId, title: t.title })); h.values = { "DOCS 2027": [[], DOCS_COLUMNS.map((c) => c.header)], "JAN 2027": [["", ...MONTH_COLUMNS.map((c) => c.header)]] }; }],
  ])("writes nothing when %s", async (_what, set) => {
    set();
    const { writeBibleSheet } = await fresh();
    await writeBibleSheet().catch(() => undefined);
    expect(h.posts).toEqual([]);
  });
});

it("a car saved while a run is going is written right after it, not left for later", async () => {
  const { refreshBibleSheet, writeBibleSheet } = await fresh();
  const first = writeBibleSheet(); // reads the cars as they are now
  await Promise.resolve(); refreshBibleSheet();
  const job = later.jobs.pop()!();
  await first; (h.sold as Row[]).push(sale({ no: 2, plate: "NEW2222", buyer: "ANA CRUZ", reservedOn: "2027-01-06" })); h.tables.docs_units.push({ id: "u2", plate_no: "NEW2222", arrival_date: "2027-01-05", created_at: "2027-01-05", stock_state: "Onhand" });
  await job;
  expect(h.posts).toHaveLength(2); expect(JSON.stringify(h.posts[1])).toContain('"stringValue":"u2"'); // its sale's row names the new car
  process.env.CLIENTS_SHEET_ID = ""; refreshBibleSheet(); expect(later.jobs).toEqual([]);
});

it("follows a change at most once a minute, and tries a failure again", async () => {
  const { bibleSheetCatchUp } = await fresh();
  vi.useFakeTimers(); vi.setSystemTime(new Date("2027-01-05T00:00:00Z"));
  h.broken = "docs_units"; await bibleSheetCatchUp("v1"); expect(h.posts).toHaveLength(0);
  h.broken = ""; await bibleSheetCatchUp("v1"); expect(h.posts).toHaveLength(0); // within the minute
  vi.advanceTimersByTime(61_000); await bibleSheetCatchUp("v1"); expect(h.posts).toHaveLength(1);
  vi.advanceTimersByTime(61_000); const calls = h.calls; await bibleSheetCatchUp("v1"); await bibleSheetCatchUp(null); expect(h.calls).toBe(calls);
  vi.useRealTimers();
});
