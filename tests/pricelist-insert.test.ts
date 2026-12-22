import { afterEach, expect, it, vi } from "vitest";

// The row insert as Google accepts it: insertDimension and deleteDimension take startIndex and endIndex, never startRowIndex (22 Dec 2026).
const h = vi.hoisted(() => ({ sent: [] as { path: string; body: Record<string, unknown> }[], putFails: false }));
const rows = [["#", "YEAR", "MAKE", "COLOR", "", "", "", "", "PLATE #"], ["", "", "CROSSOVER & SUV"], ["1", "26", "GEELY EX5", "GRAY", "", "", "", "", "GNV8341"]];
vi.mock("@/lib/google/sheets", async (original) => ({
  ...(await original<object>()),
  sheetsCall: async (_id: string, path: string, init?: RequestInit) => {
    if (init?.body) h.sent.push({ path, body: JSON.parse(String(init.body)) });
    if (init?.method === "PUT" && h.putFails) throw new Error("quota");
    return path.startsWith("/values") ? { values: rows } : { sheets: [{ properties: { title: "PRICELIST", sheetId: 7 } }] };
  },
}));
import { insertPriceListRow } from "@/lib/pricelist/sheet";

const car = ["1", "26", "GEELY EX5 EM-I PRO", "GRAY", "", "", "", "", "GNV8342", "", "", "", "", ""];
afterEach(() => { h.sent.length = 0; h.putFails = false; vi.unstubAllEnvs(); });

it("inserts one whole row with the field names Google knows", async () => {
  vi.stubEnv("PRICELIST_SHEET_ID", "x"); vi.stubEnv("PRICELIST_TAB", "PRICELIST");
  const w = await insertPriceListRow(car, "CROSSOVER & SUV");
  const [first] = h.sent[0].body.requests as { insertDimension: { range: object } }[];
  expect(first.insertDimension.range).toEqual({ sheetId: 7, dimension: "ROWS", startIndex: w!.row - 1, endIndex: w!.row });
});
it("takes the same row away when its values could not be written", async () => {
  vi.stubEnv("PRICELIST_SHEET_ID", "x"); vi.stubEnv("PRICELIST_TAB", "PRICELIST"); h.putFails = true;
  await expect(insertPriceListRow(car, "CROSSOVER & SUV")).rejects.toThrow("quota");
  const inserted = (h.sent[0].body.requests as { insertDimension: { range: object } }[])[0].insertDimension.range;
  expect(h.sent.at(-1)!.body.requests).toEqual([{ deleteDimension: { range: inserted } }]);
});
