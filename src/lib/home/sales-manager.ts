// The Sales Manager's dashboard (29 Dec 2026), from the sold units sheet ("Jade consolidated 2026") and PRICELIST: pure code, the reading is in
// sales-manager-server.ts. The counts follow her own tally tab: a sale shared by two agents ("JHAY-FAITH") is half for each.
import type { CarRow } from "@/lib/cars/model";
import type { SoldRow } from "@/lib/sold/rows";

export interface AgentCount { name: string; sold: number; pending: number }
export interface SaleUnit { key: string; car: string; plate: string; price: number | null; on: string | null; agents: string[]; sold: boolean; /** column Y: where the sale stands */ stage: string; buyer: string }
export interface SalesReport { agents: AgentCount[]; sold: number; pending: number; units: SaleUnit[] }
export interface Collectible { key: string; car: string; plate: string; company: string; amount: number | null; /** false: only reserved, the loan is still in process, so nothing is owed yet */ sold: boolean; agents: string[] }
export interface PlacelessCar { key: string; car: string; plate: string; price: number | null }

/** The five sales agents in the order of her sketch: the left column, then the right. Anyone else on the sheet (MNGMNT) is counted under Others. */
export const AGENTS = ["Jhay", "Faith", "Maffie", "Cloi", "Alphie"];
export const OTHERS = "Others";

export const agentsOf = (sales: string): string[] => {
  const names = sales.split(/[-,&/]/).map((x) => x.trim().toUpperCase()).filter(Boolean).map((x) => AGENTS.find((a) => a.toUpperCase() === x) ?? OTHERS);
  return names.length ? names : [OTHERS];
};
const carName = (r: SoldRow) => [/^\d{2}$/.test(r.year) ? `20${r.year}` : r.year, r.make, r.model].filter(Boolean).join(" ");

/** One month of the sold units sheet (`month`: YYYY-MM): SOLD and RESERVATION (pending) per agent. Cancelled rows are left out. */
export function salesReport(rows: SoldRow[], month: string): SalesReport {
  const count = new Map([...AGENTS, OTHERS].map((name) => [name, { name, sold: 0, pending: 0 }]));
  const units: SaleUnit[] = [];
  for (const r of rows) {
    if (r.monthKey !== month || (r.status !== "SOLD" && r.status !== "RESERVATION")) continue;
    const sold = r.status === "SOLD", agents = agentsOf(r.sales);
    for (const a of agents) count.get(a)![sold ? "sold" : "pending"] += 1 / agents.length;
    units.push({ key: `${r.no}-${r.plate}`, car: carName(r), plate: r.plateDisplay, price: r.agreedPrice ?? r.sellingPrice, on: (sold && r.fullPaidOn) || r.reservedOn, agents: [...new Set(agents)], sold, stage: r.release, buyer: r.buyer });
  }
  const sold = units.filter((u) => u.sold).length;
  return { agents: [...count.values()].filter((a) => a.name !== OTHERS || a.sold || a.pending), sold, pending: units.length - sold, units };
}

/** A financing amount highlighted green (Asialink, Dyno...) or purple (Sun Savings) is not collected yet; the yellow of a sold row, the reds and white are not. */
export const isUncollected = (c: { red?: number; green?: number; blue?: number } | undefined): boolean => {
  const { red: r = 0, green: g = 0, blue: b = 0 } = c ?? {};
  return g - Math.max(r, b) > 0.04 || (b - r > 0.04 && r - g > 0.02);
};

/** GDFI is Global Dominion Financing: the team calls it Global. The other short names stay as they are. */
const COMPANY: Record<string, string> = { "": "No company", GDFI: "Global", SAFC: "SAFC", RFC: "RFC" };
const companyName = (firm: string) => {
  const f = firm.trim().toUpperCase();
  return COMPANY[f] ?? f.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase());
};
/** Where a sale is on the sheet: its month and row. */
export const rowKey = (monthKey: string, row: number | undefined) => `${monthKey}#${row}`;

/** Every sale, of any month, whose financing amount is highlighted (`marked`: rowKey): the lender has not paid it yet. No highlight: collected. */
export const collectibles = (rows: SoldRow[], marked: Set<string>): Collectible[] =>
  rows.filter((r) => r.status !== "CANCELLED" && marked.has(rowKey(r.monthKey, r.row)))
    .map((r) => ({ key: rowKey(r.monthKey, r.row), car: carName(r), plate: r.plateDisplay, company: companyName(r.financingFirm), amount: r.financing, sold: r.status === "SOLD", agents: agentsOf(r.sales) }));

/** What is owed now: the sold cars only. */
export const totalOf = (list: Collectible[]) => list.reduce((n, c) => n + (c.sold ? c.amount ?? 0 : 0), 0);
/** Each company and what it owes, the biggest first. */
export const byCompany = (list: Collectible[]): { name: string; total: number }[] =>
  [...new Set(list.map((c) => c.company))].map((name) => ({ name, total: totalOf(list.filter((c) => c.company === name)) })).sort((a, b) => b.total - a.total);

/** The cars of PRICELIST with an empty LOCATION. */
export const withoutLocation = (cars: CarRow[]): PlacelessCar[] =>
  cars.filter((c) => !c.location.trim()).map((c) => ({ key: c.plate, car: [c.year, c.brand, c.make].filter(Boolean).join(" "), plate: c.plateDisplay, price: c.price }));
