"use server";

import { refreshBibleSheet } from "@/lib/bible/sheet";
import { refreshClientsSheet } from "@/lib/clients/sheet";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireModule, requireModuleFor, requireAdmin, requireAnyModule } from "@/lib/auth";
import { addsCars, approvesOut, editsPapers, editsTransfer, isAdmin, movesToSold, seesBuyingPrice, type Role } from "@/lib/roles";
import { deleteArchiveFile } from "@/lib/docs/archive";
import { setTransferTag, removeFile, replaceFile, resetFile, editReading, reviewFlag, chooseFolder, defaultDocsDeps, docsErrorText, ensureCarFolder, linkFolder, loadCar, previewCarFolder, type FolderPreview, moveToSold, readPending, refreshFolders, scanFolder, setCase, setFileTypes, type MoveResult, type ReadProgress } from "@/lib/docs/service";
import { CASE_LABELS, CASES, CHOOSABLE, type CaseType, type DocType } from "@/lib/docs/types";
import { runOcrQueue, tellUntyped } from "@/lib/docs/ocr/queue";
import { confirmOrcr, applyPaperValue } from "@/lib/docs/ocr/confirm";
import { CR_FIELDS, OR_FIELDS, type OrcrField } from "@/lib/docs/ocr/fields";
import { approveStage, loadStageApprovals, withdrawStage } from "@/lib/docs/stage-approval";
import { loadCarFacts } from "@/lib/cars/car-file";
import { isTransferTag } from "@/lib/docs/transfer-papers";
import { outCheck, transferCheck } from "@/lib/docs/stage-checks";
import { allowed } from "@/lib/docs/stage";
import { stageFor } from "@/lib/docs/stage-server";
import { fileCarReceipts, fileDealReceipts } from "@/lib/docs/receipts-drive";
import { carAdded } from "@/lib/notify/events";
import { appUrl } from "@/lib/notify";
import { tellGroup } from "@/lib/notify/group";
import { repairsAddedText } from "@/lib/notify/group-text";
import { unitForFolder } from "@/lib/docsbible/unit-lookup";
import { removeUnit } from "@/lib/docsbible/remove-unit-server";
import { addUnit, unitStatus, type AddUnitResult, type UnitStatus } from "@/lib/docsbible/add-unit-server";
import { priceListSheetOn } from "@/lib/pricelist/sheet";
import { dropKept, keepCameBack, keepEarlierArrival, keepSheetRow, soldBefore } from "@/lib/docs/rebuy";
import { askedOnAddACar, checkNewUnit } from "@/lib/docsbible/add-unit";
import { markRegisterSold, setRegisterClassification, syncRegister } from "@/lib/docsbible/sync";
import { releaseTransfer, deliverTransfer } from "@/lib/transfers/steps-server";
import { handoffOf, isSoldCar } from "@/lib/transfers/handoff";
import type { Rule } from "@/lib/docs/stage";
import { adminFix, afterReading, handoffUnit, returnUnit, saveDetails, setHandoffChecked, type StepResult } from "@/lib/docs/workflow";
import { normalizePlate } from "@/lib/rules/plate";
import { manilaToday } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { carFromSheet } from "@/lib/pricelist/mirror";
import { newUnitOnSheet, putOnPriceList, sendWhenReady } from "@/lib/pricelist/send";
import { loadSales } from "@/lib/sold/sheet";
import { isRepairKey, OTHER_MAX, repairProblems, TYPED_MAX } from "@/lib/repairs/checklist";
import { reportRepairs } from "@/lib/repairs/server";
import { featureOn } from "@/lib/features";
import { loadSeller, saveSeller } from "@/lib/docs/seller-server";
import { fixConcern, raiseConcern } from "@/lib/docs/concerns";
import { sellerLinkFor } from "@/lib/docs/seller-link";
import { sellerFormOf, takeSellerAnswers, type SellerFormStart, type SendResult } from "@/lib/docs/seller-form-server";
import { cleanWho, REP, type SellerKey } from "@/lib/docs/seller";
import { isBuyingPayment } from "@/lib/cars/buying-payment";
import { loadBuyingForms, type BuyingForms } from "@/lib/deed/buying-forms";
import { carRecordOf, carRecords } from "@/lib/docs/ocr/car-record";

export type Done = { ok: true; message: string } | { ok: false; message: string };
const plateSchema = z.string().min(5).max(20);

/** The rules for this car right now. The server enforces them, so pressing a button out of order never works, whatever the page showed. */
async function rulesFor(plate: string) {
  const stage = await stageFor(plate);
  if (!stage) throw new Error("This car is not in Documents.");
  return stage.rules;
}

/** The rules of the handoff steps: from the car's documents stage when it has a folder, otherwise from the handoff itself (a sold car with no folder goes through the transfer too). */
async function handoffRules(plate: string): Promise<{ handoff: Rule; markReturned: Rule }> {
  const stage = await stageFor(plate);
  if (stage) return stage.rules;
  const h = await handoffOf(plate), out = !!h?.handedOffAt && !h.backAt;
  return {
    handoff: !(await isSoldCar(plate)) ? { allowed: false, reason: "Mark the car as Sold first.", adminOverride: false } : out ? { allowed: false, reason: "Already handed off.", adminOverride: false } : { allowed: true, reason: null },
    markReturned: out ? { allowed: true, reason: null } : { allowed: false, reason: h?.backAt ? "The papers are already back." : "The papers have not been handed off.", adminOverride: false },
  };
}

async function guard<T>(fn: () => Promise<T>, fail: (message: string) => T): Promise<T> {
  try { return await fn(); } catch (err) {
    if (typeof err === "object" && err && "digest" in err) throw err; // redirects and 403s from requireRole
    return fail(docsErrorText(err));
  }
}

/** Reads the Available and Sold folders so every car has a row. */
export async function refreshFoldersAction(): Promise<Done> {
  await requireModule("documents");
  return guard<Done>(async () => {
    const r = await refreshFolders();
    revalidatePath("/documents");
    return { ok: true as const, message: `${r.folders} car folders found${r.duplicates ? `, ${r.duplicates} plate${r.duplicates === 1 ? "" : "s"} with more than one folder` : ""}${r.skipped ? `, ${r.skipped} folder${r.skipped === 1 ? "" : "s"} without a plate in the name skipped` : ""}.` };
  }, (message) => ({ ok: false as const, message }));
}

/** Looks at the folder's files again (new photos added in Drive show up and wait to be read). */
export async function rescanAction(plate: string): Promise<Done> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const { added, removed } = await scanFolder(p.data);
    revalidatePath(`/documents/${normalizePlate(p.data)}`);
    const said = [added ? `${added} new file${added === 1 ? "" : "s"} found` : "", removed ? `${removed} file${removed === 1 ? "" : "s"} no longer in the folder, removed from the list` : ""].filter(Boolean).join("; ");
    return { ok: true as const, message: said ? `${said}.` : "The folder has not changed." };
  }, (message) => ({ ok: false as const, message }));
}

/**
 * A quiet look at the car's Drive folder, asked by the car page every minute or so while it is open (no message): new photos put straight into
 * the folder are listed and sent to the scanner, and photos taken out of the folder disappear from the page. Returns whether anything changed.
 */
