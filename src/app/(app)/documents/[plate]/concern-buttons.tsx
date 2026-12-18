"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fixConcernAction, raiseConcernAction } from "../actions";

/** A detail looks wrong: say what, and the Buying team gets a Telegram message. */
export function RaiseConcernForm({ plate }: { plate: string }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  const router = useRouter();
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Raise a concern</Button>;
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await raiseConcernAction(plate, note); if (r.ok) { setNote(""); setOpen(false); setError(null); router.refresh(); } else setError(r.error ?? "Could not send."); }); }}>
      <label className="block space-y-1"><span>What looks wrong? <span className="text-muted-foreground">(the Buying team gets it on Telegram)</span></span>
        <textarea value={note} maxLength={500} rows={2} required onChange={(e) => setNote(e.target.value)} placeholder="e.g. The chassis number does not match the CR" className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy || !note.trim()}>{busy ? "Sending…" : "Send to Buying"}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </form>
  );
}

/** Buying fixed it (in the app, or on the sheet): it leaves the car's page. */
export function FixConcern({ id, plate }: { id: string; plate: string }) {
  const [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  const router = useRouter();
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="xs" variant="outline" disabled={busy} onClick={() => start(async () => { const r = await fixConcernAction(id, plate); if (r.ok) router.refresh(); else setError(r.error ?? "Could not save."); })}>{busy ? "Saving…" : "Fixed"}</Button>
      {error && <span role="alert" className="text-destructive">{error}</span>}
    </span>
  );
}
