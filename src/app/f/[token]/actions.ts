"use server";

import { askedKeys, checkAnswers, type SellerKey } from "@/lib/docs/seller";
import { plateOfSellerToken } from "@/lib/docs/seller-link";
import { loadSeller, saveSellerAnswers } from "@/lib/docs/seller-server";
import { loadCar } from "@/lib/docs/service";

export type SendResult = { ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey, string>> };
const GONE = "This link has expired or is not valid. Ask for a new one.";

/** The seller sends their details through the seller's link: no login, so the link is the only key, and only the boxes asked are kept. */
export async function sendSellerAnswersAction(token: string, input: unknown): Promise<SendResult> {
  const plate = plateOfSellerToken(String(token), process.env.GROKBOT_CALLBACK_SECRET?.trim() ?? "");
  if (!plate) return { ok: false, message: GONE };
  try {
    const car = await loadCar(plate);
    if (!car) return { ok: false, message: GONE };
    const asked = askedKeys((await loadSeller(car)).start);
    if (!asked.length) return { ok: true };
    const checked = checkAnswers(asked, input);
    if (!checked.ok) return { ok: false, message: "Some boxes need a look.", errors: checked.errors };
    return (await saveSellerAnswers(plate, checked.value)) ? { ok: true } : { ok: false, message: GONE };
  } catch {
    return { ok: false, message: "Could not send just now. Please try again in a minute." };
  }
}
