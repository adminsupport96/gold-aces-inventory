import "server-only";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { normalizePlate } from "@/lib/rules/plate";
import { loadSoldRows, soldSheetOn } from "@/lib/sold/sheet";
import { latestArrivals } from "@/lib/sold/to-move";
import { isEarlierFolder } from "./bridge";
import { earlierFolderName, soldSince } from "./earlier";
import { defaultDocsDeps, type DocsDeps } from "./service";

// A car Gold Aces sold and buys back (15 Dec 2026, migration 101). Add a car sees it by itself (soldBefore); saving keeps the first time round
// (keepEarlierArrival: the folder renamed "SOLD BEFORE · …", the papers, approvals and sale kept for the car's page) and the car starts fresh.

export interface SoldBefore { on: string | null; buyer: string | null }

/** Was the car of this plate (its latest arrival) sold? The app says Sold, its folder is in Sold units, or the sold units sheet has it SOLD since it arrived. */
export async function soldBefore(plate: string): Promise<SoldBefore | null> {
  const key = normalizePlate(plate), db = docsDb();
  const [{ data: unit }, { data: folder }, { data: sales }] = await Promise.all([
    db.from("docs_units_current").select("stock_state, state_on, arrival_date").eq("plate_no", key).maybeSingle(),
    db.from("unit_folders").select("location, match_status").eq("plate_no", key).maybeSingle(),
    db.from("car_sales").select("buyer, sold_on").eq("plate_no", key).neq("stage", "cancelled").is("earlier_arrival_id", null).order("sold_on", { ascending: false, nullsFirst: false }).limit(1),
  ]);
  if (!unit) return null;
  const sale = (sales as { buyer: string | null; sold_on: string | null }[] | null)?.[0];
  if (unit.stock_state === "Sold" || (folder?.match_status === "linked" && folder.location === "sold")) return { on: sale?.sold_on ?? (unit.state_on as string | null) ?? null, buyer: sale?.buyer ?? null };
  if (!soldSheetOn()) return null;
  const row = soldSince(await loadSoldRows().catch(() => []), key, (unit.arrival_date as string | null) ?? null);
  return row ? { on: row.fullPaidOn ?? row.reservedOn, buyer: row.buyer || null } : null;
}

type Row = Record<string, unknown>;

/** Each plate's latest kept earlier arrival (the arrival date of the car record Add a car set aside), for the new units tab: a row up to that
 *  date is the earlier time round's. `plate`: that plate only. Empty before migration 101. */
export async function keptArrivals(plate?: string): Promise<Map<string, string>> {
  const q = docsDb().from("car_earlier_arrivals").select("plate_no, workflow, unit:docs_units(arrival_date)");
  const { data, error } = await (plate ? q.eq("plate_no", normalizePlate(plate)) : q);
  if (error) return new Map();
  return latestArrivals(((data ?? []) as unknown as { plate_no: string; workflow: { sheet_arrived?: string } | null; unit: { arrival_date: string | null } | null }[]).map((r) => ({ plate: r.plate_no, arrived: r.unit?.arrival_date ?? r.workflow?.sheet_arrived ?? null })));
}

/**
 * A car added on Add a car that has a NEW UNITS row but no record in the app (22 Dec 2026), and arrived later than that row: the row is its earlier
 * time round, kept with the row's arrival date (`workflow.sheet_arrived`, there is no car record to take it from), so the car gets a new row.
 * The kept arrival's id, to take it back when the car is then not saved.
 */
export async function keepSheetRow(plate: string, arrived: string, actor: string): Promise<string> {
  const { data, error } = await docsDb().from("car_earlier_arrivals").insert({ plate_no: normalizePlate(plate), unit_id: null, workflow: { sheet_arrived: arrived }, created_by: actor }).select("id").single();
  fail("Could not keep the car's earlier row", error);
  return (data as { id: string }).id;
}
export async function dropKept(id: string): Promise<void> {
  fail("Could not take back the earlier row", (await docsDb().from("car_earlier_arrivals").delete().eq("id", id)).error);
}

