import { EARLIER_PREFIX } from "./bridge";
import type { SoldRow } from "@/lib/sold/rows";

// A car Gold Aces sold and buys back (pure rules; the saving is in rebuy.ts).

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "21 Toyota Vios (GAI4614)" sold on 2026-01-19 → "SOLD BEFORE · 21 Toyota Vios (GAI4614) · Jan 2026" (100 characters at most, as Drive names are kept). */
export function earlierFolderName(name: string, soldOn: string): string {
  const [y, m] = soldOn.split("-");
  const when = MON[Number(m) - 1] ? ` · ${MON[Number(m) - 1]} ${y}` : "";
  return `${EARLIER_PREFIX}${name.trim().slice(0, 100 - EARLIER_PREFIX.length - when.length)}${when}`;
}

/**
 * The sold units sheet's latest SOLD line of this plate dated on or after the day the car (this arrival) came in: a line from before is
 * an earlier time round, already behind it. A line with no date the app can read is not taken.
 */
export function soldSince(rows: readonly SoldRow[], plate: string, arrival: string | null): SoldRow | null {
  const mine = rows.filter((r) => r.plate === plate && r.status === "SOLD").map((r) => ({ r, on: r.fullPaidOn ?? r.reservedOn })).filter((x) => x.on && (!arrival || x.on >= arrival));
  return mine.sort((a, b) => b.on!.localeCompare(a.on!))[0]?.r ?? null;
}
