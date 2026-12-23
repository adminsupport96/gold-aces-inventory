import "server-only";
import { docsDb } from "@/lib/docsbible/review-server";
import { normalizePlate } from "@/lib/rules/plate";
import { allRows } from "@/lib/supabase/select-all";

/** Each car's body type by plate, for the outline beside its name. Only a drawing: when it cannot be read, the page still shows. */
export async function loadBodies(): Promise<Map<string, string>> {
  const { data } = await allRows<{ plate_no: string; body_type: string | null }>((from, to) => docsDb().from("docs_units_current").select("plate_no, body_type").order("id").range(from, to)).catch(() => ({ data: null }));
  return new Map((data ?? []).map((r) => [normalizePlate(r.plate_no), r.body_type ?? ""]));
}