/**
 * A car that left Gold Aces without a sale and came back (22 Dec 2026: sent to another display centre, a deal that fell through): its time round
 * so far is kept as an earlier arrival, as it was, for the car's page. Nothing is renamed or cleared: it never changed owner, so its folder, papers
 * and approvals stay with the car. Run again for the same car record: the kept one is not written twice.
 */
export async function keepCameBack(plate: string, actor: string): Promise<void> {
  const key = normalizePlate(plate), db = docsDb();
  const { data: unit } = await db.from("docs_units_current").select("id").eq("plate_no", key).maybeSingle();
  if (!unit) throw new Error(`${key} is not in Gold Aces.`);
  const [folderR, filesR, flowR, apprR, keptR] = await Promise.all([
    db.from("unit_folders").select("*").eq("plate_no", key).maybeSingle(),
    db.from("folder_files").select("*").eq("plate_no", key),
    db.from("unit_workflow").select("*").eq("plate_no", key).maybeSingle(),
    db.from("unit_stage_approvals").select("*").eq("plate_no", key),
    db.from("car_earlier_arrivals").select("id").eq("unit_id", unit.id as string).maybeSingle(),
  ]);
  for (const [what, r] of [["the folder", folderR], ["the papers", filesR], ["the approvals", flowR], ["the stage approvals", apprR], ["the earlier arrival", keptR]] as const) fail(`Could not read ${what}`, r.error);
  if (keptR.data) return;
  const folder = folderR.data as Row | null, linked = folder?.match_status === "linked" && !!folder.folder_id;
  fail("Could not keep the car's earlier time round", (await db.from("car_earlier_arrivals").insert({
    plate_no: key, unit_id: unit.id, sold_on: null, buyer: null, folder_id: linked ? folder!.folder_id : null, folder_name: linked ? folder!.folder_name ?? null : null, folder_url: linked ? folder!.folder_url ?? null : null,
    files: filesR.data ?? [], workflow: flowR.data ?? null, approvals: apprR.data ?? [], created_by: actor,
  })).error);
}

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

/**
 * The car's first time round is kept, then the car starts fresh for the new purchase: (1) its folder link, papers (with what was read on them),
 * approvals and first sale are saved as an earlier arrival; (2) its Drive folder is renamed "SOLD BEFORE · … · Mon YYYY" and stays where it is;
 * (3) the first sale is marked as the earlier arrival's; (4) the car's folder link, papers and approvals are cleared, so the next photo makes a
 * new folder in Available units. Nothing is cleared before the folder is renamed; running it again after a failure goes on where it stopped.
 */
