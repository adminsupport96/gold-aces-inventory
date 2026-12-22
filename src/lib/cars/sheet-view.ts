import type { CarRow } from "@/lib/cars/model";

// Car Inventory's Sheet view (22 Dec 2026): the cars laid out like the PRICELIST tab.

/** The PRICELIST section of each body type of Add a car (22 Dec 2026). */
export const PRICELIST_SECTION: Record<string, string> = { SEDAN: "SEDAN/HATCHBACK", HATCHBACK: "SEDAN/HATCHBACK", "PICK-UP": "PICK-UP", SUV: "CROSSOVER & SUV", MPV: "CROSSOVER & SUV", VAN: "VAN" };
const ORDER = ["SEDAN/HATCHBACK", "CROSSOVER & SUV", "PICK-UP", "VAN"];
const NO_BODY = "NO BODY TYPE";
const key = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The section a car stands in: its PRICELIST heading, or its body type's. A heading the app does not know keeps its own name. */
function sectionOf(bodyType: string): string {
  const t = bodyType.trim().toUpperCase();
  return PRICELIST_SECTION[t] ?? ORDER.find((s) => key(s) === key(t)) ?? (t || NO_BODY);
}

/** The cars by section (PRICELIST's own first, the car with no body type last), newest year model first, then by name. */
export function sheetSections(cars: CarRow[]): { name: string; cars: CarRow[] }[] {
  const by = new Map<string, CarRow[]>();
  for (const c of cars) { const s = sectionOf(c.bodyType); by.set(s, [...(by.get(s) ?? []), c]); }
  const rank = (s: string) => (s === NO_BODY ? 99 : ORDER.includes(s) ? ORDER.indexOf(s) : 50);
  return [...by].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([name, list]) => ({
    name, cars: list.sort((a, b) => Number(b.year) - Number(a.year) || a.brand.localeCompare(b.brand) || a.make.localeCompare(b.make)),
  }));
}
