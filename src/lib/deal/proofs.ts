// What still has to be photographed for a saved receipt: the proof of each payment and the copy the buyer signed. Pure, so it is tested.

/** What a photo of a receipt is: the signed copy, a payment's proof, the proof of what we paid out or gave back. */
export const PROOF_KINDS = ["signed", "payment", "payout", "refund"] as const;
export type ProofKind = (typeof PROOF_KINDS)[number];
/** The tag of the OUT documents of a sale that did not continue: the database puts it when the deal is cancelled or the unit changed. */
export const CANCELLED_TAG = "Cancelled sale";
/** The tag it is kept under in the car's archive (a signed copy of a live receipt is an OUT document instead). */
export const PROOF_TAG = { signed: "Signed receipt", payment: "Proof of payment", payout: "Proof of payout", refund: "Proof of refund" } as const satisfies Record<ProofKind, string>;

export interface ProofFile { id: string; name: string; receiptId: string | null; paymentId: string | null; tag: string | null; signed: boolean }
export interface PaidRow { id: string; label: string; amount: number }
export interface ReceiptToProve { id: string; payout: number; payments: PaidRow[] }
export interface ProofSlot { kind: ProofKind; paymentId: string | null; label: string; amount: number; files: ProofFile[] }

/**
 * The slots of one receipt. `before`: the payments of the void receipts it took over (a changed unit); a payment without a photo of its own
 * shows the photo of the same kind of payment there, so nobody has to photograph the same money twice.
 */
export function slotsOf(r: ReceiptToProve, files: ProofFile[], before: PaidRow[] = []): ProofSlot[] {
  const mine = files.filter((f) => f.receiptId === r.id);
  const slots: ProofSlot[] = r.payments.map((p) => {
    const own = files.filter((f) => f.paymentId === p.id), same = new Set(before.filter((b) => b.label === p.label).map((b) => b.id));
    return { kind: "payment", paymentId: p.id, label: p.label, amount: p.amount, files: [...own, ...files.filter((f) => f.paymentId && same.has(f.paymentId))] };
  });
  if (r.payout > 0) slots.push({ kind: "payout", paymentId: null, label: "Paid out to the buyer", amount: r.payout, files: mine.filter((f) => f.tag === PROOF_TAG.payout) });
  slots.push({ kind: "signed", paymentId: null, label: "Receipt signed by the buyer", amount: 0, files: mine.filter((f) => f.signed || f.tag === PROOF_TAG.signed) });
  return slots;
}
