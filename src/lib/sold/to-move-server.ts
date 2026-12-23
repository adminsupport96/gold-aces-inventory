import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPlate } from "@/lib/cars/standards";
import { formatManilaDateTime, manilaToday } from "@/lib/dates";
import { appUrl, notify } from "@/lib/notify";
import { priceListSheetOn, readPriceListValues } from "@/lib/pricelist/sheet";
import { sheetStatusMap } from "@/lib/pricelist/sheet-rows";
import { movesSoldUnits, type Role } from "@/lib/roles";
import { normalizePlate } from "@/lib/rules/plate";
import { createAdminClient } from "@/lib/supabase/admin";
import { allRows } from "@/lib/supabase/select-all";
import { loadSales } from "./sheet";
import { soldSince, soldToMove, type SoldReport, type SoldToMove } from "./to-move";

type Actor = { id: string; fullName: string | null; email: string; role: Role };
const nameOf = (a: Actor) => a.fullName || a.email;
const carText = (u: Record<string, unknown> | undefined) => (u ? [u.year_model, u.make, u.model_variant, u.color].filter(Boolean).join(" ") : "");
const bodyOf = (u: Record<string, unknown> | undefined) => String(u?.body_type ?? "");

async function openReports(plate?: string): Promise<SoldReport[]> {
  const db = createAdminClient() as unknown as SupabaseClient; // sold_reports and docs_units_current are not in the generated types
  let q = db.from("sold_reports").select("id, plate, note, reported_at, reported_by").is("withdrawn_at", null).order("reported_at", { ascending: false }).limit(500);
  if (plate) q = q.eq("plate", plate);
  const { data, error } = await q;
  if (error) throw new Error(`The sold reports could not be read: ${error.message}`);
  // the releasing docs' two columns are read on their own: before migration 20261219000100 is applied, the reports still show
  const { data: rel } = data?.length ? await db.from("sold_reports").select("id, released_at, released_by").in("id", data.map((r) => r.id as string)) : { data: [] };
  const released = new Map((rel ?? []).map((r) => [r.id as string, { at: (r.released_at as string | null) ?? null, by: (r.released_by as string | null) ?? null }]));
  const ids = [...new Set([...(data ?? []).map((r) => r.reported_by as string), ...[...released.values()].flatMap((r) => (r.by ? [r.by] : []))])];
  const { data: people } = ids.length ? await db.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? "Someone"]));
  return (data ?? []).map((r) => {
    const g = released.get(r.id as string);
    return { id: r.id as string, plate: r.plate as string, note: (r.note as string | null) ?? null, reportedAt: r.reported_at as string, reportedBy: name.get(r.reported_by as string) ?? "Someone", reportedById: r.reported_by as string,
      releasedAt: g?.at ?? null, releasedBy: g?.by ? name.get(g.by) ?? "Someone" : null };
  });
}

/** The car's current arrival (YYYY-MM-DD): a sale or report before it is from an earlier time with Gold Aces (sold, then bought back). */
async function arrivalOf(plate: string): Promise<string | undefined> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data } = await db.from("docs_units_current").select("arrival_date").eq("plate_no", plate).maybeSingle();
  return (data?.arrival_date as string | null) ?? undefined;
}

/** The car's open report, for its page: who told the Sales Manager, and when (none from before the car came back, if it did). */
export async function openReportOf(plate: string): Promise<SoldReport | null> {
  const key = normalizePlate(plate);
  const [reports, arrival] = await Promise.all([openReports(key), arrivalOf(key)]);
  return reports.find((r) => !arrival || r.reportedAt.slice(0, 10) >= arrival) ?? null;
}

export type SoldToMoveRow = SoldToMove & { car: string; body: string };

/** The Sales Manager's list: reported cars until they are off PRICELIST and SOLD on the sold sheet, and sold cars still on PRICELIST. */
export async function loadSoldToMove(): Promise<SoldToMoveRow[]> {
  const db = createAdminClient() as unknown as SupabaseClient; // sold_reports and docs_units_current are not in the generated types
  const [reports, soldRows, priceList, units] = await Promise.all([
    openReports(),
    loadSales(),
    priceListSheetOn() ? readPriceListValues() : Promise.resolve([] as string[][]),
    allRows<Record<string, unknown>>((from, to) => db.from("docs_units_current").select("plate_no, year_model, make, model_variant, color, body_type, stock_state, arrival_date").order("id").range(from, to)),
  ]);
  const listed = new Set(priceList.map((r) => normalizePlate(r[8] || r[7] || "")).filter(Boolean));
  const byPlate = new Map((units.data ?? []).map((u) => [normalizePlate(u.plate_no), u]));
  const appSold = new Set([...byPlate].filter(([, u]) => u.stock_state === "Sold").map(([p]) => p));
  for (const [plate, s] of sheetStatusMap(priceList, new Map(), manilaToday())) if (s.state === "Sold") appSold.add(plate); // its PRICELIST row says SOLD (a paid AR writes it)
  const arrived = new Map([...byPlate].filter(([, u]) => u.arrival_date).map(([p, u]) => [p, String(u.arrival_date)]));
  const sold = soldSince(soldRows, arrived);
  return soldToMove(reports, listed, sold, appSold, arrived).map((r) => ({ ...r, car: carText(byPlate.get(r.plate)), body: bodyOf(byPlate.get(r.plate)) }));
}

