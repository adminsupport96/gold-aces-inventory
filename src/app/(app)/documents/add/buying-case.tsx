"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { acceptsCopyOrcr, DOC_LABELS, NEEDED_WHEN_BUYING, REQUIRED_BY_CASE, secondOrs } from "@/lib/docs/types";

export type BoughtAs = "clean" | "encumbered" | "company" | "company_encumbered";
const HELD: [BoughtAs, string, string][] = [
  ["clean", "Regular", "paid in cash"], ["encumbered", "Encumbered", "financed, with a bank or financing loan"],
  ["company", "Under a company", "the CR is in a company's name"], ["company_encumbered", "Company + financed", "a company bought it under financing"],
];
const OWNERS: [string, string][] = [["1", "First owner"], ["2", "Second owner"], ["3", "Third or later"]];

export interface BuyingAnswers { boughtAs: BoughtAs | ""; owner_no: string; or_expiry: string; seller_contact: string; seller_email: string; encumbrance: string }

/** How Gold Aces buys the car (the owner's rules, 15 Dec 2026): it decides the papers to ask the seller for, shown as they are chosen. */
export function BuyingCase({ value, errors, onChange }: { value: BuyingAnswers; errors: Record<string, string>; onChange: (next: BuyingAnswers) => void }) {
  const set = (k: keyof BuyingAnswers, v: string) => onChange({ ...value, [k]: v });
  const papers = value.boughtAs ? [...REQUIRED_BY_CASE[value.boughtAs], ...secondOrs(value.boughtAs, value.owner_no ? Number(value.owner_no) : null)] : [];
  const needed = papers.filter((t) => NEEDED_WHEN_BUYING.includes(t)), ifAny = papers.filter((t) => !NEEDED_WHEN_BUYING.includes(t));
  const financed = value.boughtAs === "encumbered" || value.boughtAs === "company_encumbered";
  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>;
  return (
    <fieldset className="space-y-4 rounded-lg border p-3 text-sm">
      <legend className="px-1 font-medium">How Gold Aces buys it *</legend>
      <div className="space-y-2" role="radiogroup" aria-label="How the car is held">
        <p className="text-xs text-muted-foreground">How is the car held?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {HELD.map(([k, label, hint]) => (
            <label key={k} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 ${value.boughtAs === k ? "border-primary bg-primary/5" : ""}`}>
              <input type="radio" name="bought_as" className="mt-1" checked={value.boughtAs === k} onChange={() => set("boughtAs", k)} />
              <span><span className="font-medium">{label}</span> <span className="text-muted-foreground">({hint})</span></span>
            </label>
          ))}
        </div>
        {err("bought_as")}
      </div>
      <div className="space-y-2" role="radiogroup" aria-label="Which owner sells it">
        <p className="text-xs text-muted-foreground">Which owner sells it?</p>
        <div className="flex flex-wrap gap-2">
          {OWNERS.map(([n, label]) => (
            <label key={n} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 ${value.owner_no === n ? "border-primary bg-primary/5" : ""}`}>
              <input type="radio" name="owner_no" checked={value.owner_no === n} onChange={() => set("owner_no", n)} /> {label}
            </label>
          ))}
        </div>
        {err("owner_no")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="u-seller_contact">Seller&apos;s contact *</Label><Input id="u-seller_contact" inputMode="tel" placeholder="e.g. 0917 123 4567" value={value.seller_contact} onChange={(e) => set("seller_contact", e.target.value)} />{err("seller_contact")}</div>
        <div className="space-y-1.5"><Label htmlFor="u-seller_email">Seller&apos;s email *</Label><Input id="u-seller_email" type="email" inputMode="email" autoComplete="off" maxLength={120} placeholder="e.g. juan@gmail.com" value={value.seller_email} onChange={(e) => set("seller_email", e.target.value)} />{err("seller_email")}</div>
        <div className="space-y-1.5"><Label htmlFor="u-or_expiry">Renewal date <span className="font-normal text-muted-foreground">(OR valid until)</span></Label><Input id="u-or_expiry" type="date" value={value.or_expiry} onChange={(e) => set("or_expiry", e.target.value)} />{err("or_expiry")}</div>
        {financed && <div className="space-y-1.5"><Label htmlFor="u-encumbrance">Encumbered to <span className="font-normal text-muted-foreground">(bank or financing company)</span></Label><Input id="u-encumbrance" value={value.encumbrance} onChange={(e) => set("encumbrance", e.target.value)} />{err("encumbrance")}</div>}
      </div>
      {papers.length > 0 && (
        <div className="rounded-md bg-muted/50 p-2.5">
          <p className="font-medium">Papers needed</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{needed.map((t) => <li key={t}>{DOC_LABELS[t]}</li>)}</ul>
          {ifAny.length > 0 && <>
            <p className="mt-2 font-medium">If the seller has them <span className="font-normal text-muted-foreground">(optional)</span></p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{ifAny.map((t) => <li key={t}>{DOC_LABELS[t]}</li>)}</ul>
          </>}
          <p className="mt-2 text-xs text-muted-foreground">
            {value.boughtAs && acceptsCopyOrcr(value.boughtAs) ? "A photocopy of the OR/CR is accepted for this car: mark its photo as a photocopy." : "The OR and CR must be the originals: a photocopy is accepted only when the car is encumbered or under a company."}
            {Number(value.owner_no) >= 2 && " A second owner brings 2 ORs: the second one says TRANSFER."}
            {financed && " An encumbered car's OR for the cancellation says CANCELLATION."}
          </p>
        </div>
      )}
    </fieldset>
  );
}
