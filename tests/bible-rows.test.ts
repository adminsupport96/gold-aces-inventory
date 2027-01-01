import { describe, expect, it } from "vitest";
import { bodyRequests, DOCS, DOCS_COLUMNS, followDocs, headerProblem, letter, MONTH, MONTH_COLUMNS, setupRequests, TAB, TABS, writeRequest, type Cell, type Column, type Names, type Write } from "@/lib/bible/layout";
import { adoptRows, deedCarOf, docsRows, linkedSales, picksOf, planDocs, planMonth, serial, type MonthSale, type Purchase } from "@/lib/bible/rows";
import { deedCarLines } from "@/lib/deed/layout";
import type { SoldRow } from "@/lib/sold/rows";

const names: Names = Object.fromEntries(TABS.map((t) => [t.key, t.title]));
const car = (id: string, plate: string, arrived: string | null, values: Record<string, string | null> = {}, types: string[] = []): Purchase => ({ id, plate, arrived, createdAt: `${arrived ?? "2020-01-01"}T00:00:00Z`, types, values: { arrival_date: arrived, make: "TOYOTA", model_variant: "VIOS", year_model: "2021", color: "RED", stock_state: "Onhand", classification: "Clean", ...values } });
const sale = (plate: string, monthKey: string, buyer: string, more: Partial<SoldRow> = {}): SoldRow => ({ month: "", monthKey, no: 1, plate, plateDisplay: plate, year: "21", make: "TOYOTA", model: "VIOS", trans: "AT", marketing: "ANA", sales: "BEN", source: "", status: "SOLD", sellingPrice: null, agreedPrice: 500000, balance: 0, reservation: null, partial: null, full: 500000, financingFirm: "", financing: null, tradeIn: "", tradeInAmount: null, reservedOn: `${monthKey}-10`, fullPaidOn: null, release: "", transfer: "", buyer, contact: "09170000001", ...more });
const TODAY = "2026-12-29";
const OLD = sale("OLD0001", "2026-11", "SOMEONE"); // the sold units sheet still shows 2026
const month = (s: SoldRow, link = ""): MonthSale => ({ sale: s, address: "CEBU", link });

/** The sheet as it stands after the writes: a formula shows as its text. */
function put(have: unknown[][], writes: Write[]): unknown[][] {
  const out = have.map((r) => [...r]);
  for (const w of writes) { while (out.length <= w.row) out.push([]); w.values.forEach((v, i) => { const r = out[w.row]; while (r.length <= w.col + i) r.push(""); r[w.col + i] = typeof v === "object" ? v.formula : v; }); }
  return out;
}
const DOCS_HEAD = [[], DOCS_COLUMNS.map((c) => c.header)], MONTH_HEAD = [MONTH_COLUMNS.map((c) => c.header)];
const at = (cols: Column[], h: string) => cols.findIndex((c) => c.header === h);
const d = (h: string) => at(DOCS_COLUMNS, h), m = (h: string) => at(MONTH_COLUMNS, h);
const row = (sheet: unknown[][], id: string, col: number) => sheet.find((r) => r[col] === id)!;
const officerCols = (cols: Column[]) => cols.flatMap((c, i) => (c.who === "officer" || c.who === "gap" ? [i] : []));
const touchesOfficer = (writes: Write[]) => writes.some((w) => { const no = officerCols(w.tab === "docs" ? DOCS_COLUMNS : MONTH_COLUMNS); return w.values.some((_, i) => no.includes(w.col + i)); });

/** The tab with these cars on it, as this app fills it (it adds none itself). */
const seed = (rows: ReturnType<typeof docsRows>) => { const have = [...DOCS_HEAD, ...rows.filter((r) => r.belongs).map((r) => [r.id])]; return put(have, planDocs(have, rows, names, TODAY).writes); };

