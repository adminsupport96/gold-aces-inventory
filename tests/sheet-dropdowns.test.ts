import { afterEach, expect, test, vi } from "vitest";

const sent: { path: string; body?: unknown }[] = [];
vi.mock("@/lib/google/sheets", async (orig) => ({
  ...(await orig<typeof import("@/lib/google/sheets")>()),
  sheetsCall: async (_id: string, path: string, init?: RequestInit) => {
    sent.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (path.startsWith("?ranges=")) {
      const dv = { condition: { type: "ONE_OF_LIST" } };
      // rows 1-2 headers, 3 a car with the dropdown, 4-5 without (a blank row and a row below where the tab's dropdowns stop)
      return { sheets: [{ properties: { sheetId: 7 }, data: [{ rowData: [{}, {}, { values: [{ dataValidation: dv }] }, {}, { values: [{}] }] }] }] };
    }
    return {};
  },
}));
afterEach(() => { sent.length = 0; });
// imported once up front (vi.mock is hoisted above it): a first import inside a test could pass the time limit on a busy machine
import { copyDropdowns } from "@/lib/pricelist/sheet";

test("a row the app wrote gets the dropdowns of the nearest car row above, A to P, dropdowns only", async () => {
  await copyDropdowns("2026 NEW UNITS", 5);
  const paste = (sent.at(-1)?.body as { requests: { copyPaste: Record<string, unknown> }[] }).requests[0].copyPaste;
  expect(paste).toEqual({
    source: { sheetId: 7, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 0, endColumnIndex: 16 },
    destination: { sheetId: 7, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 16 },
    pasteType: "PASTE_DATA_VALIDATION",
  });
});

test("a row that has its own dropdown is left alone", async () => {
  await copyDropdowns("2026 NEW UNITS", 3);
  expect(sent.some((s) => s.path === ":batchUpdate")).toBe(false);
});
