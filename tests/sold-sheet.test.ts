import { describe, expect, it } from "vitest";
import { dayOf, EMPTY_SOLD_FILTER, filterSold, salesTab, soldRows } from "@/lib/sold/rows";
import { EMPTY_FILTER, filterCars, type CarRow } from "@/lib/cars/model";

// a made-up row in the sheet's columns A to AD
const row = (o: Record<number, string>) => Array.from({ length: 30 }, (_, i) => o[i] ?? "");
const TAB = [
  row({ 1: "GOAL: 80 OUT", 3: "UNIT", 10: "RESERVATION" }),
  row({ 1: "MARKETING", 2: "SALES", 7: "PLATE NUMBER", 26: "STATUS" }),
  row({ 0: "1", 1: "SAM", 2: "FAITH", 3: "19", 4: "hyundai", 5: "accent", 6: "AT", 7: "gav 2252", 8: "₱420,000.00", 9: "₱411,000.00", 10: "₱20,000.00", 11: "BDO", 12: "12/10", 16: "₱351,000.00", 18: "1/3", 19: "ASIALINK", 20: "₱300,000.00", 23: "₱0.00", 24: "Release Jan 3", 25: "FB ADS", 26: "SOLD", 27: "JUAN CRUZ", 28: "0917", 29: "DONE" }),
  row({ 0: "2", 3: "23", 4: "GEELY", 5: "COOLRAY", 7: "NII5204", 9: "₱571,000.00", 12: "1/18", 23: "₱551,000.00", 26: "RESERVATION" }),
  row({ 0: "3", 7: "" }), // a numbered line with no plate
  row({ 1: "WEBSITE", 2: "1", 3: "2.00%" }), // the source summary at the bottom
];

describe("the sold units sheet", () => {
  it("knows the monthly sales tabs and nothing else", () => {
    expect(salesTab("DEC 2026 SALES")).toEqual({ month: 12, year: 2026 });
    expect(salesTab("SEPT 2026 SALES")).toEqual({ month: 9, year: 2026 });
    expect(salesTab("JANUARY 2026 SALES")).toEqual({ month: 1, year: 2026 });
    expect(salesTab("DEC 2026")).toBeNull();
    expect(salesTab("100 GOAL")).toBeNull();
  });
  it("gives a month/day the tab's year, or the year before for a later month", () => {
    expect(dayOf("1/18", { month: 1, year: 2026 })).toBe("2026-01-18");
    expect(dayOf("12/10", { month: 1, year: 2026 })).toBe("2025-12-10");
    expect(dayOf("2.28", { month: 3, year: 2026 })).toBe("2026-02-28");
    expect(dayOf("2/1", { month: 1, year: 2026 })).toBe("2026-02-01"); // the month after: the same year
    expect(dayOf("Oct 1", { month: 10, year: 2026 })).toBeNull();
    expect(dayOf("2/30", { month: 3, year: 2026 })).toBeNull();
  });
  it("reads the numbered rows with a plate, in pesos, and leaves the headings and summary out", () => {
    const rows = soldRows("JANUARY 2026 SALES", TAB);
    expect(rows.map((r) => r.plate)).toEqual(["GAV2252", "NII5204"]);
    expect(rows[0]).toMatchObject({ month: "JANUARY 2026", monthKey: "2026-01", make: "HYUNDAI", model: "ACCENT", sellingPrice: 420000, agreedPrice: 411000, reservation: 20000, full: 351000, balance: 0, financingFirm: "ASIALINK", financing: 300000, reservedOn: "2025-12-10", fullPaidOn: "2026-01-03", status: "SOLD", buyer: "JUAN CRUZ", transfer: "DONE" });
    expect(rows[1]).toMatchObject({ status: "RESERVATION", balance: 551000, reservedOn: "2026-01-18" });
  });
  it("filters by status, month and a reservation date range", () => {
    const rows = soldRows("JANUARY 2026 SALES", TAB);
    expect(filterSold(rows, { ...EMPTY_SOLD_FILTER, status: ["SOLD"] }).map((r) => r.plate)).toEqual(["GAV2252"]);
    expect(filterSold(rows, { ...EMPTY_SOLD_FILTER, from: "2026-01-01" }).map((r) => r.plate)).toEqual(["NII5204"]);
    expect(filterSold(rows, { ...EMPTY_SOLD_FILTER, to: "2025-12-31" }).map((r) => r.plate)).toEqual(["GAV2252"]);
    expect(filterSold(rows, { ...EMPTY_SOLD_FILTER, month: "2026-02" })).toEqual([]);
    expect(filterSold(rows, { ...EMPTY_SOLD_FILTER, q: "juan" }).map((r) => r.plate)).toEqual(["GAV2252"]);
  });
});

describe("Car Inventory's date filter", () => {
  const car = (plate: string, arrived: string | null) => ({ plate, plateDisplay: plate, year: "", brand: "", make: "", color: "", mileage: "", trans: "", fuel: "", bodyType: "", price: null, originalPrice: null, repriced: false, target: null, arrived, daysInStock: null, remarks: "", reservedFor: [], reservedOn: null, encumbrance: "", location: "", repairStatus: "", spareKey: "", orExp: null, docsCode: "", availability: "available", sellable: true, toCebu: false }) as CarRow;
  const cars = [car("A1111", "2026-11-30"), car("B2222", "2026-12-04"), car("C3333", null)];
  it("keeps the cars that arrived in the range; a car with no date only when no date is asked", () => {
    expect(filterCars(cars, { ...EMPTY_FILTER, arrivedFrom: "2026-12-01" }).map((c) => c.plate)).toEqual(["B2222"]);
    expect(filterCars(cars, { ...EMPTY_FILTER, arrivedTo: "2026-11-30" }).map((c) => c.plate)).toEqual(["A1111"]);
    expect(filterCars(cars, EMPTY_FILTER)).toHaveLength(3);
  });
});