describe("the columns stand where the plan puts them", () => {
  it("DOCS A to AO, the hidden AP and BODY TYPE, a month A to AJ", () => {
    expect([d("CAR ID"), d("PLATE #"), d("COMPLETE DOCS?"), d("CR"), d("STENCIL"), d("OTHER DOCS ATTACHED"), DOCS.paper, DOCS.wrote - 1, DOCS.wrote, d("BODY TYPE"), DOCS_COLUMNS.length - 1].map(letter)).toEqual(["A", "J", "V", "W", "AG", "AH", "AI", "AO", "AP", "AQ", "AQ"]);
    expect([m("PLATE NUMBER"), MONTH.status, m("ADDRESS"), m("DOCS DATE SUBMITTED"), MONTH.transfer, MONTH.batch, MONTH.id, MONTH.link].map(letter)).toEqual(["H", "L", "T", "U", "W", "X", "AI", "AJ"]);
    expect(MONTH_COLUMNS).toHaveLength(36);
  });
  it("sees a column that moved, was taken out or stands in a hidden one's place; any other heading may be renamed", () => {
    const heads = DOCS_COLUMNS.map((c) => c.header), swap = (h: string, to: string) => heads.map((x) => (x === h ? to : x));
    expect(headerProblem(TAB.docs, swap("MAKE & MODEL", "CAR"))).toBeNull();
    expect(headerProblem(TAB.docs, heads.filter((h) => h !== "COLOR"))).toContain("moved"); expect(headerProblem(TAB.docs, [])).toContain("CAR ID");
    expect(headerProblem(TAB.docs, swap("APP WROTE", "MY NOTES"))).toContain("AP"); expect(headerProblem(TAB.docs, swap("CAR ID", ""))).toContain("column A");
    expect(headerProblem(TAB.docs, DOCS_COLUMNS.map((c) => (c.who === "officer" ? "my notes" : c.header)))).toBeNull();
    expect(headerProblem(TAB["2027-01"], ["", ...MONTH_COLUMNS.map((c) => c.header)])).toContain("column A");
  });
});

