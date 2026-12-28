import type { ModuleId } from "./navigation";
import { hasDashboard, type Role } from "./roles";

// Parts of Gold Aces the owner switched off (2 Dec 2026). Each comes back with one setting in the server's .env, and its other settings
// (kept in the .env backup that deploy/trim-env.sh makes):
//   VOICE_RECEIPT=on  the "fill it by voice" panel on the receipt form (needs GROQ_API_KEY)
//   REPAIRS=on        the Repairs module, its Telegram bot and its reminders (needs REPAIRS_TELEGRAM_BOT_TOKEN and the other REPAIRS_ settings)
export type Feature = "VOICE_RECEIPT" | "REPAIRS";
type Env = Record<string, string | undefined>;

export const featureOn = (name: Feature, env: Env = process.env): boolean => (env[name] ?? "").trim().toLowerCase() === "on";

/** Home and the Dashboard (22 Dec 2026): the app opens on Car Inventory. Kept, not deleted: take one out of this list to bring it back. */
export const SWITCHED_OFF: ModuleId[] = ["home", "dash_buy"];

/** Modules nobody has while their switch is off, whatever their role or the Admin gave them. Home stays on for a role with a dashboard of its own. */
export const switchedOffModules = (env: Env = process.env, role?: Role): ModuleId[] => [...SWITCHED_OFF.filter((m) => !(m === "home" && role && hasDashboard(role))), ...(featureOn("REPAIRS", env) ? [] : ["repairs" as const])];
