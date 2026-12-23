import { describe, expect, it, vi } from "vitest";
import { checkAnswers, cleanWho, payeeOf, SELLER_KEYS, sellerWarnings, soldBy, withAnswers } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerLinkFor, sellerSecret, sellerToken, SELLER_LINK_DAYS } from "@/lib/docs/seller-link";
import { saveSeller, saveSellerAnswers } from "@/lib/docs/seller-server";
import { fakeDb } from "./fake-db";
import { signFileToken } from "@/lib/docs/signed-url";

describe("the seller's link (18 Dec 2026)", () => {
  it("shows the seller every box but the name", () => {
    expect(SELLER_KEYS).toEqual(["address", "idType", "idNo", "idExpiry", "contact", "email"]);
  });
  it("keeps only the asked boxes the seller filled, checked like the Seller card", () => {
    expect(checkAnswers(["email"], { email: "A@B.COM", address: "SNEAKED IN" })).toEqual({ ok: true, value: { email: "a@b.com" } });
    expect(checkAnswers(["email"], { email: "" }).ok).toBe(false);
    expect(checkAnswers(["email"], { email: "not an email" }).ok).toBe(false);
    expect(checkAnswers(["email"], "junk").ok).toBe(false);
  });
  it("opens one car for 7 days, and nothing with another link or secret", () => {
    const now = Date.UTC(2026, 11, 18);
    const t = sellerToken("ABC 1234", "s3cret", now);
    expect(plateOfSellerToken(t, "s3cret", now + 1000)).toBe("ABC1234");
    expect(plateOfSellerToken(t, "s3cret", now + SELLER_LINK_DAYS * 86_400_000 + 1)).toBeNull();
    expect(plateOfSellerToken(t, "other", now)).toBeNull();
    expect(plateOfSellerToken(signFileToken("abc-file-id", "s3cret", now), "s3cret", now)).toBeNull();
    expect(plateOfSellerToken(t + "x", "s3cret", now)).toBeNull();
  });
});

describe("the seller's neutral address", () => {
  it("serves only the seller's page there, and lets the seller in without a login", async () => {
    const { neutralHostBlocks, sessionNotRequired } = await import("@/proxy");
    expect(neutralHostBlocks("car-details-form.vercel.app", "/login")).toBe(true);
    expect(neutralHostBlocks("car-details-form.vercel.app", "/")).toBe(true);
    expect(neutralHostBlocks("CAR-DETAILS-FORM.vercel.app:443", "/f/abc")).toBe(false);
    expect(neutralHostBlocks("gold-aces-inventory-zl3e.vercel.app", "/login")).toBe(false);
    expect(sessionNotRequired("/f/abc")).toBe(true);
  });
});

describe("the OR/CR check on Add a car (18 Dec 2026)", () => {
  it("holds only with the required boxes filled, and keeps a value as printed when told", async () => {
    const { checkOrcrInput } = await import("@/lib/docs/ocr/fields");
    expect(Object.keys(checkOrcrInput("or", {}, []).fields).sort()).toEqual(["color", "ownerName", "plate", "validUntil", "yearModel"]);
    const ok = checkOrcrInput("or", { plate: "NKF 4771", color: "red", yearModel: "2019", ownerName: "Juan Cruz", validUntil: "2027-05-01" }, []);
    expect(ok.fields).toEqual({});
    expect(ok.values.plate).toBe("NKF4771");
    expect(checkOrcrInput("or", { plate: "NKF4771", color: "RED", yearModel: "19", ownerName: "JUAN", validUntil: "2027-05-01" }, ["yearModel"]).values.yearModel).toBe("19");
  });
});

describe("the seller's About-the-car answers", () => {
  it("keeps only what the seller filled, and no electric-car answer (removed 21 Dec 2026)", async () => {
    const { cleanAbout, withAbout } = await import("@/lib/docs/seller");
    const { EMPTY_DETAILS } = await import("@/lib/docs/details");
    expect(cleanAbout({ casaMaintained: "yes", casaWhere: " Toyota Cebu ", boughtFrom: "", wallCharger: "yes", spareKey: "no" })).toEqual({ casaMaintained: "yes", casaWhere: "Toyota Cebu" });
    expect(cleanAbout({ evType: "ev", wallCharger: "yes" })).toEqual({});
    const merged = withAbout({ ...EMPTY_DETAILS, ownerNo: "2", spareKey: "yes" }, { boughtFrom: "Honda Mandaue" });
    expect([merged.ownerNo, merged.spareKey, merged.boughtFrom]).toEqual(["2", "yes", "Honda Mandaue"]);
    expect(withAbout({ ...EMPTY_DETAILS, note: "minor scratch" }, { note: "new tires" }).note).toBe("minor scratch | Seller: new tires");
  });
});

