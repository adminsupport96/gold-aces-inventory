import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { analyze, checklist } from "@/lib/docs/analyze";
import { bothAddresses, bothNames, checkCo, coOwnerOf, ownersOnCr, sellerWarnings, vendorNames, type Seller } from "@/lib/docs/seller";
import { saveSeller } from "@/lib/docs/seller-server";
import { checkNewUnit } from "@/lib/docsbible/add-unit";
import { finishMarks } from "@/lib/docsbible/marks";
import { AGREEMENT_PAGE, agreementLayout, type AgreementInput } from "@/lib/deed/agreement";
import { AR_PAGE, arLayout, type ArInput, type ArWidth } from "@/lib/deed/buying-ar";
import { deedLayout, type DeedInput } from "@/lib/deed/layout";
import { sellerSheet } from "@/lib/deed/seller-sheet";
import { fakeDb } from "./fake-db";

// A car with two registered owners (28 Dec 2026): both are asked for the same details, and both names are on what the sellers sign.
const JUAN = "JUAN MIGUEL SANTOS DELA CRUZ", MARIA = "MARIA CRISTINA REYES DELA CRUZ";
const person = (name: string): Seller => ({ name, address: "12 MANGO ST, LAHUG, CEBU CITY", idType: "DRIVER'S LICENSE", idNo: "G01-12-345678", idExpiry: "2030-05-10", contact: "0917 123 4567", email: "a@b.com" });
const car = { make_type: "2019 TOYOTA VIOS 1.3 E SEDAN", motor_no: "2NR1234567", serial_no: "MHFBT9F30K1234567", color: "RED", plate_no: "GAI 9513" };

describe("the names on the papers", () => {
  it("one owner prints as before", () => {
    expect(vendorNames(JUAN, null)).toEqual([JUAN, ""]);
    expect(bothNames(JUAN, "")).toBe(JUAN);
  });
  it("two owners are both named, once each, also when the CR names both on one line", () => {
    expect(bothNames(JUAN, MARIA)).toBe(`${JUAN} AND ${MARIA}`);
    expect(vendorNames(`${JUAN} AND/OR ${MARIA}`, MARIA)).toEqual([JUAN, MARIA]);
    expect(vendorNames(`${MARIA} & ${JUAN}`, MARIA)).toEqual([JUAN, MARIA]);
    expect(vendorNames("DELA CRUZ, JUAN AND MARIA", "MARIA DELA CRUZ")).toEqual(["DELA CRUZ, JUAN AND MARIA", ""]);
  });
  it("a company, or a name with AND inside it, is one owner", () => {
    expect(ownersOnCr("CRUZ AND SONS TRADING")[1]).toBe("");
    expect(ownersOnCr("FERNANDO ORTIZ ANDRES")[1]).toBe("");
    expect(ownersOnCr(`${JUAN} OR ${MARIA}`)).toEqual([JUAN, MARIA]);
  });
  it("a shared address is written once", () => {
    expect(bothAddresses("CEBU", "CEBU")).toBe("CEBU");
    expect(bothAddresses("CEBU", "")).toBe("CEBU");
    expect(bothAddresses("CEBU", "MANDAUE")).toBe("CEBU AND MANDAUE");
  });
});

