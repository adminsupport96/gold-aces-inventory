import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PROOF_KINDS, PROOF_TAG, type ProofKind } from "@/lib/deal/proofs";
import { unitForFolder } from "@/lib/docsbible/unit-lookup";
import { uploadArchive } from "@/lib/docs/archive";
import { defaultDocsDeps, docsErrorText, ensureCarFolder, uploadPhoto } from "@/lib/docs/service";
import { afterReading } from "@/lib/docs/workflow";
import { driveProblem } from "@/lib/notify/events";
import { seesSales } from "@/lib/roles";
import { normalizePlate } from "@/lib/rules/plate";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_BYTES = 4 * 1024 * 1024; // the browser keeps files under this (src/app/(app)/documents/upload-photos.ts)
const ALLOWED = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
const UUID = /^[0-9a-f-]{36}$/i;
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** One photo of a saved receipt, added on the car after the receipt was printed: the proof of a payment, or the copy the buyer signed (which is also the car's OUT document). Filed in the car's Drive folder. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Not logged in", 401);
  if (!seesSales(user.role) || !user.modules.includes("upload")) return fail("You cannot add papers here.", 403);
  const form = await request.formData().catch(() => null);
  const key = normalizePlate(String(form?.get("plate") ?? "").slice(0, 20)), receiptId = String(form?.get("receipt") ?? ""), paymentId = String(form?.get("payment") ?? "") || null, kind = form?.get("kind") as ProofKind, file = form?.get("file");
  if (!key || !UUID.test(receiptId) || !PROOF_KINDS.includes(kind) || (kind === "payment") !== !!paymentId || (paymentId && !UUID.test(paymentId)) || !(file instanceof File) || !file.size) return fail("Choose a photo.", 400);
  if (!ALLOWED.test(file.type)) return fail("Send a photo (JPEG, PNG, WebP) or a PDF.", 415);
  if (file.size > MAX_BYTES) return fail("That file is too large (4 MB at most).", 413);

  // the receipt must be of a deal of this very car, and the payment of that receipt
  const db = createAdminClient();
  const { data: r } = await db.from("receipts").select("id, deal_id, receipt_date, status, payout, deals!inner(status, refund_amount)").eq("id", receiptId).maybeSingle();
  const [{ data: unit }, { data: payment }] = await Promise.all([
    r ? db.from("deal_units").select("deal_id").eq("deal_id", r.deal_id).eq("plate_no", key).maybeSingle() : { data: null },
    paymentId ? db.from("receipt_payments").select("amount").eq("id", paymentId).eq("receipt_id", receiptId).maybeSingle() : { data: null },
  ]);
  if (!r || !unit || (paymentId && !payment)) return fail("That receipt is not of this car.", 404);
  const deal = r.deals as unknown as { status: string; refund_amount: number | null };
  if (kind === "refund" ? deal.status !== "cancelled" : r.status !== "approved") return fail(kind === "refund" ? "That deal is not cancelled." : "That receipt is void.", 409);

  const amount = kind === "payment" ? payment!.amount : kind === "payout" ? r.payout : kind === "refund" ? deal.refund_amount : null;
  try {
    await ensureCarFolder(key, defaultDocsDeps(), unitForFolder); // the first photo of a car makes its folder
    const photo = { plate: key, actor: user.id, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type, receiptId };
    if (kind === "signed") {
      await uploadPhoto({ ...photo, area: "out", type: "acknowledgement_receipt" });
      after(() => afterReading(key).catch(() => undefined)); // the sold papers may be complete now
    } else await uploadArchive({ ...photo, name: file.name, tag: PROOF_TAG[kind], amount, on: kind === "refund" ? null : r.receipt_date, paymentId });
    return Response.json({ ok: true });
  } catch (err) {
    const text = docsErrorText(err);
    after(() => driveProblem(text));
    return fail(text, 422);
  }
}
