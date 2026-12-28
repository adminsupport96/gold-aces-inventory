"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { CO_KEYS, type CoAnswers, type CoKey, NAME, needsName, needsPayee, PAYEE, WHO, WHO_KEYS, type AboutAnswers, type SellerKey, type WhoAnswers } from "@/lib/docs/seller";
import { idExpires } from "@/lib/docs/seller-id";
import { IdTypeField } from "@/app/(app)/documents/add/seller-id";
import type { SellerFormStart, SendResult } from "@/lib/docs/seller-form-server";

// the seller's own words for each box (the Seller card's labels are for staff)
const BOX: Record<SellerKey, [string, React.InputHTMLAttributes<HTMLInputElement>]> = {
  address: ["Your home address", { maxLength: 300, autoComplete: "street-address" }],
  idType: ["Type of valid ID", {}], // a list (IdTypeField)
  idNo: ["ID number", { maxLength: 60 }],
  idExpiry: ["ID expiry date", { type: "date" }],
  contact: ["Mobile number", { inputMode: "tel", maxLength: 60, autoComplete: "tel", placeholder: "e.g. 0917 123 4567" }],
  email: ["Email address", { type: "email", inputMode: "email", maxLength: 120, autoComplete: "email" }],
};

const CO_BOX = { ...BOX, name: ["Full name", { maxLength: NAME.max, autoCapitalize: "characters" }], address: ["Home address", { maxLength: 300 }] } as Record<CoKey, (typeof BOX)[SellerKey]>;

type YesNoKey = "casaMaintained"; // the EV questions are for staff only (About the car), not the seller (21 Dec 2026)

