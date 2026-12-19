"use client";

import { useEffect, useState, useTransition } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BUYER_ID_TYPES, emptyBuyer, showMobile, type Buyer, type BuyerInput, type BuyerKey } from "@/lib/buyers/model";
import { createBuyerAction, searchBuyersAction } from "./buyer-actions";

/** New receipt's buyer (19 Dec 2026): search the registered buyers, or register a new one; the receipt takes their name, mobile and address. */
export function BuyerPicker({ chosen, onPick, onClear, missing }: { chosen: { name: string; contact: string; address: string } | null; onPick: (b: Buyer) => void; onClear: () => void; missing: boolean }) {
  const [q, setQ] = useState(""), [found, setFound] = useState<Buyer[] | null>(null), [error, setError] = useState<string | null>(null);
  const [searching, start] = useTransition();
  const [form, setForm] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => start(async () => { const r = await searchBuyersAction(q); if (r.ok) { setFound(r.buyers); setError(null); } else setError(r.error); }), 300);
    return () => clearTimeout(t);
  }, [q]);

  if (chosen) return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
      <div className="space-y-0.5"><p className="font-medium">{chosen.name}</p><p className="font-mono text-muted-foreground">{chosen.contact}</p><p className="text-muted-foreground">{chosen.address}</p></div>
      <Button type="button" size="sm" variant="outline" onClick={onClear}><X /> Change buyer</Button>
    </div>
  );

  return (
    <div className="space-y-2">
      <Label htmlFor="buyer-search">Buyer</Label>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="buyer-search" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a registered buyer: name or mobile" autoComplete="off" aria-invalid={missing || undefined} /></div>
        <Button type="button" onClick={() => setForm(true)}><UserPlus /> New buyer</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {q.trim().length >= 2 && found && (found.length ? (
        <ul className="divide-y rounded-lg border text-sm">{found.map((b) => (
          <li key={b.id}><button type="button" className="w-full p-2.5 text-left hover:bg-muted" onClick={() => onPick(b)}><span className="font-medium">{b.fullName}</span> <span className="font-mono text-muted-foreground">{showMobile(b.mobile)}</span><span className="block truncate text-xs text-muted-foreground">{b.address}</span></button></li>))}</ul>
      ) : !searching && <p className="text-sm text-muted-foreground">No registered buyer matches. Press <b>New buyer</b> and let the buyer fill the form.</p>)}
      {missing && <p className="text-sm text-destructive">Pick the buyer, or register a new one.</p>}
      {form && <BuyerForm onClose={() => setForm(false)} onSaved={(b) => { setForm(false); onPick(b); }} />}
    </div>
  );
}

const LABELS: Record<BuyerKey, string> = { fullName: "Full name", mobile: "Mobile number", email: "Email address", address: "Complete address", birthday: "Birthday", idType: "Valid ID", idNo: "ID number", privacyOk: "", promoOk: "" };

