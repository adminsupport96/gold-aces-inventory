import { normalizePlate } from "@/lib/rules/plate";
import { signFileToken, verifyFileToken } from "./signed-url";

// The seller's link (18 Dec 2026): one car's plate and an expiry, signed with GROKBOT_CALLBACK_SECRET. The "seller:" mark keeps it from
// opening a scan photo, and a scan photo's link from opening this page.
export const SELLER_LINK_DAYS = 7;
const MARK = "seller:";

export const sellerToken = (plate: string, secret: string, now = Date.now()) => signFileToken(MARK + normalizePlate(plate), secret, now, SELLER_LINK_DAYS * 24 * 60);

/** The car's plate when the link is genuine and not expired, otherwise null. */
export function plateOfSellerToken(token: string, secret: string, now = Date.now()): string | null {
  const id = verifyFileToken(token, secret, now);
  return id?.startsWith(MARK) && id.length > MARK.length ? id.slice(MARK.length) : null;
}

/** The neutral address the seller's link uses (no company or app name in it). */
export const sellerLinkBase = () => (process.env.SELLER_LINK_URL?.trim() || "https://car-details-form.vercel.app").replace(/\/$/, "");

/** The link Buying opens for the seller, or why there is none. */
export function sellerLinkFor(plate: string, hasRecord: boolean, now = Date.now()): { url: string | null; why: string | null } {
  const secret = process.env.GROKBOT_CALLBACK_SECRET?.trim() ?? "";
  if (!hasRecord) return { url: null, why: "The car is not in Car Inventory yet." };
  if (!secret) return { url: null, why: "The seller's link is not set up (GROKBOT_CALLBACK_SECRET)." };
  return { url: `${sellerLinkBase()}/f/${sellerToken(plate, secret, now)}`, why: null };
}
