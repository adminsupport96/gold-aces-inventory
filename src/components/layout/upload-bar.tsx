"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, CircleAlert, Loader2, X } from "lucide-react";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { Button } from "@/components/ui/button";
import { followedUploads, forgetSettled, NO_UPLOADS, onFollowedUploads } from "@/lib/docs/upload-follow";
import { progressText, uploadProgress, whyKeepOpen } from "@/lib/docs/upload-progress";
import { cn } from "@/lib/utils";

/** The floating bar of Add a car's uploads, on every page: how many are done, what needs the person, and when all are in. While photos upload the screen
 *  stays on, and closing the app or logging out asks first. Under the top bar on a phone, so it never covers a page's buttons. */
export function UploadBar() {
  const { batches, here } = useSyncExternalStore(onFollowedUploads, followedUploads, () => NO_UPLOADS);
  const all = uploadProgress(batches.flatMap((b) => b.statuses));
  const { total, done, going, stuck } = all;
  const own = uploadProgress(batches.find((b) => b.id === here)?.statuses ?? []); // on its own page the photo itself has its buttons
  const left = batches.find((b) => b.id !== here && uploadProgress(b.statuses).stuck), lost = uploadProgress(left?.statuses ?? []);
  useScreenOn(going > 0);
  if (!total) return null;
  const Icon = going ? Loader2 : stuck ? CircleAlert : Check;
  const text = going ? progressText(all) : own.stuck ? progressText(own) : left ? progressText(lost, left.plate) : progressText(all);
  return (
    <>
      <LeaveGuard why={whyKeepOpen(all)} closing />
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-[25] mb-3 space-y-2 rounded-xl bg-background/95 p-3 shadow-lg ring-1 ring-foreground/15 backdrop-blur lg:fixed lg:top-auto lg:right-6 lg:bottom-24 lg:mb-0 lg:w-80 print:hidden">
        <div className="flex min-h-7 items-center gap-2 text-sm">
          <Icon className={cn("size-4 shrink-0", going ? "animate-spin" : stuck ? "text-amber-600" : "text-emerald-600")} aria-hidden />
          <div className="min-w-0 flex-1">
            <p role="status" aria-live="polite" className="font-medium">{text}</p>
            {going > 0 && <p className="text-xs text-muted-foreground">Keep the app open.</p>}
          </div>
          {own.stuck > 0 ? <Button type="button" size="sm" variant="outline" onClick={() => document.getElementById("add-papers")?.scrollIntoView({ behavior: "smooth" })}>See{going ? ` ${own.stuck}` : ""}</Button>
            : left && !going && (lost.failed ? <Button type="button" size="sm" variant="outline" onClick={left.retry}>Try again</Button>
              : <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/documents/${left.plate}`} />}>Open the car</Button>)}
          {!going && !own.stuck && <button type="button" aria-label="Close" className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground" onClick={forgetSettled}><X className="size-4" /></button>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="All uploads" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <div className={cn("h-full transition-all", stuck && !going ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      </div>
    </>
  );
}

/** Keeps the screen on: a phone that locks itself stops the upload. The browser lets go whenever the app is hidden, so it is asked again on coming back. */
function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null, over = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => undefined); // refused on a low battery: the upload goes on without it
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { over = true; document.removeEventListener("visibilitychange", hold); void lock?.release(); };
  }, [on]);
}