describe("who is selling (22 Dec 2026)", () => {
  it("keeps only yes and no, and warns Buying on a no", async () => {
    const { cleanWho } = await import("@/lib/docs/seller");
    expect(cleanWho({ isOwner: "yes", getsPayment: "maybe", other: "no" })).toEqual({ isOwner: "yes" });
    expect(cleanWho(null)).toEqual({});
    const seller = { name: "A", address: "", idType: "", idNo: "", idExpiry: "", contact: "09170000000", email: "a@b.com" };
    expect(sellerWarnings(seller, "2026-12-22", { isOwner: "yes", getsPayment: "yes" })).toEqual([]);
    expect(sellerWarnings(seller, "2026-12-22", { isOwner: "no", getsPayment: "no" })).toEqual(["The seller is not the owner of the car.", "Someone else receives the payment.", "No name yet for the person receiving the payment."]);
  });
  it("asks who receives the money when the seller is not the owner or is not the one paid, and drops the name otherwise", async () => {
    const { cleanWho, needsPayee } = await import("@/lib/docs/seller");
    expect([{}, { isOwner: "yes", getsPayment: "yes" }, { isOwner: "no", getsPayment: "yes" }, { isOwner: "yes", getsPayment: "no" }].map((w) => needsPayee(w as never))).toEqual([false, false, true, true]);
    expect(cleanWho({ isOwner: "no", payee: "  juan  dela cruz " })).toEqual({ isOwner: "no", payee: "JUAN DELA CRUZ" });
    expect(cleanWho({ isOwner: "yes", getsPayment: "yes", payee: "JUAN" })).toEqual({ isOwner: "yes", getsPayment: "yes" });
    const seller = { name: "A", address: "", idType: "", idNo: "", idExpiry: "", contact: "09170000000", email: "a@b.com" };
    expect(sellerWarnings(seller, "2026-12-22", { isOwner: "no", payee: "JUAN" })).toEqual(["The seller is not the owner of the car.", "The payment goes to JUAN."]);
  });
});

describe("whose name goes on the agreement and the receipt (23 Dec 2026)", () => {
  it("who receives the money, from the seller's form; the owner when it is them or nobody answered", () => {
    expect(payeeOf({ isOwner: "no", getsPayment: "yes", payee: "JUAN REYES" }, "MARIA REYES")).toBe("JUAN REYES"); // the son sells his mother's car and is paid
    expect(payeeOf({ isOwner: "no", getsPayment: "no", payee: "Maria  Reyes" }, "MARIA REYES")).toBeNull(); // the son sells, his mother is paid
    expect(payeeOf({ isOwner: "yes", getsPayment: "yes" }, "MARIA REYES")).toBeNull();
    expect(payeeOf({}, "MARIA REYES")).toBeNull();
  });
  it("the list of sellers names who sold it: the owner, or the son who sold it for his mother, paid or not", () => {
    expect(soldBy({}, "MARIA REYES")).toBe("MARIA REYES");
    expect(soldBy({ isOwner: "yes", getsPayment: "no", payee: "ANA CRUZ" }, "MARIA REYES")).toBe("MARIA REYES"); // the owner sells, someone else is paid
    expect(soldBy({ isOwner: "no", getsPayment: "yes", payee: "JUAN REYES" }, "MARIA REYES")).toBe("JUAN REYES");
    expect(soldBy({ isOwner: "no", getsPayment: "no", payee: "MARIA REYES", name: "JUAN REYES" }, "MARIA REYES")).toBe("JUAN REYES");
    expect(soldBy({ isOwner: "no", getsPayment: "no", payee: "MARIA REYES" }, "MARIA REYES")).toBe(""); // someone else, not named yet: never the owner
    expect(cleanWho({ isOwner: "no", getsPayment: "yes", payee: "Juan", name: "left over" })).toEqual({ isOwner: "no", getsPayment: "yes", payee: "JUAN" });
  });
});