describe("DOCS 2027", () => {
  it("a car bought twice is two rows; the first one keeps its owner, date, SOLD and its papers", () => {
    const cars = [car("a", "ABC1234", "2027-01-05", { reg_owner_name: "PEDRO REYES" }, ["official_receipt", "certificate_of_registration", "owner_id"]), car("b", "ABC1234", "2027-06-01", { reg_owner_name: "ANA CRUZ" })];
    const sheet = seed(docsRows(cars, [OLD, sale("ABC1234", "2027-03", "JUAN")], new Map([["ABC1234", { state: "Onhand" }]])));
    expect(sheet).toHaveLength(4);
    const [a, b] = [row(sheet, "a", 0), row(sheet, "b", 0)];
    expect([a[d("OWNER")], a[d("Date Arrived")], a[d("VEHICLE STATUS")], a[d("CR")], a[d("COMPLETE DOCS?")]]).toEqual(["PEDRO REYES", serial("2027-01-05"), "SOLD", "Yes", "COMPLETE"]);
    expect([b[d("OWNER")], b[d("VEHICLE STATUS")], b[d("CR")], b[d("COMPLETE DOCS?")]]).toEqual(["ANA CRUZ", "AVAILABLE", "No", "NOT YET"]);
  });
  it("takes a car of before still unsold, not one sold in 2026, nor one the app says is sold", () => {
    const rows = docsRows([car("in", "INN1111", "2026-05-01"), car("none", "NOD1111", null), car("out", "OUT1111", "2026-05-01"), car("app", "APP1111", "2026-05-01", { stock_state: "Sold" }), car("late", "LAT1111", "2026-05-01", { stock_state: "Sold" })],
      [sale("OUT1111", "2026-12", "X"), sale("LAT1111", "2027-01", "Y")], null);
    expect(rows.filter((r) => r.belongs).map((r) => r.id).sort()).toEqual(["in", "late", "none"]);
  });
  it("adds no car of before when the sold units sheet does not show 2026: it could be sold", () => {
    const cars = [car("old", "INN1111", "2026-05-01"), car("new", "NEW1111", "2027-01-02")];
    for (const sales of [null, [sale("X", "2027-01", "Y")]]) expect(docsRows(cars, sales, null).filter((r) => r.belongs).map((r) => r.id)).toEqual(["new"]);
  });
  it("a car that sold and left the app turns SOLD on its row, one that left with no sale REMOVED; neither is added", () => {
    const cars = [car("a", "AAA1111", "2026-12-01"), car("b", "BBB1111", "2026-12-02")], sheet = seed(docsRows(cars, [OLD], null));
    const left = cars.map((c) => ({ ...c, gone: true, values: {} })), sales = [OLD, sale("AAA1111", "2027-01", "JUAN")];
    expect(planDocs(sheet, docsRows(left, sales, null), names, TODAY).writes).toEqual([{ tab: "docs", row: 2, col: DOCS.status, values: ["SOLD"] }, { tab: "docs", row: 3, col: DOCS.status, values: ["REMOVED"] }]);
    expect([...linkedSales(sales.slice(1), left).values()]).toEqual(["a"]); // PAPER STATUS still follows its transfer
    expect(planDocs(DOCS_HEAD, docsRows(left, sales, null), names, TODAY).added).toBe(0);
    expect(planDocs(sheet, docsRows(left, null, null), names, TODAY).writes).toEqual([]);
  });
  it("names both owners, and only the company of a company's car; text stays text", () => {
    const [two, firm] = docsRows([car("a", "AAA1111", "2027-01-01", { reg_owner_name: "=JUAN CRUZ", co_owner_name: "MARIA SANTOS", engine_no: "1E5", mileage: "62,000", or_expiry: "2027-08-01" }), car("b", "BBB1111", "2027-01-02", { reg_owner_name: "ABC TRADING CORP.", company_rep_name: "BEN" })], [OLD], null).map((r) => r.cells);
    expect(two[d("OWNER")]).toBe("=JUAN CRUZ / MARIA SANTOS"); expect(firm[d("OWNER")]).toBe("ABC TRADING CORP.");
    expect([two[d("ENGINE#")], two[d("ODO")], two[d("RENEWAL")]]).toEqual(["1E5", 62, serial("2027-08-01")]);
    expect(writeRequest({ tab: "docs", row: 2, col: 14, values: [two[14] as Cell] })).toMatchObject({ updateCells: { fields: "userEnteredValue", rows: [{ values: [{ userEnteredValue: { stringValue: "=JUAN CRUZ / MARIA SANTOS" } }] }] } });
  });
  it("finds a car by its id after the officer sorted, writes only what changed, never an officer's cell", () => {
    const cars = [car("a", "AAA1111", "2027-01-01"), car("b", "BBB1111", "2027-01-02")];
    let sheet = seed(docsRows(cars, [OLD], null));
    row(sheet, "a", 0)[d("REMARKS I")] = "note of A";
    sheet = [...sheet.slice(0, 2), sheet[3], sheet[2]]; // sorted the other way
    expect(planDocs(sheet, docsRows(cars, [OLD], null), names, TODAY).writes).toEqual([]);
    cars[0].values.bank_source = "TAA"; cars[0].values.color = "BLUE"; cars[0].values.engine_no = "E1";
    row(sheet, "a", 0)[d("COLOR")] = "RED II"; // corrected on the sheet: it stays; the blank engine number is filled
    const { writes } = planDocs(sheet, docsRows(cars, [OLD], null), names, TODAY);
    expect(writes).toEqual([{ tab: "docs", row: 3, col: d("ENGINE#"), values: ["E1"] }, { tab: "docs", row: 3, col: d("BANK/ SOURCE"), values: ["TAA"] }]);
    expect(row(put(sheet, writes), "a", 0)[d("REMARKS I")]).toBe("note of A");
  });
  it("never adds a car, and leaves a typed row and a repeated id alone", () => {
    const cars = [car("a", "AAA1111", "2027-01-01")], first = seed(docsRows(cars, [OLD], null));
    const typed: unknown[] = []; typed[d("REMARKS II")] = "typed by hand";
    const plan = planDocs([...first, first[2].map((c, i) => (i === d("COLOR") ? "PINK" : c)), typed], docsRows([...cars, car("b", "BBB1111", "2027-01-02")], [OLD], null), names, TODAY);
    expect([plan.writes, plan.added, plan.skipped]).toEqual([[], 0, 2]);
  });
});

