import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, folderRow, type FakeDb } from "./fake-db";

// A car that came from the price list sheet, not from Add a car: it has a record and no Drive folder. Its page works like any other car's.
let db: FakeDb;
const made: string[] = [];
const bridge = {
  findFolder: async () => [],
  createFolder: async (name: string) => { made.push(name); return { id: "new-folder", name, url: "u", root: "available", created: true }; },
};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.admin }));
vi.mock("@/lib/docs/bridge", () => ({ docsBridge: () => bridge }));
vi.mock("@/lib/docsbible/unit-lookup", () => ({ unitForFolder: async () => ({ makeType: "MAZDA CX-9", year: "18" }) }));

const { loadCar, setCase } = await import("@/lib/docs/service");
const { lookupForSales } = await import("@/lib/docs/sales");
const deps = () => ({ admin: db.admin, bridge }) as never;

beforeEach(() => {
  made.length = 0;
  db = fakeDb({ docs_units_current: [{ plate_no: "ZZT4821", plate_display: "ZZT4821" }] });
});

describe("a car with no Drive folder yet", () => {
  it("opens with its papers still to add, and nothing is saved by looking", async () => {
    const car = await loadCar("ZZT4821", deps());
    expect(car?.folder.match_status).toBe("none");
    expect(car?.checklist.items.some((i) => i.stage === "available" && !i.present)).toBe(true);
    expect(car?.checklist.items.some((i) => i.stage === "sold" && !i.present)).toBe(true);
    expect(db.log).toEqual([]);
  });
  it("a plate that is not a car stays unknown", async () => {
    expect(await loadCar("ZZT9999", deps())).toBeNull();
    await expect(setCase("ZZT9999", "company", "u1", deps())).rejects.toThrow(/not in the app/);
    expect(await lookupForSales("ZZT9999", { allowNoSale: true })).toMatchObject({ ok: false });
    expect(made).toEqual([]);
  });
  it("keeps the seller type before there is a folder, and does not touch the link of a car that has one", async () => {
    await setCase("ZZT4821", "company", "u1", deps());
    expect(db.tables.unit_folders[0]).toMatchObject({ plate_no: "ZZT4821", case_type: "company", case_source: "manual", match_status: "none" });
    db.tables.unit_folders = [folderRow()];
    await setCase("ZZT4821", "company", "u1", deps());
    expect(db.tables.unit_folders).toHaveLength(1);
    expect(db.tables.unit_folders[0]).toMatchObject({ match_status: "linked", folder_id: "folder-1", case_type: "company" });
  });
  it("the first OUT photo makes the folder", async () => {
    expect(await lookupForSales("ZZT4821", { allowNoSale: true })).toMatchObject({ ok: true, view: { plate: "ZZT4821" } });
    expect(made).toEqual(["18 Mazda CX-9 (ZZT4821)"]);
    expect(db.tables.unit_folders[0]).toMatchObject({ match_status: "linked", folder_id: "new-folder" });
  });
});
