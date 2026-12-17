import { isSalesRole, roleFromDb } from "@/lib/roles";

/**
 * Who hears "deal settled" and "loan released": the salesperson the deal names (its first name, as a receipt writes it), matched among the
 * people in Sales; when nobody in Sales has that name, the person who made the deal (17 Dec 2026: anyone can make a receipt for a salesperson).
 */
export function moneyMessageTo(soldBy: string, createdBy: string, people: { id: string; full_name: string | null; role: string | null }[]): string[] {
  const name = soldBy.trim().toUpperCase();
  const first = (n: string | null) => String(n ?? "").trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  const match = name ? people.filter((p) => isSalesRole(roleFromDb(p.role)) && first(p.full_name) === name).map((p) => p.id) : [];
  return match.length ? match : [createdBy];
}