export async function syncFolderAction(plate: string): Promise<{ changed: boolean }> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { changed: false };
  try {
    // every open page of this car asks once a minute: one look at the Drive folder every 2 minutes is enough, whoever is watching
    const { data: last } = await createAdminClient().from("unit_folders").select("scanned_at").eq("plate_no", normalizePlate(p.data)).maybeSingle();
    if (last?.scanned_at && Date.now() - new Date(last.scanned_at as string).getTime() < 120_000) return { changed: false };
    const { added, removed } = await scanFolder(p.data);
    if (added > 0) after(() => tellUntyped(createAdminClient(), normalizePlate(p.data), undefined, manilaToday())); // new photos in Drive wait for someone to say what they are
    if (added || removed) revalidatePath(`/documents/${normalizePlate(p.data)}`);
    return { changed: added + removed > 0 };
  } catch { return { changed: false }; }
}

/** Reads the next couple of photos. The page calls this again until nothing is waiting. */
export async function readNextAction(plate: string, retryFailed = false): Promise<ReadProgress> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { read: 0, remaining: 0, waitSeconds: null, error: "Bad plate." };
  return guard<ReadProgress>(async () => {
    const rule = (await rulesFor(p.data)).scan;
    if (!rule.allowed) return { read: 0, remaining: 0, waitSeconds: null, error: rule.reason };
    const r = await readPending(p.data, { retryFailed });
    if (r.remaining) after(() => runOcrQueue());
    revalidatePath(`/documents/${normalizePlate(p.data)}`);
    return r;
  }, (error) => ({ read: 0, remaining: 0, waitSeconds: null, error }));
}

/** Who may work on a file depends on its stage: the IN papers need the Car documents module, the OUT papers the OUT module (Sales, Online Marketing, Documentation), the papers back from the transfer the transfer module. */
async function requireFileModule(fileId: string) {
  const { data } = z.uuid().safeParse(fileId).success ? await createAdminClient().from("folder_files").select("stage").eq("id", fileId).maybeSingle() : { data: null };
  const stage = data?.stage ?? "in";
  return requireModule(stage === "out" ? "upload" : stage === "transfer" ? "transfer" : "documents");
}

/** A photo of approved papers (IN, OUT or the papers back from the transfer) is changed only by an Admin; the page locks it too. A late paper can still be added. */
async function approvedLock(fileId: string, role: Role): Promise<string | null> {
  if (isAdmin(role) || !z.uuid().safeParse(fileId).success) return null;
  const { data } = await createAdminClient().from("folder_files").select("plate_no, stage").eq("id", fileId).maybeSingle();
  if (!data) return null;
  if (data.stage === "out" || data.stage === "transfer") return (await loadStageApprovals(data.plate_no))[data.stage as "out" | "transfer"] ? "This stage is approved. Ask an Admin to take the approval back first." : null;
  return (await inApproved(data.plate_no)) ? "The IN documents are approved. Ask an Admin to take the approval back first." : null;
}
const inApproved = async (plate: string) => !!(await createAdminClient().from("unit_workflow").select("docs_approved_at").eq("plate_no", normalizePlate(plate)).maybeSingle()).data?.docs_approved_at;

export async function setFileTypesAction(fileId: string, types: string[] | null): Promise<Done> {
  const user = await requireFileModule(fileId);
  { const lock = await approvedLock(fileId, user.role); if (lock) return { ok: false, message: lock }; }
  const id = z.uuid().safeParse(fileId);
  if (!id.success) return { ok: false, message: "Bad file." };
  const chosen = types ? types.filter((t): t is DocType => (CHOOSABLE as string[]).includes(t)) : null;
  if (types && chosen && chosen.length === 0) return { ok: false, message: "Choose at least one type." };
  return guard<Done>(async () => {
    await setFileTypes(id.data, chosen, user.id);
    after(() => runOcrQueue()); // an OR or CR just picked is read now
    const { data: f } = await createAdminClient().from("folder_files").select("plate_no").eq("id", id.data).maybeSingle();
    if (f) after(() => afterReading(f.plate_no).catch(() => undefined)); // a paper named: the team is told when the car's papers are all in
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: chosen ? "Saved." : "Back to what was read." };
  }, (message) => ({ ok: false as const, message }));
}

const patchSchema = z.object({
  documentNumber: z.string().max(120).optional(), plate: z.string().max(120).optional(), motorNo: z.string().max(120).optional(), chassisNo: z.string().max(120).optional(),
  ownerName: z.string().max(120).optional(), holderName: z.string().max(120).optional(), sellerName: z.string().max(120).optional(), buyerName: z.string().max(120).optional(),
  secretaryName: z.string().max(120).optional(), representativeName: z.string().max(120).optional(), idType: z.string().max(120).optional(), validUntil: z.string().max(10).optional(), lender: z.string().max(120).optional(),
  copy: z.enum(["original", "photocopy"]).nullable().optional(), orKind: z.enum(["registration", "last"]).nullable().optional(), deedKind: z.enum(["open", "closed"]).nullable().optional(), notarized: z.boolean().nullable().optional(), noDamage: z.boolean().optional(),
}).strict();

/** The staff correct what the bot read on one document of a photo. */
export async function editReadingAction(fileId: string, index: number, patch: unknown): Promise<Done> {
  const user = await requireFileModule(fileId);
  { const lock = await approvedLock(fileId, user.role); if (lock) return { ok: false, message: lock }; }
  const id = z.uuid().safeParse(fileId), p = patchSchema.safeParse(patch);
  if (!id.success || !p.success || !Number.isInteger(index) || index < 0 || index > 9) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    await editReading(id.data, index, p.data, user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Saved. The warnings were checked again." };
  }, (message) => ({ ok: false as const, message }));
}

/** Read one photo again from scratch. */
export async function rescanFileAction(fileId: string): Promise<Done> {
  const user = await requireFileModule(fileId);
  { const lock = await approvedLock(fileId, user.role); if (lock) return { ok: false, message: lock }; }
  const id = z.uuid().safeParse(fileId);
  if (!id.success) return { ok: false, message: "Bad file." };
  return guard<Done>(async () => {
    const plate = await resetFile(id.data, user.id);
    after(() => runOcrQueue());
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: `Reading it again (${plate}). You'll check it in a moment.` };
  }, (message) => ({ ok: false as const, message }));
}

/** A paper's photo replaced by the new one just uploaded (the original, a clearer photo, a renewed paper): the old goes to the Drive trash, one history line says so. */
export async function replaceFileAction(oldId: string, newId: string): Promise<Done> {
  const user = await requireFileModule(oldId);
  const ids = z.tuple([z.uuid(), z.uuid()]).safeParse([oldId, newId]);
  if (!ids.success) return { ok: false, message: "Bad file." };
  // the same paper takes its place (replaceFile checks it), so this is allowed on approved papers too: a clearer photo or a renewed OR (22 Dec 2026)
  return guard<Done>(async () => {
    const r = await replaceFile(ids.data[0], ids.data[1], user.id);
    await afterReading(r.plate).catch(() => undefined); // the papers' state as after any upload (approved once every needed paper is in)
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Replaced. The old photo is in the Drive trash for 30 days." };
  }, (message) => ({ ok: false as const, message }));
}

