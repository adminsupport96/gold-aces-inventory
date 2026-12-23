import "server-only";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { priceListSheetOn, readPriceListValues, writeRemarks } from "@/lib/pricelist/sheet";
import { normalizePlate } from "@/lib/rules/plate";
import { appendNote, cleanItem, cleanStatus, displayText, dueDate, isOpen, stateAfterRepairs, type Approval, type ItemInput, type Repair, withForRepair } from "./model";
import { allRows } from "@/lib/supabase/select-all";

const COLS = "id, key, unit_id, plate_no, ym, brand, vehicle, problem, happened_on, happened_raw, solution, supplier, company, est_timeline, due_on, status, approval, approved_by, approved_at, reject_reason, reported_by, created_at, can_display";

const rowOf = (r: Record<string, unknown>): Repair => ({
  id: r.id as string, key: (r.key as string | null) ?? null, unitId: (r.unit_id as string | null) ?? null, plate: r.plate_no as string, ym: (r.ym as string | null) ?? null, brand: (r.brand as string | null) ?? null,
  vehicle: (r.vehicle as string | null) ?? null, problem: (r.problem as string | null) ?? null, happenedOn: (r.happened_on as string | null) ?? null, happenedRaw: (r.happened_raw as string | null) ?? null,
  solution: (r.solution as string | null) ?? null, supplier: (r.supplier as string | null) ?? null, company: (r.company as string | null) ?? null, estTimeline: (r.est_timeline as string | null) ?? null,
  dueOn: (r.due_on as string | null) ?? null, status: (r.status as string | null) ?? null, approval: ((r.approval as Approval | null) ?? "approved"), approvedBy: (r.approved_by as string | null) ?? null,
  approvedAt: (r.approved_at as string | null) ?? null, rejectReason: (r.reject_reason as string | null) ?? null, reportedBy: (r.reported_by as string | null) ?? null, createdAt: r.created_at as string, canDisplay: r.can_display === true ? true : r.can_display === false ? false : null,
});

export interface Actor { name: string; userId?: string | null }

/** Every job, newest first. Empty when migration 42 is not applied yet. */
export async function loadRepairs(plate?: string): Promise<Repair[]> {
  const { data, error } = await allRows((from, to) => { const q = docsDb().from("car_repairs").select(COLS); return (plate ? q.eq("plate_no", plate) : q).order("created_at", { ascending: false }).order("id").range(from, to); });
  return error ? [] : (data ?? []).map(rowOf);
}

async function event(repairId: string, kind: string, detail: string | null, by: Actor) {
  await docsDb().from("repair_events").insert({ repair_id: repairId, kind, detail, by_name: by.name, by_user: by.userId ?? null });
}

/** The car record of a plate (its latest arrival), if the plate is in Gold Aces. */
async function carOf(plate: string): Promise<{ id: string; state: string | null } | null> {
  const { data } = await docsDb().from("docs_units").select("id, stock_state").eq("plate_no", plate).is("archived_at", null).order("arrival_date", { ascending: false, nullsFirst: false }).limit(1);
  const u = data?.[0];
  return u ? { id: u.id as string, state: (u.stock_state as string | null) ?? null } : null;
}

/** The car's one status follows its open jobs: an Onhand car with an open job is For repair; when the last one closes it is Onhand again. Reserved, sold or not-for-sale cars keep theirs. */
async function syncCarRepairState(plate: string, open: number): Promise<void> {
  const car = await carOf(plate), next = car && stateAfterRepairs(car.state, open);
  if (next) await docsDb().from("docs_units").update({ stock_state: next, last_change_source: "repairs" }).eq("id", car.id);
}

/** How many open repairs take the car off display: "cannot be displayed" and Unstated (one it can be shown with leaves it for sale). */
export async function offDisplayRepairs(plate: string): Promise<number> {
  const { data, error } = await docsDb().from("car_repairs").select("status, can_display").eq("plate_no", plate).eq("approval", "approved").limit(500);
  if (error) throw new Error(`The car's repairs could not be read: ${error.message}`);
  return (data ?? []).filter((r) => r.can_display !== true && isOpen({ status: r.status as string | null, approval: "approved" })).length;
}

