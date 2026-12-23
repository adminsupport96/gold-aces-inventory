import { beforeEach, expect, it, vi } from "vitest";

// The clients sheet follows every change of the car data, also one that has no save of its own (23 Dec 2026: an address filled by the OR/CR check never got there).
const h = vi.hoisted(() => ({ puts: [] as string[], address: "CEBU", fail: false }));
vi.mock("@/lib/buyers/server", () => ({ listBuyers: async () => [] }));
vi.mock("@/lib/docs/sellers", () => ({ listSellers: async () => [{ plate: "ABC1234", car: "19 VIOS", name: "ANA", address: h.address }] }));
vi.mock("@/lib/google/sheets", () => ({ cells: (t: string, r: string) => `${t}!${r}`, sheetsCall: async (_id: string, path: string, init?: RequestInit) => {
  if (h.fail) throw new Error("quota");
  if (init?.method === "PUT") h.puts.push(path.split("?")[0]);
  return { sheets: [{ properties: { title: "Buyers" } }, { properties: { title: "Sellers" } }] };
} }));
import { clientsSheetCatchUp } from "@/lib/clients/sheet";

beforeEach(() => { process.env.CLIENTS_SHEET_ID = "sheet"; h.puts = []; });

it("writes a change once, nothing when the rows are the same, and tries again after a failure", async () => {
  await clientsSheetCatchUp("v1"); expect(h.puts).toHaveLength(2);
  await clientsSheetCatchUp("v1"); await clientsSheetCatchUp("v2"); expect(h.puts).toHaveLength(2); // v2: a photo, no seller changed
  h.address = "MANDAUE"; h.fail = true; vi.spyOn(console, "error").mockImplementation(() => undefined);
  await clientsSheetCatchUp("v3"); expect(h.puts).toHaveLength(2);
  h.fail = false;
  await clientsSheetCatchUp("v3"); expect(h.puts).toHaveLength(4);
  delete process.env.CLIENTS_SHEET_ID;
  await clientsSheetCatchUp("v4"); expect(h.puts).toHaveLength(4);
});
