import { describe, expect, it } from "vitest";
import { newUnitText, toFixText, toFixUnits, waitingItems } from "@/lib/pricelist/handover-text";
import { sheetUnits } from "@/lib/pricelist/sheet-rows";

const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key", "COMPLETE DOCS?", "DOCS CHECK"]];
const row = (date: string, plate: string, p = "") => [date, "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", plate, "GAS", "", "", "", "", "", p];
const units = sheetUnits([...head, row("12/17/2026", "GAI1234"), row("12/16/2026", "ABC5678", "TO FIX"), row("12/18/2026", "XYZ9999", "to fix")], "2026 NEW UNITS");

describe("the handover messages (17 Dec 2026)", () => {
  it("a new unit names the car, the tab and row, and who does what", () => {
    const t = newUnitText(units[0]);
    expect(t).toContain("GAI1234");
    expect(t).toContain("19 TOYOTA VIOS RED");
    expect(t).toContain("2026 NEW UNITS row 3");
    expect(t).toMatch(/Docs officer: check the row/);
    expect(t).toMatch(/Marketing: add it to PRICELIST/);
  });
  it("TO FIX goes to Buying, for the units still marked so and not SOLD", () => {
    expect(toFixUnits(units, new Map([["XYZ9999", "SOLD"]])).map((u) => u.plate)).toEqual(["ABC5678"]);
    expect(toFixText(units[1])).toContain("ABC5678");
    expect(toFixText(units[1])).toContain("TO FIX");
  });
  it("the morning list holds only the units that arrived before today", () => {
    const items = waitingItems(units.map((u) => ({ ...u, reserved: false })), "2026-12-17");
    expect(items.map((i) => i.title)).toEqual([expect.stringContaining("ABC5678")]);
  });
});
