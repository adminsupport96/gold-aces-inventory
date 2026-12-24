"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireModule } from "@/lib/auth";
import { firstNameOf, salespeopleNames } from "@/lib/deal/salespeople";
import { changesUnits, isSalesRole } from "@/lib/roles";
import { fromCentavos } from "@/lib/rules/money";
import { centsOf } from "@/lib/deal/status";
import { getDeal, getSettings, upcomingReceiptNo } from "@/lib/data";
import { isRegisteredBuyer } from "@/lib/buyers/server";
import { friendlyError } from "@/lib/deal/errors";
import { formStateSchema } from "@/lib/deal/form-schema";
import { buildSubmitPayload } from "@/lib/deal/payload";
import { withPesos } from "@/lib/deal/payments";
import { saveNumbered } from "@/lib/deal/receipt-no";
import { missingFields, totalsOf } from "@/lib/deal/validate";
import type { FormState } from "@/lib/deal/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { backOnSale, receiptSaved, tradeInComing } from "@/lib/notify/events";
import { processDueJobs } from "@/lib/sync/process";
import { TELEGRAM_QUIET_DAYS } from "@/lib/sync/targets";
import { manilaToday } from "@/lib/dates";
import { continuedForm, emptyMethod } from "./form-state";

export type SubmitResult =
  | { ok: true; dealId: string; receiptId: string; dealNo: string; receiptNo: string; balanceAfter: string }
  | { ok: false; error: string; missing?: string[] };

/**
 * Saves a filled-in receipt: it is final at once. The checks run again here and in the database, which
 * also recomputes every number from the raw amounts: nothing is trusted from the screen.
 */
export async function submitReceipt(input: unknown, dealId: string | null, /** Change unit: the deal whose car the buyer gives up. A new deal with its own AR takes its place. */ changes: string | null = null): Promise<SubmitResult> {
  const user = await requireModule("new");
  if (changes && (dealId || !changesUnits(user.role))) return { ok: false, error: "Only the Marketing Manager, the Sales Manager and the Admins can change the unit." };
  const parsed = formStateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The form could not be read. Reload the page and try again." };
  const state = parsed.data as FormState;
  state.methods = state.methods.map(withPesos); // foreign money: the pesos are worked out here, whatever the screen sent
  // who sold the car: Sales are themselves; anyone else (an Admin, Buying, Marketing...) chooses one of the people with the Sales role (needed when a new deal starts)
  const picksSeller = !isSalesRole(user.role);
  let oldTradeIn = ""; // Buying was already told about it
  if (changes) {
    // the buyer, who sold it and what was paid come from the old deal, whatever the screen sent
    const old = await dealToChange(changes);
    if (!old) return { ok: false, error: "That deal was not found." };
    ({ tradeIn: oldTradeIn } = old);
    Object.assign(state, old.form);
  } else if (!dealId) {
    if (picksSeller) {
      const people = await salespeopleNames();
      if (state.soldBy && !people.includes(state.soldBy.toUpperCase())) return { ok: false, error: "Choose who sold it from the list (people with the Sales role)." };
      state.soldBy = state.soldBy.toUpperCase();
    } else state.soldBy = firstNameOf(user.fullName);
  }
  const settings = await getSettings();

  // the app gives the number (19 Dec 2026): whatever the form sent is replaced by the next free one
  const nextNo = () => upcomingReceiptNo(settings.print.firstReceiptNo);
  state.receiptNo = await nextNo();
  // a new deal's buyer is registered first (19 Dec 2026): their mobile is the receipt's contact
  if (!dealId && !changes && (await isRegisteredBuyer(state.contact)) === false) return { ok: false, error: "Register the buyer first: search them or press New buyer." };
  const missing = missingFields(state, totalsOf(state), settings, { continuing: !!dealId, needsSoldBy: picksSeller && !dealId && !changes, changing: !!changes });
  if (missing.length) return { ok: false, error: "Fill in the missing fields first.", missing: missing.map((m) => m.label) };

  const { data, error } = await saveNumbered(state.receiptNo, nextNo, (receiptNo) => {
    const payload = { ...buildSubmitPayload({ ...state, receiptNo }, dealId), ...(changes ? { changes_deal: changes } : {}) };
    return createAdminClient().rpc(changes ? "change_unit" : "submit_receipt", {
      p_actor: user.id, p_payload: payload as unknown as Json, p_require_proofs: false, // the proofs come after, on the car's Sale and transfer tab
    });
  });
  if (error) {
    console.warn(`[submit] refused: ${error.message.slice(0, 80)}`);
    return { ok: false, error: friendlyError(error.message) };
  }
  const r = data as { deal_id: string; receipt_id: string; deal_no: string; receipt_no: string; balance_after: string | number; freed?: string[]; docs_given?: string[] };
  revalidatePath("/", "layout"); // every screen that shows deals, receipts or balances
  // What the database queued on saving (the car's status, the Drive audit copy, Telegram, the car's folder link) runs now instead of waiting for the next cron.
  after(async () => {
    await processDueJobs(changes ? {} : { receiptId: r.receipt_id }).catch((e) => console.error(`[sync] after submit failed: ${e instanceof Error ? e.message : "unknown"}`));
    // the jobs have just changed the car's state and the sale: the screens that show them are made fresh
    if (changes) await backOnSale(user.id, { dealId: changes, plates: r.freed ?? [], docsGiven: r.docs_given ?? [], reason: `The buyer changed unit: deal ${r.deal_no}` }); // after the first car was cleared on the price list
    try { revalidatePath("/cars"); revalidatePath("/documents", "layout"); revalidatePath("/deals", "layout"); } catch { /* the next visit shows it anyway */ }
  });
  if (!dealId && state.hasTi && !(changes && state.ti.plate === oldTradeIn)) after(() => tradeInComing(user.id, r.deal_id, r.deal_no, state));
  if (!TELEGRAM_QUIET_DAYS.includes(manilaToday())) after(() => receiptSaved(r.receipt_id)); // the deal's owner hears when it settles the deal (not on a quiet day)
  return { ok: true, dealId: r.deal_id, receiptId: r.receipt_id, dealNo: r.deal_no, receiptNo: r.receipt_no, balanceAfter: String(r.balance_after) };
}

