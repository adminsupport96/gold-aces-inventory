import { describe, expect, it } from "vitest";
import { BUYING_PAYMENTS } from "../src/lib/cars/buying-payment";
import { askedOnAddACar, checkNewUnit, yearModel } from "../src/lib/docsbible/add-unit";
import { ROLES, seesBuyingPrice } from "../src/lib/roles";

const base = { make: "toyota", model_variant: "vios 1.3 e", year_model: "2019", color: "white", body_type: "sedan" };

describe("the Add a car form", () => {
  it("keeps the year the way the sheet does: two digits", () => {
    expect(yearModel("2019")).toBe("19");
    expect(yearModel("19")).toBe("19");
    expect(yearModel("1999")).toBe("99");
    expect(yearModel("3019")).toBeNull();
    expect(yearModel("abc")).toBeNull();
  });
  it("needs the make, model, year, color and body type, and says which are missing", () => {
    const r = checkNewUnit({ make: "", model_variant: "", year_model: "", color: "" }, "2026-11-18");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual(["make", "model_variant", "year_model", "color", "body_type"]);
  });
  it("turns what was typed into the register's columns, in capitals like the sheet", () => {
    const r = checkNewUnit({ ...base, trans: "at", spare_key: "w/ spare key", mileage: "45t kms", reg_owner_name: " juan  dela cruz " }, "2026-11-18");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fields).toMatchObject({ make: "TOYOTA", model_variant: "VIOS 1.3 E", year_model: "19", color: "WHITE", trans: "AT", spare_key: "W/SPAREKEY", mileage: "45,000 KM", reg_owner_name: "JUAN DELA CRUZ", category: "NORMAL" });
  });
  it("keeps the seller's ID, and leaves its columns alone when none was given", () => {
    const r = checkNewUnit({ ...base, seller_id_type: "Driver's license", seller_id_no: " n01-12-345678 ", seller_id_expiry: "2031-03-14" }, "2026-11-18");
    expect(r.ok && r.fields).toMatchObject({ seller_id_type: "Driver's license", seller_id_no: "N01-12-345678", seller_id_expiry: "2031-03-14" });
    const none = checkNewUnit(base, "2026-11-18");
    expect(none.ok && none.fields).not.toHaveProperty("seller_id_type");
    expect(none.ok && none.fields).not.toHaveProperty("reg_owner_address"); // not sent: a CR checked later still fills it
    const addr = checkNewUnit({ ...base, reg_owner_address: " ibabao, cebu " }, "2026-11-18");
    expect(addr.ok && addr.fields.reg_owner_address).toBe("IBABAO, CEBU");
    expect(checkNewUnit({ ...base, seller_id_type: "UMID", seller_id_expiry: "soon" }, "2026-11-18").ok).toBe(false);
  });
  it("uses today as the arrival date unless one is typed, and refuses a made-up date", () => {
    const a = checkNewUnit(base, "2026-11-18"); expect(a.ok && a.fields.arrival_date).toBe("2026-11-18");
    const b = checkNewUnit({ ...base, arrival_date: "11/5/2026" }, "2026-11-18"); expect(b.ok && b.fields.arrival_date).toBe("2026-11-05");
    expect(checkNewUnit({ ...base, arrival_date: "7/102/2026" }, "2026-11-18").ok).toBe(false);
  });
  it("only accepts AT, MT or CVT for the transmission, and standard fuel, body type and mileage", () => {
    expect(checkNewUnit({ ...base, trans: "CVT" }, "2026-11-18").ok).toBe(true);
    expect(checkNewUnit({ ...base, trans: "CVTX" }, "2026-11-18").ok).toBe(false);
    expect(checkNewUnit({ ...base, fuel: "steam", mileage: "lots" }, "2026-11-18")).toMatchObject({ ok: false, errors: { fuel: expect.any(String), mileage: expect.any(String) } });
  });
  it("keeps the buying prices apart from the selling prices, in whole pesos", () => {
    const r = checkNewUnit({ ...base, buying_price: "₱450,000", buying_below_price: "PHP 430000" }, "2026-12-05");
    expect(r.ok && r.prices).toEqual({ buying_price: 450_000, buying_below_price: 430_000, buying_payment: null });
    expect(r.ok && Object.keys(r.fields)).not.toContain("list_price"); // the selling price is set in New cars to price, never here
    expect(checkNewUnit(base, "2026-12-05")).toMatchObject({ ok: true, prices: { buying_price: null, buying_below_price: null } });
    expect(checkNewUnit({ ...base, buying_price: "about 450k", buying_below_price: "0" }, "2026-12-05")).toMatchObject({ ok: false, errors: { buying_price: expect.any(String), buying_below_price: expect.any(String) } });
  });
});

