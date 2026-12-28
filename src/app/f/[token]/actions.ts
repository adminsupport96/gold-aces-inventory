"use server";

import { refreshClientsSheet } from "@/lib/clients/sheet";
import { checkAnswers, checkCo, cleanAbout, cleanWho, CO_KEYS, type CoAnswers, needsName, needsPayee, SELLER_KEYS, type CoKey, type SellerKey } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerSecret } from "@/lib/docs/seller-link";
import { loadSeller, saveSeller, saveSellerAnswers } from "@/lib/docs/seller-server";
import { loadCar } from "@/lib/docs/service";

export type SendResult = { ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey | "payee" | "name", string>>; coErrors?: Partial<Record<CoKey, string>> };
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
    // the second owner, when the seller says there is one: their name is needed, a box left blank changes nothing
    const rawCo = (input as { co?: unknown } | null)?.co;
    const co = rawCo && typeof rawCo === "object" ? checkCo({ name: "", ...Object.fromEntries(CO_KEYS.map((k) => [k, (rawCo as Record<string, unknown>)[k]]).filter(([, v]) => typeof v === "string" && v.trim())) }) : null;
    const checked = checkAnswers(SELLER_KEYS, input, !co && !Object.keys(about).length && !Object.keys(who).length);
    const payeeMissing = needsPayee(who) && !who.payee, nameMissing = needsName(who) && !who.name;
    if (!checked.ok || payeeMissing || nameMissing || (co && !co.ok)) return { ok: false, message: "Some boxes need a look.", ...(co && !co.ok ? { coErrors: co.errors } : {}), errors: { ...(checked.ok ? {} : checked.errors), ...(payeeMissing ? { payee: "Type the full name of the person receiving the payment." } : {}), ...(nameMissing ? { name: "Type your full name." } : {}) } };
    const kept = await saveSellerAnswers(plate, { ...checked.value, ...(Object.keys(about).length ? { about } : {}), ...(Object.keys(who).length ? { who } : {}), ...(co?.ok ? { co: co.value as CoAnswers } : {}) });
    if (!kept) return { ok: false, message: GONE };
    // kept above: when this fails, the Seller card saves them the next time it is opened
    await saveSeller(plate, {}, null).then((r) => { if (r.ok) refreshClientsSheet(); else console.error(`[seller link] not saved: ${r.message}`); }, (e) => console.error(`[seller link] not saved: ${e instanceof Error ? e.message : "unknown"}`));
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not send just now. Please try again in a minute." };
  }
}
