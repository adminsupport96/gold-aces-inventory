"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { useDesktop } from "@/lib/use-desktop";
import { cn } from "@/lib/utils";
import { CardIcon } from "./card-icon";

/** The rows of a tab: two beside each other on a computer, and an open one takes the whole width. */
export const FOLDS = "grid grid-cols-1 gap-3 lg:grid-flow-dense lg:grid-cols-2 lg:items-start lg:[&>:has(>details[open])]:col-span-full";

/**
 * A card of the car's page as one row: its colored icon, its name and how it stands (`end`). A press opens it, so a tab is not five screens long
 * (phones 22 Dec 2026, computers 23 Dec 2026). What is inside is on the page either way (the Seller card saves by itself when it loads).
 * `open`: it starts open, when something in it needs a person; `wide`: it starts open on a computer. A link to it (…#sold) opens it.
 */
export function FoldCard({ id, icon, tint, title, hint, end, open: startOpen = false, wide = false, className, children }: { id: string; icon: React.ReactNode; tint: string; title: string; hint?: string; end?: React.ReactNode; open?: boolean; wide?: boolean; className?: string; children: React.ReactNode }) {
  const desktop = useDesktop();
  const [chosen, setChosen] = useState<boolean | null>(null); // null: nobody pressed it yet
  const open = chosen ?? (startOpen || (wide && desktop));
  useEffect(() => {
    const go = () => { if (window.location.hash === `#${id}`) setChosen(true); };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [id]);
  return (
    <Card id={id} className={cn("scroll-mt-16 gap-0 py-0 max-lg:scroll-mt-32", open && "lg:col-span-full", className)}>
      <CardHeader className="relative block px-3 py-2.5 transition-colors focus-within:bg-muted hover:bg-muted active:bg-muted lg:px-4 lg:py-3">
        <CardTitle className="flex min-h-8 items-center gap-3">
          <CardIcon tint={tint}>{icon}</CardIcon><span className="min-w-0 flex-1">{title}{hint && <span className="text-sm font-normal text-muted-foreground max-lg:block max-lg:text-xs lg:ml-2">{hint}</span>}</span>{end}
          <ChevronRight className={cn("size-4.5 shrink-0 text-muted-foreground/70 transition-transform motion-reduce:transition-none", open && "rotate-90")} aria-hidden />
          <button type="button" className="absolute inset-0 cursor-pointer outline-none" aria-label={title} aria-expanded={open} aria-controls={`${id}-in`} onClick={() => setChosen(!open)} />
        </CardTitle>
      </CardHeader>
      <div id={`${id}-in`} className={open ? "pt-1 pb-4" : chosen === null && wide ? "pt-1 pb-4 max-lg:hidden" : "hidden"}>{children}</div>
    </Card>
  );
}
