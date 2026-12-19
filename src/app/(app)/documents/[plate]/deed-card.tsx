import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { detectionsOf, type Car } from "@/lib/docs/car";
import { carRecordOf } from "@/lib/docs/ocr/car-record";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Transfer } from "@/lib/transfers/model";
import { formatPlate } from "@/lib/cars/standards";
import { deedCarLines, type DeedInput } from "@/lib/deed/layout";
import { loadSeller } from "@/lib/docs/seller-server";
import { withAnswers } from "@/lib/docs/seller";
import { idLine } from "@/lib/deed/seller-sheet";
import { buyerByName } from "@/lib/buyers/server";
import { buyerIdLine } from "@/lib/buyers/model";
import { DeedForm } from "./deed-form";

const join = (...xs: (string | null | undefined)[]) => xs.map((x) => (x ?? "").trim()).filter(Boolean).join(" ");

/** The deed of sale to the buyer: the seller's open deed with the buyer filled in (the owner, 19 Dec 2026). The vendor is the registered owner Buying
 *  recorded on the Seller card (what it shows: the seller's answers, the saved details or the papers), the buyer and price come from the sale (the
 *  address and ID from the registered buyer of that name when the sale and the OUT papers lack them), the car
 *  from its checked CR. The place and date of signing stay blank: the notary writes them. */
/** `sale` null: no sale recorded yet (19 Dec 2026): the deed still shows, the buyer and the price to type. */
export async function DeedCard({ car, sale }: { car: Car; sale: Transfer | null }) {
  const [record, seller, buyer] = await Promise.all([
    carRecordOf(createAdminClient(), car.folder.plate_no).catch(() => null),
    loadSeller(car).catch(() => null),
    sale?.buyer ? buyerByName(sale.buyer).catch(() => null) : null,
  ]);
  const unit = record?.values ?? {};
  const s = seller ? withAnswers(seller.start, seller.answers) : null;
  // the buyer's ID as read from its photo in the OUT documents (a person checks it against the ID before printing)
  const id = car.files.filter((f) => f.doc_types.includes("buyer_id")).flatMap((f) => detectionsOf(f.details) ?? []).find((d) => d.documentNumber);
  const initial: DeedInput = {
    place: "", vendor_name: s?.name ?? "", vendor_address: s?.address ?? "", vendor_cei: s ? idLine(s) : "",
    vendee_name: sale?.buyer ?? "", vendee_address: sale?.address || buyer?.address || "",
    vendee_cei: id ? join(id.idType, "No.", id.documentNumber) : buyer ? buyerIdLine(buyer) : "",
    price: sale?.agreedPrice ? String(sale.agreedPrice) : "",
    ...deedCarLines(unit, formatPlate(car.folder.plate_no), sale ?? {}),
  };
  const noSeller = !s?.name;
  return (
    <Card id="deed">
      <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5" aria-hidden /> Deed of sale to the buyer</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {!sale && <p className="text-sm text-muted-foreground">No sale is recorded for this car yet: type the buyer and the price.</p>}
        <p className="text-sm text-muted-foreground">Filled from the Seller card (the registered owner Buying recorded), the sale, the registered buyer (Buyers) and the car&apos;s checked CR. Check every blank against the original OR/CR and the IDs, then print it on the pre-printed long bond deed. Nothing here is saved: the deed is the paper.</p>
        {noSeller && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">The seller is not known yet: check the CR on IN documents and fill the Seller card, or type the seller here.</p>}
        <DeedForm plate={car.folder.plate_no} initial={initial} open={["place"]} vendorLegend="Seller (vendor): the registered owner on the CR" />
      </CardContent>
    </Card>
  );
}
