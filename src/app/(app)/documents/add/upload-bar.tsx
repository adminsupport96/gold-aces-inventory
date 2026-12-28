"use client";

import { useState } from "react";
import { Check, CircleAlert, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { progressText, type UploadProgress } from "@/lib/docs/upload-progress";
import { cn } from "@/lib/utils";

/** The floating bar of Add a car's uploads: how many are done, what needs the person (See goes there), and when all are in. */
export function UploadBar({ progress, onSee }: { progress: UploadProgress; onSee: () => void }) {
  const { total, done, going, stuck } = progress;
  const [closed, setClosed] = useState(0); // closed at this many done: more photos show it again
  if (!total || (!going && !stuck && closed === total)) return null;
  const Icon = going ? Loader2 : stuck ? CircleAlert : Check;
  return (
    <>
    <div className="h-20 print:hidden" aria-hidden />{/* room to scroll the page's last buttons clear of the bar */}
    <div className="fixed inset-x-3 bottom-above-bar z-30 mx-auto max-w-sm space-y-2 rounded-xl bg-background/95 p-3 shadow-lg ring-1 ring-foreground/15 backdrop-blur lg:right-6 lg:bottom-6 lg:left-auto lg:w-80 print:hidden">
      <div className="flex min-h-7 items-center gap-2 text-sm">
        <Icon className={cn("size-4 shrink-0", going ? "animate-spin" : stuck ? "text-amber-600" : "text-emerald-600")} aria-hidden />
        <span role="status" aria-live="polite" className="flex-1 font-medium">{progressText(progress)}</span>
        {stuck > 0 && <Button type="button" size="sm" variant="outline" onClick={onSee}>See{going ? ` ${stuck}` : ""}</Button>}
        {!going && !stuck && <button type="button" aria-label="Close" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:text-foreground" onClick={() => setClosed(total)}><X className="size-4" /></button>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="All uploads" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className={cn("h-full transition-all", stuck && !going ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </div>
    </div>
    </>
  );
}
