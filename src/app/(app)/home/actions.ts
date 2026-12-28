"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireModule, requireModuleFor } from "@/lib/auth";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { agentNamed } from "@/lib/home/agent";
import { lastCallDate } from "@/lib/home/follow-ups";
import { followUpsOn, writeRemark } from "@/lib/home/follow-ups-server";
import { seesOwnOnly } from "@/lib/roles";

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

const remarkSchema = z.object({
  client: z.object({ key: z.string().regex(/^\d{1,2}-\d{1,5}$/), client: z.string().max(300), phone: z.string().max(300), note: z.string().max(5000), due: z.iso.date().nullable() }),
  text: z.string().trim().min(1).max(500),
  next: z.iso.date().nullable(),
});

/** A salesperson's remark after calling one of their own clients, onto the marketing team's sheet. */
export async function remarkAction(raw: z.input<typeof remarkSchema>): Promise<{ ok: boolean; message: string }> {
  const user = await requireModuleFor("home", seesOwnOnly), agent = agentNamed(user.fullName), today = manilaToday();
  if (!agent || !followUpsOn()) return { ok: false, message: "Your account is not linked to a sales agent yet. Ask the Admin." };
  const p = remarkSchema.safeParse(raw);
  if (!p.success) return { ok: false, message: "Type what the client said, up to 500 letters." };
  const { client, text, next } = p.data;
  if (next && (next <= today || next > lastCallDate(today))) return { ok: false, message: "Pick a next call from tomorrow up to four months ahead." };
  try {
    if (!(await writeRemark(client, { agent, text, next }, today))) return { ok: false, message: "This client was just changed on the sheet. Reload, then try again." };
  } catch (e) {
    console.error(`[agent remark] ${e instanceof Error ? e.message : "unknown"}`);
    return { ok: false, message: "The sheet did not take it. Try again." };
  }
  revalidatePath("/home");
  return { ok: true, message: "Remark saved." };
}
