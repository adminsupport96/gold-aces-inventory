import { FileText } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { detectionsOf, type Car } from "@/lib/docs/car";
import { carRecordOf } from "@/lib/docs/ocr/car-record";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Transfer } from "@/lib/transfers/model";
import { formatPlate } from "@/lib/cars/standards";
import { deedCar } from "@/lib/bible/sheet";
import { DEED_LABELS, deedCarLines, type DeedInput } from "@/lib/deed/layout";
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
 *  from DOCS (31 Dec 2026), and from its record (its checked CR) what DOCS leaves blank. The place and date of signing stay blank: the notary writes them. */
/** `sale` null: no sale recorded yet (19 Dec 2026): the deed still shows, the buyer and the price to type. */
export async function DeedCard({ car, sale }: { car: Car; sale: Transfer | null }) {
  const [record, seller, buyer] = await Promise.all([
    carRecordOf(createAdminClient(), car.folder.plate_no).catch(() => null),
    loadSeller(car).catch(() => null),
    sale?.buyer ? buyerByName(sale.buyer).catch(() => null) : null,
  ]);
  const docs = await deedCar({ id: record?.id, plate: car.folder.plate_no, arrived: record?.arrived }).catch((e) => { console.error(`[deed] DOCS was not read: ${e instanceof Error ? e.message : "unknown"}`); return "failed" as const; });
  const ours = deedCarLines(record?.values ?? {}, formatPlate(car.folder.plate_no), sale ?? {});
  const lines = docs && docs !== "failed" ? deedCarLines({ ...record?.values, ...docs.values }, formatPlate(car.folder.plate_no), sale ?? {}) : ours;
  const same = (a: string, b: string) => a.replace(/[^A-Z0-9]/gi, "").toUpperCase() === b.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const differ = (["motor_no", "serial_no"] as const).filter((k) => ours[k] && !same(ours[k], lines[k]));
  const s = seller ? withAnswers(seller.start, seller.answers) : null;
  // two owners (28 Dec 2026): both names and both IDs on the vendor's side
  const co = seller?.co ?? null, [named, coName] = vendorNames(s?.name ?? "", co?.name);
  // no seller in the app yet: the OWNER on DOCS, the rest left for Sales to type (31 Dec 2026)
  const [owner, second] = named || !docs || docs === "failed" ? [named, coName] : (docs.values.reg_owner_name ?? "").split(" / ");
  // the buyer's ID as read from its photo in the OUT documents (a person checks it against the ID before printing)
  const id = car.files.filter((f) => f.doc_types.includes("buyer_id")).flatMap((f) => detectionsOf(f.details) ?? []).find((d) => d.documentNumber);
  const initial: DeedInput = {
    place: "", vendor_name: owner, vendor_address: bothAddresses(s?.address ?? "", co?.address), vendor_cei: s ? idLine(s) : "",
    ...(second ? { vendor2_name: second } : {}), ...(co ? { vendor2_cei: idLine(co) } : second ? { vendor2_cei: "" } : {}),
    ...(seller && seller.rep !== null ? { vendor_rep: seller.rep } : {}),
    vendee_name: sale?.buyer ?? "", vendee_address: sale?.address || buyer?.address || "",
    vendee_cei: id ? join(id.idType, "No.", id.documentNumber) : buyer ? buyerIdLine(buyer) : "",
    price: sale?.agreedPrice ? String(sale.agreedPrice) : "",
    ...lines,
  };
  const noSeller = !owner;
  return (
    <FoldCard id="deed" icon={<FileText />} tint="bg-violet-600" title="Deed of sale to the buyer" wide>
      <CardContent className="space-y-4">
        {!sale && <p className="text-sm text-muted-foreground">No sale recorded yet: type the buyer and the price.</p>}
        <p className="text-sm text-muted-foreground">Fill in what is blank, check it all against the OR/CR and the IDs, then print. Nothing here is saved.</p>
        {noSeller && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">No seller yet. Check the CR and fill the Seller card, or type the seller here.</p>}
        {docs === "failed" && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">The DOCS sheet could not be read. The car&apos;s details are the app&apos;s own: check them on the sheet.</p>}
        {differ.map((k) => <p key={k} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{DEED_LABELS[k]} is {lines[k]} on the DOCS sheet but {ours[k]} in the app. Check the CR.</p>)}
        <DeedForm plate={car.folder.plate_no} initial={initial} open={["place"]} vendorLegend="Seller (vendor): the registered owner on the CR" carLegend={docs && docs !== "failed" ? `The car, from ${docs.tab}` : undefined} />
      </CardContent>
    </FoldCard>
  );
}
