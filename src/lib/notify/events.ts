import "server-only";
import { pesos } from "@/lib/deals";
import { dealStatusKey } from "@/lib/deal/status";
import { manilaToday } from "@/lib/dates";
import { addingCars } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { appUrl, nameOf, tell } from "./index";
import { moneyMessageTo } from "./salesperson";
import { formatPlate } from "@/lib/cars/standards";
import { isFree } from "@/lib/pricelist/sheet-rows";
import { sheetStatuses } from "@/lib/pricelist/status";

// The messages that go out the moment something happens. Each one only reads what it needs and never throws.

interface DealLine { id: string; dealNo: string; buyer: string; units: string; owner: string; settled: boolean; released: boolean }

async function dealLine(dealId: string): Promise<DealLine | null> {
  const { data } = await createAdminClient().from("deal_summaries").select("id, deal_no, buyer_name, units, created_by, balance, due_date, sale_type, loan_status, status").eq("id", dealId).maybeSingle();
  if (!data) return null;
  const units = (Array.isArray(data.units) ? (data.units as { plate?: string; make_type?: string }[]).map((u) => u.make_type || u.plate || "") : []).filter(Boolean).join(", ");
  const key = dealStatusKey({ status: data.status, balance: Math.round(Number(data.balance) * 100), due_date: data.due_date, sale_type: data.sale_type, loan_status: data.loan_status }, manilaToday());
  return { id: data.id, dealNo: data.deal_no, buyer: data.buyer_name, units, owner: data.created_by, settled: key === "settled", released: data.loan_status === "released" };
}

/** The salesperson the deal names (or, when nobody in Sales has that name, the person who made the deal). */
async function salespersonOf(deal: DealLine): Promise<string[]> {
  const db = createAdminClient();
  const [{ data: d }, { data: people }] = await Promise.all([
    db.from("deals").select("terms").eq("id", deal.id).maybeSingle(),
    db.from("profiles").select("id, full_name, role").in("role", ["sales", "sales_manager"]).limit(200),
  ]);
  return moneyMessageTo(String((d?.terms as { soldBy?: string } | null)?.soldBy ?? ""), deal.owner, people ?? []);
}

/** A receipt was saved: when it settles the deal, the salesperson is told. */
export async function receiptSaved(receiptId: string): Promise<void> {
  try {
    const { data: r } = await createAdminClient().from("receipts").select("deal_id").eq("id", receiptId).maybeSingle();
    if (!r) return;
    const deal = await dealLine(r.deal_id);
    if (deal?.settled) await tell({ category: "deal_settled", userIds: await salespersonOf(deal), dedupe: `settled:${deal.id}`, text: `💰 Deal settled\n${deal.dealNo} · ${deal.buyer}${deal.units ? ` · ${deal.units}` : ""}\nThe balance is fully paid.\n${appUrl(`/deals/${deal.id}`)}` });
  } catch (e) { console.warn(`[notify] receipt saved: ${e instanceof Error ? e.message : "unknown"}`); }
}

/** An Admin deleted a transaction: the Admins hear who did it and what went. */
export async function transactionDeleted(actorId: string, what: { dealNo: string; buyer: string; receipts: number }): Promise<void> {
  try {
    const who = await nameOf(actorId);
    await tell({ category: "void_cancel", except: actorId, text: `🗑 Deal deleted\n${what.dealNo} · ${what.buyer} · ${what.receipts} ${what.receipts === 1 ? "receipt" : "receipts"}\nBy ${who}.` });
  } catch (e) { console.warn(`[notify] transaction deleted: ${e instanceof Error ? e.message : "unknown"}`); }
}

/** The financing was approved: the salesperson is told (and when that settles the deal, it says so). */
export async function loanReleased(dealId: string): Promise<void> {
  try {
    const deal = await dealLine(dealId);
    if (!deal) return;
    await tell({ category: "deal_settled", userIds: await salespersonOf(deal), dedupe: `released:${deal.id}`, text: `🏦 Financing approved\n${deal.dealNo} · ${deal.buyer}${deal.units ? ` · ${deal.units}` : ""}${deal.settled ? "\nThe deal is settled." : ""}\n${appUrl(`/deals/${deal.id}`)}` });
  } catch (e) { console.warn(`[notify] loan released: ${e instanceof Error ? e.message : "unknown"}`); }
}

