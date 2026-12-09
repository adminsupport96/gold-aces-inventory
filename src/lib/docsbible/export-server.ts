import "server-only";
import { manilaToday } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { backupName, exportHeader, exportRow, toCsv } from "./export";
import { COLUMNS } from "./grid";
import { docsDb } from "./review-server";
import { allRows } from "@/lib/supabase/select-all";

const BUCKET = "docs-backups";

/** Every current car, in the order of the old sheet (its row number), as CSV text. */
export async function buildExport(): Promise<{ csv: string; count: number; name: string }> {
  const db = docsDb();
  const [units, comp] = await Promise.all([
    db.from("docs_units").select("*").is("archived_at", null).order("source_row", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true }).limit(20000),
    allRows((from, to) => db.from("docs_complete").select("id, complete_docs").order("id").range(from, to)),
  ]);
  if (units.error) throw new Error(`Could not read the register: ${units.error.message}`);
  const complete = new Map((comp.data ?? []).map((c) => [c.id as string, c.complete_docs as string | null]));
  const rows = (units.data ?? []).map((u: Record<string, unknown>) => {
    const values: Record<string, string | null> = {};
    for (const c of COLUMNS) values[c.key] = (u[c.key] as string | null) ?? null;
    return exportRow(values, complete.get(u.id as string) ?? null);
  });
  return { csv: toCsv([exportHeader(), ...rows]), count: rows.length, name: backupName(manilaToday()) };
}

export interface SavedCopy { name: string; at: string | null; size: number | null }

export async function listSavedCopies(): Promise<SavedCopy[]> {
  const { data } = await createAdminClient().storage.from(BUCKET).list("", { limit: 200, sortBy: { column: "name", order: "desc" } });
  return (data ?? []).filter((f) => f.name.endsWith(".csv")).map((f) => ({ name: f.name, at: f.created_at ?? null, size: (f.metadata as { size?: number } | null)?.size ?? null }));
}

export async function savedCopyUrl(name: string): Promise<string | null> {
  if (!/^docs-bible-\d{4}-\d{2}-\d{2}\.csv$/.test(name)) return null;
  const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrl(name, 120, { download: name });
  return data?.signedUrl ?? null;
}
