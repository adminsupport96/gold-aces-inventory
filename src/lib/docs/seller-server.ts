import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaToday } from "@/lib/dates";
import { formatPlate } from "@/lib/cars/standards";
import { deedCarLines, type DeedInput } from "@/lib/deed/layout";
import { detectionsOf, type Car } from "./car";
import { isCompanyCase } from "./types";
import { carRecordOf, carRecords } from "./ocr/car-record";
import { checkCo, checkSeller, cleanWho, CO_COLUMN, CO_KEYS, coOwnerOf, NAME, PAYEE, cleanRep, REP, SELLER_COLUMN, sellerStart, sellerWarnings, withAbout, withAnswers, type AboutAnswers, type CoAnswers, type Seller, type SellerKey, WHO, WHO_KEYS, type WhoAnswers } from "./seller";
import { DETAIL_COLUMNS, detailsFromRow, type DetailColumns } from "./details-record";
import type { UnitDetails } from "./details";
import { docsDb } from "@/lib/docsbible/review-server";

type Admin = ReturnType<typeof createAdminClient>;
export type CarLines = Pick<DeedInput, "make_type" | "motor_no" | "serial_no" | "color" | "plate_no">;
/** What the seller sent: their details, (`about`) what they said about the car, (`who`) whether they own it and receive the payment, and (`co`) the co-owner's details. */
export type Answers = Partial<Record<SellerKey, string>> & { about?: AboutAnswers; who?: WhoAnswers; co?: CoAnswers };
const WHO_COLUMNS = [...WHO_KEYS.map((k) => WHO[k].column), PAYEE.column, NAME.column].join(", ");
/** `answers`: what the seller sent through the seller's link, not on the car record yet (null when none: it is saved as it is sent). */
export interface SellerView { saved: Seller; start: Seller; warnings: string[]; car: CarLines; hasRecord: boolean; answers: Answers | null; answeredAt: string | null; /** saved, with what the seller sent over it */ who: WhoAnswers; /** the second registered owner, with what the seller sent over it; null: one owner */ co: Seller | null; /** who signs for the company, blank until named; null: not a company's car */ rep: string | null }

/** The seller's details for the Seller card: the car record's saved columns, else the checked CR's and the owner's ID's readings. */
export async function loadSeller(car: Car, admin: Admin = createAdminClient()): Promise<SellerView> {
  const plate = car.folder.plate_no;
  const record = await carRecordOf(admin, plate).catch(() => null);
  // the seller's link's two columns are read on their own: before migration 20261218000100 is applied, the card still shows the saved details
  const [{ data }, { data: sent }, { data: whoRow }, { data: coRow }, { data: repRow }] = record ? await Promise.all([
    carRecords(admin).select(Object.values(SELLER_COLUMN).join(", ")).eq("id", record.id).maybeSingle(),
    carRecords(admin).select("seller_answers, seller_answered_at").eq("id", record.id).maybeSingle(),
    carRecords(admin).select(WHO_COLUMNS).eq("id", record.id).maybeSingle(), // on their own too: migrations 20261222000100 and 200, 20261223000200
    carRecords(admin).select(Object.values(CO_COLUMN).join(", ")).eq("id", record.id).maybeSingle(), // and migration 20261228000200
    carRecords(admin).select(REP.column).eq("id", record.id).maybeSingle(), // and migration 20261228000300
  ]) : [{ data: null }, { data: null }, { data: null }, { data: null }, { data: null }];
  const extra = (sent ?? {}) as Record<string, unknown>;
  const unit = { ...(record?.values ?? {}), ...((data as Record<string, string | null> | null) ?? {}) };
  const answers = extra.seller_answers && typeof extra.seller_answers === "object" ? extra.seller_answers as Answers : null;
  const ids = car.files.flatMap((f) => f.doc_types.filter((t) => t === "owner_id" || t === "representative_id")
    .flatMap((type) => (detectionsOf(f.details) ?? []).filter((d) => d.type === "government_id").slice(0, 1).map((detection) => ({ type, detection }))));
  const row = (whoRow ?? {}) as unknown as Record<string, unknown>;
  const who = cleanWho({ ...Object.fromEntries(WHO_KEYS.map((k) => [k, row[WHO[k].column]])), payee: row[PAYEE.column], name: row[NAME.column], ...cleanWho(answers?.who) });
  const { saved, start } = sellerStart(unit, ids, car.caseType), co = coOwnerOf((coRow ?? {}) as unknown as Record<string, string | null>, answers?.co);
  const rep = isCompanyCase(car.caseType) ? String((repRow as unknown as Record<string, unknown> | null)?.[REP.column] ?? "").trim() : null;
  return { saved, start, rep, warnings: sellerWarnings(withAnswers(start, answers), manilaToday(), who, co, rep), car: deedCarLines(unit, formatPlate(plate)), hasRecord: !!record, answers, answeredAt: answers ? (extra.seller_answered_at as string | null) ?? null : null, who, co };
}

