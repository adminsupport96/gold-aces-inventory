"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Seller, SellerKey } from "@/lib/docs/seller";
import { saveSellerAction } from "../actions";
import { useStep } from "./use-step";

const BOXES: [SellerKey, string, string, React.InputHTMLAttributes<HTMLInputElement>][] = [
  ["address", "Owner's address", "as on the CR; the ID's when the CR has none", { maxLength: 300 }],
  ["idType", "Owner's ID", "e.g. DRIVER'S LICENSE", { maxLength: 60 }],
  ["idNo", "ID number", "", { maxLength: 60, className: "font-mono" }],
  ["idExpiry", "ID expires", "", { type: "date" }],
  ["contact", "Seller's contact", "the person you deal with", { inputMode: "tel", maxLength: 60, placeholder: "e.g. 0917 123 4567" }],
  ["email", "Seller's email", "", { type: "email", inputMode: "email", maxLength: 120, placeholder: "e.g. juan@gmail.com" }],
];

/** The seller's details, as the papers give them, checked and saved by a person. */
export function SellerForm({ plate, initial, readOnly }: { plate: string; initial: Seller; readOnly: boolean }) {
  const { busy, start, done } = useStep();
  const [d, setD] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<SellerKey, string>>>({});
  const save = () => start(async () => {
    const r = await saveSellerAction(plate, Object.fromEntries(BOXES.map(([k]) => [k, d[k]])));
    setErrors(("errors" in r && r.errors) || {});
    done(r);
  });
  return (
    <fieldset disabled={readOnly || busy} className="m-0 min-w-0 space-y-4 border-0 p-0 text-sm">
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">Registered owner <span className="text-muted-foreground">(from the checked CR)</span></p>
        <p className="font-medium">{d.name || <span className="text-muted-foreground">Not yet: check the CR first.</span>}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {BOXES.map(([k, label, hint, attrs]) => (
          <div key={k} className={`space-y-1.5 ${k === "address" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={`seller-${k}`}>{label}{hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}</Label>
            <Input id={`seller-${k}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `seller-${k}-err` : undefined} {...attrs} />
            {errors[k] && <p id={`seller-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
      </div>
      {!readOnly && <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} Save the seller&apos;s details</Button>}
    </fieldset>
  );
}
