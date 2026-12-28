"use server";

import { plateOfSellerToken, sellerSecret } from "@/lib/docs/seller-link";
import { takeSellerAnswers, type SendResult } from "@/lib/docs/seller-form-server";
import { loadCar } from "@/lib/docs/service";

const GONE = "This link has expired or is not valid. Ask for a new one.";

/** The seller sends their details through the seller's link: no login, so the link is the only key; they are saved on the car record by
 *  themselves (22 Dec 2026) and stay editable on the Seller card. */
export async function sendSellerAnswersAction(token: string, input: unknown): Promise<SendResult> {
  const plate = plateOfSellerToken(String(token), sellerSecret());
  if (!plate) return { ok: false, message: GONE };
  try {
    return ((await loadCar(plate)) && (await takeSellerAnswers(plate, input, null))) || { ok: false, message: GONE };
  } catch {
    return { ok: false, message: "Could not send just now. Please try again in a minute." };
  }
}
