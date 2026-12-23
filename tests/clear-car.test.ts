import { beforeEach, describe, expect, it, vi } from "vitest";

// "Clear this car's data" (23 Dec 2026): the saved data and papers go, a car on the sheet stays, a sold one or one with a sale is never touched.
const h = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, log: [] as string[], sold: null as unknown, details: null as unknown, trash: vi.fn(async () => undefined) }));
vi.mock("@/lib/docs/bridge", () => ({ docsBridge: () => ({ trashFolder: h.trash }) }));
vi.mock("@/lib/docs/rebuy", () => ({ soldBefore: async () => h.sold }));
vi.mock("@/lib/pricelist/mirror", () => ({ sheetDetails: async () => { if (h.details instanceof Error) throw h.details; return h.details; }, carFromSheet: async () => { h.log.push("made from sheet"); return true; } }));
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => ({ from: (table: string) => {
  const q: Record<string, unknown> = {}, done = { data: h.rows[table] ?? [], error: null };
  for (const k of ["select", "eq", "neq", "is", "in", "limit"]) q[k] = () => q;
  for (const k of ["update", "delete", "insert"]) q[k] = () => { h.log.push(`${k} ${table}`); return q; };
  q.maybeSingle = async () => ({ data: done.data[0] ?? null, error: null });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(done).then(ok);
  return q;
} }) }));
import { removeUnit } from "@/lib/docsbible/remove-unit-server";

beforeEach(() => { h.rows = { docs_units: [{ id: "u1" }], unit_folders: [{ plate_no: "ABC1234", folder_id: "f1" }] }; h.log = []; h.sold = null; h.details = { make: "TOYOTA" }; h.trash.mockReset().mockResolvedValue(undefined); });

describe("clearing a car's data", () => {
  it("clears the record, papers and folder, and a car on the sheet stays", async () => {
    expect(await removeUnit("abc 1234", "admin")).toMatchObject({ ok: true, stays: true, folderLeft: false });
    expect(h.trash).toHaveBeenCalledWith("f1", "ABC1234");
    for (const x of ["update docs_units", "delete folder_files", "delete unit_folders", "delete unit_workflow", "delete unit_stage_approvals", "delete transmittals"]) expect(h.log).toContain(x);
    expect(h.log.indexOf("made from sheet")).toBeGreaterThan(h.log.indexOf("delete unit_folders"));
  });
  it("a car on no sheet leaves the app", async () => {
    h.details = null;
    expect(await removeUnit("ABC1234", "admin")).toMatchObject({ ok: true, stays: false });
    expect(h.log).not.toContain("made from sheet");
  });
  it("says so when the Drive folder could not go to the trash", async () => {
    h.trash.mockRejectedValue(new Error("no answer"));
    expect(await removeUnit("ABC1234", "admin")).toMatchObject({ ok: true, folderLeft: true, message: expect.stringMatching(/remove it in Drive/) });
  });
  it("touches nothing on a sold car, one with an AR or a sale, or when the sheet cannot be read", async () => {
    h.sold = { on: null, buyer: null };
    expect(await removeUnit("ABC1234", "admin")).toMatchObject({ ok: false });
    h.sold = null; h.rows.deal_units = [{ deal_id: "d1" }];
    expect(await removeUnit("ABC1234", "admin")).toMatchObject({ ok: false });
    h.rows.deal_units = []; h.rows.car_sales = [{ id: "s1" }];
    expect(await removeUnit("ABC1234", "admin")).toMatchObject({ ok: false });
    h.rows.car_sales = []; h.details = new Error("quota");
    await expect(removeUnit("ABC1234", "admin")).rejects.toThrow("quota");
    expect(h.log).toEqual([]); expect(h.trash).not.toHaveBeenCalled();
  });
});
