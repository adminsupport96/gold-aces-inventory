import "server-only";
import type { Car } from "@/lib/docs/car";
import { kindOfFile } from "@/lib/docs/ocr/fields";
import { keptArrivals } from "@/lib/docs/rebuy";
import { loadCar } from "@/lib/docs/service";
import { docsDb } from "@/lib/docsbible/review-server";
import { offDisplayRepairs } from "@/lib/repairs/server";
import { addingCars } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePlate } from "@/lib/rules/plate";
import { appendNewUnit, insertPriceListRow, newUnitsTab, priceListSheetOn, readNewUnits, readOlderPlates, readPriceListValues } from "./sheet";
import { loadSales } from "@/lib/sold/sheet";
import { earlierRound } from "@/lib/sold/to-move";
import { readSheetPicture } from "./mirror";
import { newUnitRow, priceListRow, PRICELIST_SECTION, sheetBlocker, sheetDifferences, type SheetProblem, type SheetUnit } from "./sheet-rows";

// The new units tab (18 Dec 2026, in place of the "Validated. Save to Sheets" button): a car goes on it by itself, in light red, as soon as its OR and
// CR are checked against the papers (on Add a car with the papers in hand, or on the car's page). The row is built from the car's record.

/** The automatic row is for cars checked from this moment on (18 Dec 2026, 00:00 in Manila): an older car is never added by itself. */
export const AUTO_SHEET_FROM = "2026-12-17T16:00:00Z";

const COLUMNS = "arrival_date, year_model, make, model_variant, color, mileage, trans, cs_no, fuel, owner_no, mo_file, reg_owner_name, encumbrance, spare_key";

export type SheetState =
  | { tab: string; row: number; differences: [string, string, string][]; problems: SheetProblem[] }
  | { tab: string; row: null; blocker: string | null; preview: string[] | null };

/** Where the car stands with the new units tab: already on it (its row), or what is still missing, and the row that would be sent. */
export async function sheetState(car: Car): Promise<SheetState | null> {
  if (!priceListSheetOn()) return null;
  const plate = car.folder.plate_no;
  const [units, { data }, sales, kept] = await Promise.all([readNewUnits(), docsDb().from("docs_units_current").select(COLUMNS).eq("plate_no", plate).maybeSingle(), loadSales(), keptArrivals(plate)]);
  const arrival = (data as { arrival_date?: string | null } | null)?.arrival_date ?? null, key = normalizePlate(plate);
  // the newest tab's last row: the one the mirror follows; a row from the car's earlier time round (bought back, or came back) is not its row now
  const unit = units.filter((u) => u.plate === key && !earlierRound(u, sales, arrival, kept.get(key))).at(-1);
  if (unit) return { tab: unit.tab, row: unit.row, differences: data ? sheetDifferences(data as unknown as Record<string, unknown>, unit.details) : [], problems: unit.problems };
  const blocker = !addingCars() ? "New cars are added in the other app." : sheetBlocker(car.files.filter((f) => kindOfFile(f)).map((f) => ({
    checked: f.read_by === "person", waiting: ["pending", "reading", "to_check"].includes(f.read_status),
  })));
  const preview = data ? newUnitRow(plate, data as unknown as Record<string, string | number | null>) : null;
  // a car checked before the automatic row began, or one on an older year's tab (2025 NEW UNITS), is left for a person: no duplicate rows
  // a car brought in again (an earlier arrival kept) gets its new row, even with papers checked before or a row on an older tab
  const old = !blocker && !kept.has(key) && car.files.some((f) => kindOfFile(f) && f.read_by === "person" && new Date(f.checked_at ?? 0).getTime() < Date.parse(AUTO_SHEET_FROM))
    ? "Its OR and CR were checked before the app added cars to the sheet by itself (18 Dec 2026): add its row by hand if it belongs there."
    : !blocker && !kept.has(key) && (await readOlderPlates()).has(key) ? "It is on an older NEW UNITS tab." : null;
  return { tab: await newUnitsTab(), row: null, blocker: blocker ?? old ?? (preview ? null : "This car has no record in the app yet."), preview };
}

/** Add a car's new car onto PRICELIST (22 Dec 2026), in its body type's section by year model, gray until its papers are VALIDATED: the note
 *  for the person; null when the sheet is off. */
