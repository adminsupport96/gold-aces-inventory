import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppSettings } from "@/lib/deal/settings";
import { detectionsOf, type Car } from "@/lib/docs/car";
import { carRecordOf } from "@/lib/docs/ocr/car-record";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Transfer } from "@/lib/transfers/model";
import { formatPlate } from "@/lib/cars/standards";
import { deedCarLines, type DeedInput } from "@/lib/deed/layout";
import { DeedForm } from "./deed-form";

const join = (...xs: (string | null | undefined)[]) => xs.map((x) => (x ?? "").trim()).filter(Boolean).join(" ");

/** The deed of sale from Gold Aces to the buyer, filled from Settings (the seller), the sale (the buyer and price) and the car's record (from its checked CR). */
/** `sale` null: no sale recorded yet (19 Dec 2026): the deed still shows, the buyer and the price to type. */
export async function DeedCard({ car, sale, company }: { car: Car; sale: Transfer | null; company: AppSettings["company"] }) {
  const unit = (await carRecordOf(createAdminClient(), car.folder.plate_no).catch(() => null))?.values ?? {};
  // the buyer's ID as read from its photo in the OUT documents (a person checks it against the ID before printing)
  const id = car.files.filter((f) => f.doc_types.includes("buyer_id")).flatMap((f) => detectionsOf(f.details) ?? []).find((d) => d.documentNumber);
  const initial: DeedInput = {
    place: company.deedPlace, vendor_name: company.deedName, vendor_address: company.deedAddress, vendor_cei: company.deedId,
    vendee_name: sale?.buyer ?? "", vendee_address: sale?.address ?? "", vendee_cei: id ? join(id.idType, "No.", id.documentNumber) : "",
    price: sale?.agreedPrice ? String(sale.agreedPrice) : "",
    ...deedCarLines(unit, formatPlate(car.folder.plate_no), sale ?? {}),
  };
  const noSeller = !company.deedName;
  return (
    <Card id="deed">
      <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5" aria-hidden /> Deed of sale to the buyer</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {!sale && <p className="text-sm text-muted-foreground">No sale is recorded for this car yet: type the buyer and the price.</p>}
        <p className="text-sm text-muted-foreground">Filled from the sale and the car&apos;s checked CR. Check every blank against the original OR/CR and the IDs, then print it on the pre-printed long bond deed. Nothing here is saved: the deed is the paper.</p>
        {noSeller && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Gold Aces&apos; name, address and ID for the deed are not in Settings yet (Settings → Print and company → Deed of sale). Type them here, or ask an Admin to set them once.</p>}
        <DeedForm plate={car.folder.plate_no} initial={initial} />
      </CardContent>
    </Card>
  );
}
