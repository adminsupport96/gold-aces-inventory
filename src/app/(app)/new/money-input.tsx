"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { typedNumber } from "@/lib/rules/commas";
import { prettyMoney } from "./form-state";

/** A peso box: only digits, comma and point while typing; neat commas once you leave it. */
export function MoneyInput({ id, value, onChange, prefix = "₱", placeholder = "0", className, invalid, disabled, "aria-label": aria }: {
  id?: string; value: string; onChange: (v: string) => void; prefix?: React.ReactNode; placeholder?: string; className?: string; invalid?: boolean; disabled?: boolean; "aria-label"?: string;
}) {
  return (
    <div className="flex w-full">
      <span className="grid shrink-0 place-items-center rounded-l-lg border border-r-0 bg-muted px-2.5 text-sm text-muted-foreground">{prefix}</span>
      <Input id={id} aria-label={aria} aria-invalid={invalid} disabled={disabled} inputMode="decimal" value={value} placeholder={placeholder} autoComplete="off"
        onChange={(e) => onChange(typedNumber(e.target, { decimals: prefix === "%" ? 4 : 2 }))} onBlur={(e) => onChange(prettyMoney(e.target.value.trim()))}
        className={cn("rounded-l-none text-right tabular-nums", className)} />
    </div>
  );
}

/** Pesos for one of a foreign currency: up to 6 decimals (a won is about ₱0.041). */
export function MoneyRate({ id, value, onChange, invalid }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean }) {
  return (
    <div className="flex w-full">
      <span className="grid shrink-0 place-items-center rounded-l-lg border border-r-0 bg-muted px-2.5 text-sm text-muted-foreground">₱</span>
      <Input id={id} aria-invalid={invalid} inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} className="rounded-l-none text-right tabular-nums"
        onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ""); if (/^\d{0,6}(\.\d{0,6})?$/.test(v)) onChange(v); }} />
    </div>
  );
}
