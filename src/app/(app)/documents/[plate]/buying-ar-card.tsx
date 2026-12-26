import { FileSignature } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import type { Car } from "@/lib/docs/car";
import { loadBuyingForms } from "@/lib/deed/buying-forms";
import { AgreementForm } from "./agreement-form";
import { BuyingArForm } from "./buying-ar-form";
import { FoldCard } from "./fold-card";

/** The AR the seller signs when Gold Aces pays them (loadBuyingForms says where each blank comes from): it prints the buying price, so for the roles that see it. */
export async function BuyingArCard({ car }: { car: Car }) {
  const forms = await loadBuyingForms(car);
  return <FoldCard id="buying-ar" icon={<FileSignature />} tint="bg-yellow-700" title="Acknowledgment receipt" hint="the seller signs when paid"><CardContent><BuyingArForm plate={car.folder.plate_no} initial={forms.ar} receivers={forms.receivers} /></CardContent></FoldCard>;
}

/** The agreement for a car only reserved with its seller (22 Dec 2026): it prints the buying price, so for the roles that see it. */
export async function AgreementCard({ car }: { car: Car }) {
  const forms = await loadBuyingForms(car);
  return <FoldCard id="agreement" icon={<FileSignature />} tint="bg-yellow-700" title="Agreement" hint="when the car is only reserved"><CardContent><AgreementForm plate={car.folder.plate_no} initial={forms.agreement} receivers={forms.receivers} /></CardContent></FoldCard>;
}
