import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/supabase/select-all";
import type { createAdminClient } from "@/lib/supabase/admin";

/** The plates with a co-owner (every car, or one): their second ID is needed too. Asked on its own, so a database without migration 20261228000200 still works. */
export async function coOwnedPlates(admin: ReturnType<typeof createAdminClient>, plate?: string): Promise<Set<string>> {
  try {
    const { data } = await allRows((from, to) => {
      const q = (admin as unknown as SupabaseClient).from("docs_units_current").select("plate_no").not("co_owner_name", "is", null);
      return (plate ? q.eq("plate_no", plate) : q).order("plate_no").range(from, to);
    });
    return new Set(((data ?? []) as { plate_no: string }[]).map((r) => r.plate_no));
  } catch { return new Set(); }
}
