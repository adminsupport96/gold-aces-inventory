// The handover of a new unit (17 Dec 2026): what the Telegram messages say. Pure.
import type { DigestItem } from "@/lib/notify/digests";
import type { SheetUnit } from "./sheet-rows";

const carOf = (u: SheetUnit) => [u.details.year_model, u.name, u.color].filter(Boolean).join(" ").toUpperCase();
const where = (u: SheetUnit) => `${u.tab} row ${u.row}`;

/** To the docs officer and the Marketing Manager, once per unit. */
export const newUnitText = (u: SheetUnit) =>
  `🚗 New unit on ${u.tab}: ${u.plate} ${carOf(u)} (${where(u)}).\nDocs officer: check the row against the papers (column P).\nMarketing: add it to PRICELIST.`;

/** The units the docs officer marked TO FIX (not sold): Buying is told, once a day. */
export const toFixUnits = (units: SheetUnit[], sold: Map<string, string>) => units.filter((u) => u.docsCheck === "TO FIX" && sold.get(u.plate) !== "SOLD");
export const toFixText = (u: SheetUnit) => `⚠️ ${u.plate} ${carOf(u)} is marked TO FIX on ${where(u)}.\nThe docs officer found something to correct in the row: please check it.`;

/** The Marketing Manager's morning list: units not on PRICELIST yet that arrived before today. */
export const waitingItems = (units: (SheetUnit & { reserved: boolean })[], today: string): DigestItem[] =>
  units.filter((u) => !!u.arrived && u.arrived < today).map((u) => ({ title: `${u.plate} · ${carOf(u)}`, detail: `arrived ${u.arrived}, ${where(u)}${u.reserved ? ", reserved" : ""}${u.docsCheck ? `, docs: ${u.docsCheck.toLowerCase()}` : ""}` }));
