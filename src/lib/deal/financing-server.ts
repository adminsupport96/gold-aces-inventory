import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toDealView } from "@/lib/data";
import { manilaToday } from "@/lib/dates";
import { appUrl, notify } from "@/lib/notify";
import { sheetStatuses } from "@/lib/pricelist/status";
import { syncSalePayment } from "@/lib/sales/ensure";
import { createAdminClient } from "@/lib/supabase/admin";
import { financingText, stillWaiting, type FinancingRow } from "./financing";

const db = () => createAdminClient() as unknown as SupabaseClient; // sold_reports is not in the generated types

async function unanswered(): Promise<FinancingRow[]> {
  const { data, error } = await db().from("deal_summaries").select("*").eq("status", "open").eq("sale_type", "financing").neq("loan_status", "released").order("created_at").limit(1000);
  if (error) throw new Error(`The financed sales could not be read: ${error.message}`);
  return (data ?? []).map((r) => {
    const d = toDealView(r as never);
    return { id: d.id, dealNo: d.dealNo, buyer: d.buyerName, car: d.unitName, plates: d.plates, plateNos: d.units.map((u) => u.plate_no), lender: d.institution ?? "Financing", since: d.loanSince ?? manilaToday(new Date(d.createdAt)), createdAt: d.createdAt,
      tradeIn: [d.tradeInInfo?.year, d.tradeInInfo?.unit, d.tradeInInfo?.plate].filter(Boolean).join(" ") };
  });
}

/** Plates SOLD on the sold units sheet (none when the sheets cannot be read: the sale is then asked about once more). */
async function soldPlates(): Promise<Set<string>> {
  const sheet = await sheetStatuses().catch(() => null);
  return new Set([...(sheet ?? [])].filter(([, s]) => !s.listed && s.state === "Sold").map(([plate]) => plate));
}

/** The financed sales still waiting for an answer, oldest first. */
export async function loadFinancing(): Promise<FinancingRow[]> {
  const rows = await unanswered();
  if (!rows.length) return [];
  const [sold, reports] = await Promise.all([soldPlates(), db().from("sold_reports").select("plate, reported_at").is("withdrawn_at", null).in("plate", rows.flatMap((r) => r.plateNos)).order("reported_at")]);
  return stillWaiting(rows, sold, new Map((reports.data ?? []).map((r) => [r.plate as string, r.reported_at as string])));
}

/** 8:00, the Sales Manager: which financed sales need an answer. */
export async function financingDigest(today: string) {
  const text = financingText(today, await loadFinancing(), appUrl("/reminders"));
  return text ? notify({ category: "financing_waiting", dedupe: `financing:${today}`, text }) : { sent: 0 };
}

/** A financed car moved to the sold units sheet without an answer in the app: the financing was approved, so the sale stops waiting by itself. */
export async function closeSoldFinancing(today: string): Promise<{ closed: number }> {
  const rows = await unanswered();
  if (!rows.length) return { closed: 0 };
  const sold = await soldPlates();
  let closed = 0;
  for (const r of rows.filter((x) => x.plateNos.length > 0 && x.plateNos.every((p) => sold.has(p)))) {
    // only if nobody answered or cancelled it in the meantime
    const { data, error } = await db().from("deals").update({ loan_status: "released", loan_released_on: today }).eq("id", r.id).eq("status", "open").neq("loan_status", "released").select("id");
    if (error) throw new Error(`Deal ${r.dealNo} could not be closed: ${error.message}`);
    if (!data?.length) continue;
    closed++;
    await db().from("audit_logs").insert({ actor_id: null, action: "deal.loan", entity: "deal", entity_id: r.id, after: { deal_no: r.dealNo, status: "released", on: today, institution: r.lender, source: "sold sheet" } });
    const { data: deal } = await db().from("deal_summaries").select("*").eq("id", r.id).maybeSingle();
    if (deal) await syncSalePayment({ deal });
  }
  return { closed };
}
