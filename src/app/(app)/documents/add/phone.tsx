import { CardIcon } from "../[plate]/card-icon";
import { cn } from "@/lib/utils";

// Add a car on a phone (22 Dec 2026): each section is its own white card, never a box in a box, and a short field is one row. A computer keeps its boxes.
export const CARD = "max-lg:rounded-xl max-lg:border-0 max-lg:bg-card max-lg:p-3";
export const ROWS = "max-sm:gap-0 max-sm:divide-y";
/** One field as a row: its name on the left, its box on the right, what is said about it below. */
export const ROW = "max-sm:space-y-0 max-sm:py-2 max-sm:last:pb-0 min-[22rem]:max-sm:grid min-[22rem]:max-sm:grid-cols-[7.25rem_minmax(0,1fr)] min-[22rem]:max-sm:items-center min-[22rem]:max-sm:gap-x-3 min-[22rem]:max-sm:gap-y-1 min-[22rem]:max-sm:[&>p]:col-span-2 max-[22rem]:space-y-1.5!";
/** A field too long for half a row: its box takes the whole line. */
export const LONG = "max-sm:space-y-1.5 max-sm:py-2 max-sm:last:pb-0";
/** Two buttons (or choices) that share the line. */
export const PAIR = "max-sm:grid max-sm:grid-cols-2 max-sm:[&>button]:h-11";
/** A <legend> as the card's own first line: a fieldset draws its background from the middle of it otherwise. */
export const LEGEND = "max-lg:float-left max-lg:mb-2 max-lg:w-full max-lg:px-0 max-lg:[&+*]:clear-both";

/** A section's name, with its colored icon on a phone. */
export function Title({ tint, icon, className, children }: { tint: string; icon: React.ReactNode; className?: string; children: React.ReactNode }) {
  return <span className={cn("max-lg:flex max-lg:items-center max-lg:gap-3 max-lg:text-base max-lg:font-medium max-lg:tracking-normal max-lg:text-foreground max-lg:normal-case", className)}><CardIcon tint={tint} phoneOnly>{icon}</CardIcon><span className="max-lg:min-w-0 max-lg:flex-1">{children}</span></span>;
}
