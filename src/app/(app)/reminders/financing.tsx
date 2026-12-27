import Link from "next/link";
import { Landmark } from "lucide-react";
import { waited, type FinancingRow } from "@/lib/deal/financing";
import { DealAdminActions } from "../deals/[id]/deal-actions";
import { CardIcon } from "../documents/[plate]/card-icon";

/** Financed sales nobody has answered for: Approved makes the car SOLD, Declined cancels the sale. */
export function Financing({ rows, today }: { rows: FinancingRow[]; today: string }) {
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-base font-medium">Waiting for financing</h2>
      <div className="overflow-hidden rounded-xl ring-1 ring-foreground/10">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 border-t p-4 first:border-t-0 max-sm:flex-wrap">
            <CardIcon tint="bg-teal-600"><Landmark /></CardIcon>
            <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-3rem)]"><p className="font-medium">{r.buyer}</p><p className="text-sm text-muted-foreground"><Link href={r.plateNos[0] ? `/documents/${r.plateNos[0]}?tab=sale` : `/deals/${r.id}`} className="underline underline-offset-2">{r.car} · {r.plates}</Link> · {r.lender} · {waited(r, today)}</p></div>
            <div className="max-sm:pl-11"><DealAdminActions mode="deal" dealId={r.id} loanStatus="waiting" answers institution={r.lender} canCancel declined financed tradeIn={r.tradeIn} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}
