"use server";

import { checkAnswers, cleanAbout, cleanWho, SELLER_KEYS, type SellerKey } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerSecret } from "@/lib/docs/seller-link";
import { loadSeller, saveSellerAnswers } from "@/lib/docs/seller-server";
import { loadCar } from "@/lib/docs/service";

export type SendResult = { ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey, string>> };
const GONE = "This link has expired or is not valid. Ask for a new one.";

/** The seller sends their details through the seller's link: no login, so the link is the only key; they wait for Buying to check and save. */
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
    if (!checked.ok) return { ok: false, message: "Some boxes need a look.", errors: checked.errors };
    return (await saveSellerAnswers(plate, { ...checked.value, ...(Object.keys(about).length ? { about } : {}), ...(Object.keys(who).length ? { who } : {}) })) ? { ok: true } : { ok: false, message: GONE };
  } catch {
    return { ok: false, message: "Could not send just now. Please try again in a minute." };
  }
}
