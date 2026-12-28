import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { payeeOf, represented, sellerOf, sellerWarnings, type Seller } from "@/lib/docs/seller";
import { saveSeller } from "@/lib/docs/seller-server";
import { askedOnAddACar, checkNewUnit } from "@/lib/docsbible/add-unit";
import { stepOfField } from "@/lib/docsbible/add-steps";
import { AGREEMENT_PAGE, agreementLayout, type AgreementInput } from "@/lib/deed/agreement";
import { AR_PAGE, arLayout, type ArInput, type ArWidth } from "@/lib/deed/buying-ar";
import { deedLayout, type DeedInput } from "@/lib/deed/layout";
import { sellerSheet } from "@/lib/deed/seller-sheet";
import { fakeDb } from "./fake-db";

// A car under a company (28 Dec 2026): the company stays as printed on the CR, and who signs for it is named beside it on the papers.
const ABC = "ABC PREMIER TRADING CORPORATION", JUAN = "JUAN MIGUEL SANTOS DELA CRUZ", MARIA = "MARIA REYES";
const seller: Seller = { name: ABC, address: "12 MANGO ST, LAHUG, CEBU CITY", idType: "DRIVER'S LICENSE", idNo: "G01-12-345678", idExpiry: "2030-05-10", contact: "0917 123 4567", email: "a@b.com" };
const car = { make_type: "2019 TOYOTA VIOS 1.3 E SEDAN", motor_no: "2NR1234567", serial_no: "MHFBT9F30K1234567", color: "RED", plate_no: "GAI 9513" };

describe("the representative's name", () => {
  it("is asked on Add a car only when the car is under a company", () => {
    const rest = { owner_no: "1", buying_payment: "paid" };
    expect(askedOnAddACar("clean", rest)).toEqual({});
    for (const held of ["company", "company_encumbered"]) {
      expect(Object.keys(askedOnAddACar(held, rest))).toEqual(["company_rep_name"]);
      expect(askedOnAddACar(held, { ...rest, company_rep_name: JUAN })).toEqual({});
    }
    expect(stepOfField("company_rep_name")).toBe(3);
  });
  it("is saved in capitals, and left out for every other car", () => {
    const base = { make: "TOYOTA", model_variant: "VIOS", year_model: "2019", color: "RED", body_type: "SEDAN" };
    const one = checkNewUnit({ ...base, company_rep_name: "juan cruz" }, "2026-12-28"), none = checkNewUnit(base, "2026-12-28");
    expect(one.ok && one.fields.company_rep_name).toBe("JUAN CRUZ");
    expect(none.ok && "company_rep_name" in none.fields).toBe(false);
  });
  it("is changed on the Seller card without touching the company's name", async () => {
    const db = fakeDb({ docs_units: [{ id: "u1", plate_no: "ZZT4821", archived_at: null, reg_owner_name: ABC }] });
    expect(await saveSeller("ZZT4821", {}, "user-1", db.admin, undefined, undefined, " juan  cruz ")).toEqual({ ok: true });
    expect(db.tables.docs_units[0]).toMatchObject({ reg_owner_name: ABC, company_rep_name: "JUAN CRUZ" });
    await saveSeller("ZZT4821", { contact: "0917 123 4567" }, "user-1", db.admin);
    expect(db.tables.docs_units[0]).toMatchObject({ company_rep_name: "JUAN CRUZ" });
  });
  it("is warned about when a company has none yet", () => {
    expect(sellerWarnings(seller, "2026-12-28", {}, null, "")).toEqual(["No name yet for who signs for the company."]);
    expect(sellerWarnings(seller, "2026-12-28", {}, null, JUAN)).toEqual([]);
  });
  it("paid to the representative is paid to the company; paid to anyone else names them", () => {
    expect(payeeOf({ isOwner: "no", getsPayment: "yes", payee: "JUAN DELA CRUZ" }, ABC, JUAN)).toBeNull();
    expect(payeeOf({ isOwner: "no", getsPayment: "no", payee: MARIA }, ABC, JUAN)).toBe(MARIA);
    expect(payeeOf({ isOwner: "no", getsPayment: "yes", payee: MARIA }, ABC)).toBe(MARIA);
  });
  it("gives the company their ID, never their home address", () => {
    const id = { type: "representative_id", detection: { type: "government_id" as const, confidence: 1, documentNumber: "G01", idType: "UMID", address: "HOME ST" } };
    expect(sellerOf({ reg_owner_name: ABC }, [id], "company")).toMatchObject({ name: ABC, idNo: "G01", address: "" });
  });
});

