"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Step { name: string; done?: boolean; /** cannot be opened yet */ closed?: boolean; /** how many boxes are still empty, once the person has been past it */ left?: number }

/** The steps of Add a car and Sell a car (23 Dec 2026): a slim line on a phone, one rounded bar on a computer. The steps count from 1. */
export function StepBar({ label, steps, at, onPick }: { label: string; steps: Step[]; at: number; onPick: (n: number) => void }) {
  return (
    <nav aria-label={label}>
      <ol className="grid gap-1.5 sm:gap-2 lg:gap-1 lg:rounded-full lg:bg-secondary lg:p-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map(({ name, done = false, closed = false, left = 0 }, i) => {
          const n = i + 1, active = n === at;
          return (
            <li key={name}>
              <button type="button" disabled={closed || active} aria-current={active ? "step" : undefined} onClick={() => onPick(n)}
                className={cn("flex w-full flex-col items-center gap-1.5 rounded-lg py-2 text-[13px] leading-tight font-medium transition-colors outline-none before:h-1.5 before:w-full before:rounded-full focus-visible:ring-2 focus-visible:ring-ring sm:text-sm lg:h-10 lg:flex-row lg:justify-center lg:gap-2.5 lg:rounded-full lg:py-0 lg:before:hidden",
                  active ? "before:bg-primary max-lg:font-bold lg:bg-card lg:shadow-sm dark:lg:bg-zinc-600" : cn(done ? "before:bg-emerald-600" : "before:bg-foreground/15", closed ? "text-muted-foreground" : "lg:hover:bg-background/60"))}>
                <span aria-hidden className={cn("hidden size-6 shrink-0 place-items-center rounded-full text-xs font-semibold lg:grid", active ? "bg-primary text-primary-foreground" : done ? "bg-emerald-600 text-white" : "bg-background")}>{done && !active ? <Check className="size-3.5" /> : n}</span>
                <span className="min-w-0">{done && !active && <Check className="mr-0.5 inline size-3.5 text-emerald-700 lg:hidden dark:text-emerald-400" aria-hidden />}{name}{done && !active && <span className="sr-only"> (done)</span>}
                  {left > 0 && <b className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900" title={`${left} still to fill in`}>{left}</b>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
