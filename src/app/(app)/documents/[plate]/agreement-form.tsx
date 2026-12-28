"use client";

import { typedNumber } from "@/lib/rules/commas";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { AGREEMENT_PAGE, AGREEMENT_PAPERS, agreementFileName, agreementLayout, balanceOf, type AgreementInput } from "@/lib/deed/agreement";
import type { Receivers } from "@/lib/deed/buying-forms";
import { downloadPaper, PaperPreview, usePaperWidth } from "./paper-print";

type TextKey = Exclude<keyof AgreementInput, "papers">;
const LABELS: Record<TextKey, string> = {
  seller_name: "Seller name", seller2_name: "Co-owner name", seller_rep: "Representative name", seller_status: "Seller is", seller_address: "Seller address", buyer_name: "Buyer name", buyer_status: "Buyer is", buyer_address: "Buyer address",
  reservation: "Reservation paid", price: "Agreed price", balance: "Balance", office: "Papers go to the office of",
  make_type: "Make / Type", motor_no: "Engine no.", serial_no: "Chassis no.", plate_no: "Plate number", date: "Date signed", place: "Place",
};
const LEGEND = "mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase";

/** The agreement when the car is only reserved with its seller: prefilled, checked by a person, printed whole on 8.5 x 13 bond. Nothing is saved. */
export function AgreementForm({ plate, initial, receivers }: { plate: string; initial: AgreementInput; receivers: Receivers }) {
  const [edits, setEdits] = useState<Partial<AgreementInput>>({}); // only what a person typed: the rest follows the car (its CR read, its price)
  const [picked, setPicked] = useState<"owner" | "other" | null>(null);
  const named = picked ?? (receivers.payee ? "other" : "owner"); // starts with who receives the money, from the seller's form
  const d = useMemo(() => {
    const who = named === "owner" ? { seller_name: receivers.first, seller2_name: receivers.second, seller_rep: receivers.rep ?? "", seller_address: receivers.address } : { seller_name: receivers.payee ?? "", seller2_name: "", seller_rep: "", seller_address: "" }; // the app has the owner's address only
    const x = { ...initial, ...who, ...edits };
    return { ...x, balance: edits.balance ?? balanceOf(x.price, x.reservation) };
  }, [initial, edits, named, receivers]);
  const width = usePaperWidth();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const L = useMemo(() => agreementLayout(d, width), [d, width]);
  const set = (k: keyof AgreementInput, v: string | string[]) => setEdits((e) => ({ ...e, [k]: v }));

  // the name and address of the one picked, over what was typed for the other
  const pick = (v: "owner" | "other") => { setPicked(v); setEdits((e) => { const rest = { ...e }; delete rest.seller_name; delete rest.seller2_name; delete rest.seller_rep; delete rest.seller_address; return rest; }); };

  async function download() {
    setStatus({ ok: true, text: "Preparing the file…" });
    try {
      await downloadPaper(AGREEMENT_PAGE, (w) => agreementLayout(d, w).ops, "Agreement", agreementFileName(plate, d.date || new Date().toISOString().slice(0, 10)));
      setStatus({ ok: true, text: "Saved. Print it on long bond (8.5 x 13) at Actual size / 100%." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
  }
  const box = (k: TextKey, hint?: string, type?: string) => (
    <div className="space-y-1">
      <Label htmlFor={`ag-${k}`}>{LABELS[k]}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
      <Input id={`ag-${k}`} type={type} value={d[k] ?? ""} aria-invalid={L.tooLong.includes(k) || undefined} onChange={(e) => set(k, k === "reservation" || k === "price" || k === "balance" ? typedNumber(e.target, { words: true }) : e.target.value)} />
      {L.tooLong.includes(k) && <p className="text-xs text-destructive">Too long for its blank: shorten it.</p>}
    </div>
  );
  const civil = (k: "seller_status" | "buyer_status") => (
    <div className="space-y-1"><Label htmlFor={`ag-${k}`}>{LABELS[k]}</Label>
      <NativeSelect id={`ag-${k}`} value={d[k]} onChange={(e) => set(k, e.target.value)}><option value="">single/married (cross out by hand)</option><option value="single">Single</option><option value="married">Married</option></NativeSelect></div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-5 text-sm">
        <fieldset className="space-y-3"><legend className={LEGEND}>The payment</legend>
          <div className="grid gap-3 sm:grid-cols-3">{box("reservation", "type it")}{box("price")}{box("balance", "worked out")}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className={LEGEND}>The seller</legend>
          <div className="space-y-1"><Label htmlFor="ag-named">Who receives the money</Label>
            <NativeSelect id="ag-named" value={named} onChange={(e) => pick(e.target.value as "owner" | "other")}><option value="owner">{receivers.two ? "Both owners" : "The owner"}{receivers.owner && `: ${receivers.owner}`}</option><option value="other">Someone else{receivers.payee && `: ${receivers.payee}`}</option></NativeSelect></div>
          <div className="grid gap-3 sm:grid-cols-2">{box("seller_name")}{civil("seller_status")}</div>{named === "owner" && receivers.rep !== null && box("seller_rep", "who signs for the company")}{named === "owner" && receivers.second && box("seller2_name")}{box("seller_address", named === "other" ? "type theirs, not the owner's" : undefined)}
        </fieldset>
        <fieldset className="space-y-3"><legend className={LEGEND}>The buyer</legend>
          <div className="grid gap-3 sm:grid-cols-2">{box("buyer_name", "blank to fill in by hand")}{civil("buyer_status")}</div>{box("buyer_address", "blank to fill in by hand")}
        </fieldset>
        <fieldset className="space-y-3"><legend className={LEGEND}>The car, from the CR</legend>
          {box("make_type")}<div className="grid gap-3 sm:grid-cols-3">{box("motor_no")}{box("serial_no")}{box("plate_no")}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className={LEGEND}>Papers the seller turns over</legend>
          <p className="text-muted-foreground">Ticked for you. Change them as agreed.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {AGREEMENT_PAPERS.map(([k, label]) => <label key={k} className="flex cursor-pointer items-start gap-2"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={d.papers.includes(k)} onChange={(e) => set("papers", e.target.checked ? [...d.papers, k] : d.papers.filter((x) => x !== k))} />{label}</label>)}
          </div>
          {box("office", "blank to fill in by hand")}
        </fieldset>
        <fieldset className="space-y-3"><legend className={LEGEND}>Signing</legend>
          <div className="grid gap-3 sm:grid-cols-2">{box("date", undefined, "date")}{box("place")}</div>
          <p className="text-muted-foreground">Witnesses and notary: filled in by hand.</p>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={L.tooLong.length > 0} onClick={download}>Download agreement (PDF)</Button>
          <Button type="button" variant="ghost" onClick={() => { setEdits({}); setPicked(null); setStatus(null); }}>Start again from the car</Button>
        </div>
        {status && <p className={status.ok ? "text-muted-foreground" : "text-destructive"} role="status">{status.text}</p>}
      </div>
      <PaperPreview page={AGREEMENT_PAGE} ops={L.ops} label="Live preview of the agreement" />
    </div>
  );
}