/** Remove a photo from the car's folder (Drive trash, restorable for 30 days). Documentation and Admin work in this module; the server asks for the module again. */
export async function removeFileAction(fileId: string): Promise<Done> {
  const user = await requireFileModule(fileId);
  { const lock = await approvedLock(fileId, user.role); if (lock) return { ok: false, message: lock }; }
  const id = z.uuid().safeParse(fileId);
  if (!id.success) return { ok: false, message: "Bad file." };
  return guard<Done>(async () => {
    const r = await removeFile(id.data, user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: `${r.name} was removed. It stays in the Drive trash for 30 days.` };
  }, (message) => ({ ok: false as const, message }));
}

/** "Checked, this is fine" on a warning (or take it back). */
export async function reviewFlagAction(fileId: string, flag: string, accept: boolean): Promise<Done> {
  const user = await requireFileModule(fileId);
  { const lock = await approvedLock(fileId, user.role); if (lock) return { ok: false, message: lock }; }
  const id = z.uuid().safeParse(fileId);
  if (!id.success || typeof flag !== "string" || !flag || flag.length > 300) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    await reviewFlag(id.data, flag, !!accept, user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: accept ? "Marked as checked." : "The warning is back." };
  }, (message) => ({ ok: false as const, message }));
}

const ORCR_FIELDS = [...new Set([...CR_FIELDS, ...OR_FIELDS])] as [OrcrField, ...OrcrField[]];
const confirmSchema = z.object({
  values: z.partialRecord(z.enum(ORCR_FIELDS), z.string().max(300)), // the owner's address runs to 300
  asPrinted: z.array(z.enum(ORCR_FIELDS)).max(ORCR_FIELDS.length),
  copy: z.enum(["original", "photocopy"]),
});

/** A person checked the details read from an OR or CR against the paper and confirms them (Buying, Documentation; the transfer's: Documentation). */
export async function confirmOrcrAction(fileId: string, input: unknown): Promise<Done & { fields?: Partial<Record<OrcrField, string>> }> {
  const user = await requireFileModule(fileId);
  const id = z.uuid().safeParse(fileId);
  const body = confirmSchema.safeParse(input);
  if (!id.success || !body.success) return { ok: false, message: "Bad request." };
  const { data: file } = await createAdminClient().from("folder_files").select("plate_no, stage").eq("id", id.data).maybeSingle();
  if (!file) return { ok: false, message: "That paper was not found." };
  if (!(file.stage === "transfer" ? editsTransfer(user.role) : editsPapers(user.role))) return { ok: false, message: "Buying and Documentation check the OR and CR." };
  return guard<Done & { fields?: Partial<Record<OrcrField, string>> }>(async () => {
    const r = await confirmOrcr(id.data, body.data, user.id);
    if (!r.ok) return { ok: false as const, message: r.error ?? "Some boxes need a look.", fields: r.fields };
    revalidatePath(`/documents/${file.plate_no}`);
    revalidatePath("/cars");
    return { ok: true as const, message: "Checked. Thank you." };
  }, (message) => ({ ok: false as const, message }));
}

/** "Use the paper's value": Car Inventory takes the value a person confirmed on this OR/CR, for one box (Buying, Documentation). */
export async function applyPaperValueAction(fileId: string, field: string): Promise<Done> {
  const user = await requireModule("documents");
  const id = z.uuid().safeParse(fileId);
  const f = z.enum(ORCR_FIELDS).safeParse(field);
  if (!id.success || !f.success) return { ok: false, message: "Bad request." };
  if (!editsPapers(user.role)) return { ok: false, message: "Buying and Documentation settle the differences." };
  return guard<Done>(async () => {
    const plate = await applyPaperValue(id.data, f.data, user.id);
    revalidatePath(`/documents/${plate}`);
    revalidatePath("/cars");
    return { ok: true as const, message: "Car Inventory now has the paper's value." };
  }, (message) => ({ ok: false as const, message }));
}

const sellerSchema = z.object({ address: z.string().max(400), idType: z.string().max(100), idNo: z.string().max(100), idExpiry: z.string().max(20), contact: z.string().max(100), email: z.string().max(200) }).partial().strict();
const coSchema = sellerSchema.extend({ name: z.string().max(200).optional() }).nullable().optional();

/** The seller's details on the car record: the owner's address and ID, the contact and email (Buying, Documentation). */
export async function saveSellerAction(plate: string, input: unknown, /** who is selling, when that is what changed */ who?: unknown, /** the co-owner's boxes that changed; null removes them */ co?: unknown, /** who signs for the company, when that changed */ rep?: unknown): Promise<Done & { errors?: Partial<Record<SellerKey, string>> }> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  const body = sellerSchema.safeParse(input), second = coSchema.safeParse(co), signs = z.string().max(REP.max).optional().safeParse(rep);
  if (!p.success || !body.success || !second.success || !signs.success) return { ok: false, message: "Bad request." };
  if (!editsPapers(user.role)) return { ok: false, message: "Buying and Documentation keep the seller's details." };
  const key = normalizePlate(p.data);
  return guard<Done & { errors?: Partial<Record<SellerKey, string>> }>(async () => {
    const r = await saveSeller(key, body.data, user.id, undefined, who === undefined ? undefined : cleanWho(who), second.data, signs.data);
    if (!r.ok) return { ok: false as const, message: r.message, errors: r.errors };
    revalidatePath(`/documents/${key}`);
    refreshClientsSheet();
    return { ok: true as const, message: "Saved." };
  }, (message) => ({ ok: false as const, message }));
}

/** What the seller was paid (in full, an initial payment, or the car only reserved), chosen on the car's page (the roles that see the buying price). The history says it
 *  changed, not what it says: every role reads the history. */
export async function setBuyingPaymentAction(plate: string, value: string): Promise<Done> {
  const user = await requireModuleFor("documents", seesBuyingPrice);
  const p = plateSchema.safeParse(plate);
  if (!p.success || !isBuyingPayment(value)) return { ok: false, message: "Choose Fully paid, Initial payment or Reserved." };
  const key = normalizePlate(p.data);
  return guard<Done>(async () => {
    const admin = createAdminClient();
    const record = await carRecordOf(admin, key);
    if (!record) return { ok: false as const, message: "This car is not in Car Inventory yet." };
    const { error } = await carRecords(admin).update({ buying_payment: value, updated_by: user.id, last_change_source: "app" }).eq("id", record.id);
    if (error) return { ok: false as const, message: `Could not save: ${error.message}` };
    await admin.from("audit_logs").insert({ actor_id: user.id, action: "docs.buying_payment", entity: "unit_folder", entity_id: null, after: { plate: key } });
    revalidatePath(`/documents/${key}`);
    return { ok: true as const, message: "Saved." };
  }, (message) => ({ ok: false as const, message }));
}

