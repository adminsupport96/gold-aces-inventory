import { describe, expect, it } from "vitest";
import { totalsOf, missingFields, warningsFor } from "@/lib/deal/validate";
import { buildSubmitPayload } from "@/lib/deal/payload";
import { foreignText, isForeignLabel, methodDetail, pesosFor, rateLooksWrong, withPesos } from "@/lib/deal/payments";
import { DEFAULT_SETTINGS } from "@/lib/deal/settings";
import { formStateSchema } from "@/lib/deal/form-schema";
import type { FormState, MethodRow } from "@/lib/deal/types";

const row = (p: Partial<MethodRow>): MethodRow => ({ type: "wallet", name: "Bank transfer", amount: "", ref: "", checkNo: "", bank: "", branch: "", proofs: [], ...p });
const form = (methods: MethodRow[], cash = ""): FormState => ({
  receiptNo: "1", date: "2026-12-23", receivedFrom: "A", contact: "09171234567", address: "Cebu", kind: "partial", units: [{ makeType: "VIOS", plate: "ABC1234", color: "WHITE" }], price: "830,000", sale: "cash",
  institution: "", dp: "", fee: "", monthly: "", years: "", hasTi: false, ti: { year: "", unit: "", plate: "", mileage: "", value: "" }, hasLieu: false, lieuAmount: "", lieuUntil: "", dueMode: "date", dueDate: "2027-01-05", dueText: "",
  earlier: "", cash, cashProofs: [], methods, payout: "", payoutProofs: [], hasRem: false, remarks: "", soldBy: "", skipProofs: true, notes: [],
});

describe("foreign money", () => {
  it("turns it into whole pesos, exactly", () => {
    expect(pesosFor("5,000", "58")).toBe(290_000_00);
    expect(pesosFor("100,000", "0.38")).toBe(38_000_00);
    expect(pesosFor("100000", ".38")).toBe(38_000_00);
    expect(pesosFor("14310.34", "58")).toBe(830_000_00); // 829,999.72: the price can be settled
    expect(pesosFor("1,000,000", "0.041235")).toBe(41_235_00);
    for (const [a, r] of [["", "58"], ["5000", ""], ["5000", "0"], ["5000", "."], ["abc", "58"], ["-5", "58"], ["5000", "1.2.3"], ["9999999999", "999999"]]) expect(pesosFor(a, r)).toBeNull();
  });

  it("adds a split payment up and says each part's currency and rate", () => {
    const usd = withPesos(row({ name: "Foreign cash", currency: "USD", foreign: "5,000", rate: "58" })), yen = withPesos(row({ currency: "JPY", foreign: "100,000", rate: "0.38", ref: "TT99" }));
    const card = row({ name: "Card", amount: "100,000", bank: "BDO", ref: "123456" });
    const s = form([usd, yen, card], "200,000");
    expect(totalsOf(s).today).toBe(628_000_00);
    expect([foreignText(usd), methodDetail(yen), methodDetail(card)]).toEqual(["USD 5,000 at 58.00", "JPY 100,000 at 0.38 · TT99", "BDO · 123456"]);
    const pays = buildSubmitPayload(s, null).payments;
    expect(pays.map((p) => [p.label, p.amount])).toEqual([["Cash", "200000.00"], ["Foreign cash (USD 5,000 at 58.00)", "290000.00"], ["Bank transfer (JPY 100,000 at 0.38)", "38000.00"], ["Card", "100000.00"]]);
    expect(pays.map((p) => isForeignLabel(p.label))).toEqual([false, true, true, false]);
    expect(formStateSchema.parse(s).methods[0]).toMatchObject({ currency: "USD", foreign: "5,000", rate: "58" });
  });

  it("does not trust a peso amount sent with foreign money", () => {
    expect(withPesos(row({ currency: "USD", foreign: "100", rate: "58", amount: "999,999" })).amount).toBe("5800.00");
    expect(withPesos(row({ currency: "USD", foreign: "100", rate: "", amount: "999,999" })).amount).toBe("");
  });

  it("asks for a missing rate and warns about a slipped decimal", () => {
    const s = form([withPesos(row({ currency: "USD", foreign: "100", rate: "" }))], "1,000");
    expect(missingFields(s, totalsOf(s), DEFAULT_SETTINGS, { continuing: false }).map((m) => m.label)).toContain("Exchange rate of the USD");
    const bad = form([withPesos(row({ currency: "USD", foreign: "100", rate: "5.8" }))]);
    expect(rateLooksWrong(bad.methods[0])).toBe(true);
    expect(warningsFor(bad, totalsOf(bad), DEFAULT_SETTINGS).some((w) => /USD rate/.test(w.text))).toBe(true);
  });
});
