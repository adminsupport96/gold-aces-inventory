"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CirclePlus, Plus } from "lucide-react";
import { addCarButton, type ModuleId, type Role } from "@/lib/navigation";

interface Props {
  role: Role;
  modules: ModuleId[];
  /** the round + in the phone's top bar; otherwise the computer's floating button */
  inHeader?: boolean;
}

/** Add a car, on every page, for whoever may add a car: a floating button on a computer, a round + in the top bar on a phone. */
export function AddCarButton(props: Props) {
  return (
    <Suspense fallback={null}>
      <View {...props} />
    </Suspense>
  );
}

function View({ role, modules, inHeader }: Props) {
  if (!addCarButton(role, modules, usePathname())) return null;
  if (inHeader) return (
    <Link href="/documents/add" aria-label="Add a car" className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-90">
      <Plus className="size-6" strokeWidth={2.5} aria-hidden />
    </Link>
  );
  return (
    <Link
      href="/documents/add"
      className="fixed right-8 bottom-8 z-40 hidden h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg ring-1 ring-black/5 transition-transform outline-none hover:scale-[1.03] focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95 lg:flex print:hidden"
    >
      <CirclePlus className="size-5" aria-hidden />
      Add a car
    </Link>
  );
}
