import { FileText } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { detectionsOf, type Car } from "@/lib/docs/car";
import { carRecordOf } from "@/lib/docs/ocr/car-record";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Transfer } from "@/lib/transfers/model";
import { formatPlate } from "@/lib/cars/standards";
import { deedCarLines, type DeedInput } from "@/lib/deed/layout";
import { loadSeller } from "@/lib/docs/seller-server";
import { bothAddresses, vendorNames, withAnswers } from "@/lib/docs/seller";
import { idLine } from "@/lib/deed/seller-sheet";
import { buyerByName } from "@/lib/buyers/server";
import { buyerIdLine } from "@/lib/buyers/model";
import { DeedForm } from "./deed-form";
import { FoldCard } from "./fold-card";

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
  // two owners (28 Dec 2026): both names and both IDs on the vendor's side
  const co = seller?.co ?? null, [owner, second] = vendorNames(s?.name ?? "", co?.name);
  // the buyer's ID as read from its photo in the OUT documents (a person checks it against the ID before printing)
  const id = car.files.filter((f) => f.doc_types.includes("buyer_id")).flatMap((f) => detectionsOf(f.details) ?? []).find((d) => d.documentNumber);
  const initial: DeedInput = {
    place: "", vendor_name: owner, vendor_address: bothAddresses(s?.address ?? "", co?.address), vendor_cei: s ? idLine(s) : "",
    ...(second ? { vendor2_name: second } : {}), ...(co ? { vendor2_cei: idLine(co) } : {}),
    ...(seller && seller.rep !== null ? { vendor_rep: seller.rep } : {}),
    vendee_name: sale?.buyer ?? "", vendee_address: sale?.address || buyer?.address || "",
    vendee_cei: id ? join(id.idType, "No.", id.documentNumber) : buyer ? buyerIdLine(buyer) : "",
    price: sale?.agreedPrice ? String(sale.agreedPrice) : "",
    ...deedCarLines(unit, formatPlate(car.folder.plate_no), sale ?? {}),
  };
  const noSeller = !owner;
  return (
    <FoldCard id="deed" icon={<FileText />} tint="bg-violet-600" title="Deed of sale to the buyer" wide>
      <CardContent className="space-y-4">
        {!sale && <p className="text-sm text-muted-foreground">No sale recorded yet: type the buyer and the price.</p>}
        <p className="text-sm text-muted-foreground">Filled in for you. Check every blank against the OR/CR and the IDs, then print it on the long bond deed. Nothing here is saved.</p>
        {noSeller && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">No seller yet. Check the CR and fill the Seller card, or type the seller here.</p>}
        <DeedForm plate={car.folder.plate_no} initial={initial} open={["place"]} vendorLegend="Seller (vendor): the registered owner on the CR" />
      </CardContent>
    </FoldCard>
  );
}