export async function setCaseAction(plate: string, value: string): Promise<Done> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  const caseType = value === "auto" ? null : (CASES as readonly string[]).includes(value) ? (value as CaseType) : undefined;
  if (caseType === undefined) return { ok: false, message: "Unknown case." };
  if (!isAdmin(user.role) && (await inApproved(p.data))) return { ok: false, message: "The IN documents are approved. Ask an Admin to take the approval back first." };
  return guard<Done>(async () => {
    await setCase(p.data, caseType, user.id);
    if (caseType) await setRegisterClassification(p.data, caseType, user.id).catch(() => undefined);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Saved." };
  }, (message) => ({ ok: false as const, message }));
}

/** Searches Drive for this plate's folder again. */
export async function relinkAction(plate: string): Promise<Done> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const key = normalizePlate(p.data);
    const { data: row } = await createAdminClient().from("unit_folders").select("plate_display, deal_id").eq("plate_no", key).maybeSingle();
    const result = await linkFolder(row?.plate_display ?? p.data, row?.deal_id ?? null);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: result === "linked" ? "Folder found and linked." : result === "none" ? "No folder with this plate yet." : "More than one folder matches. Choose the right one." };
  }, (message) => ({ ok: false as const, message }));
}

export async function chooseFolderAction(plate: string, folderId: string): Promise<Done> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success || !folderId) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    await chooseFolder(p.data, folderId);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Folder linked." };
  }, (message) => ({ ok: false as const, message }));
}

export async function moveToSoldAction(plate: string, confirmIncomplete: boolean): Promise<MoveResult> {
  const user = await requireModuleFor("upload", movesToSold);
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, error: "Bad plate." };
  return guard<MoveResult>(async () => {
    const rule = (await rulesFor(p.data)).moveToSold;
    if (!allowed(rule, isAdmin(user.role))) return { ok: false as const, error: rule.reason ?? "This car cannot be moved yet." };
    // an Admin going past a rule must say so: the confirmation lists what is open (the page asks for it)
    if (!rule.allowed && !confirmIncomplete) return { ok: false as const, needsConfirm: true as const, missing: [rule.reason ?? "Not ready"] };
    const r = await moveToSold(p.data, user.id, confirmIncomplete);
    if (r.ok) { await markRegisterSold(p.data, user.id).catch(() => undefined); revalidatePath("/documents", "layout"); }
    return r;
  }, (error) => ({ ok: false as const, error }));
}

// ---------------- details, approval and handoff ----------------

export type StepOutcome = { ok: true; message: string } | { ok: false; needsConfirm: true; missing: string[] } | { ok: false; message: string };
const outcome = (r: StepResult, message: string): StepOutcome => (r.ok ? { ok: true, message } : "needsConfirm" in r ? r : { ok: false, message: r.error });

export async function saveDetailsAction(plate: string, data: unknown): Promise<Done> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    await saveDetails(p.data, data, user.id);
    revalidatePath(`/documents/${normalizePlate(p.data)}`);
    return { ok: true as const, message: "Details saved." };
  }, (message) => ({ ok: false as const, message }));
}

export async function setHandoffCheckedAction(plate: string, keys: string[]): Promise<Done> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate);
  if (!p.success || !Array.isArray(keys)) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    await setHandoffChecked(p.data, keys, user.id);
    revalidatePath(`/documents/${normalizePlate(p.data)}`);
    return { ok: true as const, message: "Saved." };
  }, (message) => ({ ok: false as const, message }));
}

export async function handoffAction(plate: string, note: string, confirmIncomplete: boolean, checked?: string[]): Promise<StepOutcome> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<StepOutcome>(async () => {
    const rule = (await handoffRules(p.data)).handoff;
    if (!rule.allowed) return { ok: false as const, message: rule.reason ?? "This cannot be handed off yet." };
    const r = await handoffUnit(p.data, String(note ?? ""), user.id, confirmIncomplete, undefined, Array.isArray(checked) ? checked.map(String) : undefined);
    if (r.ok) { revalidatePath("/documents", "layout");}
    return outcome(r, "Handed off. You'll be reminded every 3 days until it is done.");
  }, (message) => ({ ok: false as const, message }));
}

export async function returnUnitAction(plate: string): Promise<Done> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const rule = (await handoffRules(p.data)).markReturned;
    if (!rule.allowed) return { ok: false as const, message: rule.reason ?? "This cannot be marked as done." };
    const r = await returnUnit(p.data, user.id);
    if (!r.ok) return { ok: false as const, message: "error" in r ? r.error : "Could not do that." };
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Marked as done. No more reminders for this car." };
  }, (message) => ({ ok: false as const, message }));
}

// ---------------- adding documents by plate ----------------

/** What adding documents for this plate would do: an existing folder, or a new one named from the inventory. */
export async function previewAddAction(plate: string): Promise<FolderPreview> {
  await requireModule("documents");
  const p = z.string().min(1).max(20).safeParse(plate);
  if (!p.success) return { state: "invalid", message: "Type the plate number." };
  try { return await previewCarFolder(p.data, defaultDocsDeps(), unitForFolder); }
  catch (err) { return { state: "invalid", message: docsErrorText(err) }; }
}

