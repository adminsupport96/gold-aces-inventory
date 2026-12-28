import { describe, expect, it } from "vitest";
import type { CarRow } from "@/lib/cars/model";
import { switchedOffModules } from "@/lib/features";
import { navGroups, roleModules, tabBarItems, type Role } from "@/lib/navigation";
import { byCompany, collectibles, isUncollected, rowKey, salesReport, totalOf, withoutLocation } from "@/lib/home/sales-manager";
import { soldRows } from "@/lib/sold/rows";

// made-up rows in the sold units sheet's columns A to AD
const row = (o: Record<number, string>) => Array.from({ length: 30 }, (_, i) => o[i] ?? "");
const sale = (no: number, sales: string, status: string, more: Record<number, string> = {}) => row({ 0: String(no), 2: sales, 3: "21", 4: "TOYOTA", 5: "VIOS", 7: `ZZT100${no}`, 9: "₱500,000.00", 12: "12/10", 26: status, ...more });
const DEC = soldRows("DEC 2026 SALES", [
  row({ 1: "MARKETING", 2: "SALES" }),
  sale(1, "JHAY-FAITH", "SOLD", { 18: "12/15", 19: "ASIALINK", 20: "₱400,000.00" }),
  sale(2, "JHAY", "SOLD", { 19: "GDFI", 20: "₱300,000.00" }),
  sale(3, "FAITH-JHAY-MAFFIE", "SOLD"),
  sale(4, "cloi", "RESERVATION", { 19: "ASIALINK", 20: "₱250,000.00" }),
  sale(5, "ALPHIE", "CANCELLED", { 19: "JACCS", 20: "₱100,000.00" }),
  sale(6, "MNGMNT", "SOLD"),
]);
const NOV = soldRows("NOV 2026 SALES", [sale(9, "CLOI", "SOLD", { 19: "SUN SAVINGS", 20: "₱200,000.00" })]);

describe("the Sales Manager's dashboard", () => {
  it("counts this month per agent, a shared sale split between them, as her tally does", () => {
    const r = salesReport([...DEC, ...NOV], "2026-12");
    const of = (n: string) => r.agents.find((a) => a.name === n)!;
    expect(r.agents.map((a) => a.name)).toEqual(["Jhay", "Faith", "Maffie", "Cloi", "Alphie", "Others"]);
    expect(of("Jhay").sold).toBeCloseTo(1 + 1 / 2 + 1 / 3);
    expect(of("Faith").sold).toBeCloseTo(1 / 2 + 1 / 3);
    expect(of("Cloi")).toMatchObject({ sold: 0, pending: 1 });
    expect(of("Alphie")).toMatchObject({ sold: 0, pending: 0 }); // cancelled
    expect([r.sold, r.pending]).toEqual([4, 1]);
    expect(r.agents.reduce((n, a) => n + a.sold, 0)).toBeCloseTo(r.sold);
    expect(r.units[0]).toMatchObject({ car: "2021 TOYOTA VIOS", price: 500000, on: "2026-12-15", agents: ["Jhay", "Faith"], sold: true });
  });
  it("shows the five agents and zeros in a month with no sales yet, and Others only when it has some", () => {
    const r = salesReport(DEC, "2027-01");
    expect(r.agents.map((a) => a.name)).toEqual(["Jhay", "Faith", "Maffie", "Cloi", "Alphie"]);
    expect([r.sold, r.pending, r.units.length]).toEqual([0, 0, 0]);
  });
  it("collects only the highlighted financing amounts, of any month, by company; a reserved car is listed but not owed yet", () => {
    const list = collectibles([...DEC, ...NOV], new Set([rowKey("2026-12", 2), rowKey("2026-12", 5), rowKey("2026-12", 6), rowKey("2026-11", 1), rowKey("2026-12", 40)]));
    expect(list.map((c) => [c.plate, c.company, c.amount, c.sold])).toEqual([["ZZT1001", "Asialink", 400000, true], ["ZZT1004", "Asialink", 250000, false], ["ZZT1009", "Sun Savings", 200000, true]]); // the cancelled one is out
    expect(totalOf(list)).toBe(600000);
    expect(byCompany(list)).toEqual([{ name: "Asialink", total: 400000 }, { name: "Sun Savings", total: 200000 }]);
    expect(collectibles(DEC, new Set([rowKey("2026-12", 3)]))[0].company).toBe("Global");
  });
  it("takes green and purple as not collected, and not a sold row's yellow, red, pink, blue or white", () => {
    const c = (hex: string) => ({ red: parseInt(hex.slice(0, 2), 16) / 255, green: parseInt(hex.slice(2, 4), 16) / 255, blue: parseInt(hex.slice(4), 16) / 255 });
    for (const g of ["00ff00", "d9ead3", "b6d7a8", "93c47d", "b4a7d6", "d9d2e9", "8e7cc3"]) expect(isUncollected(c(g))).toBe(true);
    for (const n of ["fff2cc", "f4cccc", "ead1dc", "ffffff", "cfe2f3", "00ffff"]) expect(isUncollected(c(n))).toBe(false);
    expect(isUncollected(undefined)).toBe(false);
  });
  it("lists only the cars with an empty location", () => {
    const car = (plate: string, location: string) => ({ plate, plateDisplay: plate, year: "2020", brand: "FORD", make: "RANGER", price: null, location }) as CarRow;
    expect(withoutLocation([car("ZZT1", "SRP"), car("ZZT2", ""), car("ZZT3", " ")]).map((c) => c.plate)).toEqual(["ZZT2", "ZZT3"]);
  });
  it("turns Home on for Sales and the Sales Manager only", () => {
    for (const r of ["sales", "sales_manager"] as const) expect(switchedOffModules({}, r)).not.toContain("home");
    for (const r of ["super_admin", "admin", "buying", "documentation", "marketing", "marketing_manager"] as const) expect(switchedOffModules({}, r)).toContain("home");
    // what auth.ts gives each person, and where src/app/(app)/page.tsx then lands them
    const modules = (r: Role) => roleModules(r).filter((m) => !switchedOffModules({}, r).includes(m)), lands = (r: Role) => navGroups(r, modules(r))[0].items[0].href;
    expect([lands("sales_manager"), lands("sales"), lands("admin")]).toEqual(["/home", "/home", "/cars"]);
    expect(tabBarItems("sales_manager", modules("sales_manager")).tabs.map((i) => i.short ?? i.label)).toEqual(["Home", "Cars", "Documents", "Sell"]);
  });
});
