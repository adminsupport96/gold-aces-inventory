import { describe, expect, it } from "vitest";
import { cancelReasons, financingText, stillWaiting, type FinancingRow } from "@/lib/deal/financing";
import { answersFinancing, ROLES } from "@/lib/roles";
import { saleMoney, saleStatus } from "@/lib/sales/money";
import { unitStatusOf } from "@/lib/sync/targets";

const row = (over: Partial<FinancingRow> = {}): FinancingRow => ({ id: "d1", dealNo: "D1001", buyer: "Maria Santos", car: "2021 Honda City", plates: "ABC 1234", plateNos: ["ABC1234"], lender: "BDO", since: "2026-12-25", createdAt: "2026-12-25T03:00:00+00:00", tradeIn: "", ...over });

describe("financed sales waiting for an answer (28 Dec 2026)", () => {
  it("the Sales Manager and the Admins answer; nobody else", () => {
    expect(ROLES.filter(answersFinancing)).toEqual(["super_admin", "admin", "sales_manager"]);
  });
  it("leaves the list once the car is SOLD on the sold sheet or its releasing docs were asked for", () => {
    const none = new Set<string>(), no = new Map<string, string>();
    expect(stillWaiting([row()], none, no)).toHaveLength(1);
    expect(stillWaiting([row()], new Set(["ABC1234"]), no)).toEqual([]);
    expect(stillWaiting([row()], none, new Map([["ABC1234", "2026-12-27T01:00:00.123+00:00"]]))).toEqual([]);
    expect(stillWaiting([row()], none, new Map([["ABC1234", "2026-12-01T01:00:00+00:00"]]))).toHaveLength(1); // an earlier buyer's request
    expect(stillWaiting([row({ plateNos: ["ABC1234", "XYZ5678"] })], new Set(["ABC1234"]), no)).toHaveLength(1); // two cars: both must be sold
    expect(stillWaiting([row({ plateNos: [] })], none, no)).toHaveLength(1);
  });
  it("the morning message names the buyer first, and starts the day after the sale", () => {
    const text = financingText("2026-12-28", [row(), row({ id: "d2", buyer: "Juan Cruz", since: "2026-12-27" }), row({ id: "d3", buyer: "Ana Reyes", since: "2026-12-28" })], "https://x/reminders")!;
    expect(text).toContain("• Maria Santos · 2021 Honda City · ABC 1234\n  BDO · waiting 3 days");
    expect(text).toContain("Juan Cruz");
    expect(text).toContain("waiting 1 day\n");
    expect(text).not.toContain("Ana Reyes");
    expect(text).toContain("https://x/reminders");
    expect(financingText("2026-12-28", [row({ since: "2026-12-28" })], "https://x")).toBeNull();
  });
  it("approved is good as sold, also while the buyer still owes part of the down payment", () => {
    const deal = (over: Record<string, unknown>) => ({ status: "open", balance: 50000, due_date: null, sale_type: "financing", loan_status: "waiting", ...over }) as never;
    expect(unitStatusOf(deal({}), "2026-12-28")).toBe("Reserved");
    expect(unitStatusOf(deal({ balance: 0 }), "2026-12-28")).toBe("Reserved");
    expect(unitStatusOf(deal({ loan_status: "released" }), "2026-12-28")).toBe("Sold");
    expect(unitStatusOf(deal({ loan_status: "released", status: "cancelled" }), "2026-12-28")).toBe("Available");
    expect(unitStatusOf(deal({ sale_type: "cash", loan_status: "none" }), "2026-12-28")).toBe("Reserved");
  });
  it("an approved sale no longer shows as waiting for the lender on Deals", () => {
    const sale = { id: "s", plate: "ABC1234", carText: null, buyer: "Maria", sales: null, financing: "BDO", agreedPrice: 500000, soldOn: "2026-12-25", stage: null, payments: [] };
    expect(saleStatus(saleMoney({ ...sale, paymentStatus: "loan_released" }, 30), "2026-12-28")).toBe("settled");
  });
  it("offers Financing declined only for a financed sale", () => {
    expect(cancelReasons(true)).toEqual(["Financing declined", "Buyer backed out", "Other"]);
    expect(cancelReasons(false)).toEqual(["Buyer backed out", "Other"]);
  });
});
