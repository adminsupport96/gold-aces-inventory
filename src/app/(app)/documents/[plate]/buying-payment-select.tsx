"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BUYING_PAYMENTS } from "@/lib/cars/buying-payment";
import { setBuyingPaymentAction } from "../actions";

/** Fully paid, Initial payment or Reserved, saved as soon as it is chosen; a failed save puts the old one back. */
export function BuyingPaymentSelect({ plate, saved }: { plate: string; saved: string }) {
  const [value, setValue] = useState(saved);
  const [busy, start] = useTransition();
  const choose = (next: string) => {
    const was = value;
    setValue(next);
    start(async () => {
      const r = await setBuyingPaymentAction(plate, next).catch(() => ({ ok: false as const, message: "Could not save. Check the internet connection and try again." }));
      if (r.ok) toast.success(r.message); else { setValue(was); toast.error(r.message); }
    });
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor="buying-payment">Payment to the seller</Label>
      <NativeSelect id="buying-payment" value={value} disabled={busy} onChange={(e) => choose(e.target.value)}>
        {!value && <option value="">Not said yet</option>}
        {BUYING_PAYMENTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </NativeSelect>
    </div>
  );
}
