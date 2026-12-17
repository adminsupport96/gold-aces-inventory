"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { botName, botToken, sendTo, TelegramError } from "@/lib/notify/bot";
import { categoriesForRole } from "@/lib/notify/categories";
import { appUrl } from "@/lib/notify";
import { checkConnectCode, makeConnectCode } from "@/lib/notify/link";
import { getLink, removeLink, saveLink, setCategory } from "@/lib/notify/store";

export type Result = { ok: true; message: string } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });

const telegramId = (raw: string): string | null => (/^\d{5,15}$/.test(raw.trim()) ? raw.trim() : null);

/** Step 1: the bot sends a 6-digit code to the Telegram ID the person typed (they pressed Start on the bot first, or Telegram refuses). */
export async function sendCodeAction(rawId: string): Promise<Result> {
  const user = await requireUser();
  const token = botToken();
  if (!token) return { ok: false, error: "Telegram is not set up on the server yet. Tell the Admin." };
  const id = telegramId(rawId);
  if (!id) return { ok: false, error: "Type your Telegram ID: the number only (5 to 15 digits)." };
  try {
    await sendTo(id, `Your Gold Aces code: ${makeConnectCode(token, user.id, id)}\nType it in Gold Aces → My Telegram. It works for 15 minutes. If you did not ask for it, ignore this message.`);
  } catch (e) {
    if (e instanceof TelegramError && e.gone) {
      const bot = await botName().catch(() => null);
      return { ok: false, error: `The bot cannot write to that ID yet. Open ${bot ? `@${bot}` : "the bot"} in Telegram, press Start, then try again. Check the ID too.` };
    }
    return fail(e);
  }
  return { ok: true, message: "Code sent. Look at Telegram." };
}

/** Step 2: the code the bot sent. Right: this Telegram ID is the person's from now on. */
export async function confirmCodeAction(rawId: string, code: string): Promise<Result> {
  const user = await requireUser();
  const token = botToken(), id = telegramId(rawId);
  if (!token || !id) return { ok: false, error: "Send the code first." };
  if (!checkConnectCode(token, user.id, id, code)) return { ok: false, error: "That code is not right, or it is too old. Send a new one." };
  try { await saveLink(user.id, Number(id), null); } catch (e) { return fail(e); }
  await sendTo(id, "✅ Connected to Gold Aces. Your messages will come here. Choose what you get in Gold Aces → My Telegram.").catch(() => undefined);
  revalidatePath("/telegram");
  return { ok: true, message: "Connected." };
}

export async function disconnectAction(): Promise<Result> {
  const user = await requireUser();
  await removeLink(user.id);
  revalidatePath("/telegram");
  return { ok: true, message: "Disconnected." };
}

export async function setCategoryAction(category: string, enabled: boolean): Promise<Result> {
  const user = await requireUser();
  if (!categoriesForRole(user.role, user.modules).some((c) => c.id === category)) return { ok: false, error: "That message is not for your role." };
  try { await setCategory(user.id, category, enabled); } catch (e) { return fail(e); }
  revalidatePath("/telegram");
  return { ok: true, message: "Saved." };
}

export async function sendTestAction(): Promise<Result> {
  const user = await requireUser();
  const link = await getLink(user.id);
  if (!link) return { ok: false, error: "Connect Telegram first." };
  try { await sendTo(link.chatId, `✅ Test from Gold Aces. This is how your messages will look.\n${appUrl("/")}`); } catch (e) { return fail(e); }
  return { ok: true, message: "Sent. Look at Telegram." };
}
