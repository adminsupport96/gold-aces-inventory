"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { reportSoldAction, withdrawSoldReportAction } from "./actions";

/** The car page's "Sold: request the releasing docs": an optional note, then one press. */
export function ReportSoldForm({ plate }: { plate: string }) {
  const [note, setNote] = useState(""), [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  const router = useRouter();
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await reportSoldAction({ plate, note }); if (r.ok) router.refresh(); else setError(r.error); }); }}>
      <label className="block space-y-1 text-sm"><span>Note <span className="text-muted-foreground">(optional: buyer, when the papers are needed)</span></span>
        <textarea value={note} maxLength={300} rows={2} onChange={(e) => setNote(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
      <Button type="submit" disabled={busy}>{busy ? "Asking…" : "Request the releasing docs"}</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

/** Takes a report back (a mistake). */
export function WithdrawSoldReport({ id, plate }: { id: string; plate: string }) {
  const [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  const router = useRouter();
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (confirm("Take this request back? The document officer and the Sales Manager won't see it any more.")) start(async () => { const r = await withdrawSoldReportAction({ id, plate }); if (r.ok) router.refresh(); else setError(r.error); }); }}>{busy ? "Taking back…" : "Take it back"}</Button>
      {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
    </span>
  );
}
