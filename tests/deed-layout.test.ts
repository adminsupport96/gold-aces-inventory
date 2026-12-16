import { describe, expect, it } from "vitest";
import { deedLayout, deedValues, inFigures, inWords, parsePrice, roughWidth, type DeedInput } from "@/lib/deed/layout";

const full: DeedInput = {
  place: "Pasig City", vendor_name: "MAD Parking and Management Solutions Inc.", vendor_address: "#29 A San Rafael St., Kapitolyo, Pasig City", vendor_cei: "TIN 000-000-000",
  vendee_name: "Maria Reyes Garcia", vendee_address: "45 Sampaguita St., Banilad, Cebu City", vendee_cei: "PhilID PCN 0000-0000-0000-0000", price: "1,250,000.50",
  make_type: "2016 Toyota Vios 1.3 E Sedan", motor_no: "2NR-X000000", serial_no: "MR2B00000000000", color: "Silver Metallic", plate_no: "ABC 1234",
};

describe("deed of sale", () => {
  it("writes the price in words and figures, as the boss's filler does", () => {
    expect(inWords(500000)).toBe("FIVE HUNDRED THOUSAND PESOS");
    expect(inWords(1250000.5)).toBe("ONE MILLION TWO HUNDRED FIFTY THOUSAND PESOS AND 50/100");
    expect(inWords(21)).toBe("TWENTY-ONE PESOS");
    expect(inFigures(1250000.5)).toBe("PHP 1,250,000.50");
    expect(parsePrice("₱ 490,000")).toBe(490000);
    expect(parsePrice("")).toBeNull();
    expect(deedValues(full).price).toBe("ONE MILLION TWO HUNDRED FIFTY THOUSAND AND 50/100 (PHP 1,250,000.50)");
  });
  it("prints in capitals, the names again in the notary rows, and drops what Times cannot print", () => {
    const v = deedValues({ ...full, vendee_name: "José “Pepe” Cruz 😀" });
    expect(v.vendee_name).toBe('JOSÉ "PEPE" CRUZ');
    expect(v.ack_name_2).toBe(v.vendee_name);
    expect(v.ack_cei_1).toBe("TIN 000-000-000");
  });
  it("lists what is still blank and what is too long for its blank", () => {
    const ok = deedLayout(full);
    expect(ok.missing).toEqual([]);
    expect(ok.tooLong).toEqual([]);
    expect(ok.texts.some((t) => t.t === "ABC 1234")).toBe(true);
    const bad = deedLayout({ ...full, place: "", price: "abc", color: "A VERY LONG COLOUR NAME THAT CANNOT POSSIBLY FIT INSIDE THE SMALL BLANK OF THE FORM" });
    expect(bad.missing).toEqual(["place", "price"]);
    expect(bad.tooLong).toEqual(["color"]);
  });
});

describe("the seller's open deed (16 Dec 2026): the buyer, the price and the place stay blank", () => {
  const OPEN: (keyof DeedInput)[] = ["vendee_name", "vendee_address", "vendee_cei", "price", "place"];
  const open = { ...full, vendee_name: "", vendee_address: "", vendee_cei: "", price: "", place: "" };
  it("is not held back by the blanks it leaves open", () => {
    expect(deedLayout(open, roughWidth, OPEN).missing).toEqual([]);
    expect(deedLayout(open).missing.sort()).toEqual([...OPEN].sort());
  });
  it("prints nothing on the buyer's, the price's and the place's blanks", () => {
    const printed = deedLayout(open, roughWidth, OPEN).texts.map((t) => t.t);
    expect(printed).not.toContain(full.vendee_name.toUpperCase());
    expect(deedLayout(open, roughWidth, OPEN).fits.price).toBeUndefined();
  });
  it("still refuses an address too long for its blank", () => {
    expect(deedLayout({ ...open, vendor_address: "BLK 12 LOT 34 ".repeat(30) }, roughWidth, OPEN).tooLong).not.toEqual([]);
  });
});