/** A car's open repairs changed: its status in the app follows, and its first one writes FOR REPAIR in PRICELIST's REMARKS. What to tell the person when the sheet could not be written. */
async function repairsChanged(plate: string, before: number): Promise<string | undefined> {
  const now = await offDisplayRepairs(plate);
  await syncCarRepairState(plate, now);
  if (before || !now || !priceListSheetOn()) return undefined;
  try { await writeRemarks(plate, withForRepair); } catch (e) {
    const why = e instanceof Error ? e.message : "unknown";
    console.error("repair remark:", why);
    return `PRICELIST's REMARKS was not changed (${why}).`;
  }
}

export interface ReportInput { plate: string; vehicle?: string; ym?: string; /** the repairman's answer: can the car be displayed while it is repaired (null: he did not say) */ canDisplay?: boolean | null; items: Partial<Record<keyof ItemInput, unknown>>[]; reportId?: string; reportedBy?: string; reportedTg?: number | null; source?: "bot" | "app"; draftId?: string }

/** A new report: one job per problem, started right away (23 Dec 2026: nobody approves a repair any more). The same key twice is never made twice (the bot may send it again). */
export async function reportRepairs(input: ReportInput, by: Actor): Promise<{ ok: true; ids: string[]; plate: string; found: boolean; note?: string } | { ok: false; error: string }> {
  const plate = normalizePlate(input.plate);
  if (!plate) return { ok: false, error: "The plate number is missing." };
  const items = input.items.map(cleanItem).filter((x): x is ItemInput => !!x).slice(0, 10);
  if (!items.length) return { ok: false, error: "There is no problem to report." };
  const db = docsDb();
  const [car, before] = await Promise.all([carOf(plate), offDisplayRepairs(plate)]);
  const { data: info } = car ? await db.from("docs_units").select("year_model, make, model_variant").eq("id", car.id).maybeSingle() : { data: null };
  const reportId = input.reportId ?? `R${Date.now().toString(36)}`;
  const ids: string[] = [];
  let failed: string | null = null;
  for (const [i, it] of items.entries()) {
    const key = `${reportId}-${i + 1}`;
    const { data: had } = await db.from("car_repairs").select("id").eq("key", key).maybeSingle();
    if (had) { ids.push(had.id as string); continue; }
    const { data, error } = await db.from("car_repairs").insert({
      key, report_id: reportId, plate_no: plate, unit_id: car?.id ?? null, ym: (input.ym ?? (info?.year_model as string | undefined) ?? "") || null, brand: (info?.make as string | undefined) ?? null,
      vehicle: input.vehicle || [info?.make, info?.model_variant].filter(Boolean).join(" ") || null, problem: it.problem, happened_on: it.reportedOn ?? manilaToday(), solution: it.solution || null,
      supplier: it.supplier || null, company: it.company || null, est_timeline: it.estTimeline || null, due_on: dueDate(it.estTimeline), status: "IN PROGRESS", approval: "approved", can_display: input.canDisplay ?? null,
      reported_by: input.reportedBy ?? by.name, reported_tg: input.reportedTg ?? null, draft_id: input.draftId ?? null, source: input.source ?? "app", created_by: by.userId ?? null,
    }).select("id").single();
    if (error || !data) { failed = `Could not save the report: ${error?.message ?? "unknown"}`; break; }
    ids.push(data.id as string);
    await event(data.id as string, "reported", it.problem, by);
  }
  const note = ids.length ? await repairsChanged(plate, before) : undefined; // also when a later problem failed: the ones saved are open
  return failed ? { ok: false, error: failed } : { ok: true, ids, plate, found: !!car, note };
}

export interface RepairUpdate { /** a correction of the repairman's answer (null: Unstated) */ canDisplay?: boolean | null; status?: string; estTimeline?: string; supplier?: string; company?: string; note?: string }