export async function sendToPriceList(plate: string): Promise<string | null> {
  if (!priceListSheetOn() || !addingCars()) return null;
  const key = normalizePlate(plate);
  const { data } = await docsDb().from("docs_units_current").select(`${COLUMNS}, body_type`).eq("plate_no", key).maybeSingle();
  if (!data) return null;
  const f = data as unknown as Record<string, string | number | null>;
  const section = PRICELIST_SECTION[String(f.body_type ?? "").toUpperCase()];
  if (!section) return "It is not on PRICELIST yet: it has no body type. Add its row there by hand.";
  const row = priceListRow(key, f);
  if (await offDisplayRepairs(key).catch(() => 0)) row[13] = "FOR REPAIR"; // REMARKS: a car put here late may have open repairs already; unread, the car still gets its row
  const w = await insertPriceListRow(row, section);
  return w ? `It is on PRICELIST, row ${w.row} (${section}), in gray until its papers are VALIDATED.` : "It is already on PRICELIST.";
}

/** `sendToPriceList`, its failure said and kept in the car's history (the green line after Save is seen once; 22 Dec 2026). */
export async function putOnPriceList(plate: string, actor: string | null): Promise<string | null> {
  try { return await sendToPriceList(plate); } catch (e) {
    const reason = e instanceof Error ? e.message : "unknown";
    console.error("PRICELIST:", reason);
    await Promise.resolve(createAdminClient().from("audit_logs").insert({ actor_id: actor, action: "docs.pricelist_failed", entity: "unit_folder", entity_id: null, after: { plate: normalizePlate(plate), reason } })).catch(() => undefined);
    return `It could not be put on PRICELIST (${reason}): it is tried again once its OR and CR are checked.`;
  }
}

const sending = new Set<string>();
/** Adds the car's row to the new units tab when it is ready (OR and CR checked) and not already there; null when there is nothing to do. */
export async function sendWhenReady(plate: string): Promise<string | null> {
  const key = normalizePlate(plate);
  // shortcut: one server process; two servers at the same second could both add the row (this app runs one), a database lock if it ever runs two
  if (!priceListSheetOn() || sending.has(key)) return null;
  sending.add(key);
  try {
    const car = await loadCar(key);
    const s = car ? await sheetState(car) : null;
    if (!s || s.row !== null || s.blocker || !s.preview) return null;
    const w = await appendNewUnit(s.preview);
    await putOnPriceList(key, null); // every new unit is on PRICELIST too: one Add a car could not put there, or that came another way; never twice
    return `Added to ${w.tab}, row ${w.row}${w.colored ? " in light red" : " (its row could not be coloured red: colour it by hand)"}.`;
  } finally { sending.delete(key); }
}

/** A car of the new units tabs that is not in the app (yet), for the Car documents page. */
export type SheetOnlyUnit = SheetUnit & { onPriceList: boolean; reserved: boolean };

/**
 * The Car documents page's view of the sheet: the tabs read (and any whose columns are not the new units layout), the cars on a tab and not in
 * the app (normally none: the app makes them itself within a minute; `blocked` when too many came at once), the cells out of format, and the cars
 * still in stock in the app that are on no tab. Read only.
 */
export async function sheetOverview(): Promise<{ tabs: string[]; badTabs: string[]; units: SheetOnlyUnit[]; toFix: SheetUnit[]; orphans: { plate: string; car: string; hasWork: boolean }[]; blocked: number } | null> {
  if (!priceListSheetOn()) return null;
  const [{ tabs, units, sold, rows, plan }, priceList] = await Promise.all([readSheetPicture(), readPriceListValues()]);
  const latest = new Map(units.map((u) => [u.plate, u]));
  const inApp = new Set(rows.map((r) => String(r.plate_no)));
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  const unsold = [...latest.values()].filter((u) => sold.get(u.plate) !== "SOLD");
  const name = new Map(rows.map((r) => [String(r.plate_no), [r.year_model, r.make, r.model_variant, r.color].filter(Boolean).join(" ")]));
  return {
    tabs: tabs.filter((t) => t.ok).map((t) => t.tab), badTabs: tabs.filter((t) => !t.ok).map((t) => t.tab),
    units: unsold.filter((u) => !inApp.has(u.plate)).map((u) => ({ ...u, onPriceList: listed.has(u.plate), reserved: sold.get(u.plate) === "RESERVATION" })).reverse(), // the newest arrivals first
    toFix: unsold.filter((u) => u.problems.length).reverse(),
    orphans: plan.orphans.map((o) => ({ plate: o.plate, car: name.get(o.plate) ?? "", hasWork: o.hasWork || !o.madeBySheet })),
    blocked: plan.blocked,
  };
}

/** The car's row on the new units tab, to start Add a car from (null: not there, or the sheet is off). Read only. */
export async function newUnitOnSheet(plate: string): Promise<SheetUnit | null> {
  if (!priceListSheetOn()) return null;
  const key = normalizePlate(plate);
  return (await readNewUnits()).filter((u) => u.plate === key).at(-1) ?? null;
}
