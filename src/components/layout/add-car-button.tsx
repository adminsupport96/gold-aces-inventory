"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CirclePlus } from "lucide-react";
import { addCarButton, type ModuleId, type Role } from "@/lib/navigation";

interface Props {
  role: Role;
  modules: ModuleId[];
}

/** The floating Add a car button, bottom right on every page (above the phone tab bar), for whoever may add a car. */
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
    <Link
      href="/documents/add"
      className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg ring-1 ring-black/5 transition-transform outline-none hover:scale-[1.03] focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95 lg:right-8 lg:bottom-8 print:hidden"
    >
      <CirclePlus className="size-5" aria-hidden />
      Add a car
    </Link>
  );
}
