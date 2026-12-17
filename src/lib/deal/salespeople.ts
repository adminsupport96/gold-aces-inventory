import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** The first names (capitals) of everyone with the Sales role, switched-off accounts left out: the people a receipt can say sold the car. Live from the system. */
export async function salespeopleNames(): Promise<string[]> {
  const { data } = await createAdminClient().from("profiles").select("full_name").in("role", ["sales", "sales_manager"]).not("disabled", "is", true).limit(200); // a switched-off account (DocsBot) sold nothing
  return [...new Set((data ?? []).map((p) => String(p.full_name ?? "").trim().split(/\s+/)[0]?.toUpperCase() ?? "").filter(Boolean))].sort();
}

/** The first name in capitals, the way the team writes it ("David Reyes" becomes "DAVID"). */
export const firstNameOf = (fullName: string | null | undefined): string => String(fullName ?? "").trim().split(/\s+/)[0]?.toUpperCase() ?? "";
