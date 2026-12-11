"use server";

import { z } from "zod";
import { requireModule } from "@/lib/auth";
import { docsDb } from "@/lib/docsbible/review-server";

const platesSchema = z.array(z.string().regex(/^[A-Z0-9]{3,12}$/)).max(20);

/** The change count of the cars on the board (one small read): Home reloads only when it moved, instead of re-reading every car every few seconds. */
export async function workVersionAction(plates: string[]): Promise<string | null> {
  await requireModule("home");
  const p = platesSchema.safeParse(plates);
  if (!p.success || !p.data.length) return null;
  const { data, error } = await docsDb().from("car_versions").select("plate_no, version").in("plate_no", p.data);
  if (error) return null;
  return (data ?? []).map((r) => `${r.plate_no}:${r.version}`).sort().join(",");
}
