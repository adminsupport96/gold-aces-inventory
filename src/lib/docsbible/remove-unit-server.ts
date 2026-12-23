import "server-only";
import { normalizePlate } from "@/lib/rules/plate";
import { docsBridge } from "@/lib/docs/bridge";
import { soldBefore } from "@/lib/docs/rebuy";
import { carFromSheet, sheetDetails } from "@/lib/pricelist/mirror";
import { docsDb } from "./review-server";

/** `stays`: the car is on the sheet, so it is still in the app, with only what its row says. */
export type RemoveUnitResult = { ok: true; message: string; stays: boolean; folderLeft?: boolean } | { ok: false; message: string };

/**
 * An Admin clears a car's data (the owner, 23 Dec 2026): what the app saved on it and its papers go, and the car stays, made again from its row, for as
 * long as it is on the price list sheet (PRICELIST or a NEW UNITS tab). A car on neither leaves the app. Nothing is written to a sheet.
 * The old record is archived (hidden, kept with who and when), its papers' rows, approvals and transmittal are dropped, its open concerns and sold
 * report closed, and its Drive folder goes to the Drive trash with every file in it (30 days to restore). Its repairs and its history stay.
 * Refused for a car with an AR (the receipts need it) and for a sold one (its papers are needed).
 */
export async function removeUnit(plate: string, actor: string): Promise<RemoveUnitResult> {
  const key = normalizePlate(plate);
  if (key.length < 5) return { ok: false, message: "Bad plate." };
  const db = docsDb();
  const [deals, sales] = await Promise.all([
    db.from("deal_units").select("deal_id").eq("plate_no", key).limit(1),
    db.from("car_sales").select("id").eq("plate_no", key).neq("stage", "cancelled").eq("is_reference", false).is("earlier_arrival_id", null).limit(1), // an uploaded AR makes one
  ]);
  const unread = deals.error ?? sales.error;
  if (unread) return { ok: false, message: `Could not check the car's sale: ${unread.message}` };
  if (deals.data?.length || sales.data?.length) return { ok: false, message: "This car has a sale or an AR, so its data cannot be cleared." };
  if (await soldBefore(key)) return { ok: false, message: "This car is sold, so its papers are kept." };
  const onSheet = !!(await sheetDetails(key)); // before anything is cleared: a sheet that cannot be read stops here
  const { data: units, error } = await db.from("docs_units").select("id").eq("plate_no", key).is("archived_at", null);
  if (error) return { ok: false, message: `Could not read the car: ${error.message}` };
  const { data: folder } = await db.from("unit_folders").select("plate_no, folder_id").eq("plate_no", key).maybeSingle();
  if (!units?.length && !folder) return { ok: false, message: "This car is not in the app." };
  const now = new Date().toISOString();
  if (units?.length) {
    const r = await db.from("docs_units").update({ archived_at: now, archived_by: actor, in_stock: false, updated_by: actor, last_change_source: "removed" }).in("id", units.map((u) => u.id));
    if (r.error) return { ok: false, message: `Could not clear the car: ${r.error.message}` };
  }
  // the Drive folder first: if it cannot go to the trash, the car is still cleared and the answer says where the folder is
  let driveNote = "", folderLeft = false;
  if (folder?.folder_id) {
    try { await docsBridge().trashFolder(String(folder.folder_id), key); driveNote = " Its Drive folder and the photos in it were moved to the Drive trash (30 days to restore)."; }
    catch (e) { folderLeft = true; driveNote = ` Its Drive folder could not be moved to the trash (${e instanceof Error ? e.message : "unknown"}): remove it in Drive.`; }
  }
  await db.from("folder_files").delete().eq("plate_no", key); // the photo list goes with the folder: the car starts clean
  if (folder) {
    const r = await db.from("unit_folders").delete().eq("plate_no", key);
    if (r.error) return { ok: false, message: `The car was cleared, but its folder row could not be dropped: ${r.error.message}` };
  }
  await Promise.all([
    db.from("unit_workflow").delete().eq("plate_no", key),
    db.from("unit_stage_approvals").delete().eq("plate_no", key),
    db.from("transmittals").delete().eq("plate_no", key),
    db.from("car_concerns").update({ fixed_at: now, fixed_by: actor }).eq("plate", key).is("fixed_at", null),
    db.from("sold_reports").update({ withdrawn_at: now, withdrawn_by: actor }).eq("plate", key).is("withdrawn_at", null),
  ]);
  // a failure here is not lost work: the car is made from its row when its page is opened
  const stays = onSheet && await carFromSheet(key).catch((e) => { console.error("clear car:", e instanceof Error ? e.message : e); return true; });
  await db.from("audit_logs").insert({ actor_id: actor, action: "unit.remove", entity: "docs_unit", entity_id: null, after: { plate: key, units: units?.length ?? 0, hadFolder: !!folder, folderTrashed: !!folder?.folder_id && !folderLeft, stays } });
  return { ok: true, message: `${stays ? `${key} was cleared. It shows only what the sheet says.` : `${key} was removed from the app.`}${driveNote}`, stays, folderLeft };
}
