import { describe, expect, it } from "vitest";
import { buyerIdLine, checkBuyer, emptyBuyer, mobileOf, showMobile } from "@/lib/buyers/model";

const good = { ...emptyBuyer(), fullName: "  juan  dela cruz ", mobile: "+63 917 123 4567", email: "Juan@Gmail.com ", address: "12 Rizal St., Brgy. Tipolo, Mandaue City, Cebu", privacyOk: true };

describe("a buyer", () => {
  it("reads a mobile number however it is typed", () => {
    expect(["0917 123 4567", "+63 917 123 4567", "639171234567", "9171234567"].map(mobileOf)).toEqual(Array(4).fill("09171234567"));
    expect(mobileOf("1234")).toBeNull();
    expect(showMobile("09171234567")).toBe("0917 123 4567");
  });
  it("is cleaned: name in capitals, email in small letters, mobile as stored", () => {
    const r = checkBuyer(good, "2026-12-19");
    expect(r.ok && [r.value.fullName, r.value.email, r.value.mobile]).toEqual(["JUAN DELA CRUZ", "juan@gmail.com", "09171234567"]);
  });
  it("asks for what is missing: the whole name, mobile, email, address and the consent", () => {
    const r = checkBuyer({ ...emptyBuyer(), fullName: "Juan" }, "2026-12-19");
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["address", "email", "fullName", "mobile", "privacyOk"]);
  });
  it("needs both the ID's type and number, or neither; promotions are optional", () => {
    const r = checkBuyer({ ...good, idNo: "N01-23" }, "2026-12-19");
    expect(r.ok ? null : r.errors.idType).toBe("Which ID is it?");
    expect(checkBuyer({ ...good, promoOk: false }, "2026-12-19").ok).toBe(true);
    expect(checkBuyer({ ...good, birthday: "2030-01-01" }, "2026-12-19").ok).toBe(false);
    expect(buyerIdLine({ idType: "Driver's license", idNo: "N01-23" })).toBe("DRIVER'S LICENSE No. N01-23");
  });
});
