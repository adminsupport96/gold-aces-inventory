import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A card's icon: plain on a computer, white on a colored square on a phone, like the rows of More. `tint` is a max-lg:bg-… class. */
export function CardIcon({ tint, phoneOnly = false, children }: { tint: string; phoneOnly?: boolean; children: React.ReactNode }) {
  return <span aria-hidden className={cn("shrink-0 max-lg:grid max-lg:size-8 max-lg:place-items-center max-lg:rounded-[0.55rem] max-lg:text-white [&>svg]:size-5 max-lg:[&>svg]:size-4.5", phoneOnly && "lg:hidden", tint)}>{children}</span>;
}

/** The end of a folded card's line: "Show" on a computer, a chevron that turns on a phone. For a <summary> in a <details className="group">. */
export function FoldMark() {
  return <><span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden max-lg:hidden">Show</span><FoldChevron /></>;
}
/** Only the phone's chevron, for a line that keeps the browser's own triangle on a computer. */
export function FoldChevron() {
  return <ChevronRight className="ml-auto size-4.5 shrink-0 text-muted-foreground/70 transition-transform group-open:rotate-90 motion-reduce:transition-none lg:hidden" aria-hidden />;
}
