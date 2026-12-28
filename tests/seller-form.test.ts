import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type FakeDb } from "./fake-db";

// The seller's form filled in by Buying on Add a car (28 Dec 2026): kept the same way as the seller's own, but in the name of who typed it.
const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => (h.db as { admin: never }).admin }));
vi.mock("@/lib/clients/sheet", () => ({ refreshClientsSheet: vi.fn() }));
import { takeSellerAnswers } from "@/lib/docs/seller-form-server";

describe("the seller's form, filled in on Add a car", () => {
  let db: FakeDb;
  beforeEach(() => { h.db = db = fakeDb({ docs_units: [{ id: "u1", plate_no: "ZZT4821", archived_at: null, seller_email: "old@b.com", seller_answers: null }] }); });

  it("saves the boxes on the car, in the name of who typed them", async () => {
    expect(await takeSellerAnswers("ZZT4821", { contact: "0917 123 4567", email: "", who: { isOwner: "yes", getsPayment: "yes" } }, "user-1")).toEqual({ ok: true });
    expect(db.tables.docs_units[0]).toMatchObject({ seller_contact: "0917 123 4567", seller_email: "old@b.com", seller_is_owner: "yes", seller_answers: null, updated_by: "user-1", last_change_source: "app" });
    expect(db.log.some((l) => l.patch?.last_change_source === "seller link")).toBe(false);
  });
  it("still says the seller sent it when the link was used", async () => {
    await takeSellerAnswers("ZZT4821", { contact: "0917 123 4567" }, null);
    expect(db.tables.docs_units[0]).toMatchObject({ updated_by: null, last_change_source: "seller link" });
  });
  it("asks who is paid, saves nothing until it is said, and knows a car with no record", async () => {
    expect(await takeSellerAnswers("ZZT4821", { contact: "0917 123 4567", who: { isOwner: "yes", getsPayment: "no" } }, "user-1")).toMatchObject({ ok: false, errors: { payee: expect.any(String) } });
    expect(db.log).toEqual([]);
    expect(await takeSellerAnswers("NONE123", { contact: "0917 123 4567" }, "user-1")).toBeNull();
  });
});
