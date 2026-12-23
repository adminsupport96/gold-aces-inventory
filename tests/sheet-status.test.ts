import { afterEach, beforeEach, expect, it, vi } from "vitest";

// The sheets decide a car's status (23 Dec 2026): an AR writes RESERVED or SOLD on PRICELIST, a cancel writes nothing, and a car put back there is for sale.
const h = vi.hoisted(() => ({ rows: [] as string[][], sold: [] as { plate: string; status: string; on: string; buyer: string }[], wrote: [] as unknown[] }));
vi.mock("@/lib/google/sheets", async (original) => ({
  ...(await original<object>()),
  sharedFor: (_ms: number, read: () => unknown) => Object.assign(() => read(), { clear: () => undefined }),
  sheetsCall: async (_id: string, path: string, init?: RequestInit) => {
    if (init?.body) { h.wrote.push(JSON.parse(String(init.body)).data[0]); return {}; }
    const at = /H(\d+)/.exec(decodeURIComponent(path));
    return { values: at ? [h.rows[Number(at[1]) - 1].slice(7, 9)] : h.rows };
  },
}));
vi.mock("@/lib/sold/sheet", () => ({ loadSales: async () => h.sold }));
vi.mock("@/lib/supabase/select-all", () => ({ allRows: async () => ({ data: [{ plate_no: "BACK001", arrival_date: "2026-11-20" }], error: null }) }));
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => ({}) }));
import { createMockInventory } from "@/lib/inventory/mock";
import { createSheetInventory } from "@/lib/inventory/sheet";
import { isFree, sheetStatusMap } from "@/lib/pricelist/sheet-rows";

const head = ["#", "YM", "MAKE", "COLOR", "MILEAGE", "TRANS", "PRICE", "CONDUCTION", "PLATE #", "TARGET", "SALE", "ORIGIN", "DATE", "REMARKS", "LOCATION"];
const row = (plate: string, remarks = "", ready = "1") => [ready, "23", "TOYOTA VIOS", "SILVER", "", "", "500", "", plate, "", "", "", "", remarks, ""];
const mafi = { receiptNo: "1", people: [{ name: "Mafi", percent: null }], date: "12/23" };
const inventory = () => createSheetInventory(createMockInventory([{ plate: "FREE001", status: "Sold" }, { plate: "GONE001", status: "Available" }, { plate: "BACK001", status: "Sold" }]));

beforeEach(() => { vi.stubEnv("PRICELIST_SHEET_ID", "x"); h.wrote.length = 0; h.rows = [head, ["", "", "SEDAN"], row("FREE001"), row("HELD001", "RESERVED - MAFI 12/19"), row("BACK001")]; h.sold = [{ plate: "GONE001", status: "SOLD", on: "2026-12-10", buyer: "" }, { plate: "BACK001", status: "SOLD", on: "2026-03-01", buyer: "" }]; });
afterEach(() => vi.unstubAllEnvs());

it("reads the status from the sheets, never from the app's own record", async () => {
  const at = Object.fromEntries((await inventory().listUnits()).map((u) => [u.plate, u.status]));
  expect(at).toEqual({ FREE001: "Available", HELD001: "Reserved", GONE001: "Sold", BACK001: "Available" }); // HELD001 is only on the sheet; BACK001 was sold before it came back
});
it("a saved AR writes the status the way the team types it, and keeps the rest of the note", async () => {
  h.rows[2] = row("FREE001", "BIG DROP");
  await inventory().setStatus("free 001", "Reserved", mafi);
  expect(h.wrote).toEqual([{ range: "'PRICELIST'!N3", values: [["RESERVED - MAFI 12/23 | BIG DROP"]] }]);
});
it("a cancelled deal clears the status it wrote and keeps the rest of the note", async () => {
  h.rows[3] = row("HELD001", "RESERVED - MAFI 12/19 | BIG DROP");
  await inventory().setStatus("HELD001", "Available", mafi);
  expect(h.wrote).toEqual([{ range: "'PRICELIST'!N4", values: [["BIG DROP"]] }]);
});
it("writes nothing for a car already on the sold units sheet; a car on neither is an error, so the job tries again", async () => {
  await inventory().setStatus("GONE001", "Sold", mafi);
  await expect(inventory().setStatus("NONE001", "Reserved", mafi)).rejects.toThrow("not on PRICELIST");
  expect(h.wrote).toEqual([]);
});
it("a car is free once it is on PRICELIST without RESERVED or SOLD", () => {
  const m = sheetStatusMap([head, row("AAA0001"), row("AAA0002", "SOLD - MAFI 12/1"), row("AAA0003", "", "0"), row("AAA0004"), row("AAA0004", "RESERVED - ANA 12/2")], new Map([["AAA0001", "SOLD"], ["AAA0005", "RESERVATION"]]), "2026-12-23");
  expect(["AAA0001", "AAA0002", "AAA0003", "AAA0004", "AAA0005", "AAA0006"].map((p) => isFree(m.get(p)))).toEqual([true, false, true, false, false, false]);
  expect([m.get("AAA0003")?.state, m.get("AAA0005")]).toEqual(["For repair", expect.objectContaining({ listed: false, state: "Reserved" })]);
});
