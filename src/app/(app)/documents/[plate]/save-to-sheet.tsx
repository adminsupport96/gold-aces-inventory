"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveToSheetAction } from "../actions";

/** Shows the exact row first; only "Yes, add this row" sends it. The server builds the row again from the car's record. */
export function SaveToSheet({ plate, tab, headings, row, ready }: { plate: string; tab: string; headings: string[]; row: string[] | null; ready: boolean }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const r = await saveToSheetAction(plate);
    setBusy(false);
    setSure(false);
    if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.message);
  }
  if (!sure) return <Button disabled={!ready} onClick={() => setSure(true)}>Validated. Save to Sheets</Button>;
  return (
    <div className="space-y-3 rounded-lg ring-1 ring-foreground/10 p-3">
      <p className="font-medium">This row is added at the end of {tab}, in light red:</p>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {headings.map((h, i) => <div key={h} className="flex gap-2"><dt className="w-28 shrink-0 text-muted-foreground">{h}</dt><dd className="break-all">{row?.[i] || "—"}</dd></div>)}
      </dl>
      <p className="text-muted-foreground">Wrong? Fix it in the car&apos;s details first. Once sent, change the sheet by hand.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={send}>{busy ? "Adding…" : "Yes, add this row"}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => setSure(false)}>Not yet</Button>
      </div>
    </div>
  );
}
