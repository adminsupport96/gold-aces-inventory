"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { addCarButton, type ModuleId, type Role } from "@/lib/navigation";

interface Props { role: Role; modules: ModuleId[] }

/** Add a car in the phone's top bar, for whoever may add a car. On a computer it is the sidebar's first big button. */
export function AddCarButton(props: Props) {
  return (
    <Suspense fallback={null}>
      <View {...props} />
    </Suspense>
  );
}

function View({ role, modules }: Props) {
  if (!addCarButton(role, modules, usePathname())) return null;
  return (
    <Link href="/documents/add" className="relative ml-auto flex h-9 items-center gap-1 rounded-full bg-primary pr-3.5 pl-2.5 text-sm font-semibold text-primary-foreground transition-transform outline-none after:absolute after:-inset-1 focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95">
      <Plus className="size-4.5" strokeWidth={2.5} aria-hidden /> Add a car
    </Link>
  );
}
