import { CardIcon } from "../[plate]/card-icon";
import { cn } from "@/lib/utils";

// Add a car (22 Dec 2026, computers 23 Dec 2026): each section is its own card with a colored icon, never a box in a box. On a phone a short field is one row.
export const CARD = "rounded-xl bg-card p-3 ring-1 ring-foreground/10 lg:p-4";
export const ROWS = "max-sm:gap-0 max-sm:divide-y";
/** One field as a row: its name on the left, its box on the right, what is said about it below. */
export const ROW = "max-sm:space-y-0 max-sm:py-2 max-sm:last:pb-0 min-[22rem]:max-sm:grid min-[22rem]:max-sm:grid-cols-[7.25rem_minmax(0,1fr)] min-[22rem]:max-sm:items-center min-[22rem]:max-sm:gap-x-3 min-[22rem]:max-sm:gap-y-1 min-[22rem]:max-sm:[&>p]:col-span-2 max-[22rem]:space-y-1.5!";
/** A field too long for half a row: its box takes the whole line. */
export const LONG = "max-sm:space-y-1.5 max-sm:py-2 max-sm:last:pb-0";
/** Two buttons (or choices) that share the line. */
export const PAIR = "max-sm:grid max-sm:grid-cols-2 max-sm:[&>button]:h-11";
/** A <legend> as the card's own first line: a fieldset draws its background from the middle of it otherwise. */
export const LEGEND = "float-left mb-2 w-full px-0 [&+*]:clear-both lg:mb-3";

/** A section's name, with its colored icon. */
export function Title({ tint, icon, className, children }: { tint: string; icon: React.ReactNode; className?: string; children: React.ReactNode }) {
  return <span className={cn("flex min-w-0 flex-1 items-center gap-3 text-base font-medium", className)}><CardIcon tint={tint}>{icon}</CardIcon><span className="min-w-0 flex-1">{children}</span></span>;
}