describe("who sees the buying prices", () => {
  it("is the Admins and Buying only: never Sales, Online Marketing or Documentation", () => {
    expect(ROLES.filter(seesBuyingPrice)).toEqual(["super_admin", "admin", "buying"]);
  });
});

it("takes Gold Aces' buying sources, written any way", async () => {
  const { checkBuyingSource } = await import("@/lib/cars/standards");
  expect(checkBuyingSource("ga walk-in mandaue")).toEqual({ ok: true, value: "GA WALK IN MANDAUE" });
  expect(checkBuyingSource("FB Marketplace")).toEqual({ ok: true, value: "MARKETPLACE" });
  expect(checkBuyingSource("wbcc")).toEqual({ ok: true, value: "WBCC" });
  expect(checkBuyingSource("")).toEqual({ ok: true, value: null });
  expect(checkBuyingSource("DO").ok).toBe(false);
});

describe("Add a car: how Gold Aces buys it (15 Dec 2026)", () => {
  const base = { make: "Toyota", model_variant: "Vios", year_model: "2019", color: "White", body_type: "SEDAN" };
  it("keeps the seller's contact, the renewal date and the owner number", () => {
    const r = checkNewUnit({ ...base, seller_contact: "0917 123 4567", or_expiry: "05/31/2027", owner_no: "2" }, "2026-12-15");
    expect(r.ok && r.fields).toMatchObject({ seller_contact: "0917 123 4567", or_expiry: "2027-05-31", owner_no: "2" });
    const none = checkNewUnit(base, "2026-12-15");
    expect(none.ok && none.fields).toMatchObject({ seller_contact: null, or_expiry: null, owner_no: null });
  });
  it("refuses a contact that is not a number, a made-up renewal date and an owner that is not 1 to 9", () => {
    const r = checkNewUnit({ ...base, seller_contact: "call me", or_expiry: "2027-02-30", owner_no: "first" }, "2026-12-15");
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["or_expiry", "owner_no", "seller_contact"]);
  });
});

describe("Add a car: the seller's contact and email (16 Dec 2026)", () => {
  const base = { make: "Toyota", model_variant: "Vios", year_model: "2019", color: "White", body_type: "SEDAN" };
  it("keeps the email in small letters and refuses one without an @", () => {
    const r = checkNewUnit({ ...base, seller_email: " Juan@Gmail.com " }, "2026-12-17");
    expect(r.ok && r.fields).toMatchObject({ seller_email: "juan@gmail.com" });
    const bad = checkNewUnit({ ...base, seller_email: "juan" }, "2026-12-17");
    expect(!bad.ok && bad.errors).toEqual({ seller_email: "Type an email, like juan@gmail.com." });
    const none = checkNewUnit(base, "2026-12-17");
    expect(none.ok && none.fields).toMatchObject({ seller_email: null });
  });
  it("keeps what the seller was paid (in full, an initial payment, or only reserved), with the prices (22 Dec 2026)", () => {
    for (const [value] of BUYING_PAYMENTS) {
      const r = checkNewUnit({ ...base, buying_payment: value }, "2026-12-22");
      expect(r.ok && r.prices.buying_payment).toBe(value);
      expect(r.ok && "buying_payment" in r.fields).toBe(false); // never among the details every role gets back
    }
    expect(checkNewUnit({ ...base, buying_payment: "half" }, "2026-12-22")).toMatchObject({ ok: false, errors: { buying_payment: expect.any(String) } });
  });
  it("the form asks for how the car is held and the owner; the seller's contact and email are on the seller's form (19 Dec 2026)", () => {
    expect(askedOnAddACar("", {})).toEqual({
      bought_as: "Choose how the car is held: Regular, Encumbered, Company, or Company + financed.",
      owner_no: "Choose the owner: first, second, third or later.",
      buying_payment: "Choose what the seller was paid: Fully paid, Initial payment or Reserved.",
    });
    expect(askedOnAddACar("clean", { owner_no: "1", buying_payment: "reserved" })).toEqual({});
  });
});
