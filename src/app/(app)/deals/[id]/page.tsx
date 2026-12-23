import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, CarFront, FolderLock, Landmark, Plus, ReceiptText, Upload, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { LedgerView } from "@/components/deal/ledger-view";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DealStatusBadge, Pill, ReceiptStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/auth";
import { cancelsDeals, changesUnits, isAdmin as isAdminRole, isSuper, seesSales } from "@/lib/roles";
import { isFree, type SheetStatus } from "@/lib/pricelist/sheet-rows";
import { sheetStatuses } from "@/lib/pricelist/status";
import { AddEarlierReceipt, EditDeal, EditReceipt } from "./edit-transaction";
import { changesOfDeal, getDeal, receiptsOfDeal } from "@/lib/data";
import { formatDate, manilaToday } from "@/lib/dates";
import { buildLedger, totals } from "@/lib/deal/math";
import { dealStatusKey, relativeDay } from "@/lib/deal/status";
import { KIND_LABELS } from "@/lib/deal/types";
import { formatPeso } from "@/lib/rules/money";
import { CardIcon } from "../../documents/[plate]/card-icon";
import { DealAdminActions, PrintReceiptButton } from "./deal-actions";
import { FileArButton } from "./file-ar-button";
import { DeleteDeal } from "./delete-deal";
import { salesOfDeal } from "@/lib/transfers/server";
import { STAGE_LABEL, type TransferStage } from "@/lib/transfers/model";

export default function DealPage({ params }: PageProps<"/deals/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={params} /></Suspense>;
}

function Kv({ rows }: { rows: [string, React.ReactNode][] }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>;
}