/** `onSaved`: Buying fills it in on Add a car, so it says Save; without it the seller has the device, and is thanked. */
export function SellerAnswersForm({ asked, start, about: aboutStart, who: whoStart, co: coStart, coKnown, send, onSaved }: Omit<SellerFormStart, "owner"> & { send: (answers: unknown) => Promise<SendResult>; onSaved?: () => void }) {
  const [d, setD] = useState<Partial<Record<SellerKey, string>>>(Object.fromEntries(asked.map((k) => [k, start[k] ?? ""])));
  const [about, setAbout] = useState<AboutAnswers>(aboutStart);
  const [who, setWho] = useState<WhoAnswers>(whoStart);
  const [co, setCo] = useState<CoAnswers | null>(coStart); // the second registered owner, when there is one
  const [coErrors, setCoErrors] = useState<Partial<Record<CoKey, string>>>({});
  const set = (patch: AboutAnswers) => setAbout((a) => ({ ...a, ...patch }));
  // yes / no questions about the car
  const yn = (k: YesNoKey, label: string) => (
    <div className="space-y-1.5"><Label htmlFor={`f-${k}`}>{label}</Label>
      <NativeSelect id={`f-${k}`} value={about[k] ?? ""} onChange={(e) => set({ [k]: e.target.value as "yes" | "no" | "" })}><option value="">Choose…</option><option value="yes">Yes</option><option value="no">No</option></NativeSelect></div>
  );
  const txt = (k: "casaWhen" | "casaWhere" | "boughtFrom" | "note", label: string, max: number, placeholder?: string) => (
    <div className="space-y-1.5"><Label htmlFor={`f-${k}`}>{label}</Label><Input id={`f-${k}`} value={about[k] ?? ""} maxLength={max} placeholder={placeholder} onChange={(e) => set({ [k]: e.target.value })} /></div>
  );
  const [errors, setErrors] = useState<Partial<Record<SellerKey | "payee" | "name", string>>>({});
  const [message, setMessage] = useState("");
  const whoBox = (k: "name" | "payee", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${k}`}>{label}</Label>
      <Input id={`f-${k}`} value={who[k] ?? ""} maxLength={NAME.max} autoComplete="off" autoCapitalize="characters" required onChange={(e) => setWho((w) => ({ ...w, [k]: e.target.value }))} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `f-${k}-err` : undefined} />
      {errors[k] && <p id={`f-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
    </div>
  );
  const [sent, setSent] = useState(false);
  const [busy, go] = useTransition();
  if (sent) return <p className="rounded-lg bg-muted p-4 text-sm" role="status">Thank you. We received your details. You can hand the device back now.</p>;
  const submit = () => go(async () => {
    const r = await send({ ...d, about, who, co }).catch(() => ({ ok: false, message: "Could not save. Check the connection, then try again." } as SendResult));
    if (r.ok) { if (onSaved) onSaved(); else setSent(true); return; }
    setErrors(r.errors ?? {}); setCoErrors(r.coErrors ?? {}); setMessage(r.message);
  });
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <fieldset disabled={busy} className="space-y-5">
        {WHO_KEYS.map((k) => (
          <fieldset key={k} className="space-y-2">
            <legend className="text-sm font-medium">{WHO[k].question}</legend>
            <div className="flex gap-3">{(["yes", "no"] as const).map((v) => (
              <label key={v} className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm has-checked:border-primary has-checked:bg-muted">
                <input type="radio" name={`f-${k}`} value={v} checked={who[k] === v} onChange={() => setWho((w) => ({ ...w, [k]: v }))} className="size-4 accent-primary" /> {v === "yes" ? "Yes" : "No"}
              </label>
            ))}</div>
          </fieldset>
        ))}
        {needsName(who) && whoBox("name", NAME.question)}
        {needsPayee(who) && whoBox("payee", PAYEE.question)}
        {asked.map((k) => k === "idType" ? (
          <IdTypeField key={k} idPrefix="f" label={BOX[k][0]} value={d[k] ?? ""} error={errors[k]} onChange={(t) => setD({ ...d, idType: t })} />
        ) : k === "idExpiry" && !idExpires(d.idType || "Others") ? null : (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`f-${k}`}>{BOX[k][0]}</Label>
            <Input id={`f-${k}`} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `f-${k}-err` : undefined} {...BOX[k][1]} />
            {errors[k] && <p id={`f-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={!!co} disabled={coKnown} onChange={(e) => setCo(e.target.checked ? {} : null)} className="size-4 accent-primary" /> The car has a second registered owner
        </label>
        {co && <>
          <h2 className="pt-2 text-base font-semibold">The second owner</h2>
          {CO_KEYS.map((k) => k === "idType" ? (
            <IdTypeField key={k} idPrefix="f-co" label={CO_BOX[k][0]} value={co[k] ?? ""} error={coErrors[k]} onChange={(t) => setCo({ ...co, idType: t })} />
          ) : k === "idExpiry" && !idExpires(co.idType || "Others") ? null : (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`f-co-${k}`}>{CO_BOX[k][0]}</Label>
              <Input id={`f-co-${k}`} value={co[k] ?? ""} required={k === "name"} onChange={(e) => setCo({ ...co, [k]: e.target.value })} aria-invalid={!!coErrors[k] || undefined} aria-describedby={coErrors[k] ? `f-co-${k}-err` : undefined} {...CO_BOX[k][1]} autoComplete="off" />
              {coErrors[k] && <p id={`f-co-${k}-err`} className="text-xs text-destructive">{coErrors[k]}</p>}
            </div>
          ))}
        </>}
        <h2 className="pt-4 text-base font-semibold">About the car</h2>
        {yn("casaMaintained", "Was it maintained at the casa (the dealer)?")}
        {about.casaMaintained === "yes" && <>{txt("casaWhen", "When was the last casa maintenance?", 60, "e.g. March 2026, 45,000 km")}{txt("casaWhere", "At which casa?", 100, "e.g. Toyota Quezon Ave")}</>}
        {txt("boughtFrom", "Which dealership was the car bought from?", 120)}
        {txt("note", "Anything else about the car?", 300)}
      </fieldset>
      {message && <p className="text-sm text-destructive" role="alert">{message}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} {onSaved ? "Save" : "Send"}</Button>
    </form>
  );
}