/** A car of the new units tabs, to start Add a car from: its tab, row, details and remarks. */
export type SheetRowStart = { tab: string; row: number; details: Record<string, string>; remarks: string; /** when that row's car arrived: a car added with a later arrival gets a new row */ arrived: string | null };
/** The details of a car that stay the same from one time round to the next: all its row on the sheet gives a car added again. */
const SAME_CAR = ["make", "model_variant", "year_model", "color", "trans", "fuel", "body_type"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Is this plate already in Gold Aces? (Asked when the plate is checked on the Add a car page.) Not in the app but on a new units tab
 *  (22 Dec 2026: the sheet mirror had not made it): that row, so the form starts from it instead of being typed again. Not in the app but SOLD on the
 *  sold units sheet (22 Dec 2026): a warning only, never a block: a car Gold Aces sold can be bought back (cash or trade-in) and comes in again. */
export async function unitStatusAction(plate: string): Promise<UnitStatus & { sheet?: SheetRowStart; soldEarlier?: { month: string; buyer: string | null } }> {
  await requireModule("documents");
  const p = z.string().min(1).max(20).safeParse(plate);
  if (!p.success) return { exists: false };
  const s = await unitStatus(p.data);
  if (s.exists) return { ...s, soldBefore: await soldBefore(p.data).catch(() => null) }; // a car that was sold: Gold Aces is buying it back
  const key = normalizePlate(p.data);
  const [u, sales] = await Promise.all([newUnitOnSheet(p.data).catch(() => null), loadSales().catch(() => [])]);
  const sale = sales.filter((x) => x.plate === key && x.status === "SOLD").sort((x, y) => y.on.localeCompare(x.on))[0];
  const soldEarlier = sale ? { month: `${MON[Number(sale.on.slice(5, 7)) - 1] ?? ""} ${sale.on.slice(0, 4)}`.trim(), buyer: sale.buyer || null } : undefined;
  if (!u) return { ...s, soldEarlier };
  // a car added here is a new arrival (22 Dec 2026, the owner: it may be bought again): only what stays the same is taken, not its arrival or mileage
  const details = Object.fromEntries(Object.entries(u.details).filter(([k]) => SAME_CAR.includes(k)));
  return { ...s, soldEarlier, sheet: { tab: u.tab, row: u.row, details, remarks: u.remarks, arrived: u.arrived } };
}

const detailsSchema = z.object({
  make: z.string().max(120), model_variant: z.string().max(160), year_model: z.string().max(10), color: z.string().max(120),
  body_type: z.string().max(60).optional(), trans: z.string().max(10).optional(), fuel: z.string().max(40).optional(), mileage: z.string().max(40).optional(), category: z.string().max(60).optional(),
  reg_owner_name: z.string().max(160).optional(), reg_owner_address: z.string().max(300).optional(), buying_source: z.string().max(40).optional(), spare_key: z.string().max(40).optional(), cs_no: z.string().max(40).optional(),
  mo_file: z.string().max(120).optional(), awarded_to: z.string().max(120).optional(), encumbrance: z.string().max(120).optional(), arrival_date: z.string().max(20).optional(),
  buying_price: z.string().max(30).optional(), buying_below_price: z.string().max(30).optional(), buying_payment: z.enum(["paid", "initial", "reserved"]).optional(),
  seller_contact: z.string().max(60).optional(), seller_email: z.string().max(120).optional(), or_expiry: z.string().max(20).optional(), owner_no: z.string().max(2).optional(),
  seller_id_type: z.string().max(60).optional(), seller_id_no: z.string().max(60).optional(), seller_id_expiry: z.string().max(20).optional(),
  co_owner_name: z.string().max(160).optional(), co_owner_address: z.string().max(300).optional(), co_owner_id_type: z.string().max(60).optional(), co_owner_id_no: z.string().max(60).optional(), co_owner_id_expiry: z.string().max(20).optional(),
  company_rep_name: z.string().max(160).optional(),
  /** how Gold Aces buys it: the car's case (Regular = clean), saved on its folder */
  bought_as: z.enum(["clean", "encumbered", "company", "company_encumbered"]).optional(),
}).strict();

const repairsSchema = z.object({ keys: z.array(z.string().refine(isRepairKey)).max(200), other: z.record(z.string(), z.string().max(OTHER_MAX)), typed: z.string().max(TYPED_MAX).optional() }).strict();

/** The car's details are saved: a new car of the Docs Bible. The Buying team only (17 Dec 2026). The repairs ticked go to the Repairs page as one report, started right away. */
export async function addUnitAction(plate: string, details: unknown, repairs?: unknown, /** "Bring it in again": the car is in Gold Aces, not sold, and came back */ again?: boolean): Promise<AddUnitResult & { repairNote?: string; sheetNote?: string; boughtBackNote?: string }> {
  const user = await requireModuleFor("documents", addsCars);
  const p = z.string().min(1).max(20).safeParse(plate), d = detailsSchema.safeParse(details), rp = repairsSchema.safeParse(repairs ?? { keys: [], other: {} });
  if (!p.success || !d.success) return { ok: false, message: "Some details are too long or missing." };
  if (!rp.success) return { ok: false, message: "The repairs list is out of date. Reload the page and tick them again." };
  // the buying prices are kept only from the roles that may see them (the form shows their boxes to those roles only)
  const { bought_as: boughtAs, ...fields } = d.data;
  const typed = seesBuyingPrice(user.role) ? fields : { ...fields, buying_price: undefined, buying_below_price: undefined, buying_payment: undefined };
  // the form always asks how the car is held and which owner sold it: they decide the papers to collect
  const asked = askedOnAddACar(boughtAs, fields);
  if (Object.keys(asked).length) { const c = checkNewUnit(typed, manilaToday()); return { ok: false, message: "Some details are missing or wrong.", errors: { ...(c.ok ? {} : c.errors), ...asked } }; }
  // a plate whose car was sold is Gold Aces buying it back: its first time round is kept (folder renamed, papers, approvals and sale set aside)
  // and the car starts fresh with a new folder. The details are checked first, so nothing is changed for a form that cannot be saved.
  const status = await unitStatus(p.data);
  const before = status.exists ? await soldBefore(p.data).catch(() => null) : null;
  // a car in Gold Aces, never sold, that left and came back (22 Dec 2026): only when the person chose "Bring it in again"; refused otherwise (addUnit)
  const cameBack = status.exists && !before && again === true;
  let boughtBackNote: string | undefined;
  if (before || cameBack) {
    const checked = checkNewUnit(typed, manilaToday());
    if (!checked.ok) return { ok: false, message: "Some details are missing or wrong.", errors: checked.errors };
    // the new arrival must be the later one, or the earlier car record stays the car shown
    const was = status.exists ? status.arrival?.slice(0, 10) : undefined, now = String(checked.fields.arrival_date ?? "").slice(0, 10);
    if (was && now && now <= was) return { ok: false, message: "Some details are missing or wrong.", errors: { arrival_date: `It came in before on ${was}: the date it arrived again must be later.` } };
  }
  if (cameBack) {
    const kept = await keepCameBack(p.data, user.id).then(() => null, (e: unknown) => (e instanceof Error ? e.message : "unknown"));
    if (kept) return { ok: false, message: `Its earlier record could not be kept (${kept}). Try again.` };
    boughtBackNote = "Brought in again as a new arrival: its earlier time round is on the car's page, and its folder and papers stay with it.";
  }
  if (before) {
    const kept = await keepEarlierArrival(p.data, user.id).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
    if ("error" in kept) return { ok: false, message: `Its first record could not be set aside (${kept.error}). Try again.` };
    boughtBackNote = kept.folderName ? `Bought back. Its first folder is now "${kept.folderName}" in Drive.` : "Bought back. Its first time here is kept on the car's page.";
  }
  // not in the app but on a new units tab, and this arrival is later than that row's: the row is the earlier time round's, the car gets a new one
  let keptRow: string | null = null;
  if (!status.exists && priceListSheetOn()) {
    const checked = checkNewUnit(typed, manilaToday());
    if (!checked.ok) return { ok: false, message: "Some details are missing or wrong.", errors: checked.errors };
    try {
      const u = await newUnitOnSheet(p.data), now = String(checked.fields.arrival_date ?? "").slice(0, 10);
      if (u?.arrived && now > u.arrived) {
        keptRow = await keepSheetRow(p.data, u.arrived, user.id);
        boughtBackNote = `Added as a new arrival. Its earlier row (${u.tab}, row ${u.row}) stays.`;
      }
    } catch (e) { return { ok: false, message: `Its earlier row on the price list sheet could not be checked (${e instanceof Error ? e.message : "unknown"}). Try again.` }; }
  }
  const added = await addUnit(p.data, typed, user.id, !!before || cameBack);
  if (!added.ok) { if (keptRow) await dropKept(keptRow).catch((e) => console.error("earlier row:", e instanceof Error ? e.message : e)); return added; }
  // the folder now, in Available units, so the case (how the car is held) is on it at once, as the DocsBot does; a Drive failure is said
  let caseNote: string | undefined;
  const folder = await ensureCarFolder(added.plate, defaultDocsDeps(), unitForFolder).then((f) => ({ ok: true as const, name: f.folderName }), (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "unknown" }));
  if (before) boughtBackNote += folder.ok ? ` A new folder "${folder.name}" was made in Available units.` : ` The new folder could not be made yet (${folder.error}): it is made with the first photo.`;
  if (boughtAs) {
    const set = folder.ok ? await setCase(added.plate, boughtAs, user.id).then(() => setRegisterClassification(added.plate, boughtAs, user.id).catch(() => undefined)).then(() => true, () => false) : false;
    if (!set) caseNote = `Its case (${CASE_LABELS[boughtAs]}) could not be saved yet: choose it on the car's page (IN documents).`;
  }
  // the car goes on the new units tab by itself once its OR and CR are checked (src/lib/pricelist/send.ts, from afterReading)
  const sheetNote = priceListSheetOn() ? "It goes on the new units tab once its OR and CR are checked." : undefined;
  // and on PRICELIST at once, in gray, for New cars to price (22 Dec 2026); a failure is said, the car stays saved
  const listNote = await putOnPriceList(added.plate, user.id);
  const r = { ...added, sheetNote: [sheetNote, listNote, caseNote].filter(Boolean).join(" ") || undefined, boughtBackNote };
  revalidatePath("/documents", "layout");
  refreshClientsSheet(); // the car's seller (CR owner, ID) on the Sellers tab
  refreshBibleSheet(); // the new car on the 2027 masterfile
  after(() => carAdded(r.plate, [d.data.year_model, d.data.make, d.data.model_variant].filter(Boolean).join(" "), user.id));
  // came back with its OR and CR already checked: nothing else would start its new row on the new units tab
  if (cameBack) after(() => sendWhenReady(r.plate).then(() => undefined, (e) => console.error("new units row:", e instanceof Error ? e.message : e)));
  const items = repairProblems(rp.data).map((problem) => ({ problem }));
  if (!items.length) return r;
  const car = [d.data.year_model, d.data.make, d.data.model_variant].filter(Boolean).join(" ");
  // the repairs group chat is told of every unit added for repairs (17 Dec 2026), with Repairs switched on or not (19 Dec 2026: the team is only informed); a car cleared and added again the same day is told again (23 Dec 2026)
  const tellRepairs = () => tellGroup(repairsAddedText({ plate: r.plate, car, lines: items.map((i) => i.problem), by: user.fullName ?? "Buying" }, featureOn("REPAIRS") ? appUrl("/repairs") : null));
  if (!featureOn("REPAIRS")) { after(tellRepairs); return { ...r, repairNote: `The repairs group was told of ${items.length} repair ${items.length === 1 ? "line" : "lines"}.` }; }
  // the car is saved either way: a report that fails is said, and can be sent from the Repairs page
  const rep = await reportRepairs({ plate: r.plate, ym: d.data.year_model, items, source: "app", reportedBy: user.fullName ?? undefined }, { name: user.fullName ?? "Buying", userId: user.id }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : "unknown" }));
  revalidatePath("/repairs");
  if (rep.ok) after(tellRepairs);
  return { ...r, repairNote: rep.ok ? `${items.length} repair ${items.length === 1 ? "line" : "lines"} added to Repairs.${rep.note ? ` ${rep.note}` : ""}` : `The car is saved, but the repairs were not sent (${rep.error}). Report them on the Repairs page.` };
}

