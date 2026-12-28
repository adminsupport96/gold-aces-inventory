"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkOrcrValue, FIELDS_OF, orcrLabel, REQUIRED, type OrcrField, type OrcrKind } from "@/lib/docs/ocr/fields";
import type { ConfirmInput } from "@/lib/docs/ocr/confirm";
import { cn } from "@/lib/utils";
import { confirmOrcrAction } from "../actions";
import { LONG, ROW, ROWS } from "../add/phone";

type Submit = (input: ConfirmInput) => Promise<{ ok: true; message: string } | { ok: false; message: string; fields?: Partial<Record<OrcrField, string>> }>;

/** What each box expects, under it, while it is empty. */
const HINT: Partial<Record<OrcrField, string>> = { plate: "Like NKF4771 (blank on many CRs)", yearModel: "Four digits, like 2017", chassisNo: "17 letters and digits", lender: "The bank, if any" };

/**
 * The OR/CR check (Docs/OCR_READER_DESIGN.md): every detail OCR read, in a box the person checks against the paper in their hand. A box OCR was
 * unsure of is marked; a value that does not fit Gold Aces' format can still be kept when the paper really says it. Nothing counts until Confirm.
 */
export function OrcrCheck({ fileId, kind, values: read, unsure, unavailable, copy: copyRead, onDone, submit, copyOutside = false }: {
  fileId: string; kind: OrcrKind; values: Partial<Record<OrcrField, string>>; unsure: OrcrField[]; unavailable: boolean; copy: "original" | "photocopy" | null; onDone?: () => void;
  /** Add a car (18 Dec 2026): the check is kept with the photo and sent when it is uploaded, in place of confirming a filed paper */
  submit?: Submit;
  /** the original/photocopy choice is asked beside the photo (Add a car), not in here */
  copyOutside?: boolean;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [values, setValues] = useState<Partial<Record<OrcrField, string>>>(read);
  const [asPrinted, setAsPrinted] = useState<OrcrField[]>([]);
  const [copyHere, setCopy] = useState<"original" | "photocopy" | null>(copyRead);
  const copy = copyOutside ? copyRead : copyHere;
  const [errors, setErrors] = useState<Partial<Record<OrcrField, string>>>({});
  const fields = FIELDS_OF[kind];
  const required = REQUIRED[kind];
  const toLook = fields.filter((f) => unsure.includes(f) || (required.includes(f) && !read[f])).length;

  const set = (f: OrcrField, v: string) => { setValues((x) => ({ ...x, [f]: v })); setErrors((e) => { const { [f]: _gone, ...rest } = e; void _gone; return rest; }); };
  const confirm = () => start(async () => {
    if (!copy) { toast.error("Say whether it is the original or a photocopy."); return; }
    const r = await (submit ?? ((input: ConfirmInput) => confirmOrcrAction(fileId, input)))({ values, asPrinted, copy });
    if (r.ok) { toast.success(r.message); onDone?.(); if (!submit) router.refresh(); return; }
    if (r.fields) setErrors(r.fields);
    toast.error(r.message);
  });

  return (
    <section aria-label={`Check the ${kind.toUpperCase()}`} className={cn("min-w-0 space-y-4 rounded-lg border-2 border-primary/30 p-3", copyOutside && "border-0 p-0 pt-1")}>
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4 text-primary" aria-hidden /> Check the {kind === "cr" ? "CR" : "OR"} against the paper</h3>
        <p className="text-sm text-muted-foreground">
          {unavailable ? "This photo could not be read. Type the details from the paper." : toLook ? `Check every box. ${toLook} ${toLook === 1 ? "is" : "are"} marked: not sure, or not found.` : "Look at every box against the paper, then confirm."}
        </p>
      </div>

      <div className={cn("grid gap-3", ROWS, copyOutside && "lg:grid-cols-2")}>
        {fields.map((f) => {
          const v = values[f] ?? "";
          const live = v.trim() ? checkOrcrValue(f, v) : null;
          const odd = live && !live.ok;
          const marked = unsure.includes(f) || (required.includes(f) && !read[f]);
          const error = errors[f];
          const id = `orcr-${fileId}-${f}`;
          const picker = (f === "validUntil" || f === "documentDate") && (!v || /^\d{4}-\d{2}-\d{2}$/.test(v)); // a date read wrong stays as text, to be seen
          return (
            <div key={f} className={cn("space-y-1", f === "ownerName" || f === "ownerAddress" ? LONG : ROW, "min-[22rem]:max-sm:[&>div]:col-span-2")}>
              <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium max-sm:block max-sm:leading-tight">
                {orcrLabel(kind, f)}{" "}{required.includes(f) && <span className="text-destructive" aria-hidden>*</span>}{" "}
                {marked && !error && <span className="inline-flex items-center gap-1 text-xs font-normal text-amber-800 dark:text-amber-300"><CircleAlert className="size-3.5" aria-hidden />Check this one</span>}
              </label>
              <Input id={id} type={picker ? "date" : undefined} value={v} maxLength={f === "ownerAddress" ? 300 : 80} aria-invalid={!!error || undefined} aria-describedby={error || odd ? `${id}-why` : undefined}
                className={marked && !error ? "border-amber-500 focus-visible:border-amber-500" : undefined} placeholder={HINT[f]} onChange={(e) => set(f, e.target.value)} />
              {(error || odd) && (
                <div id={`${id}-why`} className="space-y-1 text-xs">
                  <p className={error ? "text-destructive" : "text-amber-800 dark:text-amber-300"}>{error ?? (live && !live.ok ? live.reason : "")}</p>
                  {odd && (
                    <label className="flex items-center gap-2 text-muted-foreground">
                      <input type="checkbox" className="size-4" checked={asPrinted.includes(f)} onChange={(e) => { setAsPrinted((x) => (e.target.checked ? [...x, f] : x.filter((y) => y !== f))); setErrors((er) => { const { [f]: _gone, ...rest } = er; void _gone; return rest; }); }} />
                      This is how it is printed
                    </label>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!copyOutside && <div className="space-y-1.5">
        <p className="text-sm font-medium">The paper is <span className="text-destructive" aria-hidden>*</span></p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Original or photocopy">
          {(["original", "photocopy"] as const).map((c) => <Button key={c} type="button" size="sm" variant={copy === c ? "default" : "outline"} aria-pressed={copy === c} onClick={() => setCopy(c)}>{c === "original" ? "The original" : "A photocopy"}</Button>)}
        </div>
      </div>}

      <Button className="h-auto min-h-9 w-full py-2 whitespace-normal" disabled={busy} onClick={confirm}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Confirm: these details match the paper</Button>
    </section>
  );
}
