import { Banknote } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";
import { CardContent } from "@/components/ui/card";
import { BUYING_PAYMENTS, isBuyingPayment } from "@/lib/cars/buying-payment";
import { docsDb } from "@/lib/docsbible/review-server";
import { BuyingPaymentSelect } from "./buying-payment-select";
import { FoldCard } from "./fold-card";

const pesos = (v: unknown) => (Number(v) > 0 ? `₱${Number(v).toLocaleString("en-US")}` : "Not recorded");

/** What Gold Aces paid and whether the seller is fully paid (Super Admin, Admin and Buying only: the page checks seesBuyingPrice). */
export async function BoughtPriceCard({ plate }: { plate: string }) {
  const { data, error } = await docsDb().from("docs_units_current").select("buying_price, buying_below_price, buying_payment").eq("plate_no", plate).maybeSingle();
  if (error || !data) return null;
  const r = data as { buying_price: unknown; buying_below_price: unknown; buying_payment: unknown };
  const status = isBuyingPayment(r.buying_payment) ? r.buying_payment : "";
  return (
    <FoldCard id="bought-price" icon={<Banknote />} tint="max-lg:bg-emerald-700" title="Buying price" end={<Pill tone={status === "paid" ? "emerald" : "amber"} className="lg:hidden">{BUYING_PAYMENTS.find(([k]) => k === status)?.[1] ?? "Not answered"}</Pill>}>
      <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
        <div><p className="text-muted-foreground">Buying price</p><p className="font-medium tabular-nums">{pesos(r.buying_price)}</p></div>
        <div><p className="text-muted-foreground">Below price</p><p className="font-medium tabular-nums">{pesos(r.buying_below_price)}</p></div>
        <BuyingPaymentSelect key={status} plate={plate} saved={status} />
      </CardContent>
    </FoldCard>
  );
}
