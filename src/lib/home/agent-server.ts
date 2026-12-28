import "server-only";
import { manilaToday } from "@/lib/dates";
import { loadSoldRows, loadUncollected, soldSheetOn } from "@/lib/sold/sheet";
import { agentNamed, agentSales, battingAverage, clientsOf, type AgentSales } from "./agent";
import { followUpsOn, loadMarketing } from "./follow-ups-server";
import { sortFollowUps, type FollowUps } from "./follow-ups";
import { collectibles, type Collectible } from "./sales-manager";

/** Each part on its own; null: its sheet could not be read. `calls` undefined: the marketing sheet is not set up yet. */
export interface AgentData { agent: string; sales: AgentSales | null; owed: Collectible[] | null; calls?: FollowUps | null; batting: number | null }

/** null: the account's name is none of the agents on the sheets. */
export async function loadAgent(fullName: string | null): Promise<AgentData | null> {
  const agent = agentNamed(fullName), today = manilaToday(), month = today.slice(0, 7);
  if (!agent) return null;
  const part = <T>(name: string, run: () => Promise<T>) => run().catch((e) => { console.error(`[agent dashboard] ${name}: ${e instanceof Error ? e.message : "unknown"}`); return null; });
  const [sales, owed, marketing] = await Promise.all([
    soldSheetOn() ? part("sales", async () => agentSales(await loadSoldRows(), month, agent)) : null,
    soldSheetOn() ? part("financing", async () => { const [rows, marked] = await Promise.all([loadSoldRows(), loadUncollected()]); return collectibles(rows, marked).filter((c) => c.sold && c.agents.includes(agent)); }) : null,
    followUpsOn() ? part("clients", loadMarketing) : undefined,
  ]);
  return { agent, sales, owed, calls: marketing && sortFollowUps(clientsOf(marketing.list, agent), today), batting: sales && marketing ? battingAverage(sales.soldCount, marketing.leads, agent) : null };
}
