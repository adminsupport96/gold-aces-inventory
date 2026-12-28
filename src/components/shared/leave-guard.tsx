"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Button } from "@/components/ui/button";
import { backButton } from "@/lib/leave-block";

/**
 * Asks before the person leaves this page while something is not done (`why`). It catches every link of the app (the menus too), any button marked
 * `data-leaves` (Log out), the back button, and closing or reloading the tab, where the browser shows its own words. `closing`: only what ends the
 * app is asked about (Log out, closing or reloading), the person is free to open other pages.
 * shortcut: an iPhone never asks when the app or tab is closed (Safari has no such question), and Forward is taken as Back.
 */
export function LeaveGuard({ why, closing = false }: { why: { title: string; text: string } | null; closing?: boolean }) {
  const router = useRouter();
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const allowed = useRef(false); // "Leave anyway" was pressed: nothing is asked again
  const active = !!why;

  useEffect(() => {
    if (!active) return;
    allowed.current = false;
    const here = window.location.pathname;
    let puttingBack = false;

    const onClick = (e: MouseEvent) => {
      if (allowed.current || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as Element).closest<HTMLElement>(closing ? "[data-leaves=app]" : "a[href], [data-leaves]");
      if (!el) return;
      const link = el instanceof HTMLAnchorElement ? el : null;
      if (link && (link.target === "_blank" || link.hasAttribute("download") || link.origin !== window.location.origin || link.pathname === here)) return;
      e.preventDefault(); e.stopImmediatePropagation(); // before the link's own click (this listener is on the document, in the capture phase), and one question at a time
      // pressed again for them, so a menu closes and a form is sent as usual; a menu that closed meanwhile took its link with it
      setLeave(() => () => { if (el.isConnected) el.click(); else if (link) router.push(link.pathname + link.search + link.hash); });
    };
    // the browser has already gone back when it says so: go forward again, unseen by the router, then ask
    const onPop = (e: PopStateEvent) => {
      if (puttingBack) { puttingBack = false; e.stopImmediatePropagation(); return; }
      if (allowed.current || window.location.pathname === here) return; // a step back inside the page
      e.stopImmediatePropagation();
      puttingBack = true;
      window.history.go(1);
      setLeave(() => () => window.history.back());
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (!allowed.current) e.preventDefault(); };

    document.addEventListener("click", onClick, true);
    if (!closing) backButton.ask = onPop;
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (backButton.ask === onPop) backButton.ask = null;
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [active, closing, router]);

  // finished while the question was open: it says so
  const { title, text } = why ?? { title: "All done", text: "You can leave this page now." };
  return (
    <ResponsiveDialog open={!!leave} onOpenChange={(o) => { if (!o) setLeave(null); }} size="sm" title={title}>
      <p>{text}</p>
      <div className="mt-4 flex justify-end gap-2 max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1">
        <Button variant="outline" onClick={() => { const go = leave!; allowed.current = true; setLeave(null); go(); }}>{why ? "Leave anyway" : "Leave"}</Button>
        <Button autoFocus onClick={() => setLeave(null)}>Stay</Button>
      </div>
    </ResponsiveDialog>
  );
}
