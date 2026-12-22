import "server-only";
import { cache } from "react";
import type { Car } from "@/lib/docs/car";
import { isBuyingPayment, type BuyingPayment } from "@/lib/cars/buying-payment";
import { getSettings } from "@/lib/data";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { withAnswers } from "@/lib/docs/seller";
import { loadSeller } from "@/lib/docs/seller-server";
import { spareKeyState } from "@/lib/pricelist/import";
import { papersToTick, type AgreementInput } from "./agreement";
import { breakdownStart, pesos, type ArInput } from "./buying-ar";

export interface BuyingForms { ar: ArInput; agreement: AgreementInput; payment: BuyingPayment | null }
const PLACE = "Mandaue City, Cebu";

/** What the seller's two papers start with (the car's page and the end of Add a car): the seller from the Seller card, the buying price, the car
 *  from its checked CR, Gold Aces from the settings. What the seller was given for a reservation is not kept in the app: it is typed. */
export const loadBuyingForms = cache(async (car: Car): Promise<BuyingForms> => {
  const [view, { data }, { company }] = await Promise.all([
    loadSeller(car), docsDb().from("docs_units_current").select("buying_price, buying_payment, spare_key").eq("plate_no", car.folder.plate_no).maybeSingle(), getSettings(),
  ]);
  const row = (data ?? {}) as { buying_price?: number | string | null; buying_payment?: string | null; spare_key?: string | null };
  const price = Number(row.buying_price) || null, payment = isBuyingPayment(row.buying_payment) ? row.buying_payment : null, reserved = payment === "reserved";
  const seller = withAnswers(view.start, view.answers), date = manilaToday();
  const { color, ...unit } = view.car;
  return {
    payment,
    // a car only reserved: the full price was not received, so the amount waits to be typed
    ar: { received_by: seller.name, amount: price && !reserved ? price.toLocaleString("en-US") : "", method: "Cash", from: "", paying_for: reserved ? "reservation" : "full payment", ...unit, color, date, place: PLACE, breakdown: breakdownStart(price), total: "" },
    agreement: {
      seller_name: seller.name, seller_status: "", seller_address: seller.address, buyer_name: company.name, buyer_status: "", buyer_address: PLACE,
      reservation: "", price: price ? pesos(price) : "", balance: "", office: company.name, ...unit, date, place: PLACE, papers: papersToTick(car.caseType, spareKeyState(row.spare_key) === "yes"),
    },
  };
});
