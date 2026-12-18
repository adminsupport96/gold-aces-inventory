import { describe, expect, it } from "vitest";
import { askedKeys, checkAnswers, type Seller } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerToken, SELLER_LINK_DAYS } from "@/lib/docs/seller-link";
import { signFileToken } from "@/lib/docs/signed-url";

const blank: Seller = { name: "JUAN", address: "", idType: "", idNo: "", idExpiry: "", contact: "", email: "" };

describe("the seller's link (18 Dec 2026)", () => {
  it("asks only the boxes still empty, and nothing once all are filled", () => {
    expect(askedKeys({ ...blank, address: "CEBU", idNo: "N01" })).toEqual(["idType", "idExpiry", "contact", "email"]);
    expect(askedKeys({ ...blank, address: "A", idType: "B", idNo: "C", idExpiry: "2030-01-01", contact: "09171234567", email: "a@b.com" })).toEqual([]);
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
