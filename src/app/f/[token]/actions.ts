"use server";

import { refreshClientsSheet } from "@/lib/clients/sheet";
import { checkAnswers, cleanAbout, cleanWho, needsName, needsPayee, SELLER_KEYS, type SellerKey } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerSecret } from "@/lib/docs/seller-link";
import { loadSeller, saveSeller, saveSellerAnswers } from "@/lib/docs/seller-server";
import { loadCar } from "@/lib/docs/service";

export type SendResult = { ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey | "payee" | "name", string>> };
const GONE = "This link has expired or is not valid. Ask for a new one.";

/** The seller sends their details through the seller's link: no login, so the link is the only key; they are saved on the car record by
 *  themselves (22 Dec 2026) and stay editable on the Seller card. */
export async function sendSellerAnswersAction(token: string, input: unknown): Promise<SendResult> {
  const plate = plateOfSellerToken(String(token), sellerSecret());
  if (!plate) return { ok: false, message: GONE };
  try {
    const car = await loadCar(plate);
    if (!car) return { ok: false, message: GONE };
    if (!(await loadSeller(car)).hasRecord) return { ok: false, message: GONE };
    const about = cleanAbout((input as { about?: unknown } | null)?.about);
    const who = cleanWho((input as { who?: unknown } | null)?.who);
    const checked = checkAnswers(SELLER_KEYS, input, !Object.keys(about).length && !Object.keys(who).length);
    const payeeMissing = needsPayee(who) && !who.payee, nameMissing = needsName(who) && !who.name;
    if (!checked.ok || payeeMissing || nameMissing) return { ok: false, message: "Some boxes need a look.", errors: { ...(checked.ok ? {} : checked.errors), ...(payeeMissing ? { payee: "Type the full name of the person receiving the payment." } : {}), ...(nameMissing ? { name: "Type your full name." } : {}) } };
    const kept = await saveSellerAnswers(plate, { ...checked.value, ...(Object.keys(about).length ? { about } : {}), ...(Object.keys(who).length ? { who } : {}) });
    if (!kept) return { ok: false, message: GONE };
    // kept above: when this fails, the Seller card saves them the next time it is opened
    await saveSeller(plate, {}, null).then((r) => { if (r.ok) refreshClientsSheet(); else console.error(`[seller link] not saved: ${r.message}`); }, (e) => console.error(`[seller link] not saved: ${e instanceof Error ? e.message : "unknown"}`));
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not send just now. Please try again in a minute." };
  }
}