/** The car's About-the-car answers as saved (the seller's form starts from them). */
export async function loadAbout(plate: string): Promise<UnitDetails> {
  const { data } = await docsDb().from("docs_units_current").select(DETAIL_COLUMNS).eq("plate_no", plate).maybeSingle();
  return detailsFromRow(data as DetailColumns | null);
}

/** The seller's details kept on the car record (never the name: it comes from the checked CR). Saved by themselves (22 Dec 2026): what the seller
 *  sent as soon as it is sent (`actor` null), and each box a person changes. Only the boxes given, over what the seller sent and still waits. */
export async function saveSeller(plate: string, input: Partial<Record<SellerKey, string>>, actor: string | null, admin: Admin = createAdminClient(), /** who is selling, as a person of Gold Aces set it on the card: it wins over what the seller sent */ staffWho?: WhoAnswers, /** the co-owner's boxes given; null: the car has one owner after all */ co?: CoAnswers | null, /** who signs for the company, when that box changed */ rep?: string): Promise<{ ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey, string>> }> {
  const record = await carRecordOf(admin, plate);
  if (!record) return { ok: false, message: "This car is not in Car Inventory yet." };
  const { data: waiting } = await carRecords(admin).select("seller_answers").eq("id", record.id).maybeSingle();
  const { about, who: rawWho, co: sentCo, ...sent } = (waiting as { seller_answers?: Answers | null } | null)?.seller_answers ?? {};
  const given = { ...sent, ...input };
  const checked = checkSeller(given);
  if (!checked.ok) return { ok: false, message: "Some boxes need a look.", errors: checked.errors };
  const second = checkCo({ ...sentCo, ...co });
  if (co !== null && !second.ok) return { ok: false, message: `The co-owner: ${Object.values(second.errors)[0]}` };
  const coValues = co === null ? Object.fromEntries(CO_KEYS.map((k) => [k, null])) : second.ok ? second.value : {};
  const patch = {
    ...Object.fromEntries((Object.keys(SELLER_COLUMN) as SellerKey[]).filter((k) => given[k] !== undefined).map((k) => [SELLER_COLUMN[k], checked.value[k]])),
    ...Object.fromEntries(CO_KEYS.filter((k) => coValues[k] !== undefined).map((k) => [CO_COLUMN[k], coValues[k]])),
    ...(rep === undefined ? {} : { [REP.column]: cleanRep(rep) || null }),
  };
  const by = { updated_by: actor, last_change_source: actor ? "app" : "seller link" };
  // who is selling, first: when it cannot be kept (its migrations not applied) nothing is saved, so the answers still wait
  const who = staffWho ?? cleanWho(rawWho);
  if (staffWho || Object.keys(who).length) {
    const { error } = await carRecords(admin).update({ ...Object.fromEntries(WHO_KEYS.filter((k) => staffWho || who[k]).map((k) => [WHO[k].column, who[k] ?? null])), [PAYEE.column]: who.payee ?? null, [NAME.column]: who.name ?? null, ...by }).eq("id", record.id);
    if (error) return { ok: false, message: `Could not save who is selling: ${error.message}` };
  }
  if (about && Object.keys(about).length) { // what the seller said about the car goes into About the car
    const { saveDetails } = await import("./workflow");
    await saveDetails(plate, withAbout(await loadAbout(plate), about), actor);
  }
  if (Object.keys(patch).length) {
    const { error } = await carRecords(admin).update({ ...patch, ...by }).eq("id", record.id);
    if (error) return { ok: false, message: `Could not save: ${error.message}` };
  }
  // what the seller sent no longer waits (on its own, so a database without migration 20261218000100 still saves)
  if (waiting && (waiting as { seller_answers?: unknown }).seller_answers) await carRecords(admin).update({ seller_answers: null, seller_answered_at: null, ...by }).eq("id", record.id);
  return { ok: true };
}

/** What the seller sent through the seller's link: kept apart first, so nothing is lost when saving it on the car record fails (saveSeller). */
export async function saveSellerAnswers(plate: string, answers: Answers, admin: Admin = createAdminClient(), /** who of Gold Aces typed them; null: the seller */ actor: string | null = null): Promise<boolean> {
  const record = await carRecordOf(admin, plate);
  if (!record) return false;
  const { error } = await carRecords(admin).update({ seller_answers: answers, seller_answered_at: new Date().toISOString(), updated_by: actor, last_change_source: actor ? "app" : "seller link" }).eq("id", record.id);
  if (error) throw new Error(error.message);
  return true;
}