describe("the co-owner's details", () => {
  it("is there once named; what the seller sent wins", () => {
    expect(coOwnerOf({ co_owner_id_no: "X" })).toBeNull();
    expect(coOwnerOf({ co_owner_name: MARIA, co_owner_contact: "1" }, { contact: "0917 123 4567" })).toMatchObject({ name: MARIA, contact: "0917 123 4567", idNo: "" });
  });
  it("checks only the boxes given, and never blanks the name", () => {
    expect(checkCo({ name: " maria  cruz ", idNo: "g01" })).toEqual({ ok: true, value: { name: "MARIA CRUZ", idNo: "G01" } });
    expect(checkCo({ email: "" })).toEqual({ ok: true, value: { email: null } });
    expect(checkCo({ name: "", email: "bad" })).toMatchObject({ ok: false, errors: { name: expect.any(String), email: expect.any(String) } });
  });
  it("warns what is missing, and a CR that names two owners", () => {
    expect(sellerWarnings(person(JUAN), "2026-12-28", {}, { ...person(MARIA), contact: "", idExpiry: "2020-01-01" })).toEqual(["The co-owner's ID expired on 2020-01-01.", "No contact number for the co-owner yet."]);
    expect(sellerWarnings(person(`${JUAN} AND ${MARIA}`), "2026-12-28")).toEqual(["The CR names two owners: add the co-owner."]);
  });
  it("Add a car needs the name once a co-owner is added, and saves nothing for one owner", () => {
    const base = { make: "TOYOTA", model_variant: "VIOS", year_model: "2019", color: "RED", body_type: "SEDAN" };
    const one = checkNewUnit(base, "2026-12-28"), two = checkNewUnit({ ...base, co_owner_name: "maria cruz", co_owner_id_no: "g01", co_owner_id_expiry: "2031-03-14" }, "2026-12-28"), bad = checkNewUnit({ ...base, co_owner_name: "" }, "2026-12-28");
    expect(one.ok && Object.keys(one.fields).filter((k) => k.startsWith("co_"))).toEqual([]);
    expect(two.ok && two.fields).toMatchObject({ co_owner_name: "MARIA CRUZ", co_owner_id_no: "G01", co_owner_id_expiry: "2031-03-14" });
    expect(!bad.ok && Object.keys(bad.errors)).toEqual(["co_owner_name"]);
  });
  it("is saved with what the seller sent, corrected, and removed", async () => {
    const db = fakeDb({ docs_units: [{ id: "u1", plate_no: "ZZT4821", archived_at: null, seller_email: "old@b.com", seller_answers: { contact: "0917 123 4567", co: { name: MARIA, email: "m@b.com" } } }] });
    const row = () => db.tables.docs_units[0];
    expect(await saveSeller("ZZT4821", {}, null, db.admin)).toEqual({ ok: true });
    expect(row()).toMatchObject({ co_owner_name: MARIA, co_owner_email: "m@b.com", seller_contact: "0917 123 4567", seller_email: "old@b.com", seller_answers: null });
    await saveSeller("ZZT4821", {}, "user-1", db.admin, undefined, { idNo: "g01" });
    expect(row()).toMatchObject({ co_owner_name: MARIA, co_owner_id_no: "G01", co_owner_email: "m@b.com" });
    expect((await saveSeller("ZZT4821", {}, "user-1", db.admin, undefined, { email: "bad" })).ok).toBe(false);
    await saveSeller("ZZT4821", {}, "user-1", db.admin, undefined, null);
    expect(row()).toMatchObject({ co_owner_name: null, co_owner_id_no: null, co_owner_email: null, seller_email: "old@b.com" });
  });
});

describe("both IDs are needed", () => {
  const files = (...types: string[]) => analyze(types.map((t, i) => ({ id: `f${i}`, filename: "x", createdAt: `2026-12-28T00:00:0${i}Z`, detections: null, readStatus: "done" as const, manualTypes: [t] as never })), { plate: "GAI9513", caseType: null }, { buyerName: null, hasReceipt: false }).files;
  const missing = (co: boolean, ...types: string[]) => checklist("clean", files(...types), 1, co).missing.filter((m) => m.stage === "available").map((m) => m.key);
  const three = ["official_receipt", "certificate_of_registration", "owner_id"];
  it("the front and back of one owner's ID never count as the second owner's", () => {
    expect(missing(false, ...three)).toEqual([]);
    expect(missing(true, ...three, "owner_id")).toEqual(["co_owner_id"]);
    expect(missing(true, ...three, "co_owner_id")).toEqual([]);
  });
  it("the register's ID mark follows", () => {
    expect(finishMarks({ classification: "Clean" }, three, true).sellers_id).toBe("No");
    expect(finishMarks({ classification: "Clean" }, [...three, "co_owner_id"], true).sellers_id).toBe("Yes");
    expect(finishMarks({ classification: "Clean" }, three).sellers_id).toBe("Yes");
  });
});

