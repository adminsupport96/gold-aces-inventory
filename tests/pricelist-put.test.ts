import { describe, expect, it, vi } from "vitest";

// Every new unit goes on PRICELIST too, tried again with its NEW UNITS row; a failure is kept in the car's history (22 Dec 2026).
const h = vi.hoisted(() => ({ insert: vi.fn(), repairs: vi.fn(async (): Promise<string[]> => []), append: vi.fn(async () => ({ tab: "2026 NEW UNITS", row: 9, colored: true })), audit: vi.fn(async () => ({ error: null })) }));
vi.mock("@/lib/pricelist/sheet", () => ({ priceListSheetOn: () => true, insertPriceListRow: h.insert, appendNewUnit: h.append, newUnitsTab: async () => "2026 NEW UNITS", readNewUnits: async () => [], readOlderPlates: async () => new Set(), readPriceListValues: async () => [] }));
vi.mock("@/lib/pricelist/mirror", () => ({ readSheetPicture: vi.fn() }));
vi.mock("@/lib/repairs/server", () => ({ offDisplayRepairs: h.repairs }));
vi.mock("@/lib/sold/sheet", () => ({ loadSales: async () => [] }));
vi.mock("@/lib/docs/rebuy", () => ({ keptArrivals: async () => new Map() }));
vi.mock("@/lib/docs/service", () => ({ loadCar: async () => ({ folder: { plate_no: "GNV8342" }, analysis: { files: [{ id: "CR", flags: ["The OR and the CR do not agree on the Registered owner."], types: [] }] }, files: ["OR", "CR"].map((k) => ({ id: k, doc_types: [k === "OR" ? "official_receipt" : "certificate_of_registration"], doc_types_source: "manual", archive: null, read_by: "person", read_status: "done", checked_at: "2026-12-22T03:00:00Z" })) }) }));
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { body_type: "SUV", year_model: "26", make: "GEELY", model_variant: "EX5", arrival_date: "2026-12-22" } }) }) }) }) }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ insert: h.audit }) }) }));
import { putOnPriceList, sendWhenReady } from "@/lib/pricelist/send";

describe("a new unit on PRICELIST", () => {
  it("is put there again with its NEW UNITS row, which an OR/CR warning does not hold back", async () => {
    h.insert.mockResolvedValueOnce({ row: 52 });
    expect(await sendWhenReady("GNV8342")).toMatch(/Added to 2026 NEW UNITS, row 9/);
    expect(h.insert).toHaveBeenCalledWith(expect.arrayContaining(["GNV8342"]), "CROSSOVER & SUV");
  });
  it("carries the car's open repairs in REMARKS, and still gets its row when they cannot be read", async () => {
    h.repairs.mockResolvedValueOnce(["Left Front Door Repaint"]);
    await putOnPriceList("GNV8342", null);
    expect(h.insert.mock.calls.at(-1)![0][13]).toBe("FOR REPAIR - LEFT FRONT DOOR REPAINT");
    h.repairs.mockRejectedValueOnce(new Error("down"));
    await putOnPriceList("GNV8342", null);
    expect(h.insert.mock.calls.at(-1)![0][13]).toBe("");
  });
  it("keeps the reason of a failure, and the NEW UNITS row still counts as added", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.insert.mockRejectedValue(new Error("quota"));
    expect(await putOnPriceList("GNV 8342", "user-1")).toMatch(/could not be put on PRICELIST \(quota\)/);
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "docs.pricelist_failed", after: { plate: "GNV8342", reason: "quota" } }));
    expect(await sendWhenReady("GNV8342")).toMatch(/row 9/);
  });
});
