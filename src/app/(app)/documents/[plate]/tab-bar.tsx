"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { TAB_OF_ANCHOR } from "./tabs";

export interface TabItem { key: string; label: string; badge?: string | null; tone?: "amber" | "emerald" | "zinc"; hint?: string | null; node: React.ReactNode | null }

const TONE = { amber: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200", emerald: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200", zinc: "bg-muted text-muted-foreground" };

/**
 * The tabs of the car's page. Every tab's content comes with the page, so switching is instant (no trip to the server); the address still says
 * which tab is open, so a link can be shared. A tab sent without content (`node: null`, the Receipts tab, which asks Drive) is a real link.
 * Scrolls sideways on a phone and stays under the page header while you scroll.
 */
export function CarTabs({ tabs, fallback }: { tabs: TabItem[]; fallback: string }) {
  const path = usePathname(), params = useSearchParams();
  const wanted = params.get("tab");
  const active = tabs.find((t) => t.key === wanted) ?? tabs.find((t) => t.key === fallback) ?? tabs[0];
  const open = (key: string, hash = "") => window.history.replaceState(null, "", `${path}?tab=${key}${hash}`); // Next keeps useSearchParams in step with it
  // a link to a part of the page (…#transfer) opens the tab that holds it
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.slice(1);
      const tab = TAB_OF_ANCHOR[id];
      if (tab && tab !== active.key && tabs.some((t) => t.key === tab && t.node !== null)) open(tab, `#${id}`);
      else if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [active.key, tabs]); // eslint-disable-line react-hooks/exhaustive-deps
  const cls = (on: boolean) => cn("flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors max-lg:h-10 max-lg:rounded-full max-lg:border-0 max-lg:px-3.5 max-lg:py-0", on ? "border-primary text-foreground max-lg:bg-foreground max-lg:text-background" : "border-transparent text-muted-foreground hover:text-foreground max-lg:bg-card max-lg:text-foreground");
  // the open tab is brought into view on a phone, where the tabs do not all fit
  const bar = useRef<HTMLUListElement>(null);
  useEffect(() => { const ul = bar.current, on = ul?.querySelector<HTMLElement>("[aria-selected=true]")?.parentElement; if (ul && on) ul.scrollLeft = on.offsetLeft - (ul.clientWidth - on.offsetWidth) / 2; }, [active.key]);
  return (
    <>
      <nav aria-label="The car's page" className="sticky top-14 z-20 -mx-4 bg-page/95 backdrop-blur sm:-mx-6 lg:top-0 lg:-mx-8 lg:border-b lg:px-8">
        <ul ref={bar} role="tablist" className="relative flex gap-1 overflow-x-auto max-lg:[scrollbar-width:none] max-lg:gap-1.5 max-lg:px-4 max-lg:py-2 sm:max-lg:px-6">
          {tabs.map((t) => {
            const inner = <>{t.label}{t.badge && <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] leading-none font-medium", TONE[t.tone ?? "zinc"], active.key === t.key && "max-lg:bg-background/20! max-lg:text-inherit!")}>{t.badge}</span>}</>;
            return (
              <li key={t.key} role="presentation" className="shrink-0">
                {t.node === null
                  ? <Link role="tab" aria-selected={false} href={`${path}?tab=${t.key}`} replace scroll={false} className={cls(false)}>{inner}</Link>
                  : <button type="button" role="tab" aria-selected={active.key === t.key} aria-controls={`tab-${t.key}`} onClick={() => open(t.key)} className={cls(active.key === t.key)}>{inner}</button>}
              </li>
            );
          })}
        </ul>
      </nav>
      {active.hint && <p className="text-sm text-muted-foreground">{active.hint}</p>}
      <div key={active.key} id={`tab-${active.key}`} role="tabpanel" className="lg:pt-2">{active.node}</div>
    </>
  );
}