/** The form the buyer fills on the salesperson's device, full screen; then the salesperson reviews, saves and confirms. */
function BuyerForm({ onClose, onSaved }: { onClose: () => void; onSaved: (b: Buyer) => void }) {
  const [v, setV] = useState<BuyerInput>(emptyBuyer);
  const [phase, setPhase] = useState<"fill" | "review" | "confirm">("fill");
  const [errors, setErrors] = useState<Partial<Record<BuyerKey, string>>>({});
  const [message, setMessage] = useState<string | null>(null), [existing, setExisting] = useState<Buyer | null>(null);
  const [saving, start] = useTransition();
  const set = <K extends BuyerKey>(k: K, x: BuyerInput[K]) => { setV({ ...v, [k]: x }); setErrors({ ...errors, [k]: undefined }); };

  const save = () => start(async () => {
    const r = await createBuyerAction(v);
    if (r.ok) return onSaved(r.buyer);
    setMessage(r.error); setExisting(r.existing ?? null);
    if (r.errors) { setErrors(r.errors); setPhase("fill"); } else setPhase("review");
  });
  const box = (k: "fullName" | "mobile" | "email" | "address" | "birthday" | "idNo", extra: { type?: string; inputMode?: "tel" | "email"; placeholder?: string; hint?: string } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`b-${k}`} className="text-base">{LABELS[k]}{extra.hint && <span className="font-normal text-muted-foreground"> · {extra.hint}</span>}</Label>
      <Input id={`b-${k}`} className="h-12 text-base" type={extra.type} inputMode={extra.inputMode} value={v[k]} placeholder={extra.placeholder} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k] || undefined} />
      {errors[k] && <p className="text-sm text-destructive">{errors[k]}</p>}
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="New buyer" className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="mx-auto max-w-xl space-y-6 p-5 pb-16">
        <div className="flex items-center justify-between gap-3"><h2 className="font-heading text-xl font-semibold">{phase === "fill" ? "Welcome to Gold Aces" : "Check the buyer's details"}</h2><Button type="button" variant="ghost" size="sm" onClick={onClose}><X /> Close</Button></div>
        {phase === "fill" ? (
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); setMessage(null); setPhase("review"); }}>
            <p className="text-muted-foreground">Please fill in your details for your acknowledgement receipt. When you are done, give the device back to your salesperson.</p>
            {box("fullName", { placeholder: "Juan Dela Cruz" })}
            {box("mobile", { inputMode: "tel", placeholder: "0917 123 4567" })}
            {box("email", { inputMode: "email", placeholder: "juan@gmail.com" })}
            {box("address", { placeholder: "House no., street, barangay, city, province" })}
            {box("birthday", { type: "date", hint: "optional" })}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="b-idType" className="text-base">{LABELS.idType} <span className="font-normal text-muted-foreground">· optional</span></Label>
                <NativeSelect id="b-idType" className="h-12 text-base" value={v.idType} onChange={(e) => set("idType", e.target.value)} aria-invalid={!!errors.idType || undefined}><option value="">Choose…</option>{BUYER_ID_TYPES.map((t) => <option key={t}>{t}</option>)}</NativeSelect>
                {errors.idType && <p className="text-sm text-destructive">{errors.idType}</p>}</div>
              {box("idNo")}
            </div>
            <label className="flex items-start gap-3 text-base"><input type="checkbox" className="mt-1 size-5" checked={v.privacyOk} onChange={(e) => set("privacyOk", e.target.checked)} /> <span>I agree that Gold Aces keeps my details for this purchase, its papers and its receipts.{errors.privacyOk && <span className="block text-sm text-destructive">{errors.privacyOk}</span>}</span></label>
            <label className="flex items-start gap-3 text-base"><input type="checkbox" className="mt-1 size-5" checked={v.promoOk} onChange={(e) => set("promoOk", e.target.checked)} /> <span>Gold Aces may contact me by text, call or email about promotions. <span className="text-muted-foreground">(optional)</span></span></label>
            <Button type="submit" size="lg" className="w-full">Done: give the device back</Button>
          </form>
        ) : (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border p-4 text-sm">
              {(["fullName", "mobile", "email", "address", "birthday", "idType", "idNo"] as const).map((k) => <div key={k} className="contents"><dt className="text-muted-foreground">{LABELS[k]}</dt><dd className="font-medium break-words">{v[k] || "—"}</dd></div>)}
              <dt className="text-muted-foreground">Promotions</dt><dd className="font-medium">{v.promoOk ? "Yes, may be contacted" : "No"}</dd>
            </dl>
            {message && <div role="alert" className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><p>{message}</p>{existing && <Button type="button" size="sm" onClick={() => onSaved(existing)}>Use {existing.fullName}</Button>}</div>}
            {phase === "review" ? (
              <div className="flex flex-wrap gap-2"><Button type="button" size="lg" onClick={() => setPhase("confirm")}>Save buyer</Button><Button type="button" size="lg" variant="outline" onClick={() => setPhase("fill")}>Back to the form</Button></div>
            ) : (
              <div className="space-y-2 rounded-lg border-2 border-primary p-3"><p className="text-sm font-medium">Save {v.fullName.trim() || "this buyer"} as a buyer of Gold Aces?</p>
                <div className="flex flex-wrap gap-2"><Button type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Yes, save"}</Button><Button type="button" variant="outline" disabled={saving} onClick={() => setPhase("review")}>Not yet</Button></div></div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
