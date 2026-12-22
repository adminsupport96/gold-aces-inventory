"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkSeller, needsPayee, PAYEE, WHO, WHO_KEYS, type AboutAnswers, type AboutKey, type Seller, type SellerKey, type WhoAnswers, withAnswers } from "@/lib/docs/seller";
import type { CarLines } from "@/lib/docs/seller-server";
import { sellerSheet, sellerSheetFileName } from "@/lib/deed/seller-sheet";
import { formatPlate } from "@/lib/cars/standards";
import { sellerSheetPdf } from "./seller-sheet-pdf";
import { saveSellerAction } from "../actions";
import { toast } from "sonner";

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

/** The seller's details, saved by themselves (22 Dec 2026): what the papers and the seller give when the card opens, and each box when it is left.
 *  `saved`: what is saved (the PDF prints it); `start`: what the boxes begin with (the ID's reading until the ID is saved once). */
export function SellerForm({ plate, saved, start: begin, car, readOnly, link, answers, answeredAt, who }: { plate: string; saved: Seller; start: Seller; car: CarLines; readOnly: boolean; link: { url: string | null; why: string | null } | null; answers: (Partial<Record<SellerKey, string>> & { about?: AboutAnswers }) | null; answeredAt: string | null; who: WhoAnswers }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const incoming = withAnswers(begin, answers);
  const [d, setD] = useState<Seller>(incoming);
  const [base, setBase] = useState<Seller>(incoming);
  // the page's newer values come in, except in a box being changed
  if (JSON.stringify(incoming) !== JSON.stringify(base)) {
    setBase(incoming);
    setD(Object.fromEntries((Object.keys(incoming) as (keyof Seller)[]).map((k) => [k, k === "name" || d[k] === base[k] ? incoming[k] : d[k]])) as unknown as Seller);
  }
  const [errors, setErrors] = useState<Partial<Record<SellerKey, string>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const unsaved = BOXES.some(([k]) => d[k] !== saved[k]) || !!answers;
  const save = (values: Partial<Record<SellerKey, string>>) => {
    const keys = Object.keys(values) as SellerKey[];
    // each box on its own: a wrong one never keeps the others from being saved
    const wrong: Partial<Record<SellerKey, string>> = {}, kept: Partial<Record<SellerKey, string>> = {};
    for (const k of keys) { const c = checkSeller({ [k]: values[k] }); if (c.ok) kept[k] = c.value[k] ?? ""; else wrong[k] = c.errors[k]; }
    setErrors((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, wrong[k]])) }));
    if (keys.length && !Object.keys(kept).length) return;
    setD((now) => ({ ...now, ...Object.fromEntries(keys.filter((k) => kept[k] !== undefined && now[k] === values[k]).map((k) => [k, kept[k]])) })); // as it is kept: capitals, one space
    start(async () => {
      const r = await saveSellerAction(plate, kept).catch(() => ({ ok: false as const, message: "Could not save. Check the connection, then try again." }));
      setFailed(r.ok ? null : r.message);
      if ("errors" in r && r.errors) setErrors((e) => ({ ...e, ...r.errors }));
      if (r.ok) router.refresh();
    });
  };
  const toSave = () => Object.fromEntries(BOXES.filter(([k]) => d[k] !== saved[k]).map(([k]) => [k, d[k]])) as Partial<Record<SellerKey, string>>;
  // what the papers or the seller gave and is not on the car record yet: saved once when the card opens
  const opened = useRef(false);
  useEffect(() => { if (opened.current || readOnly) return; opened.current = true; if (unsaved) setTimeout(() => save(toSave())); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the sheet shows what is saved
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
  return (
    <fieldset disabled={readOnly} className="m-0 min-w-0 space-y-4 border-0 p-0 text-sm">
      {answers && !readOnly && (
        <div className="space-y-2 rounded-lg bg-sky-50 p-3 text-sky-950 dark:bg-sky-500/10 dark:text-sky-100">
          <p className="font-medium">The seller sent{answeredAt ? ` (${new Date(answeredAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })})` : ""}:</p>
          <ul className="space-y-0.5">{BOXES.filter(([k]) => answers[k]).map(([k, label]) => <li key={k}>{label}: <b>{answers[k]}</b></li>)}</ul>
          {answers.about && Object.keys(answers.about).length > 0 && <>
            <p className="pt-1 font-medium">About the car:</p>
            <ul className="space-y-0.5">{(Object.keys(answers.about) as (keyof typeof ABOUT_LABEL)[]).map((k) => <li key={k}>{ABOUT_LABEL[k]}: <b>{aboutValue(answers.about![k])}</b></li>)}</ul>
          </>}
          <p className="text-xs">Being saved: correct any box below if the papers say otherwise. What they said about the car goes into About the car.</p>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">Registered owner <span className="text-muted-foreground">(from the checked CR)</span></p>
        <p className="font-medium">{d.name || <span className="text-muted-foreground">Not yet: check the CR first.</span>}</p>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        {WHO_KEYS.map((k) => <div key={k} className="space-y-1"><dt className="text-xs text-muted-foreground">{WHO[k].label} (from the seller&apos;s form)</dt><dd className="font-medium">{aboutValue(who[k]) || <span className="text-muted-foreground">Not answered yet</span>}</dd></div>)}
        {needsPayee(who) && <div className="space-y-1"><dt className="text-xs text-muted-foreground">{PAYEE.label} (from the seller&apos;s form)</dt><dd className="font-medium break-words">{who.payee || <span className="text-muted-foreground">Not answered yet</span>}</dd></div>}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {BOXES.map(([k, label, hint, attrs]) => (
          <div key={k} className={`space-y-1.5 ${k === "address" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={`seller-${k}`}>{label}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
            <Input id={`seller-${k}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} onBlur={() => { if (!readOnly && d[k].trim() !== saved[k]) save({ [k]: d[k] }); }} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `seller-${k}-err` : undefined} {...attrs} />
            {errors[k] && <p id={`seller-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
      </div>
      {!readOnly && <p className="flex flex-wrap items-center gap-1.5 text-xs" role="status" aria-live="polite">{busy ? <><Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…</>
        : failed ? <span className="text-destructive">Not saved: {failed} <button type="button" className="underline underline-offset-2" onClick={() => save(toSave())}>Try again</button></span>
          : unsaved ? <span className="text-muted-foreground">Saved when you leave the box.</span> : <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"><Check className="size-3.5" aria-hidden /> Saved</span>}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={download} disabled={unsaved}><FileDown className="size-4" aria-hidden /> Download details for the seller</Button>
        {link && <Button type="button" variant="outline" onClick={copyLink} disabled={!link.url}><Copy className="size-4" aria-hidden /> Copy link for the seller</Button>}
      </div>
      {link && <p className="text-xs text-muted-foreground">{link.why ?? "Open it on your phone or tablet and hand it to the seller: a plain page (no company or app name) where they check and fill their details. What they send is saved here by itself, and you can correct it."}</p>}
      <p className="text-xs text-muted-foreground">{"A plain PDF with the seller's and the car's details only: no company name, no buyer, no price. Send it or show it to the seller to check."}</p>
    </fieldset>
  );
}
