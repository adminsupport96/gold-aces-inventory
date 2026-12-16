import { describe, expect, it } from "vitest";
import { BLANK, sellerSheet } from "@/lib/deed/seller-sheet";
import type { Seller } from "@/lib/docs/seller";

const seller: Seller = { name: "DELA CRUZ, JUAN", address: "12 MANGO ST, LAHUG, CEBU CITY", idType: "DRIVER'S LICENSE", idNo: "G01-12-345678", idExpiry: "2028-05-10", contact: "0917 123 4567", email: "juan@gmail.com" };
const car = { make_type: "2019 TOYOTA VIOS 1.3 E SEDAN", motor_no: "2NR1234567", serial_no: "MHFBT9F30K1234567", color: "RED", plate_no: "GAI9513" };

describe("the seller's sheet: what goes on the deed, and nothing else (16 Dec 2026)", () => {
  it("lists the seller and the vehicle in the deed's order", () => {
    const s = sellerSheet(seller, car);
    expect(s.title).toBe("DETAILS FOR THE DEED OF SALE");
    expect(s.note).toBe("Please check that everything below is correct.");
    expect(s.sections.map((x) => [x.heading, x.rows.map((r) => r[0])])).toEqual([
      ["SELLER", ["Name", "Address", "ID", "Contact", "Email"]],
      ["VEHICLE", ["Make / Type", "Motor No.", "Serial No.", "Color", "Plate No."]],
    ]);
    expect(s.sections[0].rows[2][1]).toBe("DRIVER'S LICENSE No. G01-12-345678, exp. 2028-05-10");
  });
  it("prints a blank as a line the seller can see is empty", () => {
    const s = sellerSheet({ ...seller, address: "", idType: "", idNo: "", idExpiry: "" }, { ...car, motor_no: "" });
    expect(s.sections[0].rows[1][1]).toBe(BLANK);
    expect(s.sections[0].rows[2][1]).toBe(BLANK);
    expect(s.sections[1].rows[1][1]).toBe(BLANK);
  });
  it("never names the dealer, a buyer or a price", () => {
    const text = JSON.stringify(sellerSheet(seller, car)).toUpperCase();
    for (const word of ["GOLD", "ACES", "MAD", "DEALER", "BUYER", "VENDEE", "PRICE", "PESOS"]) expect(text).not.toContain(word);
  });
  it("names its file by the plate only", async () => {
    const { sellerSheetFileName } = await import("@/lib/deed/seller-sheet");
    expect(sellerSheetFileName("GAI9513")).toBe("Deed details GAI9513.pdf");
  });
});

describe("the seller's sheet as a PDF", () => {
  it("carries no producer, creator or author, and no company name, in its hidden properties", async () => {
    const { sellerSheetPdf } = await import("@/app/(app)/documents/[plate]/seller-sheet-pdf");
    const { PDFDocument } = await import("pdf-lib");
    const bytes = await sellerSheetPdf(sellerSheet(seller, car));
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.getTitle()).toBe("Deed details");
    expect([doc.getProducer(), doc.getCreator(), doc.getAuthor(), doc.getSubject(), doc.getKeywords()]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(Buffer.from(bytes).toString("latin1")).not.toMatch(/pdf-lib|gold|aces/i);
    expect(doc.getPageCount()).toBe(1);
  });
  it("fits a long address on more than one line", async () => {
    const { sellerSheetPdf } = await import("@/app/(app)/documents/[plate]/seller-sheet-pdf");
    await expect(sellerSheetPdf(sellerSheet({ ...seller, address: "BLK 12 LOT 34 ".repeat(20).trim() }, car))).resolves.toBeInstanceOf(Uint8Array);
  });
});