/** News about a job: done, a new date, a name, a note. Only what is given changes; a note goes after the solution, never over it. */
export async function updateRepair(id: string, u: RepairUpdate, by: Actor): Promise<{ ok: true; note?: string } | { ok: false; error: string }> {
  const db = docsDb();
  const { data: job } = await db.from("car_repairs").select("id, plate_no, solution, approval").eq("id", id).maybeSingle();
  if (!job) return { ok: false, error: "That job was not found." };
  if (job.approval !== "approved") return { ok: false, error: "A rejected job cannot be changed." };
  const patch: Record<string, unknown> = {};
  if (u.status !== undefined) { const s = cleanStatus(u.status); if (!s) return { ok: false, error: "That status is not one of the known words." }; patch.status = s; }
  if (u.estTimeline !== undefined) { patch.est_timeline = u.estTimeline.trim().slice(0, 40) || null; patch.due_on = dueDate(u.estTimeline); }
  if (u.canDisplay !== undefined) patch.can_display = u.canDisplay;
  if (u.supplier !== undefined) patch.supplier = u.supplier.trim().slice(0, 100) || null;
  if (u.company !== undefined) patch.company = u.company.trim().slice(0, 100) || null;
  if (u.note?.trim()) patch.solution = appendNote(job.solution as string | null, u.note, manilaToday());
  if (!Object.keys(patch).length) return { ok: false, error: "Nothing to change." };
  const moves = !!patch.status || "can_display" in patch, before = moves ? await offDisplayRepairs(job.plate_no as string) : 0;
  const { error } = await db.from("car_repairs").update(patch).eq("id", id);
  if (error) return { ok: false, error: `Could not save: ${error.message}` };
  if (patch.status) await event(id, "status", String(patch.status), by);
  if ("est_timeline" in patch) await event(id, "timeline", String(patch.est_timeline ?? ""), by);
  if (u.note?.trim()) await event(id, "note", u.note.trim(), by);
  if (patch.supplier !== undefined || patch.company !== undefined) await event(id, "edited", [u.supplier && `supplier ${u.supplier}`, u.company && `company ${u.company}`].filter(Boolean).join(", "), by);
  if ("can_display" in patch) await event(id, "display", displayText(u.canDisplay).toLowerCase(), by);
  return { ok: true, note: moves ? await repairsChanged(job.plate_no as string, before) : undefined };
}

export type RepairedResult = "repaired" | "failed" | "not_listed" | "not_for_repair" | "not_found";

/** "/repaired ABC1234" from the Telegram group (23 Dec 2026): the car is checked first, then every open repair of it is done. `message` is the answer to
 *  post as it is. A record that cannot be read is an error, never "does not exist". */
export async function repairedCar(plateText: string, by: Actor): Promise<{ result: RepairedResult; plate: string; message: string }> {
  const plate = normalizePlate(plateText), db = docsDb();
  const say = (result: RepairedResult, message: string) => ({ result, plate, message });
  const jobs = await db.from("car_repairs").select("id, ym, vehicle, problem, status").eq("plate_no", plate).eq("approval", "approved").order("created_at").order("id").limit(500);
  if (jobs.error) throw new Error(`The repairs could not be read: ${jobs.error.message}`);
  const open = (jobs.data ?? []).filter((r) => isOpen({ status: r.status as string | null, approval: "approved" }));
  if (!open.length) {
    const car = await db.from("docs_units").select("stock_state").eq("plate_no", plate).is("archived_at", null).order("arrival_date", { ascending: false, nullsFirst: false }).limit(1);
    if (car.error) throw new Error(`The cars could not be read: ${car.error.message}`);
    if (car.data?.[0]?.stock_state === "For repair") return say("not_listed", `⚠️ ${plate} is For repair, but no repair is listed in the app. Change its status on PRICELIST.`);
    const known = !!car.data?.length || (priceListSheetOn() && (await readPriceListValues()).some((r) => normalizePlate(r[8] || r[7]) === plate)); // some PRICELIST cars are not in the app
    return known ? say("not_for_repair", `ℹ️ ${plate} is not for repair.`) : say("not_found", `❌ ${plate} does not exist. Check the plate number.`);
  }
  const done: string[] = [], failed: string[] = [];
  for (const j of open) { // one at a time: the car's own status follows the last one
    const r = await updateRepair(j.id as string, { status: "DONE" }, by);
    if (r.ok) done.push(`• ${j.problem}`); else failed.push(`❌ Not saved: ${j.problem} (${r.error})`);
  }
  const car = [plate, open[0].ym, open[0].vehicle].filter(Boolean).join(" ");
  return say(failed.length ? "failed" : "repaired", [failed.length ? "⚠️ NOT ALL REPAIRS WERE SAVED" : "✅ REPAIRED", car, ...done, ...failed, `Marked done by ${by.name}`].join("\n"));
}
