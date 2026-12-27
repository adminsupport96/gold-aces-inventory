import Link from "next/link";
import { ArrowLeftRight, Printer, ReceiptText } from "lucide-react";
import { DealStatusBadge, Pill } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { formatDate, manilaToday } from "@/lib/dates";
import { dealsOfCar, type CarDeal } from "@/lib/deal/car-deals";
import { CARD } from "@/lib/deal/payments";
import { KIND_LABELS } from "@/lib/deal/types";
import { sheetStatuses } from "@/lib/pricelist/status";
import { answersFinancing, cancelsDeals, changesUnits, isAdmin } from "@/lib/roles";
import { formatPeso } from "@/lib/rules/money";
import { cn } from "@/lib/utils";
import { DealAdminActions } from "../../deals/[id]/deal-actions";
import { CardIcon } from "./card-icon";
import { AddProof, FullyPaid, ProofPhoto } from "./sale-receipt-parts";

/** The receipts (ARs) of the car (23 Dec 2026): after an AR is printed and paid, its proofs and the copy the buyer signed are added here. The deal's status is changed here too: Fully paid (SOLD on the price list), Cancel (cleared there), Change unit. */
export async function SaleReceiptsCard({ plate, user }: { plate: string; user: CurrentUser }) {
  const [deals, settings, sheet] = await Promise.all([dealsOfCar(plate), getSettings(), sheetStatuses().catch(() => null)]);
  const makes = user.modules.includes("new"), adds = user.modules.includes("upload"), opens = user.modules.includes("deals");
  if (!deals.length) return null;
  const live = deals.filter((d) => d.deal.status === "open"), ended = deals.filter((d) => d.deal.status !== "open");
  const remarks = sheet?.get(plate)?.listed ? sheet.get(plate)!.remarks : null;
  const methods = ["Cash", ...new Set([CARD, ...settings.wallets]), "Check"];

  const receiptsOf = (d: CarDeal) => d.receipts.map(({ receipt: r, slots }) => (
    <section key={r.id} aria-label={`Receipt ${r.receiptNo}`} className="rounded-xl bg-background ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2.5">
        <p className="min-w-0 flex-1"><b>AR {r.receiptNo}</b> <span className="text-muted-foreground">· {KIND_LABELS[r.kind]} · {formatDate(r.date)}</span></p>
        {r.status === "void" ? <Pill tone="red">VOID</Pill> : <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/print/${r.id}`} target="_blank" rel="noreferrer" />}><Printer /> Print</Button>}
      </div>
      <ul className="divide-y">
        {slots.map((s) => {
          const wanted = r.status === "approved" && !s.files.length;
          if (r.status === "void" && !s.files.length) return null;
          return (
            <li key={s.paymentId ?? s.kind} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="font-medium">{s.label}{s.amount > 0 && <span className="tabular-nums"> · {formatPeso(s.amount)}</span>}</p>
                <p className={cn("text-xs", wanted ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")}>{wanted ? (s.kind === "signed" ? "Signed copy still needed" : "Proof still needed") : s.kind === "signed" ? "Signed copy added" : "Proof added"}</p></div>
              {s.files.map((f) => <ProofPhoto key={f.id} id={f.id} name={s.label} canRemove={isAdmin(user.role) && !f.signed} />)}
              {adds && r.status === "approved" && <AddProof plate={plate} receipt={r.id} payment={s.paymentId} kind={s.kind} more={!wanted} label={s.label} />}
            </li>
          );
        })}
      </ul>
    </section>
  ));

  return (
    <Card id="sale-receipts">
      <CardHeader><CardTitle className="flex items-center gap-2 max-lg:gap-3"><CardIcon tint="bg-orange-600"><ReceiptText /></CardIcon><span className="flex-1">Receipts of the sale</span>{live[0] && <DealStatusBadge status={live[0].status} />}</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {live.map((d) => { const waits = d.deal.saleType === "financing" && d.deal.loanStatus !== "released"; return (
          <div key={d.deal.id} className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <p>Buyer <b>{d.deal.buyerName}</b></p>
              <p>Balance <b className="tabular-nums">{formatPeso(Math.max(0, d.deal.balance))}</b></p>
              {remarks !== null && <p>PRICELIST <b>{remarks || "no status"}</b></p>}
            </div>
            {d.sheetProblem && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">The price list was not updated. {d.sheetProblem}</p>}
            {receiptsOf(d)}
            {waits && <p className="text-muted-foreground">Waiting for {d.deal.institution}. The car becomes SOLD once it is approved.</p>}
            <div className="flex flex-wrap gap-2">
              {waits && opens && answersFinancing(user.role) && <DealAdminActions mode="deal" dealId={d.deal.id} loanStatus={d.deal.loanStatus} answers institution={d.deal.institution} />}
              {makes && d.deal.balance > 0 && <FullyPaid dealId={d.deal.id} balance={formatPeso(d.deal.balance)} methods={methods} today={manilaToday()} loan={waits} />}
              {makes && d.deal.balance > 0 && <Button variant="outline" nativeButton={false} render={<Link href={`/new?deal=${d.deal.id}`} />}>Add a payment</Button>}
              {opens && changesUnits(user.role) && d.deal.loanStatus !== "released" && <Button variant="outline" nativeButton={false} render={<Link href={`/new?change=${d.deal.id}`} />}><ArrowLeftRight /> Change unit</Button>}
              {opens && cancelsDeals(user.role) && <DealAdminActions mode="deal" dealId={d.deal.id} canCancel financed={d.deal.saleType === "financing"} tradeIn={[d.deal.tradeInInfo?.year, d.deal.tradeInInfo?.unit, d.deal.tradeInInfo?.plate].filter(Boolean).join(" ")} />}
            </div>
          </div>
        ); })}
        {ended.length > 0 && (
          <details className="rounded-xl ring-1 ring-foreground/10" open={!live.length}>
            <summary className="cursor-pointer px-3 py-2.5 font-medium">Void receipts <span className="font-normal text-muted-foreground">· {ended.length} {ended.length === 1 ? "deal" : "deals"} not continued</span></summary>
            <div className="space-y-4 px-3 pb-3">{ended.map((d) => (
              <div key={d.deal.id} className="space-y-2">
                <p><b>{d.deal.buyerName}</b> <span className="text-muted-foreground">· {d.deal.cancelReason}{d.deal.cancelledAt && ` · ${formatDate(d.deal.cancelledAt.slice(0, 10))}`}</span></p>
                {d.sheetProblem && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">The price list was not cleared. {d.sheetProblem}</p>}
                {receiptsOf(d)}
                {d.papers.length > 0 && <div className="flex flex-wrap items-center gap-3"><p className="min-w-0 flex-1">This buyer&apos;s OUT documents</p>
                  {d.papers.map((f) => <ProofPhoto key={f.id} id={f.id} name={f.name} canRemove={isAdmin(user.role)} />)}</div>}
                {d.deal.refund > 0 && d.receipts.length > 0 && <div className="flex flex-wrap items-center gap-3"><p className="min-w-0 flex-1">Given back to the buyer <b className="tabular-nums">{formatPeso(d.deal.refund)}</b></p>
                  {d.refund.map((f) => <ProofPhoto key={f.id} id={f.id} name="Proof of the refund" canRemove={isAdmin(user.role)} />)}
                  {adds && <AddProof plate={plate} receipt={d.receipts.at(-1)!.receipt.id} payment={null} kind="refund" more={d.refund.length > 0} label="the refund" />}</div>}
              </div>
            ))}</div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
