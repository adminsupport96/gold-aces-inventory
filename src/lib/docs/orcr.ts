import type { Json } from "@/lib/supabase/database.types";
import { rotationOf } from "./car";

// The plate search in the computer's sidebar (22 Dec 2026): a car's OR and CR photos. Pure.

export interface OrcrFile { id: string; stage: string | null; archive: string | null; doc_types: string[]; duplicate_of: string | null; copy_chosen: string | null; details: Json; created_at: string }
export interface OrcrPaper { id: string; name: string; or: boolean; copy: string | null; rotation: 0 | 90 | 180 | 270 }

/** The IN photos of the OR and the CR, newest first, the OR before the CR; one photo of both is shown once. */
export function orcrPapers(files: OrcrFile[]): OrcrPaper[] {
  const papers = files.filter((f) => !f.archive && (f.stage ?? "in") === "in");
  // a second photo of the same paper is left out, but not when it holds something the first ones do not (the CR beside an OR seen before)
  const shown = new Set(papers.filter((f) => !f.duplicate_of).flatMap((f) => f.doc_types));
  return papers
    .filter((f) => !f.duplicate_of || f.doc_types.some((t) => !shown.has(t)))
    .map((f) => {
      const or = f.doc_types.includes("official_receipt"), transfer = f.doc_types.includes("or_transfer"), cr = f.doc_types.includes("certificate_of_registration");
      const name = (or || transfer) && cr ? "OR and CR" : or ? "Official receipt (OR)" : transfer ? "OR for the transfer" : cr ? "Certificate of registration (CR)" : "";
      return { at: f.created_at, rank: or ? 0 : cr ? 1 : 2, paper: { id: f.id, name, or, copy: f.copy_chosen, rotation: rotationOf(f.details) } };
    })
    .filter((x) => x.paper.name)
    .sort((a, b) => a.rank - b.rank || b.at.localeCompare(a.at))
    .map((x) => x.paper);
}