describe("the papers of a company, in the real fonts", async () => {
  const doc = await PDFDocument.create();
  const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
  const w: ArWidth = (t, s, font) => f[font].widthOfTextAtSize(t, s);
  it("the deed names the company, then who signs for it, and waits for that name", () => {
    const d: DeedInput = { place: "", vendor_name: ABC, vendor_rep: JUAN, vendor_address: seller.address, vendor_cei: "UMID No. 1", vendee_name: "PEDRO REYES", vendee_address: "CEBU", vendee_cei: "UMID No. 2", price: "500,000", ...car };
    const real = (t: string, s: number) => f.serifBold.widthOfTextAtSize(t, s), L = deedLayout(d, real, ["place"]);
    const at = (t: string) => L.texts.filter((x) => x.t === t).map((x) => x.y);
    expect([L.missing, L.tooLong]).toEqual([[], []]);
    expect(at(`${ABC},`)).toHaveLength(2);
    expect(at(`REP. BY ${JUAN}`)).toHaveLength(2);
    expect(Math.min(...at(`${ABC},`))).toBeLessThan(Math.min(...at(`REP. BY ${JUAN}`)));
    expect(deedLayout({ ...d, vendor_rep: "" }, real, ["place"]).missing).toEqual(["vendor_rep"]);
    expect(deedLayout({ ...d, vendor_rep: undefined }, real, ["place"]).texts.filter((x) => x.t === ABC)).toHaveLength(2);
  });
  it("the acknowledgment receipt names both and stays on the page", () => {
    const d: ArInput = { received_by: represented(ABC, JUAN), amount: "1,277,500", method: "Cheque", from: "GOLD ACES CAR DISPLAY CENTER", paying_for: "initial payment", ...car, date: "2026-12-28", place: "Mandaue City, Cebu", breakdown: "Agreed price 700,000.00", total: "700,000.00" };
    expect(d.received_by).toBe(`${ABC}, REPRESENTED BY ${JUAN}`);
    const L = arLayout(d, w);
    expect(L.dropped).toBe(0);
    for (const o of L.ops) expect("t" in o ? o.y : o.y1).toBeLessThan(AR_PAGE.height - 10);
  });
  it("the agreement names the company, and its representative signs", () => {
    const d: AgreementInput = { seller_name: ABC, seller_rep: JUAN, seller_status: "", seller_address: seller.address, buyer_name: "", buyer_status: "", buyer_address: "", reservation: "50,000", price: "1,277,500", balance: "", office: "", ...car, date: "2026-12-28", place: "Mandaue City, Cebu", papers: [] };
    const { ops, tooLong } = agreementLayout(d, w), t = ops.flatMap((o) => ("t" in o ? [o.t] : []));
    expect(tooLong).toEqual([]);
    expect([t.filter((x) => x === `${ABC},`).length, t.filter((x) => x === `REP. BY ${JUAN}`).length, t.filter((x) => x === ABC).length, t.filter((x) => x === JUAN).length]).toEqual([1, 1, 1, 2]);
    for (const o of ops) expect("t" in o ? o.x + w(o.t, o.size, o.font) : o.x2).toBeLessThanOrEqual(AGREEMENT_PAGE.width - 36);
  });
  it("the seller's sheet names both", () => {
    expect(sellerSheet(seller, car, null, JUAN).sections[0].rows.slice(0, 3)).toEqual([["Company", ABC], ["Represented by", JUAN], ["Address", seller.address]]);
  });
});
