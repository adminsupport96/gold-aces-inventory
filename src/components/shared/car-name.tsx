import Link from "next/link";
import { CarOutline } from "@/app/(app)/cars/car-art";
import { cn } from "@/lib/utils";

/** A car in a list: its outline by body type, its name, and its plate below (the same in every list of the app). `href`: the name opens it. */
export function CarName({ body, name, plate, href, className }: { body: string; name: string; plate: string; href?: string; className?: string }) {
  const text = name || "Details not filled in yet";
  return (
    <span className={cn("flex min-w-0 items-center gap-3", className)}>
      <CarOutline body={body} className="w-11" />
      <span className="min-w-0">
        {href ? <Link href={href} className="block font-medium break-words underline-offset-2 hover:underline">{text}</Link> : <span className="block font-medium break-words">{text}</span>}
        <span className="block font-mono text-xs text-muted-foreground">{plate}</span>
      </span>
    </span>
  );
}