describe("a row the owner's other app made", () => {
  /** Its row: its own CAR ID, no APP WROTE, the year as a number. */
  const theirs = (id: string, plate: string, arrived: string, more: Record<string, unknown> = {}) => { const v: Record<string, unknown> = { "CAR ID": id, "Date Arrived": serial(arrived), YM: 14, "MAKE & MODEL": "TOYOTA HIACE GL", TRANS: "AT", "PLATE #": plate, FUEL: "DIESEL", ORIGIN: "1ST/CEBU", OWNER: "ANA CRUZ", "VEHICLE STATUS": "AVAILABLE", ...more }; return DOCS_COLUMNS.map((c) => v[c.header] ?? ""); };
  it("is found by plate and arrival date: its details stay, blanks and the status are filled, and it is not added again", () => {
    const cars = [car("a", "AAA1111", "2026-12-29", { stock_state: "Reserved", engine_no: "E1" })], have = [...DOCS_HEAD, theirs("x9", "AAA 1111", "2026-12-29", { CR: "To follow" })];
    const own = adoptRows(have, cars);
    expect([[...own.sheetId], [...own.theirs], own.repeated, own.unknown]).toEqual([[["a", "x9"]], ["a"], [], []]);
    expect([...picksOf(own.rows, own.theirs)]).toEqual([["a", { cr: "To follow" }]]); // kept on the car
    cars[0].values.cr = "To follow";
    const { writes } = planDocs(own.rows, docsRows(cars, [OLD], null), names, TODAY, false, own.theirs), after = put(have, writes)[2];
    expect([after[0], after[d("YM")], after[d("MAKE & MODEL")], after[d("OWNER")], after[d("ENGINE#")], after[d("VEHICLE STATUS")], after[d("CR")]]).toEqual(["x9", 14, "TOYOTA HIACE GL", "ANA CRUZ", "E1", "RESERVED", "To follow"]);
    const again = adoptRows(put(have, writes), cars);
    expect(planDocs(again.rows, docsRows(cars, [OLD], null), names, TODAY, false, again.theirs).writes).toEqual([]);
    expect(picksOf(again.rows, again.theirs).size).toBe(0);
  });
  it("a car on the tab twice is told, each buy of a car bought back is its own row", () => {
    const cars = [car("a", "AAA1111", "2026-12-29"), car("b", "BBB1111", "2026-05-01"), car("c", "BBB1111", "2026-12-20")], first = seed(docsRows(cars, [OLD], null));
    const own = adoptRows([...first, theirs("x9", "AAA1111", "2026-12-29", { "VEHICLE STATUS": "SOLD" }), theirs("x9", "AAA1111", "2026-12-29")], cars);
    expect(own.repeated).toEqual([{ plate: "AAA1111", rows: [3 + first.slice(2).findIndex((r) => r[0] === "a"), first.length + 1, first.length + 2] }]);
    expect([own.sheetId.get("a"), own.theirs.size, own.unknown]).toEqual(["a", 0, []]);
    expect(planDocs(own.rows, docsRows(cars, [OLD], null), names, TODAY, false, own.theirs).writes).toEqual([]);
  });
  it("an unsold car this app does not have is taken in, once; not a sold one, one without a date, or a known plate that came again", () => {
    const own = adoptRows([...DOCS_HEAD, theirs("x1", "NEW1111", "2026-12-29", { "ENGINE#": "E9", RENEWAL: serial("2027-08-01"), REMARKS: "BDO" }), theirs("x1", "NEW1111", "2026-12-29"), theirs("x2", "SLD1111", "2026-12-29", { "VEHICLE STATUS": "SOLD" }), theirs("x3", "NOD1111", "2026-12-29", { "Date Arrived": "" }), theirs("x4", "AAA1111", "2026-12-30")], [car("a", "AAA1111", "2026-05-01")]);
    expect(own.unknown).toHaveLength(1);
    expect(own.unknown[0]).toMatchObject({ unit: { plate: "NEW1111", details: { arrival_date: "2026-12-29", year_model: "14", make: "TOYOTA", model_variant: "HIACE GL", owner_no: "1", mo_file: "CEBU", reg_owner_name: "ANA CRUZ" } }, extra: { engine_no: "E9", encumbrance: "BDO", or_expiry: "2027-08-01" } });
  });
});

describe("a paper picked from its dropdown", () => {
  const cars = () => [car("a", "AAA1111", "2027-01-01"), car("b", "BBB1111", "2027-01-02")];
  const filled = () => seed(docsRows(cars(), [OLD], null));
  it("is known by its car, also after a sort; nothing picked, nothing found", () => {
    const sheet = filled();
    expect(picksOf(sheet).size).toBe(0);
    row(sheet, "a", 0)[d("CR")] = "Yes"; row(sheet, "a", 0)[d("CLASSIFICATION")] = "Repo (bank)"; row(sheet, "b", 0)[d("OR")] = "FOR RENEWAL";
    expect([...picksOf([...sheet.slice(0, 2), sheet[3], sheet[2]])]).toEqual([["b", { or_receipt: "FOR RENEWAL" }], ["a", { classification: "Repo (bank)", cr: "Yes" }]]);
  });
  it("is not a change made in the app, an emptied cell, another word, or a row from before the dropdowns", () => {
    const sheet = filled(), changed = cars(); changed[0].values.cr = "Yes";
    expect(picksOf(sheet).size).toBe(0);
    expect(row(put(sheet, planDocs(sheet, docsRows(changed, [OLD], null), names, TODAY).writes), "a", 0)[d("CR")]).toBe("Yes"); // the app's change goes on the sheet
    row(sheet, "a", 0)[d("CR")] = ""; row(sheet, "b", 0)[d("DEED OF SALE")] = "FOR RENEWAL"; row(sheet, "b", 0)[d("VEHICLE STATUS")] = "SOLD";
    expect(picksOf(sheet).size).toBe(0);
    const old = filled(); row(old, "a", 0)[d("CR")] = "Yes"; row(old, "a", 0)[DOCS.wrote] = "";
    expect(picksOf(old).size).toBe(0);
  });
});