/** The batch is in: the staff get one message that the scan is finished. */
export async function finishAddAction(plate: string): Promise<Done> {
  await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const key = normalizePlate(p.data);
    await createAdminClient().from("unit_workflow").update({ scan_notified_at: null }).eq("plate_no", key); // a new batch is announced again
    await afterReading(key).catch(() => undefined);
    refreshBibleSheet(); // its papers' marks
    revalidatePath(`/documents/${key}`);
    revalidatePath("/documents");
    return { ok: true as const, message: "Done." };
  }, (message) => ({ ok: false as const, message }));
}

// ---------------- receipts in the car's folder ----------------

/** Puts the car's saved receipts (and their proofs) into its Drive folder. Sales and Documentation: it is never done by itself. */
export async function fileReceiptsAction(plate: string): Promise<Done> {
  await requireAnyModule("documents", "new");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const r = await fileCarReceipts(p.data);
    await scanFolder(p.data).catch(() => undefined);
    revalidatePath(`/documents/${normalizePlate(p.data)}`);
    return { ok: true as const, message: r.filed ? `${r.filed} receipt${r.filed === 1 ? "" : "s"} put in the car's folder.` : "Every receipt is already in the folder." };
  }, (message) => ({ ok: false as const, message }));
}

/** The same button on the deal page: right after the receipt is saved, the unsigned copy can go into the car's folder. Sales and Documentation. */
export async function fileDealReceiptsAction(dealId: string): Promise<Done> {
  await requireAnyModule("documents", "new");
  if (!/^[0-9a-f-]{36}$/i.test(dealId)) return { ok: false, message: "That deal was not found." };
  return guard<Done>(async () => {
    const r = await fileDealReceipts(dealId);
    for (const plate of r.plates) await scanFolder(plate).catch(() => undefined);
    for (const plate of r.plates) revalidatePath(`/documents/${normalizePlate(plate)}`);
    revalidatePath(`/deals/${dealId}`);
    return { ok: true as const, message: r.filed ? `${r.filed} receipt${r.filed === 1 ? "" : "s"} saved in the car's folder as UNSIGNED copies.` : "Every receipt is already in the folder." };
  }, (message) => ({ ok: false as const, message }));
}

// ---------------- the Docs Bible register ----------------

/** Fills the car's row in Gold Aces from its scan and checklist, now. Documentation and Admin. Needs the case chosen by a person. */
export async function updateRegisterAction(plate: string): Promise<Done> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => {
    const r = await syncRegister(p.data, user.id);
    revalidatePath("/documents", "layout");
    return r.ok ? { ok: true as const, message: r.changed.length ? `The car record was updated (${r.changed.length} ${r.changed.length === 1 ? "column" : "columns"}).` : "The car record already matches this car's papers." } : { ok: false as const, message: r.message };
  }, (message) => ({ ok: false as const, message }));
}

/** Admin only: clear a car's data and documents. A car on the sheet stays, with only what its row says (`stays`); any other leaves the app. Refused for a sold car or one with an AR. */
export async function removeUnitAction(plate: string): Promise<Done & { stays?: boolean; folderLeft?: boolean }> {
  const user = await requireAdmin();
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  const r = await guard(() => removeUnit(p.data, user.id), (message) => ({ ok: false as const, message }));
  if (!r.ok) return r;
  revalidatePath("/documents", "layout"); revalidatePath("/cars");
  if (r.stays || r.folderLeft) return r; // the car's page stays open, or the person must hear that the Drive folder is still there
  // straight to Car documents in the same answer (19 Dec 2026): the removed car's page is not drawn again first, then the list twice
  redirect("/documents");
}

/** A car on the sheet with no record in the app gets one from its row, so its page opens. Everyone who opens cars. */
export async function openFromSheetAction(plate: string): Promise<Done> {
  await requireModule("register");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<Done>(async () => (await carFromSheet(p.data)) ? { ok: true, message: "" } : { ok: false, message: "It is not on the sheet." }, (message) => ({ ok: false, message }));
}

const fixSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("approval") }), z.object({ kind: z.literal("handoff-reopen") }), z.object({ kind: z.literal("handoff-undo") }), z.object({ kind: z.literal("step-back") }),
  z.object({ kind: z.literal("handoff-edit"), note: z.string().max(300), checked: z.array(z.string().max(60)).max(40) }),
]);

/** Admin only: change a step that was already taken (withdraw the approval, edit or take back the handoff). The page asks first; every change is logged. */
export async function adminFixAction(plate: string, fix: unknown): Promise<Done> {
  const user = await requireAdmin();
  const p = plateSchema.safeParse(plate), f = fixSchema.safeParse(fix);
  if (!p.success || !f.success) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    const r = await adminFix(p.data, f.data, user.id);
    if (!r.ok) return { ok: false as const, message: "error" in r ? r.error : "Could not do that." };
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: { approval: "Approval withdrawn. Approve again when the documents are right.", "handoff-edit": "The handoff was updated.", "step-back": "The transfer went back one step.", "handoff-reopen": "Marked as not back yet. The reminders start again.", "handoff-undo": "The handoff was taken back." }[f.data.kind] };
  }, (message) => ({ ok: false as const, message }));
}

const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");

/** The originals are given to the buyer or to the financing company. Documentation and Admin. */
export async function releaseTransferAction(plate: string, to: string, on: string): Promise<Done> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate), d = dayText.safeParse(on), who = z.string().max(70).safeParse(to);
  if (!p.success || !d.success || !who.success) return { ok: false, message: d.success ? "Bad request." : "Choose a date." };
  return guard<Done>(async () => {
    await releaseTransfer(p.data, who.data, d.data, user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Marked as released." };
  }, (message) => ({ ok: false as const, message }));
}

/** The buyer or the bank confirmed they have the originals: the transfer is finished. */
export async function deliverTransferAction(plate: string, on: string): Promise<Done> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate), d = dayText.safeParse(on);
  if (!p.success || !d.success) return { ok: false, message: "Choose a date." };
  return guard<Done>(async () => {
    await deliverTransfer(p.data, d.data, user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Marked as delivered. The transfer is finished." };
  }, (message) => ({ ok: false as const, message }));
}

// ---------------- payment papers ----------------

/** An Admin removes a payment paper from the archive. */
export async function deleteArchiveFileAction(fileId: string): Promise<Done> {
  const user = await requireAdmin();
  const id = z.uuid().safeParse(fileId);
  if (!id.success) return { ok: false, message: "Bad request." };
  return guard<Done>(async () => {
    const r = await deleteArchiveFile(id.data, user.id);
    if (!r.ok) return r;
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Removed. It stays in the Drive trash for 30 days." };
  }, (message) => ({ ok: false as const, message }));
}

// ---------------- approving the OUT documents and the papers back from the transfer ----------------

/** The OUT documents are reviewed and approved by Sales (and the Admins). With `moveToSold`, the car's folder moves to Sold at the same time (Sales and Documentation). */
export async function approveOutAction(plate: string, confirmIncomplete: boolean, moveToSoldToo: boolean): Promise<StepOutcome> {
  const user = await requireModuleFor("upload", approvesOut);
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<StepOutcome>(async () => {
    const check = await outCheck(p.data);
    if (!check.rule.allowed && !(isAdmin(user.role) && confirmIncomplete && check.rule.adminOverride)) {
      return check.rule.adminOverride && isAdmin(user.role) ? { ok: false as const, needsConfirm: true as const, missing: [check.rule.reason ?? "Not ready"] } : { ok: false as const, message: check.rule.reason ?? "This cannot be approved yet." };
    }
    const r = await approveStage(p.data, "out", { id: user.id, name: user.fullName ?? "Someone" });
    if (!r.ok) return { ok: false as const, message: r.error };
    let message = "The OUT documents are approved.";
    const soldRule = moveToSoldToo ? (await rulesFor(p.data)).moveToSold : null;
    if (soldRule && !soldRule.allowed && !isAdmin(user.role)) message = `Approved. The car is not moved to Sold yet: ${soldRule.reason ?? "it is not ready"}`;
    else if (moveToSoldToo) {
      const m = await moveToSold(p.data, user.id, true);
      message = m.ok ? "Approved, and the car is moved to Sold." : `Approved. The car could not be moved to Sold yet: ${"error" in m ? m.error : "something is missing"}`;
      if (m.ok) await markRegisterSold(p.data, user.id).catch(() => undefined);
    }
    revalidatePath("/documents", "layout");
    return { ok: true as const, message };
  }, (message) => ({ ok: false as const, message }));
}

/** The papers that came back from the transfer are reviewed and approved by Documentation (and the Admins). */
export async function approveTransferAction(plate: string, confirmIncomplete: boolean): Promise<StepOutcome> {
  const user = await requireModule("transfer");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  return guard<StepOutcome>(async () => {
    const check = await transferCheck(p.data);
    if (!check.rule.allowed && !(isAdmin(user.role) && confirmIncomplete && check.rule.adminOverride)) {
      return check.rule.adminOverride && isAdmin(user.role) ? { ok: false as const, needsConfirm: true as const, missing: [check.rule.reason ?? "Not ready"] } : { ok: false as const, message: check.rule.reason ?? "This cannot be approved yet." };
    }
    const r = await approveStage(p.data, "transfer", { id: user.id, name: user.fullName ?? "Someone" });
    if (!r.ok) return { ok: false as const, message: r.error };
    // the papers are back and checked: the transfer moves to "Back at the office" by itself (and "Handed off" first, when it was never recorded: Documentation may be setting an older car in place)
    const before = await handoffOf(p.data).catch(() => null);
    if (before && !before.handedOffAt) await handoffUnit(p.data, "Recorded when the papers back from the transfer were approved.", user.id, true).catch(() => undefined);
    await returnUnit(p.data, user.id).catch(() => undefined);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "Approved. The car is ready to release to the buyer." };
  }, (message) => ({ ok: false as const, message }));
}

