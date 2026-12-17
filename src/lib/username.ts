import { z } from "zod";

/**
 * People log in with a username (17 Dec 2026). The sign-in server only knows emails, so a username is kept as
 * <username>@users.mad.invalid (the address can never receive mail; the DocsBot account already works this way).
 * A full email typed at login still works, for the accounts made before.
 */
export const USERNAME_DOMAIN = "users.mad.invalid";

export const usernameSchema = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,29}$/, "Use 3 to 30 letters or digits (dots, dashes and underscores are fine), no spaces.");

/** What the sign-in server is asked for: a username's hidden address, or the email as typed. */
export const loginEmail = (typed: string): string => {
  const t = typed.trim().toLowerCase();
  return t.includes("@") ? t : `${t}@${USERNAME_DOMAIN}`;
};

/** What the screens show for an account: its username, or the email of an older account. */
export const usernameOf = (email: string): string => (email.endsWith(`@${USERNAME_DOMAIN}`) ? email.slice(0, -USERNAME_DOMAIN.length - 1) : email);
