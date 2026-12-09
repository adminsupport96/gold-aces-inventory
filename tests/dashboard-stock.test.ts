import { expect, it } from "vitest";
import { buildStockDashboard, lastMonths, type StockCar } from "@/lib/dashboard/stock";

const car = (plate: string, arrived: string | null, more: Partial<StockCar> = {}): StockCar =>
  ({ plate, name: `26 TOYOTA ${plate}`, arrived, state: "Onhand", inStock: true, source: null, body: "SEDAN/HATCHBACK", price: 500_000, bought: null, ...more });

it("counts the stock, this month's cars and the months from the car records", () => {
  const d = buildStockDashboard([
    car("A1", "2026-12-03", { bought: 400_000, source: "GA WALK IN SRP" }),
    car("A2", "2026-12-05", { state: "Reserved", source: "AGENT" }),
    car("B1", "2026-11-10", { state: "For repair", body: "VAN", price: null }),
    car("C1", "2026-08-01", { state: "Sold", inStock: false }),
    car("C2", "2026-08-02"),
  ], "2026-12-07", 60);
  expect(d.inStock).toBe(4);
  expect(d.byState).toEqual([{ state: "Onhand", cars: 2 }, { state: "Reserved", cars: 1 }, { state: "For repair", cars: 1 }]);
  expect(d.stockValue).toBe(1_500_000);
  expect(d.unpriced).toBe(1);
  expect(d.boughtThisMonth.map((c) => c.plate)).toEqual(["A2", "A1"]); // newest first
  expect(d.spentThisMonth).toBe(400_000);
  expect(d.months[0]).toEqual({ month: "2026-12", cars: 2, spent: 400_000, priced: 1, stillHere: 2 });
  expect(d.months.find((m) => m.month === "2026-08")).toMatchObject({ cars: 2, stillHere: 1 }); // the sold one was bought, and has left
  expect(d.sources).toEqual([{ source: "Not recorded", cars: 3 }, { source: "GA WALK IN SRP", cars: 1 }, { source: "AGENT", cars: 1 }]);
  expect(d.oldest[0]).toMatchObject({ plate: "C2", days: 127 });
  expect(d.over60).toBe(1);
  expect(d.bodies[0]).toEqual({ body: "SEDAN/HATCHBACK", byState: { Onhand: 2, Reserved: 1 }, total: 3 });
});

it("lists the last months across a new year", () => {
  expect(lastMonths("2027-02", 4)).toEqual(["2027-02", "2027-01", "2026-12", "2026-11"]);
});