async function Content({ params }: { params: PageProps<"/deals/[id]">["params"] }) {
  const user = await requireModule("deals");
  const { id } = await params;
  // the deal, its receipts and its sale records are asked together (each needs only the id)
  const [deal, receipts, sales, change, sheet] = await Promise.all([getDeal(id), receiptsOfDeal(id), seesSales(user.role) ? salesOfDeal(id) : Promise.resolve([]), changesOfDeal(id), sheetStatuses().catch(() => null)]);
  if (!deal) notFound();
  const today = manilaToday();
  const status = dealStatusKey({ status: deal.status, balance: deal.balance, due_date: deal.dueDate, sale_type: deal.saleType, loan_status: deal.loanStatus }, today);
  const t = totals({ price: deal.price, sale: deal.saleType, dp: deal.downPayment, fee: deal.fee, tradeIn: deal.tradeIn, earlier: deal.openingPaid + deal.approvedPaid, today: 0, payout: deal.approvedPayout, lieu: deal.lieu, monthly: deal.monthly, years: deal.years });
  const tradeText = [[deal.tradeInInfo?.year, deal.tradeInInfo?.unit].filter(Boolean).join(" "), deal.tradeInInfo?.plate].filter(Boolean).join(" · ");
  const ledger = buildLedger(t, { units: deal.units.length, institution: deal.institution ?? "", tradeInText: tradeText, payRows: [], lieuUntilText: deal.lieuUntil ? formatDate(deal.lieuUntil) : "" });
  const pct = t.due > 0 ? Math.max(0, Math.min(100, Math.round(((deal.openingPaid + deal.approvedPaid) / t.due) * 100))) : 100;
  const isAdmin = isAdminRole(user.role);
  const superAdmin = isSuper(user.role);
  // the car as the price list sheet has it now; without the sheet, what this deal makes of it
  const onSheet = (s: SheetStatus | undefined): [string, "zinc" | "amber" | "emerald"] => !s ? ["Not on PRICELIST", "zinc"] : !s.listed ? ["On the sold units sheet", "zinc"] : isFree(s) ? [s.state === "Onhand" ? "Available" : s.state, "emerald"] : [s.remarks, s.state === "Sold" ? "zinc" : "amber"];
  const invStatus = deal.status === "cancelled" ? "Available" : status === "settled" ? "Sold" : "Reserved";

  return (
    <div className="space-y-6">
      <PageHeader
        title={<>{deal.buyerName} <span className="font-normal text-muted-foreground">· {deal.unitName}</span></>}
        description={`Deal ${deal.dealNo} · ${deal.plates} · opened ${formatDate(deal.createdAt.slice(0, 10))} by ${deal.createdByName}`}
        actions={<>
          <Button variant="outline" nativeButton={false} render={<Link href="/deals" />}>All deals</Button>
          {deal.status === "open" && deal.balance > 0 && <Button nativeButton={false} render={<Link href={`/new?deal=${deal.id}`} />}><Plus /> Add a payment</Button>}
        </>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-blue-600"><Wallet /></CardIcon><span className="flex-1">Where the money stands</span><DealStatusBadge status={status} /></CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
              <LedgerView ledger={ledger} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-orange-600"><ReceiptText /></CardIcon><span className="flex-1">Receipts on this deal</span><span className="text-sm font-normal text-muted-foreground">{receipts.length}</span></CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg ring-1 ring-foreground/10">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase"><tr><th className="px-3 py-2">No.</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Paid through</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" /></tr></thead>
                  <tbody>
                    {receipts.map((r) => (
                      <tr key={r.id} className="border-t align-top">
                        <td className="px-3 py-2.5"><b className="font-mono">{r.receiptNo}</b><p className="text-xs text-muted-foreground">{KIND_LABELS[r.kind]}</p></td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(r.date)}<p className="text-xs text-muted-foreground">by {r.submittedByName}</p></td>
                        <td className="px-3 py-2.5">{r.payments.map((p) => <p key={p.id}>{p.label} {formatPeso(p.amount)}</p>)}{r.payout > 0 && <p>Paid out {formatPeso(r.payout)}</p>}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatPeso(r.amount)}</td>
                        <td className="px-3 py-2.5"><ReceiptStatusBadge status={r.status} />{r.snapshot?.changeFrom && <p className="text-xs text-muted-foreground">Change unit request</p>}{r.status === "rejected" && <p className="text-xs text-muted-foreground">{r.rejectReason}</p>}{r.status === "void" && <p className="text-xs text-muted-foreground">{r.voidReason}</p>}{r.status === "approved" && r.reviewedByName && <p className="text-xs text-muted-foreground">by {r.reviewedByName}</p>}</td>
                        <td className="px-3 py-2.5"><div className="flex justify-end gap-1.5"><PrintReceiptButton receiptId={r.id} />
                          {superAdmin && r.status !== "void" && deal.status !== "cancelled" && <EditReceipt receipt={{ id: r.id, no: r.receiptNo, date: r.date, kind: r.kind, remarks: r.remarks ?? (r.snapshot?.hasRem ? r.snapshot.remarks : "") ?? "", payments: r.payments.map((p) => ({ id: p.id, label: p.label, amount: p.amount })) }} />}
                          {isAdmin && r.status === "approved" && <DealAdminActions mode="receipt" dealId={deal.id} today={today} loanStatus={deal.loanStatus} institution="" loanAmount="" canCancel={false} receiptId={r.id} receiptNo={r.receiptNo} amountText={formatPeso(r.amount)} />}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {seesSales(user.role) && user.modules.includes("register") && deal.units[0] && <Button variant="outline" className="mt-3" nativeButton={false} render={<Link href={`/documents/${deal.units[0].plate_no}?tab=sale`} />}><Upload /> Proofs and signed copies</Button>}
              {(user.modules.includes("documents") || user.modules.includes("new")) && receipts.some((r) => r.status === "approved") && <FileArButton dealId={deal.id} />}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card size="sm">
            <CardHeader><CardTitle className="flex items-center justify-between">Status <DealStatusBadge status={status} /></CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Kv rows={[
                ["Balance", deal.status === "cancelled" ? "—" : formatPeso(Math.max(0, deal.balance))],
                ["Due", deal.balance > 0 && deal.status !== "cancelled" ? (deal.dueDate ? `${formatDate(deal.dueDate)} (${relativeDay(deal.dueDate, today)})` : (deal.dueText ?? "No date")) : "—"],
                ["Sale", deal.saleType === "financing" ? "Financing" : "Cash"], ["Salesperson", deal.createdByName],
              ]} />
              {sales.length > 0 && <p className="text-sm text-muted-foreground">Transfer: {sales.map((x, n) => <span key={x.plate}>{n > 0 && ", "}<Link href={`/documents/${x.plate}#transfer`} className="underline underline-offset-2">{x.plate}: {STAGE_LABEL[x.stage as TransferStage] ?? x.stage}</Link></span>)}</p>}
              {change.from && <p className="text-sm text-muted-foreground">Change unit from <Link href={`/deals/${change.from.id}`} className="underline underline-offset-2">deal {change.from.dealNo}</Link>.</p>}
              {deal.status === "cancelled" && change.to && <p className="text-sm text-muted-foreground">{deal.cancelReason}: <Link href={`/deals/${change.to.id}`} className="underline underline-offset-2">deal {change.to.dealNo}</Link>. The payments moved there.</p>}
              {deal.status === "cancelled" && !change.to && <p className="text-sm text-muted-foreground">Cancelled {deal.cancelledAt ? formatDate(deal.cancelledAt.slice(0, 10)) : ""}: {deal.cancelReason} Refunded {formatPeso(deal.refund)}.</p>}
            </CardContent>
          </Card>

          {deal.saleType === "financing" && (
            <Card size="sm">
              <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-teal-600"><Landmark /></CardIcon>The lender · {deal.institution}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Kv rows={[["Loan", formatPeso(deal.loan)], ["Processing fee", formatPeso(deal.fee)], ["Loan status", deal.loanStatus === "released" ? <Pill key="l" tone="emerald">Released {deal.loanReleasedOn ? formatDate(deal.loanReleasedOn) : ""}</Pill> : <Pill key="l" tone="teal">Waiting{deal.loanSince ? ` since ${formatDate(deal.loanSince)}` : ""}</Pill>]]} />
                <p className="text-xs text-muted-foreground">The buyer owes the fee to the lender, not us. The lender pays us the loan, so it is not in the buyer&apos;s balance.</p>
                {isAdmin && deal.status === "open" ? <DealAdminActions mode="deal" dealId={deal.id} today={today} loanStatus={deal.loanStatus} institution={deal.institution ?? ""} loanAmount={formatPeso(deal.loan)} canCancel={false} carFreed={deal.balance <= 0} /> : deal.status === "open" && <p className="text-xs text-muted-foreground">Only the Admin can mark the loan as released.</p>}
              </CardContent>
            </Card>
          )}

          <Card size="sm">
            <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-indigo-600"><CarFront /></CardIcon>In Car Inventory</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {deal.units.map((u) => { const [text, tone] = sheet ? onSheet(sheet.get(u.plate_no)) : [invStatus, invStatus === "Sold" ? "zinc" : invStatus === "Reserved" ? "amber" : "emerald"] as const; return <div key={u.plate_no} className="flex items-center justify-between gap-3 text-sm"><span><b className="font-medium">{u.make_type}</b><br /><span className="font-mono text-xs text-muted-foreground">{u.plate}</span></span><Pill tone={tone}>{text}</Pill></div>; })}
              <p className="text-xs text-muted-foreground">Sold only when the buyer&apos;s part is paid{deal.saleType === "financing" ? " and the loan is released" : ""}. Reserved until then.{sheet ? " This is what the sheet says now." : " Cancelling frees the car."}</p>
            </CardContent>
          </Card>

          {deal.lieu > 0 && (
            <Card size="sm"><CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-violet-600"><FolderLock /></CardIcon>Documents held</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">We hold the buyer&apos;s documents. {formatPeso(deal.lieu)} is still owed and is paid on or before {deal.lieuUntil ? `${formatDate(deal.lieuUntil)} (${relativeDay(deal.lieuUntil, today)})` : "the date given"}, once the documents are transferred to the buyer.</CardContent></Card>
          )}

          {deal.status === "open" && (changesUnits(user.role) || cancelsDeals(user.role)) && <div className="flex flex-wrap gap-2">
            {changesUnits(user.role) && deal.loanStatus !== "released" && <Button variant="outline" nativeButton={false} render={<Link href={`/new?change=${deal.id}`} />}><ArrowLeftRight /> Change unit</Button>}
            {cancelsDeals(user.role) && <DealAdminActions mode="deal" dealId={deal.id} today={today} loanStatus="none" institution="" loanAmount="" canCancel tradeIn={tradeText} />}
          </div>}
          {superAdmin && deal.status !== "cancelled" && <div className="flex flex-wrap gap-2"><EditDeal deal={{ id: deal.id, dealNo: deal.dealNo, buyer: deal.buyerName, address: deal.buyerAddress ?? "", contact: deal.buyerContact ?? "", price: deal.price, sale: deal.saleType, institution: deal.institution ?? "", dp: deal.downPayment, fee: deal.fee, years: deal.years ? String(deal.years) : "", tradeIn: deal.tradeIn, tradeInUnit: deal.tradeInInfo?.unit ?? "", lieu: deal.lieu, lieuUntil: deal.lieuUntil ?? "", earlier: deal.openingPaid, due: deal.dueDate ?? "", dueText: deal.dueText ?? "", units: deal.units.map((u) => ({ make: u.make_type, plate: u.plate, color: u.color ?? "" })) }} /><AddEarlierReceipt dealId={deal.id} earlier={deal.openingPaid} /></div>}
          {isAdmin && <DeleteDeal dealId={deal.id} dealNo={deal.dealNo} receipts={receipts.length} />}
        </div>
      </div>
    </div>
  );
}
