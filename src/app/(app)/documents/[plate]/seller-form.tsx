"use client";

import { useState } from "react";
import { Copy, FileDown, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WHO, WHO_KEYS, type AboutAnswers, type AboutKey, type Seller, type SellerKey, type WhoAnswers } from "@/lib/docs/seller";
import type { CarLines } from "@/lib/docs/seller-server";
import { sellerSheet, sellerSheetFileName } from "@/lib/deed/seller-sheet";
import { formatPlate } from "@/lib/cars/standards";
import { sellerSheetPdf } from "./seller-sheet-pdf";
import { saveSellerAction } from "../actions";
import { toast } from "sonner";
import { useStep } from "./use-step";

const BOXES: [SellerKey, string, string, React.InputHTMLAttributes<HTMLInputElement>][] = [
  ["address", "Owner's address", "as on the CR; the ID's when the CR has none", { maxLength: 300 }],
  ["idType", "Owner's ID", "e.g. DRIVER'S LICENSE", { maxLength: 60 }],
  ["idNo", "ID number", "", { maxLength: 60, className: "font-mono" }],
  ["idExpiry", "ID expires", "", { type: "date" }],
  ["contact", "Seller's contact", "the person you deal with", { inputMode: "tel", maxLength: 60, placeholder: "e.g. 0917 123 4567" }],
  ["email", "Seller's email", "", { type: "email", inputMode: "email", maxLength: 120, placeholder: "e.g. juan@gmail.com" }],
];

const ABOUT_LABEL: Record<AboutKey, string> = { casaMaintained: "Maintained at the casa", casaWhen: "Last casa maintenance", casaWhere: "Casa", boughtFrom: "Bought from", note: "Note" };
const aboutValue = (v: string | undefined) => ({ yes: "Yes", no: "No" } as Record<string, string>)[v ?? ""] ?? v ?? "";

/** The seller's details, as the papers give them, checked and saved by a person. */
/** `saved`: what is saved (the PDF prints it); `start`: what the boxes begin with (the ID's reading, unsaved, until the ID is saved once). */
export function SellerForm({ plate, saved, start: begin, car, readOnly, link, answers, answeredAt, who }: { plate: string; saved: Seller; start: Seller; car: CarLines; readOnly: boolean; link: { url: string | null; why: string | null } | null; answers: (Partial<Record<SellerKey, string>> & { about?: AboutAnswers }) | null; answeredAt: string | null; who: WhoAnswers }) {
  const { busy, start, done } = useStep();
  // what the seller sent fills the boxes by itself, unsaved: Buying checks it against the papers and saves
  const [d, setD] = useState<Seller>(answers ? { ...begin, ...Object.fromEntries(BOXES.filter(([k]) => answers[k]).map(([k]) => [k, answers[k]!])) } : begin);
  const [errors, setErrors] = useState<Partial<Record<SellerKey, string>>>({});
  const unsaved = BOXES.some(([k]) => d[k] !== saved[k]) || !!answers; // what the seller sent waits until Buying saves
  // the sheet shows what is saved, the same as the open deed: a change is saved first
  const download = async () => {
    try {
      const bytes = await sellerSheetPdf(sellerSheet(saved, car));
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = sellerSheetFileName(formatPlate(plate));
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { toast.error(`Could not make the file. ${e instanceof Error ? e.message : ""}`); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link!.url!); toast.success("Link copied. Send it to the seller: it works for 7 days."); }
    catch { toast.error("Could not copy. Hold the link to copy it: " + link!.url); }
  };
  const save = () => start(async () => {
    const r = await saveSellerAction(plate, Object.fromEntries(BOXES.map(([k]) => [k, d[k]])));
    setErrors(("errors" in r && r.errors) || {});
    done(r);
  });
  return (
    <fieldset disabled={readOnly || busy} className="m-0 min-w-0 space-y-4 border-0 p-0 text-sm">
      {answers && !readOnly && (
        <div className="space-y-2 rounded-lg bg-sky-50 p-3 text-sky-950 dark:bg-sky-500/10 dark:text-sky-100">
          <p className="font-medium">The seller sent{answeredAt ? ` (${new Date(answeredAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })})` : ""}:</p>
          <ul className="space-y-0.5">{BOXES.filter(([k]) => answers[k]).map(([k, label]) => <li key={k}>{label}: <b>{answers[k]}</b></li>)}</ul>
          {answers.about && Object.keys(answers.about).length > 0 && <>
            <p className="pt-1 font-medium">About the car:</p>
            <ul className="space-y-0.5">{(Object.keys(answers.about) as (keyof typeof ABOUT_LABEL)[]).map((k) => <li key={k}>{ABOUT_LABEL[k]}: <b>{aboutValue(answers.about![k])}</b></li>)}</ul>
          </>}
          <p className="text-xs">Their details are in the boxes below, not saved yet: check them against the CR and the ID, then save. Saving also puts what they said about the car into About the car (change it there if needed).</p>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">Registered owner <span className="text-muted-foreground">(from the checked CR)</span></p>
        <p className="font-medium">{d.name || <span className="text-muted-foreground">Not yet: check the CR first.</span>}</p>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        {WHO_KEYS.map((k) => <div key={k} className="space-y-1"><dt className="text-xs text-muted-foreground">{WHO[k].label} (from the seller&apos;s form)</dt><dd className="font-medium">{aboutValue(who[k]) || <span className="text-muted-foreground">Not answered yet</span>}</dd></div>)}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {BOXES.map(([k, label, hint, attrs]) => (
          <div key={k} className={`space-y-1.5 ${k === "address" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={`seller-${k}`}>{label}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
            <Input id={`seller-${k}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `seller-${k}-err` : undefined} {...attrs} />
            {errors[k] && <p id={`seller-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && <Button onClick={save} disabled={busy || !unsaved}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} Save the seller&apos;s details</Button>}
        <Button type="button" variant="outline" onClick={download} disabled={unsaved}><FileDown className="size-4" aria-hidden /> Download details for the seller</Button>
        {link && <Button type="button" variant="outline" onClick={copyLink} disabled={!link.url}><Copy className="size-4" aria-hidden /> Copy link for the seller</Button>}
      </div>
      {link && <p className="text-xs text-muted-foreground">{link.why ?? "Open it on your phone or tablet and hand it to the seller: a plain page (no company or app name) where they check and fill their details. What they send shows here for you to check and save."}</p>}
      <p className="text-xs text-muted-foreground">{unsaved ? "Not saved yet: check each box against the CR and the ID, then save. The seller's sheet and the open deed show only what is saved." : "A plain PDF with the seller's and the car's details only: no company name, no buyer, no price. Send it or show it to the seller to check."}</p>
    </fieldset>
  );
}
