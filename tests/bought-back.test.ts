import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, fileRow, folderRow, type FakeDb } from "./fake-db";
import { createMockDocsBridge, plateOfFolderName } from "@/lib/docs/bridge";
import { earlierFolderName, soldSince } from "@/lib/docs/earlier";
import type { SoldRow } from "@/lib/sold/rows";
import { earlierRound } from "@/lib/sold/to-move";

let db: FakeDb;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => db.admin }));
vi.mock("@/lib/sold/sheet", () => ({ soldSheetOn: () => false, loadSoldRows: async () => [] }));
vi.mock("@/lib/docs/service", () => ({ defaultDocsDeps: () => { throw new Error("pass deps"); } }));
const { dropKept, keepEarlierArrival, keepSheetRow, keptArrivals, loadEarlierArrivals, soldBefore } = await import("@/lib/docs/rebuy");

describe("the folder of a bought-back car", () => {
  it("is named SOLD BEFORE with the month it was sold, and is never taken for the car's folder again", () => {
    expect(earlierFolderName("21 Toyota Vios (GAI4614)", "2026-01-19")).toBe("SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026");
    expect(earlierFolderName("x".repeat(200), "2026-05-02")).toHaveLength(100);
    expect(plateOfFolderName("SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026")).toBeNull();
    expect(plateOfFolderName("21 Toyota Vios (GAI4614)")).toBe("GAI4614");
  });
  it("the sold units sheet counts only a SOLD line dated since the car (this arrival) came in", () => {
    const row = (o: Partial<SoldRow>) => ({ plate: "GAI4614", status: "SOLD", fullPaidOn: null, reservedOn: null, ...o }) as SoldRow;
    const rows = [row({ fullPaidOn: "2026-01-19" }), row({ reservedOn: "2026-05-02", status: "CANCELLED" }), row({ plate: "NBC1234", fullPaidOn: "2026-06-01" })];
    expect(soldSince(rows, "GAI4614", "2026-01-02")?.fullPaidOn).toBe("2026-01-19");
    expect(soldSince(rows, "GAI4614", "2026-03-01")).toBeNull(); // bought back in March: the January sale is behind it
    expect(soldSince([row({})], "GAI4614", null)).toBeNull(); // no date: not taken
  });
});

describe("buying a car back", () => {
  const PLATE = "GAI4614";
  beforeEach(() => {
    db = fakeDb({
      docs_units_current: [{ id: "unit-1", plate_no: PLATE, stock_state: "Sold", state_on: "2026-01-19", arrival_date: "2026-01-02" }],
      unit_folders: [folderRow({ plate_no: PLATE, folder_id: "mock-folder-1", folder_name: "21 Toyota Vios (GAI4614)", folder_url: "https://drive/f1", location: "sold" })],
      folder_files: [fileRow({ plate_no: PLATE, filename: "cr.jpg", doc_types: ["certificate_of_registration"], details: { plate: "GAI4614" } }), fileRow({ plate_no: PLATE, filename: "proof.jpg", archive: "payment" })],
      unit_workflow: [{ plate_no: PLATE, docs_approved_at: "2026-01-10T02:00:00Z" }],
      unit_stage_approvals: [{ plate_no: PLATE, stage: "out" }],
      car_sales: [{ id: "sale-1", plate_no: PLATE, buyer: "JUAN CRUZ", sold_on: "2026-01-19", stage: "released" }, { id: "sale-0", plate_no: PLATE, buyer: "X", sold_on: null, stage: "cancelled" }],
      car_earlier_arrivals: [],
    });
  });
  const deps = () => {
    const bridge = createMockDocsBridge();
    return { bridge: { ...bridge, renameFolder: vi.fn(bridge.renameFolder) }, admin: db.admin } as never as Parameters<typeof keepEarlierArrival>[2] & { bridge: { renameFolder: ReturnType<typeof vi.fn> } };
  };

  it("sees that the car was sold, and when and to whom", async () => {
    expect(await soldBefore(PLATE)).toEqual({ on: "2026-01-19", buyer: "JUAN CRUZ" });
    db.tables.docs_units_current[0].stock_state = "Onhand";
    db.tables.unit_folders[0].location = "available";
    expect(await soldBefore(PLATE)).toBeNull(); // in stock and never sold: a double entry, not a buy-back
  });

  it("keeps the first time round, renames its folder, sets the first sale aside and starts the car fresh", async () => {
    const d = deps();
    expect(await keepEarlierArrival(PLATE, "user-1", d)).toEqual({ folderName: "SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026" });
    expect(d.bridge.renameFolder).toHaveBeenCalledWith("mock-folder-1", "SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026");
    const [kept] = db.tables.car_earlier_arrivals;
    expect(kept).toMatchObject({ plate_no: PLATE, unit_id: "unit-1", sold_on: "2026-01-19", buyer: "JUAN CRUZ", folder_id: "mock-folder-1", folder_url: "https://drive/f1" });
    expect((kept.files as unknown[]).length).toBe(2);
    expect(db.tables.car_sales.find((s) => s.id === "sale-1")?.earlier_arrival_id).toBe(kept.id);
    expect(db.tables.car_sales.find((s) => s.id === "sale-0")?.earlier_arrival_id).toBeUndefined(); // a cancelled sale stays as it is
    for (const t of ["folder_files", "unit_folders", "unit_workflow", "unit_stage_approvals"]) expect(db.tables[t]).toEqual([]);
    // the car's page shows it, read only
    const [shown] = await loadEarlierArrivals(PLATE);
    expect(shown).toMatchObject({ soldOn: "2026-01-19", buyer: "JUAN CRUZ", approvedAt: "2026-01-10T02:00:00Z", folderName: "SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026" });
    expect(shown.files.map((f) => [f.filename, f.payment])).toEqual([["cr.jpg", false], ["proof.jpg", true]]);
  });

  it("clears nothing when Drive refuses the new name, and a second run goes on without losing what was kept", async () => {
    const d = deps();
    d.bridge.renameFolder.mockRejectedValueOnce(new Error("Drive said no"));
    await expect(keepEarlierArrival(PLATE, "user-1", d)).rejects.toThrow("Drive said no");
    expect(db.tables.folder_files).toHaveLength(2);
    expect(db.tables.unit_folders).toHaveLength(1);
    await keepEarlierArrival(PLATE, "user-1", d);
    expect(db.tables.car_earlier_arrivals).toHaveLength(1); // the same record, not a second one
    expect((db.tables.car_earlier_arrivals[0].files as unknown[]).length).toBe(2);
    expect(db.tables.folder_files).toEqual([]);
  });
});

describe("a car on a new units tab, not in the app, added as a new arrival", () => {
  it("its old row is the earlier time round's, never sold or not, so the car gets a new row; taken back when the car is not saved", async () => {
    db = fakeDb({ car_earlier_arrivals: [] });
    const id = await keepSheetRow("GNV 8341", "2026-10-27", "user-1");
    const kept = await keptArrivals("GNV8341"), row = { plate: "GNV8341", arrived: "2026-10-27" };
    expect(kept.get("GNV8341")).toBe("2026-10-27");
    expect(earlierRound(row, [], "2026-12-22", kept.get("GNV8341"))).toBe(true);
    expect(earlierRound({ ...row, arrived: "2026-12-22" }, [], "2026-12-22", kept.get("GNV8341"))).toBe(false); // the new row is its own: not added twice
    await dropKept(id);
    expect((await keptArrivals("GNV8341")).size).toBe(0);
  });
});
