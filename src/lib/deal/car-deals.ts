import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toDealView, toReceiptView, type DealView, type ReceiptView } from "@/lib/data";
import { manilaToday } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { DOC_LABELS, type DocType } from "@/lib/docs/types";
import { CANCELLED_TAG, PROOF_TAG, slotsOf, type PaidRow, type ProofFile, type ProofSlot } from "./proofs";
import { dealStatusKey, type DealStatusKey } from "./status";

export interface CarDeal { deal: DealView; status: DealStatusKey; receipts: { receipt: ReceiptView; slots: ProofSlot[] }[]; refund: ProofFile[]; /** the OUT documents the buyer left when the sale did not continue */ papers: ProofFile[]; /** why the price list does not say what this deal says */ sheetProblem: string | null }

/** The deals made in the app for a car, newest first, with the photos of every receipt (the car's Sale and transfer tab). */
export async function dealsOfCar(plate: string): Promise<CarDeal[]> {
  const db = createAdminClient() as unknown as SupabaseClient; // receipt_id, payment_id and changed_from are newer than the generated types
  const { data: units } = await db.from("deal_units").select("deal_id").eq("plate_no", plate);
  const ids = [...new Set((units ?? []).map((u) => u.deal_id as string))];
  if (!ids.length) return [];
  // the deals these were changed from, however many times: their proofs show on the new receipt
  const from = new Map<string, string>(), all = new Set(ids);
  for (let next = ids; next.length;) {
    const { data } = await db.from("deals").select("id, changed_from").in("id", next).not("changed_from", "is", null);
    next = [];
    for (const d of data ?? []) { from.set(d.id, d.changed_from); if (!all.has(d.changed_from)) { all.add(d.changed_from); next.push(d.changed_from); } }
  }
  const [deals, receipts] = await Promise.all([
    db.from("deal_summaries").select("*").in("id", ids).order("created_at", { ascending: false }),
    db.from("receipt_list").select("*").in("deal_id", [...all]).order("created_at"),
  ]);
  if (deals.error || receipts.error) throw new Error("The deals of this car could not be read");
  const list = (receipts.data ?? []).map((r) => toReceiptView(r as never)), receiptIds = list.map((r) => r.id);
  const COLS = "id, filename, receipt_id, payment_id, archive, archive_tag, doc_types, created_at";
  const [photos, loose, jobs] = await Promise.all([
    receiptIds.length ? db.from("folder_files").select(COLS).in("receipt_id", receiptIds).order("created_at") : { data: [] },
    db.from("folder_files").select(COLS).eq("plate_no", plate).is("receipt_id", null).is("archive", null).contains("doc_types", ["acknowledgement_receipt"]).order("created_at"),
    receiptIds.length ? db.from("sync_jobs").select("receipt_id, status, last_error").in("receipt_id", receiptIds).eq("target", "inventory").eq("status", "failed") : { data: [] },
  ]);
  const fileOf = (f: Record<string, unknown>): ProofFile => ({ id: f.id as string, name: ((f.doc_types as DocType[] | null) ?? []).map((t) => DOC_LABELS[t] ?? t).join(", ") || (f.filename as string), receiptId: (f.receipt_id as string | null) ?? null, paymentId: (f.payment_id as string | null) ?? null, tag: (f.archive_tag as string | null) ?? null, signed: !f.archive && ((f.doc_types as string[] | null) ?? []).includes("acknowledgement_receipt") });
  const files = ((photos.data ?? []) as Record<string, unknown>[]).map(fileOf);
  const paidOn = (dealId: string | undefined): PaidRow[] => (dealId ? [...list.filter((r) => r.dealId === dealId).flatMap((r) => r.payments), ...paidOn(from.get(dealId))] : []);

  return (deals.data ?? []).map((row) => {
    const deal = toDealView(row as never), mine = list.filter((r) => r.dealId === deal.id && r.status !== "rejected");
    // a signed AR added on the OUT documents tab says no receipt: it is this deal's first one still without a copy
    const extra = deal.status === "open" ? ((loose.data ?? []) as Record<string, unknown>[]).filter((f) => String(f.created_at) >= deal.createdAt).map(fileOf) : [];
    const out = mine.map((receipt, i) => ({ receipt, slots: slotsOf(receipt, files, i === 0 ? paidOn(from.get(deal.id)) : []) }));
    for (const { receipt, slots } of out) { const signed = slots.find((s) => s.kind === "signed")!; if (receipt.status === "approved" && !signed.files.length && extra.length) signed.files.push(extra.shift()!); }
    const failed = (jobs.data ?? []).filter((j) => mine.some((r) => r.id === j.receipt_id)).at(-1);
    return {
      deal, status: dealStatusKey({ status: deal.status, balance: deal.balance, due_date: deal.dueDate, sale_type: deal.saleType, loan_status: deal.loanStatus }, manilaToday()), receipts: out,
      papers: files.filter((f) => f.tag === CANCELLED_TAG && mine.some((r) => r.id === f.receiptId)),
      refund: files.filter((f) => f.tag === PROOF_TAG.refund && mine.some((r) => r.id === f.receiptId)), sheetProblem: failed ? String(failed.last_error ?? "It will be tried again.").replace(/^CONFLICT: /, "") : null,
    };
  });
}
