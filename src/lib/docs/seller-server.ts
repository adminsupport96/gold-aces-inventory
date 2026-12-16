import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaToday } from "@/lib/dates";
import { formatPlate } from "@/lib/cars/standards";
import { deedCarLines, type DeedInput } from "@/lib/deed/layout";
import { detectionsOf, type Car } from "./car";
import { carRecordOf, carRecords } from "./ocr/car-record";
import { checkSeller, SELLER_COLUMN, sellerStart, sellerWarnings, type Seller, type SellerKey } from "./seller";

type Admin = ReturnType<typeof createAdminClient>;
export type CarLines = Pick<DeedInput, "make_type" | "motor_no" | "serial_no" | "color" | "plate_no">;
export interface SellerView { saved: Seller; start: Seller; warnings: string[]; car: CarLines; hasRecord: boolean }

/** The seller's details for the Seller card: the car record's saved columns, else the checked CR's and the owner's ID's readings. */
export async function loadSeller(car: Car, admin: Admin = createAdminClient()): Promise<SellerView> {
  const plate = car.folder.plate_no;
  const record = await carRecordOf(admin, plate).catch(() => null);
  const { data } = record ? await carRecords(admin).select(Object.values(SELLER_COLUMN).join(", ")).eq("id", record.id).maybeSingle() : { data: null };
  const unit = { ...(record?.values ?? {}), ...((data as Record<string, string | null> | null) ?? {}) };
  const ids = car.files.flatMap((f) => f.doc_types.filter((t) => t === "owner_id" || t === "representative_id")
    .flatMap((type) => (detectionsOf(f.details) ?? []).filter((d) => d.type === "government_id").slice(0, 1).map((detection) => ({ type, detection }))));
  const { saved, start } = sellerStart(unit, ids, car.caseType);
  return { saved, start, warnings: sellerWarnings(start, manilaToday()), car: deedCarLines(unit, formatPlate(plate)), hasRecord: !!record };
}

/** A person saves the seller's details on the car record (never the name: it comes from the checked CR). */
export async function saveSeller(plate: string, input: Partial<Record<SellerKey, string>>, actor: string, admin: Admin = createAdminClient()): Promise<{ ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey, string>> }> {
  const checked = checkSeller(input);
  if (!checked.ok) return { ok: false, message: "Some boxes need a look.", errors: checked.errors };
  const record = await carRecordOf(admin, plate);
  if (!record) return { ok: false, message: "This car is not in Car Inventory yet." };
  const patch = Object.fromEntries((Object.keys(SELLER_COLUMN) as SellerKey[]).map((k) => [SELLER_COLUMN[k], checked.value[k]]));
  const { error } = await carRecords(admin).update({ ...patch, updated_by: actor, last_change_source: "app" }).eq("id", record.id);
  if (error) return { ok: false, message: `Could not save: ${error.message}` };
  return { ok: true };
}
