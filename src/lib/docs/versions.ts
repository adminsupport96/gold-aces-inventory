// A paper's versions (21 Dec 2026): a photo replaced by another (a photocopy by the original) leaves one history line, docs.replace_file.
// The old photo is in the Drive trash (gone after 30 days, to save space); the line keeps what it was, who added it and when. Pure.

export type Copy = "original" | "photocopy" | null;
export interface Replacement { at: string; who: string; oldId: string; newId: string; oldCopy: Copy; oldBy: string | null; oldAt: string | null }
export interface Version { copy: Copy; by: string | null; at: string; current: boolean; /** when and by whom this one was replaced */ replacedAt?: string; replacedBy?: string }

/** This photo and every photo it replaced, newest first; empty when it replaced none. */
export function versionsOf(fileId: string, current: { copy: Copy; by: string | null; at: string }, replacements: Replacement[]): Version[] {
  const out: Version[] = [{ ...current, current: true }];
  const seen = new Set([fileId]);
  for (let id = fileId; ;) {
    const r = replacements.find((x) => x.newId === id);
    if (!r || seen.has(r.oldId)) break;
    seen.add(r.oldId);
    out.push({ copy: r.oldCopy, by: r.oldBy, at: r.oldAt ?? r.at, current: false, replacedAt: r.at, replacedBy: r.who });
    id = r.oldId;
  }
  return out.length > 1 ? out : [];
}
