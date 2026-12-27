"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AskDialog } from "@/components/shared/ask-dialog";
import { CameraCapture } from "@/components/shared/camera-capture";
import { ImageViewer } from "@/components/shared/image-viewer";
import { Button } from "@/components/ui/button";
import type { ProofKind } from "@/lib/deal/proofs";
import { markFullyPaid } from "../../new/actions";
import { deleteArchiveFileAction } from "../actions";
import { PAPER_ACCEPT, prepareImage } from "../upload-photos";

/** The price list is written just after the page answers: the page is read again a moment later, so its status shows. */
function useRefreshSoon() {
  const router = useRouter();
  return () => { router.refresh(); setTimeout(() => router.refresh(), 5000); };
}

/** One paper of a receipt: a photo taken now, or a file chosen. */
export function AddProof({ plate, receipt, payment, kind, more, label }: { plate: string; receipt: string; payment: string | null; kind: ProofKind; more: boolean; label: string }) {
  const router = useRouter();
  const choose = useRef<HTMLInputElement>(null), phone = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send(photo: File | undefined) {
    if (!photo) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.set("plate", plate); body.set("receipt", receipt); body.set("kind", kind); if (payment) body.set("payment", payment);
      body.set("file", await prepareImage(photo), photo.name);
      const res = await fetch("/api/docs/receipt-file", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "The upload failed. Try again.");
      toast.success("Saved in the car's folder."); router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "The upload failed. Try again."); }
    setBusy(false);
  }
  // a phone opens its own camera app; a computer's camera opens inside the page
  const take = () => { if (window.matchMedia("(pointer: coarse)").matches) phone.current?.click(); else setLive(true); };
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => { void send(e.target.files?.[0]); e.target.value = ""; };
  return (
    <div className="flex gap-1.5">
      <input ref={phone} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label={`Take a photo: ${label}`} onChange={picked} />
      <input ref={choose} type="file" accept={PAPER_ACCEPT} className="sr-only" tabIndex={-1} aria-label={`Choose a file: ${label}`} onChange={picked} />
      <Button type="button" size="sm" variant={more ? "ghost" : "default"} disabled={busy} onClick={take} aria-label={`Take a photo of ${label}`}>{busy ? <Loader2 className="animate-spin" /> : <Camera />} {busy ? "Saving…" : more ? "Add" : "Photo"}</Button>
      <Button type="button" size="sm" variant={more ? "ghost" : "outline"} disabled={busy} onClick={() => choose.current?.click()} aria-label={`Upload a file for ${label}`}><Upload />{!more && " File"}</Button>
      <CameraCapture open={live} onOpenChange={setLive} title={label} onPhoto={(f) => void send(f)} />
    </div>
  );
}

/** A photo already added: small, and big when tapped. An Admin can take out a wrong one. */
export function ProofPhoto({ id, name, canRemove }: { id: string; name: string; canRemove: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [removing, setRemoving] = useState(false);
  return (
    <span className="flex items-center">
      <button type="button" onClick={() => setOpen(true)} aria-label={`View: ${name}`} className="size-11 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private photo of the car's folder */}
        <img src={`/api/docs/file/${id}?size=thumb`} alt="" loading="lazy" className="size-11 object-cover" />
      </button>
      {canRemove && <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove: ${name}`} onClick={() => setRemoving(true)}><Trash2 /></Button>}
      <ImageViewer open={open} onOpenChange={setOpen} src={`/api/docs/file/${id}`} name={name} />
      <AskDialog open={removing} onOpenChange={setRemoving} title="Remove this photo?" description="It stays in the Drive trash for 30 days." fields={[]} confirm="Remove" danger
        onConfirm={async () => { const r = await deleteArchiveFileAction(id); if (!r.ok) return r.message; router.refresh(); }} />
    </span>
  );
}

/** The buyer paid all that was left: saved as a receipt of its own, and the price list says SOLD. */
export function FullyPaid({ dealId, balance, methods, today, loan }: { dealId: string; balance: string; methods: string[]; today: string; loan: boolean }) {
  const refresh = useRefreshSoon();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Check /> Fully paid</Button>
      <AskDialog open={open} onOpenChange={setOpen} title={`Received ${balance}?`} description={`This saves a receipt for it. ${loan ? "The car becomes SOLD once the financing is approved." : "The car becomes SOLD on the price list."} Paid in two ways? Use Add a payment.`}
        fields={[{ id: "how", label: "Paid by", type: "select", options: methods, value: methods[0] }, { id: "ref", label: "Reference or check number (if any)" }, { id: "on", label: "Date", type: "date", value: today, required: true }]} confirm="Fully paid"
        onConfirm={async (v) => {
          const r = await markFullyPaid(dealId, { how: v.how, ref: v.ref, on: v.on });
          if (!r.ok) return [r.error, ...(r.missing ?? [])].join(" ");
          toast.success(`Receipt ${r.receiptNo} saved. Add its proof and signed copy.`); refresh();
        }} />
    </>
  );
}
