import { describe, expect, it } from "vitest";
import { BUYER_HEADER, buyerRows, SELLER_HEADER, sellerRows } from "@/lib/clients/sheet";

describe("the clients sheet", () => {
  it("puts each buyer on one row under the header, as the database has them", () => {
    const rows = buyerRows([{ id: "b1", fullName: "JUAN DELA CRUZ", mobile: "09171234567", email: "juan@gmail.com", address: "CEBU CITY", birthday: "1990-01-02", idType: "Passport", idNo: "P1234567A", promoOk: true, sold: { on: "2026-12-21", cars: [{ plate: "ABC1234", year: "19", model: "TOYOTA VIOS" }, { plate: "NEW2222", year: "20", model: "KIA RIO" }] }, createdAt: "2026-12-20T03:00:00Z", createdBy: "u1", createdByName: "Ana", deals: [{ id: "d1", dealNo: "GA-0001", on: "2026-12-20" }, { id: "d2", dealNo: "GA-0002", on: "2026-12-21" }] }]);
    expect(rows[0]).toEqual(BUYER_HEADER);
    expect(rows[1]).toEqual(["2026-12-21", "ABC1234, NEW2222", "19, 20", "TOYOTA VIOS, KIA RIO", "JUAN DELA CRUZ", "09171234567", "juan@gmail.com", "CEBU CITY", "1990-01-02", "Passport", "P1234567A", "YES", "2026-12-20", "Ana", "GA-0001, GA-0002"]);
    expect(rows[1]).toHaveLength(BUYER_HEADER.length);
  });
  it("puts each car's seller on one row, blanks where nothing was saved", () => {
    const rows = sellerRows([{ plate: "NKF4771", car: "19 TOYOTA VIOS", year: "19", model: "TOYOTA VIOS", name: "JUAN REYES", owner: "PEDRO REYES", address: null, idType: "UMID", idNo: "0111-2345678-9", idExpiry: null, contact: null, email: null, arrived: "2026-12-18" }]);
    expect(rows[0]).toEqual(SELLER_HEADER);
    expect(rows[1]).toEqual(["2026-12-18", "NKF4771", "19", "TOYOTA VIOS", "JUAN REYES", "PEDRO REYES", "", "UMID", "0111-2345678-9", "", "", "", "2026-12-18"]);
  });
});
