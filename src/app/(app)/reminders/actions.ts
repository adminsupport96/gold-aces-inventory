"use server";

import { requireModule } from "@/lib/auth";
import { remindersFor } from "@/lib/data";
import { sendTo } from "@/lib/notify/bot";
import { getLink } from "@/lib/notify/store";

export type SendResult = { ok: true; sent: number } | { ok: false; error: string };

/** Sends one reminder (or all of the person's reminders) to the person's own Telegram (never the group: 17 Dec 2026). */
export async function sendReminders(key?: string): Promise<SendResult> {
  const me = await requireModule("reminders");
  const link = await getLink(me.id);
  if (!link) return { ok: false, error: "Connect your Telegram first (More → My Telegram)." };
  const list = (await remindersFor()).filter((n) => !key || n.key === key);
  if (list.length === 0) return { ok: false, error: "That reminder is no longer needed." };
  try {
    await sendTo(link.chatId, `⏰ Reminders\n\n${list.map((n) => `• ${n.title}\n  ${n.detail}`).join("\n\n")}`);
  } catch {
    return { ok: false, error: "Could not send to your Telegram. Try Send me a test on My Telegram." };
  }
  return { ok: true, sent: list.length };
}