/** An Admin takes the approval of OUT or of the transfer back. */
export async function withdrawStageAction(plate: string, stage: "out" | "transfer"): Promise<Done> {
  const user = await requireAdmin();
  const p = plateSchema.safeParse(plate);
  if (!p.success || (stage !== "out" && stage !== "transfer")) return { ok: false, message: "Bad request." };
  const r = await withdrawStage(p.data, stage, user.id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/documents", "layout");
  return { ok: true, message: "The approval was taken back." };
}

/** Reads again the new OR and CR of the transfer that could not be read (OUT papers are never read). */
export async function scanStageAction(plate: string, stage: "out" | "transfer"): Promise<{ ok: boolean; message: string }> {
  if (stage === "out") await requireModule("upload"); else await requireModule("transfer");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  const key = normalizePlate(p.data);
  // only a new OR or CR is read (by OCR, then checked by a person): the ones that failed go back in the queue
  await createAdminClient().from("folder_files").update({ read_status: "pending", read_error: null }).eq("plate_no", key).eq("stage", stage).eq("read_status", "failed").in("archive_tag", ["OR", "CR"]);
  revalidatePath(`/documents/${key}`);
  after(() => runOcrQueue());
  return { ok: true, message: "The OR and CR are being read. You'll check them next." };
}


/** A person says what a photo of the OUT documents is (or which of the four papers back from the transfer it is). Sales, Online Marketing and Documentation for OUT; Documentation for the transfer. */
export async function setStageFileTypeAction(fileId: string, stage: "out" | "transfer", value: string): Promise<Done> {
  const user = stage === "out" ? await requireModule("upload") : await requireModule("transfer");
  if (!z.string().uuid().safeParse(fileId).success) return { ok: false, message: "That file was not found." };
  const admin = createAdminClient();
  const { data: file } = await admin.from("folder_files").select("id, plate_no, stage, archive").eq("id", fileId).maybeSingle();
  if (!file || file.stage !== stage) return { ok: false, message: "That file was not found." };
  if (!isAdmin(user.role) && (await loadStageApprovals(file.plate_no))[stage]) return { ok: false, message: "This stage is approved. Ask an Admin to take the approval back first." };
  return guard<Done>(async () => {
    if (stage === "out") {
      if (!(["buyer_id", "deed_to_buyer", "acknowledgement_receipt", "other"] as string[]).includes(value)) return { ok: false as const, message: "Choose one of the papers." };
      await setFileTypes(fileId, [value as DocType], user.id);
    } else {
      if (!isTransferTag(value)) return { ok: false as const, message: "Choose one of the papers." };
      const { read } = await setTransferTag(fileId, value);
      if (read) after(() => runOcrQueue());
    }
    revalidatePath(`/documents/${file.plate_no}`);
    return { ok: true as const, message: "Saved." };
  }, (message) => ({ ok: false as const, message }));
}

/** Removes a photo of the OUT documents or of the transfer papers (a wrong photo). Once the stage is approved only an Admin can. */
export async function removeStageFileAction(fileId: string, stage: "out" | "transfer"): Promise<Done> {
  const user = stage === "out" ? await requireModule("upload") : await requireModule("transfer");
  if (!z.string().uuid().safeParse(fileId).success) return { ok: false, message: "That file was not found." };
  const admin = createAdminClient();
  const { data: file } = await admin.from("folder_files").select("id, plate_no, stage").eq("id", fileId).maybeSingle();
  if (!file || file.stage !== stage) return { ok: false, message: "That file was not found." };
  if (!isAdmin(user.role) && (await loadStageApprovals(file.plate_no))[stage]) return { ok: false, message: "This stage is approved. Ask an Admin to take the approval back first." };
  return guard<Done>(async () => {
    if (stage === "transfer") { const r = await deleteArchiveFile(fileId, user.id); if (!r.ok) return { ok: false as const, message: r.message }; }
    else await removeFile(fileId, user.id);
    revalidatePath(`/documents/${file.plate_no}`);
    return { ok: true as const, message: "Removed." };
  }, (message) => ({ ok: false as const, message }));
}

/** The car is for sale again without a cancelled deal in the app (its status was cleared on the price list): the old buyer's OUT documents go to the Drive trash. */
export async function clearOutAction(plate: string): Promise<Done> {
  const user = await requireModule("upload");
  const p = plateSchema.safeParse(plate);
  if (!p.success) return { ok: false, message: "Bad plate." };
  const key = normalizePlate(p.data), db = createAdminClient();
  return guard<Done>(async () => {
    const [facts, live, approvals, files] = await Promise.all([
      loadCarFacts(key), db.from("deal_units").select("deal_id").eq("plate_no", key).eq("active", true).limit(1), loadStageApprovals(key),
      db.from("folder_files").select("id").eq("plate_no", key).eq("stage", "out").is("archive", null),
    ]);
    if (live.error || files.error) return { ok: false as const, message: "The car could not be read. Try again." };
    const state = facts.unit?.stockState;
    if (!state || state === "Reserved" || state === "Sold" || live.data.length) return { ok: false as const, message: "This car is reserved or sold, so its OUT documents stay." };
    if (approvals.out && !isAdmin(user.role)) return { ok: false as const, message: "This stage is approved. Ask an Admin to take the approval back first." };
    for (const f of files.data) await removeFile(f.id, user.id);
    if (approvals.out) await withdrawStage(key, "out", user.id);
    revalidatePath("/documents", "layout");
    return { ok: true as const, message: "The OUT documents are cleared." };
  }, (message) => ({ ok: false as const, message }));
}

/** The seller's form for the last step of Add a car (18 Dec 2026): the link Buying opens and hands to the seller on the phone or tablet. */
export async function sellerLinkAction(plate: string): Promise<{ url: string | null; why: string | null }> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success || !editsPapers(user.role)) return { url: null, why: "Buying and Documentation open the seller's form." };
  const key = normalizePlate(p.data);
  const car = await loadCar(key).catch(() => null);
  if (!car) return { url: null, why: "This car is not in the app yet." };
  return sellerLinkFor(key, (await loadSeller(car)).hasRecord);
}

/** The seller's form filled in on Add a car itself (28 Dec 2026), instead of through the link: the same questions, kept the same way. */
export async function sellerFormAction(plate: string): Promise<SellerFormStart | null> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success || !editsPapers(user.role)) return null;
  const car = await loadCar(normalizePlate(p.data));
  return (car && (await sellerFormOf(car))?.form) || null;
}
export async function fillSellerFormAction(plate: string, input: unknown): Promise<SendResult> {
  const user = await requireModule("documents");
  const p = plateSchema.safeParse(plate);
  if (!p.success || !editsPapers(user.role)) return { ok: false, message: "Buying and Documentation keep the seller's details." };
  const key = normalizePlate(p.data);
  return guard<SendResult>(async () => {
    const r = await takeSellerAnswers(key, input, user.id);
    revalidatePath(`/documents/${key}`);
    return r ?? { ok: false, message: "This car is not in Car Inventory yet." };
  }, (message) => ({ ok: false, message }));
}

/** The end of Add a car: what the seller's acknowledgment receipt and the reservation agreement start with. */
export async function buyingFormsAction(plate: string): Promise<BuyingForms | null> {
  await requireModuleFor("documents", seesBuyingPrice);
  const p = plateSchema.safeParse(plate);
  const car = p.success ? await loadCar(normalizePlate(p.data)) : null;
  return car ? loadBuyingForms(car) : null;
}

/** "Raise a concern" (18 Dec 2026): anyone who sees the car; the Buying team is told on Telegram. */
export async function raiseConcernAction(plate: string, note: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireModule("register");
  const p = plateSchema.safeParse(plate);
  if (!p.success || typeof note !== "string" || note.length > 2000) return { ok: false, error: "Reload the page and try again." };
  const r = await raiseConcern(p.data, note, user);
  if (r.ok) revalidatePath(`/documents/${normalizePlate(p.data)}`);
  return r;
}

/** Buying (or an Admin) marks a concern fixed. */
export async function fixConcernAction(id: string, plate: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireModule("register");
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Reload the page and try again." };
  const r = await fixConcern(id, user);
  if (r.ok) revalidatePath(`/documents/${normalizePlate(plate)}`);
  return r;
}
