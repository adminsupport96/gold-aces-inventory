// A salesperson's own dashboard (29 Dec 2026): pure code, the reading is in agent-server.ts. The same two sheets as the Sales Manager's,
// cut down to one agent here on the server, so nobody else's units or clients reach their phone.
import type { SoldRow } from "@/lib/sold/rows";
import type { FollowUp } from "./follow-ups";
import { AGENTS, agentsOf, salesReport, type SaleUnit } from "./sales-manager";

/** Which agent of the sheets an account is: the name inside their full name ("Adrian Cloi Cortes" is Cloi). Only a Super Admin sets that name. */
export const agentNamed = (fullName: string | null): string | null => {
  const words = (fullName ?? "").toUpperCase().split(/\s+/);
  return AGENTS.find((a) => words.includes(a.toUpperCase())) ?? null;
};

export interface AgentSales { /** a shared sale is part of one, as on the Sales Manager's tally */ soldCount: number; sold: SaleUnit[]; pending: SaleUnit[] }

/** Sold: `month` (YYYY-MM) only. Pending: the sheet's newest month, where open reservations are carried forward to; the older tabs keep stale ones. */
export function agentSales(rows: SoldRow[], month: string, agent: string): AgentSales {
  const mine = (m: string) => salesReport(rows, m).units.filter((u) => u.agents.includes(agent));
  const newest = rows.reduce((m, r) => (r.monthKey > m ? r.monthKey : m), "");
  return { soldCount: salesReport(rows, month).agents.find((a) => a.name === agent)?.sold ?? 0, sold: mine(month).filter((u) => u.sold).sort((a, b) => (b.on ?? "").localeCompare(a.on ?? "")), pending: mine(newest).filter((u) => !u.sold) };
}

/** Sold out of the clients given to them this month, in percent; a shared client is part of one, like a shared sale. null: no clients yet. */
export function battingAverage(sold: number, leads: string[], agent: string): number | null {
  const mine = leads.map(agentsOf).reduce((n, a) => n + a.filter((x) => x === agent).length / a.length, 0);
  return mine ? Math.round((sold / mine) * 100) : null;
}

export const clientsOf = (list: FollowUp[], agent: string) => list.filter((f) => agentsOf(f.agent).includes(agent));