describe("the remark that a CR or OR is only a photocopy", () => {
  const P = "No - Photocopy Only", c = (v: Record<string, string> = {}) => [car("a", "AAA1111", "2027-01-01", v)];
  const run = (sheet: unknown[][], v: Record<string, string>) => sheet === DOCS_HEAD ? seed(docsRows(c(v), [OLD], null)) : put(sheet, planDocs(sheet, docsRows(c(v), [OLD], null), names, TODAY).writes);
  const both = "12/29/26 - RECEIVED PHOTOCOPY OF CR & OR ONLY; ORIGINAL TO FOLLOW";
  it("is written with the car, in REMARKS I, as the officer writes them", () => {
    const sheet = run(DOCS_HEAD, { cr: P, or_receipt: P });
    expect(row(sheet, "a", 0)[d("REMARKS I")]).toBe(both); expect(row(sheet, "a", 0)[d("CR")]).toBe(P);
  });
  it("comes after the officer's last remark, never over it, and names only the new paper", () => {
    const sheet = run(DOCS_HEAD, { cr: "Yes" }); row(sheet, "a", 0)[d("REMARKS I")] = "typed";
    const after = run(sheet, { cr: P }), again = run(after, { cr: P, or_receipt: P });
    expect(row(after, "a", 0).slice(d("REMARKS I"), d("REMARKS I") + 3)).toEqual(["typed", "12/29/26 - RECEIVED PHOTOCOPY OF CR ONLY; ORIGINAL TO FOLLOW", ""]);
    expect(row(again, "a", 0)[d("REMARKS II") + 1]).toBe("12/29/26 - RECEIVED PHOTOCOPY OF OR ONLY; ORIGINAL TO FOLLOW");
  });
  it("is said once: deleted, it stays deleted; six full boxes get nothing", () => {
    const sheet = run(DOCS_HEAD, { cr: P }); row(sheet, "a", 0)[d("REMARKS I")] = "";
    expect(planDocs(sheet, docsRows(c({ cr: P }), [OLD], null), names, TODAY).writes).toEqual([]);
    const full = run(DOCS_HEAD, {}); for (let i = 0; i < 6; i++) row(full, "a", 0)[d("REMARKS I") + i] = "typed";
    expect(row(run(full, { cr: P }), "a", 0).slice(d("REMARKS I"), DOCS.wrote)).toEqual(Array(6).fill("typed"));
  });
});