/** What a change unit AR takes from the deal it changes: the buyer, the salesperson, the car given up and what was paid before its first AR. (The database checks that the payments are all there.) */
async function dealToChange(id: string): Promise<{ form: Partial<FormState>; tradeIn: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: d } = await createAdminClient().from("deal_summaries").select("buyer_name, terms, created_by_name, units, opening_paid").eq("id", id).maybeSingle();
  if (!d) return null;
  const units = (Array.isArray(d.units) ? d.units : []) as unknown as { make_type: string; plate: string }[];
  const terms = d.terms as Partial<FormState> | null;
  return { tradeIn: terms?.ti?.plate ?? "", form: {
    receivedFrom: d.buyer_name, soldBy: String(terms?.soldBy ?? "").trim() || firstNameOf(d.created_by_name),
    earlier: fromCentavos(centsOf(d.opening_paid)), changeFrom: units.map((u) => `${u.make_type} (${u.plate})`).join(", "),
  } };
}

/**
 * "Fully paid" on the car's page: the buyer came back and paid all that was left, one way. It is saved as a receipt of its own (it can be printed),
 * so the money, the sale record and the price list (SOLD) all follow. Paid in more than one way: Add a payment.
 */
export async function markFullyPaid(dealId: string, v: { how: string; ref: string; on: string }): Promise<SubmitResult> {
  await requireModule("new");
  const [deal, settings] = await Promise.all([getDeal(dealId), getSettings()]);
  if (!deal || deal.status !== "open") return { ok: false, error: "That deal was not found." };
  if (deal.balance <= 0) return { ok: false, error: "This deal has nothing left to pay." };
  const state = continuedForm(settings, manilaToday(), { committed: deal.openingPaid + deal.approvedPaid + deal.pendingPaid, terms: deal.terms }), amount = fromCentavos(deal.balance), how = v.how.trim().slice(0, 60), ref = v.ref.trim().slice(0, 30);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v.on)) state.date = v.on;
  state.kind = "full";
  if (how === "Cash" || !how) state.cash = amount;
  else state.methods = [how === "Check" ? { ...emptyMethod("check"), amount, checkNo: ref } : { ...emptyMethod("wallet", how), amount, ref }];
  return submitReceipt(state, dealId);
}
