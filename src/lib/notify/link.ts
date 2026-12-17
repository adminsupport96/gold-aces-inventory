import { createHmac, timingSafeEqual } from "node:crypto";

// Connecting a person's Telegram without reading the bot's messages (17 Dec 2026): the bot is shared with the owner's other programs,
// which poll it, so the app only ever sends. The person types their Telegram ID, the bot sends them a code, they type it back.
// The code is signed with a key made from the bot token, for this person and this ID, valid 15 to 30 minutes. Nothing is stored.
const key = (token: string) => createHmac("sha256", token).update("mad-notify:connect-code").digest();
const WINDOW_MS = 15 * 60_000;

const codeFor = (botToken: string, userId: string, chatId: string, window: number) =>
  String(createHmac("sha256", key(botToken)).update(`${userId}:${chatId.trim()}:${window}`).digest().readUInt32BE(0) % 1_000_000).padStart(6, "0");

export const makeConnectCode = (botToken: string, userId: string, chatId: string, now = Date.now()): string => codeFor(botToken, userId, chatId, Math.floor(now / WINDOW_MS));

/** True when the code was made for this person and this Telegram ID in this window or the one before. */
export function checkConnectCode(botToken: string, userId: string, chatId: string, code: string, now = Date.now()): boolean {
  const typed = code.trim();
  if (!/^\d{6}$/.test(typed)) return false;
  const w = Math.floor(now / WINDOW_MS);
  return [w, w - 1].some((x) => timingSafeEqual(Buffer.from(codeFor(botToken, userId, chatId, x)), Buffer.from(typed)));
}
