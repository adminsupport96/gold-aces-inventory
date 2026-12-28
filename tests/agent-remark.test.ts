import { beforeEach, expect, it, vi } from "vitest";

// Google is a stand-in that keeps what would be written; the clients are made up
const h = vi.hoisted(() => ({ row: [] as { formattedValue?: string; effectiveFormat?: object }[], posts: [] as { requests: { updateCells: { range: object; rows: { values: object[] }[]; fields: string } }[] }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/google/direct", () => ({ googleToken: async () => "t" }));

const RED = { red: 0xf4 / 255, green: 0xcc / 255, blue: 0xcc / 255 }, BLUE = { red: 0.8, green: 0.85, blue: 0.97 };
const c = (formattedValue: string, backgroundColor: object = BLUE) => ({ formattedValue, effectiveFormat: { backgroundColor } });
const head = ["REMARKS", "BUYER", "NUMBER", "UNIT", "SALES", "Update", "Update 2"].map((t) => c(t));
const properties = { title: "DECEMBER GA PASULOD & DEALS", sheetId: 7 };
const seen = { key: "12-9", client: "Buyer A", phone: "9170000001", note: "visited", due: "2026-12-29" };
const { writeRemark } = await import("@/lib/home/follow-ups-server");
const write = (agent = "Jhay", more = {}) => writeRemark({ ...seen, ...more }, { agent, text: "=no answer", next: "2027-01-04" }, "2026-12-29");

beforeEach(() => {
  process.env.PASULOD_SHEET_ID = "marketing"; h.posts = [];
  h.row = [c("VISITED"), c("Buyer A"), c("9170000001"), c("Vios"), c("JHAY, FAITH"), c("visited"), c("12/29 UPDATE", RED)];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") { h.posts.push(JSON.parse(String(init.body))); return Response.json({}); }
    return Response.json({ sheets: [url.includes("ranges=") ? { properties, data: [{ rowData: [{ values: head }] }, { rowData: [{ values: h.row }] }] } : { properties }] });
  });
});

it("writes the remark over the reminder in the row's color, and the next call in red, as plain text", async () => {
  expect(await write()).toBe(true);
  const at = (col: number) => ({ sheetId: 7, startRowIndex: 8, endRowIndex: 9, startColumnIndex: col, endColumnIndex: col + 1 }), fields = "userEnteredValue,userEnteredFormat.backgroundColor";
  expect(h.posts).toEqual([{ requests: [
    { updateCells: { range: at(6), rows: [{ values: [{ userEnteredValue: { stringValue: "12/29. JHAY: =no answer" }, userEnteredFormat: { backgroundColor: BLUE } }] }], fields } },
    { updateCells: { range: at(7), rows: [{ values: [{ userEnteredValue: { stringValue: "1/4 UPDATE" }, userEnteredFormat: { backgroundColor: RED } }] }], fields } },
  ] }]);
});
it("writes nothing on another agent's client, a row that moved, or one somebody just updated", async () => {
  expect(await write("Cloi")).toBe(false);
  expect(await write("Jhay", { client: "Buyer B" })).toBe(false);
  expect(await write("Jhay", { key: "10-9" })).toBe(false);
  h.row[6] = c("12/29. called, will visit");
  expect(await write()).toBe(false);
  expect(h.posts).toEqual([]);
});
