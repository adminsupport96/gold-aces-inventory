"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FileDown, Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { checkCo, checkSeller, CO_KEYS, type CoAnswers, type CoKey, NAME, ownersOnCr, needsName, needsPayee, PAYEE, REP, WHO, WHO_KEYS, type AboutAnswers, type AboutKey, type Seller, type SellerKey, type WhoAnswers, withAnswers } from "@/lib/docs/seller";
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

// the co-owner's boxes: the same, in their name
const CO_BOXES: [CoKey, string, React.InputHTMLAttributes<HTMLInputElement>][] = [["name", "Co-owner's full name", { maxLength: NAME.max }], ...BOXES.map(([k, label, , attrs]) => [k, label.replace(/^(Owner|Seller)'s/, "Co-owner's"), attrs] as [CoKey, string, React.InputHTMLAttributes<HTMLInputElement>])];

const ABOUT_LABEL: Record<AboutKey, string> = { casaMaintained: "Maintained at the casa", casaWhen: "Last casa maintenance", casaWhere: "Casa", boughtFrom: "Bought from", note: "Note" };
const aboutValue = (v: string | undefined) => ({ yes: "Yes", no: "No" } as Record<string, string>)[v ?? ""] ?? v ?? "";

/** The seller's details, saved by themselves (22 Dec 2026): what the papers and the seller give when the card opens, and each box when it is left.
 *  `saved`: what is saved (the PDF prints it); `start`: what the boxes begin with (the ID's reading until the ID is saved once). */
export function SellerForm({ plate, saved, start: begin, car, readOnly, link, answers, answeredAt, who, co, rep }: { plate: string; saved: Seller; start: Seller; car: CarLines; readOnly: boolean; link: { url: string | null; why: string | null } | null; answers: (Partial<Record<SellerKey, string>> & { about?: AboutAnswers; co?: CoAnswers }) | null; answeredAt: string | null; who: WhoAnswers; co: Seller | null; /** who signs for the company; null: not a company's car */ rep: string | null }) {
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
  // who is selling: the seller's form answers it, and a person can fill or correct it here
  const [w, setW] = useState<WhoAnswers>(who), [whoBase, setWhoBase] = useState(who);
  if (JSON.stringify(who) !== JSON.stringify(whoBase)) { setWhoBase(who); setW(who); }
  const saveWho = (next: WhoAnswers) => {
    setW(next);
    start(async () => {
      const r = await saveSellerAction(plate, {}, next).catch(() => ({ ok: false as const, message: "Could not save. Check the connection, then try again." }));
      setFailed(r.ok ? null : r.message);
      if (r.ok) router.refresh();
    });
  };
  const whoBox = (k: "name" | "payee", label: string) => (
    <div className="space-y-1.5"><Label htmlFor={`seller-${k}`}>{label}</Label>
      <Input id={`seller-${k}`} value={w[k] ?? ""} maxLength={NAME.max} autoComplete="off" onChange={(e) => setW({ ...w, [k]: e.target.value })} onBlur={() => { if ((w[k] ?? "").trim() !== (who[k] ?? "")) saveWho(w); }} /></div>
  );
  // a company's car (28 Dec 2026): who signs for it
  const [r, setR] = useState(rep ?? ""), [repBase, setRepBase] = useState(rep);
  if (rep !== repBase) { setRepBase(rep); if (r === (repBase ?? "")) setR(rep ?? ""); }
  const saveRep = () => start(async () => {
    const done = await saveSellerAction(plate, {}, undefined, undefined, r).catch(() => ({ ok: false as const, message: "Could not save. Check the connection, then try again." }));
    setFailed(done.ok ? null : done.message);
    if (done.ok) router.refresh();
  });
  const repChanged = rep !== null && r.trim().toUpperCase() !== rep;
  const labelOf = (k: SellerKey, label: string) => (rep === null ? label : k === "address" ? "Company's address" : k === "idType" ? "Representative's ID" : label);
  // the co-owner (28 Dec 2026): null when the car has one owner; their other boxes open once the name is saved
  const [c, setC] = useState<CoAnswers | null>(co), [coBase, setCoBase] = useState(co);
  if (JSON.stringify(co) !== JSON.stringify(coBase)) { setCoBase(co); setC(co && Object.fromEntries(CO_KEYS.map((k) => [k, c && coBase && c[k] !== coBase[k] ? c[k] : co[k]]))); }
  const [coErrors, setCoErrors] = useState<Partial<Record<CoKey, string>>>({});
  const saveCo = (given: CoAnswers | null) => {
    if (given) {
      const checked = checkCo(given);
      setCoErrors((e) => ({ ...e, ...Object.fromEntries((Object.keys(given) as CoKey[]).map((k) => [k, checked.ok ? undefined : checked.errors[k]])) }));
      if (!checked.ok) return;
    } else setCoErrors({});
    start(async () => {
      const r = await saveSellerAction(plate, {}, undefined, given).catch(() => ({ ok: false as const, message: "Could not save. Check the connection, then try again." }));
      setFailed(r.ok ? null : r.message);
      if (r.ok) router.refresh();
    });
  };
  const changedCo = () => Object.fromEntries(CO_KEYS.filter((k) => c && (c[k] ?? "").trim() !== (co?.[k] ?? "")).map((k) => [k, c![k] ?? ""])) as CoAnswers;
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
      const bytes = await sellerSheetPdf(sellerSheet(saved, car, co, rep));
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = sellerSheetFileName(formatPlate(plate));
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { toast.error(`Could not make the file. ${e instanceof Error ? e.message : ""}`); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link!.url!); toast.success("Link copied. It works for 7 days."); }
    catch { toast.error("Could not copy. Hold the link to copy it: " + link!.url); }
  };
  return (
    <fieldset disabled={readOnly} className="m-0 min-w-0 space-y-4 border-0 p-0 text-sm">
      {answers && !readOnly && (
        <div className="space-y-2 rounded-lg bg-sky-50 p-3 text-sky-950 dark:bg-sky-500/10 dark:text-sky-100">
          <p className="font-medium">The seller sent{answeredAt ? ` (${new Date(answeredAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })})` : ""}:</p>
          <ul className="space-y-0.5">{BOXES.filter(([k]) => answers[k]).map(([k, label]) => <li key={k}>{label}: <b>{answers[k]}</b></li>)}{CO_BOXES.filter(([k]) => answers.co?.[k]).map(([k, label]) => <li key={`co-${k}`}>{label}: <b>{answers.co![k]}</b></li>)}</ul>
          {answers.about && Object.keys(answers.about).length > 0 && <>
            <p className="pt-1 font-medium">About the car:</p>
            <ul className="space-y-0.5">{(Object.keys(answers.about) as (keyof typeof ABOUT_LABEL)[]).map((k) => <li key={k}>{ABOUT_LABEL[k]}: <b>{aboutValue(answers.about![k])}</b></li>)}</ul>
          </>}
          <p className="text-xs">Being saved. Correct any box below if the papers say otherwise.</p>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">{rep === null ? "Registered owner" : "Company"} <span className="text-muted-foreground">(from the checked CR)</span></p>
        <p className="font-medium">{d.name || <span className="text-muted-foreground">Not yet: check the CR first.</span>}</p>
      </div>
      {rep !== null && <div className="space-y-1.5"><Label htmlFor="seller-rep">{REP.label}<span className="font-normal text-muted-foreground"> · who signs for the company</span></Label>
        <Input id="seller-rep" value={r} maxLength={REP.max} autoComplete="off" autoCapitalize="characters" onChange={(e) => setR(e.target.value)} onBlur={() => { if (!readOnly && repChanged) saveRep(); }} /></div>}
      <div className="grid gap-4 sm:grid-cols-2">
        {WHO_KEYS.map((k) => (
          <div key={k} className="space-y-1.5"><Label htmlFor={`seller-${k}`}>{WHO[k].label}</Label>
            <NativeSelect id={`seller-${k}`} value={w[k] ?? ""} onChange={(e) => saveWho({ ...w, [k]: (e.target.value || undefined) as "yes" | "no" | undefined })}><option value="">Not answered yet</option><option value="yes">Yes</option><option value="no">No</option></NativeSelect></div>
        ))}
        {needsName(w) && whoBox("name", NAME.label)}
        {needsPayee(w) && whoBox("payee", w.isOwner === "no" && w.getsPayment !== "no" ? `${NAME.label}, who is paid` : PAYEE.label)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {BOXES.map(([k, label, hint, attrs]) => (
          <div key={k} className={`space-y-1.5 ${k === "address" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={`seller-${k}`}>{labelOf(k, label)}{hint && <span className="font-normal text-muted-foreground"> · {rep !== null && k === "address" ? "as on the CR" : hint}</span>}</Label>
            <Input id={`seller-${k}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} onBlur={() => { if (!readOnly && d[k].trim() !== saved[k]) save({ [k]: d[k] }); }} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `seller-${k}-err` : undefined} {...attrs} />
            {errors[k] && <p id={`seller-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
      </div>
      {c ? (
        <fieldset className="space-y-4 border-t pt-4"><legend className="sr-only">Co-owner</legend>
          <div className="flex items-center justify-between gap-2"><p className="font-medium">Co-owner</p>
            {!readOnly && <Button type="button" variant="ghost" size="sm" disabled={busy} onMouseDown={(e) => e.preventDefault()} /* leaving the name box would save it first */ onClick={() => { if (!co) { setC(null); setCoErrors({}); } else if (window.confirm(`Remove ${co.name} as co-owner? Their details here are erased.`)) saveCo(null); }}>Remove</Button>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            {CO_BOXES.filter(([k]) => co || k === "name").map(([k, label, attrs]) => (
              <div key={k} className={`space-y-1.5 ${k === "address" || k === "name" ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={`co-${k}`}>{label}</Label>
                <Input id={`co-${k}`} autoComplete="off" value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} onBlur={() => { if (!readOnly && (c[k] ?? "").trim() !== (co?.[k] ?? "")) saveCo({ [k]: c[k] ?? "" }); }} aria-invalid={!!coErrors[k] || undefined} aria-describedby={coErrors[k] ? `co-${k}-err` : undefined} {...attrs} />
                {coErrors[k] && <p id={`co-${k}-err`} className="text-xs text-destructive">{coErrors[k]}</p>}
              </div>
            ))}
          </div>
        </fieldset>
      ) : !readOnly && <Button type="button" variant="outline" size="sm" onClick={() => { const second = ownersOnCr(d.name)[1]; setC({ name: second }); if (second) saveCo({ name: second }); }}><UserPlus className="size-4" aria-hidden /> Add a co-owner</Button>}
      {!readOnly && <p className="flex flex-wrap items-center gap-1.5 text-xs" role="status" aria-live="polite">{busy ? <><Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…</>
        : failed ? <span className="text-destructive">Not saved: {failed} <button type="button" className="underline underline-offset-2" onClick={() => { if (JSON.stringify(w) !== JSON.stringify(who)) saveWho(w); else if (repChanged) saveRep(); else if (Object.keys(changedCo()).length) saveCo(changedCo()); else save(toSave()); }}>Try again</button></span>
          : unsaved ? <span className="text-muted-foreground">Saved when you leave the box.</span> : <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"><Check className="size-3.5" aria-hidden /> Saved</span>}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={download} disabled={unsaved}><FileDown className="size-4" aria-hidden /> Download details for the seller</Button>
        {link && <Button type="button" variant="outline" onClick={copyLink} disabled={!link.url}><Copy className="size-4" aria-hidden /> Copy link for the seller</Button>}
      </div>
      {link && <p className="text-xs text-muted-foreground">{link.why ?? "Send the link, or open it and hand your phone to the seller. No company name is shown, and their answers are saved here."}</p>}
      <p className="text-xs text-muted-foreground">{"A PDF of the seller's and the car's details. It never names Gold Aces, the buyer or the price."}</p>
    </fieldset>
  );
}
