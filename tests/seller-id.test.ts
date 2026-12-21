import { describe, expect, it } from "vitest";
import { datesIn, idExpires, nameOnCard, readSellerId } from "@/lib/docs/seller-id";

describe("reading the seller's ID", () => {
  it("knows a driver's license, its number and its expiry (the latest date)", () => {
    const r = readSellerId(["REPUBLIC OF THE PHILIPPINES", "LAND TRANSPORTATION OFFICE", "DRIVER'S LICENSE", "DELA CRUZ, JUAN PEREZ", "1985/03/14", "N01-12-345678", "Expiration Date 2031/03/14"], "JUAN P DELA CRUZ");
    expect(r).toEqual({ idType: "Driver's license", idNo: "N01-12-345678", expiry: "2031-03-14", nameMatches: true });
  });
  it("knows a PhilSys ID, which has no expiry", () => {
    const r = readSellerId(["PAMBANSANG PAGKAKAKILANLAN", "Philippine Identification Card", "1234-5678-9012-3456", "SANTOS", "MARIA", "JANUARY 02, 1990"], "PEDRO REYES");
    expect(r).toEqual({ idType: "PhilSys ID / ePhilID", idNo: "1234-5678-9012-3456", expiry: null, nameMatches: false });
  });
  it("tells a UMID from an SSS card", () => {
    expect(readSellerId(["SOCIAL SECURITY SYSTEM", "UNIFIED MULTI-PURPOSE ID", "CRN-0111-2345678-9"]).idType).toBe("UMID");
    expect(readSellerId(["SOCIAL SECURITY SYSTEM", "SS No. 34-1234567-8"])).toMatchObject({ idType: "SSS Digitized ID", idNo: "34-1234567-8", nameMatches: null });
  });
  it("reads a passport's dates written with the month in words", () => {
    expect(datesIn("14 MAR 1985\n02 FEB/FEB 2024\n01 FEB/FEB 2034")).toEqual(["1985-03-14", "2024-02-02", "2034-02-01"]);
    expect(readSellerId(["PASAPORTE PASSPORT", "P1234567A", "14 MAR 1985", "01 FEB 2034"]).expiry).toBe("2034-02-01");
  });
  it("gives nothing for a card it does not know", () => {
    expect(readSellerId(["BARANGAY CLEARANCE"])).toEqual({ idType: null, idNo: null, expiry: null, nameMatches: null });
  });
  it("matches the owner's whole words only", () => {
    expect(nameOnCard("CRUZANA, JUANITO", "JUAN CRUZ")).toBe(false);
    expect(idExpires("UMID")).toBe(false);
    expect(idExpires("Others")).toBe(true);
  });
});
