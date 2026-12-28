"use client";

import { FileText, HandCoins } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REP } from "@/lib/docs/seller";
import { DOC_LABELS, isCompanyCase, REQUIRED_BY_CASE, secondOrs } from "@/lib/docs/types";
import { cn } from "@/lib/utils";
import { CARD, LEGEND, LONG, ROW, ROWS, Title } from "./phone";

export type BoughtAs = "clean" | "encumbered" | "company" | "company_encumbered";
const HELD: [BoughtAs, string, string][] = [
  ["clean", "Regular", "paid in cash"], ["encumbered", "Encumbered", "financed, with a bank or financing loan"],
  ["company", "Under a company", "the CR is in a company's name"], ["company_encumbered", "Company + financed", "a company bought it under financing"],
];
const OWNERS: [string, string][] = [["1", "First owner"], ["2", "Second owner"], ["3", "Third or later"]];

export interface BuyingAnswers { boughtAs: BoughtAs | ""; owner_no: string; mo_file: string; or_expiry: string; encumbrance: string }

/** How Gold Aces buys the car (the owner's rules, 15 Dec 2026): it decides the papers to ask the seller for, shown as they are chosen. */
export function BuyingCase({ value, errors, onChange, company, rep, onNames }: { value: BuyingAnswers; errors: Record<string, string>; onChange: (next: BuyingAnswers) => void; /** the CR's owner, when a company, and who signs for it */ company: string; rep: string; onNames: (k: "reg_owner_name" | "company_rep_name", v: string) => void }) {
  const set = (k: keyof BuyingAnswers, v: string) => onChange({ ...value, [k]: v });
  const papers = value.boughtAs ? [...REQUIRED_BY_CASE[value.boughtAs], ...secondOrs(value.boughtAs, value.owner_no ? Number(value.owner_no) : null)] : [];
  const financed = value.boughtAs === "encumbered" || value.boughtAs === "company_encumbered";
  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>;
  return (
    <fieldset className={cn("space-y-4 text-sm", CARD)}>
      <legend className={LEGEND}><Title tint="bg-orange-600" icon={<HandCoins />}>How we buy it *</Title></legend>
      <div className="space-y-2" role="radiogroup" aria-label="How the car is held">
        <p className="text-xs text-muted-foreground">How is the car held?</p>
        <div className="grid gap-2 max-sm:gap-0 max-sm:divide-y sm:grid-cols-2">
          {HELD.map(([k, label, hint]) => (
            <label key={k} className={cn("flex cursor-pointer items-start gap-2 p-2.5 max-sm:gap-3 max-sm:px-1 sm:rounded-lg sm:border sm:bg-background sm:p-3", value.boughtAs === k && "sm:border-primary sm:bg-primary/10")}>
              <input type="radio" name="bought_as" className="mt-1 shrink-0 max-lg:size-4.5" checked={value.boughtAs === k} onChange={() => set("boughtAs", k)} />
              <span><span className="font-medium">{label}</span> <span className="text-muted-foreground lg:block">({hint})</span></span>
            </label>
          ))}
        </div>
        {err("bought_as")}
      </div>
      {isCompanyCase(value.boughtAs) && (
        <div className={cn("grid gap-4 sm:grid-cols-2", ROWS)}>
          <div className={cn("space-y-1.5", LONG)}><Label htmlFor="u-company">Company name <span className="font-normal text-muted-foreground">(as on the CR)</span></Label><Input id="u-company" autoComplete="off" autoCapitalize="characters" maxLength={160} value={company} onChange={(e) => onNames("reg_owner_name", e.target.value)} /></div>
          <div className={cn("space-y-1.5", LONG)}><Label htmlFor="u-company_rep_name">{REP.label} * <span className="font-normal text-muted-foreground">(who signs for it)</span></Label><Input id="u-company_rep_name" autoComplete="off" autoCapitalize="characters" maxLength={REP.max} value={rep} aria-invalid={!!errors.company_rep_name || undefined} onChange={(e) => onNames("company_rep_name", e.target.value)} />{err("company_rep_name")}</div>
        </div>
      )}
      <div className="space-y-2" role="radiogroup" aria-label="Which owner sells it">
        <p className="text-xs text-muted-foreground">Which owner sells it?</p>
        <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-3">
          {OWNERS.map(([n, label]) => (
            <label key={n} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 py-2 max-sm:relative max-sm:min-h-11 max-sm:justify-center max-sm:rounded-lg max-sm:px-1 max-sm:text-center max-sm:text-[13px] max-sm:leading-tight max-sm:has-focus-visible:ring-2 max-sm:has-focus-visible:ring-ring", value.owner_no === n && "border-primary bg-primary/10 max-sm:bg-primary/30 max-sm:font-semibold")}>
              <input type="radio" name="owner_no" className="max-sm:absolute max-sm:inset-0 max-sm:size-full max-sm:cursor-pointer max-sm:appearance-none max-sm:outline-none" checked={value.owner_no === n} onChange={() => set("owner_no", n)} /> {label}
            </label>
          ))}
        </div>
        {err("owner_no")}
      </div>
      {papers.length > 0 && (
        <div className="rounded-lg bg-muted/60 p-3">
          <p className="font-medium">Papers needed</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 lg:columns-2">{papers.map((t) => <li key={t}>{DOC_LABELS[t]}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Add what the seller has now, and the rest later. A photocopy is fine until the original comes.
            {Number(value.owner_no) >= 2 && " Second owner: 2 ORs, the second one says TRANSFER."}
            {financed && " Encumbered: the OR for the cancellation says CANCELLATION."}
          </p>
        </div>
      )}
    </fieldset>
  );
}

/** The OR/CR's own facts (the LTO office, the renewal date, the bank): filled by the photos, so they sit with the papers on Add a car (21 Dec 2026). */
export function PaperFacts({ value, errors, onChange }: { value: BuyingAnswers; errors: Record<string, string>; onChange: (next: BuyingAnswers) => void }) {
  const set = (k: keyof BuyingAnswers, v: string) => onChange({ ...value, [k]: v });
  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>;
  return (
      <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", CARD, ROWS)}>
        <p className="col-span-full max-sm:border-0 max-sm:pb-1"><Title tint="bg-blue-600" icon={<FileText />}>From the OR and CR</Title></p>
        {/* the LTO office goes on the sheet's ORIGIN with the owner order (2ND/CEBU): 19 Dec 2026 */}
        <div className={cn("space-y-1.5", LONG)}><Label htmlFor="u-mo_file">LTO office <span className="font-normal text-muted-foreground">(the CR&apos;s field office)</span></Label><Input id="u-mo_file" autoComplete="off" maxLength={120} placeholder="e.g. CEBU, MANDAUE, MARIKINA" value={value.mo_file} onChange={(e) => set("mo_file", e.target.value)} />{err("mo_file")}</div>
        <div className={cn("space-y-1.5", ROW)}><Label htmlFor="u-or_expiry">Renewal date <span className="font-normal text-muted-foreground">(OR valid until)</span></Label><Input id="u-or_expiry" type="date" value={value.or_expiry} onChange={(e) => set("or_expiry", e.target.value)} />{err("or_expiry")}</div>
        <div className={cn("space-y-1.5", LONG)}><Label htmlFor="u-encumbrance">Encumbered to <span className="font-normal text-muted-foreground">(bank, if any)</span></Label><Input id="u-encumbrance" value={value.encumbrance} onChange={(e) => set("encumbrance", e.target.value)} />{err("encumbrance")}</div>
      </div>
  );
}
