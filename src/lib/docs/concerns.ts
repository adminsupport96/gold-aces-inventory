import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPlate } from "@/lib/cars/standards";
import { appUrl, notify } from "@/lib/notify";
import { editsPapers, isAdmin, type Role } from "@/lib/roles";
import { normalizePlate } from "@/lib/rules/plate";
import { createAdminClient } from "@/lib/supabase/admin";

// "Raise a concern" (18 Dec 2026, migration 20261218000200_car_concerns): a detail of a car looks wrong. Anyone who sees the car raises it; the
// Buying team is told on Telegram and fixes it (in the app, or on the sheet for the sheet's columns), then marks it fixed.

type Actor = { id: string; fullName: string | null; email: string; role: Role };
export interface Concern { id: string; note: string; raisedBy: string; raisedAt: string }
const db = () => createAdminClient() as unknown as SupabaseClient; // car_concerns is not in the generated types
export const fixesConcerns = (role: Role) => editsPapers(role) || isAdmin(role);

export async function openConcerns(plate: string): Promise<Concern[]> {
  const { data, error } = await db().from("car_concerns").select("id, note, raised_at, profiles!car_concerns_raised_by_fkey(full_name)").eq("plate", normalizePlate(plate)).is("fixed_at", null).order("raised_at");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { id: string; note: string; raised_at: string; profiles: { full_name: string | null } | null }[])
    .map((r) => ({ id: r.id, note: r.note, raisedAt: r.raised_at, raisedBy: r.profiles?.full_name || "Someone" }));
}

export async function raiseConcern(plateIn: string, noteIn: string, actor: Actor): Promise<{ ok: true } | { ok: false; error: string }> {
  const plate = normalizePlate(plateIn), note = noteIn.trim().replace(/\s+/g, " ").slice(0, 500);
  if (!plate) return { ok: false, error: "No plate." };
  if (!note) return { ok: false, error: "Say what looks wrong." };
  const { data, error } = await db().from("car_concerns").insert({ plate, note, raised_by: actor.id }).select("id").single();
  if (error) return { ok: false, error: `Could not save: ${error.message}` };
  const text = `⚠️ Concern on ${formatPlate(plate)}\n${note}\nRaised by ${actor.fullName || actor.email}.\n${appUrl(`/documents/${plate}`)}`;
  await notify({ category: "car_concern", dedupe: `concern:${(data as { id: string }).id}`, text }).catch((e) => console.error("concern message:", e instanceof Error ? e.message : e));
  return { ok: true };
}

export async function fixConcern(id: string, actor: Actor): Promise<{ ok: boolean; error?: string }> {
  if (!fixesConcerns(actor.role)) return { ok: false, error: "Buying or an Admin marks a concern fixed." };
  const { error } = await db().from("car_concerns").update({ fixed_at: new Date().toISOString(), fixed_by: actor.id }).eq("id", id).is("fixed_at", null);
  return error ? { ok: false, error: error.message } : { ok: true };
}
