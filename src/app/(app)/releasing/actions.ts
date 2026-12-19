"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/auth";
import { normalizePlate } from "@/lib/rules/plate";
import { markReleased } from "@/lib/sold/to-move-server";

/** The document officer gave the releasing docs to the salesperson (Documentation and the Admins: the Sale and transfer module). */
export async function markReleasedAction(input: { id: string; plate: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireModule("transfer");
  const parsed = z.object({ id: z.string().uuid(), plate: z.string().max(20) }).strict().safeParse(input);
  if (!parsed.success) return { ok: false, error: "Reload the page and try again." };
  const r = await markReleased(parsed.data.id, user);
  if (!r.ok) return { ok: false, error: r.error ?? "It could not be saved." };
  revalidatePath("/releasing"); revalidatePath(`/documents/${normalizePlate(parsed.data.plate)}`);
  return { ok: true };
}
