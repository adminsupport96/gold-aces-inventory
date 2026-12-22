"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CardIcon } from "./card-icon";

/**
 * A card of the car's page. On a phone (22 Dec 2026) it is one row, its colored icon, its name and how it stands (`end`), and a tap opens it, so a tab is
 * not five screens long; a computer always shows it open. What is inside is on the page either way (the Seller card saves by itself when it loads).
 * `open`: it starts open on a phone too, when something in it needs a person. A link to it (…#sold) opens it.
 */
export function FoldCard({ id, icon, tint, phoneIcon = false, title, end, open: startOpen = false, children }: { id: string; icon: React.ReactNode; tint: string; /** no icon on a computer */ phoneIcon?: boolean; title: string; end?: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  useEffect(() => {
    const go = () => { if (window.location.hash === `#${id}`) setOpen(true); };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [id]);
  return (
    <Card id={id} className="max-lg:scroll-mt-32 max-lg:gap-0 max-lg:py-0">
      <CardHeader className="max-lg:relative max-lg:block max-lg:px-3 max-lg:py-2.5 max-lg:focus-within:bg-muted max-lg:active:bg-muted">
        <CardTitle className="flex items-center gap-2 max-lg:min-h-8 max-lg:gap-3">
          <CardIcon tint={tint} phoneOnly={phoneIcon}>{icon}</CardIcon><span className="max-lg:min-w-0 max-lg:flex-1">{title}</span>{end}
          <ChevronRight className={cn("size-4.5 shrink-0 text-muted-foreground/70 transition-transform motion-reduce:transition-none lg:hidden", open && "rotate-90")} aria-hidden />
          <button type="button" className="absolute inset-0 outline-none lg:hidden" aria-label={title} aria-expanded={open} aria-controls={`${id}-in`} onClick={() => setOpen(!open)} />
        </CardTitle>
      </CardHeader>
      <div id={`${id}-in`} className={open ? "max-lg:pt-1 max-lg:pb-4" : "max-lg:hidden"}>{children}</div>
    </Card>
  );
}
