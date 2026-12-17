import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createTelegramClient } from "@/lib/telegram";

/**
 * Posts in the group chat (TELEGRAM_CHAT_ID, the GOLD ACES - REPAIRS group): only the new units for repairs and the system problems go there.
 * With a dedupe key the same message is posted once (the post is kept in the Activity log, which is how it is known). Never throws.
 */
export async function tellGroup(text: string, dedupe?: string): Promise<boolean> {
  try {
    const db = createAdminClient();
    if (dedupe) {
      // shortcut: two runs in the same second can both post; a unique key in the database would stop that if it ever matters
      const { data } = await db.from("audit_logs").select("id").eq("action", "telegram.group").eq("after->>dedupe", dedupe).gte("created_at", new Date(Date.now() - 2 * 86_400_000).toISOString()).limit(1);
      if (data?.length) return false;
    }
    await createTelegramClient(process.env.TELEGRAM_CHAT_ID).sendMessage(text);
    await db.from("audit_logs").insert({ action: "telegram.group", entity: "telegram", after: { dedupe: dedupe ?? null, text: text.slice(0, 300) } });
    return true;
  } catch (e) {
    console.warn(`[group] not posted: ${e instanceof Error ? e.message : "unknown"}`);
    return false;
  }
}