describe("the car's details for its deed of sale", () => {
  const line = (v: Record<string, unknown>) => DOCS_COLUMNS.map((c) => v[c.header] ?? ""), D = serial("2026-12-29");
  const sheet = [...DOCS_HEAD, line({ "CAR ID": "old", "Date Arrived": serial("2026-05-01"), "PLATE #": "AAA1111", "ENGINE#": "OLD" }), line({ "CAR ID": "x9", "Date Arrived": D, "PLATE #": "AAA 1111", YM: 14, "MAKE & MODEL": "TOYOTA HIACE", "ENGINE#": "E9", OWNER: "ANA CRUZ" })];
  it("come from its own row: by CAR ID, else plate and arrival date; the filled ones only", () => {
    expect(deedCarOf(sheet, { id: "a", plate: "AAA1111", arrived: "2026-12-29" })).toEqual({ year_model: "14", make: "TOYOTA HIACE", model_variant: null, engine_no: "E9", reg_owner_name: "ANA CRUZ" });
    expect(deedCarOf(sheet, { id: "old", plate: "AAA1111", arrived: "2026-12-29" })).toEqual({ engine_no: "OLD" });
    expect(deedCarOf(sheet, { id: "a", plate: "AAA1111", arrived: "2026-08-08" })).toBeNull(); // another time it was bought: never its details
    expect(deedCarOf(sheet, { plate: "BBB1111" })).toBeNull();
  });
  it("win over the record's; the record fills what the sheet leaves blank", () => {
    const record = { year_model: "13", make: "TOYOTA", model_variant: "HIACE GL", body_type: "VAN", color: "WHITE", engine_no: "E1", chassis_no: "C1" };
    expect(deedCarLines({ ...record, ...deedCarOf(sheet, { id: "x9", plate: "AAA1111" }) }, "AAA 1111")).toEqual({ make_type: "2014 TOYOTA HIACE VAN", motor_no: "E9", serial_no: "C1", color: "WHITE", plate_no: "AAA 1111" });
  });
  it("take the body type from DOCS, once; a tab with no such column yet leaves it to the record", () => {
    const typed = (model: string, body: string) => [...DOCS_HEAD, line({ "CAR ID": "a", "PLATE #": "AAA1111", YM: 19, "MAKE & MODEL": model, "BODY TYPE": body })];
    const printed = (tab: unknown[][], record = {}) => deedCarLines({ ...record, ...deedCarOf(followDocs(tab).rows, { id: "a", plate: "AAA1111" }) }, "AAA 1111").make_type;
    expect(printed(typed("TOYOTA VIOS", "SEDAN"), { body_type: "SUV" })).toBe("2019 TOYOTA VIOS SEDAN");
    expect(printed(typed("MAZDA 3 SEDAN", "SEDAN"))).toBe("2019 MAZDA 3 SEDAN");
    expect(printed(typed("TOYOTA LITEACE PICKUP", "PICK-UP"))).toBe("2019 TOYOTA LITEACE PICKUP");
    expect(printed(typed("NISSAN VANETTE", "VAN"))).toBe("2019 NISSAN VANETTE VAN");
    expect(printed(typed("TOYOTA VIOS", "").map((r) => r.slice(0, d("BODY TYPE"))), { body_type: "SEDAN" })).toBe("2019 TOYOTA VIOS SEDAN");
  });
});

describe("DOCS as the owner arranged it", () => {
  const cars = [car("a", "AAA1111", "2027-01-01")], first = seed(docsRows(cars, [OLD], null));
  /** Units taken out, PLATE # beside the date, a column of their own added. */
  const order = [d("CAR ID"), d("Date Arrived"), d("PLATE #"), d("YM"), d("MAKE & MODEL"), -1, ...DOCS_COLUMNS.flatMap((c, i) => (["CAR ID", "Date Arrived", "Units", "PLATE #", "YM", "MAKE & MODEL"].includes(c.header) ? [] : [i]))];
  const theirs = first.map((r, n) => order.map((i) => (i < 0 ? (n === 1 ? "MY NOTES" : n === 2 ? "call them" : "") : r[i] ?? "")));
  it("reads and writes each column where it stands, and never the one they added or took out", () => {
    const f = followDocs(theirs);
    expect(planDocs(f.rows, docsRows(cars, [OLD], null), names, TODAY).writes.flatMap(f.toSheet)).toEqual([]);
    const changed = [{ ...cars[0], values: { ...cars[0].values, bank_source: "KIA", cr: "Yes" } }], after = put(theirs, planDocs(f.rows, docsRows(changed, [OLD], null), names, TODAY).writes.flatMap(f.toSheet));
    expect(after[1]).toEqual(theirs[1]); expect(after[2][order.indexOf(d("BANK/ SOURCE"))]).toBe("KIA"); expect(after[2][order.indexOf(d("CR"))]).toBe("Yes"); expect(after[2][5]).toBe("call them");
    after[2][order.indexOf(d("DEED OF SALE"))] = "Yes"; expect([...picksOf(followDocs(after).rows)]).toEqual([["a", { deed: "Yes" }]]);
  });
  it("never takes the officer's REMARKS for the app's; stops without the car's id, its plate or APP WROTE", () => {
    const without = (h: string) => { const i = d(h); return first.map((r) => r.filter((_, n) => n !== i)); };
    const f = followDocs(without("REMARKS")); // the first REMARKS, the app's
    expect(f.toSheet({ tab: "docs", row: 2, col: d("REMARKS"), values: ["BDO"] })).toEqual([]);
    for (const h of ["CAR ID", "PLATE #", "APP WROTE"]) expect(() => followDocs(without(h))).toThrow("nothing written");
    expect(() => followDocs([])).toThrow("nothing written");
  });
});