describe("the seller's link key (19 Dec 2026)", () => {
  it("works without GrokBot: made from the Supabase key, or its own setting first", () => {
    vi.stubEnv("GROKBOT_CALLBACK_SECRET", ""); vi.stubEnv("SELLER_LINK_SECRET", ""); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    const key = sellerSecret();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("service-key");
    const link = sellerLinkFor("GAK 8375", true);
    expect(link.why).toBeNull();
    expect(plateOfSellerToken(link.url!.split("/f/")[1], key)).toBe("GAK8375");
    vi.stubEnv("SELLER_LINK_SECRET", "own");
    expect(sellerSecret()).toBe("own");
    vi.stubEnv("SELLER_LINK_SECRET", ""); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(sellerLinkFor("GAK8375", true).url).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("what the seller sent counts before it is saved (19 Dec 2026)", () => {
  it("fills the boxes, the open deed and the warnings, over the saved details", () => {
    const start = { name: "GERRYLITO BASA MARTINEZ", address: "OLD", idType: "", idNo: "", idExpiry: "", contact: "", email: "" };
    const shown = withAnswers(start, { contact: "09670938974", email: "a@b.com", idType: "NATIONAL ID", address: "" });
    expect(shown).toMatchObject({ name: "GERRYLITO BASA MARTINEZ", address: "OLD", idType: "NATIONAL ID", contact: "09670938974", email: "a@b.com" });
    expect(sellerWarnings(shown, "2026-12-19")).toEqual([]);
    expect(sellerWarnings(withAnswers(start, null), "2026-12-19")).toEqual(["No contact number for the seller yet.", "No email for the seller yet."]);
  });
});

describe("the seller's details save by themselves (22 Dec 2026)", () => {
  const car = () => fakeDb({ docs_units: [{ id: "u1", plate_no: "ZZT4821", archived_at: null, seller_email: "old@b.com", seller_id_no: "KEEP-1", seller_answers: null }] });
  it("puts what the seller sent on the car record at once, and nothing waits any more", async () => {
    const db = car();
    await saveSellerAnswers("ZZT4821", { contact: "0917 123 4567", email: "new@b.com", who: { isOwner: "no", getsPayment: "yes", payee: "JUAN CRUZ" } }, db.admin);
    expect(await saveSeller("ZZT4821", {}, null, db.admin)).toEqual({ ok: true });
    expect(db.tables.docs_units[0]).toMatchObject({ seller_contact: "0917 123 4567", seller_email: "new@b.com", seller_id_no: "KEEP-1", seller_is_owner: "no", seller_payee_name: "JUAN CRUZ", seller_answers: null });
  });
  it("saves only the box a person changed, and keeps it over what the seller sent", async () => {
    const db = car();
    await saveSellerAnswers("ZZT4821", { email: "seller@b.com", contact: "0917 123 4567" }, db.admin);
    await saveSeller("ZZT4821", { email: "Fixed@b.com" }, "user-1", db.admin);
    expect(db.tables.docs_units[0]).toMatchObject({ seller_email: "fixed@b.com", seller_contact: "0917 123 4567", seller_id_no: "KEEP-1" });
    await saveSeller("ZZT4821", { email: "" }, "user-1", db.admin);
    expect(db.tables.docs_units[0]).toMatchObject({ seller_email: null, seller_contact: "0917 123 4567" });
  });
  it("keeps who is selling as a person of Gold Aces set it, also when an answer is taken back", async () => {
    const db = car();
    await saveSeller("ZZT4821", {}, "user-1", db.admin, { isOwner: "no", getsPayment: "no", payee: "MARIA REYES", name: "JUAN REYES" });
    expect(db.tables.docs_units[0]).toMatchObject({ seller_is_owner: "no", seller_gets_payment: "no", seller_payee_name: "MARIA REYES", seller_name: "JUAN REYES", seller_email: "old@b.com" });
    await saveSeller("ZZT4821", { email: "new@b.com" }, "user-1", db.admin);
    expect(db.tables.docs_units[0]).toMatchObject({ seller_name: "JUAN REYES", seller_email: "new@b.com" });
    await saveSeller("ZZT4821", {}, "user-1", db.admin, { isOwner: "yes" });
    expect(db.tables.docs_units[0]).toMatchObject({ seller_is_owner: "yes", seller_gets_payment: null, seller_payee_name: null, seller_name: null });
  });
  it("saves nothing when a box is wrong", async () => {
    const db = car();
    expect((await saveSeller("ZZT4821", { email: "not an email" }, "user-1", db.admin)).ok).toBe(false);
    expect(db.tables.docs_units[0].seller_email).toBe("old@b.com");
  });
});
