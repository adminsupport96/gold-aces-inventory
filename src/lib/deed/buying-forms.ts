import "server-only";
import { cache } from "react";
import type { Car } from "@/lib/docs/car";
import { isBuyingPayment, type BuyingPayment } from "@/lib/cars/buying-payment";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { payeeOf, withAnswers } from "@/lib/docs/seller";
import { loadSeller } from "@/lib/docs/seller-server";
import { spareKeyState } from "@/lib/pricelist/import";
import { papersToTick, type AgreementInput } from "./agreement";
import { breakdownStart, pesos, type ArInput } from "./buying-ar";

/** Who the two papers can name: the owner on the CR (with their address), and who receives the money when the seller's form says it is someone else. */
export interface Receivers { owner: string; address: string; payee: string | null }
export interface BuyingForms { ar: ArInput; receivers: Receivers; agreement: AgreementInput; payment: BuyingPayment | null }
const PLACE = "Mandaue City, Cebu";

/** What the seller's two papers start with (the car's page and the end of Add a car): the seller from the Seller card, the buying price, the car
 *  from its checked CR. Never who the buyer is. What the seller was given for a reservation or as an initial payment is not kept in the app: it is typed. */
export const loadBuyingForms = cache(async (car: Car): Promise<BuyingForms> => {
  const [view, { data }] = await Promise.all([
    loadSeller(car), docsDb().from("docs_units_current").select("buying_price, buying_payment, spare_key").eq("plate_no", car.folder.plate_no).maybeSingle(),
  ]);
  const row = (data ?? {}) as { buying_price?: number | string | null; buying_payment?: string | null; spare_key?: string | null };
  const price = Number(row.buying_price) || null, payment = isBuyingPayment(row.buying_payment) ? row.buying_payment : null;
  const part = payment === "reserved" || payment === "initial";
  const seller = withAnswers(view.start, view.answers), date = manilaToday();
  const { color, ...unit } = view.car;
  const payee = payeeOf(view.who, seller.name);
  return {
    payment, receivers: { owner: seller.name, address: seller.address, payee },
    // only reserved or an initial payment: the full price was not received, so the amount waits to be typed
    ar: { received_by: payee ?? seller.name, amount: price && !part ? price.toLocaleString("en-US") : "", method: "Cash", from: "", paying_for: payment === "reserved" ? "reservation" : payment === "initial" ? "initial payment" : "full payment", ...unit, color, date, place: PLACE, breakdown: breakdownStart(price), total: "" },
    agreement: {
      seller_name: payee ?? seller.name, seller_status: "", seller_address: payee ? "" : seller.address, buyer_name: "", buyer_status: "", buyer_address: "", // blank on purpose: the seller is not told who buys (the owner, 22 Dec 2026)
      reservation: "", price: price ? pesos(price) : "", balance: "", office: "", ...unit, date, place: PLACE, papers: papersToTick(car.caseType, spareKeyState(row.spare_key) === "yes"),
    },
  };
});
