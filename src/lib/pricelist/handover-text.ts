// The handover of a new unit (17 Dec 2026): what the Telegram messages say. Pure.
import type { DigestItem } from "@/lib/notify/digests";
import type { SheetUnit } from "./sheet-rows";

const carOf = (u: SheetUnit) => [u.details.year_model, u.name, u.color].filter(Boolean).join(" ").toUpperCase();
const where = (u: SheetUnit) => `${u.tab} row ${u.row}`;

/** To the docs officer and the Marketing Manager, once per unit. */
export const newUnitText = (u: SheetUnit) =>
  `🚗 New unit on ${u.tab}: ${u.plate} ${carOf(u)} (${where(u)}).\nDocs officer: check the row against the papers and set column P to VALIDATED.\nMarketing: add it to PRICELIST.`;


/** The Marketing Manager's morning list: units not on PRICELIST yet that arrived before today. */
export const waitingItems = (units: SheetUnit[], today: string): DigestItem[] =>
  units.filter((u) => !!u.arrived && u.arrived < today).map((u) => ({ title: `${u.plate} · ${carOf(u)}`, detail: `arrived ${u.arrived}, ${where(u)}${u.docsCheck ? `, docs: ${u.docsCheck.toLowerCase()}` : ""}` }));

/** Column P as the To move list shows it: FOR CHECKING or VALIDATED (a TRANSFERRED unit is never on that list). */
export function docsCheckBadge(value: string): { label: string; tone: "amber" | "emerald" | "zinc" } {
  const label = value ? value.charAt(0) + value.slice(1).toLowerCase() : "Not marked";
  if (value === "FOR CHECKING") return { label, tone: "amber" };
  if (value === "VALIDATED") return { label, tone: "emerald" };
  return { label, tone: "zinc" };
}
