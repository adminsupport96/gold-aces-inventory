import { describe, expect, it } from "vitest";
import { paymentsAgain } from "@/lib/deal/payments";
import { slotsOf, type ProofFile } from "@/lib/deal/proofs";
import { tradeInDetails } from "@/lib/deal/trade-in";

const file = (id: string, o: Partial<ProofFile>): ProofFile => ({ id, name: id, receiptId: null, paymentId: null, tag: null, signed: false, ...o });

describe("the photos of a receipt", () => {
  const receipt = { id: "r1", payout: 0, payments: [{ id: "p1", label: "Cash", amount: 100 }, { id: "p2", label: "GCash", amount: 200 }] };
  it("asks for each payment and the signed copy; a payout only when there is one", () => {
    expect(slotsOf(receipt, []).map((s) => [s.kind, s.label, s.files.length])).toEqual([["payment", "Cash", 0], ["payment", "GCash", 0], ["signed", "Receipt signed by the buyer", 0]]);
    expect(slotsOf({ ...receipt, payout: 5 }, []).map((s) => s.kind)).toEqual(["payment", "payment", "payout", "signed"]);
  });
  it("puts every photo in its own place, never another receipt's", () => {
    const files = [file("a", { receiptId: "r1", paymentId: "p2", tag: "Proof of payment" }), file("b", { receiptId: "r1", signed: true }), file("c", { receiptId: "r2", signed: true })];
    expect(slotsOf(receipt, files).map((s) => s.files.map((f) => f.id))).toEqual([[], ["a"], ["b"]]);
  });
  it("a changed unit shows the first receipt's proofs of the same money, but needs its own signed copy", () => {
    const files = [file("old", { receiptId: "r0", paymentId: "p0", tag: "Proof of payment" }), file("oldsigned", { receiptId: "r0", tag: "Signed receipt" })];
    expect(slotsOf(receipt, files, [{ id: "p0", label: "GCash", amount: 200 }]).map((s) => s.files.map((f) => f.id))).toEqual([[], ["old"], []]);
  });
});

describe("the payments carried to a changed unit", () => {
  const row = { type: "wallet" as const, name: "Bank transfer", amount: "290000.00", ref: "TT1", checkNo: "", bank: "", branch: "", currency: "USD", foreign: "5,000", rate: "58" };
  const saved = (method: string, label: string, amount: number) => ({ method, label, amount, reference: "R9", checkNo: null, bank: null, branch: null });
  it("adds the cash together and keeps the currency and the rate", () => {
    const r = paymentsAgain([{ amount: 30_000_00, snapshot: { cash: "30,000", methods: [] }, payments: [] }, { amount: 300_000_00, snapshot: { cash: "10,000", methods: [row] }, payments: [] }]);
    expect([Number(r.cash.replace(/,/g, "")), r.methods]).toEqual([40000, [row]]);
  });
  it("a receipt corrected after it was saved goes by its saved payments", () => {
    const r = paymentsAgain([{ amount: 25_000_00, snapshot: { cash: "30,000", methods: [] }, payments: [saved("cash", "Cash", 20_000_00), saved("wallet", "GCash", 5_000_00)] }]);
    expect(Number(r.cash.replace(/,/g, ""))).toBe(20000);
    expect(r.methods.map((m) => [m.type, m.name, Number(m.amount.replace(/,/g, "")), m.ref])).toEqual([["wallet", "GCash", 5000, "R9"]]);
  });
});

it("a traded-in car fills Add a car; its value only for who sees buying prices", () => {
  const ti = { year: "2019", unit: "Toyota Vios 1.3 E", plate: "ABC1234", mileage: "60,000", value: "300,000" };
  expect(tradeInDetails(ti, true)).toEqual({ year_model: "2019", make: "TOYOTA", model_variant: "Vios 1.3 E", mileage: "60,000", buying_price: "300,000" });
  expect(tradeInDetails({ ...ti, unit: "Owner jeep", mileage: "" }, false)).toEqual({ year_model: "2019", model_variant: "Owner jeep" });
});
