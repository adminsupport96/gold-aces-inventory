// The Buy dashboard from Gold Aces' own records (7 Dec 2026): the cars in the database, no Google Sheet. Pure (stock-server.ts reads the cars).

export interface StockCar {
  plate: string; name: string; arrived: string | null; state: string | null; inStock: boolean; source: string | null; body: string | null;
  /** the asking price (the repriced one when there is one) */
  price: number | null;
  /** what Gold Aces paid; null when not typed, or hidden from this person */
  bought: number | null;
}

export interface MonthRow { month: string; cars: number; spent: number; priced: number; stillHere: number }
export interface StockDashboard {
  today: string; month: string; goal: number;
  inStock: number; byState: { state: string; cars: number }[]; stockValue: number; unpriced: number;
  boughtThisMonth: StockCar[]; spentThisMonth: number; avgDays: number | null; over60: number;
  months: MonthRow[]; sources: { source: string; cars: number }[]; bodies: { body: string; byState: Record<string, number>; total: number }[];
  oldest: (StockCar & { days: number })[];
}

/** The states that are still Gold Aces' car to sell or fix (Sold and Shipped to Cebu have left). */
const GONE = new Set(["Sold", "Shipped to Cebu"]);
export const STATE_ORDER = ["Onhand", "Reserved", "For repair", "Sell as is", "Not for sale"];

const rank = (state: string) => { const i = STATE_ORDER.indexOf(state); return i < 0 ? 99 : i; };
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const countBy = <T,>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};

/** The last `n` months up to `month` ("2026-12"), newest first. */
export function lastMonths(month: string, n: number): string[] {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - i, 1)); return d.toISOString().slice(0, 7); });
}

export function buildStockDashboard(cars: StockCar[], today: string, goal: number): StockDashboard {
  const month = today.slice(0, 7);
  const here = cars.filter((c) => c.inStock && !GONE.has(c.state ?? ""));
  const states = countBy(here, (c) => c.state ?? "Onhand");
  const aged = here.filter((c) => c.arrived).map((c) => ({ ...c, days: days(c.arrived!, today) }));
  const boughtThisMonth = cars.filter((c) => c.arrived?.startsWith(month)).sort((a, b) => (b.arrived ?? "").localeCompare(a.arrived ?? ""));
  const year = cars.filter((c) => c.arrived?.startsWith(today.slice(0, 4)));
  const bodies = [...countBy(here, (c) => c.body ?? "Not set").keys()].map((body) => {
    const mine = here.filter((c) => (c.body ?? "Not set") === body);
    return { body, byState: Object.fromEntries(countBy(mine, (c) => c.state ?? "Onhand")), total: mine.length };
  });
  return {
    today, month, goal,
    inStock: here.length,
    byState: [...states].map(([state, n]) => ({ state, cars: n })).sort((a, b) => rank(a.state) - rank(b.state)),
    stockValue: here.reduce((n, c) => n + (c.price ?? 0), 0), unpriced: here.filter((c) => c.price === null).length,
    boughtThisMonth, spentThisMonth: boughtThisMonth.reduce((n, c) => n + (c.bought ?? 0), 0),
    avgDays: aged.length ? Math.round(aged.reduce((n, c) => n + c.days, 0) / aged.length) : null, over60: aged.filter((c) => c.days > 60).length,
    months: lastMonths(month, 12).map((m) => {
      const of = cars.filter((c) => c.arrived?.startsWith(m));
      return { month: m, cars: of.length, spent: of.reduce((n, c) => n + (c.bought ?? 0), 0), priced: of.filter((c) => c.bought !== null).length, stillHere: of.filter((c) => here.includes(c)).length };
    }),
    sources: [...countBy(year, (c) => c.source ?? "Not recorded")].map(([source, n]) => ({ source, cars: n })).sort((a, b) => b.cars - a.cars),
    bodies: bodies.sort((a, b) => b.total - a.total),
    oldest: aged.sort((a, b) => b.days - a.days).slice(0, 10),
  };
}
