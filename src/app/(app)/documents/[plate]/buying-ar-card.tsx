import type { Car } from "@/lib/docs/car";
import { loadBuyingForms } from "@/lib/deed/buying-forms";
import { AgreementForm } from "./agreement-form";
import { BuyingArForm } from "./buying-ar-form";
import { PaperFold } from "./paper-fold";

/** The AR the seller signs when Gold Aces pays them (loadBuyingForms says where each blank comes from). */
export async function BuyingArCard({ car }: { car: Car }) {
  return <PaperFold id="buying-ar" title="Acknowledgment receipt" hint="the seller signs when paid"><BuyingArForm plate={car.folder.plate_no} initial={(await loadBuyingForms(car)).ar} /></PaperFold>;
}

/** The agreement for a car only reserved with its seller (22 Dec 2026): it prints the buying price, so for the roles that see it. */
export async function AgreementCard({ car }: { car: Car }) {
  return <PaperFold id="agreement" title="Agreement" hint="when the car is only reserved"><AgreementForm plate={car.folder.plate_no} initial={(await loadBuyingForms(car)).agreement} /></PaperFold>;
}
