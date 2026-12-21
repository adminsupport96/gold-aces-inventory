"use server";

import { requireModule } from "@/lib/auth";
import { manilaToday } from "@/lib/dates";
import { createBuyer, searchBuyers, type CreateBuyerResult } from "@/lib/buyers/server";
import type { Buyer, BuyerInput } from "@/lib/buyers/model";
import { refreshClientsSheet } from "@/lib/clients/sheet";

/** New receipt's buyer search (name or mobile). */
export async function searchBuyersAction(q: string): Promise<{ ok: true; buyers: Buyer[] } | { ok: false; error: string }> {
  await requireModule("new");
  try { return { ok: true, buyers: await searchBuyers(String(q).slice(0, 80)) }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "The buyers could not be searched." }; }
}

/** The client filled the form on the salesperson's device; the salesperson saved and confirmed it. */
export async function createBuyerAction(input: BuyerInput): Promise<CreateBuyerResult> {
  const user = await requireModule("new");
  const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const r = await createBuyer({ fullName: s(input.fullName, 200), mobile: s(input.mobile, 30), email: s(input.email, 200), address: s(input.address, 400), birthday: s(input.birthday, 10), idType: s(input.idType, 80), idNo: s(input.idNo, 80), privacyOk: input.privacyOk === true, promoOk: input.promoOk === true }, user.id, manilaToday());
  if (r.ok) refreshClientsSheet();
  return r;
}
