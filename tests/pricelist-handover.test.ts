import { describe, expect, it } from "vitest";
import { docsCheckBadge, newUnitText, waitingItems } from "@/lib/pricelist/handover-text";
import { categoriesForRole } from "@/lib/notify/categories";
import { sheetUnits } from "@/lib/pricelist/sheet-rows";

const head = [[], ["Date Arrived", "Units", "YM", "MAKE", "COLOR", "ODO", "TRANS", "CONDUCTION", "PLATE #", "FUEL", "ORIGIN", "OWNER", "REMARKS", "w/ spare key", "COMPLETE DOCS?", "DOCS CHECK"]];
const row = (date: string, plate: string, p = "") => [date, "1", "19", "TOYOTA VIOS", "RED", "62", "AT", "", plate, "GAS", "", "", "", "", "", p];
const units = sheetUnits([...head, row("12/17/2026", "GAI1234"), row("12/16/2026", "ABC5678", "VALIDATED"), row("12/18/2026", "XYZ9999", "transferred")], "2026 NEW UNITS");

describe("the handover messages (17 Dec 2026)", () => {
  it("a new unit names the car, the tab and row, and who does what", () => {
    const t = newUnitText(units[0]);
    expect(t).toContain("GAI1234");
    expect(t).toContain("19 TOYOTA VIOS RED");
    expect(t).toContain("2026 NEW UNITS row 3");
    expect(t).toMatch(/Docs officer: check the row/);
    expect(t).toMatch(/Marketing: add it to PRICELIST/);
  });
  it("sends Buying no message about column P: its words are marks on the sheet only (the owner, 17 Dec 2026)", () => {
    expect(categoriesForRole("buying").map((c) => c.id)).not.toContain("unit_to_fix");
  });
  it("the morning list holds only the units that arrived before today", () => {
    const items = waitingItems(units.map((u) => ({ ...u, reserved: false })), "2026-12-17");
    expect(items.map((i) => i.title)).toEqual([expect.stringContaining("ABC5678")]);
  });
});

describe("the docs officer's column P words (FOR CHECKING, VALIDATED, TRANSFERRED: the owner's dropdown, 17 Dec 2026)", () => {
  it("shows each word on the To move list with its colour, and warns when TRANSFERRED but the plate is not on PRICELIST", () => {
    expect(docsCheckBadge("FOR CHECKING")).toEqual({ label: "For checking", tone: "amber" });
    expect(docsCheckBadge("VALIDATED")).toEqual({ label: "Validated", tone: "emerald" });
    expect(docsCheckBadge("TRANSFERRED")).toMatchObject({ label: "Transferred", tone: "red", note: expect.stringMatching(/not on PRICELIST/) });
    expect(docsCheckBadge("")).toEqual({ label: "Not marked", tone: "zinc" });
    expect(docsCheckBadge("SOMETHING ELSE")).toEqual({ label: "Something else", tone: "zinc" });
  });
});
