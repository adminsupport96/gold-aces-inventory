"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Printer } from "lucide-react";
import { AskDialog } from "@/components/shared/ask-dialog";
import { Button } from "@/components/ui/button";
import { cancelReasons, DECLINED } from "@/lib/deal/financing";
import { cancelDeal, setLoanStatus, voidReceipt } from "./actions";

type Dialog = null | { kind: "cancel" } | { kind: "void"; receiptId: string; receiptNo: string; amount: string } | { kind: "loan" };

/** The buttons on a deal: say if its financing was approved (the Sales Manager and the Admins), void a receipt (Admins), cancel the deal (Sales and the Admins). */
export function DealAdminActions({
  dealId, loanStatus, answers, institution, canCancel, declined, financed, mode, receiptId, receiptNo, amountText, tradeIn,
}: {
  dealId: string; mode: "deal" | "receipt"; loanStatus?: string; /** may say if the financing was approved */ answers?: boolean; institution?: string | null;
  canCancel?: boolean; /** the cancel button is the financing's No: "Declined" */ declined?: boolean; financed?: boolean;
  receiptId?: string; receiptNo?: string; amountText?: string; /** the car the buyer traded in, to give back on a cancel */ tradeIn?: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const done = () => router.refresh();

  if (mode === "receipt") {
    return (
      <>
        <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDialog({ kind: "void", receiptId: receiptId!, receiptNo: receiptNo!, amount: amountText! })}>Void</Button>
        <AskDialog open={dialog?.kind === "void"} onOpenChange={(o) => !o && setDialog(null)} title={`Void receipt ${receiptNo}?`} description={`${amountText} will stop counting toward this deal. This is logged.`}
          fields={[{ id: "reason", label: "Why is it being voided?", type: "textarea", required: true }]} confirm="Void receipt" danger
          onConfirm={async (v) => { const r = await voidReceipt(receiptId!, v.reason); if (r.ok) done(); else return r.error; }} />
      </>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {answers && (
        <>
          {loanStatus === "released" ? <Button variant="outline" onClick={() => setDialog({ kind: "loan" })}>Not approved after all</Button> : <Button onClick={() => setDialog({ kind: "loan" })}><Check /> Approved</Button>}
          <AskDialog open={dialog?.kind === "loan"} onOpenChange={(o) => !o && setDialog(null)} fields={[]}
            title={loanStatus === "released" ? "Take back the approval?" : `${institution || "Financing"} approved?`} description={loanStatus === "released" ? "The car goes back to Reserved." : "The car becomes SOLD on the price list."} confirm={loanStatus === "released" ? "Take it back" : "Approved"}
            onConfirm={async () => { const r = await setLoanStatus(dealId, loanStatus === "released" ? "waiting" : "released"); if (r.ok) done(); else return r.error; }} />
        </>
      )}
      {canCancel && (
        <>
          <Button variant="outline" className="text-destructive" onClick={() => setDialog({ kind: "cancel" })}>{declined ? "Declined" : "Cancel this deal"}</Button>
          <AskDialog open={dialog?.kind === "cancel"} onOpenChange={(o) => !o && setDialog(null)} title={declined ? "Financing declined?" : "Cancel this deal?"} description={`Its receipts become VOID and the car is free again on the price list.${tradeIn ? ` The buyer traded in ${tradeIn}: give it back, or buy it as a normal purchase.` : ""}`}
            fields={[{ id: "reason", label: "Reason", type: "choice", options: cancelReasons(!!financed), value: declined ? DECLINED : undefined, required: true }, { id: "refund", label: "Refunded to the buyer (0 if the payment is kept)", type: "money", value: "0" }]} confirm="Cancel the deal" danger
            onConfirm={async (v) => { const r = await cancelDeal(dealId, v.reason, v.refund); if (r.ok) done(); else return r.error; }} />
        </>
      )}
    </div>
  );
}

export function PrintReceiptButton({ receiptId }: { receiptId: string }) {
  return (
    <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/print/${receiptId}`} target="_blank" rel="noreferrer" />}><Printer /> Print</Button>
  );
}
