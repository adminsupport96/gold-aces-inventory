"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModuleFor } from "@/lib/auth";
import { repairedCar, updateRepair } from "@/lib/repairs/server";
import { editsCars } from "@/lib/roles";

export type RepairResult = { ok: true; message: string } | { ok: false; error: string };

// Anyone signed in can SEE the repairs; only Sales and the Admins update them.
const update = z.object({ canDisplay: z.boolean().nullable().optional(), status: z.string().max(20).optional(), estTimeline: z.string().max(40).optional(), supplier: z.string().max(100).optional(), company: z.string().max(100).optional(), note: z.string().max(200).optional() });
export async function updateRepairAction(id: string, raw: z.input<typeof update>): Promise<RepairResult> {
  const user = await requireModuleFor("repairs", editsCars);
  const p = update.safeParse(raw);
  if (!z.string().uuid().safeParse(id).success || !p.success) return { ok: false, error: "Some values are not valid." };
  const r = await updateRepair(id, p.data, { name: user.fullName ?? "Staff", userId: user.id });
  if (!r.ok) return r;
  revalidatePath("/repairs"); revalidatePath("/cars");
  return { ok: true, message: r.note ? `Saved. ${r.note}` : "Saved." };
}

/** One click (28 Dec 2026): every open repair of the car is done, the same as /repaired in the Telegram group. */
export async function repairedAction(plate: string): Promise<RepairResult> {
  const user = await requireModuleFor("repairs", editsCars);
  if (!z.string().min(2).max(20).safeParse(plate).success) return { ok: false, error: "That car was not found." };
  try {
    const r = await repairedCar(plate, { name: user.fullName ?? "Staff", userId: user.id });
    revalidatePath("/repairs"); revalidatePath("/cars");
    return r.result === "repaired" ? { ok: true, message: `${r.plate} is repaired.` } : { ok: false, error: r.message };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Could not save. Try again." }; }
}
