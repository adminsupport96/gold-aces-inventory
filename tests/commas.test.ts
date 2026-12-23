import { describe, expect, it } from "vitest";
import { commas } from "@/lib/rules/commas";
import { checkMileage } from "@/lib/cars/standards";

describe("commas while typing", () => {
  it("groups the thousands, also half typed", () => {
    const cases: [string, string][] = [["", ""], ["1", "1"], ["1000", "1,000"], ["1,0000", "10,000"], ["1000000", "1,000,000"], ["1250.", "1,250."], ["1250000.5", "1,250,000.5"], ["12.345", "12.34"], [".5", "0.5"], ["007", "7"], ["₱ 458000", "458,000"]];
    for (const [a, b] of cases) expect(commas(a)).toBe(b);
    expect(commas("458000.75", 0)).toBe("458,000");
  });
  it("leaves words alone, and a mileage with commas still saves", () => {
    expect([commas("45K"), commas("to follow")]).toEqual(["45K", "to follow"]);
    expect(checkMileage(commas("45000", 0))).toMatchObject({ ok: true, value: "45,000 KM" });
  });
});
