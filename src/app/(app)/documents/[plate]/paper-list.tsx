import { Check, ChevronRight, CircleAlert, Minus, Plus, X } from "lucide-react";
import { Pill } from "@/components/shared/status-badge";

export interface Paper { key: string; label: string; /** null: a photo on no line of the list yet */ present: boolean | null; state: string; toFollow?: boolean; copy?: "original" | "photocopy"; tag?: { label: string; tone: "emerald" | "amber" | "zinc" }; files: { id: string; rotation: number; flags: string[] }[] }

const Thumb = ({ file, className }: { file: Paper["files"][number]; className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/api/docs/file/${file.id}?size=thumb`} alt="" loading="lazy" className={`object-contain ${className}`} style={file.rotation ? { transform: `rotate(${file.rotation}deg)` } : undefined} />
);
const warned = (p: Paper) => p.files.reduce((n, f) => n + f.flags.length, 0);

/**
 * The papers of a stage (IN and OUT documents): the ones in, each with its photo, then what is still to add. On a computer all are tiles beside each other,
 * the missing ones dashed (23 Dec 2026); on a phone they are rows. A press opens the paper.
 */
export function PaperList({ title, items, unchecked, onOpen }: { title: string; items: Paper[]; /** some photos are still to be read, so nothing is called missing */ unchecked: boolean; onOpen: (key: string) => void }) {
  const have = items.filter((i) => i.present), missing = items.filter((i) => !i.present);
  return (
    <div className="space-y-3">
      <div className="max-lg:space-y-3 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] lg:gap-3">
        {have.length > 0 && (
          <ul className="max-lg:divide-y lg:contents" aria-label={`${title}: in the folder`}>{have.map((i) => {
            const warn = warned(i);
            return (
              <li key={i.key} className="min-w-0">
                <button type="button" onClick={() => onOpen(i.key)} className="flex w-full items-center gap-3 rounded-lg py-2.5 text-left text-sm focus-visible:bg-muted/50 max-lg:hover:bg-muted/50 lg:h-full lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-hidden lg:rounded-xl lg:bg-background lg:py-0 lg:ring-1 lg:ring-border lg:transition-shadow lg:hover:shadow-md">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded border bg-muted lg:h-32 lg:w-full lg:rounded-none lg:border-0 lg:border-b">
                    {i.files[0] ? <Thumb file={i.files[0]} className="max-h-12 max-w-12 lg:max-h-32 lg:max-w-full" /> : <Check className="size-5 text-emerald-700" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1 lg:px-3 lg:pt-2.5">
                    <span className="block font-medium break-words">{i.label}</span>
                    <span className={`flex items-center gap-1 text-xs ${i.toFollow ? "text-amber-800 dark:text-amber-300" : "text-emerald-800 dark:text-emerald-300"}`}><Check className="size-3.5 shrink-0" aria-hidden /> {i.state}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 lg:min-h-3 lg:flex-row lg:flex-wrap lg:px-3 lg:pt-1.5 lg:pb-3">
                    {i.copy && <Pill tone={i.copy === "original" ? "emerald" : "amber"}>{i.copy === "original" ? "Original" : "Photocopy"}</Pill>}
                    {i.tag && <Pill tone={i.tag.tone}>{i.tag.label}</Pill>}
                    {warn > 0 && <Pill tone="amber">{warn} to check</Pill>}
                  </span>
                </button>
              </li>
            );
          })}</ul>
        )}
        {missing.length > 0 && (
          <div className="space-y-1.5 lg:contents">
            <p className="text-xs text-muted-foreground lg:hidden">Still to add ({missing.length})</p>
            <ul className="divide-y rounded-lg ring-1 ring-foreground/10 lg:contents lg:divide-y-0" aria-label={`${title}: still to add`}>{missing.map((i) => <PaperRow key={i.key} paper={i} unchecked={unchecked} onOpen={onOpen} tile />)}</ul>
          </div>
        )}
      </div>
      {missing.length === 0 && have.length > 0 && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">Every paper is in.</p>}
    </div>
  );
}

/** One line of a list of papers: a paper still to add (`tile`: a dashed tile on a computer), or a photo nobody has named yet. */
export function PaperRow({ paper: p, unchecked = false, tile = false, onOpen }: { paper: Paper; unchecked?: boolean; tile?: boolean; onOpen: (key: string) => void }) {
  const warn = warned(p), Mark = p.present ? Check : p.present === null ? CircleAlert : unchecked ? Minus : X;
  return (
    <li className="min-w-0">
      <button type="button" onClick={() => onOpen(p.key)} className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left text-sm hover:bg-muted/50 focus-visible:bg-muted/50 ${tile ? "lg:h-full lg:min-h-32 lg:flex-col lg:flex-nowrap lg:justify-center lg:gap-1 lg:rounded-xl lg:border lg:border-dashed lg:border-foreground/25 lg:text-center" : ""}`}>
        <span className={`${unchecked || p.present === null ? "text-muted-foreground" : "text-amber-700"} ${tile ? "lg:hidden" : ""}`} aria-hidden><Mark className="size-4" /></span>
        {tile && <span className="grid size-8 place-items-center rounded-full bg-foreground/8 text-muted-foreground max-lg:hidden" aria-hidden><Plus className="size-4" /></span>}
        <span className={`min-w-[9rem] flex-1 break-words ${tile ? "lg:min-w-0 lg:flex-none lg:font-medium" : ""}`}>{p.label}</span>
        {warn > 0 && <Pill tone="amber">{warn} to check</Pill>}
        {p.files.length > 0 && <span className="hidden gap-1 sm:flex">{p.files.slice(0, 2).map((f) => <span key={f.id} className="grid size-7 place-items-center overflow-hidden rounded border bg-muted lg:size-9"><Thumb file={f} className="max-h-7 max-w-7 lg:max-h-9 lg:max-w-9" /></span>)}</span>}
        <span className={`${unchecked || p.present === null ? "text-muted-foreground" : "text-amber-800 dark:text-amber-300"} ${tile ? "lg:text-xs" : ""}`}>{p.state}</span>
        <ChevronRight className={`hidden size-4 text-muted-foreground sm:block ${tile ? "lg:hidden" : ""}`} aria-hidden />
      </button>
    </li>
  );
}
