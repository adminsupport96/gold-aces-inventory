import { describe, expect, it } from "vitest";
import { A4, deedA4 } from "@/lib/deed/a4";
import type { DeedInput } from "@/lib/deed/layout";

const width = (t: string, s: number, b?: boolean) => t.length * s * (b ? 0.56 : 0.5);
const D: DeedInput = {
  place: "Cebu City", vendor_name: "Gold Aces Trading", vendor_address: "12 Osmeña Blvd, Cebu City", vendor_cei: "TIN 123-456-789",
  vendee_name: "Juan Dela Cruz", vendee_address: "45 Mango Ave, Cebu City", vendee_cei: "Driver's license N01-23-456789, 2030-01-01", price: "476000",
  make_type: "2019 Toyota Vios 1.3 E Sedan", motor_no: "2NR1234567", serial_no: "MR2BT9F30K1234567", color: "Silver", plate_no: "ABC1234",
};
const text = (r: ReturnType<typeof deedA4>) => r.lines.map((l) => l.t).join(" ");

describe("the deed of absolute sale on plain A4", () => {
  it("has the whole wording of the form and every detail, on one A4 page", () => {
    const r = deedA4(D, width);
    const all = text(r);
    for (const w of ["DEED OF ABSOLUTE SALE", "WITNESSETH:", "Philippine Currency", "free and clear from all", "IN WITNESS WHEREOF,", "SIGNED IN THE PRESENCE OF:", "ACKNOWLEDGEMENT", "Competent Evidence of Identity", "WITNESS MY HAND AND SEAL", "Doc. No."]) expect(all).toContain(w);
    for (const v of ["GOLD ACES TRADING", "JUAN DELA CRUZ", "CEBU CITY", "FOUR HUNDRED SEVENTY-SIX", "PHP 476,000.00", "2NR1234567", "MR2BT9F30K1234567", "SILVER", "ABC1234", "TIN 123-456-789"]) expect(all).toContain(v);
    expect(r.overflow).toBe(false);
    for (const l of r.lines) { expect(l.y).toBeLessThanOrEqual(A4.height - 30); expect(l.x + width(l.t, l.size, l.bold)).toBeLessThanOrEqual(A4.width - 40); }
  });
  it("prints the values in bold and the form's words in plain type", () => {
    const r = deedA4(D, width);
    expect(r.lines.find((l) => l.t.includes("JUAN"))?.bold).toBe(true);
    expect(r.lines.find((l) => l.t.includes("Philippine"))?.bold).toBeFalsy();
  });
  it("leaves the open deed's buyer, price and place as blank lines", () => {
    const r = deedA4(D, width, ["vendee_name", "vendee_address", "vendee_cei", "price", "place"]);
    const all = text(r);
    for (const v of ["JUAN", "MANGO", "476,000"]) expect(all).not.toContain(v);
    expect(all).toContain("GOLD ACES TRADING");
    expect(all).toMatch(/_{10,}/);
  });
  it("wraps a very long address and still fits the page", () => {
    const r = deedA4({ ...D, vendor_address: "Unit 12-B, ".repeat(25) + "Cebu City", vendee_name: "Juan Dela Cruz and Maria Clara Dela Cruz-Santos" }, width);
    expect(r.overflow).toBe(false);
    expect(text(r)).toContain("SANTOS");
  });
});

describe("punctuation after a detail", () => {
  it("sits against the detail, with no space before the comma", () => {
    const r = deedA4(D, width);
    const comma = r.lines.find((l) => l.t.startsWith(", of legal age"))!, name = r.lines.find((l) => l.t === "GOLD ACES TRADING")!;
    expect(comma.y).toBe(name.y);
    expect(comma.x).toBeCloseTo(name.x + width(name.t, name.size, true));
  });
});

describe("the signature names, measured with the real Times fonts", () => {
  it("wrap a long buyer's name inside its own column, never into the seller's", async () => {
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const doc = await PDFDocument.create();
    const reg = await doc.embedFont(StandardFonts.TimesRoman), bold = await doc.embedFont(StandardFonts.TimesRomanBold);
    const real = (t: string, s: number, b?: boolean) => (b ? bold : reg).widthOfTextAtSize(t, s);
    const r = deedA4({ ...D, vendee_name: "Juan Dela Cruz and Maria Clara Dela Cruz-Santos", vendor_name: "Gold Aces Trading Corporation" }, real);
    const vendeeLabel = r.lines.find((l) => l.t === "VENDEE")!;
    const block = r.lines.filter((l) => l.y >= vendeeLabel.y - 4 * vendeeLabel.size * 1.4 && l.y <= vendeeLabel.y);
    const middle = A4.width / 2;
    for (const l of block) {
      expect(l.x).toBeGreaterThanOrEqual(72 - 0.01);
      expect(l.x + real(l.t, l.size, l.bold)).toBeLessThanOrEqual(A4.width - 72 + 0.01);
      const left = l.x < middle - 1;
      if (left) expect(l.x + real(l.t, l.size, l.bold)).toBeLessThanOrEqual(middle + 0.01); // a left-column line ends before the middle
    }
    expect(block.map((l) => l.t).join(" ")).toContain("SANTOS");
    expect(r.overflow).toBe(false);
  });
});