export async function keepEarlierArrival(plate: string, actor: string, deps: DocsDeps = defaultDocsDeps()): Promise<{ folderName: string | null }> {
  const key = normalizePlate(plate), db = docsDb();
  const { data: unit } = await db.from("docs_units_current").select("id").eq("plate_no", key).maybeSingle();
  if (!unit) throw new Error(`${key} is not in Gold Aces.`);
  const [folderR, filesR, flowR, apprR, salesR, keptR] = await Promise.all([
    db.from("unit_folders").select("*").eq("plate_no", key).maybeSingle(),
    db.from("folder_files").select("*").eq("plate_no", key),
    db.from("unit_workflow").select("*").eq("plate_no", key).maybeSingle(),
    db.from("unit_stage_approvals").select("*").eq("plate_no", key),
    db.from("car_sales").select("id, buyer, sold_on").eq("plate_no", key).neq("stage", "cancelled").is("earlier_arrival_id", null).order("sold_on", { ascending: false, nullsFirst: false }),
    db.from("car_earlier_arrivals").select("id, folder_name").eq("unit_id", unit.id as string).maybeSingle(),
  ]);
  for (const [what, r] of [["the folder", folderR], ["the papers", filesR], ["the approvals", flowR], ["the stage approvals", apprR], ["the sale", salesR], ["the earlier arrival", keptR]] as const) fail(`Could not read ${what}`, r.error);
  const folder = folderR.data as Row | null, sales = (salesR.data ?? []) as { id: string; buyer: string | null; sold_on: string | null }[];
  const soldOn = sales[0]?.sold_on ?? manilaToday();
  // the folder to rename: the linked one, or the one Drive has for this plate when none was linked
  const found = folder?.match_status === "linked" && folder.folder_id ? { id: String(folder.folder_id), name: String(folder.folder_name ?? key), url: (folder.folder_url as string | null) ?? null } : await deps.bridge.findFolder(key).then((l) => (l.length === 1 ? l[0] : null));
  const newName = found ? (isEarlierFolder(found.name) ? found.name : earlierFolderName(found.name, soldOn)) : null;

  // 1. kept once per car record: a second run finds it and does not overwrite it with what is left
  let keptId = (keptR.data as { id: string } | null)?.id;
  if (!keptId) {
    const ins = await db.from("car_earlier_arrivals").insert({
      plate_no: key, unit_id: unit.id, sold_on: sales[0]?.sold_on ?? null, buyer: sales[0]?.buyer ?? null, folder_id: found?.id ?? null, folder_name: newName, folder_url: found?.url ?? null,
      files: filesR.data ?? [], workflow: flowR.data ?? null, approvals: apprR.data ?? [], created_by: actor,
    }).select("id").single();
    fail("Could not keep the car's first time round", ins.error);
    keptId = (ins.data as { id: string }).id;
  }
  // 2. the folder's new name (before anything is cleared: a refusal from Drive stops here)
  if (found && newName && found.name !== newName) await deps.bridge.renameFolder(found.id, newName);
  // 3. the first sale belongs to the earlier arrival
  if (sales.length) fail("Could not set the first sale aside", (await db.from("car_sales").update({ earlier_arrival_id: keptId }).in("id", sales.map((s) => s.id))).error);
  // 4. the car starts fresh (the papers' rows go with the folder link)
  fail("Could not clear the stage approvals", (await db.from("unit_stage_approvals").delete().eq("plate_no", key)).error);
  fail("Could not clear the approvals", (await db.from("unit_workflow").delete().eq("plate_no", key)).error);
  fail("Could not clear the papers", (await db.from("folder_files").delete().eq("plate_no", key)).error);
  fail("Could not clear the folder link", (await db.from("unit_folders").delete().eq("plate_no", key)).error);
  return { folderName: newName };
}

export interface EarlierArrival { id: string; soldOn: string | null; buyer: string | null; folderName: string | null; folderUrl: string | null; approvedAt: string | null; files: { id: string; filename: string; url: string | null; types: string[]; at: string | null; /** a payment paper of the first sale */ payment: boolean }[] }

/** The car's earlier arrivals, the latest first, for its page (read only). */
export async function loadEarlierArrivals(plate: string): Promise<EarlierArrival[]> {
  const { data, error } = await docsDb().from("car_earlier_arrivals").select("id, sold_on, buyer, folder_name, folder_url, files, workflow").eq("plate_no", normalizePlate(plate)).order("created_at", { ascending: false });
  if (error) return []; // before migration 101 there is no such table: the page shows no earlier arrival
  return ((data ?? []) as Row[]).map((r) => ({
    id: String(r.id), soldOn: (r.sold_on as string | null) ?? null, buyer: (r.buyer as string | null) ?? null, folderName: (r.folder_name as string | null) ?? null, folderUrl: (r.folder_url as string | null) ?? null,
    approvedAt: ((r.workflow as Row | null)?.docs_approved_at as string | null) ?? null,
    files: ((r.files as Row[] | null) ?? []).map((f) => ({ id: String(f.id), filename: String(f.filename ?? ""), url: (f.drive_url as string | null) ?? null, types: (f.doc_types as string[] | null) ?? [], at: (f.created_at as string | null) ?? null, payment: !!f.archive })),
  }));
}
