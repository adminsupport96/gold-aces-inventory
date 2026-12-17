"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModuleFor } from "@/lib/auth";
import { reportsSold } from "@/lib/roles";
import { normalizePlate } from "@/lib/rules/plate";
import { reportSold, withdrawSoldReport } from "@/lib/sold/to-move-server";

export type SoldReportResult = { ok: true } | { ok: false; error: string };

const Report = z.object({ plate: z.string().min(2).max(20), note: z.string().max(300) }).strict();

/** "Tell the Sales Manager it's sold", from a car's page. */
export async function reportSoldAction(input: { plate: string; note: string }): Promise<SoldReportResult> {
  const user = await requireModuleFor("register", reportsSold);
  const parsed = Report.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The note is too long (300 characters at most)." };
  const r = await reportSold(parsed.data.plate, parsed.data.note, user);
  if (!r.ok) return r;
  revalidatePath(`/documents/${normalizePlate(parsed.data.plate)}`); revalidatePath("/sold");
  return { ok: true };
}

/** Takes a report back: its maker, the Sales Manager or an Admin (checked in withdrawSoldReport). */
export async function withdrawSoldReportAction(input: { id: string; plate: string }): Promise<SoldReportResult> {
  const user = await requireModuleFor("register", reportsSold);
  const parsed = z.object({ id: z.string().uuid(), plate: z.string().max(20) }).strict().safeParse(input);
  if (!parsed.success) return { ok: false, error: "Reload the page and try again." };
  const r = await withdrawSoldReport(parsed.data.id, user);
  if (!r.ok) return { ok: false, error: r.error ?? "It could not be taken back." };
  revalidatePath(`/documents/${normalizePlate(parsed.data.plate)}`); revalidatePath("/sold");
  return { ok: true };
}