/** A receipt was voided or a deal cancelled: the Admins hear who did it. */
export async function voidedOrCancelled(kind: "void" | "cancel", actorId: string, what: { receiptId?: string; dealId?: string; reason: string }): Promise<void> {
  try {
    const admin = createAdminClient();
    const who = await nameOf(actorId);
    let line = "";
    if (what.receiptId) {
      const { data: r } = await admin.from("receipts").select("receipt_no, amount, deal_id").eq("id", what.receiptId).maybeSingle();
      const deal = r ? await dealLine(r.deal_id) : null;
      line = r ? `Receipt ${r.receipt_no} · ${pesos(r.amount)}${deal ? ` · ${deal.buyer}` : ""}` : "A receipt";
    } else if (what.dealId) {
      const deal = await dealLine(what.dealId);
      line = deal ? `Deal ${deal.dealNo} · ${deal.buyer}${deal.units ? ` · ${deal.units}` : ""}` : "A deal";
    }
    await tell({ category: "void_cancel", except: actorId, text: `${kind === "void" ? "🗑️ Receipt voided" : "🚫 Deal cancelled"} by ${who}\n${line}\nReason: ${what.reason || "none given"}` });
  } catch (e) { console.warn(`[notify] void/cancel: ${e instanceof Error ? e.message : "unknown"}`); }
}

/** A sale was cancelled or changed to another car: the two managers are told. The app has already cleared PRICELIST; what it could not clear is theirs to do. */
export async function backOnSale(actorId: string, what: { dealId: string; plates: string[]; docsGiven: string[]; reason: string }): Promise<void> {
  try {
    const sheet = await sheetStatuses();
    if (!sheet || !what.plates.length) return; // no sheet: the app itself put the car back on sale
    const [who, deal] = await Promise.all([nameOf(actorId), dealLine(what.dealId)]);
    const cars = (list: string[]) => list.map((p) => [formatPlate(p), sheet.get(p)?.makeType].filter(Boolean).join(" ")).join(", ");
    const left = what.plates.filter((p) => !isFree(sheet.get(p))), given = what.docsGiven.map(formatPlate).join(", ");
    await tell({ category: "back_on_sale", dedupe: `back-on-sale:${what.dealId}`, text: `🔁 Back on sale: ${cars(what.plates)}\n${deal ? `${deal.dealNo} · ${deal.buyer}\n` : ""}${what.reason}\nBy ${who}.${left.length ? `\nStill to do for ${cars(left)}: put it back on PRICELIST without RESERVED or SOLD, and update the sold units sheet.` : "\nPRICELIST is already cleared."}${given ? `\nThe releasing docs of ${given} were already given out: get them back.` : ""}\n${appUrl(`/deals/${what.dealId}`)}` });
  } catch (e) { console.warn(`[notify] back on sale: ${e instanceof Error ? e.message : "unknown"}`); }
}

/** The buyer of a new deal hands in a car: Buying hears it, with a link that starts Add a car from what the receipt says. */
export async function tradeInComing(actorId: string, dealId: string, dealNo: string, s: { receivedFrom: string; ti: { year: string; unit: string; plate: string; value: string } }): Promise<void> {
  const car = [s.ti.year, s.ti.unit].filter(Boolean).join(" "), plate = s.ti.plate.trim();
  await tell({ category: "trade_in", dedupe: `trade-in:${dealId}`, text: `🔄 Trade-in coming: ${car}${plate ? ` (${plate})` : ""}\nFrom ${s.receivedFrom}, deal ${dealNo}, valued at ₱${s.ti.value}.\nBy ${await nameOf(actorId)}. Add the car when it arrives${addingCars() ? `:\n${appUrl(`/documents/add?tradein=${dealId}`)}` : ", in the other app."}` });
}

export const userChanged = (actorId: string, text: string) => nameOf(actorId).then((who) => tell({ category: "user_change", except: actorId, text: `👤 ${text}\nBy ${who}.` }));

/** A new car was added in Gold Aces: Documentation hears it, unless they added it themselves. */
export const carAdded = async (plate: string, name: string, actorId: string) => tell({ category: "car_added", except: actorId, text: `🚗 New car added by ${await nameOf(actorId)}\n${name} (${plate})\n${appUrl(`/documents/${plate}`)}` });

/** Sales put sold papers on a car: Documentation hears it once an hour per car, not once per photo. */
export const soldPapersAdded = async (plate: string, name: string, actorId: string) => tell({ category: "sold_papers_added", except: actorId, dedupe: `sold-added:${plate}:${new Date().toISOString().slice(0, 13)}`, text: `📷 Sold papers added by ${await nameOf(actorId)}\n${name} (${plate})\n${appUrl(`/documents/${plate}`)}` });

/** A photo upload failed because Drive (the Apps Script) did not work, not because of what the person typed: the Admins hear it, at most once an hour. */
export async function driveProblem(message: string): Promise<void> {
  if (!/Apps Script|Could not reach|did not answer|Script error|DOC_|script is still|Drive/i.test(message)) return;
  await tell({ category: "system_alert", dedupe: `alert:drive:${new Date().toISOString().slice(0, 13)}`, text: `🚨 A document upload to Google Drive failed.\n${message.slice(0, 300)}\nCheck the Apps Script deployment and Admin → Go-live check.\n${appUrl("/admin/golive")}` });
}