describe("the papers with two owners, in the real fonts", async () => {
  const doc = await PDFDocument.create();
  const f = { serif: await doc.embedFont(StandardFonts.TimesRoman), serifBold: await doc.embedFont(StandardFonts.TimesRomanBold), sansBold: await doc.embedFont(StandardFonts.HelveticaBold), fill: await doc.embedFont(StandardFonts.Helvetica) };
  const w: ArWidth = (t, s, font) => f[font].widthOfTextAtSize(t, s);
  it("the deed names both, each with their own ID, and nothing is too long", () => {
    const d: DeedInput = { place: "", vendor_name: JUAN, vendor_address: person(JUAN).address, vendor_cei: "DRIVER'S LICENSE No. G01-12-345678, exp. 2030-05-10", vendor2_name: MARIA, vendor2_cei: "PASSPORT No. P1234567A, exp. 2031-01-02", vendee_name: "PEDRO REYES", vendee_address: "CEBU", vendee_cei: "UMID No. 1", price: "500,000", ...car };
    const L = deedLayout(d, (t, s) => f.serifBold.widthOfTextAtSize(t, s), ["place"]);
    const t = L.texts.map((x) => x.t);
    expect([L.missing, L.tooLong]).toEqual([[], []]);
    expect(t).toEqual(expect.arrayContaining([JUAN, `${MARIA} AND`, MARIA, "PASSPORT NO. P1234567A, EXP. 2031-01-02"]));
    expect(deedLayout({ ...d, vendor2_name: undefined, vendor2_cei: undefined }, undefined, ["place"]).missing).toEqual([]);
    expect(deedLayout({ ...d, vendor2_cei: "" }, undefined, ["place"]).missing).toEqual(["vendor2_cei"]);
  });
  it("the acknowledgment receipt says we, with a signature line each, on the page", () => {
    const d: ArInput = { received_by: `${JUAN} AND ${MARIA}`, amount: "1,277,500", method: "Cheque", from: "GOLD ACES CAR DISPLAY CENTER", paying_for: "initial payment", ...car, date: "2026-12-28", place: "Mandaue City, Cebu", breakdown: "Agreed price 700,000.00\nSOA payment 449,952.00\nRemaining balance 60,000.00", total: "700,000.00" };
    const two = arLayout(d, w, true), one = arLayout(d, w);
    const signed = (o: typeof one) => o.ops.filter((x) => "x1" in x && x.x2 - x.x1 === 182).length;
    expect([signed(one), signed(two)]).toEqual([2, 3]);
    expect(two.ops.some((o) => "t" in o && o.t === "we,")).toBe(true);
    expect(two.dropped).toBe(0);
    for (const o of two.ops) expect("t" in o ? o.y : o.y1).toBeLessThan(AR_PAGE.height - 24);
  });
  it("the agreement names both, with a signature line and a notary's row each", () => {
    const d: AgreementInput = { seller_name: JUAN, seller2_name: MARIA, seller_status: "", seller_address: person(JUAN).address, buyer_name: "", buyer_status: "", buyer_address: "", reservation: "50,000", price: "1,277,500", balance: "", office: "", ...car, date: "2026-12-28", place: "Mandaue City, Cebu", papers: [] };
    const { ops, tooLong } = agreementLayout(d, w), t = ops.flatMap((o) => ("t" in o ? [o.t] : []));
    expect(tooLong).toEqual([]);
    expect([t.filter((x) => x === JUAN).length, t.filter((x) => x.startsWith(MARIA)).length]).toEqual([3, 3]);
    for (const o of ops) expect("t" in o ? o.x + w(o.t, o.size, o.font) : o.x2).toBeLessThanOrEqual(AGREEMENT_PAGE.width - 36);
  });
  it("the seller's sheet lists the second owner", () => {
    expect(sellerSheet(person(JUAN), car, person(MARIA)).sections.map((s) => s.heading)).toEqual(["SELLER", "CO-OWNER", "VEHICLE"]);
  });
});
