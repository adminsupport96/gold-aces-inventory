"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDays, manilaToday } from "@/lib/dates";
import { lastCallDate, type FollowUp } from "@/lib/home/follow-ups";
import { remarkAction } from "./actions";

/** What the client said, and when to call again: written on the marketing team's sheet. */
export function RemarkForm({ client, onDone }: { client: FollowUp; onDone: () => void }) {
  const [text, setText] = useState(""), [next, setNext] = useState(""), [error, setError] = useState(""), [saving, start] = useTransition();
  const router = useRouter(), today = manilaToday();
  const save = () => start(async () => {
    setError("");
    const r = await remarkAction({ client, text, next: next || null }).catch(() => ({ ok: false, message: "Not saved. Check your internet and try again." }));
    if (!r.ok) return setError(r.message);
    toast.success(r.message);
    onDone();
    router.refresh();
  });
  return (
    <form className="mt-2.5 space-y-2.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <textarea aria-label="Remark" placeholder="What did they say?" required maxLength={500} rows={2} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-2xl border bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring" />
      <div className="flex items-end gap-2.5">
        <label className="min-w-0 flex-1 space-y-1 text-[13px] text-muted-foreground">Next call<Input type="date" min={addDays(today, 1)} max={lastCallDate(today)} value={next} onChange={(e) => setNext(e.target.value)} className="h-11 rounded-2xl text-base" /></label>
        <Button type="submit" disabled={saving || !text.trim()} className="h-11 rounded-full px-6">{saving ? "Saving" : "Save"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