describe("a month tab", () => {
  const start = (sales: MonthSale[]) => put(MONTH_HEAD, planMonth("2027-03", MONTH_HEAD, sales).writes);
  it("links a March and a September sale of one plate to the right purchase, and two rows of one purchase only once", () => {
    const cars = [car("a", "ABC1234", "2027-01-05"), car("b", "ABC1234", "2027-06-01")];
    const mar = sale("ABC1234", "2027-03", "JUAN"), feb = sale("ABC1234", "2027-02", "JUAN", { status: "RESERVATION" }), sep = sale("ABC1234", "2027-09", "ANA"), oct = sale("ABC1234", "2027-10", "LEA", { status: "CANCELLED" });
    expect([...linkedSales([mar, feb, sep, oct], cars)]).toEqual([[mar, "a"], [sep, "b"]]);
    expect([...linkedSales([sale("ABC1234", "2027-01", "X", { reservedOn: "2027-01-02" })], cars)]).toEqual([]);
    expect(linkedSales([mar], [car("c", "ABC1234", null)]).get(mar)).toBe("c");
  });
  it("a cancelled sale and a new one of the same car are two rows; a corrected buyer name keeps its row, also the next time", () => {
    const a = month(sale("ABC1234", "2027-03", "JUAN CRUS", { status: "CANCELLED" })), b = month(sale("ABC1234", "2027-03", "ANA", { no: 2 }), "id1");
    let sheet = start([a, b]);
    expect(sheet).toHaveLength(3);
    sheet[1][MONTH.batch] = "note of Juan"; sheet[2][MONTH.batch] = "note of Ana";
    const fixed = month({ ...a.sale, buyer: "JUAN CRUZ" });
    const plan = planMonth("2027-03", sheet, [fixed, b]);
    expect(plan.writes).toEqual([{ tab: "2027-03", row: 1, col: MONTH.buyer, values: ["JUAN CRUZ"] }]);
    sheet = put(sheet, plan.writes);
    const again = planMonth("2027-03", sheet, [fixed, b, month(sale("ABC1234", "2027-03", "LEA", { no: 3 }))]); // a third sale: the corrected row is still Juan's
    expect(again.added).toBe(1); expect(new Set(again.writes.map((w) => w.row))).toEqual(new Set([3]));
  });
  it("a sale the sold units sheet has no buyer for keeps the buyer, number and address the officer typed", () => {
    const none = { ...month(sale("ABC1234", "2027-03", "", { contact: "" })), address: "" }, sheet = start([none]);
    for (const [h, v] of [["SOLD TO", "ANA CRUZ"], ["CONTACT #", "09170000002"], ["ADDRESS", "TALISAY"]]) sheet[1][m(h)] = v;
    expect(planMonth("2027-03", sheet, [none]).writes).toEqual([]);
    for (const [buyer, contact] of [["TRUE", ""], ["CANCELLED", "TRADE IN TO XV"]]) expect(planMonth("2027-03", sheet, [{ ...none, sale: { ...none.sale, buyer, contact } }]).writes).toEqual([]);
    expect(planMonth("2027-03", sheet, [{ ...none, sale: { ...none.sale, status: "CANCELLED" } }]).writes).toEqual([{ tab: "2027-03", row: 1, col: MONTH.status, values: ["CANCELLED"] }]);
  });
  it("two names changed at once are not guessed: new rows, the old ones REMOVED with their notes", () => {
    const sheet = start([month(sale("ABC1234", "2027-03", "A A")), month(sale("ABC1234", "2027-03", "B B", { no: 2 }))]);
    const plan = planMonth("2027-03", sheet, [month(sale("ABC1234", "2027-03", "C C")), month(sale("ABC1234", "2027-03", "D D", { no: 2 }))]);
    expect(plan.added).toBe(2);
    expect(put(sheet, plan.writes).slice(1).map((r) => r[MONTH.status])).toEqual(["REMOVED", "REMOVED", "SOLD", "SOLD"]);
  });
  it("a sale that left is REMOVED with no link; a later sale of the car is a new row; a month with no sale read is left as it is", () => {
    const keep = month(sale("KEP1111", "2027-03", "K K", { no: 2 }));
    const sheet = start([month(sale("ABC1234", "2027-03", "JUAN"), "id1"), keep]);
    const after = put(sheet, planMonth("2027-03", sheet, [keep]).writes);
    expect([after[1][MONTH.status], after[1][MONTH.link], after[1][MONTH.buyer]]).toEqual(["REMOVED", "", "JUAN"]);
    expect(planMonth("2027-03", after, [keep]).writes).toEqual([]);
    expect(planMonth("2027-03", after, [keep, month(sale("ABC1234", "2027-03", "ANA", { no: 3 }))]).added).toBe(1);
    expect(planMonth("2027-03", sheet, []).writes).toEqual([]);
  });
  it("the same buyer twice in a month is two rows with two keys; a mobile number keeps its 0", () => {
    const two = [month(sale("ABC1234", "2027-03", "JUAN", { status: "CANCELLED" })), month(sale("ABC1234", "2027-03", "JUAN", { no: 2 }))], sheet = start(two);
    expect(sheet.slice(1).map((r) => r[MONTH.id])).toEqual(["2027-03|ABC1234|JUAN", "2027-03|ABC1234|JUAN|2"]);
    expect(sheet[1][m("CONTACT #")]).toBe("09170000001");
    expect(planMonth("2027-03", [sheet[0], sheet[2], sheet[1]], two).writes).toEqual([]);
  });
});

