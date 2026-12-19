import { describe, expect, it } from "vitest";
import { amountLine, arLayout, breakdownStart, ordinal, type ArInput } from "@/lib/deed/buying-ar";

const base: ArInput = {
  received_by: "VIRGINIA C. VIDOR", amount: "640,000", method: "Cheque", from: "", paying_for: "partial payment & SOA payment",
  make_type: "2019 NISSAN NAVARA VL 4X4 AT", motor_no: "YD25790519T", serial_no: "MNTCC40237004685", color: "BRILLIANT SILVER", plate_no: "GAI 9513",
  date: "2026-12-04", place: "Mandaue City, Cebu", breakdown: "Agreed price 700,000.00\nSOA payment 449,952.00", total: "",
};
const texts = (d: ArInput) => arLayout(d).ops.flatMap((o) => ("t" in o ? [o.t] : []));

describe("the buying AR", () => {
  it("writes the amount in words and figures, with how it was paid", () => {
    expect(amountLine("640,000", "Cheque")).toBe("SIX HUNDRED FORTY THOUSAND PESOS ONLY (640,000.00) in Cheque");
    expect(amountLine("1,250,000", "Cheque")).toBe("ONE MILLION TWO HUNDRED FIFTY THOUSAND PESOS ONLY (1,250,000.00) in Cheque");
    expect(amountLine("1,250,000", "Cash")).toBe("ONE MILLION TWO HUNDRED FIFTY THOUSAND PESOS ONLY (1,250,000.00) in Cash");
    expect(amountLine("", "Cash")).toBe("");
    expect(breakdownStart(700000)).toBe("Agreed price 700,000.00");
  });
  it("writes the day as 1st, 2nd, 3rd, 4th, 11th, 22nd", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 22, 31].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "22nd", "31st"]);
  });
  it("prints every value on the page, inside the margins", () => {
    const t = texts(base).join(" ");
    for (const v of ["VIRGINIA", "VIDOR", "YD25790519T", "MNTCC40237004685", "BRILLIANT SILVER", "GAI 9513", "4th", "December", "2026", "Agreed price 700,000.00", "ACKNOWLEDGMENT RECEIPT", "TOTAL"]) expect(t).toContain(v);
    for (const o of arLayout(base).ops) if ("t" in o) { expect(o.x).toBeGreaterThanOrEqual(80); expect(o.y).toBeLessThan(792 - 20); }
  });
  it("leaves blank lines for what is empty, and says which breakdown lines do not fit", () => {
    const empty = arLayout({ ...base, received_by: "", amount: "", date: "" });
    expect(empty.ops.filter((o) => !("t" in o)).length).toBeGreaterThan(10);
    expect(arLayout({ ...base, breakdown: Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n") }).dropped).toBeGreaterThan(0);
    expect(arLayout(base).dropped).toBe(0);
  });
});
