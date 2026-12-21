import "server-only";
import { normalizePlate } from "@/lib/rules/plate";
import { createAdminClient } from "@/lib/supabase/admin";
import { areaOf, describeActivity, type ActivityEntry } from "./activity-text";
import type { Copy, Replacement } from "./versions";

/** What people did on this car's documents, newest first: the audit log entries that carry the plate, with the person's name. */
export async function loadCarActivity(plate: string, limit = 60): Promise<ActivityEntry[]> {
  const admin = createAdminClient();
  const key = normalizePlate(plate);
  const { data } = await admin.from("audit_logs").select("id, actor_id, action, after, created_at").eq("after->>plate", key).order("created_at", { ascending: false }).limit(limit);
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? "Someone"]));
  return rows.map((r) => ({ id: r.id as string, at: r.created_at as string, who: r.actor_id ? name.get(r.actor_id as string) ?? "Someone" : "The system", text: describeActivity(r.action as string, r.after), area: areaOf(r.action as string, r.after) }));
}

/** This car's photo replacements (docs.replace_file), with the people's names, for each paper's versions. */
export async function loadReplacements(plate: string): Promise<Replacement[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("audit_logs").select("actor_id, after, created_at").eq("action", "docs.replace_file").eq("after->>plate", normalizePlate(plate)).order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []).map((r) => ({ ...r, a: (r.after ?? {}) as Record<string, string | null> }));
  const ids = [...new Set(rows.flatMap((r) => [r.actor_id as string | null, r.a.oldBy]).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? "Someone"]));
  const copy = (v: string | null | undefined): Copy => (v === "original" || v === "photocopy" ? v : null);
  return rows.filter((r) => r.a.oldId && r.a.newId).map((r) => ({
    at: r.created_at as string, who: r.actor_id ? name.get(r.actor_id as string) ?? "Someone" : "The system", oldId: r.a.oldId!, newId: r.a.newId!,
    oldCopy: copy(r.a.oldCopy), oldBy: r.a.oldBy ? name.get(r.a.oldBy) ?? "Someone" : null, oldAt: r.a.oldAt ?? null,
  }));
}
