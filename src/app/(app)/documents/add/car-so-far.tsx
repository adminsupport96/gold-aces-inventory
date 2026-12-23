import { Check } from "lucide-react";
import { CarOutline, paintOf } from "../../cars/car-art";
import { cn } from "@/lib/utils";
import { CARD } from "./phone";

/** The car being added, beside the form on a computer: what is in so far and what is still needed (23 Dec 2026). */
export function CarSoFar({ name, plate, color, body, papers, needed }: { name: string; plate: string; color: string; body: string; papers: { name: string; is: "none" | "added" | "checked" }[]; needed: string[] }) {
  return (
    <aside aria-label="The car so far" className={cn("space-y-4 text-sm max-lg:hidden lg:sticky lg:top-6", CARD)}>
      <div className="grid h-28 place-items-center rounded-lg bg-background"><CarOutline thin body={body} className={cn("w-36", !body && "opacity-40")} /></div>
      <div>
        <p className="text-base leading-snug font-semibold">{name || "The new car"}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-muted-foreground"><span>{plate || "No plate yet"}</span>{color && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-foreground/20" style={{ background: paintOf(color) }} aria-hidden />{color}</span>}</p>
      </div>
      <ul className="divide-y border-y">
        {papers.map((p) => (
          <li key={p.name} className="flex items-center justify-between gap-2 py-2"><span className="text-muted-foreground">{p.name}</span>
            {p.is === "none" ? <span className="text-muted-foreground">Not yet</span> : <span className="flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-300"><Check className="size-4" aria-hidden />{p.is === "checked" ? "Checked" : "Added"}</span>}</li>
        ))}
      </ul>
      {needed.length ? <div><p className="font-medium">Still needed</p><p className="mt-0.5 text-muted-foreground">{needed.join(", ")}</p></div>
        : <p className="flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300"><Check className="size-4" aria-hidden /> Ready to save</p>}
    </aside>
  );
}
