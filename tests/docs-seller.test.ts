import { describe, expect, it } from "vitest";
import { checkSeller, sellerOf, sellerStart, sellerWarnings, type Seller } from "@/lib/docs/seller";
import type { Detection } from "@/lib/docs/types";

const id = (d: Partial<Detection>): Detection => ({ type: "government_id", confidence: 0.9, ...d });
const blank: Seller = { name: "", address: "", idType: "", idNo: "", idExpiry: "", contact: "", email: "" };

describe("the seller on the open deed: the registered owner on the CR (16 Dec 2026)", () => {
  it("is blank with no checked CR and no ID", () => {
    expect(sellerOf({}, [], "clean")).toEqual(blank);
  });
  it("takes the ID line from the owner's ID, and the address from it when the CR gave none", () => {
    const s = sellerOf({ reg_owner_name: "DELA CRUZ, JUAN" }, [{ type: "owner_id", detection: id({ documentNumber: "G01-12-345678", idType: "DRIVER'S LICENSE", idExpiry: "2028-05-10", address: "LAHUG, CEBU CITY" }) }], "clean");
    expect(s).toMatchObject({ name: "DELA CRUZ, JUAN", address: "LAHUG, CEBU CITY", idType: "DRIVER'S LICENSE", idNo: "G01-12-345678", idExpiry: "2028-05-10" });
  });
  it("prefers the CR's address to the ID's, and a saved value to any reading", () => {
    const ids = [{ type: "owner_id", detection: id({ documentNumber: "G01", idType: "UMID", address: "FROM THE ID" }) }];
    expect(sellerOf({ reg_owner_address: "FROM THE CR" }, ids, "clean").address).toBe("FROM THE CR");
    expect(sellerOf({ seller_id_no: "SAVED-1", seller_id_type: "PASSPORT" }, ids, "clean")).toMatchObject({ idNo: "SAVED-1", idType: "PASSPORT" });
  });
  it("uses the representative's ID for a company car, never another person's", () => {
    const ids = [
      { type: "owner_id", detection: id({ documentNumber: "OWNER-1" }) },
      { type: "representative_id", detection: id({ documentNumber: "REP-1", idType: "UMID" }) },
      { type: "buyer_id", detection: id({ documentNumber: "BUYER-1" }) },
    ];
    expect(sellerOf({}, ids, "company").idNo).toBe("REP-1");
    expect(sellerOf({}, ids, "company_encumbered").idNo).toBe("REP-1");
    expect(sellerOf({}, ids, "clean").idNo).toBe("OWNER-1");
    expect(sellerOf({}, ids.slice(2), "clean").idNo).toBe("");
  });
  it("keeps the contact and the email saved on the car", () => {
    expect(sellerOf({ seller_contact: "0917 123 4567", seller_email: "juan@mail.com" }, [], "clean")).toMatchObject({ contact: "0917 123 4567", email: "juan@mail.com" });
  });
});

describe("the seller's warnings", () => {
  it("an expired ID is warned but nothing else changes", () => {
    expect(sellerWarnings({ ...blank, idExpiry: "2020-01-01", contact: "0917", email: "a@b" }, "2026-12-17")).toEqual(["The owner's ID expired on 2020-01-01."]);
    expect(sellerWarnings({ ...blank, idExpiry: "2026-12-17", contact: "0917", email: "a@b" }, "2026-12-17")).toEqual([]);
  });
  it("a missing contact or email is warned", () => {
    expect(sellerWarnings(blank, "2026-12-17")).toEqual(["No contact number for the seller yet.", "No email for the seller yet."]);
  });
});

describe("saving the seller's details", () => {
  it("checks the email, the contact, the expiry and the lengths", () => {
    const bad = checkSeller({ email: "juan", contact: "call me", idExpiry: "10/05/2028", address: "x".repeat(301) });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["address", "contact", "email", "idExpiry"]);
  });
  it("keeps what is typed in the car record's form: capitals, the email in small letters, a blank as nothing", () => {
    expect(checkSeller({ address: " 12 mango st ", idType: "driver's license", idNo: "g01-12", idExpiry: "2028-05-10", contact: "0917 123 4567", email: " Juan@Mail.com " }))
      .toEqual({ ok: true, value: { address: "12 MANGO ST", idType: "DRIVER'S LICENSE", idNo: "G01-12", idExpiry: "2028-05-10", contact: "0917 123 4567", email: "juan@mail.com" } });
    expect(checkSeller({ address: "", email: "" })).toEqual({ ok: true, value: { address: null, idType: null, idNo: null, idExpiry: null, contact: null, email: null } });
  });
});

describe("what the Seller card starts from (review, 17 Dec 2026)", () => {
  const reading = [{ type: "owner_id", detection: id({ documentNumber: "G01", idType: "UMID", address: "FROM THE ID", idExpiry: "2030-01-01" }) }];
  it("offers the ID's reading as unsaved until a person saves: the saved seller stays blank", () => {
    const { saved, start } = sellerStart({ reg_owner_name: "JUAN" }, reading, "clean");
    expect(saved).toMatchObject({ name: "JUAN", address: "", idNo: "", idType: "" });
    expect(start).toMatchObject({ name: "JUAN", address: "FROM THE ID", idNo: "G01", idType: "UMID", idExpiry: "2030-01-01" });
  });
  it("once the ID is saved, shows only what is saved: a box a person cleared stays cleared", () => {
    const { saved, start } = sellerStart({ seller_id_no: "G01", seller_id_type: "UMID" }, reading, "clean");
    expect(start).toEqual(saved);
    expect(start.address).toBe("");
  });
  it("counts the CR's checked address as saved", () => {
    expect(sellerStart({ reg_owner_address: "FROM THE CR" }, reading, "clean").saved.address).toBe("FROM THE CR");
  });
});
