import { describe, expect, it, vi } from "vitest";
import { applyPaperValue, confirmOrcr } from "@/lib/docs/ocr/confirm";
import { deedCarLines, deedLayout, fullYear, type DeedInput } from "@/lib/deed/layout";
import { formatPlate } from "@/lib/cars/standards";
import { fakeDb, fileRow, folderRow } from "./fake-db";

// A real car (GAI9513, 16 Dec 2026): its CR and OR as a person confirms them, then the deed of sale filled from the car record.
// The car record starts as it is in the app: brand, model and year from the price list, nothing from the papers yet.
const PLATE = "GAI9513";
const cr = { documentNumber: "0032880821", fileNo: "070100000755218", plate: "GAI9513", make: "NISSAN", series: "NAVARA 2.5-L", yearModel: "2019", bodyType: "PICK-UP", fuel: "DIESEL", chassisNo: "MNTCC4D23Z0040685", motorNo: "YD25796519T", ownerName: "VIRGINIA C VICTOR", lender: "VICSON FINANCE CORPORATION" };
const or = { documentNumber: "0751-000000198911", documentDate: "2024-06-27", plate: "GAI9513", fileNo: "070100000755218", color: "BRILLIANT SILVER", yearModel: "2019", fuel: "DIESEL", vehicleType: "UTILITY VEHICLE PICK-UP", ownerName: "VICTOR, VIRGINIA C", validUntil: "2025-03-07" };
const paper = (id: string, type: string, values: Record<string, string>) => fileRow({ id, plate_no: PLATE, read_status: "to_check", read_by: "ocr", doc_types: [type], doc_types_source: "manual", details: { detections: [], ocr: { layout: "x", values, unsure: [] } } });
const record = { id: "unit-1", plate_no: PLATE, archived_at: null, created_at: "2026-12-05T00:00:00Z", make: "NISSAN", model_variant: "NAVARA VL 4X4", year_model: "19", color: null, body_type: null, fuel: null, chassis_no: null, engine_no: null, reg_owner_name: null, or_expiry: null, owner_no: null };
const sale = { buyer: "JUAN DELA CRUZ", address: "MANDAUE CITY, CEBU", price: "1050000" };
const seller = { place: "MANDAUE CITY", vendor_name: "GOLD ACES", vendor_address: "MANDAUE CITY, CEBU", vendor_cei: "TIN 000-000-000" };

function confirmBoth() {
  const db = fakeDb({ unit_folders: [folderRow({ plate_no: PLATE, plate_display: PLATE })], folder_files: [paper("cr-1", "certificate_of_registration", cr), paper("or-1", "official_receipt", or)], docs_units: [{ ...record }], car_sales: [], audit_logs: [] });
  const deps = { admin: db.admin, after: vi.fn(async () => undefined) };
  return { db, deps };
}
const deedOf = (unit: Record<string, unknown>): DeedInput => ({ ...seller, vendee_name: sale.buyer, vendee_address: sale.address, vendee_cei: "DRIVER'S LICENSE No. G01-00-000000", price: sale.price, ...deedCarLines(unit as Record<string, string | null>, formatPlate(PLATE)) });

describe("the deed of sale from GAI9513's CR and OR", () => {
  it("takes every car blank of the deed from the two papers once a person confirms them", async () => {
    const { db, deps } = confirmBoth();
    expect(await confirmOrcr("cr-1", { values: cr, asPrinted: [], copy: "original" }, "user-2", deps)).toEqual({ ok: true });
    expect(await confirmOrcr("or-1", { values: or, asPrinted: [], copy: "original" }, "user-2", deps)).toEqual({ ok: true });
    const unit = db.tables.docs_units[0];
    expect(unit).toMatchObject({ engine_no: "YD25796519T", chassis_no: "MNTCC4D23Z0040685", color: "BRILLIANT SILVER", body_type: "PICK-UP", fuel: "DIESEL", reg_owner_name: "VIRGINIA C VICTOR" });
    const deed = deedOf(unit);
    expect(deed).toMatchObject({ motor_no: "YD25796519T", serial_no: "MNTCC4D23Z0040685", color: "BRILLIANT SILVER", plate_no: "GAI9513" });
    // the model the record already had is kept (never overwritten by itself): the deed says it until someone presses "Use the paper's value"
    expect(deed.make_type).toBe("2019 NISSAN NAVARA VL 4X4 PICK-UP");
    const laid = deedLayout(deed);
    expect(laid.missing).toEqual([]);
    expect(laid.tooLong).toEqual([]);
  });

  it("prints the CR's model once the paper's value is used", async () => {
    const { db, deps } = confirmBoth();
    await confirmOrcr("cr-1", { values: cr, asPrinted: [], copy: "original" }, "user-2", deps);
    await applyPaperValue("cr-1", "series", "user-2", { admin: db.admin });
    expect(deedOf(db.tables.docs_units[0]).make_type).toBe("2019 NISSAN NAVARA 2.5-L PICK-UP");
  });

  it("has no color without the OR: the CR's color is not read", async () => {
    const { db, deps } = confirmBoth();
    await confirmOrcr("cr-1", { values: cr, asPrinted: [], copy: "original" }, "user-2", deps);
    expect(deedLayout(deedOf(db.tables.docs_units[0])).missing).toEqual(["color"]);
  });

  it("prints the year in full", () => {
    const now = new Date("2026-12-16");
    expect([fullYear("19", now), fullYear("27", now), fullYear("98", now), fullYear("2019", now), fullYear(null, now)]).toEqual(["2019", "2027", "1998", "2019", ""]);
  });
});