it("no write of any plan has an officer's column in it", () => {
  const cars = [car("a", "AAA1111", "2027-01-01"), car("b", "BBB1111", "2027-01-02")], docs = seed(docsRows(cars, [OLD], null));
  const other = cars.map((c) => ({ ...c, arrived: "2027-02-02", values: Object.fromEntries(Object.keys(c.values).map((k) => [k, "9"])) }));
  const months = put(MONTH_HEAD, planMonth("2027-03", MONTH_HEAD, [month(sale("ABC1234", "2027-03", "JUAN"))]).writes);
  const all = [planDocs([...DOCS_HEAD, ["a"], ["b"]], docsRows(cars, [OLD], null), names, TODAY), planDocs(docs, docsRows(other, [OLD], null), names, TODAY, true), planMonth("2027-03", MONTH_HEAD, [month(sale("ABC1234", "2027-03", "JUAN"), "x")]),
    planMonth("2027-03", months, [month(sale("ABC1234", "2027-03", "ANA", { no: 9, make: "KIA", model: "RIO", status: "CANCELLED", agreedPrice: 1, release: "R" }), "y")]), planMonth("2027-03", months, [month(sale("ZZZ1234", "2027-03", "LEA"))])].flatMap((p) => p.writes);
  expect(all.length).toBeGreaterThan(20);
  expect(touchesOfficer(all)).toBe(false);
});

it("the formats never write a value, and the dropdown is only on the officer's TRANSFER STATUS and dates", () => {
  const body = bodyRequests(TAB["2027-01"], 1) as { repeatCell?: { fields: string }; setDataValidation?: { range: { startColumnIndex: number } } }[];
  expect(body.every((r) => !r.repeatCell || r.repeatCell.fields === "userEnteredFormat(textFormat,numberFormat)")).toBe(true);
  expect(body.flatMap((r) => (r.setDataValidation ? [letter(r.setDataValidation.range.startColumnIndex)] : []))).toEqual(["W", "U", "V"]);
  expect(setupRequests([], names)).toEqual([]);
});
it("a month tab grays the whole row of a finished or handed over transfer", () => {
  const rules = (setupRequests([TAB["2027-01"]], names) as { addConditionalFormatRule?: { index: number; rule: { ranges: { endColumnIndex: number }[]; booleanRule: { condition: { values: { userEnteredValue: string }[] } } } } }[]).flatMap((r) => (r.addConditionalFormatRule ? [r.addConditionalFormatRule] : []));
  expect(rules[0]).toMatchObject({ index: 0, rule: { ranges: [{ endColumnIndex: MONTH_COLUMNS.length }], booleanRule: { condition: { values: [{ userEnteredValue: '=OR($W2="TRANSFERRED",$W2="FINANCING",$W2="C/O BUYER")' }] } } } });
});
it("DOCS has the bible's dropdowns, INVENTORY none (a pick would break its formula)", () => {
  const lists = (t: string) => (bodyRequests(TAB[t], 2) as { setDataValidation?: { range: { startColumnIndex: number }; rule: { condition: { values: { userEnteredValue: string }[] } } } }[]).flatMap((r) => (r.setDataValidation ? [[letter(r.setDataValidation.range.startColumnIndex), r.setDataValidation.rule.condition.values.length]] : []));
  expect(lists("docs")).toEqual([["R", 8], ["S", 3], ["W", 5], ["X", 6], ...["Y", "Z", "AA", "AB", "AC", "AD", "AE", "AF", "AG"].map((l) => [l, 4])]);
  expect(lists("inventory")).toEqual([]);
});