/** "Tell the Sales Manager it's sold": kept with who and when, and sent to the Sales Manager on Telegram. A car already reported is not reported twice. */
export async function reportSold(plateIn: string, noteIn: string, actor: Actor): Promise<{ ok: true; report: SoldReport } | { ok: false; error: string }> {
  const plate = normalizePlate(plateIn), note = noteIn.trim().slice(0, 300) || null;
  if (!plate) return { ok: false, error: "No plate." };
  const already = await openReportOf(plate);
  if (already) return { ok: true, report: already };
  const db = createAdminClient() as unknown as SupabaseClient; // sold_reports and docs_units_current are not in the generated types
  // a report left open from the car's earlier time (sold, bought back) is closed, so the one open report per car is this one
  await db.from("sold_reports").update({ withdrawn_at: new Date().toISOString() }).eq("plate", plate).is("withdrawn_at", null);
  const { data, error } = await db.from("sold_reports").insert({ plate, note, reported_by: actor.id }).select("id, reported_at").single();
  if (error?.code === "23505") { const now = await openReportOf(plate); if (now) return { ok: true, report: now }; } // two people pressed at once
  if (error || !data) return { ok: false, error: "The report could not be saved. Try again." };
  const report: SoldReport = { id: data.id as string, plate, note, reportedAt: data.reported_at as string, reportedBy: nameOf(actor), reportedById: actor.id };
  const { data: unit } = await db.from("docs_units_current").select("year_model, make, model_variant, color").eq("plate_no", plate).maybeSingle();
  const text = `🏷️ ${formatPlate(plate)} ${carText(unit ?? undefined)} is sold.\nTold by ${report.reportedBy} on ${formatManilaDateTime(report.reportedAt)}.${note ? `\nNote: ${note}` : ""}\nTake it off PRICELIST and put it on the sold units sheet: ${appUrl("/sold")}`;
  await notify({ category: "sold_reported", dedupe: `sold-report:${report.id}`, text }).catch((e) => console.error("sold report message:", e instanceof Error ? e.message : e));
  // the same press asks the document officer for the releasing docs (19 Dec 2026)
  const ask = `🗂️ ${formatPlate(plate)} ${carText(unit ?? undefined)} is sold: ${report.reportedBy} needs the releasing docs.${note ? `\nNote: ${note}` : ""}\nGive them, then mark it: ${appUrl("/releasing")}`;
  await notify({ category: "release_requested", dedupe: `release-request:${report.id}`, text: ask }).catch((e) => console.error("release request message:", e instanceof Error ? e.message : e));
  return { ok: true, report };
}

/** Takes a report back (a mistake): the person who made it, the Sales Manager or an Admin. */
export async function withdrawSoldReport(id: string, actor: Actor): Promise<{ ok: boolean; error?: string }> {
  const db = createAdminClient() as unknown as SupabaseClient; // sold_reports and docs_units_current are not in the generated types
  const { data } = await db.from("sold_reports").select("reported_by").eq("id", id).is("withdrawn_at", null).maybeSingle();
  if (!data) return { ok: false, error: "That report is not open any more." };
  if (data.reported_by !== actor.id && !movesSoldUnits(actor.role)) return { ok: false, error: "Only the person who reported it, the Sales Manager or an Admin can take it back." };
  const { error } = await db.from("sold_reports").update({ withdrawn_at: new Date().toISOString(), withdrawn_by: actor.id }).eq("id", id).is("withdrawn_at", null);
  return error ? { ok: false, error: "It could not be taken back. Try again." } : { ok: true };
}

export type ReleasingRow = SoldReport & { car: string; body: string };

/** The document officer's page: the requests for the releasing docs, waiting first (oldest on top), then the ones given (newest on top). */
export async function loadReleasing(): Promise<{ waiting: ReleasingRow[]; given: ReleasingRow[] }> {
  const db = createAdminClient() as unknown as SupabaseClient; // sold_reports and docs_units_current are not in the generated types
  const reports = await openReports();
  const plates = [...new Set(reports.map((r) => r.plate))];
  const { data: units } = plates.length ? await db.from("docs_units_current").select("plate_no, year_model, make, model_variant, color, body_type").in("plate_no", plates) : { data: [] };
  const byPlate = new Map((units ?? []).map((u) => [normalizePlate(u.plate_no as string), u as Record<string, unknown>]));
  const rows = reports.map((r) => ({ ...r, car: carText(byPlate.get(r.plate)), body: bodyOf(byPlate.get(r.plate)) }));
  return {
    waiting: rows.filter((r) => !r.releasedAt).sort((a, b) => a.reportedAt.localeCompare(b.reportedAt)),
    given: rows.filter((r) => r.releasedAt).sort((a, b) => b.releasedAt!.localeCompare(a.releasedAt!)),
  };
}

/** The document officer gave the releasing docs to the salesperson who asked: kept with when and who. */
export async function markReleased(id: string, actor: Actor): Promise<{ ok: boolean; error?: string }> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data, error } = await db.from("sold_reports").update({ released_at: new Date().toISOString(), released_by: actor.id }).eq("id", id).is("withdrawn_at", null).is("released_at", null).select("id");
  if (error) return { ok: false, error: /released_at/.test(error.message) ? "The database is not updated yet (migration 20261219000100)." : "It could not be saved. Try again." };
  return data?.length ? { ok: true } : { ok: false, error: "That request is not waiting any more." };
}
