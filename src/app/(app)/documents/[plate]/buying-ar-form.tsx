"use client";

import { typedNumber } from "@/lib/rules/commas";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { amountLine, AR_PAGE, arFileName, arLayout, type ArInput } from "@/lib/deed/buying-ar";
import type { Receivers } from "@/lib/deed/buying-forms";
import { downloadPaper, PaperPreview, usePaperWidth } from "./paper-print";

const LABELS: Record<keyof ArInput, string> = {
  received_by: "Name on the receipt", amount: "Amount received", method: "Paid in", from: "Payment from", paying_for: "Paying for",
  make_type: "Make / Type", motor_no: "Motor No.", serial_no: "Serial No.", color: "Color", plate_no: "Plate No.",
  date: "Date received", place: "Place", breakdown: "Breakdown (one line each)", total: "Total",
};
/** The acknowledgment receipt the seller signs when Gold Aces pays for the car: prefilled, checked by a person, printed whole on short bond. Nothing is saved. */
export function BuyingArForm({ plate, initial, receivers }: { plate: string; initial: ArInput; receivers: Receivers }) {
  const [edits, setEdits] = useState<Partial<ArInput>>({}); // only what a person typed: the rest follows the car (its CR read, its price)
  const [picked, setPicked] = useState<"owner" | "other" | null>(null);
  const named = picked ?? (receivers.payee ? "other" : "owner"); // starts with who receives the money, from the seller's form
  const d = useMemo(() => ({ ...initial, received_by: named === "owner" ? receivers.owner : receivers.payee ?? "", ...edits }), [initial, edits, named, receivers]);
  const width = usePaperWidth();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const two = named === "owner" && receivers.two;
  const L = useMemo(() => arLayout(d, width, two), [d, width, two]);
  const set = (k: keyof ArInput, v: string) => setEdits((e) => ({ ...e, [k]: v }));

  // the name of the one picked, over what was typed for the other
  const pick = (v: "owner" | "other") => { setPicked(v); setEdits((e) => { const rest = { ...e }; delete rest.received_by; return rest; }); };

  async function download() {
    setStatus({ ok: true, text: "Preparing the file…" });
    try {
      await downloadPaper(AR_PAGE, (w) => arLayout(d, w, two).ops, "Acknowledgment Receipt", arFileName(plate, d.date || new Date().toISOString().slice(0, 10)));
      setStatus({ ok: true, text: "Saved. Print it on short bond (Letter) at Actual size / 100%." });
    } catch (e) { setStatus({ ok: false, text: `Could not make the file. ${e instanceof Error ? e.message : ""}` }); }
  }

  const box = (k: keyof ArInput, hint?: string, extra?: { mono?: boolean; type?: string; placeholder?: string }) => (
    <div className="space-y-1">
      <Label htmlFor={`ar-${k}`}>{LABELS[k]}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
      <Input id={`ar-${k}`} type={extra?.type} value={d[k]} placeholder={extra?.placeholder} onChange={(e) => set(k, k === "amount" || k === "total" ? typedNumber(e.target, { words: true }) : e.target.value)} className={extra?.mono ? "font-mono" : undefined} />
    </div>
  );
  const words = amountLine(d.amount, d.method);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-5 text-sm">
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">The payment</legend>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1">
            <Label htmlFor="ar-named">Who receives the money</Label>
            <NativeSelect id="ar-named" value={named} onChange={(e) => pick(e.target.value as "owner" | "other")}><option value="owner">{receivers.two ? "Both owners" : "The owner"}{receivers.owner && `: ${receivers.owner}`}</option><option value="other">Someone else{receivers.payee && `: ${receivers.payee}`}</option></NativeSelect>
          </div>{box("received_by")}</div>
          <div className="grid gap-3 sm:grid-cols-2">{box("amount", "pesos")}<div className="space-y-1">
            <Label htmlFor="ar-method">{LABELS.method}</Label>
            <NativeSelect id="ar-method" value={d.method} onChange={(e) => set("method", e.target.value)}>{["Cash", "Cheque"].map((m) => <option key={m}>{m}</option>)}</NativeSelect>
          </div></div>
          <p className="text-muted-foreground">{words ? <>Prints as <b className="text-foreground">{words}</b></> : "Enter the amount to see it in words."}</p>
          {box("from", undefined, { placeholder: "Type a name, or leave blank" })}{box("paying_for", "e.g. full payment, partial payment & SOA payment")}
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">The car, from the CR</legend>
          {box("make_type")}
          <div className="grid gap-3 sm:grid-cols-2">{box("motor_no", undefined, { mono: true })}{box("serial_no", "chassis no.", { mono: true })}{box("color")}{box("plate_no", undefined, { mono: true })}</div>
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Received</legend>
          <div className="grid gap-3 sm:grid-cols-2">{box("date", undefined, { type: "date" })}{box("place")}</div>
          <div className="space-y-1">
            <Label htmlFor="ar-breakdown">{LABELS.breakdown}</Label>
            <textarea id="ar-breakdown" rows={5} value={d.breakdown} onChange={(e) => set("breakdown", e.target.value)} placeholder={"Agreed price 700,000.00\nSOA payment 449,952.00\nRemaining balance 60,000.00"}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            {L.dropped > 0 && <p className="text-xs text-destructive">{L.dropped} line{L.dropped > 1 ? "s do" : " does"} not fit in the box and will not print.</p>}
          </div>
          {box("total", "blank to fill in by hand")}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>Download AR (PDF)</Button>
          <Button variant="ghost" onClick={() => { setEdits({}); setPicked(null); setStatus(null); }}>Start again from the car</Button>
        </div>
        {status && <p className={status.ok ? "text-muted-foreground" : "text-destructive"} role="status">{status.text}</p>}
      </div>
      <PaperPreview page={AR_PAGE} ops={L.ops} label="Live preview of the acknowledgment receipt" />
    </div>
  );
}
