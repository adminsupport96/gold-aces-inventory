"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SellerKey } from "@/lib/docs/seller";
import { sendSellerAnswersAction } from "./actions";

// the seller's own words for each box (the Seller card's labels are for staff)
const BOX: Record<SellerKey, [string, React.InputHTMLAttributes<HTMLInputElement>]> = {
  address: ["Your home address", { maxLength: 300, autoComplete: "street-address" }],
  idType: ["Type of valid ID", { maxLength: 60, placeholder: "e.g. Driver's license" }],
  idNo: ["ID number", { maxLength: 60 }],
  idExpiry: ["ID expiry date", { type: "date" }],
  contact: ["Mobile number", { inputMode: "tel", maxLength: 60, autoComplete: "tel", placeholder: "e.g. 0917 123 4567" }],
  email: ["Email address", { type: "email", inputMode: "email", maxLength: 120, autoComplete: "email" }],
};

export function SellerAnswersForm({ token, asked, start }: { token: string; asked: SellerKey[]; start: Partial<Record<SellerKey, string>> }) {
  const [d, setD] = useState<Partial<Record<SellerKey, string>>>(start);
  const [errors, setErrors] = useState<Partial<Record<SellerKey, string>>>({});
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, go] = useTransition();
  if (sent) return <p className="rounded-lg bg-muted p-4 text-sm" role="status">Thank you. We received your details. You can hand the device back now.</p>;
  const send = () => go(async () => {
    const r = await sendSellerAnswersAction(token, d);
    if (r.ok) { setSent(true); return; }
    setErrors(r.errors ?? {}); setMessage(r.message);
  });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <fieldset disabled={busy} className="m-0 space-y-4 border-0 p-0">
        {asked.map((k) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`f-${k}`}>{BOX[k][0]}</Label>
            <Input id={`f-${k}`} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `f-${k}-err` : undefined} {...BOX[k][1]} />
            {errors[k] && <p id={`f-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>}
          </div>
        ))}
      </fieldset>
      {message && <p className="text-sm text-destructive" role="alert">{message}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Send</Button>
    </form>
  );
}
