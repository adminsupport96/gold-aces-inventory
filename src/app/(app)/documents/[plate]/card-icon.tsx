import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A card's icon, white on its color: a square on a phone, like the rows of More, a circle on a computer, like the side menu. `phoneOnly` (Add a car): `tint` is then a max-lg:bg-… class. */
export function CardIcon({ tint, phoneOnly = false, children }: { tint: string; phoneOnly?: boolean; children: React.ReactNode }) {
  return <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full text-white max-lg:size-8 max-lg:rounded-[0.55rem] [&>svg]:size-4 max-lg:[&>svg]:size-4.5", phoneOnly && "lg:hidden", tint)}>{children}</span>;
}

/** The end of a folded card's line: a chevron that turns. For a <summary> in a <details className="group">. */
export function FoldMark({ className }: { className?: string }) {
  return <ChevronRight className={cn("ml-auto size-4.5 shrink-0 text-muted-foreground/70 transition-transform group-open:rotate-90 motion-reduce:transition-none", className)} aria-hidden />;
}
/** Only on a phone, for a line that keeps the browser's own triangle on a computer (Add a car). */
export const FoldChevron = () => <FoldMark className="lg:hidden" />;
