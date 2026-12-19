"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateRemarksAction } from "./actions";

/** The car's status as the team types it in the sheet ("RESERVED - MAFI 12/19"): one plain box, saved into PRICELIST's REMARKS. */
export function EditRemarks({ plate, remarks }: { plate: string; remarks: string }) {
  const [v, setV] = useState(remarks), [busy, start] = useTransition();
  const router = useRouter();
  const save = () => start(async () => { const r = await updateRemarksAction({ plate, remarks: v }); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); });
  return (
    <form className="space-y-1" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Label htmlFor={`remarks-${plate}`}>Status (REMARKS on PRICELIST)</Label>
      <div className="flex gap-2">
        <Input id={`remarks-${plate}`} value={v} maxLength={200} onChange={(e) => setV(e.target.value)} placeholder="RESERVED - MAFI 12/19" />
        <Button type="submit" disabled={busy || v.trim() === remarks.trim()}>{busy ? "Saving…" : "Save"}</Button>
      </div>
      <p className="text-xs text-muted-foreground">Type it as in the sheet: RESERVED - NAME 12/19 or SOLD - NAME 12/19. It is written into the car&apos;s PRICELIST row.</p>
    </form>
  );
}
